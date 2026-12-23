package com.elibrary.inventory;

/**
 * Trạng thái của từng bản sách vật lý.
 */
public enum CopyStatus {
    AVAILABLE,
    BORROWED,
    RESERVED,
    LOST,
    DAMAGED,
    RETIRED
}
