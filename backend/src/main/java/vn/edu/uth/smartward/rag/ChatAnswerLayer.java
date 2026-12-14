package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.ai.DeterministicMockAiClient;
import vn.edu.uth.smartward.ai.SidecarAiModelClient;
import vn.edu.uth.smartward.common.ChatPrivacy;

import java.text.Normalizer;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Optional post-decision wording layer.
 * Uses a dedicated {@link ChatWordingClient} independent of {@code @Primary} embedding/planner clients,
 * validates strict JSON schema and non-numeric procedural claims, and distinguishes
 * LEGACY / LLM / TEMPLATE_REJECTED / FALLBACK_PROVIDER render modes.
 */
@Component
public class ChatAnswerLayer {
    private static final Logger log = LoggerFactory.getLogger(ChatAnswerLayer.class);
    private static final long DEFAULT_MIN_WORDING_BUDGET_MS = 1500L;

    public enum Mode { ORDINARY_CONVERSATION, GROUNDED_CONSULTATION }
    public enum RenderMode { LEGACY, LLM, TEMPLATE_REJECTED, FALLBACK_PROVIDER }
    public record Result(String answer, RenderMode mode) {}

    private static final String GROUNDED_SYSTEM_PROMPT = """
            Bạn chỉ viết đúng hai trường JSON chuỗi thuần: opening và closing. Không viết lại khối thông tin.
            Chế độ: tư vấn hành chính có căn cứ. Giọng điệu tự nhiên, lịch sự, ngắn gọn, không khách sáo dài dòng.
            Không đưa bất kỳ con số, số viết bằng chữ, mã thủ tục, khoản tiền, thời hạn, điều khoản, URL,
            hay khẳng định điều kiện nộp/miễn/bắt buộc mới nào vào opening hoặc closing.
            Chỉ trả về đúng 1 đối tượng JSON, không thêm markdown hay văn bản ngoài JSON: {"opening":"...","closing":"..."}.
            """;

    private static final String ORDINARY_SYSTEM_PROMPT = """
            Bạn là trợ lý hội thoại thân thiện của UBND. Trả lời ngắn, tự nhiên, đúng phạm vi thông tin đã có.
            Không đoán dữ kiện hành chính, số liệu, số viết bằng chữ, mã thủ tục, lệ phí, thời hạn, URL hay văn bản pháp lý.
            Nếu câu hỏi chưa rõ, hỏi một câu ngắn để xác nhận.
            Chỉ trả về duy nhất 1 đối tượng JSON, không thêm markdown hay văn bản khác: {"reply":"..."}.
            """;

    private static final Pattern FACT_TOKEN = Pattern.compile(
            "(?iu)(?:"
                    + "\\bTTHC[-/][A-Z0-9._/-]+"
                    + "|\\b[123]\\.\\d{6}\\b"
                    + "|\\b\\d{1,4}/\\d{4}/[\\p{L}0-9-]+\\b"
                    + "|\\b(?:nghị\\s+định|thông\\s+tư|luật|quyết\\s+định|điều|khoản)\\s+(?:\\d+|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)[\\p{L}0-9/.-]*"
                    + "|(?<![\\p{L}])\\d+(?:[.,/-]\\d+)*(?:\\s?(?:%|đồng|đ|vnđ|vnd|ngày\\s+làm\\s+việc|ngày|giờ|tháng|năm|tuần|phút|nghìn|ngàn|triệu|tỷ))?"
                    + "|\\bmiễn\\s+(?:lệ\\s+)?phí\\b"
                    + "|\\b(?:không|một|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|mười|mươi|linh|lẻ|trăm|nghìn|ngàn|vạn|triệu|tỷ|chục)(?:\\s+(?:không|một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín|mười|mươi|linh|lẻ|trăm|nghìn|ngàn|triệu|tỷ)){0,5}\\s+(?:ngày\\s+làm\\s+việc|ngày|giờ|tháng|năm|tuần|phút|nghìn|ngàn|triệu|tỷ|đồng|vnđ|vnd|bản|tờ|trang)\\b"
                    + "|\\b(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\\s+(?:ngày|giờ|tháng|năm)\\b"
                    + ")"
    );

