package vn.edu.uth.smartward.formcheck;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.formcheck.dto.ExtractedFormFields;
import vn.edu.uth.smartward.formcheck.dto.FormPrecheckReport;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class FormPrecheckOcrClassificationTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private FormPrecheckService buildService(String rawOcrResponse) {
        AiModelClient stubAi = new AiModelClient() {
            @Override
            public float[] generateEmbedding(String text) {
                return new float[768];
            }

            @Override
            public String generateChatResponse(String systemPrompt, String userPrompt) {
                return "";
            }

            @Override
            public String performVisionOcr(byte[] imageBytes, String mimeType) {
                return rawOcrResponse;
            }
        };
        OcrExtractionClient ocrClient = new OcrExtractionClient(stubAi, objectMapper);
        return new FormPrecheckService(
                ocrClient,
                new MandatoryFieldValidator(),
                new CccdValidator(),
                new DateLogicValidator(),
                mock(FormSubmissionRepository.class),
                objectMapper
        );
    }

    @Test
    void returnsUnavailableAndZeroConfidenceWhenOcrServiceUnavailable() {
        FormPrecheckService service = buildService("""
                {
                  "ocrStatus": "UNAVAILABLE",
                  "readabilityStatus": "NOT_EVALUATED",
                  "readabilityReason": "Chưa cấu hình khóa Gemini API.",
                  "detectedDocumentType": "UNKNOWN",
                  "isBlankTemplate": false,
                  "overallConfidence": 0.0
                }
                """);

        FormPrecheckReport report = service.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "doc.jpg", "TK-KS");
        assertFalse(report.isValid());
        assertEquals("UNAVAILABLE", report.getOcrStatus());
        assertEquals("NOT_EVALUATED", report.getReadabilityStatus());
        assertEquals("UNKNOWN", report.getDetectedDocumentType());
        assertEquals(0.0, report.getOverallConfidence());
        assertEquals(0, report.getMatchedFieldCount());
    }

    @Test
    void neverTreatsBookPageWithZeroFieldsAsBlankTemplate() {
        FormPrecheckService service = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "CLEAR",
                  "readabilityReason": "Trang sách văn bản thường.",
                  "detectedDocumentType": "OTHER_TEXT",
                  "isBlankTemplate": true,
                  "rawTextExcerpt": "Chương 1: Nhập môn trí tuệ nhân tạo",
                  "overallConfidence": 0.85
                }
                """);

        FormPrecheckReport report = service.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "TK-KS.jpg", "TK-KS");
        assertEquals("OTHER_TEXT", report.getDetectedDocumentType());
        assertEquals(Boolean.FALSE, report.getIsBlankTemplate());
        assertEquals(0, report.getMatchedFieldCount());
    }

    @Test
    void neverTreatsBlurryOrFaintPhotoAsBlankTemplate() {
        FormPrecheckService service = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "BLURRY",
                  "readabilityReason": "Chữ mờ nhạt không đọc rõ.",
                  "detectedDocumentType": "TK_KS",
                  "isBlankTemplate": true,
                  "overallConfidence": 0.25
                }
                """);

        FormPrecheckReport report = service.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "blur.jpg", "TK-KS");
        assertEquals("BLURRY", report.getReadabilityStatus());
        assertEquals(Boolean.FALSE, report.getIsBlankTemplate());
    }

    @Test
    void extractsBirthCertificateFieldsAndPreservesBlankFlagOnlyForClearOfficialForm() {
        FormPrecheckService certService = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "CLEAR",
                  "readabilityReason": "Giấy chứng sinh rõ nét có dấu đỏ.",
                  "detectedDocumentType": "BIRTH_CERT",
                  "isBlankTemplate": false,
                  "childFullName": "NGUYỄN MINH AN",
                  "childDob": "15-10-2026",
                  "childGender": "Nam",
                  "motherFullName": "TRẦN THỊ HOA",
                  "birthCertNumber": "GCS-2026-0099",
                  "hospitalName": "Bệnh viện Sản Nhi An Giang",
                  "hasRedSeal": true,
                  "overallConfidence": 0.94
                }
                """);

        FormPrecheckReport certReport = certService.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "gcs.jpg", "TK-KS");
        assertEquals("BIRTH_CERT", certReport.getDetectedDocumentType());
        assertEquals(Boolean.FALSE, certReport.getIsBlankTemplate());
        assertTrue(certReport.getMatchedFieldCount() >= 5);
        ExtractedFormFields fields = certReport.getExtractedFields();
        assertEquals("NGUYỄN MINH AN", fields.getChildFullName());
        assertEquals("15-10-2026", fields.getChildDob());
        assertEquals("GCS-2026-0099", fields.getBirthCertNumber());
        assertEquals(Boolean.TRUE, fields.getHasRedSeal());

        FormPrecheckService blankService = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "CLEAR",
                  "readabilityReason": "Tờ khai đăng ký khai sinh còn trống.",
                  "detectedDocumentType": "TK_KS",
                  "isBlankTemplate": true,
                  "overallConfidence": 0.92
                }
                """);

        FormPrecheckReport blankReport = blankService.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "blank.jpg", "TK-KS");
        assertEquals("TK_KS", blankReport.getDetectedDocumentType());
        assertEquals(Boolean.TRUE, blankReport.getIsBlankTemplate());
        assertEquals(0, blankReport.getMatchedFieldCount());
        assertFalse(blankReport.isValid());
        assertTrue(blankReport.getIssues().stream().anyMatch(i -> "BLANK_TEMPLATE".equals(i.getErrorType())));
    }

    @Test
    void task056ThreeScenarios_onlyClearMatchingDocumentIsValid() {
        // Ca A: Trang sách chụp rất rõ (kể cả OCR trả ra text có trường giả hoặc đặt tên file CT01.jpg) -> UNIDENTIFIED_DOCUMENT
        FormPrecheckService bookService = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "CLEAR",
                  "readabilityReason": "Trang sách in sắc nét.",
                  "detectedDocumentType": "OTHER_TEXT",
                  "isBlankTemplate": false,
                  "fullName": "NGUYỄN VĂN AN",
                  "birthDate": "15/08/1995",
                  "gender": "Nam",
                  "cccdNumber": "079095012345",
                  "issueDate": "20/09/2021",
                  "permanentAddress": "Long Xuyên, An Giang",
                  "overallConfidence": 0.92
                }
                """);
        FormPrecheckReport bookReport = bookService.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "CT01.jpg", "CT01");
        assertFalse(bookReport.isValid(), "Sharp book page must NEVER be marked valid");
        assertTrue(bookReport.getIssues().stream().anyMatch(i -> "UNIDENTIFIED_DOCUMENT".equals(i.getErrorType())));

        // Ca B: Đúng loại giấy (CT01) nhưng bị lóa đèn (GLARE) — dù trích được đủ trường vẫn phải bị chặn READABILITY_FAILED
        FormPrecheckService glaredService = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "GLARE",
                  "readabilityReason": "Lóa đèn flash ở phần số CCCD.",
                  "detectedDocumentType": "CT01",
                  "isBlankTemplate": false,
                  "fullName": "NGUYỄN VĂN AN",
                  "birthDate": "15/08/1995",
                  "gender": "Nam",
                  "cccdNumber": "079095012345",
                  "issueDate": "20/09/2021",
                  "permanentAddress": "Phường Long Xuyên, An Giang",
                  "overallConfidence": 0.88
                }
                """);
        FormPrecheckReport glaredReport = glaredService.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "ct01_glare.jpg", "CT01");
        assertFalse(glaredReport.isValid(), "Glared document must NEVER be marked valid");
        assertTrue(glaredReport.getIssues().stream().anyMatch(i -> "READABILITY_FAILED".equals(i.getErrorType())));

        // Ca C: Đúng loại giấy (CT01), rõ chữ (CLEAR), dữ liệu hợp lệ -> valid = true
        FormPrecheckService clearService = buildService("""
                {
                  "ocrStatus": "COMPLETED",
                  "readabilityStatus": "CLEAR",
                  "readabilityReason": "Ảnh rõ chữ và đủ sáng.",
                  "detectedDocumentType": "CT01",
                  "isBlankTemplate": false,
                  "fullName": "VÕ MAI HƯƠNG",
                  "birthDate": "13/07/1984",
                  "gender": "Nữ",
                  "cccdNumber": "048184451695",
                  "issueDate": "15/06/2018",
                  "permanentAddress": "Phường Long Xuyên, An Giang",
                  "overallConfidence": 0.96
                }
                """);
        FormPrecheckReport clearReport = clearService.precheckFormBytes(new byte[]{1, 2, 3}, "image/jpeg", "ct01_clear.jpg", "CT01");
        assertTrue(clearReport.isValid(), "Clear matching valid document must pass");
        assertEquals("CLEAR", clearReport.getReadabilityStatus());
        assertEquals("CT01", clearReport.getDetectedDocumentType());
    }
}
