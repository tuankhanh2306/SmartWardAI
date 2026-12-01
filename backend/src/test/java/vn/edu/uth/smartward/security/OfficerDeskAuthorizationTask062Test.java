package vn.edu.uth.smartward.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.dossier.CitizenDossier;
import vn.edu.uth.smartward.dossier.CitizenDossierController;
import vn.edu.uth.smartward.dossier.CitizenDossierService;
import vn.edu.uth.smartward.dossier.dto.OfficerDossierDto;
import vn.edu.uth.smartward.dossier.dto.OfficerReviewRequest;
import vn.edu.uth.smartward.triage.IncidentPhotoService;
import vn.edu.uth.smartward.triage.TriageController;
import vn.edu.uth.smartward.triage.TwoStageTriageService;
import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * TASK-062: Verifies that two officers belonging to the SAME ward (AG_P_LONGXUYEN)
 * on DIFFERENT desks (CC-AG-8942 TTPVHCC_DOSSIER vs CC-AG-1001 UBND_INCIDENT)
 * are actively blocked with 403 FORBIDDEN when attempting actions outside their desk.
 */
class OfficerDeskAuthorizationTask062Test {

    private OfficerRepository officerRepository;
    private OfficerAuthService officerAuthService;
    private CitizenDossierService dossierService;
    private CitizenDossierController dossierController;
    private TwoStageTriageService triageService;
    private IncidentPhotoService incidentPhotoService;
    private TriageController triageController;

    private Officer ttpvhccOfficer;
    private Officer ubndIncidentOfficer;
    private Officer provincialAdmin;

    @BeforeEach
    void setUp() {
        officerRepository = mock(OfficerRepository.class);
        officerAuthService = new OfficerAuthService(new ObjectMapper(), null, officerRepository, null);
        ReflectionTestUtils.setField(
                officerAuthService,
                "jwtSecret",
                "SmartWardPilotKey_2026_LongXuyen_AnGiang_998877665544332211"
        );
        ReflectionTestUtils.setField(officerAuthService, "tokenTtlHours", 8);

        String pinHash = officerAuthService.encodePassword("PilotPin2026!");

        ttpvhccOfficer = Officer.builder()
                .badgeId("CC-AG-8942")
                .fullName("Trần Quốc Bảo — Cán bộ Tư pháp - Hộ tịch")
                .wardCode("AG_P_LONGXUYEN")
                .role("OFFICER")
                .deskScope(OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER)
                .jobTitle("Cán bộ Tư pháp - Hộ tịch (TTPVHCC Phường Long Xuyên)")
                .passwordHash(pinHash)
                .active(true)
                .mustChangePin(false)
                .build();

        ubndIncidentOfficer = Officer.builder()
                .badgeId("CC-AG-1001")
                .fullName("Nguyễn Thị Minh Khai — Cán bộ Địa chính - Đô thị")
                .wardCode("AG_P_LONGXUYEN")
                .role("OFFICER")
                .deskScope(OfficerDeskAuthorization.DESK_UBND_INCIDENT)
                .jobTitle("Cán bộ Địa chính - Đô thị (UBND Phường Long Xuyên)")
                .passwordHash(pinHash)
                .active(true)
                .mustChangePin(false)
                .build();

        provincialAdmin = Officer.builder()
                .badgeId("ADM-AG-0001")
                .fullName("Lê Văn Quản Trị")
                .wardCode("AG_PROVINCE")
                .role("ADMIN")
                .deskScope(OfficerDeskAuthorization.DESK_ADMIN_READONLY)
                .passwordHash(pinHash)
                .active(true)
                .mustChangePin(false)
                .build();

        when(officerRepository.findByBadgeIdIgnoreCase("CC-AG-8942")).thenReturn(Optional.of(ttpvhccOfficer));
        when(officerRepository.findByBadgeIdIgnoreCase("CC-AG-1001")).thenReturn(Optional.of(ubndIncidentOfficer));
        when(officerRepository.findByBadgeIdIgnoreCase("ADM-AG-0001")).thenReturn(Optional.of(provincialAdmin));

        dossierService = mock(CitizenDossierService.class);
        dossierController = new CitizenDossierController(dossierService);

        triageService = mock(TwoStageTriageService.class);
        incidentPhotoService = mock(IncidentPhotoService.class);
        triageController = new TriageController(triageService, incidentPhotoService, null, null);
    }

