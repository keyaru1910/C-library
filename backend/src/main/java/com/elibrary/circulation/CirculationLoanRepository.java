package com.elibrary.circulation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CirculationLoanRepository extends JpaRepository<CirculationLoan, Long> {

    boolean existsByReaderId(Long readerId);

    @Query(
            value = """
            SELECT l FROM CirculationLoan l
            JOIN FETCH l.reader r
            WHERE (:readerId IS NULL OR r.id = :readerId)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(l.loanCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.readerCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')))
            ORDER BY l.borrowedAt DESC
            """,
            countQuery = """
            SELECT COUNT(l) FROM CirculationLoan l
            WHERE (:readerId IS NULL OR l.reader.id = :readerId)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(l.loanCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(l.reader.readerCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(l.reader.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')))
            """
    )
    Page<CirculationLoan> search(
            @Param("readerId") Long readerId,
            @Param("keyword") String keyword,
            Pageable pageable
    );
}
