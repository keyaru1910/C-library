package com.elibrary.catalog;

import com.elibrary.catalog.CatalogDtos.CatalogBookResponse;
import com.elibrary.catalog.CatalogDtos.IsbnLookupResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tra cứu thông tin đầu sách theo mã ISBN trong kho nội bộ
 * và fallback sang Open Library / Google Books API nếu chưa có.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class IsbnLookupService {

    private static final Pattern YEAR_PATTERN = Pattern.compile("(19|20)\\d{2}");
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(8);

    private final CatalogBookRepository bookRepository;
    private final CatalogService catalogService;
    private final ObjectMapper objectMapper;

    @Value("${app.isbn.google-books-api-key:}")
    private String googleBooksApiKey;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    public IsbnLookupResponse lookup(String rawIsbn) {
        String isbn = normalizeIsbn(rawIsbn);
        if (isbn.isEmpty()) {
            throw new IllegalArgumentException("Mã ISBN không hợp lệ");
        }

        // 1. Kiểm tra trong danh mục thư viện trước (hỗ trợ cả ISBN có dấu '-' và cặp ISBN-10/13)
        Optional<CatalogBook> existingOpt = findExistingInCatalog(isbn);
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

        // 2. Thử tra cứu qua Open Library (api/books -> isbn/{isbn}.json -> search.json)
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

    private Optional<CatalogBook> findExistingInCatalog(String isbn) {
        Optional<CatalogBook> direct = bookRepository.findByNormalizedIsbn(isbn);
        if (direct.isPresent()) {
            return direct;
        }
        String altIsbn = convertIsbnFormat(isbn);
        if (altIsbn != null) {
            return bookRepository.findByNormalizedIsbn(altIsbn);
        }
        return Optional.empty();
    }

    private HttpRequest buildGetRequest(String url) {
        return HttpRequest.newBuilder()
                .uri(URI.create(url))
                .header("User-Agent", "ELibrary/1.0 (Library ISBN Lookup)")
                .header("Accept", "application/json")
                .timeout(REQUEST_TIMEOUT)
                .GET()
                .build();
    }

    private IsbnLookupResponse fetchFromOpenLibrary(String isbn) {
        IsbnLookupResponse fromBooksApi = fetchFromOpenLibraryBooksApi(isbn);
        if (fromBooksApi != null) {
            return fromBooksApi;
        }
        IsbnLookupResponse fromEditionApi = fetchFromOpenLibraryEditionApi(isbn);
        if (fromEditionApi != null) {
            return fromEditionApi;
        }
        return fetchFromOpenLibrarySearchApi(isbn);
    }

    private IsbnLookupResponse fetchFromOpenLibraryBooksApi(String isbn) {
        try {
            String url = "https://openlibrary.org/api/books?bibkeys=ISBN:" + isbn + "&format=json&jscmd=data";
            HttpResponse<String> response = httpClient.send(buildGetRequest(url), HttpResponse.BodyHandlers.ofString());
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
        } catch (Exception ex) {
            log.warn("Open Library books API error for ISBN {}: {}", isbn, ex.getMessage());
            return null;
        }
    }

    private IsbnLookupResponse fetchFromOpenLibraryEditionApi(String isbn) {
        try {
            String url = "https://openlibrary.org/isbn/" + isbn + ".json";
            HttpResponse<String> response = httpClient.send(buildGetRequest(url), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            String title = textOrNull(root.path("title"));
            if (title == null) {
                return null;
            }

            String publisher = null;
            JsonNode publishersNode = root.path("publishers");
            if (publishersNode.isArray() && !publishersNode.isEmpty()) {
                publisher = textOrNull(publishersNode.get(0));
            }
            Integer publishYear = extractYear(textOrNull(root.path("publish_date")));
            String description = textOrNull(root.path("subtitle"));

            return new IsbnLookupResponse(
                    isbn,
                    false,
                    null,
                    title,
                    description,
                    List.of(),
                    publisher,
                    publishYear,
                    "OPEN_LIBRARY"
            );
        } catch (Exception ex) {
            log.warn("Open Library edition API error for ISBN {}: {}", isbn, ex.getMessage());
            return null;
        }
    }

    private IsbnLookupResponse fetchFromOpenLibrarySearchApi(String isbn) {
        try {
            String url = "https://openlibrary.org/search.json?isbn=" + isbn
                    + "&fields=title,author_name,publisher,first_publish_year&limit=1";
            HttpResponse<String> response = httpClient.send(buildGetRequest(url), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                return null;
            }

            JsonNode docs = objectMapper.readTree(response.body()).path("docs");
            if (!docs.isArray() || docs.isEmpty()) {
                return null;
            }

            JsonNode doc = docs.get(0);
            String title = textOrNull(doc.path("title"));
            if (title == null) {
                return null;
            }

            List<String> authors = new ArrayList<>();
            for (JsonNode authorNode : doc.path("author_name")) {
                String name = textOrNull(authorNode);
                if (name != null) {
                    authors.add(name);
                }
            }

            String publisher = null;
            JsonNode publishersNode = doc.path("publisher");
            if (publishersNode.isArray() && !publishersNode.isEmpty()) {
                publisher = textOrNull(publishersNode.get(0));
            }
            Integer publishYear = doc.path("first_publish_year").isInt()
                    ? doc.path("first_publish_year").asInt()
                    : null;

            return new IsbnLookupResponse(
                    isbn,
                    false,
                    null,
                    title,
                    null,
                    authors,
                    publisher,
                    publishYear,
                    "OPEN_LIBRARY"
            );
        } catch (Exception ex) {
            log.warn("Open Library search API error for ISBN {}: {}", isbn, ex.getMessage());
            return null;
        }
    }

    private IsbnLookupResponse fetchFromGoogleBooks(String isbn) {
        try {
            StringBuilder url = new StringBuilder("https://www.googleapis.com/books/v1/volumes?q=isbn:")
                    .append(isbn);
            if (googleBooksApiKey != null && !googleBooksApiKey.isBlank()) {
                url.append("&key=").append(URLEncoder.encode(googleBooksApiKey.trim(), StandardCharsets.UTF_8));
            }

            HttpResponse<String> response = httpClient.send(
                    buildGetRequest(url.toString()),
                    HttpResponse.BodyHandlers.ofString()
            );
            if (response.statusCode() != 200) {
                log.warn("Google Books API returned status {} for ISBN {}: {}", response.statusCode(), isbn, response.body());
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
        } catch (Exception ex) {
            log.warn("Google Books API error for ISBN {}: {}", isbn, ex.getMessage());
            return null;
        }
    }

    /**
     * Chuyển đổi qua lại giữa ISBN-10 và ISBN-13 (đầu 978) để đối chiếu kho nội bộ.
     */
    private static String convertIsbnFormat(String isbn) {
        if (isbn.length() == 13 && isbn.startsWith("978")) {
            String core = isbn.substring(3, 12);
            int sum = 0;
            for (int i = 0; i < 9; i++) {
                int digit = core.charAt(i) - '0';
                if (digit < 0 || digit > 9) return null;
                sum += digit * (10 - i);
            }
            int rem = 11 - (sum % 11);
            char check = rem == 10 ? 'X' : (rem == 11 ? '0' : (char) ('0' + rem));
            return core + check;
        }
        if (isbn.length() == 10) {
            String core = "978" + isbn.substring(0, 9);
            int sum = 0;
            for (int i = 0; i < 12; i++) {
                int digit = core.charAt(i) - '0';
                if (digit < 0 || digit > 9) return null;
                sum += digit * (i % 2 == 0 ? 1 : 3);
            }
            int check = (10 - (sum % 10)) % 10;
            return core + check;
        }
        return null;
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