    private MockHttpServletRequest requestWithPrincipal(OfficerAuthService.OfficerPrincipal principal) {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setAttribute("officerPrincipal", principal);
        return req;
    }

    @Test
    void ttpvhccOfficer_allowedOnDossierDesk_blocked403OnIncidentDeskInSameWard() {
        OfficerAuthService.LoginResponse login =
                officerAuthService.authenticate("CC-AG-8942", "PilotPin2026!", "AG_P_LONGXUYEN");
        assertEquals(OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER, login.deskScope());

        OfficerAuthService.OfficerPrincipal principal = officerAuthService.verifyToken("Bearer " + login.token());
        assertEquals("AG_P_LONGXUYEN", principal.wardCode());
        assertEquals(OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER, principal.deskScope());

        // 1. ALLOWED on TTPVHCC Dossier Desk
        when(dossierService.getOfficerDossiers("AG_P_LONGXUYEN", null)).thenReturn(List.of());
        when(dossierService.lookupOfficerDossierByQr("HS-KS-001", principal)).thenReturn(mock(OfficerDossierDto.class));
        CitizenDossier reviewed = new CitizenDossier();
        when(dossierService.reviewDossier(anyString(), any(), eq(principal))).thenReturn(reviewed);
        when(dossierService.mapToOfficerDto(reviewed)).thenReturn(mock(OfficerDossierDto.class));

        assertEquals(200, dossierController.getOfficerDossiers("AG_P_LONGXUYEN", null, requestWithPrincipal(principal)).getStatusCode().value());
        assertEquals(200, dossierController.lookupOfficerDossierByQr("HS-KS-001", requestWithPrincipal(principal)).getStatusCode().value());
        assertEquals(200, dossierController.reviewDossier(
                "HS-KS-001",
                new OfficerReviewRequest("SUPPLEMENT_REQUIRED", null, "Cần bổ sung", null, null),
                requestWithPrincipal(principal)
        ).getStatusCode().value());

        // 2. BLOCKED (403 FORBIDDEN) on UBND Incident Desk in the EXACT SAME WARD (AG_P_LONGXUYEN)
        BusinessException clustersEx = assertThrows(BusinessException.class, () ->
                triageController.getOfficerClusters("OPEN", null, "AG_P_LONGXUYEN", requestWithPrincipal(principal)));
        assertEquals(ErrorCode.FORBIDDEN, clustersEx.getErrorCode());

        BusinessException photoEx = assertThrows(BusinessException.class, () ->
                triageController.viewOfficerIncidentPhoto("inc_AG_P_LONGXUYEN_01.jpg", requestWithPrincipal(principal)));
        assertEquals(ErrorCode.FORBIDDEN, photoEx.getErrorCode());

        BusinessException statusEx = assertThrows(BusinessException.class, () ->
                triageController.updateClusterStatus(
                        "CL-LX-01",
                        vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder().status("IN_PROGRESS").build(),
                        requestWithPrincipal(principal)));
        assertEquals(ErrorCode.FORBIDDEN, statusEx.getErrorCode());

        verifyNoInteractions(triageService, incidentPhotoService);
    }

