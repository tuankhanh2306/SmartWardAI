package vn.edu.uth.smartward.rag;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.ChatDecision;
import vn.edu.uth.smartward.rag.dto.HitlRecordStatus;
import vn.edu.uth.smartward.rag.dto.RagAskRequest;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RagDisplayContractSemanticsTest {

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
        ReflectionTestUtils.setField(ragQueryService, "defaultThreshold", 0.78);
        ReflectionTestUtils.setField(ragQueryService, "defaultThetaLower", 0.42);
        ReflectionTestUtils.setField(ragQueryService, "defaultTopK", 3);
        ReflectionTestUtils.setField(ragQueryService, "hitlRepository", hitlRepository);

        lenient().when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        lenient().when(redisRateLimiter.isAllowed(anyString(), any(), any())).thenReturn(true);
        lenient().when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.empty());
        lenient().when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[768]);
        lenient().when(aiModelClient.toPgVectorString(any())).thenReturn("[0.1,0.2]");
    }

    @Test
    void belowFloorHitl_whenDuplicateIdempotencyKey_returnsUnconfirmedAndNeutralText() {
        stubBelowFloorCandidate();
        when(hitlRepository.existsByQueryIgnoreCase(anyString())).thenReturn(false);

        RagAskRequest firstReq = RagAskRequest.builder()
                .question("Phường còn bao nhiêu phản ánh chưa xử lý?")
                .idempotencyKey("idem-001")
                .build();
        RagAskResponse firstResp = ragQueryService.askQuestion(firstReq, "127.0.0.1");

        assertTrue(firstResp.isHitlQueued());
        assertFalse(firstResp.isCached());
        assertEquals(HitlRecordStatus.RECORDED, firstResp.getDisplay().getHitlRecordStatus());
        assertEquals(firstResp.getAnswer(), firstResp.getDisplay().getDisplayText());

        RagAskRequest dupReq = RagAskRequest.builder()
                .question("Phường còn bao nhiêu phản ánh chưa xử lý?")
                .idempotencyKey("idem-001")
                .build();
        RagAskResponse dupResp = ragQueryService.askQuestion(dupReq, "127.0.0.1");

        assertTrue(dupResp.isHitlQueued());
        assertFalse(dupResp.isCached());
        assertEquals(ChatDecision.HITL, dupResp.getDisplay().getRawDecision());
        assertEquals(HitlRecordStatus.UNCONFIRMED, dupResp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, dupResp.getDisplay().getDisplayText());
        assertFalse(dupResp.getDisplay().getDisplayText().toLowerCase().contains("đã được ghi nhận"));
        verify(hitlRepository, times(1)).save(any(HitlGrayZoneItem.class));
    }

    @Test
    void belowFloorHitl_whenDuplicateInDb_returnsUnconfirmedAndNeutralText() {
        stubBelowFloorCandidate();
        when(hitlRepository.existsByQueryIgnoreCase(anyString())).thenReturn(true);

        RagAskRequest req = RagAskRequest.builder()
                .question("Phường còn bao nhiêu phản ánh chưa xử lý?")
                .build();
        RagAskResponse resp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertTrue(resp.isHitlQueued());
        assertFalse(resp.isCached());
        assertEquals(HitlRecordStatus.UNCONFIRMED, resp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, resp.getDisplay().getDisplayText());
        verify(hitlRepository, never()).save(any(HitlGrayZoneItem.class));
    }

    @Test
    void belowFloorHitl_whenInMemoryFallbackQueue_returnsUnconfirmedAndNeutralText() {
        ReflectionTestUtils.setField(ragQueryService, "hitlRepository", null);
        stubBelowFloorCandidate();

        RagAskRequest req = RagAskRequest.builder()
                .question("Câu hỏi chỉ lưu ở hàng đợi trong bộ nhớ?")
                .build();
        RagAskResponse resp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertTrue(resp.isHitlQueued());
        assertFalse(resp.isCached());
        assertEquals(ChatDecision.HITL, resp.getDisplay().getRawDecision());
        assertEquals(HitlRecordStatus.UNCONFIRMED, resp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, resp.getDisplay().getDisplayText());
    }

    @Test
    void belowFloorHitl_whenServedFromRedisCache_returnsCachedPreviouslyAndNeutralText() {
        RagAskResponse cached = RagAskResponse.builder()
                .answer("Câu hỏi đã được ghi nhận để cán bộ bổ sung.")
                .abstained(true)
                .needsClarification(false)
                .hitlQueued(true)
                .cached(false)
                .suggestions(List.of("Đăng ký khai sinh"))
                .citations(List.of())
                .build();
        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.of(cached));

        RagAskRequest req = RagAskRequest.builder()
                .question("Phường còn bao nhiêu phản ánh chưa xử lý?")
                .build();
        RagAskResponse resp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertTrue(resp.isCached());
        assertTrue(resp.isHitlQueued());
        assertEquals(ChatDecision.HITL, resp.getDisplay().getRawDecision());
        assertEquals(HitlRecordStatus.CACHED_PREVIOUSLY, resp.getDisplay().getHitlRecordStatus());
        assertEquals(ChatDisplayContractMapper.CACHED_HITL_NEUTRAL_DISPLAY_TEXT, resp.getDisplay().getDisplayText());
        assertFalse(resp.getDisplay().getDisplayText().toLowerCase().contains("đã được ghi nhận"));
    }

    @Test
    void groundedAnswerWithCitations_whenGeneratedByLlm_marksLlmGeneratedAndPreservesOnCacheHit() {
        LegalChunkMatch match = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L,
                "KS-01-DK_OVERVIEW",
                "OVERVIEW",
                "Thủ tục đăng ký khai sinh",
                "1. TÓM TẮT THỦ TỤC: Miễn lệ phí, giải quyết trong ngày.",
                "Điều 15 Luật Hộ tịch",
                "TTHC-HT-01",
                "Thủ tục đăng ký khai sinh",
                0.89
        );
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh được giải quyết trong ngày và miễn lệ phí.");

        RagAskRequest req = RagAskRequest.builder()
                .question("Làm khai sinh mất bao lâu?")
                .build();
        RagAskResponse freshResp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertFalse(freshResp.isAbstained());
        assertFalse(freshResp.getCitations().isEmpty());
        assertEquals(ChatDecision.ANSWER, freshResp.getDisplay().getRawDecision());
        assertTrue(freshResp.getDisplay().isShowCitations());
        assertEquals(ChatAnswerOrigin.LLM_GENERATED, freshResp.getDisplay().getAnswerOrigin());
        assertEquals(HitlRecordStatus.NOT_RECORDED, freshResp.getDisplay().getHitlRecordStatus());

        when(queryCacheService.getCachedResponse(anyString(), eq(RagAskResponse.class))).thenReturn(Optional.of(freshResp));
        RagAskResponse cachedReplay = ragQueryService.askQuestion(req, "127.0.0.1");

        assertTrue(cachedReplay.isCached());
        assertEquals(ChatAnswerOrigin.LLM_GENERATED, cachedReplay.getDisplay().getAnswerOrigin());
    }

    @Test
    void groundedAnswerWithCitations_whenTemplateDelegatedClientUsed_marksTemplateVerified() {
        LegalChunkMatch match = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L,
                "KS-01-DK_OVERVIEW",
                "OVERVIEW",
                "Thủ tục đăng ký khai sinh",
                "1. TÓM TẮT THỦ TỤC: Miễn lệ phí, giải quyết trong ngày.",
                "Điều 15 Luật Hộ tịch",
                "TTHC-HT-01",
                "Thủ tục đăng ký khai sinh",
                0.89
        );
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));
        when(aiModelClient.isDeterministicTemplateChat()).thenReturn(true);
        when(aiModelClient.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT THỦ TỤC: [KS-01-DK_OVERVIEW] Giải quyết trong ngày.");

        RagAskRequest req = RagAskRequest.builder()
                .question("Làm khai sinh mất bao lâu?")
                .build();
        RagAskResponse resp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertFalse(resp.isAbstained());
        assertFalse(resp.getCitations().isEmpty());
        assertEquals(ChatDecision.ANSWER, resp.getDisplay().getRawDecision());
        assertTrue(resp.getDisplay().isShowCitations());
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, resp.getDisplay().getAnswerOrigin());
    }

    @Test
    void groundedAnswerWithCitations_whenLlmFailsToStructuredFallback_marksTemplateVerified() {
        LegalChunkMatch match = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L,
                "KS-01-DK_OVERVIEW",
                "OVERVIEW",
                "Thủ tục đăng ký khai sinh",
                "1. TÓM TẮT THỦ TỤC: Miễn lệ phí, giải quyết trong ngày.",
                "Điều 15 Luật Hộ tịch",
                "TTHC-HT-01",
                "Thủ tục đăng ký khai sinh",
                0.89
        );
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(match));
        when(aiModelClient.generateChatResponse(anyString(), anyString())).thenReturn(null);

        RagAskRequest req = RagAskRequest.builder()
                .question("Làm khai sinh mất bao lâu?")
                .build();
        RagAskResponse resp = ragQueryService.askQuestion(req, "127.0.0.1");

        assertFalse(resp.isAbstained());
        assertEquals(ChatDecision.ANSWER, resp.getDisplay().getRawDecision());
        assertEquals(ChatAnswerOrigin.TEMPLATE_VERIFIED, resp.getDisplay().getAnswerOrigin());
    }

    private void stubBelowFloorCandidate() {
        LegalChunkMatch belowFloor = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                99L,
                "TTHC-HT-08_V27_OVERVIEW",
                "OVERVIEW",
                "Thủ tục hộ tịch khác",
                "Nội dung mẫu",
                "Luật Hộ tịch",
                "TTHC-HT-08",
                "Thủ tục hộ tịch khác",
                0.31
        );
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), any(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(belowFloor));
    }
}
