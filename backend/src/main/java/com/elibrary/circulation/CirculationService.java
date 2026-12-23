package com.elibrary.circulation;

import com.elibrary.audit.AuditService;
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

        if (reader.getCardStatus() != CardStatus.ACTIVE) {
            throw new IllegalStateException("Thẻ bạn đọc đang ở trạng thái " + reader.getCardStatus() + ", không thể mượn sách");
        }

        if (fineRepository.existsByReaderIdAndStatus(reader.getId(), FineStatus.UNPAID)) {
            throw new IllegalStateException("Bạn đọc còn khoản phạt chưa thanh toán, vui lòng xử lý trước khi mượn");
        }

        List<String> barcodes = request.barcodes().stream().map(String::trim).toList();
        Set<String> uniqueBarcodes = new LinkedHashSet<>(barcodes);
        if (uniqueBarcodes.size() != barcodes.size()) {
            throw new IllegalArgumentException("Danh sách mã vạch bị trùng lặp trong cùng một phiếu mượn");
        }

        int maxBooks = getMaxBooksForReader(reader.getReaderType());
        long activeCount = loanItemRepository.countByLoanReaderIdAndStatusIn(
                reader.getId(),
                List.of(LoanItemStatus.BORROWED, LoanItemStatus.OVERDUE)
        );
        if (activeCount + uniqueBarcodes.size() > maxBooks) {
            throw new IllegalStateException(
                    "Vượt quá giới hạn mượn (" + activeCount + " đang mượn + " + uniqueBarcodes.size() + " mới > tối đa " + maxBooks + ")"
            );
        }

        int loanDays = getLoanDaysForReader(reader.getReaderType());
        LocalDate dueDate = LocalDate.now().plusDays(loanDays);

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
                        List.of(LoanItemStatus.BORROWED, LoanItemStatus.OVERDUE)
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

        AppUser staff = findUser(staffUsername);
        LocalDate today = LocalDate.now();

        item.setStatus(LoanItemStatus.RETURNED);
        item.setReturnedAt(LocalDateTime.now());
        item.setReturnedBy(staff);

        BookCopy copy = item.getBookCopy();
        copy.setStatus(CopyStatus.AVAILABLE);
        bookCopyRepository.save(copy);

        if (today.isAfter(item.getDueDate()) && isFinesEnabled()) {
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
                item.getStatus()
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
