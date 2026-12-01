package vn.edu.uth.smartward.triage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;
import vn.edu.uth.smartward.triage.dto.CivicReportRequest;
import vn.edu.uth.smartward.triage.dto.CivicReportResponse;
import vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest;
import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * End-to-end backend verification for the Pothole -> UBND Long Xuyen Incident Desk demo scenario:
 * 1. Citizen submits ROAD_DAMAGE report with Idempotency-Key (retrying offline sync creates ONLY 1 report).
 * 2. UBND_INCIDENT officer (CC-AG-1001) assigns unit, records resolution feedback, and does NOT auto-record external contact.
 * 3. External agency contact is persisted ONLY when officer explicitly confirms confirmExternalContact=true.
 * 4. Citizen tracks incident by clusterCode OR reportCode and sees repair result + confirmed external contact (while photos/address stay sanitized).
 * 5. Same-ward TTPVHCC officer (CC-AG-8942) and cross-ward UBND officer (AG_P_CHAUDOC) are blocked with 403 FORBIDDEN.
 */
class UbndIncidentHandlingWorkflowTest {

    private SpatialIndexService spatialIndexService;
    private IssueClusterRepository clusterRepository;
    private CivicReportRepository reportRepository;
    private AiModelClient aiModelClient;
    private TwoStageTriageService triageService;

    private final Map<String, IssueCluster> clusterStore = new HashMap<>();
    private final Map<String, CivicReport> reportStore = new LinkedHashMap<>();
    private long nextClusterId = 1L;
    private long nextReportId = 1L;

    private OfficerPrincipal ubndLongXuyenOfficer;
    private OfficerPrincipal ttpvhccLongXuyenOfficer;
    private OfficerPrincipal ubndChauDocOfficer;

