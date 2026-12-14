package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.core.JsonProcessingException;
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
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Optional post-decision wording layer. It cannot route, retrieve, or change RAG outcomes. */
@Component
public class ChatAnswerLayer {
    private static final Logger log = LoggerFactory.getLogger(ChatAnswerLayer.class);

    public enum Mode { ORDINARY_CONVERSATION, GROUNDED_CONSULTATION }
    public enum RenderMode { LLM, TEMPLATE, FALLBACK, LEGACY }
    public record Result(String answer, RenderMode mode) {}

    private static final String GROUNDED_SYSTEM_PROMPT = """
            Bạn chỉ viết đúng hai trường JSON: opening và closing. Không viết lại khối thông tin.
            Chế độ: tư vấn hành chính có căn cứ. Giọng điệu tự nhiên, lịch sự, ngắn gọn, không khách sáo dài dòng.
            Chỉ dùng dữ kiện trong khối được cung cấp để hiểu ngữ cảnh. Không thêm bất kỳ con số, mã thủ tục,
            khoản tiền, thời hạn, điều khoản hay văn bản pháp lý mới nào. Không đưa các dữ kiện đó vào opening/closing.
            Không thêm markdown hay văn bản ngoài JSON. Ví dụ cấu trúc: {"opening":"...","closing":"..."}.
            """;

    private static final String ORDINARY_SYSTEM_PROMPT = """
            Bạn là trợ lý hội thoại thân thiện của UBND. Trả lời ngắn, tự nhiên, đúng phạm vi thông tin đã có.
            Không đoán dữ kiện hành chính, số liệu, mã thủ tục, lệ phí, thời hạn hay văn bản pháp lý. Nếu câu hỏi chưa rõ,
            hỏi một câu ngắn để xác nhận. Trả lời duy nhất JSON {"reply":"..."}, không thêm văn bản khác.
            """;

    private static final Pattern FACT_TOKEN = Pattern.compile(
            "(?iu)(?:"
                    + "\\bTTHC[-/][A-Z0-9._/-]+"
                    + "|\\b[123]\\.\\d{6}\\b"
                    + "|\\b\\d{1,4}/\\d{4}/[\\p{L}0-9-]+\\b"
                    + "|\\b(?:nghị\\s+định|thông\\s+tư|luật|quyết\\s+định|điều|khoản)\\s+\\d+[\\p{L}0-9/.-]*"
                    + "|(?<![\\p{L}])\\d+(?:[.,/-]\\d+)*(?:\\s?(?:%|đồng|đ|vnđ|vnd|ngày\\s+làm\\s+việc|ngày|giờ|tháng|năm|tuần|phút|nghìn|ngàn|triệu|tỷ))?"
                    + "|\\bmiễn\\s+(?:lệ\\s+)?phí\\b"
                    + "|\\b(?:(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mười\\s+\\w+|trăm|nghìn|ngàn|triệu|tỷ)\\s+){1,5}(?:ngày\\s+làm\\s+việc|ngày|giờ|tháng|năm|tuần|phút|nghìn|ngàn|triệu|tỷ|đồng)\\b"
                    + ")"
    );

    private final AiModelClient aiModelClient;
    private final ObjectMapper objectMapper;

    @Value("${smartward.chat.llm-answer.enabled:false}")
    private boolean enabled;

    @Autowired
    public ChatAnswerLayer(@Autowired(required = false) AiModelClient aiModelClient,
                           @Autowired(required = false) ObjectMapper objectMapper) {
        this.aiModelClient = aiModelClient;
        this.objectMapper = objectMapper == null ? new ObjectMapper() : objectMapper;
    }