    @Test
    void ubndIncidentOfficer_allowedOnIncidentDesk_blocked403OnDossierDeskInSameWard() {
        OfficerAuthService.LoginResponse login =
                officerAuthService.authenticate("CC-AG-1001", "PilotPin2026!", "AG_P_LONGXUYEN");
        assertEquals(OfficerDeskAuthorization.DESK_UBND_INCIDENT, login.deskScope());

        OfficerAuthService.OfficerPrincipal principal = officerAuthService.verifyToken("Bearer " + login.token());
        assertEquals("AG_P_LONGXUYEN", principal.wardCode());
        assertEquals(OfficerDeskAuthorization.DESK_UBND_INCIDENT, principal.deskScope());

        // 1. ALLOWED on UBND Incident Desk
        when(triageService.getOfficerClusters("OPEN", null, "AG_P_LONGXUYEN")).thenReturn(List.of());
        when(incidentPhotoService.loadPhotoForOfficer("inc_AG_P_LONGXUYEN_01.jpg", principal))
                .thenReturn(new IncidentPhotoService.OfficerPhotoResource(new byte[]{1, 2}, "image/jpeg", "inc_AG_P_LONGXUYEN_01.jpg"));
        when(triageService.handleClusterUpdate(eq("CL-LX-01"), any(vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.class), eq(principal)))
                .thenReturn(IssueClusterDto.builder().build());

        assertEquals(200, triageController.getOfficerClusters("OPEN", null, "AG_P_LONGXUYEN", requestWithPrincipal(principal)).getStatusCode().value());
        assertEquals(200, triageController.viewOfficerIncidentPhoto("inc_AG_P_LONGXUYEN_01.jpg", requestWithPrincipal(principal)).getStatusCode().value());
        assertEquals(200, triageController.updateClusterStatus(
                "CL-LX-01",
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder().status("IN_PROGRESS").build(),
                requestWithPrincipal(principal)).getStatusCode().value());

        // 2. BLOCKED (403 FORBIDDEN) on TTPVHCC Dossier Desk in the EXACT SAME WARD (AG_P_LONGXUYEN)
        BusinessException listEx = assertThrows(BusinessException.class, () ->
                dossierController.getOfficerDossiers("AG_P_LONGXUYEN", null, requestWithPrincipal(principal)));
        assertEquals(ErrorCode.FORBIDDEN, listEx.getErrorCode());

        BusinessException qrEx = assertThrows(BusinessException.class, () ->
                dossierController.lookupOfficerDossierByQr("HS-KS-001", requestWithPrincipal(principal)));
        assertEquals(ErrorCode.FORBIDDEN, qrEx.getErrorCode());

        BusinessException reviewEx = assertThrows(BusinessException.class, () ->
                dossierController.reviewDossier(
                        "HS-KS-001",
                        new OfficerReviewRequest("SUPPLEMENT_REQUIRED", null, "Thử duyệt chéo bàn", null, null),
                        requestWithPrincipal(principal)
                ));
        assertEquals(ErrorCode.FORBIDDEN, reviewEx.getErrorCode());

        verifyNoInteractions(dossierService);
    }

    @Test
    void provincialAdmin_blocked403OnBothDossierAndIncidentDesks() {
        OfficerAuthService.LoginResponse login =
                officerAuthService.authenticate("ADM-AG-0001", "PilotPin2026!", "AG_PROVINCE");
        OfficerAuthService.OfficerPrincipal adminPrincipal = officerAuthService.verifyToken("Bearer " + login.token());
        assertEquals(OfficerDeskAuthorization.DESK_ADMIN_READONLY, adminPrincipal.deskScope());

        assertEquals(ErrorCode.FORBIDDEN, assertThrows(BusinessException.class, () ->
                dossierController.getOfficerDossiers("AG_P_LONGXUYEN", null, requestWithPrincipal(adminPrincipal))).getErrorCode());
        assertEquals(ErrorCode.FORBIDDEN, assertThrows(BusinessException.class, () ->
                triageController.getOfficerClusters("OPEN", null, "AG_P_LONGXUYEN", requestWithPrincipal(adminPrincipal))).getErrorCode());
    }

    @Test
    void liveDbDeskScopeChangeImmediatelyRestrictsExistingToken() {
        OfficerAuthService.LoginResponse login =
                officerAuthService.authenticate("CC-AG-8942", "PilotPin2026!", "AG_P_LONGXUYEN");

        // Reassign officer desk in DB while JWT is still valid -> verifyToken must reflect live DB deskScope immediately
        ttpvhccOfficer.setDeskScope(OfficerDeskAuthorization.DESK_UBND_INCIDENT);
        OfficerAuthService.OfficerPrincipal reVerified = officerAuthService.verifyToken("Bearer " + login.token());
        assertEquals(OfficerDeskAuthorization.DESK_UBND_INCIDENT, reVerified.deskScope());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                dossierController.getOfficerDossiers("AG_P_LONGXUYEN", null, requestWithPrincipal(reVerified)));
        assertEquals(ErrorCode.FORBIDDEN, ex.getErrorCode());
    }
}
