package vn.edu.uth.smartward.dossier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.uth.smartward.audit.AuditService;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.dossier.dto.DossierSubmissionResponse;
import vn.edu.uth.smartward.dossier.dto.DossierSupplementRequest;
import vn.edu.uth.smartward.dossier.dto.DossierTrackingResponse;
import vn.edu.uth.smartward.dossier.dto.OfficerDossierDto;
import vn.edu.uth.smartward.dossier.dto.OfficerReviewRequest;
import vn.edu.uth.smartward.dossier.dto.SubmitDossierRequest;
import vn.edu.uth.smartward.rag.AdminProcedureRepository;
import vn.edu.uth.smartward.security.OfficerAuthService;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;
import vn.edu.uth.smartward.vault.ZeroTrustVaultService;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Automated verification of bidirectional Web <-> Mobile dossier contracts (E2E-01 .. E2E-08).
 */
@ExtendWith(MockitoExtension.class)
class BidirectionalDossierWorkflowTest {

    @Mock
    private CitizenDossierRepository dossierRepository;

    @Mock
    private AdminProcedureRepository procedureRepository;

    @Mock
    private RedisRateLimiter rateLimiter;

    @Mock
    private DossierEventRepository dossierEventRepository;

    @Mock
    private AuditService auditService;

    @Mock
    private ZeroTrustVaultService vaultService;

    private ObjectMapper objectMapper;
    private CitizenDossierService service;

    private final Map<String, CitizenDossier> store = new ConcurrentHashMap<>();
    private final List<DossierEvent> eventLog = new ArrayList<>();

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        store.clear();
        eventLog.clear();

        lenient().when(rateLimiter.allowDossierTracking(anyString(), anyString())).thenReturn(true);
        lenient().when(rateLimiter.allowDossierTracking(anyString(), anyString(), any(), any())).thenReturn(true);

        lenient().when(dossierRepository.saveAndFlush(any(CitizenDossier.class))).thenAnswer(inv -> {
            CitizenDossier d = inv.getArgument(0);
            if (d.getId() == null) d.setId((long) (store.size() + 1));
            if (d.getCreatedAt() == null) d.setCreatedAt(Instant.now());
            d.setUpdatedAt(Instant.now());
            store.put(d.getDossierCode(), d);
            return d;
        });
        lenient().when(dossierRepository.save(any(CitizenDossier.class))).thenAnswer(inv -> {
            CitizenDossier d = inv.getArgument(0);
            if (d.getId() == null) d.setId((long) (store.size() + 1));
            if (d.getCreatedAt() == null) d.setCreatedAt(Instant.now());
            d.setUpdatedAt(Instant.now());
            store.put(d.getDossierCode(), d);
            return d;
        });
        lenient().when(dossierRepository.findByDossierCodeIgnoreCase(anyString())).thenAnswer(inv -> {
            String code = inv.getArgument(0, String.class);
            return Optional.ofNullable(store.get(code));
        });
        lenient().when(dossierEventRepository.save(any(DossierEvent.class))).thenAnswer(inv -> {
            DossierEvent e = inv.getArgument(0);
            e.setId((long) (eventLog.size() + 1));
            if (e.getCreatedAt() == null) e.setCreatedAt(Instant.now());
            eventLog.add(e);
            return e;
        });
        lenient().when(dossierEventRepository.findByDossierCodeOrderByCreatedAtAsc(anyString())).thenAnswer(inv -> {
            String code = inv.getArgument(0, String.class);
            return eventLog.stream().filter(e -> e.getDossierCode().equalsIgnoreCase(code)).toList();
        });

