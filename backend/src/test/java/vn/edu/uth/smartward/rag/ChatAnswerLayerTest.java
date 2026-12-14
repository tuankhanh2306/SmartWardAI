package vn.edu.uth.smartward.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.ai.DeterministicMockAiClient;
import vn.edu.uth.smartward.ai.GeminiAiClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class ChatAnswerLayerTest {
    private final VerifiedAnswerFacts facts = new VerifiedAnswerFacts(
            "Đăng ký khai sinh", "TTHC-HT-01", "Giấy chứng sinh", "chưa xác minh",
            "03 ngày làm việc", "UBND Phường Long Xuyên — Đường Trần Hưng Đạo", "Luật Hộ tịch 2014",
            List.of("HT01_CONDITIONS"));

    @Test
    void disabledFlagReturnsLegacyAnswerWithoutCallingClient() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), false);

        ChatAnswerLayer.Result result = layer.composeGrounded(facts, "Câu trả lời hiện tại.", true, "Lệ phí bao nhiêu?");

        assertFalse(layer.isEnabled());
        assertEquals(ChatAnswerLayer.RenderMode.LEGACY, result.mode());
        assertEquals("Câu trả lời hiện tại.", result.answer());
        verifyNoInteractions(client);
    }

    @Test
    void rejectsMalformedSchemaExtraKeysTrailingTextNonStringsAndMarkdown() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                .thenReturn("không phải JSON")
                .thenReturn("```json\n{\"opening\":\"Chào bạn.\",\"closing\":\"Cảm ơn.\"}\n```")
                .thenReturn("{\"opening\":\"Chào bạn.\",\"closing\":\"Cảm ơn.\"} thêm chữ dư")
                .thenReturn("{\"opening\":\"Chào bạn.\",\"closing\":\"Cảm ơn.\",\"extra\":\"thừa\"}")
                .thenReturn("{\"opening\":123,\"closing\":\"Cảm ơn.\"}")
                .thenReturn("{\"opening\":[\"mảng\"],\"closing\":\"Cảm ơn.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        for (int i = 0; i < 6; i++) {
            ChatAnswerLayer.Result r = layer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 5000L);
            assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, r.mode(), "Case #" + i + " should be TEMPLATE_REJECTED");
            assertTrue(r.answer().contains("Lệ phí: chưa xác minh"));
        }
    }

    @Test
    void rejectsNumbersSpelledOutNumbersWrongFieldUsageForeignUrlsAndUnverifiedProceduralClaims() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                // 1) Invented fee
                .thenReturn("{\"opening\":\"Lệ phí là 500.000 đồng.\",\"closing\":\"Chúc bạn thuận lợi.\"}")
                // 2) Valid number from another field reused in wrong sense
                .thenReturn("{\"opening\":\"Lệ phí chỉ mất 03 ngày là xong nhé.\",\"closing\":\"Cảm ơn bạn.\"}")
                // 3) Vietnamese spelled-out number
                .thenReturn("{\"opening\":\"Thời gian xử lý khoảng ba ngày làm việc nha.\",\"closing\":\"Cảm ơn bạn.\"}")
                // 4) Non-numeric procedural claim ("không cần nộp...")
                .thenReturn("{\"opening\":\"Bạn không cần nộp bản chính giấy tờ đâu nhé.\",\"closing\":\"Cảm ơn bạn.\"}")
                // 5) Foreign URL
                .thenReturn("{\"opening\":\"Mời bạn xem chi tiết tại https://luat-gia.example.vn nhé.\",\"closing\":\"Cảm ơn.\"}")
                // 6) Invented decree/code
                .thenReturn("{\"opening\":\"Áp dụng mã 1.999999 theo Nghị định 999/2026/NĐ-CP.\",\"closing\":\"Cảm ơn.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        for (int i = 0; i < 6; i++) {
            ChatAnswerLayer.Result r = layer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 5000L);
            assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, r.mode(), "Policy case #" + i + " must reject");
            assertFalse(r.answer().contains("500.000"));
            assertFalse(r.answer().contains("luat-gia.example.vn"));
            assertFalse(r.answer().contains("không cần nộp"));
            assertFalse(r.answer().contains("1.999999"));
        }
    }

    @Test
    void acceptsCleanFramingAndSeparatesLlmFromFallbacks() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                .thenReturn("{\"opening\":\"Mình đã tổng hợp thông tin đối chiếu cho thủ tục bạn hỏi nhé.\",\"closing\":\"Nếu cần xem thêm danh sách hồ sơ, bạn cứ hỏi mình nha.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        ChatAnswerLayer.Result ok = layer.composeGrounded(facts, "Câu cũ.", true, "Lệ phí bao nhiêu?", 5000L);

        assertEquals(ChatAnswerLayer.RenderMode.LLM, ok.mode());
        assertTrue(ok.answer().startsWith("Mình đã tổng hợp thông tin đối chiếu"));
        assertTrue(ok.answer().contains("Lệ phí: chưa xác minh"));
        assertTrue(ok.answer().contains("Nếu cần xem thêm danh sách hồ sơ"));
    }

    @Test
    void handlesMissingKey429503TimeoutBudgetExhaustionAndAdapterRejectsSidecar() {
        // Adapter rejects DeterministicMockAiClient & empty GeminiAiClient
        ChatAnswerLayer mockAdapter = new ChatAnswerLayer(new DeterministicMockAiClient(), new ObjectMapper(), true);
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER,
                mockAdapter.composeGrounded(facts, "Câu cũ.", true).mode());

        GeminiAiClient emptyGemini = new GeminiAiClient(new ObjectMapper());
        ChatAnswerLayer emptyGeminiAdapter = new ChatAnswerLayer(emptyGemini, new ObjectMapper(), true);
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER,
                emptyGeminiAdapter.composeGrounded(facts, "Câu cũ.", true).mode());

        // Dedicated GeminiChatWordingClient with placeholder key reports unavailable
        GeminiChatWordingClient placeholderClient = new GeminiChatWordingClient(
                new ObjectMapper(), "mock-key-for-local-testing", "gemini-3.5-flash-lite", 8000L, -1);
        assertFalse(placeholderClient.isAvailable());
        assertEquals(GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE, placeholderClient.generateWording("sys", "user"));

        // Budget exhausted stops before calling provider
        ChatWordingClient budgetClient = mock(ChatWordingClient.class);
        when(budgetClient.isAvailable()).thenReturn(true);
        ChatAnswerLayer tightLayer = new ChatAnswerLayer(budgetClient, new ObjectMapper(), true, 1500L);
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER,
                tightLayer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 800L).mode());
        verify(budgetClient, never()).generateWording(anyString(), anyString());

        // Provider notices / runtime exceptions map cleanly to FALLBACK_PROVIDER
        when(budgetClient.generateWording(anyString(), anyString()))
                .thenReturn(GeminiAiClient.RATE_LIMIT_NOTICE)
                .thenReturn(GeminiAiClient.SERVICE_UNAVAILABLE_NOTICE)
                .thenReturn(GeminiAiClient.NETWORK_ERROR_NOTICE)
                .thenThrow(new RuntimeException("Socket timeout CCCD 089092003456"));
        for (int i = 0; i < 4; i++) {
            ChatAnswerLayer.Result r = tightLayer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 5000L);
            assertEquals(ChatAnswerLayer.RenderMode.FALLBACK_PROVIDER, r.mode());
            assertTrue(r.answer().contains("Lệ phí: chưa xác minh"));
        }
    }

    @Test
    void permitsOnlyTokensAlreadyPresentInVerifiedFactsHelper() {
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Thời hạn: 13 ngày", "Thời hạn: 3 ngày"));
        assertFalse(ChatAnswerLayer.hasUnverifiedNumericFact("Thời hạn là 3 ngày.", "Thời hạn: 3 ngày"));
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Mã TTHC-HT-99.", "Mã TTHC-HT-01"));
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Theo Nghị định 123/2015/NĐ-CP.", "Căn cứ: chưa xác minh"));
    }

    @Test
    void ordinaryConversationUsesSeparatePromptRedactsPiiAndRejectsNumbers() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                .thenReturn("{\"reply\":\"Mình luôn sẵn sàng hỗ trợ bạn tra cứu thủ tục hành chính.\"}")
                .thenReturn("{\"reply\":\"Thủ tục này phí một trăm nghìn đồng nhé.\"}");
        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);

        ChatAnswerLayer.Result ok = layer.answerOrdinaryConversation(
                "Tôi tên là Nguyễn Văn A, CCCD 012345678901, hôm nay sao rồi?");
        assertEquals(ChatAnswerLayer.RenderMode.LLM, ok.mode());

        ChatAnswerLayer.Result rejectedSpelledNumber = layer.answerOrdinaryConversation("Chào bạn, hôm nay thế nào?");
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, rejectedSpelledNumber.mode());
        assertNull(rejectedSpelledNumber.answer());
    }

    @Test
    void r2_04ApprovedPresetsAndSemanticClaimsGuardRejectAnyWardOrExemptionHallucination() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                // 1) Valid approved preset pair O2/C2
                .thenReturn("{\"openingId\":\"O2\",\"closingId\":\"C2\"}")
                // 2) Unknown preset ID -> TEMPLATE_REJECTED
                .thenReturn("{\"openingId\":\"O99\",\"closingId\":\"C1\"}")
                // 3) Free text claiming any-ward jurisdiction (no digits/URLs!) -> TEMPLATE_REJECTED
                .thenReturn("{\"opening\":\"Bạn được nộp hồ sơ ở bất kỳ phường nào.\",\"closing\":\"Cảm ơn.\"}")
                // 4) Free text claiming negative exemption -> TEMPLATE_REJECTED
                .thenReturn("{\"opening\":\"Hồ sơ này không phải nộp bản chính đâu nhé.\",\"closing\":\"Cảm ơn.\"}")
                // 5) Ordinary conversation claiming exemption -> TEMPLATE_REJECTED
                .thenReturn("{\"reply\":\"Thủ tục này nộp ở đâu cũng được ạ.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);

        ChatAnswerLayer.Result presetOk = layer.composeGrounded(facts, "legacy", true, "Lệ phí?", 5000L);
        assertEquals(ChatAnswerLayer.RenderMode.LLM, presetOk.mode());
        assertTrue(presetOk.answer().startsWith("Dưới đây là các thông tin đã được đối chiếu"));

        ChatAnswerLayer.Result unknownId = layer.composeGrounded(facts, "legacy", true, "Lệ phí?", 5000L);
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, unknownId.mode());

        ChatAnswerLayer.Result anyWardClaim = layer.composeGrounded(facts, "legacy", true, "Lệ phí?", 5000L);
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, anyWardClaim.mode());
        assertFalse(anyWardClaim.answer().contains("bất kỳ phường nào"));

        ChatAnswerLayer.Result negativeExemption = layer.composeGrounded(facts, "legacy", true, "Hồ sơ?", 5000L);
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, negativeExemption.mode());
        assertFalse(negativeExemption.answer().contains("không phải nộp"));

        ChatAnswerLayer.Result ordinaryClaim = layer.answerOrdinaryConversation("Nộp ở phường khác được không?");
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, ordinaryClaim.mode());
    }
}
