package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ChatDecision;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ChatDisplayContractMapperTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void enrichAnswerWithExplicitOriginsDistinguishesLlmTemplateAndUnknown() {
        RagAskResponse base = RagAskResponse.builder()
                .answer("1. TÓM TẮT THỦ TỤC: Đăng ký kết hôn miễn lệ phí.")
                .abstained(false)
                .needsClarification(false)
                .hitlQueued(false)
                .cached(false)
                .resolvedProcedureCode("TTHC-HT-02")
                .suggestions(List.of("Lệ phí bao nhiêu?", "Thời hạn giải quyết?"))
                .citations(List.of(LegalCitationDto.builder()
                        .chunkCode("TTHC-HT-02_V27_OVERVIEW")
                        .procedureCode("TTHC-HT-02")
                        .title("Đăng ký kết hôn")
                        .legalReference("Luật Hộ tịch 2014")
                        .build()))
                .build();

        // Without explicit origin, ANSWER must NOT guess TEMPLATE_VERIFIED from citations
        ChatDisplayContractMapper.enrich(base);
        assertEquals(ChatDecision.ANSWER, base.getDisplay().getRawDecision());
        assertEquals(ChatAnswerOrigin.UNKNOWN, base.getDisplay().getAnswerOrigin());
        assertEquals(HitlRecordStatus.NOT_RECORDED, base.getDisplay().getHitlRecordStatus());
        assertTrue(base.getDisplay().isShowCitations());
        assertEquals(1, base.getDisplay().getSourceCount());

        // With explicit LLM_GENERATED origin (Gemini + citations)
        ChatDisplayContractMapper.enrich(base, false, ChatAnswerOrigin.LLM_GENERATED);
        assertEquals(ChatAnswerOrigin.LLM_GENERATED, base.getDisplay().getAnswerOrigin());

        // With explicit TEMPLATE_VERIFIED origin (structured DB / mock template)
        ChatDisplayContractMapper.enrich(base, false, ChatAnswerOrigin.TEMPLATE_VERIFIED);
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, base.getDisplay().getAnswerOrigin());
    }

    @Test
    void enrichClarifyMapsClarifyDecisionAndKeepsMenu() {
        RagAskResponse response = RagAskResponse.builder()
                .answer("Mình chưa rõ bạn cần thủ tục nào.")
                .abstained(true)
                .needsClarification(true)
                .hitlQueued(false)
                .abstentionReason("NEEDS_CLARIFICATION_MULTI_CANDIDATE")
                .suggestions(List.of("Thủ tục đăng ký khai sinh", "Thủ tục cấp bản sao trích lục hộ tịch"))
                .citations(List.of())
                .build();

        ChatDisplayContractMapper.enrich(response, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

        assertEquals(ChatDecision.CLARIFY, response.getDisplay().getRawDecision());
        assertEquals(ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL, response.getDisplay().getAnswerOrigin());
        assertEquals(HitlRecordStatus.NOT_RECORDED, response.getDisplay().getHitlRecordStatus());
        assertFalse(response.getDisplay().isShowCitations());
        assertTrue(response.getDisplay().isShowProcedureMenu());
    }

    @Test
    void enrichHitlRequiresConfirmedDbInsertForRecordedOtherwiseUnconfirmedOrCachedPreviously() {
        RagAskResponse hitlResp = RagAskResponse.builder()
                .answer("Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy. Câu hỏi đã được ghi nhận để cán bộ bổ sung.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .cached(false)
                .suggestions(List.of("Đăng ký khai sinh", "Đăng ký kết hôn"))
                .citations(List.of())
                .build();

        // 1. No DB confirmation -> UNCONFIRMED + neutral text (even with cached=false)
        ChatDisplayContractMapper.enrich(hitlResp, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
        assertEquals(ChatDecision.HITL, hitlResp.getDisplay().getRawDecision());
        assertEquals(HitlRecordStatus.UNCONFIRMED, hitlResp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, hitlResp.getDisplay().getDisplayText());
        assertFalse(hitlResp.getDisplay().getDisplayText().toLowerCase().contains("đã được ghi nhận"));
        assertTrue(hitlResp.isHitlQueued());

        // 2. Legacy enrich without dbPersisted parameter -> also UNCONFIRMED
        ChatDisplayContractMapper.enrich(hitlResp);
        assertEquals(HitlRecordStatus.UNCONFIRMED, hitlResp.getDisplay().getHitlRecordStatus());

        // 3. Confirmed DB insert + cached=false -> RECORDED + original text
        ChatDisplayContractMapper.enrich(hitlResp, true, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
        assertEquals(HitlRecordStatus.RECORDED, hitlResp.getDisplay().getHitlRecordStatus());
        assertEquals(hitlResp.getAnswer(), hitlResp.getDisplay().getDisplayText());

        // 4. Cached hit -> CACHED_PREVIOUSLY + neutral text (even if dbPersisted=false)
        hitlResp.setCached(true);
        ChatDisplayContractMapper.enrich(hitlResp, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
        assertEquals(HitlRecordStatus.CACHED_PREVIOUSLY, hitlResp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, hitlResp.getDisplay().getDisplayText());
        assertTrue(hitlResp.isHitlQueued());
        assertTrue(hitlResp.isAbstained());
    }

    @Test
    void enrichAgentUnconfirmedHitlAndUnknownOrigin() {
        AgentChatResponse hitlAgent = AgentChatResponse.builder()
                .answer("Câu hỏi đã được ghi nhận để cán bộ bổ sung.")
                .role("CITIZEN")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .suggestions(List.of("Đăng ký khai sinh"))
                .citations(List.of())
                .build();

        ChatDisplayContractMapper.enrich(hitlAgent, null, false, false);
        assertEquals(ChatDecision.HITL, hitlAgent.getDisplay().getRawDecision());
        assertEquals(HitlRecordStatus.UNCONFIRMED, hitlAgent.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, hitlAgent.getDisplay().getDisplayText());

        AgentChatResponse answerAgent = AgentChatResponse.builder()
                .answer("Hồ sơ đang được xử lý.")
                .role("CITIZEN")
                .abstained(false)
                .needsClarification(false)
                .hitlQueued(false)
                .citations(List.of())
                .build();
        ChatDisplayContractMapper.enrich(answerAgent, false, false, false);
        assertEquals(ChatAnswerOrigin.UNKNOWN, answerAgent.getDisplay().getAnswerOrigin());
    }

    @Test
    void enrichScopeRedirectAndRbacSuppressProcedureMenu() {
        RagAskResponse scopeRedirect = RagAskResponse.builder()
                .answer("Đây là thông tin ngoài phạm vi hành chính xã.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(false)
                .abstentionReason("SCOPE_ROUTER_REDIRECT:WEATHER")
                .suggestions(List.of("Đăng ký khai sinh"))
                .citations(List.of())
                .build();

        ChatDisplayContractMapper.enrich(scopeRedirect, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
        assertEquals(ChatDecision.ABSTAIN, scopeRedirect.getDisplay().getRawDecision());
        assertFalse(scopeRedirect.getDisplay().isShowProcedureMenu());

        AgentChatResponse rbacDenied = AgentChatResponse.builder()
                .answer("Chức năng thống kê vận hành nội bộ chỉ dành cho Cán bộ xã.")
                .role("CITIZEN")
                .abstained(true)
                .suggestions(List.of("Đăng ký khai sinh"))
                .citations(List.of())
                .build();

        ChatDisplayContractMapper.enrich(rbacDenied, false, true, false);
        assertEquals(ChatDecision.ABSTAIN, rbacDenied.getDisplay().getRawDecision());
        assertTrue(rbacDenied.getDisplay().isPermissionDenied());
        assertFalse(rbacDenied.getDisplay().isShowProcedureMenu());
        assertEquals(ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL, rbacDenied.getDisplay().getAnswerOrigin());
    }

    @Test
    void enrichOverloadFallbackSetsFallbackOverloadOrigin() {
        AgentChatResponse overload = AgentChatResponse.builder()
                .answer("Hệ thống trợ lý đang tạm quá tải.")
                .role("CITIZEN")
                .abstained(true)
                .fallbackUsed(true)
                .citations(List.of())
                .build();

        ChatDisplayContractMapper.enrich(overload, false, false, true);

        assertEquals(ChatDecision.ABSTAIN, overload.getDisplay().getRawDecision());
        assertEquals(ChatAnswerOrigin.FALLBACK_OVERLOAD, overload.getDisplay().getAnswerOrigin());
        assertTrue(overload.getDisplay().isFallbackUsed());
        assertFalse(overload.getDisplay().isShowProcedureMenu());
    }

    @Test
    void backwardCompatibilityDeserializesLegacyAndNewPayloadsCleanly() throws Exception {
        String legacyRagJson = """
                {
                  "answer": "Hướng dẫn đăng ký khai sinh",
                  "abstained": false,
                  "maxSimilarity": 0.85,
                  "appliedThreshold": 0.60,
                  "citations": [],
                  "cached": false,
                  "responseTimeMs": 25,
                  "disclaimer": "Lưu ý pháp lý",
                  "resolvedProcedureCode": "TTHC-HT-01",
                  "hitlQueued": false,
                  "needsClarification": false
                }
                """;
        RagAskResponse parsedLegacy = objectMapper.readValue(legacyRagJson, RagAskResponse.class);
        assertNull(parsedLegacy.getDisplay());
        assertEquals("TTHC-HT-01", parsedLegacy.getResolvedProcedureCode());

        ChatDisplayContractMapper.enrich(parsedLegacy);
        assertEquals(ChatAnswerOrigin.UNKNOWN, parsedLegacy.getDisplay().getAnswerOrigin());

        String newRagJson = objectMapper.writeValueAsString(parsedLegacy);
        Map<?, ?> rawMap = objectMapper.readValue(newRagJson, Map.class);
        assertTrue(rawMap.containsKey("display"));
        assertEquals("Hướng dẫn đăng ký khai sinh", rawMap.get("answer"));
        assertEquals(false, rawMap.get("abstained"));
        assertEquals("TTHC-HT-01", rawMap.get("resolvedProcedureCode"));

        LegacyStrictRagDto strictLegacy = objectMapper.readValue(newRagJson, LegacyStrictRagDto.class);
        assertEquals("Hướng dẫn đăng ký khai sinh", strictLegacy.answer);
        assertFalse(strictLegacy.abstained);
        assertEquals("TTHC-HT-01", strictLegacy.resolvedProcedureCode);

        String legacyAgentJson = """
                {
                  "answer": "Nội dung Agent cũ",
                  "role": "CITIZEN",
                  "steps": [],
                  "actionCards": [],
                  "citations": [],
                  "abstained": true,
                  "fallbackUsed": false,
                  "budgetExhausted": false,
                  "hitlQueued": true,
                  "needsClarification": false
                }
                """;
        AgentChatResponse parsedLegacyAgent = objectMapper.readValue(legacyAgentJson, AgentChatResponse.class);
        assertNull(parsedLegacyAgent.getDisplay());
        assertTrue(parsedLegacyAgent.isHitlQueued());
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    static class LegacyStrictRagDto {
        public String answer;
        public boolean abstained;
        public boolean hitlQueued;
        public boolean needsClarification;
        public String resolvedProcedureCode;
    }
}
