package com.elibrary.catalog;

import com.elibrary.catalog.CatalogDtos.CatalogBookResponse;
import com.elibrary.catalog.CatalogDtos.IsbnLookupResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tra cứu thông tin đầu sách theo mã ISBN trong kho nội bộ
 * và fallback sang Open Library / Google Books API nếu chưa có.
 */
@Service
@RequiredArgsConstructor
public class IsbnLookupService {

    private static final Pattern YEAR_PATTERN = Pattern.compile("(19|20)\\d{2}");

    private final CatalogBookRepository bookRepository;
    private final CatalogService catalogService;
    private final ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .build();

    public IsbnLookupResponse lookup(String rawIsbn) {
        String isbn = normalizeIsbn(rawIsbn);
        if (isbn.isEmpty()) {
            throw new IllegalArgumentException("Mã ISBN không hợp lệ");
        }

        // 1. Kiểm tra trong danh mục thư viện trước
        var existingOpt = bookRepository.findByIsbn(isbn);
        if (existingOpt.isPresent()) {
            CatalogBookResponse book = catalogService.getBook(existingOpt.get().getId());
            return new IsbnLookupResponse(
                    isbn,
                    true,
                    book,
                    book.title(),
                    book.description(),
                    book.authors().stream().map(CatalogDtos.AuthorDto::name).toList(),
                    book.publisher() != null ? book.publisher().name() : null,
                    book.publishYear(),
                    "CATALOG"
            );
        }

        // 2. Thử tra cứu qua Open Library
        IsbnLookupResponse openLibraryResult = fetchFromOpenLibrary(isbn);
        if (openLibraryResult != null) {
            return openLibraryResult;
        }

        // 3. Thử fallback qua Google Books
        IsbnLookupResponse googleResult = fetchFromGoogleBooks(isbn);
        if (googleResult != null) {
            return googleResult;
        }

        // 4. Không tìm thấy ở cả 2 nguồn
        return new IsbnLookupResponse(
                isbn,
                false,
                null,
                null,
                null,
                List.of(),
                null,
                null,
                "NONE"
        );
    }

    private IsbnLookupResponse fetchFromOpenLibrary(String isbn) {
        try {
            String url = "https://openlibrary.org/api/books?bibkeys=ISBN:" + isbn + "&format=json&jscmd=data";
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode bookNode = root.path("ISBN:" + isbn);
            if (bookNode.isMissingNode() || bookNode.isNull()) {
                return null;
            }

            String title = textOrNull(bookNode.path("title"));
            if (title == null) {
                return null;
            }

            List<String> authors = new ArrayList<>();
            for (JsonNode authorNode : bookNode.path("authors")) {
                String name = textOrNull(authorNode.path("name"));
                if (name != null) {
                    authors.add(name);
                }
            }

            String publisher = null;
            JsonNode publishersNode = bookNode.path("publishers");
            if (publishersNode.isArray() && !publishersNode.isEmpty()) {
                publisher = textOrNull(publishersNode.get(0).path("name"));
            }

            Integer publishYear = extractYear(textOrNull(bookNode.path("publish_date")));
            String description = textOrNull(bookNode.path("subtitle"));

            return new IsbnLookupResponse(
                    isbn,
                    false,
                    null,
                    title,
                    description,
                    authors,
                    publisher,
                    publishYear,
                    "OPEN_LIBRARY"
            );
        } catch (Exception ignored) {
            return null;
        }
    }

    private IsbnLookupResponse fetchFromGoogleBooks(String isbn) {
        try {
            String url = "https://www.googleapis.com/books/v1/volumes?q=isbn:" + isbn;
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode items = root.path("items");
            if (!items.isArray() || items.isEmpty()) {
                return null;
            }

            JsonNode volumeInfo = items.get(0).path("volumeInfo");
            String title = textOrNull(volumeInfo.path("title"));
            if (title == null) {
                return null;
            }

            List<String> authors = new ArrayList<>();
            for (JsonNode authorNode : volumeInfo.path("authors")) {
                String name = textOrNull(authorNode);
                if (name != null) {
                    authors.add(name);
                }
            }

            String publisher = textOrNull(volumeInfo.path("publisher"));
            Integer publishYear = extractYear(textOrNull(volumeInfo.path("publishedDate")));
            String description = textOrNull(volumeInfo.path("description"));

            return new IsbnLookupResponse(
                    isbn,
                    false,
                    null,
                    title,
                    description,
                    authors,
                    publisher,
                    publishYear,
                    "GOOGLE_BOOKS"
            );
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String normalizeIsbn(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^0-9Xx]", "").toUpperCase();
    }

    private static String textOrNull(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        String text = node.asText("").trim();
        return text.isEmpty() ? null : text;
    }

    private static Integer extractYear(String text) {
        if (text == null) return null;
        Matcher matcher = YEAR_PATTERN.matcher(text);
        if (matcher.find()) {
            return Integer.parseInt(matcher.group());
        }
        return null;
    }
}
