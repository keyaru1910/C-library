package com.elibrary.catalog;

import com.elibrary.catalog.CatalogDtos.*;
import com.elibrary.circulation.LoanItemRepository;
import com.elibrary.inventory.BookCopyRepository;
import com.elibrary.inventory.CopyStatus;
import com.elibrary.inventory.InventoryAuditItemRepository;
import com.elibrary.reservations.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Xử lý nghiệp vụ danh mục đầu sách, tác giả, thể loại và nhà xuất bản.
 */
@Service
@RequiredArgsConstructor
public class CatalogService {

    private final CatalogBookRepository bookRepository;
    private final AuthorRepository authorRepository;
    private final CategoryRepository categoryRepository;
    private final PublisherRepository publisherRepository;
    private final BookCopyRepository bookCopyRepository;
    private final LoanItemRepository loanItemRepository;
    private final InventoryAuditItemRepository auditItemRepository;
    private final ReservationRepository reservationRepository;

    @Transactional(readOnly = true)
    public Page<CatalogBookResponse> searchBooks(String keyword, Long categoryId, boolean includeArchived, Pageable pageable) {
        return bookRepository.search(keyword, categoryId, includeArchived, pageable).map(this::toBookResponse);
    }

    @Transactional(readOnly = true)
    public CatalogBookResponse getBook(Long id) {
        CatalogBook book = bookRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + id));
        return toBookResponse(book);
    }

    @Transactional
    public CatalogBookResponse createBook(CatalogBookRequest request) {
        CatalogBook book = new CatalogBook();
        applyBookFields(book, request);
        return toBookResponse(bookRepository.save(book));
    }

    @Transactional
    public void deleteBook(Long id) {
        CatalogBook book = bookRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + id));
        if (bookCopyRepository.countByBookIdAndStatus(id, CopyStatus.BORROWED) > 0) {
            throw new IllegalStateException("Không thể xóa đầu sách vì đang có bản sách được mượn");
        }
        if (loanItemRepository.existsByBookCopyBookId(id)) {
            throw new IllegalStateException("Đầu sách đã có lịch sử mượn/trả, không thể xóa");
        }
        auditItemRepository.deleteByCopyBookId(id);
        reservationRepository.deleteByBookId(id);
        bookCopyRepository.deleteByBookId(id);
        bookRepository.delete(book);
    }

    @Transactional
    public CatalogBookResponse updateBook(Long id, CatalogBookRequest request) {
        CatalogBook book = bookRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + id));
        applyBookFields(book, request);
        return toBookResponse(bookRepository.save(book));
    }

    @Transactional
    public void deleteBook(Long id) {
        CatalogBook book = bookRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + id));
        if (bookCopyRepository.countByBookIdAndStatus(id, CopyStatus.BORROWED) > 0) {
            throw new IllegalStateException("Không thể xóa đầu sách vì đang có bản sách được mượn");
        }
        if (loanItemRepository.existsByBookCopyBookId(id)) {
            throw new IllegalStateException("Đầu sách đã có lịch sử mượn/trả, không thể xóa");
        }
        auditItemRepository.deleteByCopyBookId(id);
        reservationRepository.deleteByBookId(id);
        bookCopyRepository.deleteByBookId(id);
        bookRepository.delete(book);
    }

    @Transactional(readOnly = true)
    public List<AuthorDto> listAuthors() {
        return authorRepository.findAll().stream()
                .map(a -> new AuthorDto(a.getId(), a.getName()))
                .toList();
    }

    @Transactional
    public AuthorDto createAuthor(SimpleNameRequest request) {
        String name = request.name().trim();
        authorRepository.findByNameIgnoreCase(name).ifPresent(a -> {
            throw new IllegalArgumentException("Tác giả đã tồn tại: " + name);
        });
        Author saved = authorRepository.save(Author.builder().name(name).build());
        return new AuthorDto(saved.getId(), saved.getName());
    }

    @Transactional(readOnly = true)
    public List<CategoryDto> listCategories() {
        return categoryRepository.findAll().stream()
                .map(c -> new CategoryDto(c.getId(), c.getName(), c.getDescription()))
                .toList();
    }

    @Transactional
    public CategoryDto createCategory(SimpleNameRequest request) {
        String name = request.name().trim();
        categoryRepository.findByNameIgnoreCase(name).ifPresent(c -> {
            throw new IllegalArgumentException("Thể loại đã tồn tại: " + name);
        });
        Category saved = categoryRepository.save(
                Category.builder().name(name).description(request.descriptionOrAddress()).build()
        );
        return new CategoryDto(saved.getId(), saved.getName(), saved.getDescription());
    }

    @Transactional(readOnly = true)
    public List<PublisherDto> listPublishers() {
        return publisherRepository.findAll().stream()
                .map(p -> new PublisherDto(p.getId(), p.getName(), p.getAddress()))
                .toList();
    }

    @Transactional
    public PublisherDto createPublisher(SimpleNameRequest request) {
        String name = request.name().trim();
        publisherRepository.findByNameIgnoreCase(name).ifPresent(p -> {
            throw new IllegalArgumentException("Nhà xuất bản đã tồn tại: " + name);
        });
        Publisher saved = publisherRepository.save(
                Publisher.builder().name(name).address(request.descriptionOrAddress()).build()
        );
        return new PublisherDto(saved.getId(), saved.getName(), saved.getAddress());
    }

    private void applyBookFields(CatalogBook book, CatalogBookRequest request) {
        String normalizedIsbn = (request.isbn() == null || request.isbn().isBlank()) ? null : request.isbn().trim();
        book.setIsbn(normalizedIsbn);
        book.setTitle(request.title().trim());
        book.setDescription(request.description());
        book.setPublishYear(request.publishYear());
        book.setShelfLocation(request.shelfLocation());
        book.setArchived(request.archived());

        if (request.categoryId() != null) {
            Category category = categoryRepository.findById(request.categoryId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thể loại #" + request.categoryId()));
            book.setCategory(category);
        } else {
            book.setCategory(null);
        }

        if (request.publisherId() != null) {
            Publisher publisher = publisherRepository.findById(request.publisherId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy nhà xuất bản #" + request.publisherId()));
            book.setPublisher(publisher);
        } else {
            book.setPublisher(null);
        }

        Set<Author> authors = new HashSet<>();
        if (request.authorIds() != null && !request.authorIds().isEmpty()) {
            authors.addAll(authorRepository.findAllById(request.authorIds()));
        }
        book.setAuthors(authors);
    }

    private CatalogBookResponse toBookResponse(CatalogBook book) {
        CategoryDto categoryDto = book.getCategory() == null
                ? null
                : new CategoryDto(book.getCategory().getId(), book.getCategory().getName(), book.getCategory().getDescription());
        PublisherDto publisherDto = book.getPublisher() == null
                ? null
                : new PublisherDto(book.getPublisher().getId(), book.getPublisher().getName(), book.getPublisher().getAddress());
        List<AuthorDto> authorDtos = book.getAuthors().stream()
                .map(a -> new AuthorDto(a.getId(), a.getName()))
                .toList();

        long totalCopies = bookCopyRepository.countByBookId(book.getId());
        long availableCopies = bookCopyRepository.countByBookIdAndStatus(book.getId(), CopyStatus.AVAILABLE);

        return new CatalogBookResponse(
                book.getId(),
                book.getIsbn(),
                book.getTitle(),
                book.getDescription(),
                categoryDto,
                publisherDto,
                book.getPublishYear(),
                book.getShelfLocation(),
                book.isArchived(),
                authorDtos,
                totalCopies,
                availableCopies,
                book.getCreatedAt()
        );
    }
}
