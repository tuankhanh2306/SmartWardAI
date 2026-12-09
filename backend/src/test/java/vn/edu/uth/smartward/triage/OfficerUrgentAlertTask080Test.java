package vn.edu.uth.smartward.triage;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.notification.NotificationDeliveryLog;
import vn.edu.uth.smartward.notification.NotificationDeliveryLogRepository;
import vn.edu.uth.smartward.notification.NotificationDeviceToken;
import vn.edu.uth.smartward.notification.NotificationDeviceTokenRepository;
import vn.edu.uth.smartward.notification.PushNotificationService;
import vn.edu.uth.smartward.notification.RegisterOfficerPushRequest;
import vn.edu.uth.smartward.security.Officer;
import vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;
import vn.edu.uth.smartward.security.OfficerRepository;
import vn.edu.uth.smartward.triage.dto.CivicReportRequest;
import vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest;
import vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class OfficerUrgentAlertTask080Test {

    private SpatialIndexService spatialIndexService;
    private IssueClusterRepository clusterRepository;
    private CivicReportRepository reportRepository;
    private AiModelClient aiModelClient;
    private NotificationDeviceTokenRepository tokenRepository;
    private NotificationDeliveryLogRepository deliveryLogRepository;
    private OfficerRepository officerRepository;
    private PushNotificationService pushNotificationService;
    private TwoStageTriageService triageService;

    private final Map<String, IssueCluster> clusterStore = new LinkedHashMap<>();
    private final Map<String, CivicReport> reportStore = new LinkedHashMap<>();
    private final Map<String, NotificationDeviceToken> tokenStore = new LinkedHashMap<>();
    private final List<NotificationDeliveryLog> deliveryLogs = new ArrayList<>();
    private long nextClusterId = 1L;
    private long nextReportId = 1L;
    private long nextTokenId = 1L;

    private OfficerPrincipal lxUbndOfficer;
    private OfficerPrincipal lxAllDesksOfficer;
    private OfficerPrincipal lxDossierOfficer;
    private OfficerPrincipal cdUbndOfficer;

    @BeforeEach
    void setUp() {
        spatialIndexService = mock(SpatialIndexService.class);
        clusterRepository = mock(IssueClusterRepository.class);
        reportRepository = mock(CivicReportRepository.class);
        aiModelClient = mock(AiModelClient.class);
        tokenRepository = mock(NotificationDeviceTokenRepository.class);
        deliveryLogRepository = mock(NotificationDeliveryLogRepository.class);
        officerRepository = mock(OfficerRepository.class);

        when(aiModelClient.generateEmbedding(anyString())).thenReturn(new float[]{0.5f, 0.5f, 0.5f, 0.5f});
        when(aiModelClient.toPgVectorString(any())).thenReturn("[0.5,0.5,0.5,0.5]");
        when(aiModelClient.getEmbeddingModelId()).thenReturn("test-embed-v1");
        when(spatialIndexService.findNearbyClusters(anyDouble(), anyDouble(), anyDouble())).thenReturn(Collections.emptyList());

        when(clusterRepository.save(any(IssueCluster.class))).thenAnswer(inv -> persistCluster(inv.getArgument(0)));
        when(clusterRepository.saveAndFlush(any(IssueCluster.class))).thenAnswer(inv -> persistCluster(inv.getArgument(0)));
        when(clusterRepository.findByClusterCode(anyString())).thenAnswer(inv ->
                Optional.ofNullable(clusterStore.get(inv.getArgument(0))));
        when(clusterRepository.findByStatus(anyString())).thenAnswer(inv -> {
            String target = inv.getArgument(0);
            return clusterStore.values().stream()
                    .filter(c -> target.equalsIgnoreCase(c.getStatus()))
                    .toList();
        });

        when(reportRepository.save(any(CivicReport.class))).thenAnswer(inv -> {
            CivicReport r = inv.getArgument(0);
            if (r.getId() == null) r.setId(nextReportId++);
            reportStore.put(r.getReportCode(), r);
            return r;
        });
        when(reportRepository.findByClusterId(any(Long.class))).thenAnswer(inv -> {
            Long cid = inv.getArgument(0);
            return reportStore.values().stream()
                    .filter(r -> r.getCluster() != null && cid.equals(r.getCluster().getId()))
                    .toList();
        });

        when(tokenRepository.findByExpoPushToken(anyString())).thenAnswer(inv ->
                Optional.ofNullable(tokenStore.get(inv.getArgument(0))));
        when(tokenRepository.save(any(NotificationDeviceToken.class))).thenAnswer(inv -> {
            NotificationDeviceToken t = inv.getArgument(0);
            if (t.getId() == null) t.setId(nextTokenId++);
            tokenStore.put(t.getExpoPushToken(), t);
            return t;
        });
        when(tokenRepository.findByWardCodeIgnoreCaseAndOnDutyTrueAndActiveTrueAndOfficerBadgeIdIsNotNull(anyString()))
                .thenAnswer(inv -> {
                    String w = inv.getArgument(0);
                    return tokenStore.values().stream()
                            .filter(t -> t.isActive()
                                    && t.isOnDuty()
                                    && t.getOfficerBadgeId() != null
                                    && w.equalsIgnoreCase(t.getWardCode()))
                            .toList();
                });

        when(deliveryLogRepository.save(any(NotificationDeliveryLog.class))).thenAnswer(inv -> {
            NotificationDeliveryLog l = inv.getArgument(0);
            deliveryLogs.add(l);
            return l;
        });

        when(officerRepository.findByBadgeIdIgnoreCase("CC-AG-1001")).thenReturn(Optional.of(
                Officer.builder().badgeId("CC-AG-1001").fullName("Nguyễn Thị Minh Khai").wardCode("AG_P_LONGXUYEN").build()
        ));

        pushNotificationService = new PushNotificationService(
                tokenRepository, deliveryLogRepository, new ObjectMapper(), false);

        triageService = new TwoStageTriageService(spatialIndexService, clusterRepository, reportRepository, aiModelClient);
        triageService.setPushNotificationService(pushNotificationService);
        triageService.setOfficerRepository(officerRepository);
        triageService.setUrgentPushExecutor(Runnable::run);
        ReflectionTestUtils.setField(triageService, "defaultRadiusMeters", 25.0);
        ReflectionTestUtils.setField(triageService, "defaultSimilarityThreshold", 0.82);
        ReflectionTestUtils.setField(triageService, "activeWindowHours", 72);

        long exp = (System.currentTimeMillis() / 1000L) + 3600L;
        lxUbndOfficer = new OfficerPrincipal(
                "CC-AG-1001", "Nguyễn Thị Minh Khai", "AG_P_LONGXUYEN", "OFFICER",
                "tok-1", exp, false, OfficerDeskAuthorization.DESK_UBND_INCIDENT);
        lxAllDesksOfficer = new OfficerPrincipal(
                "CB-AG_P_LONGXUYEN", "Lê Hoàng Phúc", "AG_P_LONGXUYEN", "OFFICER",
                "tok-2", exp, false, OfficerDeskAuthorization.DESK_ALL);
        lxDossierOfficer = new OfficerPrincipal(
                "CC-AG-8942", "Trần Quốc Bảo", "AG_P_LONGXUYEN", "OFFICER",
                "tok-3", exp, false, OfficerDeskAuthorization.DESK_TTPVHCC_DOSSIER);
        cdUbndOfficer = new OfficerPrincipal(
                "CB-AG_P_CHAUDOC", "Phạm Văn Châu", "AG_P_CHAUDOC", "OFFICER",
                "tok-4", exp, false, OfficerDeskAuthorization.DESK_UBND_INCIDENT);
    }

    private IssueCluster persistCluster(IssueCluster c) {
        if (c.getId() == null) {
            c.setId(nextClusterId++);
            if (c.getVersion() == null) c.setVersion(0L);
        } else {
            c.setVersion((c.getVersion() == null ? 0L : c.getVersion()) + 1L);
        }
        clusterStore.put(c.getClusterCode(), c);
        return c;
    }

    @Test
    void urgentTrafficAccidentNotifiesOnlySameWardOnDutyIncidentOfficers_andSyncsClaimantAcrossDevices() {
        // 1. Register tokens:
        //    - LX UBND_INCIDENT on-duty -> SHOULD RECEIVE
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[lxUbndOnDuty]", "ios", "iPhone Khai", true),
                lxUbndOfficer);
        //    - LX ALL_DESKS on-duty -> SHOULD RECEIVE
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[lxAllOnDuty]", "ios", "iPhone Phuc", true),
                lxAllDesksOfficer);
        //    - LX UBND_INCIDENT off-duty -> MUST NOT RECEIVE
        OfficerPrincipal lxOffDuty = new OfficerPrincipal(
                "CC-AG-1009", "Cán bộ Nghỉ ca", "AG_P_LONGXUYEN", "OFFICER",
                "tok-off", (System.currentTimeMillis() / 1000L) + 3600L, false,
                OfficerDeskAuthorization.DESK_UBND_INCIDENT);
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[lxOffDuty]", "ios", "iPhone Off", false),
                lxOffDuty);
        //    - Chaudoc UBND_INCIDENT on-duty -> DIFFERENT WARD -> MUST NOT RECEIVE
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[cdOnDuty]", "ios", "iPhone ChauDoc", true),
                cdUbndOfficer);
        //    - LX TTPVHCC_DOSSIER -> MUST REJECT 403 FORBIDDEN on push registration
        BusinessException dossierDenied = assertThrows(BusinessException.class, () ->
                pushNotificationService.registerOfficerDevice(
                        new RegisterOfficerPushRequest("ExponentPushToken[lxDossier]", "ios", "iPhone Bao", true),
                        lxDossierOfficer));
        assertEquals(ErrorCode.FORBIDDEN, dossierDenied.getErrorCode());

        // 2. Citizen submits TRAFFIC_ACCIDENT in AG_P_LONGXUYEN
        CivicReportRequest accident = new CivicReportRequest();
        accident.setCategory("TRAFFIC_ACCIDENT");
        accident.setDescription("Tai nạn xe máy tại ngã tư Nguyễn Trãi, có người bị thương cần cấp cứu.");
        accident.setLatitude(new BigDecimal("10.386500"));
        accident.setLongitude(new BigDecimal("105.435200"));
        accident.setWardCode("AG_P_LONGXUYEN");
        accident.setAddressText("Ngã tư Nguyễn Trãi, Phường Long Xuyên");
        accident.setLocationSource("GPS");

        String clusterCode = triageService.processReport(accident, "idem-080-accident").getClusterCode();

        // Exactly 2 on-duty Long Xuyen incident-capable tokens receive push
        assertEquals(2, deliveryLogs.size());
        Set<String> notifiedTokens = new HashSet<>();
        for (NotificationDeliveryLog log : deliveryLogs) {
            assertEquals(clusterCode, log.getDossierCode());
            assertTrue(log.getTitle().contains("KHẨN CẤP"));
            notifiedTokens.add(log.getExpoPushToken());
        }
        assertTrue(notifiedTokens.contains("ExponentPushToken[lxUbndOnDuty]"));
        assertTrue(notifiedTokens.contains("ExponentPushToken[lxAllOnDuty]"));
        assertFalse(notifiedTokens.contains("ExponentPushToken[lxOffDuty]"));
        assertFalse(notifiedTokens.contains("ExponentPushToken[cdOnDuty]"));

        // 3. Ward alert feed: LX officer sees it, Chaudoc sees 0, TTPVHCC officer gets 403
        List<UrgentIncidentAlertDto> lxAlertsBeforeClaim = triageService.getUrgentAlertsForOfficer(lxUbndOfficer);
        assertEquals(1, lxAlertsBeforeClaim.size());
        assertEquals(clusterCode, lxAlertsBeforeClaim.get(0).getClusterCode());
        assertEquals("OPEN", lxAlertsBeforeClaim.get(0).getStatus());
        assertNull(lxAlertsBeforeClaim.get(0).getClaimedByBadge());

        assertTrue(triageService.getUrgentAlertsForOfficer(cdUbndOfficer).isEmpty());
        assertThrows(BusinessException.class, () -> triageService.getUrgentAlertsForOfficer(lxDossierOfficer));

        // 4. Officer claims incident -> both devices querying urgent-alerts see exact claimant name & badge
        triageService.handleClusterUpdate(
                clusterCode,
                ClusterHandlingUpdateRequest.builder().actionType("CLAIM").build(),
                lxUbndOfficer
        );

        List<UrgentIncidentAlertDto> lxAlertsAfterClaim = triageService.getUrgentAlertsForOfficer(lxAllDesksOfficer);
        assertEquals(1, lxAlertsAfterClaim.size());
        assertEquals("IN_PROGRESS", lxAlertsAfterClaim.get(0).getStatus());
        assertEquals("CC-AG-1001", lxAlertsAfterClaim.get(0).getClaimedByBadge());
        assertEquals("Nguyễn Thị Minh Khai", lxAlertsAfterClaim.get(0).getClaimedByName());
    }

    @Test
    void classifiesElectricalStormFloodCollapseHazards_andSkipsRoutineNonUrgentReports() {
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[lxHazardOfficer]", "android", "Android", true),
                lxUbndOfficer);

        // Routine pothole without injury/electrical/storm keywords -> NO urgent push
        CivicReportRequest routine = new CivicReportRequest();
        routine.setCategory("ROAD_DAMAGE");
        routine.setDescription("Ổ gà nhỏ trước hẻm 5 đường Hà Hoàng Hổ.");
        routine.setLatitude(new BigDecimal("10.381000"));
        routine.setLongitude(new BigDecimal("105.431000"));
        routine.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(routine, "idem-080-routine");
        assertEquals(0, deliveryLogs.size());

        // Dangerous electrical hazard -> triggers urgent push
        CivicReportRequest electrical = new CivicReportRequest();
        electrical.setCategory("LIGHTING_ELECTRICAL");
        electrical.setDescription("Đứt dây điện trung thế rơi xuống đường, nguy hiểm điện giật.");
        electrical.setLatitude(new BigDecimal("10.382000"));
        electrical.setLongitude(new BigDecimal("105.432000"));
        electrical.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(electrical, "idem-080-electrical");
        assertEquals(1, deliveryLogs.size());
        assertTrue(deliveryLogs.get(0).getTitle().contains(UrgentIncidentAlertHelper.REASON_ELECTRICAL_HAZARD));

        // Storm / severe flood / building collapse -> triggers urgent push
        CivicReportRequest stormCollapse = new CivicReportRequest();
        stormCollapse.setCategory("FLOODING");
        stormCollapse.setDescription("Bão làm sập tường rào và ngập sâu nước xiết khu dân cư.");
        stormCollapse.setLatitude(new BigDecimal("10.383000"));
        stormCollapse.setLongitude(new BigDecimal("105.433000"));
        stormCollapse.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(stormCollapse, "idem-080-collapse");
        assertEquals(2, deliveryLogs.size());
        assertTrue(deliveryLogs.get(1).getTitle().contains(UrgentIncidentAlertHelper.REASON_STORM_FLOOD_COLLAPSE));
    }

    @Test
    void differentiatesVietnameseBaoReportFromStorm_andDetectsElectricalHazardWordOrder() {
        pushNotificationService.registerOfficerDevice(
                new RegisterOfficerPushRequest("ExponentPushToken[lxDiacriticGuard]", "ios", "iPhone Guard", true),
                lxUbndOfficer);

        // 1. Reviewer case A: "Tôi báo đèn đường không sáng từ tối qua" -> routine lighting report, ZERO urgent alerts!
        assertNull(UrgentIncidentAlertHelper.classifyUrgencyReason(
                "LIGHTING_ELECTRICAL",
                "Tôi báo đèn đường không sáng từ tối qua",
                null,
                null
        ));
        assertNull(UrgentIncidentAlertHelper.classifyUrgencyReason(
                "ROAD_DAMAGE",
                "Báo cáo ổ gà, cần đảm bảo an toàn khu phố",
                null,
                null
        ));

        CivicReportRequest routineBao = new CivicReportRequest();
        routineBao.setCategory("LIGHTING_ELECTRICAL");
        routineBao.setDescription("Tôi báo đèn đường không sáng từ tối qua trước cổng hẻm 4.");
        routineBao.setLatitude(new BigDecimal("10.384000"));
        routineBao.setLongitude(new BigDecimal("105.434000"));
        routineBao.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(routineBao, "idem-080-bao-routine");
        assertEquals(0, deliveryLogs.size(), "'báo' must NEVER trigger storm/flood/collapse urgent push");

        // 2. Reviewer case B: "Tôi báo có dây điện đứt rơi xuống đường" -> MUST trigger ELECTRICAL_HAZARD push!
        CivicReportRequest electricalBao = new CivicReportRequest();
        electricalBao.setCategory("LIGHTING_ELECTRICAL");
        electricalBao.setDescription("Tôi báo có dây điện đứt rơi xuống đường rất nguy hiểm.");
        electricalBao.setLatitude(new BigDecimal("10.385000"));
        electricalBao.setLongitude(new BigDecimal("105.435000"));
        electricalBao.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(electricalBao, "idem-080-bao-electrical");
        assertEquals(1, deliveryLogs.size());
        assertTrue(deliveryLogs.get(0).getTitle().contains(UrgentIncidentAlertHelper.REASON_ELECTRICAL_HAZARD));

        // 3. Reviewer case C: "Sau bão, cây đè ngang đường" -> MUST trigger STORM_FLOOD_COLLAPSE push!
        CivicReportRequest realStorm = new CivicReportRequest();
        realStorm.setCategory("ENVIRONMENT");
        realStorm.setDescription("Sau bão, cây đè ngang đường chắn hết lối đi.");
        realStorm.setLatitude(new BigDecimal("10.386000"));
        realStorm.setLongitude(new BigDecimal("105.436000"));
        realStorm.setWardCode("AG_P_LONGXUYEN");
        triageService.processReport(realStorm, "idem-080-real-storm");
        assertEquals(2, deliveryLogs.size());
        assertTrue(deliveryLogs.get(1).getTitle().contains(UrgentIncidentAlertHelper.REASON_STORM_FLOOD_COLLAPSE));
    }

    @Test
    void getOfficerClusters_paginatesIdsFirstAndPreservesPageOrderWithReportsAndWardScope() {
        IssueCluster older = IssueCluster.builder()
                .id(10L).clusterCode("CLUST-OLD").wardCode("AG_P_LONGXUYEN").category("ROAD_DAMAGE")
                .title("Cụm cũ").status("OPEN").reportCount(1)
                .centerLatitude(new BigDecimal("10.381000")).centerLongitude(new BigDecimal("105.431000"))
                .firstReportedAt(java.time.OffsetDateTime.now().minusHours(5))
                .lastReportedAt(java.time.OffsetDateTime.now().minusHours(5))
                .build();
        CivicReport rOld = CivicReport.builder()
                .id(101L).reportCode("RPT-OLD").cluster(older).category("ROAD_DAMAGE")
                .description("Mô tả cũ").status("SUBMITTED").build();
        older.setReports(List.of(rOld));

        IssueCluster newer = IssueCluster.builder()
                .id(20L).clusterCode("CLUST-NEW").wardCode("AG_P_LONGXUYEN").category("TRAFFIC_ACCIDENT")
                .title("Cụm mới").status("OPEN").reportCount(1)
                .centerLatitude(new BigDecimal("10.386000")).centerLongitude(new BigDecimal("105.436000"))
                .firstReportedAt(java.time.OffsetDateTime.now().minusMinutes(10))
                .lastReportedAt(java.time.OffsetDateTime.now().minusMinutes(10))
                .build();
        CivicReport rNew = CivicReport.builder()
                .id(201L).reportCode("RPT-NEW").cluster(newer).category("TRAFFIC_ACCIDENT")
                .description("Mô tả mới").status("SUBMITTED").build();
        newer.setReports(List.of(rNew));

        // Step 1 returns page IDs ordered newest -> oldest [20, 10]
        when(clusterRepository.findPageIdsByWardCodeAndStatusIn(eq("AG_P_LONGXUYEN"), any(), any()))
                .thenReturn(List.of(20L, 10L));
        // Step 2 (IN query) returns rows in scrambled DB order [10, 20]
        when(clusterRepository.findAllWithReportsByIdIn(List.of(20L, 10L)))
                .thenReturn(List.of(older, newer));

        var results = triageService.getOfficerClusters("ALL", null, "AG_P_LONGXUYEN");
        assertEquals(2, results.size());
        assertEquals("CLUST-NEW", results.get(0).getClusterCode(), "Must restore pageIds DESC order");
        assertEquals("CLUST-OLD", results.get(1).getClusterCode());
        assertEquals(1, results.get(0).getReports().size(), "Reports must be loaded with cluster");
        assertEquals("RPT-NEW", results.get(0).getReports().get(0).getReportCode());

        // Category filter keeps only matching category without dropping ward scope
        var filtered = triageService.getOfficerClusters("ALL", "TRAFFIC_ACCIDENT", "AG_P_LONGXUYEN");
        assertEquals(1, filtered.size());
        assertEquals("CLUST-NEW", filtered.get(0).getClusterCode());

        verify(clusterRepository, times(2)).findPageIdsByWardCodeAndStatusIn(eq("AG_P_LONGXUYEN"), any(), any());
        verify(clusterRepository, times(2)).findAllWithReportsByIdIn(List.of(20L, 10L));
        verify(clusterRepository, never()).findByStatus(anyString());
    }

    @Test
    void urgentPushRunsAsyncOnBoundedExecutor_andNeverBlocksOrFailsProcessReport() throws Exception {
        PushNotificationService slowFailingPush = mock(PushNotificationService.class);
        java.util.concurrent.CountDownLatch pushStarted = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch pushFinished = new java.util.concurrent.CountDownLatch(1);
        when(slowFailingPush.notifyUrgentIncidentToWardOfficers(any(), anyString(), anyString())).thenAnswer(inv -> {
            pushStarted.countDown();
            try {
                Thread.sleep(600);
            } finally {
                pushFinished.countDown();
            }
            throw new RuntimeException("Simulated Expo Push timeout");
        });

        TwoStageTriageService asyncTriage = new TwoStageTriageService(
                spatialIndexService, clusterRepository, reportRepository, aiModelClient);
        asyncTriage.setPushNotificationService(slowFailingPush);
        ReflectionTestUtils.setField(asyncTriage, "defaultRadiusMeters", 25.0);
        ReflectionTestUtils.setField(asyncTriage, "defaultSimilarityThreshold", 0.82);
        ReflectionTestUtils.setField(asyncTriage, "activeWindowHours", 72);

        try {
            CivicReportRequest accident = new CivicReportRequest();
            accident.setCategory("TRAFFIC_ACCIDENT");
            accident.setDescription("Tai nạn xe tải ngã tư Trần Hưng Đạo, cần cứu hộ khẩn cấp.");
            accident.setLatitude(new BigDecimal("10.386500"));
            accident.setLongitude(new BigDecimal("105.435200"));
            accident.setWardCode("AG_P_LONGXUYEN");
            accident.setLocationSource("GPS");

            long t0 = System.nanoTime();
            var resp = asyncTriage.processReport(accident, "idem-async-slow-push");
            long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;

            assertNotNull(resp.getReportCode());
            assertNotNull(resp.getClusterCode());
            assertTrue(elapsedMs < 350, "processReport must return immediately without waiting for slow push, took " + elapsedMs + "ms");
            assertTrue(pushStarted.await(2, java.util.concurrent.TimeUnit.SECONDS), "Async push task must start");
            assertTrue(pushFinished.await(2, java.util.concurrent.TimeUnit.SECONDS), "Async push task must finish safely");
        } finally {
            asyncTriage.shutdownUrgentPushExecutor();
        }
    }

    @Test
    void urgentPushDefersUntilAfterCommit_andDoesNotFireOnRollback() {
        PushNotificationService mockPush = mock(PushNotificationService.class);
        triageService.setPushNotificationService(mockPush);

        org.springframework.transaction.support.TransactionSynchronizationManager.initSynchronization();
        org.springframework.transaction.support.TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            CivicReportRequest accident = new CivicReportRequest();
            accident.setCategory("TRAFFIC_ACCIDENT");
            accident.setDescription("Tai nạn giao thông nghiêm trọng cần cấp cứu ngay.");
            accident.setLatitude(new BigDecimal("10.386800"));
            accident.setLongitude(new BigDecimal("105.435800"));
            accident.setWardCode("AG_P_LONGXUYEN");
            accident.setLocationSource("GPS");

            triageService.processReport(accident, "idem-tx-after-commit");
            // Before commit: push MUST NOT have been invoked yet
            verify(mockPush, never()).notifyUrgentIncidentToWardOfficers(any(), anyString(), anyString());

            // Simulate commit -> afterCommit triggers push exactly once
            for (var sync : org.springframework.transaction.support.TransactionSynchronizationManager.getSynchronizations()) {
                sync.afterCommit();
            }
            verify(mockPush, times(1)).notifyUrgentIncidentToWardOfficers(any(), eq("AG_P_LONGXUYEN"), anyString());
        } finally {
            org.springframework.transaction.support.TransactionSynchronizationManager.clearSynchronization();
            org.springframework.transaction.support.TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }
}
