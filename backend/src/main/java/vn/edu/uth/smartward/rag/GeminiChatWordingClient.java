package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import vn.edu.uth.smartward.ai.GeminiAiClient;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Dedicated Gemini wording client active independently of {@code @Primary} AiModelClient
 * (such as SidecarAiModelClient in local/eval profiles). Returns safe provider notices
 * on errors and never logs raw error messages or API keys that could expose sensitive data.
 */
@Component
public class GeminiChatWordingClient implements ChatWordingClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiChatWordingClient.class);
    private static final String GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

    private final ObjectMapper objectMapper;
    private final String apiKey;
    @Value("${smartward.ai.local-only:false}")
    private boolean localOnly;
    private final String chatModel;
    private final int thinkingBudget;
    private final long configuredBudgetMs;
    private final RestClient restClient;

    @Autowired
    public GeminiChatWordingClient(
            @Autowired(required = false) ObjectMapper objectMapper,
            @Value("${smartward.ai.gemini.api-key:}") String apiKey,
            @Value("${smartward.ai.gemini.model:gemini-3.5-flash-lite}") String chatModel,
            @Value("${smartward.chat.llm-answer.budget-ms:8000}") long budgetMs,
            @Value("${smartward.ai.gemini.thinking-budget:-1}") int thinkingBudget) {
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.chatModel = (chatModel == null || chatModel.isBlank()) ? "gemini-3.5-flash-lite" : chatModel.trim();
        this.thinkingBudget = thinkingBudget;
        this.configuredBudgetMs = Math.max(500L, Math.min(budgetMs, 15000L));
        this.restClient = buildClientWithReadTimeout(this.configuredBudgetMs);
    }

    GeminiChatWordingClient(ObjectMapper objectMapper, String apiKey, String chatModel, RestClient restClient) {
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.chatModel = (chatModel == null || chatModel.isBlank()) ? "gemini-3.5-flash-lite" : chatModel.trim();
        this.thinkingBudget = -1;
        this.configuredBudgetMs = 8000L;
        this.restClient = restClient;
    }

    private RestClient buildClientWithReadTimeout(long readTimeoutMs) {
        long safeReadMs = Math.max(500L, Math.min(readTimeoutMs, 15000L));
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(Math.min(2500L, safeReadMs)));
        factory.setReadTimeout(Duration.ofMillis(safeReadMs));
        return RestClient.builder()
                .baseUrl(GEMINI_BASE_URL)
                .requestFactory(factory)
                .build();
    }

    @Override
    public boolean isAvailable() {
        return !localOnly && !apiKey.isBlank()
                && !"mock-key-for-local-testing".equalsIgnoreCase(apiKey);
    }

    @Override
    public boolean supportsPerCallTimeout() {
        return true;
    }

    @Override
    public String generateWording(String systemPrompt, String userPrompt) {
        return generateWording(systemPrompt, userPrompt, configuredBudgetMs);
    }

    @Override
    public String generateWording(String systemPrompt, String userPrompt, long timeoutMs) {
        if (!isAvailable() || restClient == null) {
            return GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE;
        }
        long effectiveTimeoutMs = Math.max(500L, Math.min(configuredBudgetMs, timeoutMs));
        RestClient activeClient = (effectiveTimeoutMs < configuredBudgetMs)
                ? buildClientWithReadTimeout(effectiveTimeoutMs)
                : restClient;
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("systemInstruction", Map.of(
                    "parts", List.of(Map.of("text", systemPrompt != null ? systemPrompt : ""))
            ));
            body.put("contents", List.of(
                    Map.of("role", "user", "parts", List.of(Map.of("text", userPrompt != null ? userPrompt : "")))
            ));
            Map<String, Object> genConfig = new HashMap<>();
            genConfig.put("temperature", 0.2);
            genConfig.put("maxOutputTokens", 320);
            genConfig.put("responseMimeType", "application/json");
            if (thinkingBudget >= 0) {
                genConfig.put("thinkingConfig", Map.of("thinkingBudget", thinkingBudget));
            }
            body.put("generationConfig", genConfig);

            String response = activeClient.post()
                    .uri(uriBuilder -> uriBuilder
                            .path("/models/" + chatModel + ":generateContent")
                            .queryParam("key", apiKey)
                            .build())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(response);
            if (root.path("promptFeedback").has("blockReason")
                    && !root.path("promptFeedback").path("blockReason").asText().isBlank()) {
                log.warn("[GEMINI_WORDING_CLIENT] Prompt blocked by provider safety filter");
                return GeminiAiClient.SAFETY_BLOCKED_NOTICE;
            }
            JsonNode candidates = root.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                return GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE;
            }
            JsonNode parts = candidates.get(0).path("content").path("parts");
            if (!parts.isArray() || parts.isEmpty()) {
                return GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE;
            }
            StringBuilder textOut = new StringBuilder();
            for (JsonNode part : parts) {
                if (part.hasNonNull("text")) {
                    textOut.append(part.get("text").asText());
                }
            }
            String joined = textOut.toString().trim();
            return joined.isBlank() ? GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE : joined;
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            log.warn("[GEMINI_WORDING_CLIENT] Provider returned HTTP {}", status);
            if (status == 429) {
                return GeminiAiClient.RATE_LIMIT_NOTICE;
            }
            return GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE;
        } catch (ResourceAccessException ex) {
            log.warn("[GEMINI_WORDING_CLIENT] Provider network/timeout error: {}", ex.getClass().getSimpleName());
            return GeminiAiClient.NETWORK_ERROR_NOTICE;
        } catch (Exception ex) {
            log.warn("[GEMINI_WORDING_CLIENT] Unexpected provider error: {}", ex.getClass().getSimpleName());
            return GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE;
        }
    }
}
