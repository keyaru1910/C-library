package com.elibrary.inventory;

import com.elibrary.audit.AuditService;
import com.elibrary.inventory.InventoryAuditDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Xử lý nghiệp vụ kiểm kê kho sách theo phiên (khớp, thiếu, dư/sai kệ).
 */
@Service
@RequiredArgsConstructor
public class InventoryAuditService {

    private final InventoryAuditRepository auditRepository;
    private final InventoryAuditItemRepository auditItemRepository;
    private final BookCopyRepository bookCopyRepository;
    private final AuditService auditService;

    @Transactional
    public InventoryAuditResponse createAudit(CreateAuditRequest request, String username) {
        String shelf = request != null && request.shelfLocation() != null
                ? request.shelfLocation().trim()
                : "";
        String normalizedShelf = shelf.isEmpty() ? null : shelf;

        String auditCode = "AUD-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss"));
        InventoryAudit audit = auditRepository.save(InventoryAudit.builder()
                .auditCode(auditCode)
                .shelfLocation(normalizedShelf)
                .status(InventoryAuditStatus.IN_PROGRESS)
                .createdByUsername(username)
                .build());

        List<BookCopy> expectedCopies = bookCopyRepository.findForAudit(CopyStatus.AVAILABLE, normalizedShelf);
        List<InventoryAuditItem> items = expectedCopies.stream()
                .map(copy -> InventoryAuditItem.builder()
                        .audit(audit)
                        .copy(copy)
                        .barcode(copy.getBarcode())
                        .bookTitle(copy.getBook().getTitle())
                        .expectedShelf(copy.getBook().getShelfLocation())
                        .matchStatus(AuditItemMatchStatus.MISSING)
                        .build())
                .toList();

        if (!items.isEmpty()) {
            auditItemRepository.saveAll(items);
        }

        auditService.record(username, "CREATE_AUDIT", "INVENTORY_AUDIT", audit.getAuditCode(),
                "Kệ: " + (normalizedShelf != null ? normalizedShelf : "Toàn kho") + ", dự kiến: " + items.size());

        return getAudit(audit.getId());
    }

    @Transactional(readOnly = true)
    public List<InventoryAuditResponse> listAudits() {
        return auditRepository.findTop20ByOrderByCreatedAtDesc().stream()
                .map(audit -> toResponse(audit, auditItemRepository.findByAuditIdOrderByIdAsc(audit.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public InventoryAuditResponse getAudit(Long id) {
        InventoryAudit audit = auditRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiên kiểm kê #" + id));
        List<InventoryAuditItem> items = auditItemRepository.findByAuditIdOrderByIdAsc(id);
        return toResponse(audit, items);
    }

    @Transactional
    public InventoryAuditResponse scanBarcode(Long auditId, String rawBarcode) {
        InventoryAudit audit = auditRepository.findById(auditId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiên kiểm kê #" + auditId));
        if (audit.getStatus() != InventoryAuditStatus.IN_PROGRESS) {
            throw new IllegalArgumentException("Phiên kiểm kê đã kết thúc, không thể quét thêm");
        }

        String barcode = rawBarcode.trim();
        var existingItemOpt = auditItemRepository.findByAuditIdAndBarcode(auditId, barcode);

        if (existingItemOpt.isPresent()) {
            InventoryAuditItem item = existingItemOpt.get();
            if (item.getMatchStatus() == AuditItemMatchStatus.MISSING) {
                item.setMatchStatus(AuditItemMatchStatus.MATCHED);
                item.setScannedAt(LocalDateTime.now());
                auditItemRepository.save(item);
            }
            return getAudit(auditId);
        }

        // Không nằm trong danh sách dự kiến -> ghi nhận UNEXPECTED (sai kệ / đang mượn / mã lạ)
        var copyOpt = bookCopyRepository.findByBarcode(barcode);
        InventoryAuditItem unexpected;
        if (copyOpt.isPresent()) {
            BookCopy copy = copyOpt.get();
            String shelfInfo = copy.getBook().getShelfLocation();
            String note = copy.getStatus() != CopyStatus.AVAILABLE
                    ? "Trạng thái hệ thống: " + copy.getStatus().name()
                    : "Sai kệ (Hệ thống: " + (shelfInfo != null ? shelfInfo : "Chưa gán kệ") + ")";
            unexpected = InventoryAuditItem.builder()
                    .audit(audit)
                    .copy(copy)
                    .barcode(barcode)
                    .bookTitle(copy.getBook().getTitle())
                    .expectedShelf(shelfInfo)
                    .matchStatus(AuditItemMatchStatus.UNEXPECTED)
                    .scannedAt(LocalDateTime.now())
                    .note(note)
                    .build();
        } else {
            unexpected = InventoryAuditItem.builder()
                    .audit(audit)
                    .barcode(barcode)
                    .bookTitle("Không rõ (chưa có trong hệ thống)")
                    .matchStatus(AuditItemMatchStatus.UNEXPECTED)
                    .scannedAt(LocalDateTime.now())
                    .note("Mã vạch chưa được đăng ký")
                    .build();
        }

        auditItemRepository.save(unexpected);
        return getAudit(auditId);
    }

    @Transactional
    public InventoryAuditResponse completeAudit(Long auditId, String username) {
        InventoryAudit audit = auditRepository.findById(auditId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiên kiểm kê #" + auditId));
        if (audit.getStatus() != InventoryAuditStatus.COMPLETED) {
            audit.setStatus(InventoryAuditStatus.COMPLETED);
            audit.setCompletedAt(LocalDateTime.now());
            auditRepository.save(audit);
            auditService.record(username, "COMPLETE_AUDIT", "INVENTORY_AUDIT", audit.getAuditCode(), "Đã chốt phiên kiểm kê");
        }
        return getAudit(auditId);
    }

    private InventoryAuditResponse toResponse(InventoryAudit audit, List<InventoryAuditItem> items) {
        long matched = items.stream().filter(i -> i.getMatchStatus() == AuditItemMatchStatus.MATCHED).count();
        long missing = items.stream().filter(i -> i.getMatchStatus() == AuditItemMatchStatus.MISSING).count();
        long unexpected = items.stream().filter(i -> i.getMatchStatus() == AuditItemMatchStatus.UNEXPECTED).count();

        List<InventoryAuditItemResponse> itemDtos = items.stream()
                .map(i -> new InventoryAuditItemResponse(
                        i.getId(),
                        i.getCopy() != null ? i.getCopy().getId() : null,
                        i.getBarcode(),
                        i.getBookTitle(),
                        i.getExpectedShelf(),
                        i.getMatchStatus(),
                        i.getScannedAt(),
                        i.getNote()
                ))
                .toList();

        return new InventoryAuditResponse(
                audit.getId(),
                audit.getAuditCode(),
                audit.getShelfLocation(),
                audit.getStatus(),
                audit.getCreatedByUsername(),
                audit.getCreatedAt(),
                audit.getCompletedAt(),
                new InventoryAuditSummary(matched, missing, unexpected, matched + missing),
                itemDtos
        );
    }
}
