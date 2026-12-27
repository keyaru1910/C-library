package com.elibrary.circulation;

import com.elibrary.audit.AuditService;
import com.elibrary.catalog.CatalogBook;
import com.elibrary.catalog.CatalogBookRepository;
import com.elibrary.circulation.CirculationDtos.*;
import com.elibrary.inventory.BookCopy;
import com.elibrary.inventory.BookCopyRepository;
import com.elibrary.inventory.CopyStatus;
import com.elibrary.model.AppUser;
import com.elibrary.readers.CardStatus;
import com.elibrary.readers.Reader;
import com.elibrary.readers.ReaderRepository;
import com.elibrary.readers.ReaderType;
import com.elibrary.repository.AppUserRepository;
import com.elibrary.system.SystemSetting;
import com.elibrary.system.SystemSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Xử lý nghiệp vụ mượn, trả (idempotent), gia hạn và phạt quá hạn trong transaction.
 */
@Service
@RequiredArgsConstructor
public class CirculationService {

    private static final int MAX_RENEWALS = 2;
    private static final DateTimeFormatter CODE_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final CirculationLoanRepository loanRepository;
    private final LoanItemRepository loanItemRepository;
    private final FineRepository fineRepository;
    private final ReaderRepository readerRepository;
    private final BookCopyRepository bookCopyRepository;
    private final CatalogBookRepository catalogBookRepository;
    private final AppUserRepository userRepository;
    private final SystemSettingRepository settingRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<LoanResponse> searchLoans(Long readerId, String keyword, Pageable pageable) {
        return loanRepository.search(readerId, keyword, pageable).map(this::toLoanResponse);
    }

    @Transactional(readOnly = true)
    public LoanResponse getLoan(Long id) {
        CirculationLoan loan = loanRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiếu mượn #" + id));
        return toLoanResponse(loan);
    }

    @Transactional
    public LoanResponse createLoan(CreateLoanRequest request, String staffUsername) {
        AppUser staff = findUser(staffUsername);
        Reader reader = readerRepository.findByReaderCode(request.readerCode().trim())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bạn đọc với mã: " + request.readerCode()));

        List<String> barcodes = request.barcodes().stream().map(String::trim).toList();
        Set<String> uniqueBarcodes = new LinkedHashSet<>(barcodes);
        if (uniqueBarcodes.size() != barcodes.size()) {
            throw new IllegalArgumentException("Danh sách mã vạch bị trùng lặp trong cùng một phiếu mượn");
        }

        validateReaderCanBorrow(reader, uniqueBarcodes.size());

        int loanDays = getLoanDaysForReader(reader.getReaderType());
        LocalDate dueDate = request.dueDate() != null ? request.dueDate() : LocalDate.now().plusDays(loanDays);
        if (dueDate.isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("Ngày hẹn trả sách phải từ hôm nay trở đi");
        }

        CirculationLoan loan = CirculationLoan.builder()
                .loanCode(generateLoanCode())
                .reader(reader)
                .createdBy(staff)
                .note(request.note())
                .build();

        for (String barcode : uniqueBarcodes) {
            // Khóa bi quan bản ghi bản sách để tránh hai thủ thư cho mượn cùng một cuốn
            BookCopy copy = bookCopyRepository.findByBarcodeForUpdate(barcode)
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bản sách có mã vạch: " + barcode));

            if (copy.getBook().isArchived()) {
                throw new IllegalStateException("Đầu sách đã ngừng lưu hành: " + copy.getBook().getTitle());
            }
            if (copy.getStatus() != CopyStatus.AVAILABLE) {
                throw new IllegalStateException("Bản sách " + barcode + " hiện không sẵn sàng (trạng thái: " + copy.getStatus() + ")");
            }

            copy.setStatus(CopyStatus.BORROWED);
            bookCopyRepository.save(copy);

            LoanItem item = LoanItem.builder()
                    .loan(loan)
                    .bookCopy(copy)
                    .dueDate(dueDate)
                    .status(LoanItemStatus.BORROWED)
                    .build();
            loan.getItems().add(item);
        }

        CirculationLoan savedLoan = loanRepository.save(loan);
        auditService.record(
                staffUsername,
                "CREATE_LOAN",
                "LOAN",
                savedLoan.getLoanCode(),
                "Lập phiếu mượn " + uniqueBarcodes.size() + " cuốn cho bạn đọc " + reader.getReaderCode()
        );
        return toLoanResponse(savedLoan);
    }

