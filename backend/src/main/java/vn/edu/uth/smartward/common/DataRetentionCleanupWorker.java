package vn.edu.uth.smartward.common;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.smartward.agent.AgentTraceRepository;
import vn.edu.uth.smartward.notification.NotificationDeliveryLogRepository;
import vn.edu.uth.smartward.triage.IssueCluster;
import vn.edu.uth.smartward.triage.IssueClusterRepository;
import vn.edu.uth.smartward.triage.SpatialIndexService;
import vn.edu.uth.smartward.vault.ZeroTrustVaultService;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Scheduled Data Retention & Storage Hygiene Worker (Option A Production Hardening).
 * - Purges expired Zero-Trust Vault documents (MinIO ciphertext first, then PostgreSQL row)
 * - Removes RESOLVED clusters from Redis GEO so smartward:geo:clusters stays bounded under 100MB noeviction
 * - Prunes operational notification_delivery_logs and agent_traces older than retention window (default 90 days)
 * NEVER touches immutable audit_log, citizen_dossiers, or issue_clusters records.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataRetentionCleanupWorker {

    private static final int DEFAULT_VAULT_BATCH_LIMIT = 100;
    private static final int DEFAULT_GEO_PRUNE_LIMIT = 500;

    private final ZeroTrustVaultService zeroTrustVaultService;
    private final IssueClusterRepository issueClusterRepository;
    private final SpatialIndexService spatialIndexService;
    private final NotificationDeliveryLogRepository notificationDeliveryLogRepository;
    private final AgentTraceRepository agentTraceRepository;

    @Value("${smartward.retention.enabled:true}")
    private boolean retentionEnabled = true;

    @Value("${smartward.retention.log-days:90}")
    private int logRetentionDays = 90;

    @Scheduled(cron = "${smartward.retention.cron:0 15 3 * * *}")
    @Transactional
    public RetentionSweepResult runRetentionSweep() {
        if (!retentionEnabled) {
            return new RetentionSweepResult(0, 0, 0L, 0L);
        }

        int purgedVault = 0;
        try {
            purgedVault = zeroTrustVaultService.purgeExpiredVaultDocuments(DEFAULT_VAULT_BATCH_LIMIT);
        } catch (Exception ex) {
            log.warn("Retention sweep failed during expired Vault purge: {}", ex.getMessage());
        }

        int prunedGeo = 0;
        try {
            List<IssueCluster> resolved = issueClusterRepository.findByStatusOrderByLastReportedAtDesc(
                    "RESOLVED", PageRequest.of(0, DEFAULT_GEO_PRUNE_LIMIT));
            if (resolved != null) {
                for (IssueCluster cluster : resolved) {
                    if (cluster.getClusterCode() != null && !cluster.getClusterCode().isBlank()) {
                        spatialIndexService.removeClusterLocation(cluster.getClusterCode());
                        prunedGeo++;
                    }
                }
            }
        } catch (Exception ex) {
            log.warn("Retention sweep failed during Redis GEO cleanup: {}", ex.getMessage());
        }

        int safeDays = Math.max(7, logRetentionDays);
        Instant cutoff = Instant.now().minus(safeDays, ChronoUnit.DAYS);

        long deletedDeliveryLogs = 0L;
        try {
            deletedDeliveryLogs = notificationDeliveryLogRepository.deleteByCreatedAtBefore(cutoff);
        } catch (Exception ex) {
            log.warn("Retention sweep failed pruning notification_delivery_logs: {}", ex.getMessage());
        }

        long deletedAgentTraces = 0L;
        try {
            deletedAgentTraces = agentTraceRepository.deleteByCreatedAtBefore(cutoff);
        } catch (Exception ex) {
            log.warn("Retention sweep failed pruning agent_traces: {}", ex.getMessage());
        }

        if (purgedVault > 0 || prunedGeo > 0 || deletedDeliveryLogs > 0 || deletedAgentTraces > 0) {
            log.info("Retention sweep completed: vaultPurged={}, redisGeoPruned={}, deliveryLogsDeleted={}, agentTracesDeleted={} (cutoffDays={})",
                    purgedVault, prunedGeo, deletedDeliveryLogs, deletedAgentTraces, safeDays);
        }
        return new RetentionSweepResult(purgedVault, prunedGeo, deletedDeliveryLogs, deletedAgentTraces);
    }

    public record RetentionSweepResult(
            int purgedVaultDocuments,
            int prunedRedisGeoClusters,
            long deletedNotificationLogs,
            long deletedAgentTraces
    ) {}
}
