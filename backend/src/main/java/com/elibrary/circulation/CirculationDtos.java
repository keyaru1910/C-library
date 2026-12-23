package com.elibrary.circulation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Các DTO cho nghiệp vụ mượn, trả, gia hạn và xử lý phạt.
 */
public final class CirculationDtos {
    private CirculationDtos() {}

    public record CreateLoanRequest(
            @NotBlank(message = "Mã bạn đọc không được để trống")
            String readerCode,
            @NotEmpty(message = "Vui lòng quét ít nhất 1 mã vạch sách")
            List<@NotBlank(message = "Mã vạch không được để trống") String> barcodes,
            @Size(max = 500)
            String note
    ) {}

    public record ReturnByBarcodeRequest(
            @NotBlank(message = "Mã vạch bản sách không được để trống")
            String barcode
    ) {}

    public record LoanItemResponse(
            Long id,
            Long loanId,
            String loanCode,
            Long copyId,
            String barcode,
            Long bookId,
            String bookTitle,
            LocalDate dueDate,
            LocalDateTime returnedAt,
            int renewCount,
            LoanItemStatus status
    ) {}

    public record LoanResponse(
            Long id,
            String loanCode,
            Long readerId,
            String readerCode,
            String readerName,
            String createdByUsername,
            LocalDateTime borrowedAt,
            String note,
            List<LoanItemResponse> items
    ) {}

    public record FineResponse(
            Long id,
            Long readerId,
            String readerCode,
            String readerName,
            Long loanItemId,
            BigDecimal amount,
            String reason,
            FineStatus status,
            LocalDateTime createdAt,
            LocalDateTime resolvedAt
    ) {}
}
