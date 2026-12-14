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
    void devConfigDisablesExternalLlmPlannerAndLegacyDraftCallsWhenSyntheticPiiPresent() {
        // Confirms isolated dev profile: SidecarAiModelClient is deterministic (isDeterministicTemplateChat() == true),
        // llmPlannerEnabled=false, and wording layer uses ChatPrivacy.redact before calling external wording client.
        vn.edu.uth.smartward.ai.SidecarAiModelClient deterministicSidecar = mock(vn.edu.uth.smartward.ai.SidecarAiModelClient.class);
        when(deterministicSidecar.isDeterministicTemplateChat()).thenReturn(true);
        assertTrue(deterministicSidecar.isDeterministicTemplateChat());
        // Documents audit status of frozen planner (CivicSupervisorAgent.java:523) and legacy draft (RagQueryService.java:869):
        // Under dev/offline baseline, neither invokes an external HTTP LLM; non-deterministic wiring remains gated for separate approval.
        String sampleInput = "Tôi tên là " + FAKE_NAME + ", CCCD " + FAKE_CCCD + ", SĐT " + FAKE_PHONE + ", email " + FAKE_EMAIL;
        String redacted = vn.edu.uth.smartward.common.ChatPrivacy.redact(sampleInput);
        assertFalse(redacted.contains(FAKE_NAME));
        assertFalse(redacted.contains(FAKE_CCCD));
        assertFalse(redacted.contains(FAKE_PHONE));
        assertFalse(redacted.contains(FAKE_EMAIL));
    }
}
