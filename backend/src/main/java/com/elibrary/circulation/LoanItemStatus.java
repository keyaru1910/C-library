package com.elibrary.circulation;

/**
 * Trạng thái của từng bản sách trong phiếu mượn.
 */
public enum LoanItemStatus {
    PENDING_BORROW,
    BORROWED,
    RETURN_REQUESTED,
    RETURNED,
    OVERDUE,
    REJECTED,
    LOST
}
