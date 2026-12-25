package com.elibrary.catalog;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CatalogBookRepository extends JpaRepository<CatalogBook, Long> {

    Optional<CatalogBook> findByIsbn(String isbn);

    @Query("""
            SELECT b FROM CatalogBook b
            WHERE b.isbn IS NOT NULL
              AND UPPER(REPLACE(REPLACE(b.isbn, '-', ''), ' ', '')) = :normalizedIsbn
            """)
    Optional<CatalogBook> findByNormalizedIsbn(@Param("normalizedIsbn") String normalizedIsbn);

    @Query("""
            SELECT DISTINCT b FROM CatalogBook b
            LEFT JOIN b.authors a
            LEFT JOIN b.category c
            WHERE (:includeArchived = true OR b.archived = false)
              AND (:categoryId IS NULL OR c.id = :categoryId)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(b.title) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(COALESCE(b.isbn, '')) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(COALESCE(a.name, '')) LIKE LOWER(CONCAT('%', :keyword, '%')))
            """)
    Page<CatalogBook> search(
            @Param("keyword") String keyword,
            @Param("categoryId") Long categoryId,
            @Param("includeArchived") boolean includeArchived,
            Pageable pageable
    );
}