    ChatAnswerLayer(AiModelClient aiModelClient, ObjectMapper objectMapper, boolean enabled) {
        this(aiModelClient, objectMapper);
        this.enabled = enabled;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public Result composeGrounded(VerifiedAnswerFacts facts, String legacyAnswer, boolean modelAvailable) {
        return composeGrounded(facts, legacyAnswer, modelAvailable, "");
    }

    public Result composeGrounded(VerifiedAnswerFacts facts, String legacyAnswer, boolean modelAvailable, String question) {
        if (!enabled) {
            return new Result(legacyAnswer, RenderMode.LEGACY);
        }
        String factualBlock = facts.toCitizenBlock(question);
        String promptFacts = ChatPrivacy.redact(facts.toPromptBlock());
        if (!modelAvailable || !isExternalModelAvailable()) {
            return new Result(withTemplate(factualBlock), RenderMode.FALLBACK);
        }
        try {
            String raw = aiModelClient.generateChatResponse(GROUNDED_SYSTEM_PROMPT, promptFacts);
            if (isFailureOrEmpty(raw)) {
                return new Result(withTemplate(factualBlock), RenderMode.FALLBACK);
            }
            JsonNode result = parseJsonObject(raw);
            String opening = clean(result.path("opening").asText());
            String closing = clean(result.path("closing").asText());
            if (opening == null || closing == null
                    || hasUnverifiedNumericFact(opening, promptFacts)
                    || hasUnverifiedNumericFact(closing, promptFacts)) {
                return new Result(withTemplate(factualBlock), RenderMode.TEMPLATE);
            }
            return new Result(opening + "\n\n" + factualBlock + "\n\n" + closing
                    + "\n\n" + RagQueryService.LEGAL_DISCLAIMER, RenderMode.LLM);
        } catch (IllegalArgumentException | JsonProcessingException badJson) {
            return new Result(withTemplate(factualBlock), RenderMode.TEMPLATE);
        } catch (Exception ex) {
            log.warn("[CHAT_ANSWER_LAYER] Grounded wording fallback activated: {}", ex.getMessage());
            return new Result(withTemplate(factualBlock), RenderMode.FALLBACK);
        }
    }

    /** Separate ordinary-chat prompt for short non-legal conversation; canned UI greetings remain untouched. */
    public Result answerOrdinaryConversation(String question) {
        if (!enabled) {
            return new Result(null, RenderMode.LEGACY);
        }
        if (!isExternalModelAvailable()) {
            return logOrdinary(new Result(null, RenderMode.FALLBACK));
        }
        try {
            String redacted = ChatPrivacy.redact(question);
            String raw = aiModelClient.generateChatResponse(ORDINARY_SYSTEM_PROMPT, redacted);
            if (isFailureOrEmpty(raw)) {
                return logOrdinary(new Result(null, RenderMode.FALLBACK));
            }
            JsonNode result = parseJsonObject(raw);
            String reply = clean(result.path("reply").asText());
            if (reply == null || hasUnverifiedNumericFact(reply, "")) {
                return logOrdinary(new Result(null, RenderMode.TEMPLATE));
            }
            return logOrdinary(new Result(reply, RenderMode.LLM));
        } catch (IllegalArgumentException | JsonProcessingException badJson) {
            return logOrdinary(new Result(null, RenderMode.TEMPLATE));
        } catch (Exception ex) {
            log.warn("[CHAT_ANSWER_LAYER] Ordinary chat fallback activated: {}", ex.getMessage());
            return logOrdinary(new Result(null, RenderMode.FALLBACK));
        }
    }

    private Result logOrdinary(Result result) {
        log.info("[CHAT_ANSWER_LAYER] mode={}", result.mode().name().toLowerCase(Locale.ROOT));
        return result;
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
        return false;
    }

    private JsonNode parseJsonObject(String raw) throws Exception {
        String json = raw.trim().replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "");
        JsonNode node = objectMapper.readTree(json);
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("expected JSON object");
        }
        return node;
    }

    private boolean isFailureOrEmpty(String raw) {
        return raw == null || raw.isBlank() || RagPromptAndCitationHelper.isAiFailureNotice(raw);
    }

    private boolean isExternalModelAvailable() {
        return aiModelClient != null
                && !(aiModelClient instanceof DeterministicMockAiClient)
                && !(aiModelClient instanceof SidecarAiModelClient)
                && !aiModelClient.isDeterministicTemplateChat();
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
