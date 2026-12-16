package vn.edu.uth.smartward.agent;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import vn.edu.uth.smartward.agent.dto.AgentChatRequest;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse.AgentStepDto;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.ai.DeterministicMockAiClient;
import vn.edu.uth.smartward.rag.ChatDisplayContractMapper;
import vn.edu.uth.smartward.rag.RagIntentAndContextResolver;
import vn.edu.uth.smartward.rag.RagPromptAndCitationHelper;
import vn.edu.uth.smartward.rag.RagQueryService;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ConversationTurnDto;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Central Orchestrator for SmartWard Civic AI Agent Platform (TASK-035).
 * Enforces:
 * - Role-scoped tool visibility via ToolRegistry (CITIZEN / OFFICER / ADMIN)
 * - Budget Guard: maxToolCalls <= 3 and totalTimeoutMs <= 15000ms
 * - Automatic safe fallback to RagQueryService when LLM or orchestration fails/times out
 */
@Slf4j
@Service
public class CivicSupervisorAgent {

    public static final int DEFAULT_MAX_TOOL_CALLS = 3;
    public static final long DEFAULT_TOTAL_TIMEOUT_MS = 15_000L;

    public static final String AGENT_DISCLAIMER =
            "Trợ lý SmartWard AI hỗ trợ tra cứu và điền nháp tờ khai theo quy định hành chính; " +
            "mọi hồ sơ chính thức đều cần công dân rà soát và tự xác nhận nộp theo thẩm quyền UBND cấp xã.";

    private static final Pattern WARD_CODE_PATTERN = Pattern.compile("\\b(AG_[A-Z0-9_]+)\\b", Pattern.CASE_INSENSITIVE);

    private final ToolRegistry toolRegistry;
    private final RagQueryService ragQueryService;
    private final AiModelClient aiModelClient;
    private final ObjectMapper objectMapper;
    private final PromptInjectionGuard promptInjectionGuard;
    private final AgentTraceService agentTraceService;
    private final AgentSessionMemoryService sessionMemoryService;
    private final ExecutorService toolExecutor;

    @Value("${smartward.agent.max-tool-calls:3}")
    private int maxToolCalls = DEFAULT_MAX_TOOL_CALLS;

    @Value("${smartward.agent.total-timeout-ms:15000}")
    private long totalTimeoutMs = DEFAULT_TOTAL_TIMEOUT_MS;

    @Value("${smartward.agent.llm-planner-enabled:true}")
    private boolean llmPlannerEnabled = true;
    @Value("${smartward.ai.local-only:false}")
    private boolean localOnly;
    @Autowired(required = false)
    private vn.edu.uth.smartward.ward.WardContactDirectory wardContacts;

    @Autowired
    public CivicSupervisorAgent(ToolRegistry toolRegistry,
                                RagQueryService ragQueryService,
                                @Autowired(required = false) AiModelClient aiModelClient,
                                @Autowired(required = false) ObjectMapper objectMapper,
                                @Autowired(required = false) PromptInjectionGuard promptInjectionGuard,
                                @Autowired(required = false) AgentTraceService agentTraceService,
                                @Autowired(required = false) AgentSessionMemoryService sessionMemoryService) {
        this.toolRegistry = toolRegistry;
        this.ragQueryService = ragQueryService;
        this.aiModelClient = aiModelClient;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.promptInjectionGuard = promptInjectionGuard != null ? promptInjectionGuard : new PromptInjectionGuard();
        this.agentTraceService = agentTraceService;
        this.sessionMemoryService = sessionMemoryService;
        this.toolExecutor = Executors.newFixedThreadPool(4, runnable -> {
            Thread t = new Thread(runnable, "civic-agent-worker");
            t.setDaemon(true);
            return t;
        });
    }

    CivicSupervisorAgent(ToolRegistry toolRegistry,
                         RagQueryService ragQueryService,
                         AiModelClient aiModelClient,
                         ObjectMapper objectMapper,
                         PromptInjectionGuard promptInjectionGuard,
                         AgentTraceService agentTraceService) {
        this(toolRegistry, ragQueryService, aiModelClient, objectMapper, promptInjectionGuard, agentTraceService, null);
    }

    CivicSupervisorAgent(ToolRegistry toolRegistry,
                         RagQueryService ragQueryService,
                         AiModelClient aiModelClient,
                         ObjectMapper objectMapper) {
        this(toolRegistry, ragQueryService, aiModelClient, objectMapper, new PromptInjectionGuard(), null, null);
    }

    CivicSupervisorAgent(ToolRegistry toolRegistry,
                         RagQueryService ragQueryService,
                         AiModelClient aiModelClient,
                         ObjectMapper objectMapper,
                         int maxToolCalls,
                         long totalTimeoutMs) {
        this(toolRegistry, ragQueryService, aiModelClient, objectMapper, new PromptInjectionGuard(), null, null);
        this.maxToolCalls = maxToolCalls;
        this.totalTimeoutMs = totalTimeoutMs;
    }

