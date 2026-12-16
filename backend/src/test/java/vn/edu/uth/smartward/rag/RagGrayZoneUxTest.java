package vn.edu.uth.smartward.rag;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.agent.AgentExecutionContext;
import vn.edu.uth.smartward.agent.AgentRole;
import vn.edu.uth.smartward.agent.CivicSupervisorAgent;
import vn.edu.uth.smartward.agent.LegalKnowledgeTool;
import vn.edu.uth.smartward.agent.ToolRegistry;
import vn.edu.uth.smartward.agent.dto.AgentChatRequest;
import vn.edu.uth.smartward.agent.dto.AgentChatResponse;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RagGrayZoneUxTest {

    @Mock
    private LegalChunkRepository chunkRepository;

    @Mock
    private AiModelClient aiModelClient;

    @Mock
    private QueryCacheService queryCacheService;

    @Mock
    private RedisRateLimiter redisRateLimiter;

    @Mock
    private HitlGrayZoneRepository hitlRepository;

    private RagQueryService ragQueryService;

    @BeforeEach
    void setUp() {
        ragQueryService = new RagQueryService(chunkRepository, aiModelClient, queryCacheService, redisRateLimiter);
        ReflectionTestUtils.setField(ragQueryService, "hitlRepository", hitlRepository);
        ReflectionTestUtils.setField(ragQueryService, "defaultThreshold", 0.78);
        ReflectionTestUtils.setField(ragQueryService, "defaultThetaLower", 0.42);
        ReflectionTestUtils.setField(ragQueryService, "defaultTopK", 3);
    }

    private void assertNoTechnicalJargonForCitizen(String text) {
        assertNotNull(text);
        assertFalse(text.contains("S_max"), "Citizen text must not expose S_max");
        assertFalse(text.contains("HITL Queue"), "Citizen text must not expose HITL Queue");
        assertFalse(text.contains("ngưỡng tin cậy"), "Citizen text must not expose threshold jargon");
        assertFalse(text.contains("θ ="), "Citizen text must not expose theta symbol");
        assertFalse(text.matches("(?s).*_V\\d+_[A-Z_]+.*"), "Citizen text must not expose raw _Vxx_ chunk suffix");
    }

    @Test
    @DisplayName("Short/vague queries ('làm giấy', 'giấy', 'hỏi cái này') clarify with 4-6 suggestions and NEVER write HITL or call LLM")
    void shortOrVagueQueries_shouldClarifyWithoutHitlOrLlm() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());

        for (String q : List.of("làm giấy", "giấy", "hỏi cái này")) {
            RagAskResponse resp = ragQueryService.askQuestion(
                    RagAskRequest.builder().question(q).wardName("Phường Rạch Giá").build(),
                    "127.0.0.1"
            );

            assertTrue(resp.isNeedsClarification(), "Expected needsClarification=true for: " + q);
            assertFalse(resp.isHitlQueued(), "Short/vague query must NOT write HITL: " + q);
            assertNotNull(resp.getSuggestions());
            assertTrue(resp.getSuggestions().size() >= 4 && resp.getSuggestions().size() <= 6,
                    "Expected 4-6 suggestions for '" + q + "', got: " + resp.getSuggestions().size());
            assertNoTechnicalJargonForCitizen(resp.getAnswer());
        }

        verify(hitlRepository, never()).save(any());
        verifyNoInteractions(aiModelClient);
    }

    @Test
    @DisplayName("Multi-candidate near-tie (< 0.08 gap across distinct procedures) asks to clarify instead of queuing HITL")
    void multiCandidateNearTie_shouldClarifyWithoutHitl() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch c1 = mockChunk("TTHC-CT-01_V1_OVERVIEW", "TTHC-CT-01", "Chứng thực bản sao từ bản chính", "Nội dung 1", "NĐ 23/2015/NĐ-CP", 0.62);
        LegalChunkMatch c2 = mockChunk("TTHC-HT-04_V1_OVERVIEW", "TTHC-HT-04", "Cấp bản sao Trích lục hộ tịch", "Nội dung 2", "Luật Hộ tịch 2014", 0.59);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(c1, c2));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Xin hỏi thủ tục cấp bản sao giấy tờ cũ năm 2010").build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertTrue(resp.isNeedsClarification());
        assertEquals("NEEDS_CLARIFICATION_MULTI_CANDIDATE", resp.getAbstentionReason());
        assertFalse(resp.isHitlQueued(), "Near-tie ambiguous query must NOT write to HITL queue");
        assertNotNull(resp.getSuggestions());
        assertTrue(resp.getSuggestions().size() >= 2 && resp.getSuggestions().size() <= 3);
        assertTrue(resp.getAnswer().contains("Mình chưa chắc"));
        assertTrue(resp.getAnswer().contains("Chứng thực bản sao từ bản chính"));
        assertTrue(resp.getAnswer().contains("Cấp bản sao Trích lục hộ tịch"));
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Below-floor query (< thetaLower) queues HITL once with honest, jargon-free citizen message")
    void meaningfulLowScoreQuery_shouldQueueHitlHonestlyWithoutJargon() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch match = mockChunk("TTHC-HT-12_V27_LEGAL_BASIS", "TTHC-HT-12", "Cải chính hộ tịch", "Chi tiết điều khoản", "Luật Hộ tịch 2014", 0.35);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder()
                        .question("Trường hợp cải chính sai năm sinh trên sổ bộ cũ từ năm 1978 có xử lý tại xã không?")
                        .wardName("Phường Rạch Giá")
                        .build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertFalse(resp.isNeedsClarification());
        assertTrue(resp.isHitlQueued(), "Below-floor (< thetaLower) query should enter HITL queue");
        assertTrue(resp.getAnswer().contains("ghi nhận để cán bộ bổ sung"), "Message must honestly explain knowledge-base recording");
        assertTrue(resp.getAnswer().contains("Bộ phận Một cửa"), "Must direct citizen to One-Stop shop");
        assertFalse(resp.getAnswer().contains("phản hồi chính xác"), "Must NOT promise officer reply back if no reply channel exists");
        assertFalse(resp.getAnswer().contains("Tư pháp - Hộ tịch"), "Must NOT assign specific desk name");
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        assertFalse(resp.getAnswer().contains("TTHC-HT-12_V27_LEGAL_BASIS"));
        verify(hitlRepository, times(1)).save(any(HitlGrayZoneItem.class));
    }

    @Test
    @DisplayName("Out-of-scope query abstains without HITL queueing and without technical jargon")
    void outOfScopeQuery_shouldAbstainWithoutHitlOrJargon() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(Collections.emptyList());

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Thủ tục làm hộ chiếu đi du lịch nước ngoài cần giấy tờ gì?").build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertFalse(resp.isHitlQueued());
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Citizen answer strips raw [TTHC-HT-12_V27_LEGAL_BASIS] while DTO keeps raw chunkCode for officer/logs")
    void groundedCitation_shouldHideRawChunkCodeForCitizenAndPreserveDtoForOfficer() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch match = mockChunk("TTHC-HT-12_V27_LEGAL_BASIS", "TTHC-HT-12", "Cải chính hộ tịch", "Căn cứ điều chỉnh", "Điều 27 Luật Hộ tịch 2014", 0.91);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT THỦ TỤC:\nThủ tục Cải chính hộ tịch [TTHC-HT-12_V27_LEGAL_BASIS].\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\n[TTHC-HT-12_V27_LEGAL_BASIS] Điều 27 Luật Hộ tịch 2014.");

        RagAskResponse citizenResp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Cải chính hộ tịch cần căn cứ gì?").build(),
                "127.0.0.1"
        );

        assertFalse(citizenResp.isAbstained());
        assertNoTechnicalJargonForCitizen(citizenResp.getAnswer());
        assertFalse(citizenResp.getAnswer().contains("TTHC-HT-12_V27_LEGAL_BASIS"));
        assertFalse(citizenResp.getCitations().isEmpty());
        assertEquals("TTHC-HT-12_V27_LEGAL_BASIS", citizenResp.getCitations().get(0).getChunkCode());
        assertEquals("Điều 27 Luật Hộ tịch 2014", citizenResp.getCitations().get(0).getLegalReference());
    }

    @Test
    @DisplayName("CivicSupervisorAgent skips LLM planner completely on 'làm giấy' and propagates clarification + suggestions")
    void civicSupervisorAgent_shortQuery_skipsLlmPlannerAndPropagatesClarification() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());

        ToolRegistry registry = new ToolRegistry(List.of(new LegalKnowledgeTool(ragQueryService)));
        CivicSupervisorAgent agent = new CivicSupervisorAgent(registry, ragQueryService, aiModelClient, new ObjectMapper(), null, null, null);

        AgentChatRequest req = AgentChatRequest.builder().message("làm giấy").wardName("Phường Rạch Giá").build();
        AgentExecutionContext ctx = new AgentExecutionContext(
                AgentRole.CITIZEN, null, null, "127.0.0.1", null, req.getMessage(), null, null,
                System.currentTimeMillis() + 15000L
        );

        AgentChatResponse resp = agent.chat(req, ctx);

        assertTrue(resp.isNeedsClarification());
        assertFalse(resp.isHitlQueued());
        assertNotNull(resp.getSuggestions());
        assertTrue(resp.getSuggestions().size() >= 4 && resp.getSuggestions().size() <= 6);
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        verifyNoInteractions(aiModelClient);
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Valid 1-2 word civic queries ('khai sinh', 'kết hôn', 'khai tử', 'độc thân', 'lệ phí khai sinh') are NOT misclassified as vague and return ANSWER")
    void validShortProcedureQueries_shouldNotClarifyAndShouldReturnAnswer() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT THỦ TỤC:\nHướng dẫn thủ tục theo quy định.\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nLuật Hộ tịch 2014.");

        for (String q : List.of("khai sinh", "kết hôn", "khai tử", "độc thân", "lệ phí khai sinh")) {
            assertFalse(RagIntentAndContextResolver.isShortOrVagueQuery(q), "Must NOT treat valid short query as vague: " + q);
            LegalChunkMatch match = mockChunk("TTHC-HT-01_V1_OVERVIEW", "TTHC-HT-01", "Thủ tục " + q, "Thành phần hồ sơ", "Luật Hộ tịch 2014", 0.88);
            when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                    .thenReturn(List.of(match));

            RagAskResponse resp = ragQueryService.askQuestion(
                    RagAskRequest.builder().question(q).wardName("Phường Rạch Giá").build(),
                    "127.0.0.1"
            );
            assertFalse(resp.isNeedsClarification(), "Valid short query must NOT return CLARIFY: " + q);
            assertFalse(resp.isAbstained(), "Valid short query must return ANSWER: " + q);
            assertFalse(resp.isHitlQueued());
        }
    }

    @Test
    @DisplayName("'đổi CCCD' is recognized as external police authority (NOT vague CLARIFY, redirects to Công an, NEVER queues HITL)")
    void doiCccd_shouldNotClarifyAndShouldRedirectPoliceWithoutHitl() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(Collections.emptyList());

        assertFalse(RagIntentAndContextResolver.isShortOrVagueQuery("đổi CCCD"));
        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("đổi CCCD").wardName("Phường Rạch Giá").build(),
                "127.0.0.1"
        );
        assertFalse(resp.isNeedsClarification());
        assertTrue(resp.isAbstained());
        assertFalse(resp.isHitlQueued());
        assertTrue(resp.getAnswer().contains("Công an"), "Must redirect CCCD renewal to Police");
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Retrying same gray-zone request with identical idempotencyKey does NOT create duplicate HITL queue entries")
    void duplicateRetryWithSameIdempotencyKey_shouldNotDuplicateHitl() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch match = mockChunk("TTHC-HT-12_V27_LEGAL_BASIS", "TTHC-HT-12", "Cải chính hộ tịch", "Chi tiết", "Luật Hộ tịch 2014", 0.35);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));

        RagAskRequest retryReq = RagAskRequest.builder()
                .question("Cải chính năm sinh sổ hộ tịch cũ 1978 bị rách")
                .wardName("Phường Rạch Giá")
                .idempotencyKey("retry-key-001")
                .build();

        ragQueryService.askQuestion(retryReq, "127.0.0.1");
        ragQueryService.askQuestion(retryReq, "127.0.0.1");

        verify(hitlRepository, times(1)).save(any(HitlGrayZoneItem.class));
    }

    @Test
    @DisplayName("Logs [RAG_TIMING] and [AGENT_TIMING] omit raw query text and never leak CCCD/phone PII")
    void timingLogs_shouldOnlyEmitLengthAndHashAndNeverLeakPii() {
        Logger ragLogger = (Logger) LoggerFactory.getLogger(RagQueryService.class);
        Logger agentLogger = (Logger) LoggerFactory.getLogger(CivicSupervisorAgent.class);
        ListAppender<ILoggingEvent> ragAppender = new ListAppender<>();
        ListAppender<ILoggingEvent> agentAppender = new ListAppender<>();
        ragAppender.start();
        agentAppender.start();
        ragLogger.addAppender(ragAppender);
        agentLogger.addAppender(agentAppender);

        try {
            when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
            when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
            when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
            when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
            LegalChunkMatch match = mockChunk("TTHC-HT-01_V1_OVERVIEW", "TTHC-HT-01", "Đăng ký khai sinh", "Hồ sơ", "Luật Hộ tịch", 0.90);
            when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                    .thenReturn(List.of(match));
            when(aiModelClient.generateChatResponse(anyString(), anyString()))
                    .thenReturn("1. TÓM TẮT THỦ TỤC:\nThủ tục đăng ký khai sinh.\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nLuật Hộ tịch.");

            String secretCccd = "079123456789";
            String secretPhone = "0901234567";
            String rawQueryWithPii = "CCCD của tôi " + secretCccd + " SĐT " + secretPhone + " hỏi thủ tục khai sinh";

            ToolRegistry registry = new ToolRegistry(List.of(new LegalKnowledgeTool(ragQueryService)));
            CivicSupervisorAgent agent = new CivicSupervisorAgent(registry, ragQueryService, aiModelClient, new ObjectMapper(), null, null, null);
            AgentChatRequest req = AgentChatRequest.builder().message(rawQueryWithPii).wardName("Phường Rạch Giá").build();
            AgentExecutionContext ctx = new AgentExecutionContext(
                    AgentRole.CITIZEN, null, null, "127.0.0.1", null, req.getMessage(), null, null,
                    System.currentTimeMillis() + 15000L
            );
            agent.chat(req, ctx);

            List<String> allLogs = new java.util.ArrayList<>();
            ragAppender.list.forEach(e -> allLogs.add(e.getFormattedMessage()));
            agentAppender.list.forEach(e -> allLogs.add(e.getFormattedMessage()));

            String ragTimingLog = ragAppender.list.stream()
                    .map(ILoggingEvent::getFormattedMessage)
                    .filter(m -> m.contains("[RAG_TIMING]"))
                    .findFirst().orElse("");
            String agentTimingLog = agentAppender.list.stream()
                    .map(ILoggingEvent::getFormattedMessage)
                    .filter(m -> m.contains("[AGENT_TIMING]"))
                    .findFirst().orElse("");

            assertTrue(ragTimingLog.contains("queryLen=") && ragTimingLog.contains("queryHash="),
                    "[RAG_TIMING] must log length + hash, got: " + ragTimingLog);
            assertTrue(agentTimingLog.contains("queryLen=") && agentTimingLog.contains("queryHash="),
                    "[AGENT_TIMING] must log length + hash, got: " + agentTimingLog);
            for (String line : allLogs) {
                assertFalse(line.contains(secretCccd), "Log leaked CCCD: " + line);
                assertFalse(line.contains(secretPhone), "Log leaked phone: " + line);
                assertFalse(line.contains("CCCD của tôi"), "Log leaked raw query text: " + line);
            }
        } finally {
            ragLogger.detachAppender(ragAppender);
            agentLogger.detachAppender(agentAppender);
        }
    }

    @Test
    @DisplayName("Near-tie with top2 below thetaLower (0.42) must NOT trigger clarify")
    void nearTieWithSecondCandidateBelowThetaLower_shouldNotClarify() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch c1 = mockChunk("TTHC-CT-01_V27_OVERVIEW", "TTHC-CT-01", "Chứng thực bản sao", "Hướng dẫn chứng thực bản sao", "NĐ 23/2015/NĐ-CP", 0.45);
        LegalChunkMatch c2 = mockChunk("TTHC-HT-04_V27_OVERVIEW", "TTHC-HT-04", "Cấp bản sao Trích lục hộ tịch", "Hướng dẫn trích lục hộ tịch", "Luật Hộ tịch 2014", 0.39);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(c1, c2));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Thủ tục sao y giấy tờ cũ từ năm 1990").build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertFalse("NEEDS_CLARIFICATION_MULTI_CANDIDATE".equals(resp.getAbstentionReason()),
                "Must NOT flag multi-candidate near-tie when top2 < thetaLower (0.42)");
        assertFalse(resp.isHitlQueued(), "top1 in [0.42, 0.78) must show candidate buttons without HITL");
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Near-tie caused by identical chunk content across two procedure codes must NOT trigger clarify")
    void nearTieWithDuplicateContentAcrossProcedures_shouldNotClarify() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        String duplicateText = "Đang chờ xác minh tại An Giang. Chỉ dùng để tra cứu.";
        LegalChunkMatch c1 = mockChunk("TTHC-DC-01_V27_OVERVIEW", "TTHC-DC-01", "Đăng ký biến động đất đai", duplicateText, "Luật Đất đai", 0.65);
        LegalChunkMatch c2 = mockChunk("TTHC-XD-01_V27_OVERVIEW", "TTHC-XD-01", "Cấp phép xây dựng", duplicateText, "Luật Xây dựng", 0.64);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(c1, c2));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Xin hỏi quy định hồ sơ chờ xác minh tại địa phương").build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertFalse("NEEDS_CLARIFICATION_MULTI_CANDIDATE".equals(resp.getAbstentionReason()),
                "Identical chunk content across different procedures must NOT trigger fake near-tie");
    }

    @Test
    @DisplayName("Mid-confidence query in [thetaLower, theta) shows top-3 candidate buttons ('Mình chưa chắc...') WITHOUT queuing HITL")
    void midConfidenceQuery_shouldAcknowledgeCandidateAndOfferAlternativeChips() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch top1 = mockChunk("TTHC-HT-01_V27_OVERVIEW", "TTHC-HT-01", "Đăng ký khai sinh", "Thủ tục khai sinh cho trẻ", "Luật Hộ tịch", 0.65);
        LegalChunkMatch top2 = mockChunk("TTHC-HT-04_V27_OVERVIEW", "TTHC-HT-04", "Cấp bản sao Trích lục hộ tịch", "Trích lục hộ tịch", "Luật Hộ tịch", 0.50);
        LegalChunkMatch top3 = mockChunk("TTHC-HT-08_V27_OVERVIEW", "TTHC-HT-08", "Đăng ký lại khai sinh", "Đăng ký lại khai sinh", "Luật Hộ tịch", 0.45);
        LegalChunkMatch top4 = mockChunk("TTHC-HT-11_V27_OVERVIEW", "TTHC-HT-11", "Xác nhận tình trạng hôn nhân", "Xác nhận độc thân", "Luật Hộ tịch", 0.43);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(top1, top2, top3, top4));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Trẻ sinh ở nhà không có giấy chứng sinh bệnh viện xử lý sao?").wardName("Phường Rạch Giá").build(),
                "127.0.0.1"
        );

        assertTrue(resp.isAbstained());
        assertTrue(resp.isNeedsClarification());
        assertFalse(resp.isHitlQueued(), "Candidate zone [thetaLower, theta) must NOT write to HITL queue");
        assertTrue(resp.getAnswer().contains("Mình chưa chắc"), "Got: " + resp.getAnswer());
        assertTrue(resp.getAnswer().contains("Có phải bạn hỏi về Đăng ký khai sinh"), "Got: " + resp.getAnswer());
        assertNotNull(resp.getSuggestions());
        assertEquals(3, resp.getSuggestions().size(), "Should display strictly top-3 candidate procedure buttons");
        assertTrue(resp.getSuggestions().get(0).contains("Đăng ký khai sinh"));
        assertTrue(resp.getSuggestions().get(1).contains("Cấp bản sao Trích lục hộ tịch"));
        assertTrue(resp.getSuggestions().get(2).contains("Đăng ký lại khai sinh"));
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("RagThresholdConfig resolves per-model thresholds when configured and falls back to 0.78/0.42 by default")
    void ragThresholdConfig_resolvesPerModelThresholdsWithDefaultFallback() {
        RagThresholdConfig cfg = new RagThresholdConfig();
        RagThresholdConfig.ResolvedThresholds defaultResolved = cfg.resolve("bkai_pho_bert_ft_v1", 0.78, 0.42);
        assertEquals(0.78, defaultResolved.theta(), 1e-6);
        assertEquals(0.42, defaultResolved.thetaLower(), 1e-6);

        RagThresholdConfig.ModelThreshold phoThreshold = new RagThresholdConfig.ModelThreshold();
        phoThreshold.setTheta(0.52);
        phoThreshold.setThetaLower(0.48);
        cfg.getModelThresholds().put("bkai_pho_bert_ft_v1", phoThreshold);

        RagThresholdConfig.ResolvedThresholds phoResolved = cfg.resolve("bkai_pho_bert_ft_v1", 0.78, 0.42);
        assertEquals(0.52, phoResolved.theta(), 1e-6);
        assertEquals(0.48, phoResolved.thetaLower(), 1e-6);

        ReflectionTestUtils.setField(ragQueryService, "thresholdConfig", cfg);
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.getEmbeddingModelId()).thenReturn("bkai_pho_bert_ft_v1");
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(aiModelClient.generateChatResponse(anyString(), anyString())).thenReturn("Hướng dẫn đăng ký kết hôn tại UBND.");

        LegalChunkMatch c1 = mockChunk("TTHC-HT-02_V27_OVERVIEW", "TTHC-HT-02", "Đăng ký kết hôn", "Nam 20 nữ 18", "Luật HNGĐ", 0.60);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), eq("bkai_pho_bert_ft_v1"), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(c1));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Đăng ký kết hôn lần đầu cần chuẩn bị gì?").build(),
                "127.0.0.1"
        );

        assertFalse(resp.isAbstained(), "0.60 should PASS when model map configures theta=0.52");
        assertEquals(0.52, resp.getAppliedThreshold(), 1e-6);
    }

    @Test
    @DisplayName("RagScopeRouter redirects out-of-scope dev topics bypassing threshold without LLM calls or false blocking valid procedures")
    void scopeRouter_redirectsOutOfScopeTopicsWithoutFalseBlockingValidProcedures() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        // Even if retrieval returns high similarity (>= 0.78), scope router still redirects without checking threshold or calling LLM
        LegalChunkMatch highSim = mockChunk("TTHC-HT-02_V27_OVERVIEW", "TTHC-HT-02", "Đăng ký kết hôn", "Kết hôn", "Luật HNGĐ", 0.90);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(highSim));

        List<String> outOfScopeQueries = List.of(
                "Thủ tục nộp đơn ly hôn đơn phương và giành quyền nuôi con thực hiện tại đâu?",
                "Làm hộ chiếu phổ thông gắn chip lần đầu mất bao lâu?",
                "Thủ tục bấm biển số xe máy mới mua nộp ở đâu?",
                "Hồ sơ hưởng trợ cấp bảo hiểm thất nghiệp nộp ở đâu?",
                "Cách đăng ký mã số thuế thu nhập cá nhân trên eTax?",
                "Thủ tục xin giấy phép đăng ký hộ kinh doanh cá thể?",
                "Xin cấp Phiếu lý lịch tư pháp số 2 ở đâu?",
                "Tách thửa đất nông nghiệp diện tích 500m2 lên thổ cư nộp ở đâu?"
        );
        for (String q : outOfScopeQueries) {
            RagAskResponse resp = ragQueryService.askQuestion(RagAskRequest.builder().question(q).build(), "127.0.0.1");
            assertTrue(resp.isAbstained(), "Expected abstained redirect for: " + q);
            assertFalse(resp.isHitlQueued(), "Scope router redirect must NOT queue HITL: " + q);
            assertTrue(resp.getAbstentionReason() != null && resp.getAbstentionReason().startsWith("SCOPE_ROUTER_REDIRECT:"),
                    "Expected SCOPE_ROUTER_REDIRECT for: " + q);
        }
        verify(aiModelClient, never()).generateChatResponse(anyString(), anyString());

        // Must NOT block legitimate commune procedures mentioning overlapping words
        assertFalse(RagScopeRouter.route("Thủ tục ghi vào Sổ hộ tịch việc ly hôn của công dân Việt Nam tại nước ngoài").isPresent());
        assertFalse(RagScopeRouter.route("Thủ tục gia hạn tạm trú, cấp thị thực mới tại Bộ Ngoại giao").isPresent());
        assertFalse(RagScopeRouter.route("Chứng thực bản sao từ bản chính thẻ CCCD cần mang gì?").isPresent());
        assertFalse(RagScopeRouter.route("CCCD của tôi 079123456789 SĐT 0901234567 hỏi thủ tục khai sinh").isPresent());
    }

    @Test
    @DisplayName("LEGAL_BASIS retrieval activates on legal-basis intent and stays off for ordinary queries")
    void legalBasisRetrieval_activatesOnlyForLegalBasisIntent() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.getEmbeddingModelId()).thenReturn("bkai_pho_bert_ft_v1");
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(aiModelClient.generateChatResponse(anyString(), anyString())).thenReturn("Căn cứ Luật Hộ tịch 2014.");

        LegalChunkMatch legalChunk = mockChunk("TTHC-HT-01_V27_LEGAL_BASIS", "TTHC-HT-01", "Đăng ký khai sinh", "Luật Hộ tịch 2014", "Luật Hộ tịch 2014", 0.85);
        when(chunkRepository.findTopKSimilarChunksWithAclIncludingLegalBasis(anyString(), any(), anyBoolean(), any(), eq(true), anyInt()))
                .thenReturn(List.of(legalChunk));

        RagAskResponse legalResp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Căn cứ pháp lý chính quy định việc thực hiện Thủ tục đăng ký khai sinh là văn bản nào?").build(),
                "127.0.0.1"
        );
        assertFalse(legalResp.isAbstained());
        verify(chunkRepository, times(1))
                .findTopKSimilarChunksWithAclIncludingLegalBasis(anyString(), any(), anyBoolean(), any(), eq(true), anyInt());

        // Non-legal-basis query must NOT request includeLegalBasis=true
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(mockChunk("TTHC-HT-01_V27_OVERVIEW", "TTHC-HT-01", "Đăng ký khai sinh", "Hồ sơ gồm Giấy chứng sinh", "Luật Hộ tịch 2014", 0.85)));
        ragQueryService.askQuestion(
                RagAskRequest.builder().question("Đăng ký khai sinh cần mang theo giấy tờ gì?").build(),
                "127.0.0.1"
        );
        verify(chunkRepository, times(1))
                .findTopKSimilarChunksWithAclIncludingLegalBasis(anyString(), any(), anyBoolean(), any(), eq(true), anyInt());
    }

    @Test
    @DisplayName("Confusable pair with gap < 0.08 shows confirmation buttons; non-confusable or gap >= 0.08 answers directly")
    void confusablePairWithSmallGap_shouldConfirmInsteadOfDirectAnswer() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT THỦ TỤC:\nHướng dẫn chi tiết.\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nLuật hiện hành.");

        // 1. Confusable pair (TTHC-HT-03 vs TTHC-HT-13) with gap 0.04 < 0.08 -> confirmation buttons, no HITL
        LegalChunkMatch ht3 = mockChunk("TTHC-HT-03_V27", "TTHC-HT-03", "Đăng ký khai tử yếu tố nước ngoài", "Nội dung 1", "Luật Hộ tịch", 0.80);
        LegalChunkMatch ht13 = mockChunk("TTHC-HT-13_V27", "TTHC-HT-13", "Đăng ký khai tử trong nước", "Nội dung 2", "Luật Hộ tịch", 0.76);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(ht3, ht13));

        RagAskResponse confirmResp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Thủ tục đăng ký khai tử cần mang theo giấy tờ gì?").build(),
                "127.0.0.1"
        );
        assertTrue(confirmResp.isAbstained());
        assertTrue(confirmResp.isNeedsClarification());
        assertEquals("NEEDS_CONFIRMATION_CONFUSABLE_PAIR", confirmResp.getAbstentionReason());
        assertFalse(confirmResp.isHitlQueued());
        assertTrue(confirmResp.getAnswer().contains("Mình chưa chắc"));
        verify(aiModelClient, never()).generateChatResponse(anyString(), anyString());

        // 2. Non-confusable pair (TTHC-HT-01 vs TTHC-HT-04) even above thetaLower -> direct ANSWER with switch button
        LegalChunkMatch ht1 = mockChunk("TTHC-HT-01_V27", "TTHC-HT-01", "Đăng ký khai sinh", "Giấy chứng sinh", "Luật Hộ tịch", 0.84);
        LegalChunkMatch ht4 = mockChunk("TTHC-HT-04_V27", "TTHC-HT-04", "Cấp bản sao trích lục", "Trích lục", "Luật Hộ tịch", 0.55);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(ht1, ht4));

        RagAskResponse answerResp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Xin hỏi thủ tục đăng ký khai sinh cho bé mới chào đời").build(),
                "127.0.0.1"
        );
        assertFalse(answerResp.isAbstained());
        assertTrue(answerResp.getAnswer().startsWith("Mình hiểu bạn hỏi về Đăng ký khai sinh."));
        assertTrue(answerResp.getAlternativeProcedures().contains("Cấp bản sao trích lục"));
    }

    @Test
    @DisplayName("Expanded RagScopeRouter redirects VNeID/invoice/enforcement/real-estate notary without blocking commune queries")
    void expandedScopeRouter_shouldRedirectNewOutOfScopeTopicsWithoutBlockingValidCommuneQueries() {
        assertEquals("EID_VNEID", RagScopeRouter.route("Kích hoạt tài khoản định danh điện tử VNeID ở đâu?").map(RagScopeRouter.ScopeRouteResult::topicKey).orElse(null));
        assertEquals("TAX", RagScopeRouter.route("Đăng ký xuất hóa đơn điện tử từ máy tính tiền ở cơ quan thuế nào?").map(RagScopeRouter.ScopeRouteResult::topicKey).orElse(null));
        assertEquals("CIVIL_ENFORCEMENT", RagScopeRouter.route("Yêu cầu cơ quan thi hành án dân sự xác minh tài sản ở đâu?").map(RagScopeRouter.ScopeRouteResult::topicKey).orElse(null));
        assertEquals("NOTARY_REAL_ESTATE", RagScopeRouter.route("Công chứng hợp đồng chuyển nhượng đất và mua bán nhà ở tại xã được không?").map(RagScopeRouter.ScopeRouteResult::topicKey).orElse(null));
        assertEquals("INTELLECTUAL_PROPERTY", RagScopeRouter.route("Đăng ký bảo hộ nhãn hiệu logo thương hiệu độc quyền tại Cục Sở hữu trí tuệ nộp thế nào?").map(RagScopeRouter.ScopeRouteResult::topicKey).orElse(null));

        // Preserve legitimate commune procedures mentioning VNeID / di sản / sao y / hưu trí xã hội
        assertTrue(RagScopeRouter.route("Đăng ký khai sinh trực tuyến qua VNeID cần giấy tờ gì?").isEmpty());
        assertTrue(RagScopeRouter.route("Chứng thực văn bản phân chia di sản thừa kế ở UBND xã").isEmpty());
        assertTrue(RagScopeRouter.route("Chứng thực bản sao hợp đồng mua bán nhà từ bản chính").isEmpty());
        assertTrue(RagScopeRouter.route("Trợ cấp hưu trí xã hội cho người cao tuổi nộp hồ sơ ở đâu?").isEmpty());
    }

    @Test
    @DisplayName("HTRAP-30 trademark query must not match TTHC-BT-01 in RagHybridFallbackMatcher while preserving pension social allowance")
    void hybridFallbackMatcher_shouldNotMatchIntellectualPropertyToSocialPension_whileKeepingBt01() {
        AdminProcedureRepository mockProcRepo = mock(AdminProcedureRepository.class);
        LegalChunkRepository mockChunkRepo = mock(LegalChunkRepository.class);

        List<LegalChunkMatch> htrap30 = RagHybridFallbackMatcher.tryHybridProcedureKeywordMatch(
                "Đăng ký bảo hộ nhãn hiệu logo thương hiệu độc quyền tại Cục Sở hữu trí tuệ nộp thế nào?",
                mockProcRepo,
                mockChunkRepo,
                false,
                "AG_P_RACHGIA"
        );
        assertTrue(htrap30.isEmpty(), "HTRAP-30 must not trigger TTHC-BT-01 via substring 'huu tri'");
        verifyNoInteractions(mockProcRepo, mockChunkRepo);

        AdminProcedure bt01 = AdminProcedure.builder()
                .id(401L)
                .procedureCode("TTHC-BT-01")
                .procedureName("Thực hiện trợ cấp xã hội hằng tháng")
                .status("ACTIVE")
                .build();
        when(mockProcRepo.findByProcedureCode("TTHC-BT-01")).thenReturn(Optional.of(bt01));
        LegalChunk btChunk = LegalChunk.builder()
                .id(4001L)
                .procedure(bt01)
                .chunkCode("TTHC-BT-01_C1")
                .chunkType("OVERVIEW")
                .title("Trợ cấp xã hội hằng tháng")
                .content("Đối tượng hưởng trợ cấp hưu trí xã hội từ đủ 75 tuổi trở lên.")
                .legalReference("NĐ 335/2026/NĐ-CP")
                .status("ACTIVE")
                .visibilityScope("PUBLIC")
                .effectiveDate(java.time.LocalDate.of(2026, 1, 1))
                .build();
        when(mockChunkRepo.findScopedActiveChunksByProcedureId(eq(401L), eq(false), eq("AG_P_RACHGIA")))
                .thenReturn(List.of(btChunk));
        when(mockChunkRepo.findByProcedureId(401L)).thenReturn(List.of(btChunk));

        List<LegalChunkMatch> validBt = RagHybridFallbackMatcher.tryHybridProcedureKeywordMatch(
                "Thủ tục hưởng trợ cấp hưu trí xã hội cho bà 76 tuổi không có lương hưu",
                mockProcRepo,
                mockChunkRepo,
                false,
                "AG_P_RACHGIA"
        );
        assertFalse(validBt.isEmpty());
        assertEquals("TTHC-BT-01", validBt.get(0).getProcedureCode());
    }

    @Test
    @DisplayName("Grounded ANSWER starts with 'Mình hiểu bạn hỏi về <proc>' and lists up to 3 alternativeProcedures")
    void groundedAnswer_shouldPrefixUnderstoodProcedureAndIncludeAlternatives() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT THỦ TỤC:\nHồ sơ cần Giấy chứng sinh [TTHC-HT-01_V1].");

        LegalChunkMatch top1 = mockChunk("TTHC-HT-01_V1", "TTHC-HT-01", "Đăng ký khai sinh", "Giấy chứng sinh", "Luật Hộ tịch", 0.89);
        LegalChunkMatch alt1 = mockChunk("TTHC-CR-01_V1", "TTHC-CR-01", "Đăng ký thường trú", "Mẫu CT01", "Luật Cư trú", 0.40);
        LegalChunkMatch alt2 = mockChunk("TTHC-BT-01_V1", "TTHC-BT-01", "Trợ cấp xã hội", "Bảo trợ", "NĐ 20", 0.35);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(top1, alt1, alt2));

        RagAskResponse resp = ragQueryService.askQuestion(
                RagAskRequest.builder().question("Đăng ký khai sinh cho bé mới sinh cần gì?").build(),
                "127.0.0.1"
        );
        assertFalse(resp.isAbstained());
        assertTrue(resp.getAnswer().startsWith("Mình hiểu bạn hỏi về Đăng ký khai sinh."), "Got: " + resp.getAnswer());
        assertNotNull(resp.getAlternativeProcedures());
        assertEquals(2, resp.getAlternativeProcedures().size());
        assertFalse(resp.getAlternativeProcedures().contains("Đăng ký khai sinh"));
        assertTrue(resp.getAlternativeProcedures().contains("Đăng ký thường trú"));
    }

    private static LegalChunkMatch mockChunk(String chunkCode, String procCode, String procName, String content, String legalRef, double score) {
        return new LegalChunkMatch() {
            @Override public Long getId() { return 1L; }
            @Override public String getChunkCode() { return chunkCode; }
            @Override public String getChunkType() { return "LEGAL_BASIS"; }
            @Override public String getTitle() { return procName; }
            @Override public String getContent() { return content; }
            @Override public String getLegalReference() { return legalRef; }
            @Override public String getProcedureCode() { return procCode; }
            @Override public String getProcedureName() { return procName; }
            @Override public Double getSimilarityScore() { return score; }
        };
    }
}
