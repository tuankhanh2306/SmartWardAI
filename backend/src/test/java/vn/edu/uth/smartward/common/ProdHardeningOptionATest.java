package vn.edu.uth.smartward.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import vn.edu.uth.smartward.agent.AgentTraceRepository;
import vn.edu.uth.smartward.notification.NotificationDeliveryLogRepository;
import vn.edu.uth.smartward.triage.IssueCluster;
import vn.edu.uth.smartward.triage.IssueClusterRepository;
import vn.edu.uth.smartward.triage.SpatialIndexService;
import vn.edu.uth.smartward.vault.ZeroTrustVaultService;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ProdHardeningOptionATest {

    @Test
    @DisplayName("QueryCacheService.clearAllRagCache uses non-blocking Redis SCAN and never calls blocking KEYS *")
    @SuppressWarnings("unchecked")
    void clearAllRagCache_usesNonBlockingScan() {
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        Cursor<String> cursor = mock(Cursor.class);
        when(cursor.hasNext()).thenReturn(true, true, false);
        when(cursor.next()).thenReturn("smartward:cache:rag:v2:abc", "smartward:cache:rag:v2:def");
        when(redisTemplate.scan(any(ScanOptions.class))).thenReturn(cursor);

        QueryCacheService service = new QueryCacheService(redisTemplate, new ObjectMapper());
        service.clearAllRagCache();

        verify(redisTemplate).scan(any(ScanOptions.class));
        verify(redisTemplate).delete(argThat((java.util.Collection<String> c) -> c.size() == 2));
        verify(redisTemplate, never()).keys(anyString());
    }

    @Test
    @DisplayName("DataRetentionCleanupWorker purges expired vault docs, prunes RESOLVED Redis GEO, and deletes >90d logs")
    void retentionWorker_runsFullSweepSafely() {
        ZeroTrustVaultService vaultService = mock(ZeroTrustVaultService.class);
        IssueClusterRepository clusterRepo = mock(IssueClusterRepository.class);
        SpatialIndexService spatialIndex = mock(SpatialIndexService.class);
        NotificationDeliveryLogRepository deliveryRepo = mock(NotificationDeliveryLogRepository.class);
        AgentTraceRepository traceRepo = mock(AgentTraceRepository.class);

        when(vaultService.purgeExpiredVaultDocuments(100)).thenReturn(3);
        IssueCluster resolvedCluster = IssueCluster.builder()
                .clusterCode("CLUST_20261201_RESOLVED1")
                .status("RESOLVED")
                .build();
        when(clusterRepo.findByStatusOrderByLastReportedAtDesc(eq("RESOLVED"), any(Pageable.class)))
                .thenReturn(List.of(resolvedCluster));
        when(deliveryRepo.deleteByCreatedAtBefore(any(Instant.class))).thenReturn(12L);
        when(traceRepo.deleteByCreatedAtBefore(any(Instant.class))).thenReturn(7L);

        DataRetentionCleanupWorker worker = new DataRetentionCleanupWorker(
                vaultService, clusterRepo, spatialIndex, deliveryRepo, traceRepo);

        DataRetentionCleanupWorker.RetentionSweepResult res = worker.runRetentionSweep();

        assertEquals(3, res.purgedVaultDocuments());
        assertEquals(1, res.prunedRedisGeoClusters());
        assertEquals(12L, res.deletedNotificationLogs());
        assertEquals(7L, res.deletedAgentTraces());
        verify(spatialIndex).removeClusterLocation("CLUST_20261201_RESOLVED1");
    }

    @Test
    @DisplayName("DataRetentionCleanupWorker skips all operations when smartward.retention.enabled=false")
    void retentionWorker_respectsDisabledFlag() {
        ZeroTrustVaultService vaultService = mock(ZeroTrustVaultService.class);
        IssueClusterRepository clusterRepo = mock(IssueClusterRepository.class);
        SpatialIndexService spatialIndex = mock(SpatialIndexService.class);
        NotificationDeliveryLogRepository deliveryRepo = mock(NotificationDeliveryLogRepository.class);
        AgentTraceRepository traceRepo = mock(AgentTraceRepository.class);

        DataRetentionCleanupWorker worker = new DataRetentionCleanupWorker(
                vaultService, clusterRepo, spatialIndex, deliveryRepo, traceRepo);
        ReflectionTestUtils.setField(worker, "retentionEnabled", false);

        DataRetentionCleanupWorker.RetentionSweepResult res = worker.runRetentionSweep();

        assertEquals(0, res.purgedVaultDocuments());
        assertEquals(0, res.prunedRedisGeoClusters());
        verifyNoInteractions(vaultService, clusterRepo, spatialIndex, deliveryRepo, traceRepo);
    }
}
