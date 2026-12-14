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
            "chưa xác minh", "UBND Phường Long Xuyên — Đường Trần Hưng Đạo", "chưa xác minh",
            List.of("HT01_CONDITIONS"));

    @Test
    void disabledFlagReturnsLegacyAnswerWithoutCallingModel() {
        AiModelClient model = mock(AiModelClient.class);
        ChatAnswerLayer layer = new ChatAnswerLayer(model, new ObjectMapper(), false);

        ChatAnswerLayer.Result result = layer.composeGrounded(facts, "Câu trả lời hiện tại.", true, "Lệ phí bao nhiêu?");

        assertFalse(layer.isEnabled());
        assertEquals(ChatAnswerLayer.RenderMode.LEGACY, result.mode());
        assertEquals("Câu trả lời hiện tại.", result.answer());
        verifyNoInteractions(model);
    }

    @Test
    void rejectsInventedFeeCodeDeadlineAndDecreeAndUsesDeterministicTemplate() {
        AiModelClient model = mock(AiModelClient.class);
        when(model.generateChatResponse(anyString(), anyString()))
                .thenReturn("{\"opening\":\"Lệ phí là 500.000 đồng.\",\"closing\":\"Chúc bạn thuận lợi.\"}")
                .thenReturn("{\"opening\":\"Áp dụng mã 1.999999 theo Nghị định 999/2026/NĐ-CP trong 05 ngày làm việc.\",\"closing\":\"Cảm ơn.\"}");
        ChatAnswerLayer layer = new ChatAnswerLayer(model, new ObjectMapper(), true);

        ChatAnswerLayer.Result feeResult = layer.composeGrounded(facts, "Câu cũ.", true);
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE, feeResult.mode());
        assertTrue(feeResult.answer().contains("Lệ phí: chưa xác minh"));
        assertFalse(feeResult.answer().contains("500.000"));

        ChatAnswerLayer.Result decreeResult = layer.composeGrounded(facts, "Câu cũ.", true);
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE, decreeResult.mode());
        assertFalse(decreeResult.answer().contains("999/2026"));
        assertFalse(decreeResult.answer().contains("1.999999"));
    }

    @Test
    void permitsOnlyTokensAlreadyPresentInVerifiedFacts() {
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Thời hạn: 13 ngày", "Thời hạn: 3 ngày"));
        assertFalse(ChatAnswerLayer.hasUnverifiedNumericFact("Thời hạn là 3 ngày.", "Thời hạn: 3 ngày"));
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Mã TTHC-HT-99.", "Mã TTHC-HT-01"));
        assertTrue(ChatAnswerLayer.hasUnverifiedNumericFact("Theo Nghị định 123/2015/NĐ-CP.", "Căn cứ: chưa xác minh"));
    }

    @Test
    void handlesMissingKey429503TimeoutAndMalformedJsonWithSafeFallbackOrTemplate() {
        ChatAnswerLayer noKeyLayer = new ChatAnswerLayer(new DeterministicMockAiClient(), new ObjectMapper(), true);
        ChatAnswerLayer.Result noKeyResult = noKeyLayer.composeGrounded(facts, "Câu cũ.", true);
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK, noKeyResult.mode());
        assertTrue(noKeyResult.answer().contains("Lệ phí: chưa xác minh"));

        GeminiAiClient emptyGemini = new GeminiAiClient(new ObjectMapper());
        ChatAnswerLayer emptyGeminiLayer = new ChatAnswerLayer(emptyGemini, new ObjectMapper(), true);
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK,
                emptyGeminiLayer.composeGrounded(facts, "Câu cũ.", true).mode());

        AiModelClient errorModel = mock(AiModelClient.class);
        when(errorModel.generateChatResponse(anyString(), anyString()))
                .thenThrow(new RuntimeException("HTTP 429 Too Many Requests"))
                .thenThrow(new RuntimeException("HTTP 503 Service Unavailable"))
                .thenThrow(new RuntimeException("java.net.SocketTimeoutException"))
                .thenReturn("không phải JSON hợp lệ");
        ChatAnswerLayer layer = new ChatAnswerLayer(errorModel, new ObjectMapper(), true);

        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK, layer.composeGrounded(facts, "Câu cũ.", true).mode());
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK, layer.composeGrounded(facts, "Câu cũ.", true).mode());
        assertEquals(ChatAnswerLayer.RenderMode.FALLBACK, layer.composeGrounded(facts, "Câu cũ.", true).mode());
        assertEquals(ChatAnswerLayer.RenderMode.TEMPLATE, layer.composeGrounded(facts, "Câu cũ.", true).mode());
    }

    @Test
    void fieldsWithoutPublishedActiveRecordAreMarkedUnverified() {
        AdminProcedure draft = AdminProcedure.builder()
                .procedureCode("TTHC-HT-01").procedureName("Đăng ký khai sinh")
                .status("ACTIVE").fee("Miễn phí").processingTime("03 ngày")
                .currentVersionId(null).build();
        var citation = vn.edu.uth.smartward.rag.dto.LegalCitationDto.builder()
                .chunkCode("HT01_TIME_FEE").procedureCode("TTHC-HT-01")
                .procedureName("Đăng ký khai sinh").title("Lệ phí và thời hạn")
                .legalReference("Nghị định mẫu").excerpt("Thông tin trích dẫn").build();

        VerifiedAnswerFacts result = VerifiedAnswerFacts.from(List.of(), List.of(citation), draft,
                new RagQueryService.WardOfficeInfo("AG_P_LONGXUYEN", "UBND Phường Long Xuyên", "Đường Trần Hưng Đạo"), true,
                "TTHC-HT-01");

        assertEquals("chưa xác minh", result.fee());
        assertEquals("chưa xác minh", result.processingTime());
        assertTrue(result.toCitizenBlock().contains("Lệ phí: chưa xác minh"));
    }

    @Test
    void ordinaryConversationUsesSeparatePromptAndRedactsPii() {
        AiModelClient model = mock(AiModelClient.class);
        when(model.generateChatResponse(anyString(), anyString()))
                .thenReturn("{\"reply\":\"Tôi có thể hướng dẫn bạn tra cứu thông tin của UBND.\"}");
        ChatAnswerLayer layer = new ChatAnswerLayer(model, new ObjectMapper(), true);

        ChatAnswerLayer.Result result = layer.answerOrdinaryConversation("Tôi tên là Nguyễn Văn A, CCCD 012345678901, hôm nay sao rồi?");

        assertEquals(ChatAnswerLayer.RenderMode.LLM, result.mode());
        org.mockito.ArgumentCaptor<String> prompt = org.mockito.ArgumentCaptor.forClass(String.class);
        org.mockito.ArgumentCaptor<String> userInput = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(model).generateChatResponse(prompt.capture(), userInput.capture());
        assertTrue(prompt.getValue().contains("hội thoại thân thiện"));
        assertFalse(userInput.getValue().contains("012345678901"));
        assertTrue(userInput.getValue().contains("[ĐÃ ẨN SỐ GIẤY TỜ]"));
    }
}
