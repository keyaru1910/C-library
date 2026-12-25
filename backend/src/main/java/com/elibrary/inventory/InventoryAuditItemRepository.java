package com.elibrary.inventory;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InventoryAuditItemRepository extends JpaRepository<InventoryAuditItem, Long> {
    List<InventoryAuditItem> findByAuditIdOrderByIdAsc(Long auditId);

    Optional<InventoryAuditItem> findByAuditIdAndBarcode(Long auditId, String barcode);

    void deleteByCopyId(Long copyId);

    void deleteByCopyBookId(Long bookId);
}
