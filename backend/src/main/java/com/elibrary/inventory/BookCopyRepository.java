package com.elibrary.inventory;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface BookCopyRepository extends JpaRepository<BookCopy, Long> {
    Optional<BookCopy> findByBarcode(String barcode);

    /**
     * Khóa bi quan bản ghi bản sách khi thực hiện giao dịch mượn/trả để tránh mượn trùng.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM BookCopy c JOIN FETCH c.book WHERE c.barcode = :barcode")
    Optional<BookCopy> findByBarcodeForUpdate(@Param("barcode") String barcode);

    /**
     * Khóa bi quan một bản sách đang sẵn sàng của đầu sách để phục vụ bạn đọc tự mượn.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM BookCopy c JOIN FETCH c.book b WHERE b.id = :bookId AND c.status = :status ORDER BY c.id ASC")
    List<BookCopy> findAvailableByBookIdForUpdate(
            @Param("bookId") Long bookId,
            @Param("status") CopyStatus status,
            Pageable pageable
    );

    boolean existsByBarcode(String barcode);

    long countByBookId(Long bookId);

    long countByStatus(CopyStatus status);

    long countByBookIdAndStatus(Long bookId, CopyStatus status);

    void deleteByBookId(Long bookId);

    @Query("""
            SELECT c FROM BookCopy c
            JOIN FETCH c.book b
            WHERE c.status = :status
              AND b.archived = false
              AND (:shelfLocation IS NULL OR :shelfLocation = '' OR LOWER(COALESCE(b.shelfLocation, '')) = LOWER(:shelfLocation))
            """)
    List<BookCopy> findForAudit(
            @Param("status") CopyStatus status,
            @Param("shelfLocation") String shelfLocation
    );

    @Query(
            value = """
            SELECT c FROM BookCopy c
            JOIN FETCH c.book b
            WHERE (:bookId IS NULL OR b.id = :bookId)
              AND (:status IS NULL OR c.status = :status)
              AND (:barcode IS NULL OR :barcode = '' OR LOWER(c.barcode) LIKE LOWER(CONCAT('%', :barcode, '%')))
            """,
            countQuery = """
            SELECT COUNT(c) FROM BookCopy c
            WHERE (:bookId IS NULL OR c.book.id = :bookId)
              AND (:status IS NULL OR c.status = :status)
              AND (:barcode IS NULL OR :barcode = '' OR LOWER(c.barcode) LIKE LOWER(CONCAT('%', :barcode, '%')))
            """
    )
    Page<BookCopy> search(
            @Param("bookId") Long bookId,
            @Param("status") CopyStatus status,
            @Param("barcode") String barcode,
            Pageable pageable
    );
}
