package vn.edu.uth.smartward.rag;

import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class VerifiedAnswerFactsTest {

    @Test
    void documentsScanUsesAllProcedureChunksEvenWhenOnlyOverviewCitedAndRespectsPriority() {
        AdminProcedure activeProc = AdminProcedure.builder()
                .procedureCode("TTHC-HT-01")
                .procedureName("Đăng ký khai sinh")
                .status("ACTIVE")
                .currentVersionId(2L)
                .fee(null)
                .processingTime("chưa xác minh")
                .build();

        LegalChunkMatch overviewChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                1L, "TTHC-HT-01_OVERVIEW", "OVERVIEW", "Giới thiệu chung",
                "Thủ tục đăng ký khai sinh.", "Luật Hộ tịch 2014", "TTHC-HT-01", "Đăng ký khai sinh", 0.91);
        LegalChunkMatch docChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                2L, "TTHC-HT-01_DOCS", "REQUIRED_DOCUMENTS", "Thành phần hồ sơ",
                "Tờ khai đăng ký khai sinh và Bản chính Giấy chứng sinh.", "Luật Hộ tịch 2014", "TTHC-HT-01", "Đăng ký khai sinh", 0.72);
        LegalChunkMatch otherProcDoc = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                3L, "TTHC-CT-01_DOCS", "REQUIRED_DOCUMENTS", "Thành phần hồ sơ sao y",
                "Bản chính giấy tờ cần sao y.", "NĐ 23", "TTHC-CT-01", "Chứng thực", 0.85);

        LegalCitationDto onlyOverviewCitation = LegalCitationDto.builder()
                .chunkCode("TTHC-HT-01_OVERVIEW")
                .procedureCode("TTHC-HT-01")
                .procedureName("Đăng ký khai sinh")
                .title("Giới thiệu chung")
                .legalReference("Luật Hộ tịch 2014")
                .excerpt("Thủ tục đăng ký khai sinh.")
                .build();

        VerifiedAnswerFacts facts = VerifiedAnswerFacts.from(
                List.of(overviewChunk, docChunk, otherProcDoc),
                List.of(onlyOverviewCitation),
                activeProc,
                new RagQueryService.WardOfficeInfo("AG_P_RACHGIA", "UBND Phường Rạch Giá", "Số 1 Nguyễn Trung Trực"),
                true,
                "TTHC-HT-01");

        assertTrue(facts.documents().contains("Giấy chứng sinh"), "DOCUMENTS scanned from full procedureChunks");
        assertFalse(facts.documents().contains("sao y"), "Excludes chunks from other procedures");
        assertEquals("chưa xác minh", facts.fee());
        assertEquals("chưa xác minh", facts.processingTime());

        var fieldMap = facts.toVerifiedFieldFactsMap();
        assertTrue(fieldMap.get("DOCUMENTS").isVerified());
        assertEquals("TTHC-HT-01_DOCS", fieldMap.get("DOCUMENTS").getSourceCode());
        assertFalse(fieldMap.get("FEE").isVerified());

        String block = facts.toCitizenBlock("Thủ tục đăng ký khai sinh cần giấy tờ gì?");
        assertTrue(block.startsWith("Thành phần hồ sơ: Tờ khai đăng ký khai sinh"), "DOCUMENTS placed first when asked");
    }

    @Test
    void nonUbndProceduresNeverInferUbndReceivingPlaceFromWard() {
        AdminProcedure policeProc = AdminProcedure.builder()
                .procedureCode("TTHC-CR-03")
                .procedureName("Đăng ký tạm trú")
                .status("ACTIVE")
                .currentVersionId(3L)
                .fee("15.000đ trực tiếp / 7.000đ trực tuyến")
                .processingTime("03 ngày làm việc")
                .build();

        LegalChunkMatch overviewChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                10L, "TTHC-CR-03_OVERVIEW", "OVERVIEW", "Nơi thực hiện",
                "Thực hiện tại Công an cấp xã hoặc Cổng DVC Bộ Công an.",
                "Luật Cư trú", "TTHC-CR-03", "Đăng ký tạm trú", 0.90);

        VerifiedAnswerFacts facts = VerifiedAnswerFacts.from(
                List.of(overviewChunk),
                List.of(LegalCitationDto.builder().chunkCode("TTHC-CR-03_OVERVIEW").procedureCode("TTHC-CR-03").build()),
                policeProc,
                new RagQueryService.WardOfficeInfo("AG_P_RACHGIA", "UBND Phường Rạch Giá", "Số 1"),
                true,
                "TTHC-CR-03");

        assertFalse(facts.receivingPlace().contains("UBND Phường Rạch Giá"), "Must not override police procedure with UBND ward");
    }
}
