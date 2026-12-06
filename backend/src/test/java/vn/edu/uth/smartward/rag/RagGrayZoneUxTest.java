package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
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
        assertFalse(resp.isHitlQueued(), "Near-tie ambiguous query must NOT write to HITL queue");
        assertNotNull(resp.getSuggestions());
        assertTrue(resp.getSuggestions().size() >= 4 && resp.getSuggestions().size() <= 6);
        assertTrue(resp.getAnswer().contains("Chứng thực bản sao từ bản chính"));
        assertTrue(resp.getAnswer().contains("Cấp bản sao Trích lục hộ tịch"));
        assertNoTechnicalJargonForCitizen(resp.getAnswer());
        verify(hitlRepository, never()).save(any());
    }

    @Test
    @DisplayName("Meaningful clear query with low score in [0.42, 0.78) queues HITL once with honest, jargon-free citizen message")
    void meaningfulLowScoreQuery_shouldQueueHitlHonestlyWithoutJargon() {
        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1]");

        LegalChunkMatch match = mockChunk("TTHC-HT-12_V27_LEGAL_BASIS", "TTHC-HT-12", "Cải chính hộ tịch", "Chi tiết điều khoản", "Luật Hộ tịch 2014", 0.58);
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
        assertTrue(resp.isHitlQueued(), "Meaningful low-score query should enter HITL queue");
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
