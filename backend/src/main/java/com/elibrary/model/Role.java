package com.elibrary.model;

/**
 * Vai trò người dùng trong hệ thống thư viện trường học.
 */
public enum Role {
    ADMIN,
    LIBRARIAN,
    TEACHER,
    STUDENT,
    MANAGEMENT,
    /** Giữ lại để tương thích dữ liệu cũ trước khi chuyển sang STUDENT/TEACHER */
    MEMBER
}
