package com.elibrary.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Các DTO cho danh mục đầu sách, tác giả, thể loại và nhà xuất bản.
 */
public final class CatalogDtos {
    private CatalogDtos() {}

    public record AuthorDto(Long id, String name) {}

    public record CategoryDto(Long id, String name, String description) {}

    public record PublisherDto(Long id, String name, String address) {}

    public record SimpleNameRequest(
            @NotBlank(message = "Tên không được để trống")
            @Size(max = 150)
            String name,
            @Size(max = 500)
            String descriptionOrAddress
    ) {}

    public record CatalogBookRequest(
            @Size(max = 64)
            String isbn,
            @NotBlank(message = "Tên sách không được để trống")
            @Size(max = 255)
            String title,
            @Size(max = 2000)
            String description,
            Long categoryId,
            Long publisherId,
            Integer publishYear,
            @Size(max = 100)
            String shelfLocation,
            List<Long> authorIds,
            boolean archived
    ) {}

    public record CatalogBookResponse(
            Long id,
            String isbn,
            String title,
            String description,
            CategoryDto category,
            PublisherDto publisher,
            Integer publishYear,
            String shelfLocation,
            boolean archived,
            List<AuthorDto> authors,
            long totalCopies,
            long availableCopies,
            LocalDateTime createdAt
    ) {}

    public record IsbnLookupResponse(
            String isbn,
            boolean existsInCatalog,
            CatalogBookResponse existingBook,
            String suggestedTitle,
            String suggestedDescription,
            List<String> suggestedAuthors,
            String suggestedPublisher,
            Integer suggestedPublishYear,
            String source
    ) {}

    public record BookImageAnalysisResponse(
            String provider,
            String title,
            List<String> authors,
            String publisher,
            Integer publishYear,
            String isbn,
            String description,
            List<CatalogBookResponse> matchedBooks
    ) {}
}
