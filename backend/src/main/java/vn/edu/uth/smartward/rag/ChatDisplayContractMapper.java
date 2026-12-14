package vn.edu.uth.smartward.rag;

import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ChatDecision;
import vn.edu.uth.smartward.rag.dto.ChatDisplayContract;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.List;

/**
 * Pure post-decision mapper deriving backward-compatible ChatDisplayContract
 * without altering retrieval, thresholds, citations, permissions, or HITL flags.
 */
public final class ChatDisplayContractMapper {

    public static final String CONTRACT_VERSION = "1.1";

    public static final String CACHED_HITL_NEUTRAL_DISPLAY_TEXT =
            "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. "
                    + "Bạn có thể chọn thủ tục gợi ý bên dưới hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã/phường để được hướng dẫn chính xác.";

    private static final String SCOPE_ROUTER_PREFIX = "SCOPE_ROUTER_REDIRECT:";

    private ChatDisplayContractMapper() {
    }

    public static ChatDecision deriveDecision(boolean abstained, boolean needsClarification, boolean hitlQueued) {
        if (hitlQueued) {
            return ChatDecision.HITL;
        }
        if (needsClarification) {
            return ChatDecision.CLARIFY;
        }
        if (abstained) {
            return ChatDecision.ABSTAIN;
        }
        return ChatDecision.ANSWER;
    }

    public static HitlRecordStatus deriveHitlRecordStatus(boolean hitlQueued, Boolean cached) {
        return deriveHitlRecordStatus(hitlQueued, cached, null);
    }

    public static HitlRecordStatus deriveHitlRecordStatus(
            boolean hitlQueued,
            Boolean cached,
            Boolean dbPersisted) {
        if (!hitlQueued) {
            return HitlRecordStatus.NOT_RECORDED;
        }
        if (Boolean.TRUE.equals(cached)) {
            return HitlRecordStatus.CACHED_PREVIOUSLY;
        }
        if (Boolean.FALSE.equals(cached) && Boolean.TRUE.equals(dbPersisted)) {
            return HitlRecordStatus.RECORDED;
        }
        return HitlRecordStatus.UNCONFIRMED;
    }

    public static RagAskResponse enrich(RagAskResponse response) {
        return enrich(response, null, null);
    }

    public static RagAskResponse enrich(
            RagAskResponse response,
            Boolean hitlDbPersisted,
            ChatAnswerOrigin explicitOrigin) {
        if (response == null) {
            return null;
        }
        ChatDecision rawDecision = deriveDecision(
                response.isAbstained(),
                response.isNeedsClarification(),
                response.isHitlQueued()
        );
        HitlRecordStatus hitlRecordStatus = deriveHitlRecordStatus(
                response.isHitlQueued(),
                response.isCached(),
                hitlDbPersisted
        );
        String displayText = resolveDisplayText(response.getAnswer(), hitlRecordStatus);
        List<LegalCitationDto> citations = response.getCitations();
        int sourceCount = citations != null ? citations.size() : 0;

        ChatAnswerOrigin answerOrigin;
        if (explicitOrigin != null) {
            answerOrigin = explicitOrigin;
        } else if (rawDecision == ChatDecision.ANSWER) {
            answerOrigin = ChatAnswerOrigin.UNKNOWN;
        } else {
            answerOrigin = ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL;
        }

        boolean showProcedureMenu = !isScopeRedirect(response.getAbstentionReason())
                && hasItems(response.getSuggestions());
        ChatDisplayContract previous = response.getDisplay();

        response.setDisplay(ChatDisplayContract.builder()
                .contractVersion(CONTRACT_VERSION)
                .rawDecision(rawDecision)
                .displayText(displayText)
                .answerOrigin(answerOrigin)
                .hitlRecordStatus(hitlRecordStatus)
                .permissionDenied(false)
                .injectionBlocked(false)
                .fallbackUsed(false)
                .cached(response.isCached())
                .showCitations(sourceCount > 0)
                .showProcedureMenu(showProcedureMenu)
                .verifiedProcedureCode(response.getResolvedProcedureCode())
                .sourceCount(sourceCount)
                .verifiedFacts(previous != null ? previous.getVerifiedFacts() : null)
                .renderMode(previous != null ? previous.getRenderMode() : null)
                .build());
        return response;
    }

