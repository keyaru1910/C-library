-- V6: Hỗ trợ luồng yêu cầu mượn chờ duyệt (due_date có thể NULL cho đến khi admin xác nhận và điền hạn trả)

ALTER TABLE loan_items
    MODIFY COLUMN due_date DATE NULL;
