package vn.edu.uth.smartward.agent;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import vn.edu.uth.smartward.rag.RagQueryService;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Wraps RagQueryService as a safe Agent Tool (TASK-036).
 * Preserves theta=0.78 abstention guardrail, [CHUNK_CODE] citation grounding, SQL ACL, and HITL routing.
 */
@Component
@RequiredArgsConstructor
public class LegalKnowledgeTool implements CivicAgentTool {

    public static final String TOOL_NAME = "legal_knowledge_search";

    private final RagQueryService ragQueryService;

    @Override
    public String name() {
        return TOOL_NAME;
    }

    @Override
    public String displayLabel() {
        return "Tra cứu quy định & thủ tục pháp lý";
    }

    @Override
    public String description() {
        return "Tra cứu quy định pháp luật, thành phần hồ sơ, thời hạn giải quyết và lệ phí thủ tục hành chính cấp xã qua Legal RAG (chốt chặn theta=0.78).";
    }

    @Override
    public Set<AgentRole> allowedRoles() {
        return EnumSet.of(AgentRole.CITIZEN, AgentRole.OFFICER, AgentRole.ADMIN);
    }

    @Override
    public String inputSchemaJson() {
        return "{\"type\":\"object\",\"properties\":{\"question\":{\"type\":\"string\",\"description\":\"Câu hỏi về thủ tục hoặc giấy tờ cần chuẩn bị\"}},\"required\":[\"question\"]}";
    }

    @Override
    public AgentToolResult execute(AgentExecutionContext context, Map<String, Object> args) {
        String question = args != null && args.get("question") != null
                ? String.valueOf(args.get("question")).trim()
                : "";
        if (question.isBlank()) {
            question = context.originalMessage() != null ? context.originalMessage().trim() : "";
        }
        if (question.isBlank()) {
            return AgentToolResult.error(TOOL_NAME, "Không có nội dung câu hỏi pháp lý để tra cứu.", Map.of());
        }

        String wardNameArg = args != null && args.get("wardName") != null
                ? String.valueOf(args.get("wardName")).trim()
                : null;
        RagAskRequest ragReq = RagAskRequest.builder()
                .question(question)
                .wardCode(context.wardCode())
                .wardName(wardNameArg)
                .sessionId(context.sessionId())
                .idempotencyKey(context.idempotencyKey())
                .history(context.history())
                .build();

        String clientIp = context.clientIp() != null ? context.clientIp() : "127.0.0.1";
        RagAskResponse ragResp = (context.officerBadgeId() != null || context.sessionId() != null)
                ? ragQueryService.askQuestion(ragReq, clientIp, context.officerBadgeId(), context.sessionId())
                : ragQueryService.askQuestion(ragReq, clientIp);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("abstained", ragResp.isAbstained());
        data.put("hitlQueued", ragResp.isHitlQueued());
        data.put("needsClarification", ragResp.isNeedsClarification());
        data.put("maxSimilarity", ragResp.getMaxSimilarity());
        data.put("appliedThreshold", ragResp.getAppliedThreshold());
        data.put("cached", ragResp.isCached());
        if (ragResp.getDisplay() != null) {
            data.put("hitlDbPersisted", ragResp.getDisplay().getHitlRecordStatus() == HitlRecordStatus.RECORDED);
            if (ragResp.getDisplay().getAnswerOrigin() != null) {
                data.put("answerOrigin", ragResp.getDisplay().getAnswerOrigin());
            }
            if (ragResp.getDisplay().getRenderMode() != null) {
                data.put("renderMode", ragResp.getDisplay().getRenderMode());
            }
            if (ragResp.getDisplay().getVerifiedFacts() != null && !ragResp.getDisplay().getVerifiedFacts().isEmpty()) {
                data.put("verifiedFacts", ragResp.getDisplay().getVerifiedFacts());
            }
        }
        if (ragResp.getSuggestions() != null) {
            data.put("suggestions", ragResp.getSuggestions());
        }
        if (ragResp.getAlternativeProcedures() != null) {
            data.put("alternativeProcedures", ragResp.getAlternativeProcedures());
        }
        if (ragResp.getAbstentionReason() != null) {
            data.put("abstentionReason", ragResp.getAbstentionReason());
        }
        if (ragResp.getResolvedProcedureCode() != null) {
            data.put("resolvedProcedureCode", ragResp.getResolvedProcedureCode());
        }
        if (ragResp.getWordingLatencyMs() != null) {
            data.put("wordingLatencyMs", ragResp.getWordingLatencyMs());
        }

        return AgentToolResult.ok(
                TOOL_NAME,
                ragResp.getAnswer(),
                data,
                null,
                ragResp.getCitations(),
                ragResp.isAbstained()
        );
    }
}
