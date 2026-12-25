package com.elibrary.inventory;

import com.elibrary.catalog.CatalogBook;
import com.elibrary.catalog.CatalogBookRepository;
import com.elibrary.circulation.LoanItemRepository;
import com.elibrary.inventory.InventoryDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quản lý kho bản sách vật lý và mã vạch (barcode).
 */
@Service
@RequiredArgsConstructor
public class InventoryService {

    private final BookCopyRepository copyRepository;
    private final CatalogBookRepository bookRepository;
    private final LoanItemRepository loanItemRepository;
    private final InventoryAuditItemRepository auditItemRepository;

    @Transactional(readOnly = true)
    public Page<BookCopyResponse> searchCopies(Long bookId, CopyStatus status, String barcode, Pageable pageable) {
        return copyRepository.search(bookId, status, barcode, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public BookCopyResponse getByBarcode(String barcode) {
        BookCopy copy = copyRepository.findByBarcode(barcode.trim())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bản sách với mã vạch: " + barcode));
        return toResponse(copy);
    }

    @Transactional
    public BookCopyResponse createCopy(BookCopyRequest request) {
        String normalizedBarcode = request.barcode().trim();
        if (copyRepository.existsByBarcode(normalizedBarcode)) {
            throw new IllegalArgumentException("Mã vạch đã tồn tại: " + normalizedBarcode);
        }

        CatalogBook book = bookRepository.findById(request.bookId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + request.bookId()));

        BookCopy copy = BookCopy.builder()
                .book(book)
                .barcode(normalizedBarcode)
                .status(CopyStatus.AVAILABLE)
                .conditionNote(request.conditionNote())
                .acquiredDate(request.acquiredDate())
                .build();

        return toResponse(copyRepository.save(copy));
    }

    @Transactional
    public void deleteCopy(Long id) {
        BookCopy copy = copyRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bản sách #" + id));
        if (copy.getStatus() == CopyStatus.BORROWED) {
            throw new IllegalStateException("Không thể xóa bản sách đang được mượn");
        }
        if (loanItemRepository.existsByBookCopyId(id)) {
            throw new IllegalStateException("Bản sách đã có lịch sử mượn/trả, không thể xóa");
        }
        auditItemRepository.deleteByCopyId(id);
        copyRepository.delete(copy);
    }

    @Transactional
    public BookCopyResponse updateStatus(Long id, BookCopyStatusUpdateRequest request) {
        BookCopy copy = copyRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bản sách #" + id));
        copy.setStatus(request.status());
        if (request.conditionNote() != null) {
            copy.setConditionNote(request.conditionNote());
        }
        return toResponse(copyRepository.save(copy));
    }

    @Transactional
    public void deleteCopy(Long id) {
        BookCopy copy = copyRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bản sách #" + id));
        if (copy.getStatus() == CopyStatus.BORROWED) {
            throw new IllegalStateException("Không thể xóa bản sách đang được mượn");
        }
        if (loanItemRepository.existsByBookCopyId(id)) {
            throw new IllegalStateException("Bản sách đã có lịch sử mượn/trả, không thể xóa");
        }
        auditItemRepository.deleteByCopyId(id);
        copyRepository.delete(copy);
    }

    private BookCopyResponse toResponse(BookCopy copy) {
        return new BookCopyResponse(
                copy.getId(),
                copy.getBook().getId(),
                copy.getBook().getTitle(),
                copy.getBook().getIsbn(),
                copy.getBarcode(),
                copy.getStatus(),
                copy.getConditionNote(),
                copy.getAcquiredDate(),
                copy.getCreatedAt()
        );
    }
}
