package com.elibrary.circulation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;

public interface FineRepository extends JpaRepository<Fine, Long> {

    boolean existsByReaderId(Long readerId);

    boolean existsByReaderIdAndStatus(Long readerId, FineStatus status);

    @Query("SELECT COALESCE(SUM(f.amount), 0) FROM Fine f WHERE f.status = :status")
    BigDecimal sumAmountByStatus(@Param("status") FineStatus status);

    @Query(
            value = """
            SELECT f FROM Fine f
            JOIN FETCH f.reader r
            WHERE (:readerId IS NULL OR r.id = :readerId)
              AND (:status IS NULL OR f.status = :status)
            ORDER BY f.createdAt DESC
            """,
            countQuery = """
            SELECT COUNT(f) FROM Fine f
            WHERE (:readerId IS NULL OR f.reader.id = :readerId)
              AND (:status IS NULL OR f.status = :status)
            """
    )
    Page<Fine> search(
            @Param("readerId") Long readerId,
            @Param("status") FineStatus status,
            Pageable pageable
    );
}