    private static final Pattern FOREIGN_URL_OR_DOMAIN = Pattern.compile(
            "(?iu)(?:https?://[^\\s\"'<>]+|www\\.[^\\s\"'<>]+|\\b[a-z0-9-]+\\.(?:gov\\.vn|com\\.vn|org\\.vn|edu\\.vn|vn|com|org|net|io)(?:/[^\\s\"'<>]*)?)"
    );

    private static final Pattern PROCEDURAL_DIRECTIVE_PATTERN = Pattern.compile(
            "(?iu)\\b(?:"
                    + "không\\s+cần\\s+(?:nộp|mang|xuất\\s+trình|làm|chứng\\s+thực|công\\s+chứng|xin|đóng)"
                    + "|không\\s+phải\\s+(?:nộp|mang|đóng|làm|xin|qua|hòa\\s+giải)"
                    + "|miễn\\s+(?:nộp|lệ\\s+phí|phí|giấy\\s+phép|thông\\s+báo|chứng\\s+thực)"
                    + "|(?:bắt\\s+buộc|chỉ\\s+cần|cần\\s+nộp|phải\\s+nộp|mang\\s+theo|xuất\\s+trình|nộp\\s+tại|giải\\s+quyết\\s+trong|trả\\s+kết\\s+quả\\s+trong)\\s+[\\p{L}0-9\\s]{2,40}"
                    + "|đủ\\s+điều\\s+kiện|không\\s+đủ\\s+điều\\s+kiện|hết\\s+hạn|quá\\s+hạn|cấp\\s+ngay|miễn\\s+phí"
                    + ")\\b"
    );

    private static final Set<String> GROUNDED_KEYS = Set.of("opening", "closing");
    private static final Set<String> ORDINARY_KEYS = Set.of("reply");

    private final ChatWordingClient wordingClient;
    private final ObjectMapper objectMapper;
    private final long minBudgetMs;

    @Value("${smartward.chat.llm-answer.enabled:false}")
    private boolean enabled;

    @Autowired
    public ChatAnswerLayer(
            @Autowired(required = false) ChatWordingClient wordingClient,
            @Autowired(required = false) ObjectMapper objectMapper,
            @Value("${smartward.chat.llm-answer.enabled:false}") boolean enabled,
            @Value("${smartward.chat.llm-answer.min-budget-ms:1500}") long minBudgetMs) {
        this.wordingClient = wordingClient;
        this.objectMapper = objectMapper == null ? new ObjectMapper() : objectMapper;
        this.enabled = enabled;
        this.minBudgetMs = Math.max(0L, minBudgetMs);
    }

    /** Convenience test constructor adapting an explicit AiModelClient into a ChatWordingClient. */
    ChatAnswerLayer(AiModelClient aiModelClient, ObjectMapper objectMapper, boolean enabled) {
        this(wrapAiModelClient(aiModelClient), objectMapper, enabled, DEFAULT_MIN_WORDING_BUDGET_MS);
    }

    /** Convenience test constructor using a ChatWordingClient directly. */
    ChatAnswerLayer(ChatWordingClient wordingClient, ObjectMapper objectMapper, boolean enabled) {
        this(wordingClient, objectMapper, enabled, DEFAULT_MIN_WORDING_BUDGET_MS);
    }

    private static ChatWordingClient wrapAiModelClient(AiModelClient client) {
        if (client == null) return null;
        return new ChatWordingClient() {
            @Override
            public boolean isAvailable() {
                return !(client instanceof DeterministicMockAiClient)
                        && !(client instanceof SidecarAiModelClient)
                        && !client.isDeterministicTemplateChat();
            }

            @Override
            public String generateWording(String systemPrompt, String userPrompt) {
                return client.generateChatResponse(systemPrompt, userPrompt);
            }
        };
    }

    public boolean isEnabled() {
        return enabled;
    }

    public Result composeGrounded(VerifiedAnswerFacts facts, String legacyAnswer, boolean modelAvailable) {
        return composeGrounded(facts, legacyAnswer, modelAvailable, "", Long.MAX_VALUE);
    }

