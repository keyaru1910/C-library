package com.elibrary.reservations;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;

/**
 * Các DTO cho chức năng đặt trước sách.
 */
public final class ReservationDtos {
    private ReservationDtos() {}

    public record CreateReservationRequest(
            @NotNull(message = "Vui lòng chọn đầu sách cần đặt trước")
            Long bookId
    ) {}

    public record ReservationResponse(
            Long id,
            Long bookId,
            String bookTitle,
            Long readerId,
            String readerCode,
            String readerName,
            int queuePosition,
            ReservationStatus status,
            LocalDateTime createdAt,
            LocalDateTime notifiedAt,
            LocalDateTime expiresAt
    ) {}
}
