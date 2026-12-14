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
                .thenReturn("```json\n{\"openingId\":\"O1\",\"closingId\":\"C1\"}\n```")
                .thenReturn("{\"openingId\":\"O1\",\"closingId\":\"C1\"} thêm chữ dư")
                .thenReturn("{\"openingId\":\"O1\",\"closingId\":\"C1\",\"extra\":\"thừa\"}")
                .thenReturn("{\"openingId\":123,\"closingId\":\"C1\"}")
                .thenReturn("{\"openingId\":[\"mảng\"],\"closingId\":\"C1\"}")
                .thenReturn("{\"openingId\":\"O1\",\"openingId\":\"O2\",\"closingId\":\"C1\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        for (int i = 0; i < 7; i++) {
            ChatAnswerLayer.Result r = layer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 5000L);
            assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, r.mode(), "Case #" + i + " should be TEMPLATE_REJECTED");
            assertTrue(r.answer().contains("Lệ phí: chưa xác minh"));
        }
    }

    @Test
    void rejectsAllFreeProseOpeningClosingEvenWithoutDigitsOrUrls() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.generateWording(anyString(), anyString()))
                // 1) Clean free prose -> STILL REJECTED because grounded mode only permits approved preset IDs
                .thenReturn("{\"opening\":\"Mình đã tổng hợp thông tin đối chiếu cho thủ tục bạn hỏi nhé.\",\"closing\":\"Nếu cần xem thêm danh sách hồ sơ, bạn cứ hỏi mình nha.\"}")
                // 2) Administrative agency routing without digits -> REJECTED
                .thenReturn("{\"opening\":\"Hồ sơ chuyển sang Phòng Tài nguyên nhé.\",\"closing\":\"Cảm ơn.\"}")
                // 3) Free prose inventing numbers/codes -> REJECTED
                .thenReturn("{\"opening\":\"Lệ phí là 500.000 đồng.\",\"closing\":\"Chúc bạn thuận lợi.\"}")
                // 4) Non-numeric procedural claim -> REJECTED
                .thenReturn("{\"opening\":\"Bạn không cần nộp bản chính giấy tờ đâu nhé.\",\"closing\":\"Cảm ơn bạn.\"}")
                // 5) Foreign URL -> REJECTED
                .thenReturn("{\"opening\":\"Mời bạn xem chi tiết tại https://luat-gia.example.vn nhé.\",\"closing\":\"Cảm ơn.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        for (int i = 0; i < 5; i++) {
            ChatAnswerLayer.Result r = layer.composeGrounded(facts, "Câu cũ.", true, "Hỏi phí", 5000L);
            assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, r.mode(), "Free-prose case #" + i + " must reject");
            assertFalse(r.answer().contains("Phòng Tài nguyên"));
            assertFalse(r.answer().contains("500.000"));
            assertFalse(r.answer().contains("luat-gia.example.vn"));
            assertFalse(r.answer().contains("không cần nộp"));
        }
    }

    @Test
    void acceptsApprovedPresetIdsAndCapsTimeoutOnRemainingBudget() {
        ChatWordingClient client = mock(ChatWordingClient.class);
        when(client.isAvailable()).thenReturn(true);
        when(client.supportsPerCallTimeout()).thenReturn(true);
        when(client.generateWording(anyString(), anyString(), eq(2100L)))
                .thenReturn("{\"openingId\":\"O3\",\"closingId\":\"C4\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);
        ChatAnswerLayer.Result ok = layer.composeGrounded(facts, "Câu cũ.", true, "Lệ phí bao nhiêu?", 2100L);

        assertEquals(ChatAnswerLayer.RenderMode.LLM_PRESET, ok.mode());
        assertTrue(ok.answer().startsWith("Mình gửi bạn phần thông tin tổng hợp từ nguồn đã xác minh bên dưới nhé."));
        assertTrue(ok.answer().contains("Lệ phí: chưa xác minh"));
        assertTrue(ok.answer().contains("Chúc bạn chuẩn bị thông tin thuận lợi"));
        verify(client, times(1)).generateWording(anyString(), anyString(), eq(2100L));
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
                .thenReturn("{\"reply\":\"Thủ tục này nộp ở đâu cũng được ạ.\"}")
                // 6) Ordinary conversation claiming agency transfer without numbers -> TEMPLATE_REJECTED
                .thenReturn("{\"reply\":\"Hồ sơ chuyển sang Phòng Tài nguyên xử lý nhé.\"}");

        ChatAnswerLayer layer = new ChatAnswerLayer(client, new ObjectMapper(), true);

        ChatAnswerLayer.Result presetOk = layer.composeGrounded(facts, "legacy", true, "Lệ phí?", 5000L);
        assertEquals(ChatAnswerLayer.RenderMode.LLM_PRESET, presetOk.mode());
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

        ChatAnswerLayer.Result ordinaryAgency = layer.answerOrdinaryConversation("Hồ sơ này xử lý thế nào?");
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE_REJECTED, ordinaryAgency.mode());
    }
}