    public static AgentChatResponse enrich(
            AgentChatResponse response,
            Boolean cachedFromRag,
            boolean permissionDenied,
            boolean overloadFallback) {
        return enrich(response, cachedFromRag, null, null, permissionDenied, overloadFallback);
    }

    public static AgentChatResponse enrich(
            AgentChatResponse response,
            Boolean cachedFromRag,
            Boolean hitlDbPersisted,
            ChatAnswerOrigin explicitOrigin,
            boolean permissionDenied,
            boolean overloadFallback) {
        return enrich(
                response,
                cachedFromRag,
                cachedFromRag,
                hitlDbPersisted,
                explicitOrigin,
                permissionDenied,
                overloadFallback
        );
    }

    public static AgentChatResponse enrich(
            AgentChatResponse response,
            Boolean anyStepCached,
            Boolean hitlStepCached,
            Boolean hitlDbPersisted,
            ChatAnswerOrigin explicitOrigin,
            boolean permissionDenied,
            boolean overloadFallback) {
        if (response == null) {
            return null;
        }
        ChatDecision rawDecision = deriveDecision(
                response.isAbstained(),
                response.isNeedsClarification(),
                response.isHitlQueued()
        );
        HitlRecordStatus hitlRecordStatus = deriveHitlRecordStatus(
                response.isHitlQueued(),
                hitlStepCached,
                hitlDbPersisted
        );
        String displayText = resolveDisplayText(response.getAnswer(), hitlRecordStatus);
        List<LegalCitationDto> citations = response.getCitations();
        int sourceCount = citations != null ? citations.size() : 0;

        ChatAnswerOrigin answerOrigin;
        if (overloadFallback) {
            answerOrigin = ChatAnswerOrigin.FALLBACK_OVERLOAD;
        } else if (permissionDenied || response.isInjectionBlocked()) {
            answerOrigin = ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL;
        } else if (explicitOrigin != null) {
            answerOrigin = explicitOrigin;
        } else if (rawDecision == ChatDecision.ANSWER) {
            answerOrigin = ChatAnswerOrigin.UNKNOWN;
        } else {
            answerOrigin = ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL;
        }

        boolean suppressMenu = permissionDenied
                || response.isInjectionBlocked()
                || overloadFallback
                || isScopeRedirect(response.getAbstentionReason());
        boolean showProcedureMenu = !suppressMenu && hasItems(response.getSuggestions());
        ChatDisplayContract previous = response.getDisplay();

        response.setDisplay(ChatDisplayContract.builder()
                .contractVersion(CONTRACT_VERSION)
                .rawDecision(rawDecision)
                .displayText(displayText)
                .answerOrigin(answerOrigin)
                .hitlRecordStatus(hitlRecordStatus)
                .permissionDenied(permissionDenied)
                .injectionBlocked(response.isInjectionBlocked())
                .fallbackUsed(response.isFallbackUsed())
                .cached(Boolean.TRUE.equals(anyStepCached))
                .showCitations(sourceCount > 0)
                .showProcedureMenu(showProcedureMenu)
                .verifiedProcedureCode(response.getResolvedProcedureCode())
                .sourceCount(sourceCount)
                .verifiedFacts(previous != null ? previous.getVerifiedFacts() : null)
                .renderMode(previous != null ? previous.getRenderMode() : null)
                .build());
        return response;
    }

    private static String resolveDisplayText(String originalAnswer, HitlRecordStatus hitlRecordStatus) {
        if (hitlRecordStatus == HitlRecordStatus.CACHED_PREVIOUSLY
                || hitlRecordStatus == HitlRecordStatus.UNCONFIRMED) {
            return CACHED_HITL_NEUTRAL_DISPLAY_TEXT;
        }
        return originalAnswer;
    }

    private static boolean isScopeRedirect(String abstentionReason) {
        return abstentionReason != null && abstentionReason.startsWith(SCOPE_ROUTER_PREFIX);
    }

    private static boolean hasItems(List<?> list) {
        return list != null && !list.isEmpty();
    }
}
