package vn.edu.uth.smartward.common;

import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.rag.dto.ConversationTurnDto;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ChatPrivacyTest {
    @Test
    void redactsPhoneCitizenIdCmndEmailAndExplicitlyLabeledName() {
        String input = "Họ và tên: Nguyễn Văn An, CCCD 012345678901, CMND 123456789, SĐT +84 912 345 678, email: an.nguyen@example.vn";
        String redacted = ChatPrivacy.redact(input);
        assertFalse(redacted.contains("Nguyễn Văn An"));
        assertFalse(redacted.contains("012345678901"));
        assertFalse(redacted.contains("123456789"));
        assertFalse(redacted.contains("912 345 678"));
        assertFalse(redacted.contains("an.nguyen@example.vn"));
        assertTrue(redacted.contains("[ĐÃ ẨN HỌ TÊN]"));
        assertTrue(redacted.contains("[ĐÃ ẨN SỐ GIẤY TỜ]"));
        assertTrue(redacted.contains("[ĐÃ ẨN SĐT]"));
        assertTrue(redacted.contains("[ĐÃ ẨN EMAIL]"));
    }

    @Test
    void sendsOnlyConfiguredMostRecentTurnsAndDoesNotMutateOriginalHistory() {
        List<ConversationTurnDto> history = List.of(
                new ConversationTurnDto("citizen", "Lượt cũ", null),
                new ConversationTurnDto("citizen", "Số điện thoại 0912345678, email test@uth.edu.vn", null),
                new ConversationTurnDto("assistant", "Đã tiếp nhận", null));
        List<ConversationTurnDto> safe = ChatPrivacy.recentRedacted(history, 2);
        assertEquals(2, safe.size());
        assertEquals("Lượt cũ", history.get(0).getContent());
        assertTrue(history.get(1).getContent().contains("0912345678"));
        assertFalse(safe.get(0).getContent().contains("0912345678"));
        assertFalse(safe.get(0).getContent().contains("test@uth.edu.vn"));
        assertEquals("Đã tiếp nhận", safe.get(1).getContent());
    }
}
