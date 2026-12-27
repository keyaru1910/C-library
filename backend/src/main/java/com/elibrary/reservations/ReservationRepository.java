package com.elibrary.reservations;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    boolean existsByReaderIdAndBookIdAndStatusIn(Long readerId, Long bookId, Collection<ReservationStatus> statuses);

    void deleteByBookId(Long bookId);

    void deleteByReaderId(Long readerId);

    @Query("SELECT COALESCE(MAX(r.queuePosition), 0) FROM Reservation r WHERE r.book.id = :bookId AND r.status IN :statuses")
    int findMaxQueuePosition(@Param("bookId") Long bookId, @Param("statuses") Collection<ReservationStatus> statuses);

    @Query("""
            SELECT r FROM Reservation r
            JOIN FETCH r.book b
            JOIN FETCH r.reader rd
            WHERE rd.id = :readerId
            ORDER BY r.createdAt DESC
            """)
    List<Reservation> findByReaderId(@Param("readerId") Long readerId);

    @Query(
            value = """
            SELECT r FROM Reservation r
            JOIN FETCH r.book b
            JOIN FETCH r.reader rd
            WHERE (:bookId IS NULL OR b.id = :bookId)
              AND (:status IS NULL OR r.status = :status)
            ORDER BY r.createdAt DESC
            """,
            countQuery = """
            SELECT COUNT(r) FROM Reservation r
            WHERE (:bookId IS NULL OR r.book.id = :bookId)
              AND (:status IS NULL OR r.status = :status)
            """
    )
    Page<Reservation> search(
            @Param("bookId") Long bookId,
            @Param("status") ReservationStatus status,
            Pageable pageable
    );
}
