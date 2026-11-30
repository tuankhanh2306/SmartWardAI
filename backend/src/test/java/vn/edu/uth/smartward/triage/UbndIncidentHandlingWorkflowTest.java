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

        // 3. UBND Officer explicitly confirms external agency contact ONLY after actually calling
        IssueClusterDto contacted = triageService.handleClusterUpdate(
                clusterCode,
                "IN_PROGRESS",
                null,
                null,
                true,
                "Công an Phường Long Xuyên",
                "Đã gọi báo trực ban hỗ trợ phân luồng giao thông trong lúc vá mặt đường.",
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
            assertEquals(3, tracked.getHandlingHistory().size());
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
}