    @PreDestroy
    public void shutdown() {
        toolExecutor.shutdownNow();
    }

    public record PlannedToolCall(String toolName, Map<String, Object> args) {}

    public AgentChatResponse chat(AgentChatRequest request, AgentExecutionContext baseContext) {
        long startMs = System.currentTimeMillis();
        int effectiveMaxCalls = Math.max(1, Math.min(maxToolCalls, DEFAULT_MAX_TOOL_CALLS));
        long effectiveTimeoutMs = Math.max(200L, Math.min(totalTimeoutMs, DEFAULT_TOTAL_TIMEOUT_MS));
        long deadlineMs = startMs + effectiveTimeoutMs;

        AgentRole role = baseContext.role() != null ? baseContext.role() : AgentRole.CITIZEN;
        List<ConversationTurnDto> effectiveHistory = request.getHistory();
        if ((effectiveHistory == null || effectiveHistory.isEmpty())
                && baseContext.sessionId() != null && !baseContext.sessionId().isBlank()
                && sessionMemoryService != null) {
            effectiveHistory = sessionMemoryService.getHistory(baseContext.sessionId());
        }
        AgentExecutionContext ctx = new AgentExecutionContext(
                role,
                baseContext.officerBadgeId(),
                baseContext.wardCode(),
                baseContext.clientIp(),
                baseContext.sessionId(),
                request.getMessage(),
                request.getFormType(),
                effectiveHistory,
                deadlineMs
        );

        String message = request.getMessage() != null ? request.getMessage().trim() : "";

        // TASK-039: Screen prompt injection / role spoof / SQL or secret extraction before any Tool or LLM call
        PromptInjectionGuard.InspectionResult guardResult = promptInjectionGuard.inspectUserPrompt(message);
        if (guardResult.flagged()) {
            log.warn("PromptInjectionGuard blocked request (role={}, reason={})", role, guardResult.reason());
            String refusal = "Yêu cầu bị từ chối do chứa mẫu chỉ thị không hợp lệ hoặc dấu hiệu can thiệp hệ thống. "
                    + "Vui lòng đặt câu hỏi hành chính thông thường bằng tiếng Việt.";
            long latency = System.currentTimeMillis() - startMs;
            String traceId = recordTraceSafe(role, ctx.wardCode(), message, refusal, List.of(), latency, true, guardResult.reason());
            return ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                    .answer(refusal)
                    .role(role.name())
                    .steps(List.of())
                    .actionCards(List.of())
                    .citations(List.of())
                    .abstained(true)
                    .fallbackUsed(false)
                    .budgetExhausted(false)
                    .injectionBlocked(true)
                    .traceId(traceId)
                    .totalLatencyMs(latency)
                    .disclaimer(AGENT_DISCLAIMER)
                    .build(), false, false, false);
        }

