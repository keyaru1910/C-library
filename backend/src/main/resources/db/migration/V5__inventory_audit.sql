-- V5: Kiểm kê kho sách theo phiên và từng bản sao (MySQL 8.4)

CREATE TABLE IF NOT EXISTS inventory_audits (
    id BIGINT NOT NULL AUTO_INCREMENT,
    audit_code VARCHAR(50) NOT NULL UNIQUE,
    shelf_location VARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    created_by_username VARCHAR(50) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    completed_at DATETIME(6) NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_audit_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    audit_id BIGINT NOT NULL,
    copy_id BIGINT NULL,
    barcode VARCHAR(64) NOT NULL,
    book_title VARCHAR(255) NULL,
    expected_shelf VARCHAR(100) NULL,
    match_status VARCHAR(30) NOT NULL DEFAULT 'MISSING',
    scanned_at DATETIME(6) NULL,
    note VARCHAR(255) NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_audit_item_barcode UNIQUE (audit_id, barcode),
    CONSTRAINT fk_audit_items_audit FOREIGN KEY (audit_id) REFERENCES inventory_audits (id) ON DELETE CASCADE,
    CONSTRAINT fk_audit_items_copy FOREIGN KEY (copy_id) REFERENCES book_copies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_inventory_audit_items_status ON inventory_audit_items (audit_id, match_status);