        service = new CitizenDossierService(
                dossierRepository,
                procedureRepository,
                objectMapper,
                rateLimiter,
                dossierEventRepository,
                auditService,
                null,
                null,
                vaultService
        );
    }

    private OfficerAuthService.OfficerPrincipal officer(String badgeId, String wardCode, String deskScope) {
        return new OfficerAuthService.OfficerPrincipal(
                badgeId,
                "Cán bộ " + badgeId,
                wardCode,
                "OFFICER",
                "tok-" + badgeId,
                Instant.now().plusSeconds(3600).getEpochSecond(),
                false,
                deskScope
        );
    }

    private String submitBirthDossier() {
        DossierSubmissionResponse created = service.submitDossier(SubmitDossierRequest.builder()
                .procedureCode("TTHC-HT-01")
                .wardCode("AG_P_LONGXUYEN")
                .citizenCccd("089205023490")
                .formData(Map.of(
                        "formType", "TK-KS",
                        "fullName", "NGUYỄN MINH AN",
                        "dob", "2026-10-01",
                        "motherName", "TRẦN THỊ LAN",
                        "childBirthPlace", "Bệnh viện Sản Nhi An Giang",
                        "birthCertNumber", "GCS-2026-0011",
                        "attachedDocuments", List.of(Map.of(
                                "documentCode", "DOC_INIT_01",
                                "oneTimeToken", "OTT_INIT_01",
                                "docLabel", "Giấy chứng sinh (bản đầu)",
                                "pageIndex", 1
                        ))
                ))
                .vaultDocIds(List.of("OTT_INIT_01"))
                .build());
        assertEquals("PENDING", created.status());
        return created.dossierCode();
    }

    @Test
    @DisplayName("E2E-01 & E2E-02 & E2E-03: Submit -> Request Supplement w/ items -> Cross-device track -> Supplement -> Officer sees initial + new docs")
    void testBidirectionalRoundTripAndAttachments() throws Exception {
        String dossierCode = submitBirthDossier();
        OfficerAuthService.OfficerPrincipal officer = officer("CB-AG_P_LONGXUYEN", "AG_P_LONGXUYEN", OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);

        // Officer requests supplement with structured checklist + note
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("SUPPLEMENT_REQUIRED")
                .officerFeedback("Ảnh chứng sinh hơi mờ, vui lòng chụp rõ con dấu đỏ.")
                .requestedItems(List.of("Giấy chứng sinh bản chính / bản chụp rõ nét", "Ảnh chụp CCCD rõ nét 2 mặt"))
                .build(), officer);

        // Cross-device accountless track (dossierCode + last4)
        DossierTrackingResponse trackedBeforeSupp = service.trackDossier(dossierCode, "3490", "10.0.0.2");
        assertEquals("SUPPLEMENT_REQUIRED", trackedBeforeSupp.status());
        assertEquals(2, trackedBeforeSupp.requestedSupplementItems().size());
        assertTrue(trackedBeforeSupp.officerFeedback().contains("con dấu đỏ"));

        // Citizen submits supplement from another device with new vault doc + idempotencyKey
        DossierTrackingResponse afterSupp = service.submitSupplement(
                dossierCode,
                DossierSupplementRequest.builder()
                        .last4Cccd("3490")
                        .citizenNote("Đã chụp lại Giấy chứng sinh rõ nét con dấu đỏ.")
                        .additionalVaultDocIds(List.of("OTT_SUPP_01"))
                        .idempotencyKey("SUPP_KEY_01")
                        .build(),
                "10.0.0.3",
                null,
                "sess-mobile-01"
        );

        assertEquals("SUPPLEMENTED", afterSupp.status());
        assertEquals(1, afterSupp.supplementCount());
        assertEquals(List.of("OTT_INIT_01", "OTT_SUPP_01"), afterSupp.vaultDocIds());
        verify(vaultService).bindDocumentsToDossier(eq(java.util.Set.of("OTT_SUPP_01")), eq(dossierCode), eq("AG_P_LONGXUYEN"));

        // Officer views updated dossier: both initial and supplemental docs & supplementHistory metadata
        OfficerDossierDto officerView = service.mapToOfficerDto(store.get(dossierCode));
        assertEquals("SUPPLEMENTED", officerView.status());
        assertEquals(List.of("OTT_INIT_01", "OTT_SUPP_01"), officerView.vaultDocIds());
        JsonNode formTree = objectMapper.valueToTree(officerView.formData());
        assertEquals("SUPP_KEY_01", formTree.path("supplementHistory").get(0).path("idempotencyKey").asText());
        assertEquals("OTT_SUPP_01", formTree.path("supplementHistory").get(0).path("additionalVaultDocIds").get(0).asText());
    }

    @Test
    @DisplayName("E2E-04: Retrying submitSupplement with same idempotencyKey returns current state without duplicate event/count")
    void testIdempotentSupplementRetryAvoidsDuplicate() {
        String dossierCode = submitBirthDossier();
        OfficerAuthService.OfficerPrincipal officer = officer("CB-AG_P_LONGXUYEN", "AG_P_LONGXUYEN", OfficerDeskAuthorization.DESK_ALL);

        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("SUPPLEMENT_REQUIRED")
                .officerFeedback("Thiếu ảnh CCCD 2 mặt.")
                .requestedItems(List.of("Ảnh chụp CCCD rõ nét 2 mặt"))
                .build(), officer);

        DossierSupplementRequest req = DossierSupplementRequest.builder()
                .last4Cccd("3490")
                .citizenNote("Đã gửi lại ảnh CCCD đầy đủ hai mặt.")
                .additionalVaultDocIds(List.of("OTT_SUPP_RETRY_1"))
                .idempotencyKey("SUPP_IDEMP_RETRY_42")
                .build();

        DossierTrackingResponse first = service.submitSupplement(dossierCode, req, "10.0.0.5", null, "sess-1");
        int eventCountAfterFirst = eventLog.size();

        // Retry after response timeout: status is already SUPPLEMENTED, same idempotencyKey must succeed idempotently
        DossierTrackingResponse retry = service.submitSupplement(dossierCode, req, "10.0.0.5", null, "sess-1");
        assertEquals("SUPPLEMENTED", retry.status());
        assertEquals(1, retry.supplementCount());
        assertEquals(first.vaultDocIds(), retry.vaultDocIds());
        assertEquals(eventCountAfterFirst, eventLog.size(), "Retry must never append duplicate DossierEvent");
    }

    @Test
    @DisplayName("E2E-05: Concurrent officer status change rejects stale supplement with CONFLICT")
    void testConflictWhenOfficerUpdatedStatusBeforeCitizenSubmitted() {
        String dossierCode = submitBirthDossier();
        OfficerAuthService.OfficerPrincipal officer = officer("CB-AG_P_LONGXUYEN", "AG_P_LONGXUYEN", OfficerDeskAuthorization.DESK_ALL);

        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("SUPPLEMENT_REQUIRED")
                .officerFeedback("Thiếu thông tin mẹ.")
                .build(), officer);

        // Officer resolves/rejects before citizen clicks send
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("REJECTED")
                .officerFeedback("Công dân yêu cầu hủy để nộp lại.")
                .build(), officer);

        BusinessException ex = assertThrows(BusinessException.class, () ->
                service.submitSupplement(dossierCode, DossierSupplementRequest.builder()
                        .last4Cccd("3490")
                        .citizenNote("Gửi bổ sung bản mới...")
                        .idempotencyKey("SUPP_FRESH_KEY")
                        .build(), "10.0.0.6", null, "sess-conflict"));
        assertEquals(ErrorCode.CONFLICT, ex.getErrorCode());
    }

    @Test
    @DisplayName("E2E-06: Wrong last4, unknown code, cross-ward officer, and INCIDENT_ONLY desk are rejected")
    void testSecurityAndAuthorizationGuards() {
        String dossierCode = submitBirthDossier();

        assertThrows(BusinessException.class, () ->
                service.trackDossier(dossierCode, "9999", "10.0.0.7"));
        assertThrows(BusinessException.class, () ->
                service.trackDossier("HS-NONEXISTENT-9999", "3490", "10.0.0.7"));

        OfficerAuthService.OfficerPrincipal otherWard = officer("CB-AG_X_ANPHU", "AG_X_ANPHU", OfficerDeskAuthorization.DESK_ALL);
        BusinessException wardEx = assertThrows(BusinessException.class, () ->
                service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                        .status("APPROVED").officerFeedback("OK").build(), otherWard));
        assertEquals(ErrorCode.FORBIDDEN, wardEx.getErrorCode());

        OfficerAuthService.OfficerPrincipal incidentDeskOnly = officer("UBND-AG_P_LONGXUYEN", "AG_P_LONGXUYEN", OfficerDeskAuthorization.DESK_UBND_INCIDENT);
        BusinessException deskEx = assertThrows(BusinessException.class, () ->
                service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                        .status("APPROVED").officerFeedback("OK").build(), incidentDeskOnly));
        assertEquals(ErrorCode.FORBIDDEN, deskEx.getErrorCode());
    }

    @Test
    @DisplayName("E2E-07 & E2E-08: Legacy feedback-only supplement works and full completion syncs to tracking")
    void testLegacySupplementAndCompletionFlow() {
        String dossierCode = submitBirthDossier();
        OfficerAuthService.OfficerPrincipal officer = officer("CB-AG_P_LONGXUYEN", "AG_P_LONGXUYEN", OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);

        // Legacy review without requestedItems
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("SUPPLEMENT_REQUIRED")
                .officerFeedback("Ghi chú cũ: thiếu ngày cấp CCCD.")
                .build(), officer);

        DossierTrackingResponse legacyTracked = service.trackDossier(dossierCode, "3490", "10.0.0.8");
        assertTrue(legacyTracked.requestedSupplementItems().isEmpty());
        assertEquals("Ghi chú cũ: thiếu ngày cấp CCCD.", legacyTracked.officerFeedback());

        service.submitSupplement(dossierCode, DossierSupplementRequest.builder()
                .last4Cccd("3490")
                .citizenNote("Đã cập nhật ngày cấp CCCD.")
                .build(), "10.0.0.8", null, "sess-legacy");

        // E2E-08: Full progression through receipt -> ready -> completed
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("OFFICIALLY_ACCEPTED")
                .receivingAgency("TTPVHCC Phường Long Xuyên")
                .officialReceiptNo("BN-2026-088")
                .appointmentCode("LH-20261208-0088")
                .officerFeedback("Đã tiếp nhận chính thức.")
                .build(), officer);
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("UNDER_APPRAISAL").officerFeedback("Đang thẩm định.").build(), officer);
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("PENDING_UBND_SIGNATURE").officerFeedback("Trình ký.").build(), officer);
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("READY_FOR_RETURN").officerFeedback("Mời nhận kết quả.").build(), officer);
        service.reviewDossier(dossierCode, OfficerReviewRequest.builder()
                .status("COMPLETED").officerFeedback("Đã trả kết quả.").build(), officer);

        DossierTrackingResponse finalView = service.trackDossier(dossierCode, "3490", "10.0.0.8");
        assertEquals("COMPLETED", finalView.status());
        assertEquals("BN-2026-088", finalView.officialReceiptNo());
        assertTrue(finalView.receiptVerified());
        assertEquals("LH-20261208-0088", finalView.appointmentCode());
    }
}
