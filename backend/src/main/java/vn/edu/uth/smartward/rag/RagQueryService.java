package vn.edu.uth.smartward.rag;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.ai.GeminiAiClient;
import vn.edu.uth.smartward.audit.AuditService;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ConversationTurnDto;
import vn.edu.uth.smartward.rag.dto.HitlGrayZoneItemDto;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;
import vn.edu.uth.smartward.security.OfficerAuthService;

import java.util.*;

/**
 * Core Orchestrator for Administrative Legal Retrieval-Augmented Generation (Legal RAG).
 * Modularized under TASK-019 into focused helpers:
 * - RagPromptAndCitationHelper (prompts, abstention, fallback formatting, citation verification)
 * - RagIntentAndContextResolver (intents, multi-turn context resolution, suggestions)
 * - RagConversationalResponseBuilder (small-talk, catalog, ward office info)
 * - RagHitlQueueManager (Human-in-the-Loop gray-zone queue)
 * - RagHybridFallbackMatcher (keyword fallback retrieval)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RagQueryService {

    private final LegalChunkRepository chunkRepository;
    private final AiModelClient aiModelClient;
    private final QueryCacheService queryCacheService;
    private final RedisRateLimiter redisRateLimiter;

    @Autowired(required = false)
    private AdminProcedureRepository procedureRepository;

    @Autowired(required = false)
    private HitlGrayZoneRepository hitlRepository;

    @Autowired(required = false)
    private org.springframework.core.env.Environment environment;

    @Autowired(required = false)
    private LegalChunkReranker reranker;

    @Autowired(required = false)
    private vn.edu.uth.smartward.ward.WardRegistryService wardRegistryService;

    @Autowired(required = false)
    private ProcedureDataSeeder procedureDataSeeder;

    @Autowired(required = false)
    private RagThresholdConfig thresholdConfig;

    @Autowired(required = false)
    private ChatAnswerLayer chatAnswerLayer;

    @Autowired(required = false)
    private AuditService auditService;

    void setChatAnswerLayer(ChatAnswerLayer chatAnswerLayer) {
        this.chatAnswerLayer = chatAnswerLayer;
    }

    private final RagHitlQueueManager hitlQueueManager = new RagHitlQueueManager();

    public record WardOfficeInfo(String wardCode, String wardName, String officeAddress) {}

    public static final Map<String, WardOfficeInfo> REGISTERED_WARDS = Map.of(
            "AG_P_LONGXUYEN", new WardOfficeInfo("AG_P_LONGXUYEN", "UBND Phường Long Xuyên, Tỉnh An Giang", "Đường Trần Hưng Đạo, Phường Long Xuyên, TP. Long Xuyên, Tỉnh An Giang"),
            "WARD-AG-01", new WardOfficeInfo("WARD-AG-01", "UBND Phường Mỹ Bình, Tỉnh An Giang", "Đường Thoại Ngọc Hầu, Phường Mỹ Bình, TP. Long Xuyên, Tỉnh An Giang"),
            "WARD-AG-02", new WardOfficeInfo("WARD-AG-02", "UBND Xã An Phú, Tỉnh An Giang", "Đường Thoại Ngọc Hầu, Xã An Phú, Huyện An Phú, Tỉnh An Giang")
    );

    public static final String LEGAL_DISCLAIMER =
            "*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*";

    @Value("${smartward.rag.default-threshold:0.78}")
    private double defaultThreshold;

    @Value("${smartward.rag.theta-lower:0.42}")
    private double defaultThetaLower;

    @Value("${smartward.rag.top-k:3}")
    private int defaultTopK;

    public RagAskResponse askQuestion(RagAskRequest request, String clientIp) {
        return askQuestion(request, clientIp, null, request != null ? request.getSessionId() : null);
    }

    public RagAskResponse askQuestion(RagAskRequest request, String clientIp, String officerBadgeId, String sessionId) {
        long startTime = System.currentTimeMillis();
        enforceRateLimit(clientIp, officerBadgeId, sessionId);

        String rawQuery = request.getQuestion().trim();
        long rewriteStart = System.currentTimeMillis();
        String effectiveQuery = resolveEffectiveQuery(rawQuery, request.getHistory());
        long rewriteMs = System.currentTimeMillis() - rewriteStart;
        if (!effectiveQuery.equals(rawQuery)) {
            log.info("Contextual follow-up resolved: {} -> {}",
                    RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                    RagPromptAndCitationHelper.summarizeQueryForTimingLog(effectiveQuery));
        }

        WardOfficeInfo resolvedWard = resolveWardOffice(request);
        boolean includeOfficerScope = (officerBadgeId != null && !officerBadgeId.isBlank());
        boolean answerLayerEnabled = chatAnswerLayer != null && chatAnswerLayer.isEnabled();
        String baseCacheKey = buildScopedBaseCacheKey(effectiveQuery, resolvedWard, request.getCategory(), includeOfficerScope);
        String answerCacheKey = answerLayerEnabled ? (baseCacheKey + "::ANS_LLM_ON") : baseCacheKey;

        Optional<RagAskResponse> cachedOpt = queryCacheService.getCachedResponse(answerCacheKey, RagAskResponse.class);
        if (cachedOpt.isEmpty() && answerLayerEnabled) {
            Optional<RagAskResponse> baseCachedOpt = queryCacheService.getCachedResponse(baseCacheKey, RagAskResponse.class);
            if (baseCachedOpt.isPresent()) {
                RagAskResponse baseCached = baseCachedOpt.get();
                if (baseCached.isAbstained() || baseCached.isNeedsClarification() || baseCached.isHitlQueued()) {
                    cachedOpt = baseCachedOpt;
                }
            }
        }
        boolean resolvedFromHistory = !effectiveQuery.equals(rawQuery);
        if (cachedOpt.isPresent()) {
            RagAskResponse cached = cachedOpt.get();
            boolean skipDisallowedHitlCache = RagHitlQueueManager.HITL_APPROVED_REUSE_MARKER.equals(cached.getAbstentionReason())
                    && !RagHitlQueueManager.isEligibleForReuse(rawQuery, resolvedFromHistory);
            if (!skipDisallowedHitlCache) {
                ChatAnswerOrigin priorOrigin = cached.getDisplay() != null ? cached.getDisplay().getAnswerOrigin() : null;
                cached.setCached(true);
                cached.setResponseTimeMs(System.currentTimeMillis() - startTime);
                ChatDisplayContractMapper.enrich(cached, false, priorOrigin);
                logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "CACHE_HIT");
                return cached;
            }
        }

        if (isProcedureListQuery(rawQuery)) {
            RagAskResponse catalogResp = ChatDisplayContractMapper.enrich(
                    RagConversationalResponseBuilder.buildProcedureCatalogResponse(
                            procedureRepository, resolvedWard.wardName(), defaultThreshold, startTime),
                    false,
                    ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "CATALOG_EARLY_RETURN");
            return catalogResp;
        }
        if (isGreetingOrSmallTalk(rawQuery)) {
            RagAskResponse builtSmallTalk = RagConversationalResponseBuilder.buildSmallTalkResponse(
                    rawQuery, resolvedWard.wardName(), defaultThreshold, startTime);
            ChatAnswerOrigin smallTalkOrigin = ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL;
            String smallTalkRenderMode = "LEGACY";
            Long smallTalkWordingMs = null;
            if (chatAnswerLayer != null && chatAnswerLayer.isEnabled() && !isCannedGreetingOrThanks(rawQuery)) {
                long wStart = System.currentTimeMillis();
                try {
                    ChatAnswerLayer.Result ordRes = chatAnswerLayer.answerOrdinaryConversation(rawQuery);
                    smallTalkWordingMs = System.currentTimeMillis() - wStart;
                    smallTalkRenderMode = ordRes.mode().name();
                    if (ordRes.mode() == ChatAnswerLayer.RenderMode.LLM && ordRes.answer() != null && !ordRes.answer().isBlank()) {
                        builtSmallTalk.setAnswer(ordRes.answer());
                        smallTalkOrigin = ChatAnswerOrigin.LLM_GENERATED;
                    }
                } catch (Exception ex) {
                    smallTalkWordingMs = System.currentTimeMillis() - wStart;
                    smallTalkRenderMode = ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER.name();
                    log.warn("[RAG_SMALL_TALK_WORDING] Fallback due to {}", ex.getClass().getSimpleName());
                }
            }
            builtSmallTalk.setWordingLatencyMs(smallTalkWordingMs);
            RagAskResponse smallTalkResp = ChatDisplayContractMapper.enrich(
                    builtSmallTalk,
                    false,
                    smallTalkOrigin);
            if (smallTalkResp.getDisplay() != null) {
                smallTalkResp.getDisplay().setRenderMode(smallTalkRenderMode);
            }
            logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "SMALL_TALK_EARLY_RETURN");
            return smallTalkResp;
        }
        if (isAmbiguousConsultation(rawQuery)) {
            RagAskResponse ambiguousResp = ChatDisplayContractMapper.enrich(
                    RagConversationalResponseBuilder.buildAmbiguousConsultationResponse(
                            resolvedWard.wardName(), defaultThreshold, startTime),
                    false,
                    ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "CLARIFY_AMBIGUOUS");
            return ambiguousResp;
        }
        if (!resolvedFromHistory && RagIntentAndContextResolver.isShortOrVagueQuery(rawQuery)) {
            RagAskResponse clarifyResp = ChatDisplayContractMapper.enrich(
                    RagConversationalResponseBuilder.buildShortOrVagueClarificationResponse(
                            rawQuery, resolvedWard.wardName(), defaultThreshold, startTime),
                    false,
                    ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "CLARIFY_SHORT_VAGUE");
            return clarifyResp;
        }
        if (isWardOfficeQuery(rawQuery)) {
            RagAskResponse wardResp = ChatDisplayContractMapper.enrich(
                    RagConversationalResponseBuilder.buildWardOfficeResponse(
                            resolvedWard.wardName(), resolvedWard.officeAddress(), defaultThreshold, startTime),
                    false,
                    ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            logRagTiming(rawQuery, rewriteMs, 0, 0, 0, 0, startTime, "WARD_OFFICE_EARLY_RETURN");
            return wardResp;
        }

        String activeModelForThreshold = aiModelClient != null ? aiModelClient.getEmbeddingModelId() : null;
        RagThresholdConfig.ResolvedThresholds resolvedThresholds = thresholdConfig != null
                ? thresholdConfig.resolve(activeModelForThreshold, defaultThreshold, defaultThetaLower)
                : new RagThresholdConfig.ResolvedThresholds(defaultThreshold, defaultThetaLower, "default");

        int k = isEvalOrTestProfile() && request.getTopK() != null && request.getTopK() > 0
                ? request.getTopK() : defaultTopK;
        double threshold = isEvalOrTestProfile() && request.getSimilarityThreshold() != null && request.getSimilarityThreshold() > 0
                ? request.getSimilarityThreshold() : resolvedThresholds.theta();
        double thetaLower = resolvedThresholds.thetaLower();

        long[] retrievalTimings = new long[2]; // [embedMs, retrievalMs]
        List<LegalChunkMatch> candidateChunks = retrieveAndRerankChunks(
                effectiveQuery, includeOfficerScope, resolvedWard.wardCode(), k, retrievalTimings);
        long embedMs = retrievalTimings[0];
        long retrievalMs = retrievalTimings[1];
        double maxSimilarity = computeMaxSimilarity(candidateChunks);

        log.info("RAG retrieval ({}) -> found {} candidates, maxSimilarity={}",
                RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                candidateChunks.size(),
                String.format(Locale.US, "%.4f", maxSimilarity));

        long hybridStart = System.currentTimeMillis();
        if ((candidateChunks.isEmpty() || maxSimilarity < threshold) && procedureRepository != null) {
            List<LegalChunkMatch> hybridMatches = RagHybridFallbackMatcher.tryHybridProcedureKeywordMatch(
                    effectiveQuery, procedureRepository, chunkRepository, includeOfficerScope, resolvedWard.wardCode());
            if (!hybridMatches.isEmpty()) {
                Set<String> matchedCodes = new HashSet<>();
                for (LegalChunkMatch hm : hybridMatches) {
                    if (hm != null && hm.getProcedureCode() != null && !hm.getProcedureCode().isBlank()) {
                        matchedCodes.add(hm.getProcedureCode().trim().toUpperCase(Locale.ROOT));
                    }
                }
                Map<String, Double> bestMatchingVectorScores = new HashMap<>();
                for (LegalChunkMatch vc : candidateChunks) {
                    if (vc == null || vc.getProcedureCode() == null) continue;
                    String vcCode = vc.getProcedureCode().trim().toUpperCase(Locale.ROOT);
                    if (matchedCodes.contains(vcCode)) {
                        double sc = vc.getSimilarityScore() != null ? vc.getSimilarityScore() : 0.0;
                        bestMatchingVectorScores.merge(vcCode, sc, Math::max);
                    }
                }

                List<LegalChunkMatch> mergedHybrid = new ArrayList<>(hybridMatches.size());
                for (LegalChunkMatch hm : hybridMatches) {
                    if (hm == null) continue;
                    String hmCode = hm.getProcedureCode() != null ? hm.getProcedureCode().trim().toUpperCase(Locale.ROOT) : "";
                    double hmScore = hm.getSimilarityScore() != null ? hm.getSimilarityScore() : 0.0;
                    double boostedScore = Math.max(hmScore, bestMatchingVectorScores.getOrDefault(hmCode, 0.0));
                    if (boostedScore > hmScore) {
                        mergedHybrid.add(new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                                hm.getId(), hm.getChunkCode(), hm.getChunkType(), hm.getTitle(),
                                hm.getContent(), hm.getLegalReference(), hm.getProcedureCode(),
                                hm.getProcedureName(), boostedScore
                        ));
                    } else {
                        mergedHybrid.add(hm);
                    }
                }
                candidateChunks = mergedHybrid;
                maxSimilarity = computeMaxSimilarity(candidateChunks);
            }
        }
        long hybridMs = System.currentTimeMillis() - hybridStart;

        Optional<RagScopeRouter.ScopeRouteResult> scopeRouteOpt = RagScopeRouter.route(rawQuery);
        if (scopeRouteOpt.isPresent()) {
            RagScopeRouter.ScopeRouteResult route = scopeRouteOpt.get();
            RagAskResponse redirectResp = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                    .answer(route.redirectMessage())
                    .abstained(true)
                    .abstentionReason("SCOPE_ROUTER_REDIRECT:" + route.topicKey())
                    .hitlQueued(false)
                    .needsClarification(false)
                    .maxSimilarity(maxSimilarity)
                    .appliedThreshold(threshold)
                    .citations(Collections.emptyList())
                    .cached(false)
                    .suggestions(RagConversationalResponseBuilder.POPULAR_PROCEDURE_SUGGESTIONS.subList(0, 4))
                    .responseTimeMs(System.currentTimeMillis() - startTime)
                    .disclaimer(LEGAL_DISCLAIMER)
                    .build(), false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            logRagTiming(rawQuery, rewriteMs, embedMs, retrievalMs, hybridMs, 0, startTime, "SCOPE_ROUTER_REDIRECT");
            return redirectResp;
        }

        if (candidateChunks.isEmpty() || maxSimilarity < threshold) {
            RagAskResponse abstentionResp = buildAndCacheAbstention(
                    rawQuery, resolvedFromHistory, candidateChunks, maxSimilarity, threshold, thetaLower, resolvedWard, baseCacheKey,
                    request.getIdempotencyKey(), startTime);
            String outcome = abstentionResp.isNeedsClarification()
                    ? "CLARIFY_NEAR_TIE"
                    : (abstentionResp.isHitlQueued() ? "GRAY_ZONE_HITL_QUEUED" : "OUT_OF_SCOPE_ABSTAIN");
            logRagTiming(rawQuery, rewriteMs, embedMs, retrievalMs, hybridMs, 0, startTime, outcome);
            return abstentionResp;
        }

        List<LegalChunkMatch> distinctForAnswer = deduplicateByNormalizedContent(extractDistinctProcedures(candidateChunks));
        if (distinctForAnswer.size() >= 2) {
            LegalChunkMatch p1 = distinctForAnswer.get(0);
            LegalChunkMatch p2 = distinctForAnswer.get(1);
            double p1Score = p1.getSimilarityScore() != null ? p1.getSimilarityScore() : 0.0;
            double p2Score = p2.getSimilarityScore() != null ? p2.getSimilarityScore() : 0.0;
            boolean isConfusable = thresholdConfig != null
                    ? thresholdConfig.isConfusablePair(p1.getProcedureCode(), p2.getProcedureCode())
                    : RagThresholdConfig.isConfiguredConfusablePair(null, p1.getProcedureCode(), p2.getProcedureCode());
            if (isConfusable && p2Score >= thetaLower && (p1Score - p2Score) < 0.08) {
                List<LegalChunkMatch> top3Procs = distinctForAnswer.size() > 3 ? distinctForAnswer.subList(0, 3) : distinctForAnswer;
                List<String> top3Suggestions = buildTop3CandidateSuggestions(top3Procs);
                String candidateAnswer = RagPromptAndCitationHelper.resolveGrayZoneCandidateMessage(
                        top3Procs, resolvedWard.wardName(), resolvedWard.officeAddress());
                log.info("[RAG_CONFIRM_CONFUSABLE_PAIR] ({}) (top1={}={}, top2={}={}) — showing top-{} confirmation buttons instead of direct ANSWER.",
                        RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                        p1.getProcedureCode(), String.format(Locale.US, "%.3f", p1Score),
                        p2.getProcedureCode(), String.format(Locale.US, "%.3f", p2Score),
                        top3Procs.size());
                RagAskResponse confirmResp = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                        .answer(candidateAnswer)
                        .abstained(true)
                        .needsClarification(true)
                        .hitlQueued(false)
                        .abstentionReason("NEEDS_CONFIRMATION_CONFUSABLE_PAIR")
                        .maxSimilarity(maxSimilarity)
                        .appliedThreshold(threshold)
                        .citations(Collections.emptyList())
                        .cached(false)
                        .suggestions(top3Suggestions)
                        .responseTimeMs(System.currentTimeMillis() - startTime)
                        .disclaimer(LEGAL_DISCLAIMER)
                        .build(), false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
                queryCacheService.putResponse(baseCacheKey, confirmResp, 30);
                logRagTiming(rawQuery, rewriteMs, embedMs, retrievalMs, hybridMs, 0, startTime, "CONFIRM_CONFUSABLE_PAIR");
                return confirmResp;
            }
        }

        long llmStart = System.currentTimeMillis();
        List<LegalChunkMatch> llmChunks = candidateChunks.size() > k ? candidateChunks.subList(0, k) : candidateChunks;
        boolean legacyDraftLlmCalled = aiModelClient != null && !aiModelClient.isDeterministicTemplateChat();
        GeneratedAnswerResult generatedResult = generateGroundedAnswerWithOrigin(rawQuery, effectiveQuery, llmChunks, resolvedWard);
        String generatedAnswer = generatedResult.answer();
        long llmMs = System.currentTimeMillis() - llmStart;
        Long wordingLatencyMs = null;

        // R2-02: Lock verifiedCitations, resolvedProcCode, alternativeProcedures, suggestions & supportedFormType BEFORE wording layer
        final List<LegalCitationDto> verifiedCitations = postVerifyCitations(generatedAnswer, llmChunks);
        Set<String> validCodes = new HashSet<>();
        for (LegalChunkMatch c : llmChunks) {
            if (c.getChunkCode() != null) validCodes.add(c.getChunkCode());
        }
        generatedAnswer = sanitizeAnswerCitations(generatedAnswer, validCodes);
        if (!includeOfficerScope) {
            generatedAnswer = RagPromptAndCitationHelper.formatCitationsForCitizen(generatedAnswer, llmChunks);
        }
        ChatAnswerOrigin finalOrigin = generatedResult.origin();

        final String resolvedProcCode = resolvePrimaryProcedureCode(llmChunks, verifiedCitations);
        final String primaryProcName = resolvePrimaryProcedureName(llmChunks, resolvedProcCode, verifiedCitations);
        if (!answerLayerEnabled
                && primaryProcName != null && !primaryProcName.isBlank()
                && generatedAnswer != null && !generatedAnswer.startsWith("Mình hiểu bạn hỏi về")) {
            generatedAnswer = "Mình hiểu bạn hỏi về " + primaryProcName.trim() + ".\n\n" + generatedAnswer;
        }
        final List<String> alternativeProcedures = buildAlternativeProcedureNames(distinctForAnswer, resolvedProcCode, 3);
        final String supportedFormType = mapProcedureToSupportedFormType(resolvedProcCode);
        final List<String> lockedSuggestions = generateProcedureSuggestions(llmChunks);

        Map<String, vn.edu.uth.smartward.rag.dto.ChatDisplayContract.VerifiedFieldFactDto> verifiedFieldFacts = null;
        String renderMode = answerLayerEnabled ? ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER.name() : ChatAnswerLayer.RenderMode.LEGACY.name();
        try {
            if (resolvedProcCode != null && !resolvedProcCode.isBlank()) {
                AdminProcedure verifiedProcedure = procedureRepository != null
                        ? procedureRepository.findByProcedureCode(resolvedProcCode).orElse(null)
                        : null;
                boolean wardVerified = resolvedWard != null && resolvedWard.wardCode() != null && !resolvedWard.wardCode().isBlank();
                VerifiedAnswerFacts verifiedFacts = VerifiedAnswerFacts.from(
                        llmChunks, verifiedCitations, verifiedProcedure, resolvedWard, wardVerified, resolvedProcCode
                );
                verifiedFieldFacts = verifiedFacts.toVerifiedFieldFactsMap();
                if (answerLayerEnabled) {
                    long wordingStart = System.currentTimeMillis();
                    long remainingBudgetMs = Math.max(0L, 12000L - (wordingStart - startTime));
                    ChatAnswerLayer.Result layerResult = chatAnswerLayer.composeGrounded(
                            verifiedFacts, generatedAnswer, true, rawQuery, remainingBudgetMs);
                    wordingLatencyMs = System.currentTimeMillis() - wordingStart;
                    llmMs += wordingLatencyMs;
                    generatedAnswer = layerResult.answer();
                    renderMode = layerResult.mode().name();
                    // LLM_PRESET selects from approved deterministic opening/closing templates (TEMPLATE_VERIFIED),
                    // keeping LLM_GENERATED strictly for actual free-form LLM text.
                    finalOrigin = layerResult.mode() == ChatAnswerLayer.RenderMode.LLM
                            ? ChatAnswerOrigin.LLM_GENERATED
                            : ChatAnswerOrigin.TEMPLATE_VERIFIED;
                    if (legacyDraftLlmCalled) {
                        log.info("[RAG_WORDING_PARITY] Legacy non-deterministic draft + wording completed (mode={})", renderMode);
                    }
                }
            } else if (answerLayerEnabled) {
                renderMode = ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER.name();
            }
        } catch (Exception ex) {
            log.warn("[RAG_VERIFIED_FACTS] Non-fatal error assembling field facts: {}", ex.getClass().getSimpleName());
            if (answerLayerEnabled) {
                renderMode = ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER.name();
                finalOrigin = ChatAnswerOrigin.TEMPLATE_VERIFIED;
            }
        }

        RagAskResponse response = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                .answer(generatedAnswer)
                .abstained(false)
                .abstentionReason(null)
                .hitlQueued(false)
                .needsClarification(false)
                .maxSimilarity(maxSimilarity)
                .appliedThreshold(threshold)
                .citations(verifiedCitations)
                .cached(false)
                .suggestions(lockedSuggestions)
                .alternativeProcedures(alternativeProcedures)
                .resolvedProcedureCode(resolvedProcCode)
                .supportedFormType(supportedFormType)
                .responseTimeMs(System.currentTimeMillis() - startTime)
                .wordingLatencyMs(wordingLatencyMs)
                .disclaimer(LEGAL_DISCLAIMER)
                .build(), false, finalOrigin);
        if (response.getDisplay() != null) {
            if (verifiedFieldFacts != null && !verifiedFieldFacts.isEmpty()) {
                response.getDisplay().setVerifiedFacts(verifiedFieldFacts);
            }
            if (renderMode != null) {
                response.getDisplay().setRenderMode(renderMode);
            }
        }

        boolean isTruncated = generatedAnswer != null && (
                generatedAnswer.contains(GeminiAiClient.TRUNCATION_FALLBACK_NOTICE)
                        || generatedAnswer.contains("vượt quá giới hạn hiển thị tự động"));
        if (!isTruncated) {
            queryCacheService.putResponse(answerCacheKey, response);
        } else {
            log.warn("Response truncated, skipping caching in Redis ({})",
                    RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery));
        }
        logRagTiming(rawQuery, rewriteMs, embedMs, retrievalMs, hybridMs, llmMs, startTime, "GROUNDED_ANSWER");
        return response;
    }

    private void logRagTiming(String rawQuery, long rewriteMs, long embedMs, long retrievalMs,
                              long hybridMs, long llmMs, long startTime, String outcome) {
        long totalMs = System.currentTimeMillis() - startTime;
        log.info("[RAG_TIMING] {} | rewrite={}ms | embed={}ms | retrieval={}ms | hybrid={}ms | llm={}ms | total={}ms | outcome={}",
                RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                rewriteMs, embedMs, retrievalMs, hybridMs, llmMs, totalMs, outcome);
    }

    private void enforceRateLimit(String clientIp, String officerBadgeId, String sessionId) {
        boolean hasActorOverride = (officerBadgeId != null && !officerBadgeId.isBlank())
                || (sessionId != null && !sessionId.isBlank());
        if (hasActorOverride) {
            if (!redisRateLimiter.isAllowed(clientIp, officerBadgeId, sessionId)) {
                log.warn("Rate limit exceeded for actor (officer={}, hasSession={}, ip={})",
                        officerBadgeId != null ? officerBadgeId : "-", sessionId != null, clientIp);
                throw new BusinessException(ErrorCode.RATE_LIMIT_EXCEEDED,
                        "Bạn đã vượt quá giới hạn tần suất hỏi đáp trong phút hiện tại. Vui lòng chờ 1 phút trước khi hỏi tiếp.");
            }
        } else if (clientIp != null && !clientIp.isBlank() && !redisRateLimiter.isAllowed(clientIp)) {
            log.warn("Rate limit exceeded for IP: {}", clientIp);
            throw new BusinessException(ErrorCode.RATE_LIMIT_EXCEEDED,
                    "Bạn đã gửi quá 5 yêu cầu/phút. Vui lòng chờ 1 phút trước khi hỏi tiếp.");
        }
    }

    private WardOfficeInfo resolveWardOffice(RagAskRequest request) {
        String wardCode = request.getWardCode();
        String wardName = request.getWardName();
        String officeAddress = request.getOfficeAddress();

        if (wardCode != null && !wardCode.isBlank()) {
            String normalizedCode = wardCode.trim().toUpperCase();
            if (wardRegistryService != null) {
                try {
                    vn.edu.uth.smartward.ward.WardDto dto = wardRegistryService.getWardByCode(normalizedCode);
                    if (dto != null) {
                        wardCode = dto.code();
                        if (wardName == null || wardName.isBlank()) {
                            wardName = "UBND " + dto.name() + ", " + dto.province();
                        }
                        if (officeAddress == null || officeAddress.isBlank()) {
                            officeAddress = dto.officeAddress();
                        }
                    }
                } catch (Exception ignored) {
                    // Fallback to legacy REGISTERED_WARDS map if code is test fixture like WARD-AG-01
                }
            }
            WardOfficeInfo info = REGISTERED_WARDS.get(normalizedCode);
            if (info != null) {
                wardCode = info.wardCode();
                wardName = info.wardName();
                officeAddress = info.officeAddress();
            }
        }
        if (wardName != null && wardName.length() > 120) wardName = wardName.substring(0, 120);
        if (officeAddress != null && officeAddress.length() > 300) officeAddress = officeAddress.substring(0, 300);
        return new WardOfficeInfo(wardCode, wardName, officeAddress);
    }

    static String resolvePrimaryProcedureCode(List<LegalChunkMatch> chunks, List<LegalCitationDto> citations) {
        if (citations != null) {
            for (LegalCitationDto c : citations) {
                if (c != null && c.getProcedureCode() != null && !c.getProcedureCode().isBlank()) {
                    return c.getProcedureCode().trim().toUpperCase();
                }
            }
        }
        if (chunks != null) {
            for (LegalChunkMatch m : chunks) {
                if (m != null && m.getProcedureCode() != null && !m.getProcedureCode().isBlank()) {
                    return m.getProcedureCode().trim().toUpperCase();
                }
            }
        }
        return null;
    }

    public static String mapProcedureToSupportedFormType(String procedureCode) {
        if (procedureCode == null || procedureCode.isBlank()) return null;
        return switch (procedureCode.trim().toUpperCase()) {
            case "TTHC-HT-01", "KS-01-DK" -> "TK-KS";
            case "TTHC-HT-02", "TTHC-HT-11", "HT-02-DK" -> "TK-KH";
            case "TTHC-BT-01" -> "TK-BTXH";
            case "TTHC-CR-01", "CT-01" -> "CT01";
            default -> null;
        };
    }

    private static boolean isCannedGreetingOrThanks(String rawQuery) {
        if (rawQuery == null) return true;
        String q = rawQuery.trim().toLowerCase(Locale.ROOT).replaceAll("[!?.,;:]+$", "");
        return q.equals("ok") || q.equals("oke") || q.equals("hello") || q.equals("hi")
                || q.equals("xin chào") || q.equals("chào") || q.equals("chào bạn") || q.equals("chào bot")
                || q.contains("cảm ơn") || q.contains("thanks") || q.contains("tạm biệt") || q.contains("bye");
    }

    private String buildScopedBaseCacheKey(String effectiveQuery, WardOfficeInfo ward, String category, boolean includeOfficerScope) {
        String cacheKey = queryCacheService.buildCacheKey(effectiveQuery, ward.wardCode(), ward.wardName(), category);
        if (cacheKey == null) {
            String safeWard = (ward.wardName() != null && !ward.wardName().isBlank()) ? ward.wardName().trim() : "";
            cacheKey = safeWard.isEmpty() ? effectiveQuery : (effectiveQuery + "::" + safeWard);
        }
        return includeOfficerScope ? cacheKey + "::OFFICER" : cacheKey;
    }

    private List<LegalChunkMatch> retrieveAndRerankChunks(String effectiveQuery, boolean includeOfficerScope,
                                                          String wardCode, int k, long[] stageTimings) {
        String pgVectorString = null;
        String activeModelId = aiModelClient.getEmbeddingModelId();
        boolean vectorModelAligned = procedureDataSeeder == null || procedureDataSeeder.isQueryModelAlignedWithClient(activeModelId);
        long embedStart = System.currentTimeMillis();
        if (!vectorModelAligned) {
            log.warn("[RAG_VECTOR_SYNC_IN_PROGRESS] Target embedding '{}' is incomplete; active query model remains '{}'. Skipping incompatible vector query and relying on FTS + hybrid retrieval.",
                    activeModelId, procedureDataSeeder.getActiveQueryEmbeddingModel());
        } else {
            try {
                float[] embedding = aiModelClient.generateEmbedding(effectiveQuery);
                pgVectorString = aiModelClient.toPgVectorString(embedding);
            } catch (Exception ex) {
                log.warn("Query vectorization failed: {}. Continuing with hybrid keyword retrieval.", ex.getMessage());
            }
        }
        if (stageTimings != null && stageTimings.length >= 2) {
            stageTimings[0] = System.currentTimeMillis() - embedStart;
        }

        long retrievalStart = System.currentTimeMillis();
        boolean includeLegalBasis = RagIntentAndContextResolver.isLegalBasisIntent(effectiveQuery);
        int retrievalPoolSize = Math.max(k * 2, 6);
        List<LegalChunkMatch> vectorCandidates = Collections.emptyList();

        if (pgVectorString != null && vectorModelAligned) {
            try {
                if (includeLegalBasis) {
                    vectorCandidates = chunkRepository.findTopKSimilarChunksWithAclIncludingLegalBasis(
                            pgVectorString, activeModelId, includeOfficerScope, wardCode, true, retrievalPoolSize);
                }
                if (vectorCandidates == null || vectorCandidates.isEmpty()) {
                    vectorCandidates = chunkRepository.findTopKSimilarChunksWithAcl(
                            pgVectorString, activeModelId, includeOfficerScope, wardCode, retrievalPoolSize);
                }
            } catch (Exception aclEx) {
                log.debug("ACL vector query with model filter failed: {}", aclEx.getMessage());
            }
            if ((vectorCandidates == null || vectorCandidates.isEmpty())
                    && activeModelId != null && !activeModelId.isBlank()) {
                log.info("Zero ACL chunks found for model '{}'. Retrying ACL-scoped retrieval across active models.", activeModelId);
                try {
                    vectorCandidates = includeLegalBasis
                            ? chunkRepository.findTopKSimilarChunksWithAclIncludingLegalBasis(
                                    pgVectorString, null, includeOfficerScope, wardCode, true, retrievalPoolSize)
                            : Collections.emptyList();
                    if (vectorCandidates == null || vectorCandidates.isEmpty()) {
                        vectorCandidates = chunkRepository.findTopKSimilarChunksWithAcl(
                                pgVectorString, null, includeOfficerScope, wardCode, retrievalPoolSize);
                    }
                } catch (Exception crossModelEx) {
                    log.debug("Cross-model ACL vector query fallback failed: {}", crossModelEx.getMessage());
                }
            }
        }

        List<LegalChunkMatch> ftsCandidates = Collections.emptyList();
        try {
            List<LegalChunkMatch> ftsRaw = includeLegalBasis
                    ? chunkRepository.findTopKFullTextChunksWithAclIncludingLegalBasis(
                            effectiveQuery, includeOfficerScope, wardCode, true, retrievalPoolSize)
                    : Collections.emptyList();
            if (includeLegalBasis && (ftsRaw == null || ftsRaw.isEmpty())) {
                String coreQuery = RagIntentAndContextResolver.extractCoreKeywordsForLegalBasisFts(effectiveQuery);
                if (!coreQuery.isBlank()) {
                    ftsRaw = chunkRepository.findTopKLegalBasisByFullTextWithAcl(
                            coreQuery, includeOfficerScope, wardCode, retrievalPoolSize);
                }
            }
            if (ftsRaw == null || ftsRaw.isEmpty()) {
                ftsRaw = chunkRepository.findTopKFullTextChunksWithAcl(
                        effectiveQuery, includeOfficerScope, wardCode, retrievalPoolSize);
            }
            if (ftsRaw != null) ftsCandidates = ftsRaw;
        } catch (Exception ftsEx) {
            log.debug("FTS retrieval unavailable or mocked empty: {}", ftsEx.getMessage());
        }

        LegalChunkReranker activeReranker = (reranker != null) ? reranker : new LegalChunkReranker();
        List<LegalChunkMatch> fused = activeReranker.fuseWithRrf(
                vectorCandidates != null ? vectorCandidates : Collections.emptyList(), ftsCandidates, retrievalPoolSize);
        List<LegalChunkMatch> reranked = activeReranker.rerank(effectiveQuery, fused, retrievalPoolSize);
        if (stageTimings != null && stageTimings.length >= 2) {
            stageTimings[1] = System.currentTimeMillis() - retrievalStart;
        }
        return reranked;
    }

    private RagAskResponse buildAndCacheAbstention(String rawQuery, boolean resolvedFromHistory, List<LegalChunkMatch> candidateChunks,
                                                   double maxSimilarity, double threshold, double thetaLower,
                                                   WardOfficeInfo ward, String cacheKey, String idempotencyKey, long startTime) {
        boolean hasExternalAuth = RagIntentAndContextResolver.hasExternalAuthorityKeyword(rawQuery);
        boolean isCandidateZone = !candidateChunks.isEmpty() && maxSimilarity >= thetaLower && !hasExternalAuth;

        if (isCandidateZone) {
            List<LegalChunkMatch> distinctProcs = deduplicateByNormalizedContent(extractDistinctProcedures(candidateChunks));
            List<LegalChunkMatch> top3Procs = distinctProcs.size() > 3 ? distinctProcs.subList(0, 3) : distinctProcs;
            boolean isNearTie = false;
            if (distinctProcs.size() >= 2) {
                double top1Score = distinctProcs.get(0).getSimilarityScore() != null ? distinctProcs.get(0).getSimilarityScore() : 0.0;
                double top2Score = distinctProcs.get(1).getSimilarityScore() != null ? distinctProcs.get(1).getSimilarityScore() : 0.0;
                double nearTieMinTop2 = thetaLower + 0.04;
                double allowedGap = 0.08;
                isNearTie = top1Score >= thetaLower && top2Score >= nearTieMinTop2 && (top1Score - top2Score) < allowedGap;
            }

            List<String> top3Suggestions = buildTop3CandidateSuggestions(top3Procs);
            String candidateAnswer = RagPromptAndCitationHelper.resolveGrayZoneCandidateMessage(
                    top3Procs, ward.wardName(), ward.officeAddress());
            String reason = isNearTie
                    ? "NEEDS_CLARIFICATION_MULTI_CANDIDATE"
                    : String.format(Locale.US,
                    "Vùng xám nghi vấn (%.3f trong khoảng [%.2f, %.2f)): Hiển thị top-%d thủ tục ứng viên cho công dân chọn, chưa ghi hàng đợi HITL.",
                    maxSimilarity, thetaLower, threshold, top3Procs.size());

            log.info("[RAG_CANDIDATE_BUTTONS] {} ({}) (S_max={}, buttons={}) — returning top-{} candidate buttons without queuing HITL.",
                    isNearTie ? "near-tie" : "gray-zone",
                    RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                    String.format(Locale.US, "%.4f", maxSimilarity), top3Suggestions.size(), top3Procs.size());

            RagAskResponse candidateResp = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                    .answer(candidateAnswer)
                    .abstained(true)
                    .needsClarification(true)
                    .hitlQueued(false)
                    .abstentionReason(reason)
                    .maxSimilarity(maxSimilarity)
                    .appliedThreshold(threshold)
                    .citations(Collections.emptyList())
                    .cached(false)
                    .suggestions(top3Suggestions)
                    .responseTimeMs(System.currentTimeMillis() - startTime)
                    .disclaimer(LEGAL_DISCLAIMER)
                    .build(), false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);
            queryCacheService.putResponse(cacheKey, candidateResp, 30);
            return candidateResp;
        }

        String reason;
        String abstentionAnswer;
        boolean hitlQueued = false;
        boolean hitlDbPersisted = false;
        List<String> suggestions = RagConversationalResponseBuilder.POPULAR_PROCEDURE_SUGGESTIONS;

        if (!hasExternalAuth) {
            Optional<RagAskResponse> approvedFallbackOpt =
                    hitlQueueManager.findApprovedHitlResponse(hitlRepository, rawQuery, ward.wardCode(), threshold, startTime, resolvedFromHistory);
            if (approvedFallbackOpt.isPresent()) {
                RagAskResponse approvedResp = approvedFallbackOpt.get();
                queryCacheService.putResponse(cacheKey, approvedResp, 86400);
                log.info("[HITL_DB_FALLBACK] Rehydrated APPROVED HITL answer from PostgreSQL and warmed Redis 24h for query ({}) ward={}.",
                        RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery), ward.wardCode());
                return approvedResp;
            }
            LegalChunkMatch topCandidate = candidateChunks.isEmpty() ? null : candidateChunks.get(0);
            log.warn("[HITL_QUEUE] Below-floor query queued ({}) (S_max={} < theta_lower={}).",
                    RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery),
                    String.format(Locale.US, "%.4f", maxSimilarity), thetaLower);
            reason = String.format(Locale.US,
                    "Điểm tương đồng cao nhất (%.3f) thấp hơn ngưỡng sàn (%.2f): Ghi nhận hàng đợi HITL để cán bộ bổ sung.",
                    maxSimilarity, thetaLower);
            abstentionAnswer = RagPromptAndCitationHelper.resolveBelowFloorHitlMessage(rawQuery, ward.wardName(), ward.officeAddress());
            hitlDbPersisted = hitlQueueManager.enqueueGrayZoneItem(
                    hitlRepository, rawQuery, ward.wardCode(), ward.wardName(), maxSimilarity, topCandidate, abstentionAnswer, idempotencyKey);
            hitlQueued = true;
        } else {
            reason = String.format(Locale.US,
                    "Điểm tương đồng cao nhất (%.3f) thấp hơn ngưỡng an toàn pháp lý (%.2f).",
                    maxSimilarity, threshold);
            abstentionAnswer = resolveAbstentionMessage(rawQuery, ward.wardName(), ward.officeAddress());
        }

        RagAskResponse abstainedResponse = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                .answer(abstentionAnswer)
                .abstained(true)
                .abstentionReason(reason)
                .hitlQueued(hitlQueued)
                .needsClarification(false)
                .maxSimilarity(maxSimilarity)
                .appliedThreshold(threshold)
                .citations(Collections.emptyList())
                .cached(false)
                .suggestions(suggestions)
                .responseTimeMs(System.currentTimeMillis() - startTime)
                .disclaimer(LEGAL_DISCLAIMER)
                .build(), hitlDbPersisted, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

        queryCacheService.putResponse(cacheKey, abstainedResponse, 30);
        return abstainedResponse;
    }

    private static List<String> buildTop3CandidateSuggestions(List<LegalChunkMatch> top3Procs) {
        LinkedHashSet<String> set = new LinkedHashSet<>();
        if (top3Procs != null) {
            for (LegalChunkMatch c : top3Procs) {
                if (c == null || c.getProcedureName() == null || c.getProcedureName().isBlank()) continue;
                set.add("👉 " + c.getProcedureName().trim());
                if (set.size() >= 3) break;
            }
        }
        return new ArrayList<>(set);
    }

    private static String resolvePrimaryProcedureName(List<LegalChunkMatch> chunks, String resolvedProcCode, List<LegalCitationDto> citations) {
        if (chunks != null) {
            for (LegalChunkMatch c : chunks) {
                if (c != null && c.getProcedureName() != null && !c.getProcedureName().isBlank()) {
                    if (resolvedProcCode == null || resolvedProcCode.equalsIgnoreCase(c.getProcedureCode())) {
                        return c.getProcedureName().trim();
                    }
                }
            }
            for (LegalChunkMatch c : chunks) {
                if (c != null && c.getProcedureName() != null && !c.getProcedureName().isBlank()) {
                    return c.getProcedureName().trim();
                }
            }
        }
        if (citations != null) {
            for (LegalCitationDto cit : citations) {
                if (cit != null && cit.getProcedureName() != null && !cit.getProcedureName().isBlank()) {
                    return cit.getProcedureName().trim();
                }
            }
        }
        return null;
    }

    private static List<String> buildAlternativeProcedureNames(List<LegalChunkMatch> distinctProcs, String primaryProcCode, int maxCount) {
        if (distinctProcs == null || distinctProcs.isEmpty()) {
            return Collections.emptyList();
        }
        String primaryUpper = primaryProcCode != null ? primaryProcCode.trim().toUpperCase(Locale.ROOT) : "";
        String primaryFam = extractProcedureFamily(primaryUpper);
        List<LegalChunkMatch> ordered = new ArrayList<>();
        for (LegalChunkMatch c : distinctProcs) {
            if (c == null || c.getProcedureName() == null || c.getProcedureName().isBlank()) continue;
            String code = c.getProcedureCode() != null ? c.getProcedureCode().trim().toUpperCase(Locale.ROOT) : "";
            if (!primaryUpper.isEmpty() && code.equals(primaryUpper)) continue;
            ordered.add(c);
        }
        ordered.sort((a, b) -> {
            boolean aSibling = !primaryFam.isEmpty() && primaryFam.equals(extractProcedureFamily(a.getProcedureCode()));
            boolean bSibling = !primaryFam.isEmpty() && primaryFam.equals(extractProcedureFamily(b.getProcedureCode()));
            if (aSibling != bSibling) return aSibling ? -1 : 1;
            return Double.compare(
                    b.getSimilarityScore() != null ? b.getSimilarityScore() : 0.0,
                    a.getSimilarityScore() != null ? a.getSimilarityScore() : 0.0
            );
        });
        LinkedHashSet<String> names = new LinkedHashSet<>();
        for (LegalChunkMatch c : ordered) {
            names.add(c.getProcedureName().trim());
            if (names.size() >= maxCount) break;
        }
        return new ArrayList<>(names);
    }

    private static List<LegalChunkMatch> extractDistinctProcedures(List<LegalChunkMatch> candidateChunks) {
        Map<String, LegalChunkMatch> byProc = new LinkedHashMap<>();
        for (LegalChunkMatch c : candidateChunks) {
            if (c == null) continue;
            String key = c.getProcedureCode() != null && !c.getProcedureCode().isBlank()
                    ? c.getProcedureCode().trim().toUpperCase(Locale.ROOT)
                    : (c.getProcedureName() != null ? c.getProcedureName().trim().toLowerCase(Locale.ROOT) : "");
            if (key.isEmpty()) continue;
            LegalChunkMatch existing = byProc.get(key);
            double curScore = c.getSimilarityScore() != null ? c.getSimilarityScore() : 0.0;
            double oldScore = existing != null && existing.getSimilarityScore() != null ? existing.getSimilarityScore() : -1.0;
            if (existing == null || curScore > oldScore) {
                byProc.put(key, c);
            }
        }
        List<LegalChunkMatch> list = new ArrayList<>(byProc.values());
        list.sort((a, b) -> Double.compare(
                b.getSimilarityScore() != null ? b.getSimilarityScore() : 0.0,
                a.getSimilarityScore() != null ? a.getSimilarityScore() : 0.0
        ));
        return list;
    }

    /**
     * Suppresses near-tie disambiguation when two distinct procedure codes point to
     * identical chunk content (e.g., shared legal-basis boilerplate or placeholder rows).
     */
    private static List<LegalChunkMatch> deduplicateByNormalizedContent(List<LegalChunkMatch> distinctProcs) {
        if (distinctProcs == null || distinctProcs.size() <= 1) {
            return distinctProcs == null ? Collections.emptyList() : distinctProcs;
        }
        Set<String> seenContents = new HashSet<>();
        List<LegalChunkMatch> unique = new ArrayList<>();
        for (LegalChunkMatch c : distinctProcs) {
            if (c == null) continue;
            String normalizedContent = normalizeContentForDedup(c.getContent());
            if (!normalizedContent.isEmpty() && !seenContents.add(normalizedContent)) {
                continue;
            }
            unique.add(c);
        }
        return unique;
    }

    private static String normalizeContentForDedup(String content) {
        if (content == null) return "";
        return content.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    private static String extractProcedureFamily(String procedureCode) {
        if (procedureCode == null || procedureCode.isBlank()) return "";
        String[] parts = procedureCode.trim().toUpperCase(Locale.ROOT).split("-");
        return parts.length >= 2 ? (parts[0] + "-" + parts[1]) : parts[0];
    }

    private record GeneratedAnswerResult(String answer, ChatAnswerOrigin origin) {}

    private GeneratedAnswerResult generateGroundedAnswerWithOrigin(String rawQuery, String effectiveQuery,
                                                                   List<LegalChunkMatch> candidateChunks, WardOfficeInfo ward) {
        String systemPrompt = RagPromptAndCitationHelper.buildSystemPrompt(candidateChunks, ward.wardName(), ward.officeAddress());
        String generatedAnswer;
        ChatAnswerOrigin origin;
        try {
            String guardedQuery = "<<<CITIZEN_INPUT_START>>>\n" + effectiveQuery + "\n<<<CITIZEN_INPUT_END>>>";
            generatedAnswer = aiModelClient.generateChatResponse(systemPrompt, guardedQuery);
            if (generatedAnswer == null || RagPromptAndCitationHelper.isAiFailureNotice(generatedAnswer)) {
                log.warn("AI Model returned empty or failure notice ({}). Activating structured database fallback.",
                        RagPromptAndCitationHelper.summarizeQueryForTimingLog(rawQuery));
                if (generatedAnswer == null
                        || (!generatedAnswer.contains(GeminiAiClient.TRUNCATION_FALLBACK_NOTICE)
                        && !generatedAnswer.contains("vượt quá giới hạn hiển thị tự động"))) {
                    generatedAnswer = buildStructuredFallbackAnswer(candidateChunks, ward.wardName(), ward.officeAddress());
                    origin = ChatAnswerOrigin.TEMPLATE_VERIFIED;
                } else {
                    origin = ChatAnswerOrigin.LLM_GENERATED;
                }
            } else {
                origin = (aiModelClient != null && aiModelClient.isDeterministicTemplateChat())
                        ? ChatAnswerOrigin.TEMPLATE_VERIFIED
                        : ChatAnswerOrigin.LLM_GENERATED;
            }
        } catch (Exception ex) {
            log.error("AI Model invocation failed: {}. Falling back to structured database extraction.", ex.getMessage());
            generatedAnswer = buildStructuredFallbackAnswer(candidateChunks, ward.wardName(), ward.officeAddress());
            origin = ChatAnswerOrigin.TEMPLATE_VERIFIED;
        }

        generatedAnswer = prunePreamble(generatedAnswer);
        if (generatedAnswer != null && !generatedAnswer.contains("5. CĂN CỨ PHÁP LÝ") && !candidateChunks.isEmpty()) {
            LegalChunkMatch topChunk = candidateChunks.get(0);
            String ref = topChunk.getLegalReference() != null ? topChunk.getLegalReference() : "Quy định pháp luật hiện hành";
            generatedAnswer = generatedAnswer.trim() + "\n\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\n["
                    + topChunk.getChunkCode() + "] Căn cứ " + ref + ".\n" + LEGAL_DISCLAIMER;
        }
        if (generatedAnswer != null && !generatedAnswer.contains("không thay thế quyết định chính thức")) {
            generatedAnswer = generatedAnswer.trim() + "\n\n" + LEGAL_DISCLAIMER;
        }
        return new GeneratedAnswerResult(generatedAnswer, origin);
    }

    private boolean isEvalOrTestProfile() {
        if (environment == null) return false;
        for (String profile : environment.getActiveProfiles()) {
            if ("eval".equalsIgnoreCase(profile) || "test".equalsIgnoreCase(profile)) return true;
        }
        return false;
    }

    private static double computeMaxSimilarity(List<LegalChunkMatch> chunks) {
        return chunks.stream()
                .mapToDouble(m -> m.getSimilarityScore() != null ? m.getSimilarityScore() : 0.0)
                .max().orElse(0.0);
    }

    // --- Delegating facades preserving 100% public & package-private compatibility ---
    String resolveAbstentionMessage(String query, String wardName, String officeAddress) { return RagPromptAndCitationHelper.resolveAbstentionMessage(query, wardName, officeAddress); }
    String resolveGrayZoneMessage(String query, LegalChunkMatch topCandidate, String wardName, String officeAddress) { return RagPromptAndCitationHelper.resolveGrayZoneMessage(query, topCandidate, wardName, officeAddress); }
    public String buildStructuredFallbackAnswer(List<LegalChunkMatch> chunks, String wardName, String officeAddress) { return RagPromptAndCitationHelper.buildStructuredFallbackAnswer(chunks, wardName, officeAddress); }
    public String prunePreamble(String answer) { return RagPromptAndCitationHelper.prunePreamble(answer); }
    public String sanitizeAnswerCitations(String answer, Set<String> validCodes) { return RagPromptAndCitationHelper.sanitizeAnswerCitations(answer, validCodes); }
    public List<LegalCitationDto> postVerifyCitations(String answer, List<LegalChunkMatch> candidates) { return RagPromptAndCitationHelper.postVerifyCitations(answer, candidates); }
    boolean isProcedureListQuery(String query) { return RagIntentAndContextResolver.isProcedureListQuery(query); }
    boolean isGreetingOrSmallTalk(String query) { return RagIntentAndContextResolver.isGreetingOrSmallTalk(query); }
    boolean isGreetingQuery(String query) { return RagIntentAndContextResolver.isGreetingOrSmallTalk(query); }
    boolean isAmbiguousConsultation(String query) { return RagIntentAndContextResolver.isAmbiguousConsultation(query); }
    boolean isWardOfficeQuery(String query) { return RagIntentAndContextResolver.isWardOfficeQuery(query); }
    String resolveEffectiveQuery(String rawQuery, List<ConversationTurnDto> history) { return RagIntentAndContextResolver.resolveEffectiveQuery(rawQuery, history); }
    boolean isFollowUpQuestion(String query) { return RagIntentAndContextResolver.isFollowUpQuestion(query); }
    String extractProcedureFromText(String text) { return RagIntentAndContextResolver.extractProcedureFromText(text); }
    String mapProcedureCodeToName(String code) { return RagIntentAndContextResolver.mapProcedureCodeToName(code); }
    List<String> generateProcedureSuggestions(List<LegalChunkMatch> chunks) { return RagIntentAndContextResolver.generateProcedureSuggestions(chunks); }
    public List<HitlGrayZoneItemDto> getHitlQueue() { return hitlQueueManager.getHitlQueue(hitlRepository); }
    public List<HitlGrayZoneItemDto> getHitlQueue(OfficerAuthService.OfficerPrincipal principal) {
        return hitlQueueManager.getHitlQueue(hitlRepository, principal);
    }
    public HitlGrayZoneItemDto resolveHitlItem(String id, String approvedAnswer, String officerName) {
        return hitlQueueManager.resolveHitlItem(hitlRepository, queryCacheService, defaultThreshold, id, approvedAnswer, officerName);
    }
    public HitlGrayZoneItemDto resolveHitlItem(String id, String approvedAnswer, Long expectedVersion,
                                               OfficerAuthService.OfficerPrincipal principal,
                                               String clientIp, String userAgent) {
        return hitlQueueManager.resolveHitlItem(
                hitlRepository, queryCacheService, auditService, defaultThreshold,
                id, approvedAnswer, expectedVersion, principal, null, clientIp, userAgent);
    }
}
