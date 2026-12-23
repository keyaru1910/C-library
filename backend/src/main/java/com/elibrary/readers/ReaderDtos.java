package com.elibrary.readers;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

/**
 * Các DTO cho lớp học và hồ sơ bạn đọc.
 */
public final class ReaderDtos {
    private ReaderDtos() {}

    public record SchoolClassRequest(
            @NotBlank(message = "Tên lớp không được để trống")
            @Size(max = 50)
            String name,
            @Size(max = 20)
            String gradeLevel,
            @NotBlank(message = "Năm học không được để trống")
            @Size(max = 20)
            String academicYear,
            boolean active
    ) {}

    public record SchoolClassResponse(
            Long id,
            String name,
            String gradeLevel,
            String academicYear,
            boolean active,
            LocalDateTime createdAt
    ) {}

    public record ReaderRequest(
            @NotBlank(message = "Mã bạn đọc không được để trống")
            @Size(max = 50)
            String readerCode,
            @NotBlank(message = "Họ tên không được để trống")
            @Size(max = 150)
            String fullName,
            @NotNull(message = "Loại bạn đọc không được để trống")
            ReaderType readerType,
            Long classId,
            @Email(message = "Email không hợp lệ")
            @Size(max = 150)
            String email,
            @Size(max = 30)
            String phone,
            CardStatus cardStatus
    ) {}

    public record ReaderResponse(
            Long id,
            String readerCode,
            String fullName,
            ReaderType readerType,
            Long classId,
            String className,
            String academicYear,
            String email,
            String phone,
            CardStatus cardStatus,
            LocalDateTime createdAt
    ) {}
}
