package vn.edu.uth.smartward.common;

import vn.edu.uth.smartward.rag.dto.ConversationTurnDto;

import java.util.List;
import java.util.regex.Pattern;

/** Redacts personal data only in conversational context sent to external model providers. */
public final class ChatPrivacy {
    private static final Pattern EMAIL = Pattern.compile("(?i)\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b");
    private static final Pattern PHONE = Pattern.compile("(?<!\\d)(?:\\+?84|0)(?:[ .-]?\\d){8,10}(?!\\d)");
    private static final Pattern ID_NUMBER = Pattern.compile("(?<!\\d)\\d{9,12}(?!\\d)");
    private static final Pattern LABELED_NAME = Pattern.compile(
            "(?iu)(họ\\s*và\\s*tên|ho\\s*va\\s*ten|tên\\s*của\\s*tôi|tôi\\s*tên\\s*là|mình\\s*tên\\s*là|tên)\\s*[:：]?\\s*([^,;\\n.?!]{2,60}?)(?=[,;\\n.?!]|\\s+(?:CCCD|CMND|SĐT|SDT|số|sinh|địa|email)|$)"
    );

    private ChatPrivacy() {}

    public static String redact(String text) {
        if (text == null) return "";
        String step1 = EMAIL.matcher(text).replaceAll("[ĐÃ ẨN EMAIL]");
        String step2 = PHONE.matcher(step1).replaceAll("[ĐÃ ẨN SĐT]");
        String step3 = ID_NUMBER.matcher(step2).replaceAll("[ĐÃ ẨN SỐ GIẤY TỜ]");
        return LABELED_NAME.matcher(step3).replaceAll("$1: [ĐÃ ẨN HỌ TÊN]");
    }

    public static List<ConversationTurnDto> recentRedacted(List<ConversationTurnDto> history, int turns) {
        if (history == null || history.isEmpty() || turns <= 0) return List.of();
        return history.stream()
                .filter(t -> t != null && t.getContent() != null)
                .skip(Math.max(0, history.size() - turns))
                .map(t -> new ConversationTurnDto(t.getRole(), redact(t.getContent()), t.getProcedureCode()))
                .toList();
    }

    public static String formatHistory(List<ConversationTurnDto> history, int turns) {
        return recentRedacted(history, turns).stream()
                .map(t -> ("assistant".equalsIgnoreCase(t.getRole()) || "bot".equalsIgnoreCase(t.getRole()) ? "Trợ lý" : "Công dân")
                        + ": " + t.getContent())
                .reduce((a, b) -> a + "\n" + b)
                .orElse("");
    }
}
