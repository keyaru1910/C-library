package com.elibrary.inventory;

import com.elibrary.catalog.CatalogBook;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Bản sách vật lý gắn mã vạch (barcode) riêng.
 */
@Entity
@Table(name = "book_copies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BookCopy {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "book_id", nullable = false)
    private CatalogBook book;

    @Column(nullable = false, unique = true, length = 64)
    private String barcode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30, columnDefinition = "varchar(30)")
    @Builder.Default
    private CopyStatus status = CopyStatus.AVAILABLE;

    @Column(name = "condition_note", length = 255)
    private String conditionNote;

    @Column(name = "acquired_date")
    private LocalDate acquiredDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
        if (acquiredDate == null) {
            acquiredDate = LocalDate.now();
        }
    }
}
