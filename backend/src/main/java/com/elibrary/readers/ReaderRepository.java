package com.elibrary.readers;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ReaderRepository extends JpaRepository<Reader, Long> {
    Optional<Reader> findByReaderCode(String readerCode);

    Optional<Reader> findByUserUsername(String username);

    boolean existsByReaderCode(String readerCode);

    @Query(
            value = """
            SELECT r FROM Reader r
            LEFT JOIN FETCH r.schoolClass sc
            WHERE (:classId IS NULL OR sc.id = :classId)
              AND (:readerType IS NULL OR r.readerType = :readerType)
              AND (:cardStatus IS NULL OR r.cardStatus = :cardStatus)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(r.fullName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.readerCode) LIKE LOWER(CONCAT('%', :keyword, '%')))
            """,
            countQuery = """
            SELECT COUNT(r) FROM Reader r
            WHERE (:classId IS NULL OR r.schoolClass.id = :classId)
              AND (:readerType IS NULL OR r.readerType = :readerType)
              AND (:cardStatus IS NULL OR r.cardStatus = :cardStatus)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(r.fullName) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(r.readerCode) LIKE LOWER(CONCAT('%', :keyword, '%')))
            """
    )
    Page<Reader> search(
            @Param("keyword") String keyword,
            @Param("classId") Long classId,
            @Param("readerType") ReaderType readerType,
            @Param("cardStatus") CardStatus cardStatus,
            Pageable pageable
    );
}