        if (role == AgentRole.CITIZEN && wardContacts != null) {
            var contactAnswer = wardContacts.answerContactQuestion(ctx.wardCode(), message);
            if (contactAnswer.isPresent()) {
                return ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                        .answer(contactAnswer.get()).role(role.name())
                        .steps(List.of()).actionCards(List.of()).citations(List.of())
                        .abstained(false).totalLatencyMs(System.currentTimeMillis() - startMs)
                        .build(), false, false, false);
            }
        }

        // Explicit RBAC guard when CITIZEN asks strictly for officer/admin internal ward operational analytics
        if (role == AgentRole.CITIZEN && isWardAnalyticsIntent(message)
                && !isDossierIntent(message) && !isFormDraftIntent(message, request.getFormType()) && !isLegalGuidanceIntent(message)) {
            String deniedMsg = "Chức năng thống kê vận hành nội bộ (hồ sơ quá hạn SLA, tổng hợp sự cố cấp xã) chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.";
            long latency = System.currentTimeMillis() - startMs;
            String traceId = recordTraceSafe(role, ctx.wardCode(), message, deniedMsg, List.of(), latency, false, null);
            return ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                    .answer(deniedMsg)
                    .role(role.name())
                    .steps(List.of())
                    .actionCards(List.of())
                    .citations(List.of())
                    .abstained(true)
                    .fallbackUsed(false)
                    .budgetExhausted(false)
                    .injectionBlocked(false)
                    .traceId(traceId)
                    .totalLatencyMs(latency)
                    .disclaimer(AGENT_DISCLAIMER)
                    .build(), false, true, false);
        }

        List<PlannedToolCall> plan;
        boolean llmFallbackTriggered = false;
        long plannerStartMs = System.currentTimeMillis();
        boolean[] plannerLlmCalled = new boolean[] { false };
        try {
            plan = buildExecutionPlan(ctx, plannerLlmCalled);
        } catch (Exception ex) {
            log.warn("Agent planning failed ({}), falling back to deterministic plan", ex.getMessage());
            llmFallbackTriggered = true;
            plan = buildDeterministicPlan(ctx);
        }
        long plannerMs = System.currentTimeMillis() - plannerStartMs;

        if (plan.isEmpty()) {
            return fallbackToRag(ctx, startMs, true, false);
        }

        boolean budgetExhausted = plan.size() > effectiveMaxCalls;
        List<PlannedToolCall> boundedPlan = plan.size() > effectiveMaxCalls
                ? plan.subList(0, effectiveMaxCalls)
                : plan;

        List<AgentStepDto> executedSteps = new ArrayList<>();
        List<AgentToolResult> results = new ArrayList<>();
        List<AgentActionCard> actionCards = new ArrayList<>();
        Map<String, LegalCitationDto> uniqueCitations = new LinkedHashMap<>();

        String discoveredProcedureName = null;
        String discoveredOfficerFeedback = null;
        boolean anyAbstained = false;

        for (int i = 0; i < boundedPlan.size(); i++) {
            long remainingMs = ctx.remainingBudgetMs();
            if (remainingMs <= 0L) {
                budgetExhausted = true;
                log.warn("CivicSupervisorAgent budget timeout reached after {} steps", i);
                break;
            }

            PlannedToolCall call = boundedPlan.get(i);
            Optional<CivicAgentTool> toolOpt = toolRegistry.findAuthorizedTool(call.toolName(), role);
            if (toolOpt.isEmpty()) {
                log.warn("Skipping unauthorized or unknown tool '{}' for role {}", call.toolName(), role);
                continue;
            }

            CivicAgentTool tool = toolOpt.get();
            Map<String, Object> effectiveArgs = new LinkedHashMap<>(call.args() != null ? call.args() : Map.of());

            // Cross-step context enrichment: pass procedureName from DossierStatusTool into LegalKnowledgeTool
            if (LegalKnowledgeTool.TOOL_NAME.equals(tool.name()) && discoveredProcedureName != null) {
                String baseQ = effectiveArgs.get("question") != null
                        ? String.valueOf(effectiveArgs.get("question"))
                        : message;
                String enrichedQ = baseQ + " (Thủ tục: " + discoveredProcedureName
                        + (discoveredOfficerFeedback != null ? "; Yêu cầu bổ sung: " + discoveredOfficerFeedback : "")
                        + ")";
                effectiveArgs.put("question", enrichedQ);
            }

            long stepStart = System.currentTimeMillis();
            try {
                AgentToolResult toolResult = CompletableFuture
                        .supplyAsync(() -> tool.execute(ctx, effectiveArgs), toolExecutor)
                        .orTimeout(remainingMs, TimeUnit.MILLISECONDS)
                        .join();

                long stepLatency = System.currentTimeMillis() - stepStart;
                executedSteps.add(AgentStepDto.builder()
                        .stepIndex(executedSteps.size() + 1)
                        .toolName(tool.name())
                        .label(tool.displayLabel())
                        .success(toolResult.success())
                        .latencyMs(stepLatency)
                        .build());

                results.add(toolResult);
                if (toolResult.actionCard() != null) {
                    actionCards.add(toolResult.actionCard());
                }
                if (toolResult.citations() != null) {
                    for (LegalCitationDto c : toolResult.citations()) {
                        if (c != null && c.getChunkCode() != null) {
                            uniqueCitations.putIfAbsent(c.getChunkCode(), c);
                        }
                    }
                }
                if (toolResult.abstained()) {
                    anyAbstained = true;
                }
                if (DossierStatusTool.TOOL_NAME.equals(tool.name()) && toolResult.success() && toolResult.data() != null) {
                    Object procName = toolResult.data().get("procedureName");
                    if (procName != null && !String.valueOf(procName).isBlank()) {
                        discoveredProcedureName = String.valueOf(procName);
                    }
                    Object feedback = toolResult.data().get("officerFeedback");
                    if (feedback != null && !String.valueOf(feedback).isBlank()) {
                        discoveredOfficerFeedback = String.valueOf(feedback);
                    }
                }
            } catch (Exception ex) {
                long stepLatency = System.currentTimeMillis() - stepStart;
                log.warn("Tool '{}' execution failed/timed out after {}ms: {}", tool.name(), stepLatency, ex.getMessage());
                executedSteps.add(AgentStepDto.builder()
                        .stepIndex(executedSteps.size() + 1)
                        .toolName(tool.name())
                        .label(tool.displayLabel())
                        .success(false)
                        .latencyMs(stepLatency)
                        .build());
                if (ctx.remainingBudgetMs() <= 0L) {
                    budgetExhausted = true;
                    break;
                }
            }
        }

        // If every step failed or timed out, safely fall back to direct RagQueryService
        boolean anySuccess = results.stream().anyMatch(AgentToolResult::success);
        if (!anySuccess && results.isEmpty()) {
            return fallbackToRag(ctx, startMs, true, budgetExhausted);
        }

        String synthesized = synthesizeAnswer(results, budgetExhausted);
        boolean allAbstained = !results.isEmpty() && results.stream().allMatch(AgentToolResult::abstained);
        long totalLatency = System.currentTimeMillis() - startMs;
        String traceId = recordTraceSafe(role, ctx.wardCode(), message, synthesized, executedSteps, totalLatency, false, null);

        List<String> propagatedSuggestions = null;
        List<String> propagatedAlternatives = null;
        boolean propagatedHitlQueued = false;
        boolean propagatedNeedsClarification = false;
        String propagatedAbstentionReason = null;
        Double propagatedMaxSimilarity = null;
        Double propagatedAppliedThreshold = null;
        String toolResolvedProcCode = null;
        Boolean propagatedCached = null;
        Boolean propagatedHitlStepCached = null;
        Boolean propagatedHitlDbPersisted = null;
        ChatAnswerOrigin propagatedAnswerOrigin = null;
        String propagatedRenderMode = null;
        Long propagatedWordingLatencyMs = null;
        Long propagatedRagLatencyMs = null;
        Map<String, vn.edu.uth.smartward.rag.dto.ChatDisplayContract.VerifiedFieldFactDto> propagatedVerifiedFacts = null;

        for (AgentStepDto step : executedSteps) {
            if (LegalKnowledgeTool.TOOL_NAME.equals(step.getToolName())) {
                propagatedRagLatencyMs = (propagatedRagLatencyMs == null ? 0L : propagatedRagLatencyMs) + step.getLatencyMs();
            }
        }

        for (AgentToolResult tr : results) {
            if (tr.data() == null) continue;
            boolean stepHitlQueued = tr.data().get("hitlQueued") instanceof Boolean b && b;
            if (stepHitlQueued) {
                propagatedHitlQueued = true;
                boolean stepCached = Boolean.TRUE.equals(tr.data().get("cached"));
                boolean stepDbPersisted = Boolean.TRUE.equals(tr.data().get("hitlDbPersisted")) && !stepCached;
                if (stepDbPersisted) {
                    propagatedHitlDbPersisted = true;
                    propagatedHitlStepCached = false;
                } else if (!Boolean.TRUE.equals(propagatedHitlDbPersisted)) {
                    if (tr.data().get("cached") instanceof Boolean b) {
                        propagatedHitlStepCached = Boolean.TRUE.equals(propagatedHitlStepCached) || b;
                    }
                    propagatedHitlDbPersisted = false;
                }
            }
            if (tr.data().get("needsClarification") instanceof Boolean b && b) {
                propagatedNeedsClarification = true;
            }
            if (tr.data().get("cached") instanceof Boolean b) {
                propagatedCached = Boolean.TRUE.equals(propagatedCached) || b;
            }
            if (tr.data().get("answerOrigin") instanceof ChatAnswerOrigin origin) {
                if (propagatedAnswerOrigin == null || origin == ChatAnswerOrigin.LLM_GENERATED) {
                    propagatedAnswerOrigin = origin;
                }
            }
            if (propagatedRenderMode == null && tr.data().get("renderMode") instanceof String rm) {
                propagatedRenderMode = rm;
            }
            if (propagatedWordingLatencyMs == null && tr.data().get("wordingLatencyMs") instanceof Number wn) {
                propagatedWordingLatencyMs = wn.longValue();
            }
            if (propagatedVerifiedFacts == null && tr.data().get("verifiedFacts") instanceof Map<?, ?> rawFacts) {
                Map<String, vn.edu.uth.smartward.rag.dto.ChatDisplayContract.VerifiedFieldFactDto> typed = new java.util.LinkedHashMap<>();
                for (Map.Entry<?, ?> e : rawFacts.entrySet()) {
                    if (e.getKey() != null && e.getValue() instanceof vn.edu.uth.smartward.rag.dto.ChatDisplayContract.VerifiedFieldFactDto dto) {
                        typed.put(String.valueOf(e.getKey()), dto);
                    }
                }
                if (!typed.isEmpty()) propagatedVerifiedFacts = typed;
            }
            if (propagatedSuggestions == null && tr.data().get("suggestions") instanceof List<?> rawList) {
                List<String> list = new ArrayList<>();
                for (Object item : rawList) {
                    if (item != null) list.add(String.valueOf(item));
                }
                if (!list.isEmpty()) propagatedSuggestions = list;
            }
            if (propagatedAlternatives == null && tr.data().get("alternativeProcedures") instanceof List<?> rawAlt) {
                List<String> altList = new ArrayList<>();
                for (Object item : rawAlt) {
                    if (item != null) altList.add(String.valueOf(item));
                }
                if (!altList.isEmpty()) propagatedAlternatives = altList;
            }
            if (propagatedAbstentionReason == null && tr.data().get("abstentionReason") instanceof String s) {
                propagatedAbstentionReason = s;
            }
            if (propagatedMaxSimilarity == null && tr.data().get("maxSimilarity") instanceof Number n) {
                propagatedMaxSimilarity = n.doubleValue();
            }
            if (propagatedAppliedThreshold == null && tr.data().get("appliedThreshold") instanceof Number n) {
                propagatedAppliedThreshold = n.doubleValue();
            }
            if (toolResolvedProcCode == null && tr.data().get("resolvedProcedureCode") instanceof String s) {
                toolResolvedProcCode = s;
            }
        }

        String primaryProcCode = uniqueCitations.values().stream()
                .map(LegalCitationDto::getProcedureCode)
                .filter(c -> c != null && !c.isBlank())
                .findFirst()
                .orElse(toolResolvedProcCode);

        log.info("[AGENT_TIMING] role={} | {} | planner={}ms (llmCalled={}) | steps={} | total={}ms | hitlQueued={} | needsClarification={}",
                role.name(),
                RagPromptAndCitationHelper.summarizeQueryForTimingLog(message),
                plannerMs, plannerLlmCalled[0], executedSteps.size(), totalLatency,
                propagatedHitlQueued, propagatedNeedsClarification);

        if (sessionMemoryService != null && ctx.sessionId() != null && !ctx.sessionId().isBlank()) {
            sessionMemoryService.appendExchange(ctx.sessionId(), message, synthesized, primaryProcCode);
        }

        AgentChatResponse finalResp = ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                .answer(synthesized)
                .role(role.name())
                .steps(executedSteps)
                .actionCards(actionCards)
                .citations(new ArrayList<>(uniqueCitations.values()))
                .abstained(allAbstained || (anyAbstained && results.size() == 1))
                .fallbackUsed(llmFallbackTriggered)
                .budgetExhausted(budgetExhausted)
                .injectionBlocked(false)
                .traceId(traceId)
                .totalLatencyMs(totalLatency)
                .disclaimer(AGENT_DISCLAIMER)
                .resolvedProcedureCode(primaryProcCode)
                .supportedFormType(RagQueryService.mapProcedureToSupportedFormType(primaryProcCode))
                .suggestions(propagatedSuggestions)
                .alternativeProcedures(propagatedAlternatives)
                .hitlQueued(propagatedHitlQueued)
                .needsClarification(propagatedNeedsClarification)
                .abstentionReason(propagatedAbstentionReason)
                .maxSimilarity(propagatedMaxSimilarity)
                .appliedThreshold(propagatedAppliedThreshold)
                .plannerLatencyMs(plannerMs)
                .ragLatencyMs(propagatedRagLatencyMs)
                .wordingLatencyMs(propagatedWordingLatencyMs)
                .build(), propagatedCached, propagatedHitlStepCached, propagatedHitlDbPersisted, propagatedAnswerOrigin, false, false);
        if (finalResp.getDisplay() != null) {
            if (propagatedRenderMode != null) finalResp.getDisplay().setRenderMode(propagatedRenderMode);
            if (propagatedVerifiedFacts != null) finalResp.getDisplay().setVerifiedFacts(propagatedVerifiedFacts);
        }
        return finalResp;
    }

    private String recordTraceSafe(AgentRole role, String wardCode, String prompt, String answer,
                                   List<AgentStepDto> steps, long latencyMs,
                                   boolean injectionFlagged, String injectionReason) {
        if (agentTraceService == null) {
            return null;
        }
        return agentTraceService.recordTrace(role, wardCode, prompt, answer, steps, latencyMs, injectionFlagged, injectionReason);
    }

    private List<PlannedToolCall> buildExecutionPlan(AgentExecutionContext ctx, boolean[] plannerLlmCalled) {
        List<PlannedToolCall> deterministic = buildDeterministicPlan(ctx);
        if (localOnly || !llmPlannerEnabled || aiModelClient == null || aiModelClient instanceof DeterministicMockAiClient) {
            return deterministic;
        }
        // Skip LLM planner entirely for greetings, ambiguous consultation, short/vague queries,
        // or direct single-procedure lookups (saves 1 full external LLM round-trip ~2-4s).
        if (RagIntentAndContextResolver.isShortOrVagueQuery(ctx.originalMessage())
                || RagIntentAndContextResolver.isGreetingOrSmallTalk(ctx.originalMessage())
                || RagIntentAndContextResolver.isAmbiguousConsultation(ctx.originalMessage())
                || isDirectProcedureLookupQuery(ctx.originalMessage())) {
            return deterministic;
        }
        // Only consult external LLM planner if deterministic router produced default single RAG fallback
        // and we have plenty of budget left (> 4s). Any LLM failure falls back cleanly to deterministic plan.
        if (deterministic.size() > 1 || (deterministic.size() == 1 && !LegalKnowledgeTool.TOOL_NAME.equals(deterministic.get(0).toolName()))) {
            return deterministic;
        }
        if (ctx.remainingBudgetMs() < 4000L) {
            return deterministic;
        }

        List<CivicAgentTool> allowedTools = toolRegistry.getToolsForRole(ctx.role());
        String toolCatalog = allowedTools.stream()
                .map(t -> "- " + t.name() + ": " + t.description())
                .reduce((a, b) -> a + "\n" + b)
                .orElse("");

        String systemPrompt = "Bạn là bộ định tuyến công cụ SmartWard AI. Chỉ chọn tối đa " + DEFAULT_MAX_TOOL_CALLS
                + " công cụ từ danh sách sau và trả về DUY NHẤT mảng JSON dạng "
                + "[{\"toolName\":\"...\",\"args\":{...}}]. Danh sách công cụ được phép:\n" + toolCatalog;

        try {
            if (plannerLlmCalled != null && plannerLlmCalled.length > 0) {
                plannerLlmCalled[0] = true;
            }
            String raw = aiModelClient.generateChatResponse(systemPrompt, ctx.originalMessage());
            List<PlannedToolCall> parsed = parseLlmPlanJson(raw, ctx.role());
            return parsed.isEmpty() ? deterministic : parsed;
        } catch (Exception ex) {
            log.warn("LLM planner unavailable ({}), using deterministic plan", ex.getMessage());
            return deterministic;
        }
    }

    List<PlannedToolCall> parseLlmPlanJson(String raw, AgentRole role) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        int start = raw.indexOf('[');
        int end = raw.lastIndexOf(']');
        if (start < 0 || end <= start) {
            return List.of();
        }
        try {
            String jsonArray = raw.substring(start, end + 1);
            List<Map<String, Object>> items = objectMapper.readValue(jsonArray, new TypeReference<>() {});
            List<PlannedToolCall> valid = new ArrayList<>();
            for (Map<String, Object> item : items) {
                Object nameObj = item.get("toolName");
                if (nameObj == null) continue;
                String name = String.valueOf(nameObj).trim();
                if (toolRegistry.findAuthorizedTool(name, role).isEmpty()) {
                    continue;
                }
                Map<String, Object> args = item.get("args") instanceof Map<?, ?> m
                        ? castArgsMap(m)
                        : Map.of();
                valid.add(new PlannedToolCall(name, args));
            }
            return valid;
        } catch (Exception ignored) {
            return List.of();
        }
    }

    List<PlannedToolCall> buildDeterministicPlan(AgentExecutionContext ctx) {
        String message = ctx.originalMessage() != null ? ctx.originalMessage() : "";
        AgentRole role = ctx.role() != null ? ctx.role() : AgentRole.CITIZEN;
        List<PlannedToolCall> plan = new ArrayList<>();
        LinkedHashSet<String> scheduled = new LinkedHashSet<>();

        // 1. Dossier Status Lookup
        if (isDossierIntent(message) && toolRegistry.findAuthorizedTool(DossierStatusTool.TOOL_NAME, role).isPresent()) {
            Map<String, Object> args = new LinkedHashMap<>();
            String code = DossierStatusTool.extractDossierCodeFromText(message);
            String last4 = DossierStatusTool.extractLast4FromText(message);
            if (code != null) args.put("dossierCode", code);
            if (last4 != null) args.put("last4Cccd", last4);
            plan.add(new PlannedToolCall(DossierStatusTool.TOOL_NAME, args));
            scheduled.add(DossierStatusTool.TOOL_NAME);
        }

        // 2. Smart Form Draft (Draft-Only)
        if (isFormDraftIntent(message, ctx.preferredFormType())
                && toolRegistry.findAuthorizedTool(SmartFormDraftTool.TOOL_NAME, role).isPresent()) {
            Map<String, Object> args = new LinkedHashMap<>();
            args.put("formType", SmartFormDraftTool.resolveFormType(Map.of(), ctx.preferredFormType(), message));
            plan.add(new PlannedToolCall(SmartFormDraftTool.TOOL_NAME, args));
            scheduled.add(SmartFormDraftTool.TOOL_NAME);
        }

        // 3. Ward Analytics (OFFICER / ADMIN ONLY — invisible to CITIZEN via ToolRegistry)
        if (isWardAnalyticsIntent(message)
                && toolRegistry.findAuthorizedTool(WardAnalyticsTool.TOOL_NAME, role).isPresent()) {
            Map<String, Object> args = new LinkedHashMap<>();
            Matcher m = WARD_CODE_PATTERN.matcher(message);
            if (m.find()) {
                args.put("wardCode", m.group(1).toUpperCase(Locale.ROOT));
            }
            plan.add(new PlannedToolCall(WardAnalyticsTool.TOOL_NAME, args));
            scheduled.add(WardAnalyticsTool.TOOL_NAME);
        }

        // 4. Legal Knowledge RAG (triggered explicitly OR as default fallback when nothing else matched)
        boolean needsLegal = isLegalGuidanceIntent(message) || plan.isEmpty();
        if (needsLegal && !scheduled.contains(LegalKnowledgeTool.TOOL_NAME)
                && toolRegistry.findAuthorizedTool(LegalKnowledgeTool.TOOL_NAME, role).isPresent()) {
            plan.add(new PlannedToolCall(LegalKnowledgeTool.TOOL_NAME, Map.of("question", message)));
        }

        return plan;
    }

    private AgentChatResponse fallbackToRag(AgentExecutionContext ctx, long startMs, boolean fallbackUsed, boolean budgetExhausted) {
        try {
            RagAskRequest ragReq = RagAskRequest.builder()
                    .question(ctx.originalMessage())
                    .wardCode(ctx.wardCode())
                    .sessionId(ctx.sessionId())
                    .idempotencyKey(ctx.idempotencyKey())
                    .history(ctx.history())
                    .build();
            String clientIp = ctx.clientIp() != null ? ctx.clientIp() : "127.0.0.1";
            RagAskResponse ragResp = (ctx.officerBadgeId() != null || ctx.sessionId() != null)
                    ? ragQueryService.askQuestion(ragReq, clientIp, ctx.officerBadgeId(), ctx.sessionId())
                    : ragQueryService.askQuestion(ragReq, clientIp);

            Boolean fallbackDbPersisted = ragResp.getDisplay() != null
                    ? (ragResp.getDisplay().getHitlRecordStatus() == HitlRecordStatus.RECORDED)
                    : null;
            ChatAnswerOrigin fallbackOrigin = ragResp.getDisplay() != null
                    ? ragResp.getDisplay().getAnswerOrigin()
                    : null;

            AgentChatResponse fallbackResp = ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                    .answer(ragResp.getAnswer())
                    .role((ctx.role() != null ? ctx.role() : AgentRole.CITIZEN).name())
                    .steps(List.of(AgentStepDto.builder()
                            .stepIndex(1)
                            .toolName(LegalKnowledgeTool.TOOL_NAME)
                            .label("Tra cứu quy định & thủ tục pháp lý (Fallback)")
                            .success(true)
                            .latencyMs(System.currentTimeMillis() - startMs)
                            .build()))
                    .actionCards(List.of())
                    .citations(ragResp.getCitations() != null ? ragResp.getCitations() : List.of())
                    .abstained(ragResp.isAbstained())
                    .fallbackUsed(fallbackUsed)
                    .budgetExhausted(budgetExhausted)
                    .totalLatencyMs(System.currentTimeMillis() - startMs)
                    .disclaimer(ragResp.getDisclaimer() != null ? ragResp.getDisclaimer() : AGENT_DISCLAIMER)
                    .resolvedProcedureCode(ragResp.getResolvedProcedureCode())
                    .supportedFormType(ragResp.getSupportedFormType())
                    .suggestions(ragResp.getSuggestions())
                    .alternativeProcedures(ragResp.getAlternativeProcedures())
                    .hitlQueued(ragResp.isHitlQueued())
                    .needsClarification(ragResp.isNeedsClarification())
                    .abstentionReason(ragResp.getAbstentionReason())
                    .maxSimilarity(ragResp.getMaxSimilarity())
                    .appliedThreshold(ragResp.getAppliedThreshold())
                    .plannerLatencyMs(0L)
                    .ragLatencyMs(System.currentTimeMillis() - startMs)
                    .wordingLatencyMs(ragResp.getWordingLatencyMs())
                    .build(), ragResp.isCached(), fallbackDbPersisted, fallbackOrigin, false, false);
            if (fallbackResp.getDisplay() != null && ragResp.getDisplay() != null) {
                fallbackResp.getDisplay().setRenderMode(ragResp.getDisplay().getRenderMode());
                fallbackResp.getDisplay().setVerifiedFacts(ragResp.getDisplay().getVerifiedFacts());
            }
            return fallbackResp;
        } catch (Exception ex) {
            log.error("Fallback RAG execution also failed: {}", ex.getMessage());
            return ChatDisplayContractMapper.enrich(AgentChatResponse.builder()
                    .answer("Hệ thống trợ lý đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã.")
                    .role((ctx.role() != null ? ctx.role() : AgentRole.CITIZEN).name())
                    .steps(List.of())
                    .actionCards(List.of())
                    .citations(List.of())
                    .abstained(true)
                    .fallbackUsed(true)
                    .budgetExhausted(budgetExhausted)
                    .totalLatencyMs(System.currentTimeMillis() - startMs)
                    .disclaimer(AGENT_DISCLAIMER)
                    .build(), false, false, true);
        }
    }

    private String synthesizeAnswer(List<AgentToolResult> results, boolean budgetExhausted) {
        if (results.size() == 1) {
            String base = results.get(0).summary();
            return budgetExhausted ? base + "\n\n(Đã dừng tự động theo giới hạn ngân sách tối đa 3 bước xử lý.)" : base;
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < results.size(); i++) {
            AgentToolResult r = results.get(i);
            if (r.summary() != null && !r.summary().isBlank()) {
                if (sb.length() > 0) {
                    sb.append("\n\n");
                }
                sb.append(r.summary().trim());
            }
        }
        if (budgetExhausted) {
            sb.append("\n\n(Đã dừng tự động theo giới hạn tối đa 3 bước gọi công cụ.)");
        }
        return sb.toString();
    }

    private boolean isDossierIntent(String message) {
        if (message == null || message.isBlank()) return false;
        if (DossierStatusTool.extractDossierCodeFromText(message) != null) {
            return true;
        }
        String lower = message.toLowerCase(Locale.ROOT);
        return lower.contains("kiểm tra hồ sơ")
                || lower.contains("tra cứu hồ sơ")
                || lower.contains("tình trạng hồ sơ")
                || lower.contains("tiến độ hồ sơ");
    }

    private boolean isFormDraftIntent(String message, String preferredFormType) {
        if (preferredFormType != null && !preferredFormType.isBlank()) {
            return true;
        }
        if (message == null || message.isBlank()) return false;
        String lower = message.toLowerCase(Locale.ROOT);
        return lower.contains("điền tờ khai")
                || lower.contains("điền nháp")
                || lower.contains("tạo tờ khai")
                || lower.contains("soạn tờ khai")
                || lower.contains("lập tờ khai")
                || lower.contains("điền sẵn")
                || lower.contains("mẫu ct01")
                || lower.contains("tk-ks")
                || lower.contains("tk-kh")
                || lower.contains("tk-btxh");
    }

    private boolean isWardAnalyticsIntent(String message) {
        if (message == null || message.isBlank()) return false;
        String lower = message.toLowerCase(Locale.ROOT);
        return lower.contains("thống kê")
                || lower.contains("quá hạn sla")
                || lower.contains("sắp quá hạn")
                || lower.contains("tồn đọng")
                || lower.contains("bao nhiêu hồ sơ")
                || lower.contains("cụm sự cố")
                || lower.contains("điểm sự cố")
                || lower.contains("báo cáo vận hành");
    }

    private boolean isDirectProcedureLookupQuery(String message) {
        if (message == null || message.isBlank()) return false;
        String lower = message.toLowerCase(Locale.ROOT);
        return lower.contains("khai sinh")
                || lower.contains("kết hôn")
                || lower.contains("tình trạng hôn nhân")
                || lower.contains("độc thân")
                || lower.contains("khai tử")
                || lower.contains("thường trú")
                || lower.contains("tạm trú")
                || lower.contains("bảo trợ")
                || lower.contains("trợ cấp")
                || lower.contains("hưu trí")
                || lower.contains("chứng thực")
                || lower.contains("đất đai")
                || lower.contains("giấy tờ")
                || lower.contains("lệ phí")
                || lower.contains("bao lâu")
                || lower.contains("tthc-")
                || lower.contains("ct01");
    }

    private boolean isLegalGuidanceIntent(String message) {
        if (message == null || message.isBlank()) return false;
        String lower = message.toLowerCase(Locale.ROOT);
        return lower.contains("giấy tờ")
                || lower.contains("bổ sung")
                || lower.contains("thủ tục")
                || lower.contains("quy định")
                || lower.contains("điều kiện")
                || lower.contains("lệ phí")
                || lower.contains("bao lâu")
                || lower.contains("cần chuẩn bị")
                || lower.contains("hướng dẫn");
    }

    private Map<String, Object> castArgsMap(Map<?, ?> raw) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (Map.Entry<?, ?> e : raw.entrySet()) {
            if (e.getKey() != null && e.getValue() != null) {
                map.put(String.valueOf(e.getKey()), e.getValue());
            }
        }
        return map;
    }
}
