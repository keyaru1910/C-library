package com.elibrary.circulation;

/**
 * Trạng thái của từng bản sách trong phiếu mượn.
 */
public enum LoanItemStatus {
    BORROWED,
    RETURNED,
    OVERDUE,
    LOST
}
