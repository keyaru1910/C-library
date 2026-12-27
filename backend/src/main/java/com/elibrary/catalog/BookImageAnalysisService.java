package com.elibrary.catalog;

import com.elibrary.catalog.CatalogDtos.BookImageAnalysisResponse;
import com.elibrary.catalog.CatalogDtos.CatalogBookResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Phân tích ảnh bìa sách (1 mặt để tìm, 2 mặt để nhập kho) bằng Vision AI.
 * Hỗ trợ thứ tự ưu tiên cấu hình qua app.ai.vision-order (mặc định: GEMINI,GROQ).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BookImageAnalysisService {

    private static final Duration AI_TIMEOUT = Duration.ofSeconds(20);
    private static final long MAX_IMAGE_BYTES = 8L * 1024 * 1024;
    private static final String GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

    private static final String EXTRACTION_PROMPT = """
            Bạn là trợ lý thư viện. Hãy đọc kỹ ảnh bìa sách (có thể gồm bìa trước và/hoặc bìa sau) và trích xuất thông tin sách thành JSON thuần với đúng các trường sau:
            {
              "title": "Tên đầy đủ của sách (tiếng Việt có dấu chuẩn xác nếu là sách Việt, hoặc nguyên ngữ)",
              "authors": ["Tên tác giả 1", "Tên tác giả 2"],
              "publisher": "Tên nhà xuất bản hoặc đơn vị phát hành (VD: NXB Trẻ, Nhã Nam, NXB Kim Đồng) hoặc null",
              "publishYear": 2024,
              "isbn": "Chỉ gồm chữ số/X của mã ISBN-13 hoặc ISBN-10 nếu thấy trên bìa (ưu tiên mã bắt đầu bằng 978/979), không có dấu gạch ngang, hoặc null",
              "description": "Tóm tắt ngắn gọn nội dung từ bìa sau (1-3 câu tiếng Việt) hoặc null"
            }
            Quy tắc:
            - Chỉ trả về JSON hợp lệ, không giải thích thêm.
            - Nếu trường nào không nhìn thấy hoặc không chắc chắn, trả về null (hoặc [] cho authors).
            - publishYear phải là số nguyên (ví dụ 2023) hoặc null.
            """;

    private final CatalogBookRepository bookRepository;
    private final CatalogService catalogService;
    private final ObjectMapper objectMapper;

    @Value("${app.ai.gemini.api-key:}")
    private String geminiApiKey;

    @Value("${app.ai.gemini.model:gemini-3.5-flash-lite}")
    private String geminiModel;

    @Value("${app.ai.groq.api-key:}")
    private String groqApiKey;

    @Value("${app.ai.groq.model:qwen/qwen3.8-27b}")
    private String groqModel;

    @Value("${app.ai.vision-order:GEMINI,GROQ}")
    private String visionOrder;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    public BookImageAnalysisResponse analyzeBookImages(MultipartFile frontImage, MultipartFile backImage) {
        if (frontImage == null || frontImage.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn hoặc chụp ít nhất ảnh bìa trước của sách");
        }

        List<EncodedImage> images = new ArrayList<>();
        images.add(encodeImage(frontImage));
        if (backImage != null && !backImage.isEmpty()) {
            images.add(encodeImage(backImage));
        }

        boolean hasGemini = isConfigured(geminiApiKey);
        boolean hasGroq = isConfigured(groqApiKey);
        if (!hasGemini && !hasGroq) {
            throw new IllegalStateException(
                    "Chưa cấu hình GEMINI_API_KEY hoặc GROQ_API_KEY trên máy chủ để đọc ảnh bìa sách"
            );
        }

        ExtractedBookData extracted = null;
        String providerUsed = null;
        List<String> providerErrors = new ArrayList<>();

        for (String provider : resolveVisionOrder()) {
            if ("GROQ".equals(provider) && hasGroq) {
                try {
                    extracted = callGroqVision(images);
                    providerUsed = "GROQ";
                    break;
                } catch (Exception ex) {
                    providerErrors.add(ex.getMessage());
                    log.warn("Groq Vision lỗi, thử provider dự phòng tiếp theo: {}", ex.getMessage());
                }
            } else if ("GEMINI".equals(provider) && hasGemini) {
                try {
                    extracted = callGeminiVision(images);
                    providerUsed = "GEMINI";
                    break;
                } catch (Exception ex) {
                    providerErrors.add(ex.getMessage());
                    log.warn("Gemini Vision lỗi, thử provider dự phòng tiếp theo: {}", ex.getMessage());
                }
            }
        }

        if (extracted == null || providerUsed == null) {
            String errorDetail = providerErrors.isEmpty() ? "" : ": " + String.join(" | ", providerErrors);
            throw new IllegalStateException("Không thể phân tích ảnh bìa bằng AI" + errorDetail);
        }

        List<CatalogBookResponse> matchedBooks = findMatchingBooksInCatalog(extracted);

        return new BookImageAnalysisResponse(
                providerUsed,
                extracted.title(),
                extracted.authors(),
                extracted.publisher(),
                extracted.publishYear(),
                extracted.isbn(),
                extracted.description(),
                matchedBooks
        );
    }

    private EncodedImage encodeImage(MultipartFile file) {
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException("Ảnh quá lớn (tối đa 8MB mỗi ảnh)");
        }
        try {
            String contentType = file.getContentType();
            String mimeType = (contentType != null && contentType.startsWith("image/"))
                    ? contentType
                    : "image/jpeg";
            String base64 = Base64.getEncoder().encodeToString(file.getBytes());
            return new EncodedImage(mimeType, base64);
        } catch (IOException ex) {
            throw new IllegalArgumentException("Không đọc được dữ liệu ảnh tải lên");
        }
    }

    private static boolean isConfigured(String value) {
        return value != null && !value.isBlank();
    }

    private List<String> resolveVisionOrder() {
        List<String> order = new ArrayList<>();
        if (visionOrder != null && !visionOrder.isBlank()) {
            for (String item : visionOrder.split(",")) {
                String normalized = item.trim().toUpperCase();
                if (!normalized.isEmpty() && !order.contains(normalized)) {
                    order.add(normalized);
                }
            }
        }
        for (String fallback : List.of("GEMINI", "GROQ")) {
            if (!order.contains(fallback)) {
                order.add(fallback);
            }
        }
        return order;
    }

    private ExtractedBookData callGroqVision(List<EncodedImage> images) throws Exception {
        List<Map<String, Object>> contentParts = new ArrayList<>();
        contentParts.add(Map.of("type", "text", "text", EXTRACTION_PROMPT));
        for (EncodedImage img : images) {
            String dataUrl = "data:" + img.mimeType() + ";base64," + img.base64();
            contentParts.add(Map.of(
                    "type", "image_url",
                    "image_url", Map.of("url", dataUrl)
            ));
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", groqModel);
        payload.put("temperature", 0.1);
        payload.put("response_format", Map.of("type", "json_object"));
        payload.put("messages", List.of(Map.of("role", "user", "content", contentParts)));

        String requestBody = objectMapper.writeValueAsString(payload);
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(GROQ_CHAT_URL))
                .header("Authorization", "Bearer " + groqApiKey.trim())
                .header("Content-Type", "application/json")
                .timeout(AI_TIMEOUT)
                .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new IllegalStateException("Groq status " + response.statusCode() + ": " + response.body());
        }

        JsonNode root = objectMapper.readTree(response.body());
        String jsonText = root.path("choices").path(0).path("message").path("content").asText("");
        return parseExtractedJson(jsonText);
    }

    private ExtractedBookData callGeminiVision(List<EncodedImage> images) throws Exception {
        List<Map<String, Object>> parts = new ArrayList<>();
        parts.add(Map.of("text", EXTRACTION_PROMPT));
        for (EncodedImage img : images) {
            parts.add(Map.of(
                    "inline_data", Map.of(
                            "mime_type", img.mimeType(),
                            "data", img.base64()
                    )
            ));
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("contents", List.of(Map.of("parts", parts)));
        payload.put("generationConfig", Map.of(
                "temperature", 0.1,
                "responseMimeType", "application/json"
        ));

        String requestBody = objectMapper.writeValueAsString(payload);

        // Thử model cấu hình trước, nếu quá tải (503/429), timeout hoặc không khả dụng (404) thì fallback sang model dự phòng
        List<String> candidateModels = new ArrayList<>();
        if (geminiModel != null && !geminiModel.isBlank()) {
            candidateModels.add(geminiModel.trim());
        }
        for (String fallback : List.of(
                "gemini-3.5-flash-lite",
                "gemini-flash-lite-latest",
                "gemini-flash-latest",
                "gemini-3.8-flash"
        )) {
            if (!candidateModels.contains(fallback)) {
                candidateModels.add(fallback);
            }
        }

        Exception lastException = null;
        for (String modelName : candidateModels) {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                    + URLEncoder.encode(modelName, StandardCharsets.UTF_8)
                    + ":generateContent?key="
                    + URLEncoder.encode(geminiApiKey.trim(), StandardCharsets.UTF_8);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(AI_TIMEOUT)
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                    .build();

            try {
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() == 200) {
                    JsonNode root = objectMapper.readTree(response.body());
                    String jsonText = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
                    return parseExtractedJson(jsonText);
                }

                lastException = new IllegalStateException("Gemini (" + modelName + ") status " + response.statusCode() + ": " + response.body());
                log.warn("Gemini model {} trả về mã {}, thử model dự phòng...", modelName, response.statusCode());

                // Nếu không phải lỗi tạm thời / model không tồn tại thì dừng luôn
                if (response.statusCode() != 503 && response.statusCode() != 429 && response.statusCode() != 404) {
                    break;
                }
            } catch (IOException ex) {
                // Mạng chập chờn hoặc quá thời gian chờ ở model này -> thử sang model dự phòng tiếp theo
                lastException = ex;
                log.warn("Gemini model {} gặp lỗi kết nối/timeout ({}), thử model dự phòng...", modelName, ex.getMessage());
            }
        }

        throw lastException != null ? lastException : new IllegalStateException("Không gọi được Gemini Vision");
    }

    private ExtractedBookData parseExtractedJson(String rawText) throws Exception {
        String cleaned = rawText == null ? "" : rawText.trim();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        JsonNode node = objectMapper.readTree(cleaned);

        String title = textOrNull(node.path("title"));
        List<String> authors = new ArrayList<>();
        if (node.path("authors").isArray()) {
            for (JsonNode authorNode : node.path("authors")) {
                String name = textOrNull(authorNode);
                if (name != null) {
                    authors.add(name);
                }
            }
        }
        String publisher = textOrNull(node.path("publisher"));
        Integer publishYear = node.path("publishYear").isInt() ? node.path("publishYear").asInt() : null;
        String rawIsbn = textOrNull(node.path("isbn"));
        String isbn = rawIsbn != null ? rawIsbn.replaceAll("[^0-9Xx]", "").toUpperCase() : null;
        if (isbn != null && isbn.isEmpty()) {
            isbn = null;
        }
        String description = textOrNull(node.path("description"));

        return new ExtractedBookData(title, authors, publisher, publishYear, isbn, description);
    }

    private List<CatalogBookResponse> findMatchingBooksInCatalog(ExtractedBookData extracted) {
        Map<Long, CatalogBookResponse> unique = new LinkedHashMap<>();

        if (extracted.isbn() != null) {
            bookRepository.findByNormalizedIsbn(extracted.isbn())
                    .ifPresent(book -> unique.put(book.getId(), catalogService.getBook(book.getId())));
        }

        if (extracted.title() != null) {
            bookRepository.search(extracted.title(), null, false, PageRequest.of(0, 6))
                    .forEach(book -> unique.putIfAbsent(book.getId(), catalogService.getBook(book.getId())));
        }

        return new ArrayList<>(unique.values());
    }

    private static String textOrNull(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        String text = node.asText("").trim();
        return text.isEmpty() ? null : text;
    }

    private record EncodedImage(String mimeType, String base64) {}

    private record ExtractedBookData(
            String title,
            List<String> authors,
            String publisher,
            Integer publishYear,
            String isbn,
            String description
    ) {}
}