    /**
     * Bạn đọc gửi yêu cầu mượn 1 cuốn sách có sẵn; cần Admin/Thủ thư xác nhận và điền hạn trả.
     */
    @Transactional
    public LoanResponse selfBorrow(SelfBorrowRequest request, String username) {
        AppUser user = findUser(username);
        Reader reader = resolveOrCreateReaderForUser(user);

        validateReaderCanBorrow(reader, 1);

        CatalogBook book = catalogBookRepository.findById(request.bookId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + request.bookId()));
        if (book.isArchived()) {
            throw new IllegalStateException("Đầu sách đã ngừng lưu hành: " + book.getTitle());
        }

        BookCopy copy = bookCopyRepository
                .findAvailableByBookIdForUpdate(book.getId(), CopyStatus.AVAILABLE, PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .orElseThrow(() -> new IllegalStateException(
                        "Đầu sách \"" + book.getTitle() + "\" hiện không còn bản sẵn sàng, bạn có thể bấm Đặt trước"
                ));

        // Giữ chỗ bản sách này trong khi chờ Admin/Thủ thư xác nhận
        copy.setStatus(CopyStatus.RESERVED);
        bookCopyRepository.save(copy);

        CirculationLoan loan = CirculationLoan.builder()
                .loanCode(generateLoanCode())
                .reader(reader)
                .createdBy(user)
                .note(request.note())
                .build();

        LoanItem item = LoanItem.builder()
                .loan(loan)
                .bookCopy(copy)
                .dueDate(null)
                .status(LoanItemStatus.PENDING_BORROW)
                .build();
        loan.getItems().add(item);

        CirculationLoan savedLoan = loanRepository.save(loan);
        auditService.record(
                username,
                "REQUEST_BORROW",
                "LOAN",
                savedLoan.getLoanCode(),
                "Bạn đọc " + reader.getReaderCode() + " gửi yêu cầu mượn sách " + copy.getBarcode()
        );
        return toLoanResponse(savedLoan);
    }

    @Transactional(readOnly = true)
    public List<LoanItemResponse> searchActiveItems(String keyword) {
        String normalized = keyword == null ? "" : keyword.trim();
        return loanItemRepository
                .searchByStatusesAndKeyword(
                        List.of(LoanItemStatus.BORROWED, LoanItemStatus.OVERDUE, LoanItemStatus.RETURN_REQUESTED),
                        normalized,
                        PageRequest.of(0, 20)
                )
                .stream()
                .map(this::toLoanItemResponse)
                .toList();
    }

    /**
     * Danh sách yêu cầu mượn mới hoặc yêu cầu trả sách đang chờ Admin/Thủ thư xác nhận.
     */
    @Transactional(readOnly = true)
    public List<LoanItemResponse> listPendingRequests() {
        return loanItemRepository
                .findByStatusInWithDetails(List.of(LoanItemStatus.PENDING_BORROW, LoanItemStatus.RETURN_REQUESTED))
                .stream()
                .map(this::toLoanItemResponse)
                .toList();
    }

