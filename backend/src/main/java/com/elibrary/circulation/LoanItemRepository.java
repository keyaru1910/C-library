package com.elibrary.circulation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LoanItemRepository extends JpaRepository<LoanItem, Long> {

    long countByLoanReaderIdAndStatusIn(Long readerId, Collection<LoanItemStatus> statuses);

    boolean existsByBookCopyId(Long bookCopyId);

    boolean existsByBookCopyBookId(Long bookId);

    Optional<LoanItem> findByIdAndLoanId(Long id, Long loanId);

    @Query("""
            SELECT li FROM LoanItem li
            JOIN FETCH li.bookCopy bc
            JOIN FETCH bc.book
            JOIN FETCH li.loan l
            JOIN FETCH l.reader
            WHERE bc.barcode = :barcode
              AND li.status IN :statuses
            """)
    Optional<LoanItem> findActiveByCopyBarcode(
            @Param("barcode") String barcode,
            @Param("statuses") Collection<LoanItemStatus> statuses
    );

    @Query(
            value = """
            SELECT li FROM LoanItem li
            JOIN FETCH li.bookCopy bc
            JOIN FETCH bc.book
            JOIN FETCH li.loan l
            WHERE l.reader.id = :readerId
              AND (:status IS NULL OR li.status = :status)
            ORDER BY l.borrowedAt DESC
            """,
            countQuery = """
            SELECT COUNT(li) FROM LoanItem li
            WHERE li.loan.reader.id = :readerId
              AND (:status IS NULL OR li.status = :status)
            """
    )
    Page<LoanItem> findByReaderId(
            @Param("readerId") Long readerId,
            @Param("status") LoanItemStatus status,
            Pageable pageable
    );
    @Query("""
            SELECT li FROM LoanItem li
            JOIN FETCH li.bookCopy bc
            JOIN FETCH bc.book b
            JOIN FETCH li.loan l
            JOIN FETCH l.reader r
            WHERE li.status IN :statuses
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(b.title) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(bc.barcode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(l.loanCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.readerCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')))
            ORDER BY l.borrowedAt DESC
            """)
    List<LoanItem> searchByStatusesAndKeyword(
            @Param("statuses") Collection<LoanItemStatus> statuses,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    @Query("""
            SELECT li FROM LoanItem li
            JOIN FETCH li.bookCopy bc
            JOIN FETCH bc.book b
            JOIN FETCH li.loan l
            JOIN FETCH l.reader r
            WHERE li.status IN :statuses
            ORDER BY l.borrowedAt DESC
            """)
    List<LoanItem> findByStatusInWithDetails(@Param("statuses") Collection<LoanItemStatus> statuses);

    @Query("""
            SELECT li FROM LoanItem li
            JOIN FETCH li.bookCopy bc
            JOIN FETCH bc.book b
            JOIN FETCH li.loan l
            JOIN FETCH l.reader r
            LEFT JOIN FETCH r.schoolClass sc
            WHERE (li.status = 'OVERDUE' OR (li.status = 'BORROWED' AND li.dueDate IS NOT NULL AND li.dueDate < :today))
            ORDER BY li.dueDate ASC
            """)
    List<LoanItem> findOverdueItems(@Param("today") LocalDate today);
}
