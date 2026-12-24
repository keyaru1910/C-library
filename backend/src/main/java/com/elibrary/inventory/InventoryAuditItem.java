package com.elibrary.inventory;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Từng bản sao sách trong một phiên kiểm kê kho.
 */
@Entity
@Table(name = "inventory_audit_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InventoryAuditItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "audit_id", nullable = false)
    private InventoryAudit audit;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "copy_id")
    private BookCopy copy;

    @Column(nullable = false, length = 64)
    private String barcode;

    @Column(name = "book_title", length = 255)
    private String bookTitle;

    @Column(name = "expected_shelf", length = 100)
    private String expectedShelf;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_status", nullable = false, length = 30, columnDefinition = "varchar(30)")
    @Builder.Default
    private AuditItemMatchStatus matchStatus = AuditItemMatchStatus.MISSING;

    @Column(name = "scanned_at")
    private LocalDateTime scannedAt;

    @Column(length = 255)
    private String note;
}
