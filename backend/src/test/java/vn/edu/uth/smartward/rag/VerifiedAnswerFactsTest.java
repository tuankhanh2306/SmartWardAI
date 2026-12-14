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

    @Test
    void splitsFeeTimeChunkTracksMultipleDocChunkCodesSeparatesAuthorityAndRejectsNullProcCode() {
        LegalChunkMatch docChunk1 = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                21L, "TTHC-HT-01_DOC_A", "REQUIRED_DOCUMENTS", "Tờ khai",
                "Tờ khai đăng ký khai sinh theo mẫu.", "Luật Hộ tịch", "TTHC-HT-01", "Đăng ký khai sinh", 0.90);
        LegalChunkMatch docChunk2 = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                22L, "TTHC-HT-01_DOC_B", "COMPONENTS", "Giấy chứng sinh",
                "Bản chính Giấy chứng sinh hoặc văn bản thay thế.", "Luật Hộ tịch", "TTHC-HT-01", "Đăng ký khai sinh", 0.88);
        LegalChunkMatch feeTimeChunk = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                23L, "TTHC-HT-01_FT", "FEE_TIME", "Lệ phí & Thời hạn",
                "Lệ phí: 0đ trực tuyến / 8.000đ nộp trực tiếp.\nThời hạn giải quyết: 05 ngày làm việc (tối đa 25 ngày khi cần xác minh).",
                "Thông tư 85", "TTHC-HT-01", "Đăng ký khai sinh", 0.87);
        LegalChunkMatch authorityOnly = new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                24L, "TTHC-HT-01_AUTH", "AUTHORITY", "Thẩm quyền",
                "Chủ tịch UBND cấp xã có thẩm quyền quyết định.",
                "Luật Hộ tịch", "TTHC-HT-01", "Đăng ký khai sinh", 0.82);

        VerifiedAnswerFacts facts = VerifiedAnswerFacts.from(
                List.of(docChunk1, docChunk2, feeTimeChunk, authorityOnly),
                List.of(LegalCitationDto.builder().chunkCode("TTHC-HT-01_DOC_A").procedureCode("TTHC-HT-01").build()),
                null,
                new RagQueryService.WardOfficeInfo("AG_P_RACHGIA", "UBND Phường Rạch Giá", "Số 1 Nguyễn Trung Trực"),
                true,
                "TTHC-HT-01");

        var fieldMap = facts.toVerifiedFieldFactsMap();
        // Multi-chunk DOCUMENTS provenance records BOTH chunk codes
        assertTrue(fieldMap.get("DOCUMENTS").isVerified());
        assertEquals(List.of("TTHC-HT-01_DOC_A", "TTHC-HT-01_DOC_B"), fieldMap.get("DOCUMENTS").getSourceCodes());
        assertTrue(fieldMap.get("DOCUMENTS").getSourceCode().contains("TTHC-HT-01_DOC_A"));
        assertTrue(fieldMap.get("DOCUMENTS").getSourceCode().contains("TTHC-HT-01_DOC_B"));

        // FEE_TIME split cleanly without cross-contaminating fee vs time
        assertTrue(fieldMap.get("FEE").isVerified());
        assertTrue(fieldMap.get("FEE").getValue().contains("8.000đ"));
        assertFalse(fieldMap.get("FEE").getValue().contains("25 ngày"));

        assertTrue(fieldMap.get("TIME").isVerified());
        assertTrue(fieldMap.get("TIME").getValue().contains("khi cần xác minh"));
        assertFalse(fieldMap.get("TIME").getValue().contains("8.000đ"));

        // AUTHORITY-only chunk without receiving/submission cue must NOT masquerade as receiving LOCATION
        assertFalse(fieldMap.get("LOCATION").isVerified());
        assertEquals("chưa xác minh", fieldMap.get("LOCATION").getValue());

        // Null primaryProcedureCode with missing citation procedureCode never verifies
        VerifiedAnswerFacts missingProcFacts = VerifiedAnswerFacts.from(
                List.of(new RagHybridFallbackMatcher.SimpleLegalChunkMatch(
                        99L, "UNKNOWN_C1", "FEE", "Lệ phí", "Lệ phí: 10.000đ", "Ref", null, null, 0.9)),
                List.of(), null, null, false, null);
        assertFalse(missingProcFacts.toVerifiedFieldFactsMap().get("FEE").isVerified());
    }
}