    @BeforeEach
    void setUp() {
        spatialIndexService = mock(SpatialIndexService.class);
        clusterRepository = mock(IssueClusterRepository.class);
        reportRepository = mock(CivicReportRepository.class);
        aiModelClient = mock(AiModelClient.class);

        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[]{0.5f, 0.5f, 0.5f, 0.5f});
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.5,0.5,0.5,0.5]");
        when(aiModelClient.getEmbeddingModelId()).thenReturn("test-embed-v1");
        when(spatialIndexService.findNearbyClusters(anyDouble(), anyDouble(), anyDouble())).thenReturn(Collections.emptyList());

        when(clusterRepository.save(any(IssueCluster.class))).thenAnswer(inv -> {
            IssueCluster c = inv.getArgument(0);
            if (c.getId() == null) {
                c.setId(nextClusterId++);
                if (c.getVersion() == null) c.setVersion(0L);
            } else {
                c.setVersion((c.getVersion() == null ? 0L : c.getVersion()) + 1L);
            }
            clusterStore.put(c.getClusterCode(), c);
            return c;
        });
        when(clusterRepository.saveAndFlush(any(IssueCluster.class))).thenAnswer(inv -> {
            IssueCluster c = inv.getArgument(0);
            if (c.getId() == null) {
                c.setId(nextClusterId++);
                if (c.getVersion() == null) c.setVersion(0L);
            } else {
                c.setVersion((c.getVersion() == null ? 0L : c.getVersion()) + 1L);
            }
            clusterStore.put(c.getClusterCode(), c);
            return c;
        });
        when(clusterRepository.findByClusterCode(anyString())).thenAnswer(inv ->
                Optional.ofNullable(clusterStore.get(inv.getArgument(0))));

        when(reportRepository.save(any(CivicReport.class))).thenAnswer(inv -> {
            CivicReport r = inv.getArgument(0);
            if (r.getId() == null) {
                r.setId(nextReportId++);
            }
            reportStore.put(r.getReportCode(), r);
            return r;
        });
        when(reportRepository.findByReportCode(anyString())).thenAnswer(inv ->
                Optional.ofNullable(reportStore.get(inv.getArgument(0))));
        when(reportRepository.findByClusterId(any(Long.class))).thenAnswer(inv -> {
            Long cid = inv.getArgument(0);
            return reportStore.values().stream()
                    .filter(r -> r.getCluster() != null && cid.equals(r.getCluster().getId()))
                    .toList();
        });

        triageService = new TwoStageTriageService(spatialIndexService, clusterRepository, reportRepository, aiModelClient);
        ReflectionTestUtils.setField(triageService, "defaultRadiusMeters", 75.0);
        ReflectionTestUtils.setField(triageService, "defaultSimilarityThreshold", 0.82);
        ReflectionTestUtils.setField(triageService, "activeWindowHours", 72);

        long futureExp = (System.currentTimeMillis() / 1000L) + 3600L;
        ubndLongXuyenOfficer = new OfficerPrincipal(
                "CC-AG-1001",
                "Nguyễn Thị Minh Khai",
                "AG_P_LONGXUYEN",
                "OFFICER",
                "tok-ubnd-lx",
                futureExp,
                false,
                OfficerDeskAuthorization.DESK_UBND_INCIDENT
        );
        ttpvhccLongXuyenOfficer = new OfficerPrincipal(
                "CC-AG-8942",
                "Trần Quốc Bảo",
                "AG_P_LONGXUYEN",
                "OFFICER",
                "tok-ttpvhcc-lx",
                futureExp,
                false,
                OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER
        );
        ubndChauDocOfficer = new OfficerPrincipal(
                "CC-AG-2002",
                "Phạm Văn Châu",
                "AG_P_CHAUDOC",
                "OFFICER",
                "tok-ubnd-cd",
                futureExp,
                false,
                OfficerDeskAuthorization.DESK_UBND_INCIDENT
        );
    }

    @Test
    void potholeDemoFlow_offlineRetryCreatesSingleReport_ubndHandlesAndCitizenTracksResult() {
        // 1. Citizen submits pothole at Phường Long Xuyên with Idempotency-Key (simulating offline queue sync)
        CivicReportRequest req = CivicReportRequest.builder()
                .category("ROAD_DAMAGE")
                .description("Ổ gà sâu trước số 45 Trần Hưng Đạo, vừa có người ngã xe máy cần vá khẩn.")
                .latitude(new BigDecimal("10.3864120"))
                .longitude(new BigDecimal("105.4351890"))
                .wardCode("AG_P_LONGXUYEN")
                .wardName("Phường Long Xuyên")
                .addressText("45 Trần Hưng Đạo, Phường Long Xuyên, An Giang")
                .locationSource("PIN_DRAGGED")
                .locationAccuracyM(12.0)
                .photoKeys(List.of("inc_AG_P_LONGXUYEN_pothole01.jpg"))
                .build();

        String idempotencyKey = "offline-pothole-longxuyen-001";
        CivicReportResponse firstSubmit = triageService.processReport(req, idempotencyKey);
        CivicReportResponse duplicateRetry = triageService.processReport(req, idempotencyKey);

        assertNotNull(firstSubmit.getClusterCode());
        assertNotNull(firstSubmit.getReportCode());
        assertEquals(firstSubmit.getClusterCode(), duplicateRetry.getClusterCode());
        assertEquals(firstSubmit.getReportCode(), duplicateRetry.getReportCode());
        verify(clusterRepository, times(1)).save(any(IssueCluster.class));
        verify(reportRepository, times(1)).save(any(CivicReport.class));

        String clusterCode = firstSubmit.getClusterCode();
        String reportCode = firstSubmit.getReportCode();

        // 2. UBND Officer (CC-AG-1001) assigns unit -> IN_PROGRESS (confirmExternalContact=false must NOT record external contact!)
        IssueClusterDto assigned = triageService.handleClusterUpdate(
                clusterCode,
                "IN_PROGRESS",
                "Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên",
                "Đã tiếp nhận phản ánh ổ gà, cử tổ kỹ thuật mang vật liệu xuống rào chắn và xử lý trong ngày.",
                false,
                "Công an Phường Long Xuyên", // intentionally supplied with confirmExternalContact=false -> MUST BE IGNORED
                "Không được tự ghi nhận",
                ubndLongXuyenOfficer
        );

        assertEquals("IN_PROGRESS", assigned.getStatus());
        assertEquals("Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên", assigned.getAssignedUnit());
        assertEquals("CC-AG-1001", assigned.getAssignedByBadge());
        assertNotNull(assigned.getAssignedAt());
        assertNull(assigned.getExternalContactAgency(), "External contact must NOT be auto-recorded when confirmExternalContact=false");
        assertNull(assigned.getExternalContactAt());
        assertEquals(1, assigned.getHandlingHistory().size());

        // 3. UBND Officer explicitly confirms external agency contact ONLY after actually calling (with explicit outcome)
        IssueClusterDto contacted = triageService.handleClusterUpdate(
                clusterCode,
                ClusterHandlingUpdateRequest.builder()
                        .status("IN_PROGRESS")
                        .confirmExternalContact(true)
                        .externalContactAgency("Công an Phường Long Xuyên")
                        .externalContactOutcome("CONFIRMED_RECEIVED")
                        .externalContactNote("Đã gọi báo trực ban hỗ trợ phân luồng giao thông trong lúc vá mặt đường.")
                        .build(),
                ubndLongXuyenOfficer
        );

        assertEquals("Công an Phường Long Xuyên", contacted.getExternalContactAgency());
        assertNotNull(contacted.getExternalContactAt());
        assertEquals("Đã gọi báo trực ban hỗ trợ phân luồng giao thông trong lúc vá mặt đường.", contacted.getExternalContactNote());
        assertEquals(2, contacted.getHandlingHistory().size());

        // 4. UBND Officer marks pothole RESOLVED with repair result
        IssueClusterDto resolved = triageService.handleClusterUpdate(
                clusterCode,
                "RESOLVED",
                null,
                "Đã vá phẳng ổ gà bằng nhựa nóng và thu dọn rào chắn an toàn giao thông.",
                false,
                null,
                null,
                ubndLongXuyenOfficer
        );

        assertEquals("RESOLVED", resolved.getStatus());
        assertEquals("Đã vá phẳng ổ gà bằng nhựa nóng và thu dọn rào chắn an toàn giao thông.", resolved.getResolutionNote());
        assertEquals(3, resolved.getHandlingHistory().size());
        verify(spatialIndexService, times(1)).removeClusterLocation(clusterCode);

        // 5. Citizen reopens / tracks incident by clusterCode AND by reportCode
        IssueClusterDto trackedByCluster = triageService.trackIncidentForCitizen(clusterCode);
        IssueClusterDto trackedByReport = triageService.trackIncidentForCitizen(reportCode);

        for (IssueClusterDto tracked : List.of(trackedByCluster, trackedByReport)) {
            assertEquals("RESOLVED", tracked.getStatus());
            assertEquals("Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên", tracked.getAssignedUnit());
            assertEquals("Đã vá phẳng ổ gà bằng nhựa nóng và thu dọn rào chắn an toàn giao thông.", tracked.getResolutionNote());
            assertEquals("Công an Phường Long Xuyên", tracked.getExternalContactAgency());
            assertNotNull(tracked.getExternalContactAt());
            assertNull(tracked.getExternalContactNote(), "Internal external contact note must NOT leak to citizen");
            assertNull(tracked.getExternalContacts(), "Detailed call logs must NOT leak to citizen");
            assertEquals(1, tracked.getHandlingHistory().size(), "Only allowlisted PUBLIC history entries (RESOLVED) should be visible to citizen; ASSIGNED_UNIT & EXTERNAL_CONTACT stay INTERNAL");
            assertEquals("RESOLVED", tracked.getHandlingHistory().get(0).getAction());
            assertNull(tracked.getHandlingHistory().get(0).getAssignedToOfficer(), "Personal officer name must not leak in public history");
            // Public sanitization preserved: raw address & officer photo URLs stripped
            assertNull(tracked.getAddressText());
            assertTrue(tracked.getPhotoUrls() == null || tracked.getPhotoUrls().isEmpty());
        }
    }

    @Test
    void handleClusterUpdate_blocksSameWardTtpvhccOfficerAndCrossWardUbndOfficerWith403() {
        IssueCluster cluster = IssueCluster.builder()
                .id(999L)
                .clusterCode("CLUST_LX_POTHOLE")
                .category("ROAD_DAMAGE")
                .wardCode("AG_P_LONGXUYEN")
                .title("Ổ gà đường Trần Hưng Đạo")
                .centerLatitude(new BigDecimal("10.386"))
                .centerLongitude(new BigDecimal("105.435"))
                .reportCount(1)
                .status("OPEN")
                .build();
        clusterStore.put(cluster.getClusterCode(), cluster);

        // Same-ward TTPVHCC officer (CC-AG-8942) -> 403 FORBIDDEN
        BusinessException sameWardWrongDesk = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        "CLUST_LX_POTHOLE",
                        "IN_PROGRESS",
                        "Tổ hạ tầng",
                        "Thử cập nhật chéo bàn",
                        false,
                        null,
                        null,
                        ttpvhccLongXuyenOfficer
                ));
        assertEquals(ErrorCode.FORBIDDEN, sameWardWrongDesk.getErrorCode());

        // Cross-ward UBND officer (AG_P_CHAUDOC) -> 403 FORBIDDEN (SEC-09)
        BusinessException crossWard = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        "CLUST_LX_POTHOLE",
                        "IN_PROGRESS",
                        "Tổ hạ tầng Châu Đốc",
                        "Thử cập nhật chéo phường",
                        false,
                        null,
                        null,
                        ubndChauDocOfficer
                ));
        assertEquals(ErrorCode.FORBIDDEN, crossWard.getErrorCode());

        assertEquals("OPEN", cluster.getStatus());
        assertNull(cluster.getAssignedUnit());
    }

    @Test
    void phase1Detail_twoReportersSameTrafficCluster_preservesPerReportEvidenceAndEnforcesDeskAndWardSecurity() {
        // 1. Citizen A submits TRAFFIC_ACCIDENT with 2 photos and real phone 0918111222
        String photoA1 = "AG_P_LONGXUYEN__20261130_11111111-1111-4111-8111-111111111111.jpg";
        String photoA2 = "AG_P_LONGXUYEN__20261130_22222222-2222-4222-8222-222222222222.jpg";
        CivicReportRequest reportA = CivicReportRequest.builder()
                .category("TRAFFIC_ACCIDENT")
                .description("Hai xe máy va chạm tại ngã tư Trần Hưng Đạo - Hà Hoàng Hổ, có mảnh vỡ trên mặt đường.")
                .latitude(new BigDecimal("10.3864100"))
                .longitude(new BigDecimal("105.4352100"))
                .addressText("Ngã tư Trần Hưng Đạo - Hà Hoàng Hổ, Phường Long Xuyên")
                .wardCode("AG_P_LONGXUYEN")
                .wardName("Phường Long Xuyên")
                .reporterPhone("0918111222")
                .locationSource("GPS")
                .locationAccuracyM(8.0)
                .photoKeys(List.of(photoA1, photoA2))
                .build();

        CivicReportResponse respA = triageService.processReport(reportA, "traffic-a-01");
        assertTrue(respA.isNewCluster());
        String clusterCode = respA.getClusterCode();

        // 2. Citizen B reports same accident 4 minutes later with 1 DIFFERENT photo and DIFFERENT phone 0939888777
        when(spatialIndexService.findNearbyClusters(anyDouble(), anyDouble(), anyDouble()))
                .thenReturn(List.of(new SpatialCandidate(clusterCode, 5.2)));

        String photoB1 = "AG_P_LONGXUYEN__20261130_33333333-3333-4333-8333-333333333333.jpg";
        CivicReportRequest reportB = CivicReportRequest.builder()
                .category("TRAFFIC_ACCIDENT")
                .description("Cập nhật hiện trường: có một người bị thương ở chân, giao thông đang ùn ứ nhẹ.")
                .latitude(new BigDecimal("10.3864300"))
                .longitude(new BigDecimal("105.4352300"))
                .addressText("Gần số 12 Trần Hưng Đạo, Phường Long Xuyên")
                .wardCode("AG_P_LONGXUYEN")
                .wardName("Phường Long Xuyên")
                .reporterPhone("0939888777")
                .locationSource("GPS")
                .locationAccuracyM(10.0)
                .photoKeys(List.of(photoB1))
                .build();

        CivicReportResponse respB = triageService.processReport(reportB, "traffic-b-02");
        assertFalse(respB.isNewCluster());
        assertEquals(clusterCode, respB.getClusterCode());
        assertEquals(2, respB.getClusterReportCount());

        // 3. Authorized UBND_INCIDENT officer of Long Xuyen fetches detail -> sees BOTH reports with exact photos & phones
        IssueClusterDto detail = triageService.getOfficerClusterDetail(clusterCode, ubndLongXuyenOfficer);
        assertEquals("TRAFFIC_ACCIDENT", detail.getCategory());
        assertEquals(2, detail.getReportCount());
        assertEquals(3, detail.getPhotoCount());
        assertNotNull(detail.getReports());
        assertEquals(2, detail.getReports().size());

        IssueClusterDto.ClusterReportItem itemA = detail.getReports().get(0);
        IssueClusterDto.ClusterReportItem itemB = detail.getReports().get(1);

        assertEquals(respA.getReportCode(), itemA.getReportCode());
        assertEquals("0918111222", itemA.getReporterPhone());
        assertEquals(2, itemA.getPhotoUrls().size());
        assertTrue(itemA.getPhotoUrls().get(0).endsWith(photoA1));
        assertTrue(itemA.getPhotoUrls().get(1).endsWith(photoA2));

        assertEquals(respB.getReportCode(), itemB.getReportCode());
        assertEquals("0939888777", itemB.getReporterPhone());
        assertEquals(1, itemB.getPhotoUrls().size());
        assertTrue(itemB.getPhotoUrls().get(0).endsWith(photoB1));
        assertTrue(itemB.getDescription().contains("có một người bị thương"));

        // 4. TTPVHCC dossier officer & cross-ward UBND officer are blocked with 403 FORBIDDEN
        BusinessException wrongDesk = assertThrows(BusinessException.class, () ->
                triageService.getOfficerClusterDetail(clusterCode, ttpvhccLongXuyenOfficer));
        assertEquals(ErrorCode.FORBIDDEN, wrongDesk.getErrorCode());

        BusinessException wrongWard = assertThrows(BusinessException.class, () ->
                triageService.getOfficerClusterDetail(clusterCode, ubndChauDocOfficer));
        assertEquals(ErrorCode.FORBIDDEN, wrongWard.getErrorCode());

        // 5. Public tracking endpoint strips reports & photos completely (no reporterPhone / photoUrls leaked)
        IssueClusterDto publicTracked = triageService.trackIncidentForCitizen(clusterCode);
        assertNull(publicTracked.getReports());
        assertNull(publicTracked.getPhotoUrls());
        assertEquals(0, publicTracked.getPhotoCount());

        // 6. UBND officer claims incident (OPEN -> IN_PROGRESS without assignedUnit) -> records officer badge & history
        IssueClusterDto claimed = triageService.handleClusterUpdate(
                clusterCode, "IN_PROGRESS", null, null, false, null, null, ubndLongXuyenOfficer);
        assertEquals("IN_PROGRESS", claimed.getStatus());
        assertEquals("CC-AG-1001", claimed.getAssignedByBadge());
        assertNotNull(claimed.getAssignedAt());
        assertEquals("CLAIMED_IN_PROGRESS", claimed.getHandlingHistory().get(0).getAction());
    }

    @Test
    void task073And074_fullAccidentWorkflow_multiCallsReassignmentConcurrencyResolveReopenAndReturn() {
        // 1. Citizen submits TRAFFIC_ACCIDENT report
        CivicReportRequest reportReq = CivicReportRequest.builder()
                .category("TRAFFIC_ACCIDENT")
                .description("Tai nạn va chạm xe máy tại ngã tư Trần Hưng Đạo, cần hỗ trợ gấp.")
                .latitude(new BigDecimal("10.3864100"))
                .longitude(new BigDecimal("105.4352100"))
                .addressText("Ngã tư Trần Hưng Đạo, Phường Long Xuyên")
                .wardCode("AG_P_LONGXUYEN")
                .reporterPhone("0918111222")
                .locationSource("GPS")
                .photoKeys(List.of("AG_P_LONGXUYEN__20261201_11111111-1111-4111-8111-111111111111.jpg"))
                .build();
        CivicReportResponse submitted = triageService.processReport(reportReq, "task073-accident-01");
        String code = submitted.getClusterCode();

        // 2. Officer A claims (v0 -> v1)
        IssueClusterDto claimed = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder().actionType("CLAIM").expectedVersion(0L).build(),
                ubndLongXuyenOfficer
        );
        assertEquals("IN_PROGRESS", claimed.getStatus());
        assertEquals(1L, claimed.getVersion());

        // 3. Concurrent Officer B tries stale write with expectedVersion=0 -> 409 CONFLICT
        OfficerPrincipal secondUbndOfficer = new OfficerPrincipal(
                "CC-AG-1009", "Trần Văn B", "AG_P_LONGXUYEN", "OFFICER", "tok-ubnd-b",
                (System.currentTimeMillis() / 1000L) + 3600L, false, OfficerDeskAuthorization.DESK_UBND_INCIDENT
        );
        BusinessException staleConflict = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder().actionType("CLAIM").expectedVersion(0L).build(),
                        secondUbndOfficer
                ));
        assertEquals(ErrorCode.CONFLICT, staleConflict.getErrorCode());
        assertTrue(staleConflict.getMessage().contains("CC-AG-1001"));

        // 4a. Missing or invalid call outcome on LOG_EXTERNAL_CONTACT -> 400 INVALID_REQUEST
        BusinessException missingOutcome = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder()
                                .actionType("LOG_EXTERNAL_CONTACT")
                                .expectedVersion(claimed.getVersion())
                                .confirmExternalContact(true)
                                .externalContactAgency("Công an Phường Long Xuyên")
                                .externalContactOutcome("")
                                .build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.INVALID_REQUEST, missingOutcome.getErrorCode());

        // 4b. Call #1 to Police -> NO_ANSWER (does NOT auto-close!)
        IssueClusterDto afterCall1 = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("LOG_EXTERNAL_CONTACT")
                        .expectedVersion(claimed.getVersion())
                        .confirmExternalContact(true)
                        .externalContactAgency("Công an Phường Long Xuyên")
                        .externalContactPhone("02963843062")
                        .externalContactOutcome("NO_ANSWER")
                        .externalContactNote("Gọi lần 1 lúc 08:12 chưa ai bắt máy.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("IN_PROGRESS", afterCall1.getStatus());
        assertEquals(1, afterCall1.getExternalContacts().size());
        assertEquals("NO_ANSWER", afterCall1.getExternalContacts().get(0).getOutcome());

        // 5. Call #2 to Police -> SPOKE (multiple calls preserved, still IN_PROGRESS!)
        IssueClusterDto afterCall2 = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("LOG_EXTERNAL_CONTACT")
                        .expectedVersion(afterCall1.getVersion())
                        .confirmExternalContact(true)
                        .externalContactAgency("Công an Phường Long Xuyên")
                        .externalContactPhone("02963843062")
                        .externalContactPerson("Trực ban Minh")
                        .externalContactOutcome("SPOKE")
                        .externalContactNote("08:17 trực ban xác nhận đã tiếp nhận thông tin vị trí.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("IN_PROGRESS", afterCall2.getStatus());
        assertEquals(2, afterCall2.getExternalContacts().size());
        assertEquals("SPOKE", afterCall2.getExternalContacts().get(1).getOutcome());
        assertEquals("Trực ban Minh", afterCall2.getExternalContacts().get(1).getContactPerson());

        // 6. Assign to Officer Trần B, then reassign to Officer Lê C -> BOTH assignments preserved in history
        IssueClusterDto assigned1 = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("ASSIGN")
                        .expectedVersion(afterCall2.getVersion())
                        .assignedUnit("Tổ Duy tu Hạ tầng – Đô thị")
                        .assignedToOfficer("Cán bộ Trần B")
                        .assignmentTask("Xuống hiện trường kiểm tra mặt đường và mảnh vỡ.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("Cán bộ Trần B", assigned1.getAssignedToOfficer());

        IssueClusterDto assigned2 = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("ASSIGN")
                        .expectedVersion(assigned1.getVersion())
                        .assignedUnit("Tổ Duy tu Hạ tầng – Đô thị")
                        .assignedToOfficer("Cán bộ Lê C")
                        .assignmentTask("Thay ca trực và dọn sạch mặt đường.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("Cán bộ Lê C", assigned2.getAssignedToOfficer());
        long assignCount = assigned2.getHandlingHistory().stream()
                .filter(h -> "ASSIGNED_UNIT".equals(h.getAction()))
                .count();
        assertEquals(2, assignCount);

        // 7. Internal progress note vs Public citizen feedback
        IssueClusterDto progressed = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("PROGRESS_UPDATE")
                        .expectedVersion(assigned2.getVersion())
                        .internalProgressNote("Ghi chú nội bộ: đã gọi xe quét đường phường hỗ trợ.")
                        .resolutionNote("UBND đã báo đầu mối Công an và cử cán bộ tới hiện trường.")
                        .build(),
                ubndLongXuyenOfficer
        );
        IssueClusterDto citizenView = triageService.trackIncidentForCitizen(code);
        assertNull(citizenView.getExternalContacts());
        assertNull(citizenView.getExternalContactNote());
        assertTrue(citizenView.getHandlingHistory().stream().noneMatch(h -> "INTERNAL".equalsIgnoreCase(h.getVisibility())));
        assertTrue(citizenView.getHandlingHistory().stream().noneMatch(h -> h.getNote() != null && h.getNote().contains("02963843062")));
        assertTrue(citizenView.getHandlingHistory().stream().noneMatch(h -> h.getNote() != null && h.getNote().contains("Trực ban Minh")));
        assertEquals("UBND đã báo đầu mối Công an và cử cán bộ tới hiện trường.", citizenView.getResolutionNote());

        // 8. Resolve requires non-blank result
        BusinessException emptyResolve = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder().actionType("RESOLVE").expectedVersion(progressed.getVersion()).resolutionNote("  ").build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.INVALID_REQUEST, emptyResolve.getErrorCode());

        IssueClusterDto resolved = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("RESOLVE")
                        .expectedVersion(progressed.getVersion())
                        .resolutionNote("UBND đã phối hợp Công an giải tỏa hiện trường và dọn sạch mặt đường.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("RESOLVED", resolved.getStatus());

        // 8b. Strict state transition check: RESOLVED cluster blocks ASSIGN & RETURN_TO_QUEUE with 409 CONFLICT
        BusinessException assignOnResolved = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder()
                                .actionType("ASSIGN")
                                .expectedVersion(resolved.getVersion())
                                .assignedToOfficer("Cán bộ X")
                                .build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.CONFLICT, assignOnResolved.getErrorCode());

        BusinessException returnOnResolved = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder()
                                .actionType("RETURN_TO_QUEUE")
                                .expectedVersion(resolved.getVersion())
                                .build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.CONFLICT, returnOnResolved.getErrorCode());

        // 9. Reopen requires mandatory reason
        BusinessException emptyReopen = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder().actionType("REOPEN").expectedVersion(resolved.getVersion()).reason("").build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.INVALID_REQUEST, emptyReopen.getErrorCode());

        IssueClusterDto reopened = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("REOPEN")
                        .expectedVersion(resolved.getVersion())
                        .reason("Mặt đường vẫn còn dầu nhớt trơn trượt cần rải cát xử lý thêm.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("IN_PROGRESS", reopened.getStatus());
        assertEquals("REOPENED", reopened.getHandlingHistory().get(reopened.getHandlingHistory().size() - 1).getAction());

        // 10. Return to queue (IN_PROGRESS -> OPEN)
        IssueClusterDto returned = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("RETURN_TO_QUEUE")
                        .expectedVersion(reopened.getVersion())
                        .reason("Chuyển lại hàng chờ cho ca trực chiều.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("OPEN", returned.getStatus());
        assertNull(returned.getAssignedByBadge());
        assertEquals("RETURNED_TO_QUEUE", returned.getHandlingHistory().get(returned.getHandlingHistory().size() - 1).getAction());
        verify(clusterRepository, atLeast(7)).saveAndFlush(any(IssueCluster.class));
    }

    @Test
    void sanitizeForPublic_filtersLegacyPublicExternalContactAndAssignmentHistory() {
        List<IssueClusterDto.HandlingHistoryEntry> legacyMixedHistory = List.of(
                IssueClusterDto.HandlingHistoryEntry.builder()
                        .action("EXTERNAL_CONTACT_CONFIRMED")
                        .visibility("PUBLIC") // Legacy row saved before INTERNAL hardening
                        .note("Liên hệ Công an (02963843062) [Người nghe: Thiếu tá Minh]: gọi nội bộ")
                        .build(),
                IssueClusterDto.HandlingHistoryEntry.builder()
                        .action("ASSIGNED_UNIT")
                        .visibility("PUBLIC") // Legacy assignment row
                        .assignedToOfficer("Cán bộ Trần Văn B")
                        .note("Cán bộ A giao Cán bộ Trần Văn B xuống kiểm tra")
                        .build(),
                IssueClusterDto.HandlingHistoryEntry.builder()
                        .action("EXTERNAL_CONTACT_CONFIRMED")
                        .visibility(null) // Legacy row with null visibility
                        .note("Số gọi nội bộ 0912345678")
                        .build(),
                IssueClusterDto.HandlingHistoryEntry.builder()
                        .action("CITIZEN_FEEDBACK")
                        .visibility("PUBLIC")
                        .assignedToOfficer("Cán bộ Trần Văn B")
                        .note("UBND đã tiếp nhận và cử lực lượng xử lý.")
                        .build(),
                IssueClusterDto.HandlingHistoryEntry.builder()
                        .action("RESOLVED")
                        .visibility("PUBLIC")
                        .note("Đã khắc phục xong mặt đường.")
                        .build()
        );

        IssueClusterDto rawDto = IssueClusterDto.builder()
                .clusterCode("CLUST-LEGACY-01")
                .category("TRAFFIC_ACCIDENT")
                .title("Tai nạn giao thông")
                .status("RESOLVED")
                .externalContactAgency("Công an Phường Long Xuyên")
                .externalContactNote("Ghi chú gọi nội bộ")
                .handlingHistory(legacyMixedHistory)
                .build();

        IssueClusterDto publicDto = TwoStageTriageService.sanitizeForPublic(rawDto);
        assertNotNull(publicDto);
        assertNull(publicDto.getExternalContactNote());
        assertNull(publicDto.getExternalContacts());
        assertEquals(2, publicDto.getHandlingHistory().size(),
                "Legacy PUBLIC EXTERNAL_CONTACT_CONFIRMED and ASSIGNED_UNIT rows must be stripped by action allowlist");
        assertTrue(publicDto.getHandlingHistory().stream().noneMatch(h ->
                h.getNote().contains("02963843062") || h.getNote().contains("Thiếu tá Minh") || h.getNote().contains("0912345678")
                        || h.getNote().contains("giao Cán bộ")));
        assertTrue(publicDto.getHandlingHistory().stream().allMatch(h -> h.getAssignedToOfficer() == null));
    }

    @Test
    void legacyCompatibilityPaths_enforceMandatoryReopenReasonAndExternalCallOutcome() {
        CivicReportRequest report = new CivicReportRequest();
        report.setCategory("TRAFFIC_ACCIDENT");
        report.setDescription("Va chạm xe máy tại đường Trần Hưng Đạo, cần hỗ trợ khẩn.");
        report.setLatitude(new BigDecimal("10.386500"));
        report.setLongitude(new BigDecimal("105.435200"));
        report.setWardCode("AG_P_LONGXUYEN");
        report.setAddressText("Trần Hưng Đạo, Long Xuyên");
        report.setLocationSource("GPS");

        String code = triageService.processReport(report, "idem-legacy-rules-01").getClusterCode();

        // 1. Legacy confirmExternalContact=true WITHOUT actionType and WITHOUT outcome -> MUST reject 400
        BusinessException missingLegacyOutcome = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder()
                                .status("IN_PROGRESS")
                                .confirmExternalContact(true)
                                .externalContactAgency("Công an Phường Long Xuyên")
                                .externalContactOutcome("")
                                .build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.INVALID_REQUEST, missingLegacyOutcome.getErrorCode());

        // 2. Resolve the cluster first
        IssueClusterDto resolved = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("RESOLVE")
                        .resolutionNote("Đã dọn hiện trường.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("RESOLVED", resolved.getStatus());

        // 3. Legacy status-only transition (RESOLVED -> IN_PROGRESS without actionType and without reason) -> MUST reject 400
        BusinessException legacyReopenNoReason = assertThrows(BusinessException.class, () ->
                triageService.handleClusterUpdate(
                        code,
                        ClusterHandlingUpdateRequest.builder()
                                .status("IN_PROGRESS")
                                .expectedVersion(resolved.getVersion())
                                .build(),
                        ubndLongXuyenOfficer
                ));
        assertEquals(ErrorCode.INVALID_REQUEST, legacyReopenNoReason.getErrorCode());

        // 4. Legacy status-only reopen WITH explicit reason -> succeeds and logs REOPENED_INTERNAL + PUBLIC REOPENED
        IssueClusterDto legacyReopened = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .status("IN_PROGRESS")
                        .expectedVersion(resolved.getVersion())
                        .reason("Cần rải cát xử lý vết dầu loang còn sót lại.")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals("IN_PROGRESS", legacyReopened.getStatus());
        assertEquals("REOPENED", legacyReopened.getHandlingHistory().get(legacyReopened.getHandlingHistory().size() - 1).getAction());
        assertEquals(TwoStageTriageService.PUBLIC_REOPEN_MESSAGE,
                legacyReopened.getHandlingHistory().get(legacyReopened.getHandlingHistory().size() - 1).getNote());
        assertTrue(legacyReopened.getHandlingHistory().stream().anyMatch(h ->
                "REOPENED_INTERNAL".equals(h.getAction())
                        && "INTERNAL".equals(h.getVisibility())
                        && h.getNote().contains("CC-AG-1001")
                        && h.getNote().contains("vết dầu loang")));
    }

    @Test
    void noAnswerDoesNotShowConfirmedContactToCitizen_andReopenKeepsReasonAndBadgeInternal_includingLegacyData() {
        CivicReportRequest report = new CivicReportRequest();
        report.setCategory("TRAFFIC_ACCIDENT");
        report.setDescription("Tai nạn xe máy tại ngã tư Trần Phú Rạch Giá, có ảnh hiện trường.");
        report.setLatitude(new BigDecimal("10.012450"));
        report.setLongitude(new BigDecimal("105.080900"));
        report.setWardCode("AG_P_LONGXUYEN");
        report.setAddressText("Ngã tư Trần Phú");
        report.setLocationSource("GPS");

        String code = triageService.processReport(report, "idem-step1-truth-01").getClusterCode();

        // 1. Call #1: NO_ANSWER -> Officer sees call log, Citizen MUST NOT see "đã xác nhận liên hệ"
        IssueClusterDto afterNoAnswer = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("LOG_EXTERNAL_CONTACT")
                        .confirmExternalContact(true)
                        .externalContactAgency("Công an Phường Long Xuyên")
                        .externalContactPhone("02963843062")
                        .externalContactOutcome("NO_ANSWER")
                        .externalContactNote("Gọi lần 1 lúc 09:05 không ai bắt máy")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals(1, afterNoAnswer.getExternalContacts().size());
        assertNull(afterNoAnswer.getExternalContactAgency(),
                "NO_ANSWER must NOT set cluster externalContactAgency");
        assertNull(afterNoAnswer.getExternalContactAt(),
                "NO_ANSWER must NOT set cluster externalContactAt");

        IssueClusterDto citizenAfterNoAnswer = triageService.trackIncidentForCitizen(code);
        assertNull(citizenAfterNoAnswer.getExternalContactAgency(),
                "Citizen MUST NOT see 'đã xác nhận liên hệ' when officer only logged NO_ANSWER");
        assertNull(citizenAfterNoAnswer.getExternalContactAt());

        // 2. Call #2: CONFIRMED_RECEIVED -> NOW Citizen sees confirmed agency (still no phone/note)
        IssueClusterDto afterConfirmed = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("LOG_EXTERNAL_CONTACT")
                        .expectedVersion(afterNoAnswer.getVersion())
                        .confirmExternalContact(true)
                        .externalContactAgency("Công an Phường Long Xuyên")
                        .externalContactPhone("02963843062")
                        .externalContactPerson("Trực ban Minh")
                        .externalContactOutcome("CONFIRMED_RECEIVED")
                        .externalContactNote("Trực ban xác nhận cử tổ tuần tra")
                        .build(),
                ubndLongXuyenOfficer
        );
        assertEquals(2, afterConfirmed.getExternalContacts().size());
        IssueClusterDto citizenAfterConfirmed = triageService.trackIncidentForCitizen(code);
        assertEquals("Công an Phường Long Xuyên", citizenAfterConfirmed.getExternalContactAgency());
        assertNotNull(citizenAfterConfirmed.getExternalContactAt());
        assertNull(citizenAfterConfirmed.getExternalContactNote());
        assertNull(citizenAfterConfirmed.getExternalContacts());

        // 3. Resolve -> Reopen with sensitive internal reason -> Officer sees full detail, Citizen sees generic message
        IssueClusterDto resolved = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("RESOLVE")
                        .expectedVersion(afterConfirmed.getVersion())
                        .resolutionNote("UBND đã phối hợp giải tỏa hiện trường.")
                        .build(),
                ubndLongXuyenOfficer
        );
        IssueClusterDto reopened = triageService.handleClusterUpdate(
                code,
                ClusterHandlingUpdateRequest.builder()
                        .actionType("REOPEN")
                        .expectedVersion(resolved.getVersion())
                        .reason("Lý do nội bộ: tổ trực ca trước chưa dọn hết mảnh vỡ kính")
                        .build(),
                ubndLongXuyenOfficer
        );

        // Officer sees full internal reopen reason & badge
        assertTrue(reopened.getHandlingHistory().stream().anyMatch(h ->
                "REOPENED_INTERNAL".equals(h.getAction())
                        && "INTERNAL".equals(h.getVisibility())
                        && "CC-AG-1001".equals(h.getActorBadge())
                        && h.getNote().contains("mảnh vỡ kính")));

        // Citizen sees ONLY the public reopen message without badge or internal reason
        IssueClusterDto citizenAfterReopen = triageService.trackIncidentForCitizen(code);
        List<IssueClusterDto.HandlingHistoryEntry> citizenReopenEntries = citizenAfterReopen.getHandlingHistory().stream()
                .filter(h -> "REOPENED".equals(h.getAction()))
                .toList();
        assertEquals(1, citizenReopenEntries.size());
        assertEquals("UBND đã mở lại vụ việc để tiếp tục xử lý", citizenReopenEntries.get(0).getNote());
        assertNull(citizenReopenEntries.get(0).getActorBadge(), "Officer badge must NOT leak to citizen on reopen");
        assertTrue(citizenAfterReopen.getHandlingHistory().stream().noneMatch(h ->
                (h.getNote() != null && (h.getNote().contains("mảnh vỡ kính") || h.getNote().contains("CC-AG-1001")))));

        // 4. Legacy saved data sanitization: old NO_ANSWER externalContactAgency + old REOPENED note with badge/reason
        IssueClusterDto legacyDto = IssueClusterDto.builder()
                .clusterCode("CLUST-LEGACY-DISPLAY")
                .category("TRAFFIC_ACCIDENT")
                .title("Sự cố cũ")
                .status("IN_PROGRESS")
                .externalContactAgency("Công an Phường Cũ")
                .externalContactAt(java.time.OffsetDateTime.now())
                .externalContacts(List.of(
                        IssueClusterDto.ExternalContactEntry.builder()
                                .agency("Công an Phường Cũ")
                                .outcome("NO_ANSWER")
                                .note("Không nghe máy")
                                .build()
                ))
                .handlingHistory(List.of(
                        IssueClusterDto.HandlingHistoryEntry.builder()
                                .action("REOPENED")
                                .actorBadge("CC-AG-9999")
                                .visibility("PUBLIC")
                                .note("Mở lại vụ việc (CC-AG-9999): lý do nhạy cảm cũ")
                                .build()
                ))
                .build();

        IssueClusterDto sanitizedLegacy = TwoStageTriageService.sanitizeForPublic(legacyDto);
        assertNull(sanitizedLegacy.getExternalContactAgency(),
                "Legacy externalContactAgency from NO_ANSWER-only call must be stripped for citizen");
        assertNull(sanitizedLegacy.getExternalContactAt());
        assertEquals(1, sanitizedLegacy.getHandlingHistory().size());
        assertEquals("UBND đã mở lại vụ việc để tiếp tục xử lý", sanitizedLegacy.getHandlingHistory().get(0).getNote());
        assertNull(sanitizedLegacy.getHandlingHistory().get(0).getActorBadge());

        // 5. Legacy cluster with externalContactAgency saved in DB WITHOUT any recorded outcome (empty/null externalContacts or blank outcome)
        IssueClusterDto legacyNoOutcomeCluster = IssueClusterDto.builder()
                .clusterCode("CLUST-LEGACY-NO-OUTCOME")
                .category("TRAFFIC_ACCIDENT")
                .title("Sự cố cũ thiếu kết quả cuộc gọi")
                .status("IN_PROGRESS")
                .externalContactAgency("Công an Phường Cũ")
                .externalContactAt(java.time.OffsetDateTime.now())
                .externalContacts(null)
                .build();
        IssueClusterDto sanitizedNoOutcome = TwoStageTriageService.sanitizeForPublic(legacyNoOutcomeCluster);
        assertNull(sanitizedNoOutcome.getExternalContactAgency(),
                "Legacy record missing call outcome (externalContacts=null) must NOT show confirmed contact to citizen");
        assertNull(sanitizedNoOutcome.getExternalContactAt());

        IssueClusterDto legacyBlankOutcomeCluster = IssueClusterDto.builder()
                .clusterCode("CLUST-LEGACY-BLANK-OUTCOME")
                .category("TRAFFIC_ACCIDENT")
                .title("Sự cố cũ outcome rỗng")
                .status("IN_PROGRESS")
                .externalContactAgency("Công an Phường Cũ")
                .externalContactAt(java.time.OffsetDateTime.now())
                .externalContacts(List.of(
                        IssueClusterDto.ExternalContactEntry.builder()
                                .agency("Công an Phường Cũ")
                                .outcome("")
                                .build()
                ))
                .build();
        IssueClusterDto sanitizedBlankOutcome = TwoStageTriageService.sanitizeForPublic(legacyBlankOutcomeCluster);
        assertNull(sanitizedBlankOutcome.getExternalContactAgency(),
                "Legacy record with blank call outcome must NOT show confirmed contact to citizen");
        assertNull(sanitizedBlankOutcome.getExternalContactAt());
    }
}
