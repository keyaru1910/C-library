package com.elibrary.inventory;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Các DTO cho nghiệp vụ kiểm kê kho sách theo kệ.
 */
public final class InventoryAuditDtos {
    private InventoryAuditDtos() {}

    public record CreateAuditRequest(
            @Size(max = 100)
            String shelfLocation
    ) {}

    public record AuditScanRequest(
            @NotBlank(message = "Mã vạch không được để trống")
            @Size(max = 64)
            String barcode
    ) {}

    public record InventoryAuditItemResponse(
            Long id,
            Long copyId,
            String barcode,
            String bookTitle,
            String expectedShelf,
            AuditItemMatchStatus matchStatus,
            LocalDateTime scannedAt,
            String note
    ) {}

    public record InventoryAuditSummary(
            long matchedCount,
            long missingCount,
            long unexpectedCount,
            long totalExpected
    ) {}

    public record InventoryAuditResponse(
            Long id,
            String auditCode,
            String shelfLocation,
            InventoryAuditStatus status,
            String createdByUsername,
            LocalDateTime createdAt,
            LocalDateTime completedAt,
            InventoryAuditSummary summary,
            List<InventoryAuditItemResponse> items
    ) {}
}
