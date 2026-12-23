-- V3: Nghiệp vụ mượn, trả, gia hạn và xử lý phạt quá hạn (MySQL 8.4)

CREATE TABLE IF NOT EXISTS loans (
    id BIGINT NOT NULL AUTO_INCREMENT,
    loan_code VARCHAR(50) NOT NULL,
    reader_id BIGINT NOT NULL,
    created_by_user_id BIGINT NOT NULL,
    borrowed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    note VARCHAR(500) NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_loans_code UNIQUE (loan_code),
    CONSTRAINT fk_loans_reader FOREIGN KEY (reader_id) REFERENCES readers (id),
    CONSTRAINT fk_loans_created_by FOREIGN KEY (created_by_user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loan_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    loan_id BIGINT NOT NULL,
    book_copy_id BIGINT NOT NULL,
    due_date DATE NOT NULL,
    returned_at DATETIME(6) NULL,
    returned_by_user_id BIGINT NULL,
    renew_count INT NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_loan_items_loan FOREIGN KEY (loan_id) REFERENCES loans (id) ON DELETE CASCADE,
    CONSTRAINT fk_loan_items_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies (id),
    CONSTRAINT fk_loan_items_returned_by FOREIGN KEY (returned_by_user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_loan_items_status_due ON loan_items (status, due_date);

CREATE TABLE IF NOT EXISTS fines (
    id BIGINT NOT NULL AUTO_INCREMENT,
    reader_id BIGINT NOT NULL,
    loan_item_id BIGINT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'UNPAID',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    resolved_at DATETIME(6) NULL,
    resolved_by_user_id BIGINT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_fines_reader FOREIGN KEY (reader_id) REFERENCES readers (id),
    CONSTRAINT fk_fines_loan_item FOREIGN KEY (loan_item_id) REFERENCES loan_items (id),
    CONSTRAINT fk_fines_resolved_by FOREIGN KEY (resolved_by_user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