    /**
     * Admin/Thủ thư xác nhận cho mượn sách và điền thời gian hẹn trả.
     */
    @Transactional
    public LoanItemResponse approveBorrowItem(Long loanId, Long itemId, LocalDate dueDate, String staffUsername) {
        if (dueDate == null) {
            throw new IllegalArgumentException("Vui lòng chọn ngày hẹn trả sách");
        }
        if (dueDate.isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("Ngày hẹn trả sách phải từ hôm nay trở đi");
        }

        LoanItem item = loanItemRepository.findByIdAndLoanId(itemId, loanId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chi tiết mượn #" + itemId + " thuộc phiếu #" + loanId));

        if (item.getStatus() != LoanItemStatus.PENDING_BORROW) {
            throw new IllegalStateException("Yêu cầu mượn này không ở trạng thái chờ duyệt");
        }

        BookCopy copy = item.getBookCopy();
        copy.setStatus(CopyStatus.BORROWED);
        bookCopyRepository.save(copy);

        item.setDueDate(dueDate);
        item.setStatus(LoanItemStatus.BORROWED);
        LoanItem savedItem = loanItemRepository.save(item);

        auditService.record(
                staffUsername,
                "APPROVE_BORROW",
                "LOAN_ITEM",
                String.valueOf(savedItem.getId()),
                "Xác nhận cho mượn " + copy.getBarcode() + " (hạn trả " + dueDate + ")"
        );
        return toLoanItemResponse(savedItem);
    }

    /**
     * Admin/Thủ thư từ chối yêu cầu mượn sách và mở lại bản sách về trạng thái sẵn sàng.
     */
    @Transactional
    public LoanItemResponse rejectBorrowItem(Long loanId, Long itemId, String staffUsername) {
        LoanItem item = loanItemRepository.findByIdAndLoanId(itemId, loanId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chi tiết mượn #" + itemId + " thuộc phiếu #" + loanId));

        if (item.getStatus() != LoanItemStatus.PENDING_BORROW) {
            throw new IllegalStateException("Chỉ có thể từ chối yêu cầu đang ở trạng thái chờ duyệt");
        }

        BookCopy copy = item.getBookCopy();
        if (copy.getStatus() == CopyStatus.RESERVED) {
            copy.setStatus(CopyStatus.AVAILABLE);
            bookCopyRepository.save(copy);
        }

        item.setStatus(LoanItemStatus.REJECTED);
        LoanItem savedItem = loanItemRepository.save(item);

        auditService.record(
                staffUsername,
                "REJECT_BORROW",
                "LOAN_ITEM",
                String.valueOf(savedItem.getId()),
                "Từ chối yêu cầu mượn " + copy.getBarcode()
        );
        return toLoanItemResponse(savedItem);
    }

    /**
     * Bạn đọc bấm yêu cầu trả sách đang mượn; chờ Admin/Thủ thư xác nhận đã trả.
     */
    @Transactional
    public LoanItemResponse requestReturnItem(Long itemId, String username) {
        Reader reader = readerRepository.findByUserUsername(username)
                .orElseThrow(() -> new IllegalStateException("Tài khoản chưa được liên kết với hồ sơ bạn đọc"));

        LoanItem item = loanItemRepository.findById(itemId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chi tiết mượn #" + itemId));

        if (!item.getLoan().getReader().getId().equals(reader.getId())) {
            throw new IllegalStateException("Bạn không có quyền thao tác trên lượt mượn của người khác");
        }

        if (item.getStatus() == LoanItemStatus.RETURN_REQUESTED) {
            return toLoanItemResponse(item);
        }
        if (item.getStatus() != LoanItemStatus.BORROWED && item.getStatus() != LoanItemStatus.OVERDUE) {
            throw new IllegalStateException("Chỉ có thể gửi yêu cầu trả cho sách đang mượn hoặc quá hạn");
        }

        item.setStatus(LoanItemStatus.RETURN_REQUESTED);
        LoanItem savedItem = loanItemRepository.save(item);

        auditService.record(
                username,
                "REQUEST_RETURN",
                "LOAN_ITEM",
                String.valueOf(savedItem.getId()),
                "Bạn đọc " + reader.getReaderCode() + " bấm trả sách " + savedItem.getBookCopy().getBarcode()
        );
        return toLoanItemResponse(savedItem);
    }

    private void validateReaderCanBorrow(Reader reader, int requestedCount) {
        if (reader.getCardStatus() != CardStatus.ACTIVE) {
            throw new IllegalStateException("Thẻ bạn đọc đang ở trạng thái " + reader.getCardStatus() + ", không thể mượn sách");
        }

        if (fineRepository.existsByReaderIdAndStatus(reader.getId(), FineStatus.UNPAID)) {
            throw new IllegalStateException("Bạn đọc còn khoản phạt chưa thanh toán, vui lòng xử lý trước khi mượn");
        }

        int maxBooks = getMaxBooksForReader(reader.getReaderType());
        long activeCount = loanItemRepository.countByLoanReaderIdAndStatusIn(
                reader.getId(),
                List.of(
                        LoanItemStatus.PENDING_BORROW,
                        LoanItemStatus.BORROWED,
                        LoanItemStatus.OVERDUE,
                        LoanItemStatus.RETURN_REQUESTED
                )
        );
        if (activeCount + requestedCount > maxBooks) {
            throw new IllegalStateException(
                    "Vượt quá giới hạn mượn (" + activeCount + " đang mượn + " + requestedCount + " mới > tối đa " + maxBooks + ")"
            );
        }
    }

    private Reader resolveOrCreateReaderForUser(AppUser user) {
        return readerRepository.findByUserUsername(user.getUsername())
                .orElseGet(() -> {
                    String baseCode = String.format("BD-%05d", user.getId());
                    String code = baseCode;
                    int suffix = 1;
                    while (readerRepository.existsByReaderCode(code)) {
                        code = baseCode + "-" + suffix++;
                    }
                    return readerRepository.save(Reader.builder()
                            .user(user)
                            .readerCode(code)
                            .fullName(user.getUsername())
                            .readerType(ReaderType.STUDENT)
                            .cardStatus(CardStatus.ACTIVE)
                            .build());
                });
    }

    /**
     * Trả một bản sách trong phiếu mượn (idempotent: gọi lặp lại vẫn trả về kết quả cũ, không tạo phạt trùng).
     */
    @Transactional
    public LoanItemResponse returnItem(Long loanId, Long itemId, String staffUsername) {
        LoanItem item = loanItemRepository.findByIdAndLoanId(itemId, loanId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chi tiết mượn #" + itemId + " thuộc phiếu #" + loanId));
        return processReturn(item, staffUsername);
    }

    @Transactional
    public LoanItemResponse returnByBarcode(ReturnByBarcodeRequest request, String staffUsername) {
        String barcode = request.barcode().trim();
        LoanItem item = loanItemRepository.findActiveByCopyBarcode(
                        barcode,
                        List.of(LoanItemStatus.BORROWED, LoanItemStatus.OVERDUE, LoanItemStatus.RETURN_REQUESTED)
                )
                .orElseThrow(() -> new IllegalArgumentException("Không có lượt mượn đang mở nào cho mã vạch: " + barcode));
        return processReturn(item, staffUsername);
    }

    @Transactional
    public LoanItemResponse renewItem(Long loanId, Long itemId) {
        LoanItem item = loanItemRepository.findByIdAndLoanId(itemId, loanId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chi tiết mượn #" + itemId + " thuộc phiếu #" + loanId));

        if (item.getStatus() != LoanItemStatus.BORROWED) {
            throw new IllegalStateException("Chỉ có thể gia hạn sách đang ở trạng thái ĐANG MƯỢN");
        }
        if (LocalDate.now().isAfter(item.getDueDate())) {
            throw new IllegalStateException("Sách đã quá hạn, vui lòng trả sách và xử lý quá hạn trước");
        }
        if (item.getRenewCount() >= MAX_RENEWALS) {
            throw new IllegalStateException("Bản sách đã đạt số lần gia hạn tối đa (" + MAX_RENEWALS + " lần)");
        }
        if (item.getLoan().getReader().getCardStatus() != CardStatus.ACTIVE) {
            throw new IllegalStateException("Thẻ bạn đọc không còn hoạt động để gia hạn");
        }

        int extraDays = getLoanDaysForReader(item.getLoan().getReader().getReaderType());
        item.setDueDate(item.getDueDate().plusDays(extraDays));
        item.setRenewCount(item.getRenewCount() + 1);
        return toLoanItemResponse(loanItemRepository.save(item));
    }

    @Transactional(readOnly = true)
    public Page<FineResponse> searchFines(Long readerId, FineStatus status, Pageable pageable) {
        return fineRepository.search(readerId, status, pageable).map(this::toFineResponse);
    }

    @Transactional
    public FineResponse resolveFine(Long fineId, FineStatus targetStatus, String staffUsername) {
        if (targetStatus != FineStatus.PAID && targetStatus != FineStatus.WAIVED) {
            throw new IllegalArgumentException("Trạng thái xử lý phạt không hợp lệ");
        }
        Fine fine = fineRepository.findById(fineId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy khoản phạt #" + fineId));

        if (fine.getStatus() != FineStatus.UNPAID) {
            return toFineResponse(fine);
        }

        fine.setStatus(targetStatus);
        fine.setResolvedAt(LocalDateTime.now());
        fine.setResolvedBy(findUser(staffUsername));
        Fine savedFine = fineRepository.save(fine);
        auditService.record(
                staffUsername,
                "RESOLVE_FINE",
                "FINE",
                String.valueOf(savedFine.getId()),
                "Xử lý khoản phạt #" + savedFine.getId() + " sang trạng thái " + targetStatus
        );
        return toFineResponse(savedFine);
    }

    private LoanItemResponse processReturn(LoanItem item, String staffUsername) {
        // Đảm bảo tính idempotent: đã trả rồi thì trả về luôn trạng thái hiện tại
        if (item.getStatus() == LoanItemStatus.RETURNED) {
            return toLoanItemResponse(item);
        }
        if (item.getStatus() == LoanItemStatus.PENDING_BORROW || item.getStatus() == LoanItemStatus.REJECTED) {
            throw new IllegalStateException("Sách chưa được xác nhận cho mượn nên không thể thực hiện trả");
        }

        AppUser staff = findUser(staffUsername);
        LocalDate today = LocalDate.now();

        item.setStatus(LoanItemStatus.RETURNED);
        item.setReturnedAt(LocalDateTime.now());
        item.setReturnedBy(staff);

        BookCopy copy = item.getBookCopy();
        copy.setStatus(CopyStatus.AVAILABLE);
        bookCopyRepository.save(copy);

        if (item.getDueDate() != null && today.isAfter(item.getDueDate()) && isFinesEnabled()) {
            long daysOverdue = ChronoUnit.DAYS.between(item.getDueDate(), today);
            BigDecimal finePerDay = getFinePerDay();
            BigDecimal totalFine = finePerDay.multiply(BigDecimal.valueOf(daysOverdue));

            if (totalFine.compareTo(BigDecimal.ZERO) > 0) {
                Fine fine = Fine.builder()
                        .reader(item.getLoan().getReader())
                        .loanItem(item)
                        .amount(totalFine)
                        .reason("Trả sách quá hạn " + daysOverdue + " ngày (Mã vạch: " + copy.getBarcode() + ")")
                        .status(FineStatus.UNPAID)
                        .build();
                fineRepository.save(fine);
            }
        }

        LoanItem savedItem = loanItemRepository.save(item);
        auditService.record(
                staffUsername,
                "RETURN_BOOK",
                "LOAN_ITEM",
                String.valueOf(savedItem.getId()),
                "Trả bản sách " + copy.getBarcode() + " (phiếu " + savedItem.getLoan().getLoanCode() + ")"
        );
        return toLoanItemResponse(savedItem);
    }

    private AppUser findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản: " + username));
    }

    private int getMaxBooksForReader(ReaderType type) {
        String key = (type == ReaderType.TEACHER || type == ReaderType.STAFF) ? "max_books_teacher" : "max_books_student";
        int fallback = (type == ReaderType.TEACHER || type == ReaderType.STAFF) ? 5 : 3;
        return getIntSetting(key, fallback);
    }

    private int getLoanDaysForReader(ReaderType type) {
        String key = (type == ReaderType.TEACHER || type == ReaderType.STAFF) ? "loan_days_teacher" : "loan_days_student";
        int fallback = (type == ReaderType.TEACHER || type == ReaderType.STAFF) ? 30 : 14;
        return getIntSetting(key, fallback);
    }

    private boolean isFinesEnabled() {
        return settingRepository.findById("fines_enabled")
                .map(s -> Boolean.parseBoolean(s.getSettingValue()))
                .orElse(true);
    }

    private BigDecimal getFinePerDay() {
        return settingRepository.findById("fine_per_day_vnd")
                .map(SystemSetting::getSettingValue)
                .map(BigDecimal::new)
                .orElse(BigDecimal.valueOf(2000));
    }

    private int getIntSetting(String key, int fallback) {
        return settingRepository.findById(key)
                .map(s -> Integer.parseInt(s.getSettingValue()))
                .orElse(fallback);
    }

    private String generateLoanCode() {
        String datePart = LocalDate.now().format(CODE_DATE_FORMAT);
        String randomPart = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return "PM-" + datePart + "-" + randomPart;
    }

    private LoanResponse toLoanResponse(CirculationLoan loan) {
        List<LoanItemResponse> itemDtos = loan.getItems().stream()
                .map(this::toLoanItemResponse)
                .toList();
        return new LoanResponse(
                loan.getId(),
                loan.getLoanCode(),
                loan.getReader().getId(),
                loan.getReader().getReaderCode(),
                loan.getReader().getFullName(),
                loan.getCreatedBy().getUsername(),
                loan.getBorrowedAt(),
                loan.getNote(),
                itemDtos
        );
    }

    private LoanItemResponse toLoanItemResponse(LoanItem item) {
        Reader reader = item.getLoan().getReader();
        return new LoanItemResponse(
                item.getId(),
                item.getLoan().getId(),
                item.getLoan().getLoanCode(),
                item.getBookCopy().getId(),
                item.getBookCopy().getBarcode(),
                item.getBookCopy().getBook().getId(),
                item.getBookCopy().getBook().getTitle(),
                item.getDueDate(),
                item.getReturnedAt(),
                item.getRenewCount(),
                item.getStatus(),
                reader.getReaderCode(),
                reader.getFullName()
        );
    }

    private FineResponse toFineResponse(Fine fine) {
        return new FineResponse(
                fine.getId(),
                fine.getReader().getId(),
                fine.getReader().getReaderCode(),
                fine.getReader().getFullName(),
                fine.getLoanItem() != null ? fine.getLoanItem().getId() : null,
                fine.getAmount(),
                fine.getReason(),
                fine.getStatus(),
                fine.getCreatedAt(),
                fine.getResolvedAt()
        );
    }
}
