package com.elibrary.readers;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Lớp học hoặc đơn vị công tác theo năm học.
 */
@Entity
@Table(
        name = "classes",
        uniqueConstraints = @UniqueConstraint(name = "uk_classes_name_year", columnNames = {"name", "academic_year"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolClass {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(name = "grade_level", length = 20)
    private String gradeLevel;

    @Column(name = "academic_year", nullable = false, length = 20)
    private String academicYear;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
