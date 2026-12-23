package com.elibrary.reservations;

/**
 * Trạng thái yêu cầu đặt trước sách.
 */
public enum ReservationStatus {
    WAITING,
    READY,
    FULFILLED,
    CANCELLED,
    EXPIRED
}
