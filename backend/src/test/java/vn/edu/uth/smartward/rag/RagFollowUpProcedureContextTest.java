package vn.edu.uth.smartward.rag;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.rag.dto.ConversationTurnDto;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Mục D2 — RagIntentAndContextResolver Follow-Up Procedure Continuity")
class RagFollowUpProcedureContextTest {

    @Test
    @DisplayName("1. TTHC-HT-13 (Đăng ký khai tử) + 'nơi cư trú cuối cùng' keeps Đăng ký khai tử instead of CT01")
    void khaiTuFollowUp_shouldNeverMisrouteToThuongTruCt01() {
        List<ConversationTurnDto> history = List.of(
                ConversationTurnDto.builder().role("citizen").content("Thủ tục đăng ký khai tử cần gì?").build(),
                ConversationTurnDto.builder()
                        .role("assistant")
                        .procedureCode("TTHC-HT-13")
                        .content("UBND cấp xã nơi cư trú cuối cùng của người chết tiếp nhận hồ sơ đăng ký khai tử.")
                        .build()
        );

        String resolved = RagIntentAndContextResolver.resolveEffectiveQuery("Nộp hồ sơ ở đâu?", history);
        assertEquals("[Thủ tục Đăng ký khai tử] Nộp hồ sơ ở đâu?", resolved);

        String withoutCode = RagIntentAndContextResolver.resolveEffectiveQuery(
                "Nộp hồ sơ ở đâu?",
                List.of(ConversationTurnDto.builder()
                        .role("assistant")
                        .content("UBND cấp xã nơi cư trú cuối cùng của người chết giải quyết đăng ký khai tử theo Điều 32.")
                        .build())
        );
        assertEquals("[Thủ tục Đăng ký khai tử] Nộp hồ sơ ở đâu?", withoutCode);
    }

    @Test
    @DisplayName("2. Canonical procedure code mapping keeps HT-03, HT-05, HT-11, HT-13 and CR/CT/BT distinct")
    void mapProcedureCodeToName_fixesLegacySwapsAndCoversAllGroups() {
        assertEquals("Đăng ký khai tử", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-HT-13"));
        assertEquals("Đăng ký nhận cha, mẹ, con có yếu tố nước ngoài", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-HT-05"));
        assertEquals("Đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-HT-03"));
        assertEquals("Cấp Giấy xác nhận tình trạng hôn nhân", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-HT-11"));
        assertEquals("Chứng thực chữ ký trong các giấy tờ, văn bản", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-CT-02"));
        assertEquals("Thông báo lưu trú", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-CR-06"));
        assertEquals("Tiếp nhận đối tượng bảo trợ xã hội vào cơ sở trợ giúp xã hội", RagIntentAndContextResolver.mapProcedureCodeToName("TTHC-BT-03"));
    }

    @Test
    @DisplayName("3. All 5 core follow-up chains (khai tử, kết hôn, tạm trú, chứng thực, bảo trợ) preserve topic")
    void fiveProcedureFollowUpChains_preserveActiveProcedure() {
        record Case(String code, String content, String expectedPrefix) {}
        List<Case> cases = List.of(
                new Case("TTHC-HT-13", "Đăng ký khai tử tại UBND cấp xã nơi cư trú cuối cùng", "[Thủ tục Đăng ký khai tử] "),
                new Case("TTHC-HT-02", "Đăng ký kết hôn tại TTPVHCC cấp xã nơi cư trú một bên", "[Thủ tục Đăng ký kết hôn] "),
                new Case("TTHC-CR-03", "Đăng ký tạm trú 03 ngày làm việc tại Công an cấp xã", "[Thủ tục Đăng ký tạm trú] "),
                new Case("TTHC-CT-01", "Chứng thực sao y bản sao từ bản chính tại UBND cấp xã", "[Thủ tục Chứng thực sao y bản sao] "),
                new Case("TTHC-BT-01", "Thực hiện trợ cấp xã hội hằng tháng tại nơi cư trú", "[Thủ tục Trợ cấp bảo trợ xã hội] ")
        );
        for (Case c : cases) {
            String out = RagIntentAndContextResolver.resolveEffectiveQuery(
                    "Còn mất bao lâu?",
                    List.of(ConversationTurnDto.builder().role("assistant").procedureCode(c.code()).content(c.content()).build())
            );
            assertEquals(c.expectedPrefix() + "Còn mất bao lâu?", out, "Chain failed for " + c.code());
        }
    }

    @Test
    @DisplayName("4. Explicit topic switch keeps raw query; OOS/weather break prevents stale carry-over")
    void topicSwitchAndWeatherReset_breakOldContext() {
        List<ConversationTurnDto> marriageAfterBirth = List.of(
                ConversationTurnDto.builder().role("assistant").procedureCode("TTHC-HT-01").content("Đăng ký khai sinh").build()
        );
        String explicitSwitch = RagIntentAndContextResolver.resolveEffectiveQuery(
                "Còn thủ tục đăng ký kết hôn thì nộp ở đâu?",
                marriageAfterBirth
        );
        assertEquals("Còn thủ tục đăng ký kết hôn thì nộp ở đâu?", explicitSwitch);

        List<ConversationTurnDto> afterWeather = List.of(
                ConversationTurnDto.builder().role("assistant").procedureCode("TTHC-HT-01").content("Đăng ký khai sinh").build(),
                ConversationTurnDto.builder().role("citizen").content("Hôm nay trời có mưa không?").build(),
                ConversationTurnDto.builder()
                        .role("assistant")
                        .content("Xin lỗi, kênh này chỉ hỗ trợ giải đáp và hướng dẫn các thủ tục hành chính công tại địa phương, không cung cấp thông tin dự báo thời tiết.")
                        .build()
        );
        String followAfterWeather = RagIntentAndContextResolver.resolveEffectiveQuery("Nộp hồ sơ ở đâu?", afterWeather);
        assertEquals("Nộp hồ sơ ở đâu?", followAfterWeather);
    }
}
