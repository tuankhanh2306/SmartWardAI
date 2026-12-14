package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * FIX-05 Privacy audit verifying ChatAnswerLayer redacts labeled names, phone numbers,
 * CCCD/CMND numbers, and email addresses BEFORE sending prompts to ChatWordingClient.
 */
class ChatPrivacyAuditTest {

    private static final String FAKE_NAME = "Nguyễn Văn Thử";
    private static final String FAKE_CCCD = "089092003456";
    private static final String FAKE_PHONE = "0859120166";
    private static final String FAKE_EMAIL = "khanh.test@example.com";

    @Test
    void redactsAllSyntheticPiiBeforeSendingOrdinaryPromptToExternalWordingClient() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                .thenReturn("{\"reply\":\"Mình sẵn sàng hỗ trợ bạn tra cứu thông tin tại phường.\"}");
        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);

        String dirtyPrompt = "Tôi tên là " + FAKE_NAME
                + ", CCCD " + FAKE_CCCD
                + ", SĐT " + FAKE_PHONE
                + ", email " + FAKE_EMAIL
                + ", hôm nay thời tiết sao nhỉ?";
        layer.answerOrdinaryConversation(dirtyPrompt);

        ArgumentCaptor<String> userCaptor = ArgumentCaptor.forClass(String.class);
        verify(client).generateWording(anyString(), userCaptor.capture());
        String outbound = userCaptor.getValue();

        assertFalse(outbound.contains(FAKE_NAME), "Must redact labeled citizen name");
        assertFalse(outbound.contains(FAKE_CCCD), "Must redact 12-digit CCCD");
        assertFalse(outbound.contains(FAKE_PHONE), "Must redact phone number");
        assertFalse(outbound.contains(FAKE_EMAIL), "Must redact email address");
        assertTrue(outbound.contains("[ĐÃ ẨN HỌ TÊN]"));
        assertTrue(outbound.contains("[ĐÃ ẨN SỐ GIẤY TỜ]"));
        assertTrue(outbound.contains("[ĐÃ ẨN SĐT]"));
        assertTrue(outbound.contains("[ĐÃ ẨN EMAIL]"));
    }

    @Test
    void redactsSyntheticPiiInsideGroundedPromptBlockBeforeSendingToWordingClient() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                .thenReturn("{\"opening\":\"Dưới đây là thông tin thủ tục.\",\"closing\":\"Bạn có thể xem chi tiết ở trên.\"}");
        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);

        VerifiedAnswerFacts dirtyFacts = new VerifiedAnswerFacts(
                "Đăng ký khai sinh",
                "TTHC-HT-01",
                "Họ và tên: " + FAKE_NAME + ", CCCD " + FAKE_CCCD + ", SĐT " + FAKE_PHONE + ", email " + FAKE_EMAIL,
                "Miễn lệ phí (0đ)",
                "Trong ngày làm việc",
                "UBND Phường Long Xuyên",
                "Luật Hộ tịch",
                List.of("TTHC-HT-01_C1")
        );

        layer.composeGrounded(dirtyFacts, "legacy", true, "Hỏi hồ sơ", 5000L);

        ArgumentCaptor<String> userCaptor = ArgumentCaptor.forClass(String.class);
        verify(client).generateWording(anyString(), userCaptor.capture());
        String outbound = userCaptor.getValue();

        assertFalse(outbound.contains(FAKE_NAME));
        assertFalse(outbound.contains(FAKE_CCCD));
        assertFalse(outbound.contains(FAKE_PHONE));
        assertFalse(outbound.contains(FAKE_EMAIL));
    }

    @Test
    void ragQueryServiceNeverLeaksSyntheticPiiUnderFlagOffOrFlagOnWithDeterministicSidecar() {
        LegalChunkRepository chunkRepository = mock(LegalChunkRepository.class);
        AdminProcedureRepository procedureRepository = mock(AdminProcedureRepository.class);
        vn.edu.uth.smartward.ai.SidecarAiModelClient deterministicSidecar =
                mock(vn.edu.uth.smartward.ai.SidecarAiModelClient.class);
        vn.edu.uth.smartward.common.QueryCacheService queryCacheService =
                mock(vn.edu.uth.smartward.common.QueryCacheService.class);
        vn.edu.uth.smartward.common.RedisRateLimiter redisRateLimiter =
                mock(vn.edu.uth.smartward.common.RedisRateLimiter.class);
        ChatWordingClient wordingClient = mock(ChatWordingClient.class);

        when(redisRateLimiter.isAllowed(anyString())).thenReturn(true);
        when(redisRateLimiter.isAllowed(any(), any(), any())).thenReturn(true);
        when(deterministicSidecar.isDeterministicTemplateChat()).thenReturn(true);
        when(deterministicSidecar.getEmbeddingModelId()).thenReturn("gemini-embedding-001");
        when(deterministicSidecar.generateEmbedding(anyString())).thenReturn(new float[] { 0.1f, 0.2f, 0.3f });
        when(deterministicSidecar.toPgVectorString(any())).thenReturn("[0.1,0.2,0.3]");
        when(deterministicSidecar.generateChatResponse(anyString(), anyString()))
                .thenReturn("1. TÓM TẮT:\n[TTHC-HT-01_DOCS] Cần tờ khai.\n5. CĂN CỨ:\n[TTHC-HT-01_DOCS]");

        LegalChunkMatch docChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L, "TTHC-HT-01_DOCS", "REQUIRED_DOCUMENTS", "Thành phần hồ sơ",
                "Họ và tên: " + FAKE_NAME + ", CCCD " + FAKE_CCCD + ", SĐT " + FAKE_PHONE + ", email " + FAKE_EMAIL,
                "Luật Hộ tịch 2014", "TTHC-HT-01", "Đăng ký khai sinh", 0.91);
        when(chunkRepository.findTopKSimilarChunksWithAcl(anyString(), anyString(), anyBoolean(), any(), anyInt()))
                .thenReturn(List.of(docChunk));
        when(chunkRepository.findTopKFullTextChunksWithAclIncludingLegalBasis(anyString(), anyBoolean(), any(), anyBoolean(), anyInt()))
                .thenReturn(List.of(docChunk));
        when(procedureRepository.findByProcedureCode("TTHC-HT-01")).thenReturn(java.util.Optional.of(
                AdminProcedure.builder()
                        .procedureCode("TTHC-HT-01")
                        .procedureName("Đăng ký khai sinh")
                        .status("ACTIVE")
                        .currentVersionId(1L)
                        .fee("Miễn lệ phí")
                        .processingTime("Trong ngày làm việc")
                        .build()
        ));
        when(queryCacheService.buildCacheKey(anyString(), any(), any(), any()))
                .thenAnswer(inv -> inv.getArgument(0) + "::" + inv.getArgument(1));
        when(queryCacheService.getCachedResponse(anyString(), eq(vn.edu.uth.smartward.rag.dto.RagAskResponse.class)))
                .thenReturn(java.util.Optional.empty());

        when(wordingClient.isAvailable()).thenReturn(true);
        when(wordingClient.generateWording(anyString(), anyString()))
                .thenReturn("{\"openingId\":\"O1\",\"closingId\":\"C1\"}");

        RagQueryService service = new RagQueryService(chunkRepository, deterministicSidecar, queryCacheService, redisRateLimiter);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "procedureRepository", procedureRepository);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "defaultThreshold", 0.78);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "defaultThetaLower", 0.42);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "defaultTopK", 3);

        vn.edu.uth.smartward.rag.dto.RagAskRequest req = vn.edu.uth.smartward.rag.dto.RagAskRequest.builder()
                .question("Tôi tên là " + FAKE_NAME + ", CCCD " + FAKE_CCCD + ", SĐT " + FAKE_PHONE
                        + ", email " + FAKE_EMAIL + ", đăng ký khai sinh cần gì?")
                .wardCode("AG_P_LONGXUYEN")
                .build();

        // Flag OFF: zero calls to ChatWordingClient
        service.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), false));
        service.askQuestion(req, "127.0.0.1");
        verifyNoInteractions(wordingClient);

        // Flag ON: ChatWordingClient receives ONLY redacted prompt with zero raw synthetic PII
        service.setChatAnswerLayer(new ChatAnswerLayer(wordingClient, new ObjectMapper(), true));
        service.askQuestion(req, "127.0.0.1");

        ArgumentCaptor<String> userCaptor = ArgumentCaptor.forClass(String.class);
        verify(wordingClient, times(1)).generateWording(anyString(), userCaptor.capture());
        String outbound = userCaptor.getValue();
        assertFalse(outbound.contains(FAKE_NAME), "Must redact labeled name before external wording call");
        assertFalse(outbound.contains(FAKE_CCCD), "Must redact CCCD before external wording call");
        assertFalse(outbound.contains(FAKE_PHONE), "Must redact phone before external wording call");
        assertFalse(outbound.contains(FAKE_EMAIL), "Must redact email before external wording call");
        // Verify QueryCacheService.buildCacheKey hashes without leaking raw PII
        vn.edu.uth.smartward.common.QueryCacheService realHasher =
                new vn.edu.uth.smartward.common.QueryCacheService(null, new ObjectMapper());
        String key = realHasher.buildCacheKey(req.getQuestion(), "AG_P_LONGXUYEN", "CITIZEN", "LEGACY");
        assertFalse(key.contains(FAKE_NAME));
        assertFalse(key.contains(FAKE_CCCD));
        assertFalse(key.contains(FAKE_PHONE));
        assertFalse(key.contains(FAKE_EMAIL));
    }
}
