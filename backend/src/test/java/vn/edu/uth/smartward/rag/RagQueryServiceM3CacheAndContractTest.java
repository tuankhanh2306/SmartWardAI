package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.agent.AgentExecutionContext;
import vn.edu.uth.smartward.agent.AgentRole;
import vn.edu.uth.smartward.agent.CivicSupervisorAgent;
import vn.edu.uth.smartward.agent.LegalKnowledgeTool;
import vn.edu.uth.smartward.agent.PromptInjectionGuard;
import vn.edu.uth.smartward.agent.ToolRegistry;
import vn.edu.uth.smartward.agent.dto.AgentChatRequest;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.ai.SidecarAiModelClient;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * FIX-05 & FIX-06 integration tests covering:
 * - OFF -> ON -> OFF cache isolation on the same Redis cache store
 * - Dedicated ChatWordingClient working alongside @Primary SidecarAiModelClient
 * - Non-canned ordinary conversation vs canned greetings
 * - Non-fatal fallback when VerifiedAnswerFacts assembly throws
 * - End-to-end propagation of renderMode, verifiedFacts & stage timings through CivicSupervisorAgent
 */
class RagQueryServiceM3CacheAndContractTest {

    private LegalChunkRepository chunkRepository;
    private AdminProcedureRepository procedureRepository;
    private SidecarAiModelClient sidecarAiModelClient;
    private QueryCacheService queryCacheService;
    private RedisRateLimiter redisRateLimiter;
    private Map<String, RagAskResponse> cacheStore;
    private RagQueryService ragQueryService;