    public Result composeGrounded(VerifiedAnswerFacts facts, String legacyAnswer, boolean modelAvailable, String question) {
        return composeGrounded(facts, legacyAnswer, modelAvailable, question, Long.MAX_VALUE);
    }

    public Result composeGrounded(VerifiedAnswerFacts facts, String legacyAnswer, boolean modelAvailable,
                                  String question, long remainingBudgetMs) {
        if (!enabled) {
            return new Result(legacyAnswer, RenderMode.LEGACY);
        }
        String factualBlock = facts.toCitizenBlock(question);
        String promptFacts = ChatPrivacy.redact(facts.toPromptBlock());
        if (!modelAvailable || wordingClient == null || !wordingClient.isAvailable() || remainingBudgetMs < minBudgetMs) {
            return new Result(withTemplate(factualBlock), RenderMode.FALLBACK_PROVIDER);
        }
        try {
            String raw = wordingClient.generateWording(GROUNDED_SYSTEM_PROMPT, promptFacts);
            if (isFailureOrEmpty(raw)) {
                return new Result(withTemplate(factualBlock), RenderMode.FALLBACK_PROVIDER);
            }
            JsonNode result = parseStrictJsonObject(raw, GROUNDED_KEYS);
            String opening = clean(result.get("opening").asText());
            String closing = clean(result.get("closing").asText());
            if (opening == null || closing == null
                    || hasDisallowedGroundedContent(opening, promptFacts)
                    || hasDisallowedGroundedContent(closing, promptFacts)) {
                return new Result(withTemplate(factualBlock), RenderMode.TEMPLATE_REJECTED);
            }
            return new Result(opening + "\n\n" + factualBlock + "\n\n" + closing
                    + "\n\n" + RagQueryService.LEGAL_DISCLAIMER, RenderMode.LLM);
        } catch (IllegalArgumentException | JsonProcessingException badSchema) {
            return new Result(withTemplate(factualBlock), RenderMode.TEMPLATE_REJECTED);
        } catch (Exception ex) {
            log.warn("[CHAT_ANSWER_LAYER] Grounded wording fallback activated ({})", ex.getClass().getSimpleName());
            return new Result(withTemplate(factualBlock), RenderMode.FALLBACK_PROVIDER);
        }
    }

    /** Separate ordinary-chat prompt for short non-legal conversation; canned UI greetings remain untouched. */
    public Result answerOrdinaryConversation(String question) {
        if (!enabled) {
            return new Result(null, RenderMode.LEGACY);
        }
        if (wordingClient == null || !wordingClient.isAvailable()) {
            return logOrdinary(new Result(null, RenderMode.FALLBACK_PROVIDER));
        }
        try {
            String redacted = ChatPrivacy.redact(question);
            String raw = wordingClient.generateWording(ORDINARY_SYSTEM_PROMPT, redacted);
            if (isFailureOrEmpty(raw)) {
                return logOrdinary(new Result(null, RenderMode.FALLBACK_PROVIDER));
            }
            JsonNode result = parseStrictJsonObject(raw, ORDINARY_KEYS);
            String reply = clean(result.get("reply").asText());
            if (reply == null || hasDisallowedOrdinaryContent(reply)) {
                return logOrdinary(new Result(null, RenderMode.TEMPLATE_REJECTED));
            }
            return logOrdinary(new Result(reply, RenderMode.LLM));
        } catch (IllegalArgumentException | JsonProcessingException badSchema) {
            return logOrdinary(new Result(null, RenderMode.TEMPLATE_REJECTED));
        } catch (Exception ex) {
            log.warn("[CHAT_ANSWER_LAYER] Ordinary chat fallback activated ({})", ex.getClass().getSimpleName());
            return logOrdinary(new Result(null, RenderMode.FALLBACK_PROVIDER));
        }
    }

    private Result logOrdinary(Result result) {
        log.info("[CHAT_ANSWER_LAYER] mode={}", result.mode().name());
        return result;
    }

