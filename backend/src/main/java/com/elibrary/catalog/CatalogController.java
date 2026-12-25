package com.elibrary.catalog;

import com.elibrary.catalog.CatalogDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * API danh mục đầu sách, tác giả, thể loại và nhà xuất bản.
 */
@RestController
@RequestMapping("/api/v1/catalog")
@RequiredArgsConstructor
public class CatalogController {

    private final CatalogService catalogService;
    private final IsbnLookupService isbnLookupService;
    private final BookImageAnalysisService bookImageAnalysisService;

    @GetMapping("/isbn/{isbn}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public IsbnLookupResponse lookupByIsbn(@PathVariable String isbn) {
        return isbnLookupService.lookup(isbn);
    }

    @PostMapping(value = "/analyze-images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public BookImageAnalysisResponse analyzeBookImages(
            @RequestPart("frontImage") MultipartFile frontImage,
            @RequestPart(value = "backImage", required = false) MultipartFile backImage
    ) {
        return bookImageAnalysisService.analyzeBookImages(frontImage, backImage);
    }

    @GetMapping("/books")
    public Page<CatalogBookResponse> searchBooks(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(defaultValue = "false") boolean includeArchived,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return catalogService.searchBooks(keyword, categoryId, includeArchived, pageable);
    }

    @GetMapping("/books/{id}")
    public CatalogBookResponse getBook(@PathVariable Long id) {
        return catalogService.getBook(id);
    }

    @PostMapping("/books")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public CatalogBookResponse createBook(@Valid @RequestBody CatalogBookRequest request) {
        return catalogService.createBook(request);
    }

    @PutMapping("/books/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public CatalogBookResponse updateBook(@PathVariable Long id, @Valid @RequestBody CatalogBookRequest request) {
        return catalogService.updateBook(id, request);
    }

    @DeleteMapping("/books/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public void deleteBook(@PathVariable Long id) {
        catalogService.deleteBook(id);
    }

    @GetMapping("/authors")
    public List<AuthorDto> listAuthors() {
        return catalogService.listAuthors();
    }

    @PostMapping("/authors")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public AuthorDto createAuthor(@Valid @RequestBody SimpleNameRequest request) {
        return catalogService.createAuthor(request);
    }

    @GetMapping("/categories")
    public List<CategoryDto> listCategories() {
        return catalogService.listCategories();
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public CategoryDto createCategory(@Valid @RequestBody SimpleNameRequest request) {
        return catalogService.createCategory(request);
    }

    @GetMapping("/publishers")
    public List<PublisherDto> listPublishers() {
        return catalogService.listPublishers();
    }

    @PostMapping("/publishers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public PublisherDto createPublisher(@Valid @RequestBody SimpleNameRequest request) {
        return catalogService.createPublisher(request);
    }
}
