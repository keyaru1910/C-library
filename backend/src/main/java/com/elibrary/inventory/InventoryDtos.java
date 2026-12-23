package com.elibrary.inventory;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Các DTO quản lý bản sách vật lý và mã vạch.
 */
public final class InventoryDtos {
    private InventoryDtos() {}

    public record BookCopyRequest(
            @NotNull(message = "Vui lòng chọn đầu sách")
            Long bookId,
            @NotBlank(message = "Mã vạch (barcode) không được để trống")
            @Size(max = 64)
            String barcode,
            @Size(max = 255)
            String conditionNote,
            LocalDate acquiredDate
    ) {}

    public record BookCopyStatusUpdateRequest(
            @NotNull(message = "Trạng thái không được để trống")
            CopyStatus status,
            @Size(max = 255)
            String conditionNote
    ) {}

    public record BookCopyResponse(
            Long id,
            Long bookId,
            String bookTitle,
            String bookIsbn,
            String barcode,
            CopyStatus status,
            String conditionNote,
            LocalDate acquiredDate,
            LocalDateTime createdAt
    ) {}
}