    @BeforeEach
    void setUp() {
        chunkRepository = mock(LegalChunkRepository.class);
        procedureRepository = mock(AdminProcedureRepository.class);
        sidecarAiModelClient = mock(SidecarAiModelClient.class);
        queryCacheService = mock(QueryCacheService.class);
        redisRateLimiter = mock(RedisRateLimiter.class);
        cacheStore = new ConcurrentHashMap<>();

        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(redisRateLimiter.isAllowed(any(), any(), any())).thenReturn(true);
        when(sidecarAiModelClient.getEmbeddingModelId()).thenReturn("gemini-embedding-001");
        when(sidecarAiModelClient.generateEmbedding(anyString())).thenReturn(new float[] { 0.1f, 0.2f, 0.3f });
        when(sidecarAiModelClient.toPgVectorString(any())).thenReturn("[0.1,0.2,0.3]");
        when(sidecarAiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT:\n[TTHC-HT-01_DOCS] Hướng dẫn cũ.\n5. CĂN CỨ:\n[TTHC-HT-01_DOCS]");
        when(sidecarAiModelClient.isDeterministicTemplateChat()).thenReturn(true);

        when(queryCacheService.buildCacheKey(anyString(), any(), any(), any()))
                .thenAnswer(inv -> inv.getArgument(0) + "::" + inv.getArgument(1));
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class)))
                .thenAnswer(inv -> Optional.ofNullable(cacheStore.get(inv.getArgument(0))));
        doAnswer(inv -> {
            cacheStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(queryCacheService).putResponse(anyString(), any());
        doAnswer(inv -> {
            cacheStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(queryCacheService).putResponse(anyString(), any(), anyLong());

        LegalChunkMatch docChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L, "TTHC-HT-01_DOCS", "REQUIRED_DOCUMENTS", "Thành phần hồ sơ",
                "Tờ khai đăng ký khai sinh và Bản chính Giấy chứng sinh.",
                "Luật Hộ tịch 2014", "TTHC-HT-01", "Đăng ký khai sinh", 0.91);
        LegalChunkMatch feeChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                2L, "TTHC-HT-01_TIME_FEE", "TIME_FEE", "Lệ phí và thời hạn",
                "Lệ phí: Miễn lệ phí (0đ). Thời hạn giải quyết: Trong ngày làm việc.",
                "Thông tư 281", "TTHC-HT-01", "Đăng ký khai sinh", 0.89);

        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), anyString(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(docChunk, feeChunk));
        when(chunkRepository.findTopKFullTextChunksWithAclIncludingLegalBasis(anyString(), anyBoolean(), any(), anyBoolean(), anyInt()))
                .thenReturn(List.of(docChunk, feeChunk));

        AdminProcedure proc = AdminProcedure.builder()
                .procedureCode("TTHC-HT-01")
                .procedureName("Đăng ký khai sinh")
                .status("ACTIVE")
                .currentVersionId(1L)
                .fee("Miễn lệ phí (0đ)")
                .processingTime("Trong ngày làm việc")
                .build();
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(Optional.of(proc));

        ragQueryService = new RagQueryService(chunkRepository, sidecarAiModelClient, queryCacheService, redisRateLimiter);
        ReflectionTestUtils.setField(ragQueryService, "procedureRepository", procedureRepository);
        ReflectionTestUtils.setField(ragQueryService, "defaultThreshold", 0.78);
        ReflectionTestUtils.setField(ragQueryService, "defaultThetaLower", 0.42);
        ReflectionTestUtils.setField(ragQueryService, "defaultTopK", 3);
    }

    @Test
    void offOnOffCacheIsolationWorksWithoutCrossContaminationAndPreservesBaselineCitations() {
        ChatWordingClient wordingClient = mock(ChatWordingClient.class);
        when(wordingClient.isAvailable()).thenReturn(true);
        when(wordingClient.generateWording(anyString(), anyString()))
                .thenReturn("{\"openingId\":\"O3\",\"closingId\":\"C1\"}");

        RagAskRequest req = RagAskRequest.builder()
                .question("Thủ tục đăng ký khai sinh cần giấy tờ gì?")
                .wardCode("AG_P_LONGXUYEN")
                .build();

        // 1. Flag OFF populates LEGACY key
        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        RagAskResponse offFirst = ragQueryService.askQuestion(req, "127.0.0.1");
        assertEquals("LEGACY", offFirst.getDisplay().getRenderMode());
        assertFalse(offFirst.isCached());
        assertNotNull(offFirst.getDisplay().getVerifiedFacts());
        assertTrue(offFirst.getDisplay().getVerifiedFacts().get("DOCUMENTS").isVerified());
        verifyNoInteractions(wordingClient);
        verify(sidecarAiModelClient, times(1)).generateChatResponse(anyString(), anyString());

        // 2. Flip Flag ON on the SAME Redis store -> separates ::ANS_LLM_ON answer cache while running identical baseline grounding
        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));
        RagAskResponse onFirst = ragQueryService.askQuestion(req, "127.0.0.1");
        assertFalse(onFirst.isCached());
        assertEquals("LLM_PRESET", onFirst.getDisplay().getRenderMode());
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, onFirst.getDisplay().getAnswerOrigin());
        assertEquals(offFirst.getResolvedProcedureCode(), onFirst.getResolvedProcedureCode());
        assertEquals(offFirst.getCitations().size(), onFirst.getCitations().size());
        assertTrue(onFirst.getAnswer().contains("Mình gửi bạn phần thông tin tổng hợp từ nguồn đã xác minh bên dưới nhé."));
        assertNotNull(onFirst.getWordingLatencyMs());
        verify(wordingClient, times(1)).generateWording(anyString(), anyString());
        verify(sidecarAiModelClient, times(2)).generateChatResponse(anyString(), anyString());

        // 3. Flag ON hit caches ::ANS_LLM_ON separately
        RagAskResponse onCached = ragQueryService.askQuestion(req, "127.0.0.1");
        assertTrue(onCached.isCached());
        assertEquals("LLM_PRESET", onCached.getDisplay().getRenderMode());

        // 4. Flip Flag BACK OFF -> MUST serve LEGACY cache, NEVER leaked LLM wording
        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        RagAskResponse offAgain = ragQueryService.askQuestion(req, "127.0.0.1");
        assertTrue(offAgain.isCached());
        assertEquals("LEGACY", offAgain.getDisplay().getRenderMode());
        assertFalse(offAgain.getAnswer().contains("Mình gửi bạn phần thông tin tổng hợp từ nguồn đã xác minh bên dưới nhé."));
    }

    @Test
    void flagOnAndOffPreserveIdenticalCitationsProcedureCodeFormAndSuggestionsAcrossMultiChunkProcs() {
        LegalChunkMatch chunkBt = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                10L, "TTHC-BT-01_V27", "OVERVIEW", "Trợ cấp hưu trí xã hội",
                "Trợ cấp hưu trí xã hội hằng tháng.", "NĐ 176", "TTHC-BT-01", "Trợ cấp hưu trí xã hội", 0.93);
        LegalChunkMatch chunkHt = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                11L, "TTHC-HT-01_DOCS", "REQUIRED_DOCUMENTS", "Hồ sơ khai sinh",
                "Giấy chứng sinh bản chính.", "Luật Hộ tịch", "TTHC-HT-01", "Đăng ký khai sinh", 0.90);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), anyString(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(chunkBt, chunkHt));
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(Optional.of(
                AdminProcedure.builder().procedureCode("TTHC-HT-01").procedureName("Đăng ký khai sinh")
                        .status("ACTIVE").currentVersionId(1L).fee("Miễn lệ phí").processingTime("Trong ngày").build()));
        when(sidecarAiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("Hướng dẫn đăng ký khai sinh [TTHC-HT-01_DOCS].");

        ChatWordingClient wordingClient = mock(ChatWordingClient.class);
        when(wordingClient.isAvailable()).thenReturn(true);
        when(wordingClient.generateWording(anyString(), anyString()))
                .thenReturn("{\"openingId\":\"O1\",\"closingId\":\"C1\"}");

        RagAskRequest req = RagAskRequest.builder()
                .question("Thủ tục đối chiếu đa nguồn cần hồ sơ gì?")
                .wardCode("AG_P_RACHGIA")
                .build();

        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        RagAskResponse off = ragQueryService.askQuestion(req, "127.0.0.1");

        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));
        RagAskResponse on = ragQueryService.askQuestion(req, "127.0.0.1");

        assertEquals(off.getDisplay().getRawDecision(), on.getDisplay().getRawDecision());
        assertEquals("TTHC-HT-01", off.getResolvedProcedureCode());
        assertEquals(off.getResolvedProcedureCode(), on.getResolvedProcedureCode());
        assertEquals("TK-KS", off.getSupportedFormType());
        assertEquals(off.getSupportedFormType(), on.getSupportedFormType());
        assertEquals(
                off.getCitations().stream().map(c -> c.getChunkCode()).toList(),
                on.getCitations().stream().map(c -> c.getChunkCode()).toList());
        assertEquals(off.getSuggestions(), on.getSuggestions());
        assertEquals(off.getAlternativeProcedures(), on.getAlternativeProcedures());
        assertEquals("LLM_PRESET", on.getDisplay().getRenderMode());
    }

    @Test
    void hitlDecisionCacheIsSharedAcrossOffOnOffWithoutDuplicateHitlWrites() {
        HitlGrayZoneRepository hitlRepo = mock(HitlGrayZoneRepository.class);
        when(hitlRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        ReflectionTestUtils.setField(ragQueryService, "hitlRepository", hitlRepo);

        LegalChunkMatch belowFloorChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                55L, "TTHC-HT-01_GRAY", "OVERVIEW", "Khai sinh",
                "Nội dung tham khảo.", "Luật Hộ tịch", "TTHC-HT-01", "Đăng ký khai sinh", 0.31);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), anyString(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(belowFloorChunk));
        when(chunkRepository.findTopKFullTextChunksWithAclIncludingLegalBasis(anyString(), anyBoolean(), any(), anyBoolean(), anyInt()))
                .thenReturn(List.of());
        when(chunkRepository.findTopKFullTextChunksWithAcl(anyString(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of());

        ChatWordingClient wordingClient = mock(ChatWordingClient.class);
        RagAskRequest grayReq = RagAskRequest.builder()
                .question("Trường hợp đặc biệt phức tạp chưa rõ thẩm quyền")
                .wardCode("AG_P_LONGXUYEN")
                .build();

        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        RagAskResponse offHitl = ragQueryService.askQuestion(grayReq, "127.0.0.1");
        assertTrue(offHitl.isHitlQueued());

        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));
        RagAskResponse onHitl = ragQueryService.askQuestion(grayReq, "127.0.0.1");
        assertTrue(onHitl.isHitlQueued());
        assertTrue(onHitl.isCached());

        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        RagAskResponse offHitlAgain = ragQueryService.askQuestion(grayReq, "127.0.0.1");
        assertTrue(offHitlAgain.isHitlQueued());
        assertTrue(offHitlAgain.isCached());

        // Exactly 1 HITL persistence write across OFF -> ON -> OFF
        verify(hitlRepo, times(1)).save(any());
        verifyNoInteractions(wordingClient);
    }

    @Test
    void nonCannedSmallTalkUsesWordingClientWhileGreetingRemainsDeterministic() {
        ChatWordingClient wordingClient = mock(ChatWordingClient.class);
        when(wordingClient.isAvailable()).thenReturn(true);
        when(wordingClient.generateWording(anyString(), anyString()))
                .thenReturn("{\"reply\":\"Hôm nay mình vẫn sẵn sàng hỗ trợ bạn tra cứu thủ tục ạ.\"}");
        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));

        RagAskResponse greeting = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Xin chào").wardCode("AG_P_LONGXUYEN").build(), "127.0.0.1");
        assertEquals("LEGACY", greeting.getDisplay().getRenderMode());
        verify(wordingClient, never()).generateWording(anyString(), anyString());

        RagAskResponse smallTalk = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Hôm nay thế nào?").wardCode("AG_P_LONGXUYEN").build(), "127.0.0.1");
        assertEquals("LLM", smallTalk.getDisplay().getRenderMode());
        assertEquals(ChatAnswerOrigin.LLM_GENERATED, smallTalk.getDisplay().getAnswerOrigin());
        assertEquals("Hôm nay mình vẫn sẵn sàng hỗ trợ bạn tra cứu thủ tục ạ.", smallTalk.getAnswer());
    }

    @Test
    void factBuildExceptionFallsBackSafelyWithoutFailingRequestAndPropagatesViaAgent() {
        ChatWordingClient wordingClient = mock(ChatWordingClient.class);
        when(wordingClient.isAvailable()).thenReturn(true);
        when(wordingClient.generateWording(anyString(), anyString()))
                .thenReturn("{\"openingId\":\"O2\",\"closingId\":\"C4\"}");
        ragQueryService.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));

        // Force repository exception during VerifiedAnswerFacts assembly
        when(procedureRepository.findByProcedureCode("TTHC-HT-01"))
                .thenThrow(new RuntimeException("Simulated DB timeout with CCCD 089092003456"));

        RagAskResponse safeResp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Thủ tục đăng ký khai sinh cần giấy tờ gì?").wardCode("AG_P_LONGXUYEN").build(),
                "127.0.0.1");
        assertNotNull(safeResp);
        assertFalse(safeResp.isAbstained());
        assertEquals("FALLBACK_PROVIDER", safeResp.getDisplay().getRenderMode());
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, safeResp.getDisplay().getAnswerOrigin());

        // Now restore procedure & verify full CivicSupervisorAgent propagation
        reset(procedureRepository);
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(Optional.of(
                AdminProcedure.builder().procedureCode("TTHC-HT-01").procedureName("Đăng ký khai sinh")
                        .status("ACTIVE").currentVersionId(1L).fee("Miễn lệ phí (0đ)").processingTime("Trong ngày").build()));
        LegalKnowledgeTool ragTool = new LegalKnowledgeTool(ragQueryService);
        CivicSupervisorAgent agent = new CivicSupervisorAgent(
                new ToolRegistry(List.of(ragTool)), ragQueryService, sidecarAiModelClient, new ObjectMapper(),
                new PromptInjectionGuard(), null, null);
        ReflectionTestUtils.setField(agent, "llmPlannerEnabled", false);

        AgentChatResponse agentResp = agent.chat(
                AgentChatRequest.builder().message("Thủ tục đăng ký khai sinh cần giấy tờ gì và lệ phí thế nào?").wardCode("AG_P_LONGXUYEN").build(),
                new AgentExecutionContext(
                        AgentRole.CITIZEN, null, "AG_P_LONGXUYEN",
                        "127.0.0.1", "sess-1", "Thủ tục đăng ký khai sinh cần giấy tờ gì và lệ phí thế nào?", null, null,
                        System.currentTimeMillis() + 10000L));

        assertEquals("LLM_PRESET", agentResp.getDisplay().getRenderMode());
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, agentResp.getDisplay().getAnswerOrigin());
        assertNotNull(agentResp.getPlannerLatencyMs());
        assertNotNull(agentResp.getRagLatencyMs());
        assertNotNull(agentResp.getWordingLatencyMs());
        assertNotNull(agentResp.getDisplay().getVerifiedFacts());
    }
}