    /**
     * In grounded opening/closing framing: ZERO factual tokens (numbers, codes, statutes, spelled-out numbers),
     * ZERO foreign URLs, and ZERO unverified procedural directives are permitted outside the deterministic fact block.
     */
    static boolean hasDisallowedGroundedContent(String candidate, String verifiedFacts) {
        if (candidate == null || candidate.isBlank()) return true;
        if (FACT_TOKEN.matcher(candidate).find()) return true;
        if (PROCEDURAL_DIRECTIVE_PATTERN.matcher(candidate).find()) return true;
        return hasUnverifiedUrl(candidate, verifiedFacts);
    }

    static boolean hasDisallowedOrdinaryContent(String candidate) {
        if (candidate == null || candidate.isBlank()) return true;
        if (FACT_TOKEN.matcher(candidate).find()) return true;
        if (PROCEDURAL_DIRECTIVE_PATTERN.matcher(candidate).find()) return true;
        return hasUnverifiedUrl(candidate, "");
    }

    static boolean hasUnverifiedNumericFact(String candidate, String verifiedFacts) {
        Matcher matcher = FACT_TOKEN.matcher(candidate == null ? "" : candidate);
        var allowed = FACT_TOKEN.matcher(normalize(verifiedFacts)).results()
                .map(match -> normalize(match.group()))
                .collect(java.util.stream.Collectors.toSet());
        while (matcher.find()) {
            if (!allowed.contains(normalize(matcher.group()))) {
                return true;
            }
        }
        return hasUnverifiedUrl(candidate, verifiedFacts)
                || (PROCEDURAL_DIRECTIVE_PATTERN.matcher(candidate == null ? "" : candidate).find()
                    && !PROCEDURAL_DIRECTIVE_PATTERN.matcher(verifiedFacts == null ? "" : verifiedFacts).find());
    }

    private static boolean hasUnverifiedUrl(String candidate, String verifiedFacts) {
        String factsNorm = normalize(verifiedFacts);
        Matcher m = FOREIGN_URL_OR_DOMAIN.matcher(candidate == null ? "" : candidate);
        while (m.find()) {
            String token = normalize(m.group());
            if (!factsNorm.contains(token)) {
                return true;
            }
        }
        return false;
    }

    private JsonNode parseStrictJsonObject(String raw, Set<String> requiredKeys) throws Exception {
        if (raw == null) {
            throw new IllegalArgumentException("null JSON");
        }
        String trimmed = raw.trim();
        if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
            throw new IllegalArgumentException("raw output must be strictly a single JSON object without wrappers or trailing prose");
        }
        try (JsonParser parser = objectMapper.getFactory().createParser(trimmed)) {
            JsonNode node = objectMapper.readTree(parser);
            if (node == null || !node.isObject()) {
                throw new IllegalArgumentException("expected JSON object");
            }
            // Reject trailing tokens/content after the first JSON object
            JsonToken trailing = parser.nextToken();
            if (trailing != null) {
                throw new IllegalArgumentException("trailing content outside JSON object");
            }
            if (node.size() != requiredKeys.size()) {
                throw new IllegalArgumentException("unexpected field count");
            }
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> entry = fields.next();
                if (!requiredKeys.contains(entry.getKey())) {
                    throw new IllegalArgumentException("unexpected JSON field");
                }
                if (entry.getValue() == null || !entry.getValue().isTextual()) {
                    throw new IllegalArgumentException("field must be JSON string");
                }
            }
            return node;
        }
    }

    private boolean isFailureOrEmpty(String raw) {
        return raw == null || raw.isBlank() || RagPromptAndCitationHelper.isAiFailureNotice(raw);
    }

    private static String withTemplate(String facts) {
        return "Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.\n\n" + facts
                + "\n\nNếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ.\n\n"
                + RagQueryService.LEGAL_DISCLAIMER;
    }

    private static String clean(String value) {
        if (value == null) return null;
        String clean = value.trim();
        return clean.isBlank() || clean.length() > 240 ? null : clean;
    }

    private static String normalize(String value) {
        return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFKC)
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .trim();
    }
}
