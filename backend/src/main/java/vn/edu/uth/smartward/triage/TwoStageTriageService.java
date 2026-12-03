package vn.edu.uth.smartward.triage;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.smartward.ai.AiModelClient;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.geo.GeoValidationResult;
import vn.edu.uth.smartward.geo.GeoValidatorService;
import vn.edu.uth.smartward.triage.dto.CivicReportRequest;
import vn.edu.uth.smartward.triage.dto.CivicReportResponse;
import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Two-Stage Spatial-Semantic Incident Triage Engine.
 * Phase 1: Spatial Candidate Discovery via Redis GEO (Radius R meters)
 * Phase 2: Category Match & Cosine Semantic Similarity (Threshold tau)
 */
@Slf4j
@Service
public class TwoStageTriageService {

    private final SpatialIndexService spatialIndexService;
    private final IssueClusterRepository clusterRepository;
    private final CivicReportRepository reportRepository;
    private final AiModelClient aiModelClient;
    private final GeoValidatorService geoValidatorService;

    public TwoStageTriageService(SpatialIndexService spatialIndexService,
                                IssueClusterRepository clusterRepository,
                                CivicReportRepository reportRepository,
                                AiModelClient aiModelClient) {
        this(spatialIndexService, clusterRepository, reportRepository, aiModelClient, null);
    }

    @Autowired
    public TwoStageTriageService(SpatialIndexService spatialIndexService,
                                IssueClusterRepository clusterRepository,
                                CivicReportRepository reportRepository,
                                AiModelClient aiModelClient,
                                GeoValidatorService geoValidatorService) {
        this.spatialIndexService = spatialIndexService;
        this.clusterRepository = clusterRepository;
        this.reportRepository = reportRepository;
        this.aiModelClient = aiModelClient;
        this.geoValidatorService = geoValidatorService;
    }

    @Value("${smartward.triage.default-radius-meters:25.0}")
    private double defaultRadiusMeters;

    @Value("${smartward.triage.default-similarity-threshold:0.82}")
    private double defaultSimilarityThreshold;

    @Value("${smartward.triage.active-window-hours:72}")
    private int activeWindowHours;

    private static final String IDEMPOTENCY_REDIS_PREFIX = "smartward:triage:idempotency:";
    private static final Duration IDEMPOTENCY_TTL = Duration.ofHours(24);
    static final int MAX_IDEMPOTENCY_CACHE_SIZE = 1000;
    private static final int IDEMPOTENCY_STRIPE_COUNT = 64;

    private final Object[] idempotencyStripes = createStripes(IDEMPOTENCY_STRIPE_COUNT);

    private static Object[] createStripes(int count) {
        Object[] arr = new Object[count];
        for (int i = 0; i < count; i++) {
            arr[i] = new Object();
        }
        return arr;
    }

    @Autowired(required = false)
    private StringRedisTemplate stringRedisTemplate;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    @Autowired(required = false)
    private vn.edu.uth.smartward.notification.PushNotificationService pushNotificationService;

    @Autowired(required = false)
    private vn.edu.uth.smartward.security.OfficerRepository officerRepository;

    void setPushNotificationService(vn.edu.uth.smartward.notification.PushNotificationService pushNotificationService) {
        this.pushNotificationService = pushNotificationService;
    }

    void setOfficerRepository(vn.edu.uth.smartward.security.OfficerRepository officerRepository) {
        this.officerRepository = officerRepository;
    }

    private final Map<String, CivicReportResponse> idempotencyCache = new ConcurrentHashMap<>();

    void setIdempotencyDependencies(StringRedisTemplate stringRedisTemplate, ObjectMapper objectMapper) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.objectMapper = objectMapper;
    }

    int getIdempotencyCacheSize() {
        return idempotencyCache.size();
    }

    private CivicReportResponse lookupIdempotentResponse(String key) {
        if (stringRedisTemplate != null && objectMapper != null) {
            try {
                String raw = stringRedisTemplate.opsForValue().get(IDEMPOTENCY_REDIS_PREFIX + key);
                if (raw != null && !raw.isBlank()) {
                    return objectMapper.readValue(raw, CivicReportResponse.class);
                }
            } catch (Exception e) {
                log.warn("Redis idempotency lookup failed for key '{}', falling back to memory cache: {}",
                        key, e.getMessage());
            }
        }
        return idempotencyCache.get(key);
    }

    private void storeIdempotentResponse(String key, CivicReportResponse response) {
        if (response == null) {
            return;
        }
        if (stringRedisTemplate != null && objectMapper != null) {
            try {
                String json = objectMapper.writeValueAsString(response);
                stringRedisTemplate.opsForValue().set(IDEMPOTENCY_REDIS_PREFIX + key, json, IDEMPOTENCY_TTL);
            } catch (Exception e) {
                log.warn("Redis idempotency write failed for key '{}' (DB save preserved): {}",
                        key, e.getMessage());
            }
        }
        if (idempotencyCache.size() >= MAX_IDEMPOTENCY_CACHE_SIZE) {
            idempotencyCache.clear();
        }
        idempotencyCache.put(key, response);
    }

    public static String normalizeCategory(String rawCategory) {
        if (rawCategory == null || rawCategory.isBlank()) {
            return "ROAD_DAMAGE";
        }
        String upper = rawCategory.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case "LIGHTING", "LIGHTING_ELECTRICAL", "ELECTRICAL" -> "LIGHTING_ELECTRICAL";
            case "SECURITY", "ORDER_SECURITY", "PUBLIC_ORDER" -> "ORDER_SECURITY";
            case "GARBAGE", "ENVIRONMENT", "SANITATION" -> "ENVIRONMENT";
            case "FLOOD", "FLOODING" -> "FLOODING";
            case "ROAD", "ROAD_DAMAGE", "INFRASTRUCTURE" -> "ROAD_DAMAGE";
            case "TRAFFIC_ACCIDENT", "TRAFFIC", "ACCIDENT" -> "TRAFFIC_ACCIDENT";
            default -> upper;
        };
    }

    public static final String PUBLIC_REOPEN_MESSAGE = "UBND đã mở lại vụ việc để tiếp tục xử lý";

    private static final Set<String> PUBLIC_HISTORY_ALLOWED_ACTIONS = Set.of(
            "CITIZEN_FEEDBACK",
            "RESOLVED",
            "CLAIMED_IN_PROGRESS",
            "REOPENED",
            "STATUS_UPDATED"
    );

    public static IssueClusterDto sanitizeForPublic(IssueClusterDto dto) {
        if (dto == null) {
            return null;
        }
        BigDecimal roundedLat = dto.getCenterLatitude() != null
                ? dto.getCenterLatitude().setScale(3, RoundingMode.HALF_UP)
                : null;
        BigDecimal roundedLon = dto.getCenterLongitude() != null
                ? dto.getCenterLongitude().setScale(3, RoundingMode.HALF_UP)
                : null;
        List<IssueClusterDto.HandlingHistoryEntry> publicHistory = dto.getHandlingHistory() == null
                ? null
                : dto.getHandlingHistory().stream()
                .filter(h -> h != null
                        && !"INTERNAL".equalsIgnoreCase(h.getVisibility())
                        && h.getAction() != null
                        && PUBLIC_HISTORY_ALLOWED_ACTIONS.contains(h.getAction().trim().toUpperCase(Locale.ROOT)))
                .map(h -> {
                    boolean isReopened = "REOPENED".equalsIgnoreCase(h.getAction().trim());
                    return IssueClusterDto.HandlingHistoryEntry.builder()
                            .timestamp(h.getTimestamp())
                            .actorBadge(isReopened ? null : h.getActorBadge())
                            .action(h.getAction())
                            .status(h.getStatus())
                            .assignedUnit(h.getAssignedUnit())
                            .assignedToOfficer(null)
                            .visibility("PUBLIC")
                            .note(isReopened ? PUBLIC_REOPEN_MESSAGE : h.getNote())
                            .build();
                })
                .toList();

        // Only expose "đã xác nhận liên hệ" to citizens when an external agency actually confirmed receipt (CONFIRMED_RECEIVED).
        // Legacy clusters that have externalContactAgency saved WITHOUT any recorded CONFIRMED_RECEIVED outcome
        // (empty/null externalContacts or missing outcome) MUST NOT claim confirmed external contact to citizens.
        String publicExternalAgency = null;
        OffsetDateTime publicExternalAt = null;
        if (dto.getExternalContacts() != null && !dto.getExternalContacts().isEmpty()) {
            IssueClusterDto.ExternalContactEntry latestConfirmed = null;
            for (int i = dto.getExternalContacts().size() - 1; i >= 0; i--) {
                IssueClusterDto.ExternalContactEntry entry = dto.getExternalContacts().get(i);
                if (entry != null && "CONFIRMED_RECEIVED".equalsIgnoreCase(entry.getOutcome())) {
                    latestConfirmed = entry;
                    break;
                }
            }
            if (latestConfirmed != null) {
                publicExternalAgency = latestConfirmed.getAgency();
                publicExternalAt = parseOffsetDateTimeSafe(latestConfirmed.getTimestamp(), dto.getExternalContactAt());
            }
        }

        return IssueClusterDto.builder()
                .id(dto.getId())
                .clusterCode(dto.getClusterCode())
                .category(dto.getCategory())
                .title(dto.getTitle())
                .centerLatitude(roundedLat)
                .centerLongitude(roundedLon)
                .reportCount(dto.getReportCount())
                .status(dto.getStatus())
                .version(dto.getVersion())
                .addressText(null)
                .locationSource(null)
                .locationAccuracyM(null)
                .wardCode(dto.getWardCode())
                .firstReportedAt(dto.getFirstReportedAt())
                .lastReportedAt(dto.getLastReportedAt())
                .photoUrls(null)
                .photoCount(0)
                .assignedUnit(dto.getAssignedUnit())
                .assignedAt(dto.getAssignedAt())
                .resolutionNote(dto.getResolutionNote())
                .externalContactAgency(publicExternalAgency)
                .externalContactAt(publicExternalAt)
                .externalContactNote(null)
                .externalContacts(null)
                .handlingHistory(publicHistory)
                .reports(null)
                .build();
    }

    private static OffsetDateTime parseOffsetDateTimeSafe(String raw, OffsetDateTime fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return OffsetDateTime.parse(raw.trim());
        } catch (Exception ignored) {
            return fallback;
        }
    }

    /**
     * Triages an incoming citizen report into an existing cluster or spawns a new one.
     */
    @Transactional
    public CivicReportResponse processReport(CivicReportRequest request) {
        return executeProcessReport(request);
    }

    /**
     * Idempotent incident ingestion entry point used when retrying queued offline mobile reports.
     */
    @Transactional
    public CivicReportResponse processReport(CivicReportRequest request, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return executeProcessReport(request);
        }
        String key = idempotencyKey.trim();
        if (key.length() > 128) {
            key = key.substring(0, 128);
        }

        CivicReportResponse cached = lookupIdempotentResponse(key);
        if (cached != null) {
            log.info("Idempotency-Key '{}' cache hit — returning previous triage result '{}' without duplicate report",
                    key, cached.getReportCode());
            return cached;
        }

        synchronized (idempotencyStripes[Math.floorMod(key.hashCode(), idempotencyStripes.length)]) {
            cached = lookupIdempotentResponse(key);
            if (cached != null) {
                log.info("Idempotency-Key '{}' cache hit (in-flight lock) — returning '{}' without duplicate report",
                        key, cached.getReportCode());
                return cached;
            }
            CivicReportResponse response = executeProcessReport(request);
            storeIdempotentResponse(key, response);
            return response;
        }
    }

    private CivicReportResponse executeProcessReport(CivicReportRequest request) {
        double lon = request.getLongitude().doubleValue();
        double lat = request.getLatitude().doubleValue();
        String normalizedCategory = normalizeCategory(request.getCategory());

        // Privacy protection: log coarse/masked location only (BƯỚC 4)
        log.info("Processing civic report in category '{}' for ward '{}' near coarse [{}, {}]",
                normalizedCategory, request.getWardCode(),
                String.format(java.util.Locale.US, "%.3f", lat),
                String.format(java.util.Locale.US, "%.3f", lon));

        // BƯỚC 2 & BƯỚC 4: Strict Territorial & Geographic Boundary Validation
        if ("WARD_DEFAULT".equalsIgnoreCase(request.getLocationSource())) {
            log.warn("Civic report rejected because location has not been confirmed by user (WARD_DEFAULT)");
            throw new BusinessException(ErrorCode.INVALID_REQUEST,
                    "Vị trí sự cố chưa được xác nhận. Vui lòng bấm lấy GPS hoặc kéo ghim trên bản đồ trước khi gửi phản ánh.");
        }

        if (geoValidatorService != null) {
            GeoValidationResult geoResult = geoValidatorService.validateWardPoint(lat, lon, request.getWardCode());
            if (!geoResult.valid()) {
                log.warn("Civic report rejected due to geo validation error {}: {}", geoResult.errorCode(), geoResult.message());
                throw new BusinessException(ErrorCode.INVALID_REQUEST, geoResult.message());
            }
        }

        String reportCode = generateReportCode();

        // 1. Compute Semantic Vector for the report description
        float[] reportEmbedding = aiModelClient.generateEmbedding(request.getDescription());
        String reportVectorStr = aiModelClient.toPgVectorString(reportEmbedding);
        String activeModelId = aiModelClient.getEmbeddingModelId() != null
                ? aiModelClient.getEmbeddingModelId()
                : "bkai_pho_bert_ft_v1";

        // 2. PHASE 1: Spatial Filter (Redis GEO search within R meters)
        List<SpatialCandidate> spatialCandidates = spatialIndexService.findNearbyClusters(lon, lat, defaultRadiusMeters);
        log.debug("Phase 1 Spatial Filter found {} candidates within {}m", spatialCandidates.size(), defaultRadiusMeters);

        // 3. PHASE 2: Category Match & Semantic Similarity Filter (tau)
        IssueCluster bestCluster = null;
        double bestSimilarity = -1.0;
        double bestDistance = 0.0;

        OffsetDateTime cutoffTime = OffsetDateTime.now().minusHours(activeWindowHours);

        for (SpatialCandidate candidate : spatialCandidates) {
            Optional<IssueCluster> clusterOpt = clusterRepository.findByClusterCode(candidate.clusterCode());
            if (clusterOpt.isEmpty()) continue;

            IssueCluster cluster = clusterOpt.get();

            // Must be active and within recent time window
            if (!"OPEN".equalsIgnoreCase(cluster.getStatus()) && !"IN_PROGRESS".equalsIgnoreCase(cluster.getStatus())) {
                continue;
            }
            if (cluster.getLastReportedAt() != null && cluster.getLastReportedAt().isBefore(cutoffTime)) {
                continue;
            }

            // CRITICAL BUSINESS RULE: Must match the normalized incident category
            // (e.g. Unifies LIGHTING <-> LIGHTING_ELECTRICAL while preventing merging Road Damage with Flooding)
            if (!normalizeCategory(cluster.getCategory()).equalsIgnoreCase(normalizedCategory)) {
                log.debug("Discarding cluster {} due to category mismatch ({} vs {})",
                        cluster.getClusterCode(), cluster.getCategory(), normalizedCategory);
                continue;
            }

            // VECTOR SPACE ISOLATION: Never compare vectors generated by different embedding models
            float[] centroidVec;
            String clusterModelId = cluster.getEmbeddingModel();
            if (clusterModelId != null && !clusterModelId.equalsIgnoreCase(activeModelId)) {
                log.info("Cluster {} embedding model '{}' differs from active model '{}'. Re-projecting cluster centroid into active vector space.",
                        cluster.getClusterCode(), clusterModelId, activeModelId);
                centroidVec = aiModelClient.generateEmbedding(cluster.getTitle());
                cluster.setCenterEmbedding(aiModelClient.toPgVectorString(centroidVec));
                cluster.setEmbeddingModel(activeModelId);
            } else {
                centroidVec = parseVector(cluster.getCenterEmbedding());
            }

            // Compute Cosine Similarity between report and cluster centroid in the same vector space
            double sim = computeCosineSimilarity(reportEmbedding, centroidVec);

            log.debug("Cluster {} at {}m has Cosine Sim: {}", cluster.getClusterCode(), candidate.distanceMeters(), sim);

            if (sim > bestSimilarity) {
                bestSimilarity = sim;
                bestCluster = cluster;
                bestDistance = candidate.distanceMeters();
            }
        }

        // 4. CLUSTERING DECISION (Sim >= tau -> MERGE; else CREATE NEW)
        // Anti-drift guard (6.4): check distance to cluster anchor <= 2R
        if (bestCluster != null && bestDistance > (defaultRadiusMeters * 2.0)) {
            log.warn("Cluster {} anchor drift prevented: distance {}m exceeds max drift threshold {}m. Spawning new cluster.",
                    bestCluster.getClusterCode(), bestDistance, (defaultRadiusMeters * 2.0));
            bestCluster = null;
        }

        String normalizedSource = (request.getLocationSource() != null && !request.getLocationSource().isBlank())
                ? request.getLocationSource().trim().toUpperCase(Locale.ROOT)
                : null;
        String cleanWardCode = (request.getWardCode() != null && !request.getWardCode().isBlank())
                ? request.getWardCode().trim()
                : null;

        if (bestCluster != null && bestSimilarity >= defaultSimilarityThreshold) {
            // MERGE INTO EXISTING CLUSTER
            int oldCount = bestCluster.getReportCount() != null ? bestCluster.getReportCount() : 1;
            int newCount = oldCount + 1;

            // Incremental centroid update
            BigDecimal newLat = bestCluster.getCenterLatitude()
                    .multiply(BigDecimal.valueOf(oldCount))
                    .add(request.getLatitude())
                    .divide(BigDecimal.valueOf(newCount), 7, RoundingMode.HALF_UP);

            BigDecimal newLon = bestCluster.getCenterLongitude()
                    .multiply(BigDecimal.valueOf(oldCount))
                    .add(request.getLongitude())
                    .divide(BigDecimal.valueOf(newCount), 7, RoundingMode.HALF_UP);

            // Update running average embedding
            float[] oldVec = parseVector(bestCluster.getCenterEmbedding());
            float[] newCentroidVec = updateRunningAverageVector(oldVec, reportEmbedding, oldCount, newCount);

            bestCluster.setCategory(normalizedCategory);
            if (cleanWardCode != null) {
                bestCluster.setWardCode(cleanWardCode);
            }
            bestCluster.setCenterLatitude(newLat);
            bestCluster.setCenterLongitude(newLon);
            bestCluster.setCenterEmbedding(aiModelClient.toPgVectorString(newCentroidVec));
            bestCluster.setReportCount(newCount);
            bestCluster.setLastReportedAt(OffsetDateTime.now());

            clusterRepository.save(bestCluster);

            // Update Redis GEO spatial index with new centroid
            spatialIndexService.addClusterLocation(bestCluster.getClusterCode(), newLon.doubleValue(), newLat.doubleValue());

            List<String> sanitizedPhotoKeys = sanitizePhotoKeys(request.getPhotoKeys(), request.getImageUrl());
            String primaryImage = (request.getImageUrl() != null && !request.getImageUrl().isBlank())
                    ? request.getImageUrl()
                    : (sanitizedPhotoKeys.isEmpty() ? null : sanitizedPhotoKeys.get(0));

            CivicReport report = CivicReport.builder()
                    .reportCode(reportCode)
                    .cluster(bestCluster)
                    .category(normalizedCategory)
                    .description(request.getDescription())
                    .latitude(request.getLatitude())
                    .longitude(request.getLongitude())
                    .imageUrl(primaryImage)
                    .photoKeys(sanitizedPhotoKeys)
                    .addressText(request.getAddressText())
                    .locationAccuracyM(request.getLocationAccuracyM())
                    .locationSource(normalizedSource)
                    .reporterPhone(sanitizePhone(request.getReporterPhone()))
                    .status("SUBMITTED")
                    .build();

            reportRepository.save(report);

            String urgentMergeReason = UrgentIncidentAlertHelper.classifyUrgencyReason(
                    normalizedCategory, bestCluster.getTitle(), request.getDescription(), null);
            if (urgentMergeReason != null && "OPEN".equalsIgnoreCase(bestCluster.getStatus())) {
                dispatchUrgentOfficerAlert(bestCluster, cleanWardCode, urgentMergeReason);
            }

            log.info("Report {} merged into existing cluster {} (Count: {} -> {}, Sim: {})",
                    reportCode, bestCluster.getClusterCode(), oldCount, newCount, bestSimilarity);

            return CivicReportResponse.builder()
                    .reportCode(reportCode)
                    .clusterCode(bestCluster.getClusterCode())
                    .newCluster(false)
                    .category(normalizedCategory)
                    .clusterReportCount(newCount)
                    .distanceToCenterMeters(bestDistance)
                    .similarityScore(bestSimilarity)
                    .reporterPhone(request.getReporterPhone())
                    .addressText(request.getAddressText())
                    .targetWardName(request.getWardName())
                    .message(String.format("Phản ánh đã được tự động gộp vào cụm sự cố hiện có (%s). Cán bộ phường đã ghi nhận %d lượt phản ánh tại khu vực này.",
                            bestCluster.getClusterCode(), newCount))
                    .build();

        } else {
            // CREATE NEW CLUSTER
            String clusterCode = generateClusterCode();
            String title = request.getDescription().length() > 100
                    ? request.getDescription().substring(0, 97) + "..."
                    : request.getDescription();

            IssueCluster newCluster = IssueCluster.builder()
                    .clusterCode(clusterCode)
                    .category(normalizedCategory)
                    .wardCode(cleanWardCode)
                    .title(title)
                    .centerLatitude(request.getLatitude())
                    .centerLongitude(request.getLongitude())
                    .centerEmbedding(reportVectorStr)
                    .embeddingModel(activeModelId)
                    .reportCount(1)
                    .status("OPEN")
                    .firstReportedAt(OffsetDateTime.now())
                    .lastReportedAt(OffsetDateTime.now())
                    .build();

            IssueCluster savedCluster = clusterRepository.save(newCluster);

            // Add to Redis GEO index
            spatialIndexService.addClusterLocation(clusterCode, lon, lat);

            List<String> sanitizedPhotoKeys = sanitizePhotoKeys(request.getPhotoKeys(), request.getImageUrl());
            String primaryImage = (request.getImageUrl() != null && !request.getImageUrl().isBlank())
                    ? request.getImageUrl()
                    : (sanitizedPhotoKeys.isEmpty() ? null : sanitizedPhotoKeys.get(0));

            CivicReport report = CivicReport.builder()
                    .reportCode(reportCode)
                    .cluster(savedCluster)
                    .category(normalizedCategory)
                    .description(request.getDescription())
                    .latitude(request.getLatitude())
                    .longitude(request.getLongitude())
                    .imageUrl(primaryImage)
                    .photoKeys(sanitizedPhotoKeys)
                    .addressText(request.getAddressText())
                    .locationAccuracyM(request.getLocationAccuracyM())
                    .locationSource(normalizedSource)
                    .reporterPhone(sanitizePhone(request.getReporterPhone()))
                    .status("SUBMITTED")
                    .build();

            reportRepository.save(report);

            String urgentNewReason = UrgentIncidentAlertHelper.classifyUrgencyReason(
                    normalizedCategory, savedCluster.getTitle(), request.getDescription(), null);
            if (urgentNewReason != null) {
                dispatchUrgentOfficerAlert(savedCluster, cleanWardCode, urgentNewReason);
            }

            log.info("Created new cluster {} for report {}", clusterCode, reportCode);

            return CivicReportResponse.builder()
                    .reportCode(reportCode)
                    .clusterCode(clusterCode)
                    .newCluster(true)
                    .category(normalizedCategory)
                    .clusterReportCount(1)
                    .distanceToCenterMeters(0.0)
                    .similarityScore(1.0)
                    .reporterPhone(request.getReporterPhone())
                    .addressText(request.getAddressText())
                    .targetWardName(request.getWardName())
                    .message(String.format("Đã khởi tạo cụm sự cố mới (%s). Hệ thống đang phân luồng tới đơn vị phụ trách lĩnh vực %s.",
                            clusterCode, normalizedCategory))
                    .build();
        }
    }

    /**
     * Lists active incident clusters for map view and dashboard.
     */
    @Transactional(readOnly = true)
    public List<IssueClusterDto> getActiveClusters(String status, String category) {
        String effectiveStatus = (status != null && !status.isBlank()) ? status.trim().toUpperCase(Locale.ROOT) : "OPEN";
        List<IssueCluster> byStatus;
        if ("ALL".equals(effectiveStatus)) {
            byStatus = new ArrayList<>();
            for (String s : List.of("OPEN", "IN_PROGRESS", "RESOLVED")) {
                List<IssueCluster> chunk = clusterRepository.findByStatus(s);
                if (chunk != null) {
                    byStatus.addAll(chunk);
                }
            }
            byStatus.sort((a, b) -> {
                OffsetDateTime ta = a.getLastReportedAt() != null ? a.getLastReportedAt() : a.getFirstReportedAt();
                OffsetDateTime tb = b.getLastReportedAt() != null ? b.getLastReportedAt() : b.getFirstReportedAt();
                if (ta == null && tb == null) return 0;
                if (ta == null) return 1;
                if (tb == null) return -1;
                return tb.compareTo(ta);
            });
        } else {
            byStatus = clusterRepository.findByStatus(effectiveStatus);
        }
        List<IssueCluster> clusters;

        if (category != null && !category.isBlank()) {
            String targetCategory = normalizeCategory(category);
            if (byStatus != null && !byStatus.isEmpty()) {
                clusters = byStatus.stream()
                        .filter(c -> normalizeCategory(c.getCategory()).equalsIgnoreCase(targetCategory))
                        .toList();
            } else if (!"ALL".equals(effectiveStatus)) {
                List<IssueCluster> byCat = clusterRepository.findByCategoryAndStatus(targetCategory, effectiveStatus);
                clusters = byCat != null ? byCat : Collections.emptyList();
            } else {
                clusters = Collections.emptyList();
            }
        } else {
            clusters = byStatus != null ? byStatus : Collections.emptyList();
        }

        return clusters.stream().map(this::toClusterDto).toList();
    }

    @Transactional(readOnly = true)
    public List<IssueClusterDto> getPublicActiveClusters(String status, String category) {
        return getActiveClusters(status, category).stream()
                .map(TwoStageTriageService::sanitizeForPublic)
                .toList();
    }

    private static final int OFFICER_CLUSTER_PAGE_LIMIT = 200;

    @Transactional(readOnly = true)
    public List<IssueClusterDto> getOfficerClusters(String status, String category, String officerWardCode) {
        if (officerWardCode != null && !officerWardCode.isBlank()
                && !"AG_PROVINCE".equalsIgnoreCase(officerWardCode.trim())) {
            String cleanOfficerWard = officerWardCode.trim();
            String effectiveStatus = (status != null && !status.isBlank())
                    ? status.trim().toUpperCase(Locale.ROOT)
                    : "OPEN";
            List<String> targetStatuses = "ALL".equals(effectiveStatus)
                    ? List.of("OPEN", "IN_PROGRESS", "RESOLVED")
                    : List.of(effectiveStatus);
            List<IssueCluster> wardScoped = clusterRepository
                    .findByWardCodeIgnoreCaseAndStatusInOrderByLastReportedAtDesc(
                            cleanOfficerWard,
                            targetStatuses,
                            org.springframework.data.domain.PageRequest.of(0, OFFICER_CLUSTER_PAGE_LIMIT)
                    );
            if (wardScoped != null && !wardScoped.isEmpty()) {
                List<IssueCluster> filtered = (category != null && !category.isBlank())
                        ? wardScoped.stream()
                                .filter(c -> normalizeCategory(c.getCategory())
                                        .equalsIgnoreCase(normalizeCategory(category)))
                                .toList()
                        : wardScoped;
                return filtered.stream().map(this::toClusterDto).toList();
            }
        }

        List<IssueClusterDto> all = getActiveClusters(status, category);
        if (officerWardCode == null || officerWardCode.isBlank() || "AG_PROVINCE".equalsIgnoreCase(officerWardCode.trim())) {
            return all;
        }
        String cleanOfficerWard = officerWardCode.trim();
        return all.stream()
                .filter(dto -> belongsToWard(dto, cleanOfficerWard))
                .toList();
    }

    /**
     * TASK-080: Returns active urgent incidents (OPEN unclaimed first, then recently claimed IN_PROGRESS)
     * strictly scoped to the authenticated officer's ward and UBND_INCIDENT desk scope.
     */
    @Transactional(readOnly = true)
    public List<vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto> getUrgentAlertsForOfficer(
            vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "Yêu cầu xác thực cán bộ.");
        }
        vn.edu.uth.smartward.security.OfficerDeskAuthorization.requireIncidentDesk(principal);

        List<IssueClusterDto> wardClusters = getOfficerClusters("ALL", null, principal.wardCode());
        List<vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto> alerts = new ArrayList<>();
        for (IssueClusterDto dto : wardClusters) {
            String st = dto.getStatus() != null ? dto.getStatus().trim().toUpperCase(Locale.ROOT) : "OPEN";
            if (!"OPEN".equals(st) && !"IN_PROGRESS".equals(st)) {
                continue;
            }
            String urgencyReason = UrgentIncidentAlertHelper.classifyUrgencyReason(dto);
            if (urgencyReason == null) {
                continue;
            }
            String claimedByBadge = "IN_PROGRESS".equals(st) ? dto.getAssignedByBadge() : null;
            String claimedByName = "IN_PROGRESS".equals(st) ? resolveClaimedOfficerName(dto) : null;
            alerts.add(vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto.builder()
                    .clusterCode(dto.getClusterCode())
                    .category(dto.getCategory())
                    .title(dto.getTitle())
                    .addressText(dto.getAddressText())
                    .wardCode(dto.getWardCode())
                    .status(st)
                    .urgencyReason(urgencyReason)
                    .reportCount(dto.getReportCount())
                    .photoCount(dto.getPhotoCount())
                    .claimedByBadge(claimedByBadge)
                    .claimedByName(claimedByName)
                    .assignedToOfficer(dto.getAssignedToOfficer())
                    .assignedUnit(dto.getAssignedUnit())
                    .firstReportedAt(dto.getFirstReportedAt())
                    .lastReportAt(dto.getLastReportedAt())
                    .build());
        }

        alerts.sort((a, b) -> {
            int rankA = "OPEN".equals(a.getStatus()) ? 0 : 1;
            int rankB = "OPEN".equals(b.getStatus()) ? 0 : 1;
            if (rankA != rankB) {
                return Integer.compare(rankA, rankB);
            }
            OffsetDateTime ta = a.getLastReportAt() != null ? a.getLastReportAt() : a.getFirstReportedAt();
            OffsetDateTime tb = b.getLastReportAt() != null ? b.getLastReportAt() : b.getFirstReportedAt();
            if (ta == null && tb == null) return 0;
            if (ta == null) return 1;
            if (tb == null) return -1;
            return tb.compareTo(ta);
        });
        return alerts;
    }

    private String resolveClaimedOfficerName(IssueClusterDto dto) {
        String badge = dto.getAssignedByBadge();
        if (badge != null && !badge.isBlank() && officerRepository != null) {
            Optional<vn.edu.uth.smartward.security.Officer> found = officerRepository.findByBadgeIdIgnoreCase(badge.trim());
            if (found.isPresent() && found.get().getFullName() != null && !found.get().getFullName().isBlank()) {
                return found.get().getFullName();
            }
        }
        if (dto.getHandlingHistory() != null) {
            for (int i = dto.getHandlingHistory().size() - 1; i >= 0; i--) {
                IssueClusterDto.HandlingHistoryEntry h = dto.getHandlingHistory().get(i);
                if (h != null && ("CLAIMED_IN_PROGRESS".equals(h.getAction()) || "ASSIGNED_UNIT".equals(h.getAction()))
                        && h.getActorBadge() != null && h.getActorBadge().equalsIgnoreCase(badge)
                        && h.getNote() != null && h.getNote().startsWith("Cán bộ ")) {
                    int idxParen = h.getNote().indexOf(" (");
                    if (idxParen > 7) {
                        return h.getNote().substring(7, idxParen).trim();
                    }
                }
            }
        }
        if (dto.getAssignedToOfficer() != null && !dto.getAssignedToOfficer().isBlank()) {
            return dto.getAssignedToOfficer();
        }
        return badge;
    }

    private void dispatchUrgentOfficerAlert(IssueCluster cluster, String fallbackWardCode, String urgencyReason) {
        if (pushNotificationService == null || cluster == null) {
            return;
        }
        String targetWard = (cluster.getWardCode() != null && !cluster.getWardCode().isBlank())
                ? cluster.getWardCode().trim()
                : fallbackWardCode;
        if ((targetWard == null || targetWard.isBlank())
                && cluster.getCenterLatitude() != null && cluster.getCenterLongitude() != null) {
            targetWard = resolveClusterWardCode(
                    cluster.getCenterLatitude().doubleValue(),
                    cluster.getCenterLongitude().doubleValue());
        }
        if (targetWard != null && !targetWard.isBlank()) {
            pushNotificationService.notifyUrgentIncidentToWardOfficers(cluster, targetWard, urgencyReason);
        }
    }

    /**
     * Fetches full officer-only incident cluster detail (including individual reports, verbatim text,
     * per-report photoUrls, and real reporterPhone) with strict desk & SEC-09 ward enforcement.
     */
    @Transactional(readOnly = true)
    public IssueClusterDto getOfficerClusterDetail(
            String clusterCode,
            vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "Yêu cầu xác thực cán bộ.");
        }
        vn.edu.uth.smartward.security.OfficerDeskAuthorization.requireIncidentDesk(principal);

        IssueCluster cluster = clusterRepository.findByClusterCode(clusterCode)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        "Không tìm thấy cụm sự cố: " + clusterCode));

        IssueClusterDto dto = toClusterDto(cluster);
        if (principal.wardCode() != null && !principal.wardCode().isBlank()
                && !"AG_PROVINCE".equalsIgnoreCase(principal.wardCode().trim())) {
            if (!belongsToWard(dto, principal.wardCode().trim())) {
                log.warn("SEC-09: Officer '{}' of ward '{}' attempted to open incident detail '{}' belonging to ward '{}'.",
                        principal.badgeId(), principal.wardCode(), clusterCode, dto.getWardCode());
                throw new BusinessException(ErrorCode.FORBIDDEN,
                        "SEC-09: Cán bộ thuộc đơn vị " + principal.wardCode()
                                + " không được xem chi tiết sự cố của đơn vị khác.");
            }
        }
        return dto;
    }

    private static String sanitizePhone(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return null;
        }
        String cleaned = rawPhone.trim();
        if (cleaned.contains("*")) {
            return null;
        }
        return cleaned.length() > 32 ? cleaned.substring(0, 32) : cleaned;
    }

    private boolean belongsToWard(IssueClusterDto dto, String officerWardCode) {
        if (dto.getWardCode() != null && !dto.getWardCode().isBlank()) {
            return dto.getWardCode().trim().equalsIgnoreCase(officerWardCode);
        }
        if (geoValidatorService != null && dto.getCenterLatitude() != null && dto.getCenterLongitude() != null) {
            return geoValidatorService.validateWardPoint(
                    dto.getCenterLatitude().doubleValue(),
                    dto.getCenterLongitude().doubleValue(),
                    officerWardCode
            ).valid();
        }
        return false;
    }

    private String resolveClusterWardCode(double lat, double lon) {
        if (geoValidatorService == null) {
            return null;
        }
        String bestWardCode = null;
        double minDist = Double.POSITIVE_INFINITY;
        for (GeoValidatorService.WardGeoDefinition def : geoValidatorService.getAllWards()) {
            GeoValidationResult check = geoValidatorService.validateWardPoint(lat, lon, def.getWardCode());
            if (check.valid()) {
                double dist = GeoValidatorService.calculateHaversineMeters(lat, lon, def.getLat(), def.getLng());
                if (dist < minDist) {
                    minDist = dist;
                    bestWardCode = def.getWardCode();
                }
            }
        }
        return bestWardCode;
    }

    private List<String> sanitizePhotoKeys(List<String> rawKeys, String legacyImageUrl) {
        LinkedHashSet<String> clean = new LinkedHashSet<>();
        if (rawKeys != null) {
            for (String k : rawKeys) {
                if (IncidentPhotoService.isValidPhotoKey(k)) {
                    clean.add(k.trim());
                    if (clean.size() >= 3) break;
                }
            }
        }
        if (clean.isEmpty() && IncidentPhotoService.isValidPhotoKey(legacyImageUrl)) {
            clean.add(legacyImageUrl.trim());
        }
        return new ArrayList<>(clean);
    }

    private IssueClusterDto toClusterDto(IssueCluster c) {
        String addr = null;
        String locSource = null;
        Double acc = null;
        List<CivicReport> clusterReports = (c.getReports() != null && !c.getReports().isEmpty())
                ? c.getReports()
                : (c.getId() != null && reportRepository != null ? reportRepository.findByClusterId(c.getId()) : Collections.emptyList());
        if (clusterReports == null) {
            clusterReports = Collections.emptyList();
        }

        LinkedHashSet<String> aggregatedPhotoUrls = new LinkedHashSet<>();
        List<IssueClusterDto.ClusterReportItem> reportItems = new ArrayList<>();

        if (!clusterReports.isEmpty()) {
            CivicReport latest = clusterReports.get(clusterReports.size() - 1);
            addr = latest.getAddressText();
            locSource = latest.getLocationSource();
            acc = latest.getLocationAccuracyM();

            for (CivicReport r : clusterReports) {
                List<String> rUrls = new ArrayList<>();
                if (r.getPhotoKeys() != null) {
                    for (String k : r.getPhotoKeys()) {
                        if (IncidentPhotoService.isValidPhotoKey(k)) {
                            String url = "/api/v1/issues/officer/photos/" + k.trim();
                            rUrls.add(url);
                            aggregatedPhotoUrls.add(url);
                        }
                    }
                }
                if (rUrls.isEmpty() && IncidentPhotoService.isValidPhotoKey(r.getImageUrl())) {
                    String url = "/api/v1/issues/officer/photos/" + r.getImageUrl().trim();
                    rUrls.add(url);
                    aggregatedPhotoUrls.add(url);
                }
                reportItems.add(IssueClusterDto.ClusterReportItem.builder()
                        .reportCode(r.getReportCode())
                        .description(r.getDescription())
                        .submittedAt(r.getSubmittedAt())
                        .photoUrls(rUrls)
                        .reporterPhone(sanitizePhone(r.getReporterPhone()))
                        .addressText(r.getAddressText())
                        .latitude(r.getLatitude())
                        .longitude(r.getLongitude())
                        .build());
            }
        }

        String resolvedWardCode = c.getWardCode();
        if ((resolvedWardCode == null || resolvedWardCode.isBlank())
                && geoValidatorService != null
                && c.getCenterLatitude() != null
                && c.getCenterLongitude() != null) {
            resolvedWardCode = resolveClusterWardCode(
                    c.getCenterLatitude().doubleValue(),
                    c.getCenterLongitude().doubleValue()
            );
        }

        List<IssueClusterDto.ExternalContactEntry> externalContactEntries = new ArrayList<>();
        if (c.getExternalContacts() != null) {
            for (Map<String, Object> raw : c.getExternalContacts()) {
                if (raw == null) continue;
                externalContactEntries.add(IssueClusterDto.ExternalContactEntry.builder()
                        .id(raw.get("id") != null ? String.valueOf(raw.get("id")) : null)
                        .timestamp(raw.get("timestamp") != null ? String.valueOf(raw.get("timestamp")) : null)
                        .actorBadge(raw.get("actorBadge") != null ? String.valueOf(raw.get("actorBadge")) : null)
                        .agency(raw.get("agency") != null ? String.valueOf(raw.get("agency")) : null)
                        .dialedPhone(raw.get("dialedPhone") != null ? String.valueOf(raw.get("dialedPhone")) : null)
                        .contactPerson(raw.get("contactPerson") != null ? String.valueOf(raw.get("contactPerson")) : null)
                        .outcome(raw.get("outcome") != null ? String.valueOf(raw.get("outcome")) : null)
                        .note(raw.get("note") != null ? String.valueOf(raw.get("note")) : null)
                        .build());
            }
        }

        List<IssueClusterDto.HandlingHistoryEntry> historyEntries = new ArrayList<>();
        if (c.getHandlingHistory() != null) {
            for (Map<String, Object> raw : c.getHandlingHistory()) {
                if (raw == null) continue;
                historyEntries.add(IssueClusterDto.HandlingHistoryEntry.builder()
                        .timestamp(raw.get("timestamp") != null ? String.valueOf(raw.get("timestamp")) : null)
                        .actorBadge(raw.get("actorBadge") != null ? String.valueOf(raw.get("actorBadge")) : null)
                        .action(raw.get("action") != null ? String.valueOf(raw.get("action")) : null)
                        .status(raw.get("status") != null ? String.valueOf(raw.get("status")) : null)
                        .assignedUnit(raw.get("assignedUnit") != null ? String.valueOf(raw.get("assignedUnit")) : null)
                        .assignedToOfficer(raw.get("assignedToOfficer") != null ? String.valueOf(raw.get("assignedToOfficer")) : null)
                        .visibility(raw.get("visibility") != null ? String.valueOf(raw.get("visibility")) : "PUBLIC")
                        .note(raw.get("note") != null ? String.valueOf(raw.get("note")) : null)
                        .build());
            }
        }

        List<String> photoUrlList = new ArrayList<>(aggregatedPhotoUrls);
        return IssueClusterDto.builder()
                .id(c.getId())
                .clusterCode(c.getClusterCode())
                .category(normalizeCategory(c.getCategory()))
                .title(c.getTitle())
                .centerLatitude(c.getCenterLatitude())
                .centerLongitude(c.getCenterLongitude())
                .reportCount(c.getReportCount())
                .status(c.getStatus())
                .version(c.getVersion() != null ? c.getVersion() : 0L)
                .addressText(addr)
                .locationSource(locSource)
                .locationAccuracyM(acc)
                .wardCode(resolvedWardCode)
                .firstReportedAt(c.getFirstReportedAt())
                .lastReportedAt(c.getLastReportedAt())
                .photoUrls(photoUrlList)
                .photoCount(photoUrlList.size())
                .assignedUnit(c.getAssignedUnit())
                .assignedToOfficer(c.getAssignedToOfficer())
                .assignmentTask(c.getAssignmentTask())
                .assignedByBadge(c.getAssignedByBadge())
                .assignedAt(c.getAssignedAt())
                .resolutionNote(c.getResolutionNote())
                .externalContactAgency(c.getExternalContactAgency())
                .externalContactAt(c.getExternalContactAt())
                .externalContactNote(c.getExternalContactNote())
                .externalContacts(externalContactEntries)
                .handlingHistory(historyEntries)
                .reports(reportItems)
                .build();
    }

    /**
     * Updates an incident cluster status (OPEN, IN_PROGRESS, RESOLVED, REJECTED).
     * If RESOLVED or REJECTED, the cluster is automatically expunged from the Redis GEO index.
     */
    @Transactional
    public IssueClusterDto updateClusterStatus(String clusterCode, String newStatus) {
        return handleClusterUpdate(clusterCode, newStatus, null, null, false, null, null, null);
    }

    /**
     * Backward-compatible 8-arg entry point delegating to unified TASK-073 & TASK-074 handler.
     */
    @Transactional
    public IssueClusterDto handleClusterUpdate(
            String clusterCode,
            String newStatus,
            String assignedUnit,
            String resolutionNote,
            boolean confirmExternalContact,
            String externalContactAgency,
            String externalContactNote,
            vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal principal) {
        vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest req =
                vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest.builder()
                        .status(newStatus)
                        .assignedUnit(assignedUnit)
                        .resolutionNote(resolutionNote)
                        .confirmExternalContact(confirmExternalContact)
                        .externalContactAgency(externalContactAgency)
                        .externalContactNote(externalContactNote)
                        .build();
        return handleClusterUpdate(clusterCode, req, principal);
    }

    /**
     * Unified UBND Officer incident handling workflow (TASK-073 & TASK-074):
     * - Optimistic concurrency guard via expectedVersion -> 409 CONFLICT
     * - Claim (OPEN -> IN_PROGRESS) with double-claim conflict reporting
     * - Assign unit + specific officer + task (preserving full reassignment trail)
     * - Multi-call external agency contact log (NO_ANSWER / SPOKE / CONFIRMED_RECEIVED) without auto-closing
     * - Separate internal progress log (INTERNAL) vs citizen feedback (PUBLIC)
     * - Resolve (mandatory resolutionNote when actionType=RESOLVE)
     * - Return to queue (IN_PROGRESS -> OPEN) and Reopen (RESOLVED -> IN_PROGRESS, mandatory reason)
     */
    @Transactional
    public IssueClusterDto handleClusterUpdate(
            String clusterCode,
            vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest req,
            vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal principal) {
        vn.edu.uth.smartward.security.OfficerDeskAuthorization.requireIncidentDesk(principal);

        vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest safeReq =
                req != null ? req : new vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest();

        IssueCluster cluster = clusterRepository.findByClusterCode(clusterCode)
                .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy cụm sự cố: " + clusterCode));

        // SEC-09 ward check when principal carries a ward
        if (principal != null && principal.wardCode() != null && !principal.wardCode().isBlank()
                && !"AG_PROVINCE".equalsIgnoreCase(principal.wardCode().trim())) {
            IssueClusterDto currentDto = toClusterDto(cluster);
            if (currentDto.getWardCode() != null && !currentDto.getWardCode().isBlank()
                    && !currentDto.getWardCode().equalsIgnoreCase(principal.wardCode().trim())) {
                throw new BusinessException(ErrorCode.FORBIDDEN,
                        "SEC-09: Cán bộ thuộc đơn vị " + principal.wardCode()
                                + " không có quyền cập nhật sự cố thuộc đơn vị " + currentDto.getWardCode() + ".");
            }
        }

        long currentVersion = cluster.getVersion() != null ? cluster.getVersion() : 0L;
        if (safeReq.getExpectedVersion() != null && !safeReq.getExpectedVersion().equals(currentVersion)) {
            String lastActor = resolveLastActorLabel(cluster);
            throw new BusinessException(
                    ErrorCode.CONFLICT,
                    "Sự cố đã được cán bộ " + lastActor + " cập nhật (phiên bản " + currentVersion
                            + "). Vui lòng tải lại dữ liệu mới nhất trước khi lưu.");
        }

        String actorBadge = principal != null ? principal.badgeId() : "OFFICER";
        String actorLabel = (principal != null && principal.fullName() != null && !principal.fullName().isBlank())
                ? principal.fullName() + " (" + actorBadge + ")"
                : actorBadge;
        OffsetDateTime now = OffsetDateTime.now();

        List<Map<String, Object>> history = cluster.getHandlingHistory() != null
                ? new ArrayList<>(cluster.getHandlingHistory())
                : new ArrayList<>();
        List<Map<String, Object>> extContacts = cluster.getExternalContacts() != null
                ? new ArrayList<>(cluster.getExternalContacts())
                : new ArrayList<>();

        String previousStatus = cluster.getStatus() != null ? cluster.getStatus().toUpperCase(Locale.ROOT) : "OPEN";
        String rawAction = safeReq.getActionType() != null ? safeReq.getActionType().trim().toUpperCase(Locale.ROOT) : "";

        String cleanAssignedUnit = trimToNull(safeReq.getAssignedUnit());
        String cleanAssignedOfficer = trimToNull(safeReq.getAssignedToOfficer());
        String cleanTask = trimToNull(safeReq.getAssignmentTask());
        String cleanInternalNote = trimToNull(safeReq.getInternalProgressNote());
        String cleanResolution = trimToNull(safeReq.getResolutionNote());
        if (cleanResolution == null) {
            cleanResolution = trimToNull(safeReq.getNote());
        }
        String cleanReason = trimToNull(safeReq.getReason());

        // Determine target status & enforce strict state transitions at Backend
        Set<String> validStatuses = Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED");
        String upperStatus;
        boolean isLegacyReopen = false;
        if ("CLAIM".equals(rawAction)) {
            if ("IN_PROGRESS".equals(previousStatus)) {
                String claimedBy = cluster.getAssignedByBadge() != null ? cluster.getAssignedByBadge() : "cán bộ khác";
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Sự cố này đã được " + claimedBy + " nhận xử lý trước đó. Vui lòng tải lại để xem người phụ trách.");
            }
            if ("RESOLVED".equals(previousStatus) || "REJECTED".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Vụ việc đã hoàn tất. Vui lòng dùng chức năng Mở lại vụ việc (kèm lý do) nếu cần xử lý tiếp.");
            }
            upperStatus = "IN_PROGRESS";
        } else if ("ASSIGN".equals(rawAction)) {
            if ("RESOLVED".equals(previousStatus) || "REJECTED".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Vụ việc đã hoàn tất. Vui lòng mở lại vụ việc (kèm lý do) trước khi phân công thêm.");
            }
            if (cleanAssignedUnit == null && cleanAssignedOfficer == null) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST, "Vui lòng nhập đơn vị phụ trách hoặc cán bộ được giao.");
            }
            upperStatus = "OPEN".equals(previousStatus) ? "IN_PROGRESS" : previousStatus;
        } else if ("LOG_EXTERNAL_CONTACT".equals(rawAction) || safeReq.isConfirmExternalContact()) {
            if ("RESOLVED".equals(previousStatus) || "REJECTED".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Vụ việc đã hoàn tất. Vui lòng mở lại vụ việc (kèm lý do) trước khi ghi nhận thêm cuộc gọi.");
            }
            // Logging an external call NEVER auto-closes an incident
            String reqStatus = trimToNull(safeReq.getStatus());
            upperStatus = (reqStatus != null && !"RESOLVED".equalsIgnoreCase(reqStatus))
                    ? reqStatus.toUpperCase(Locale.ROOT)
                    : previousStatus;
        } else if ("PROGRESS_UPDATE".equals(rawAction)) {
            if ("RESOLVED".equals(previousStatus) || "REJECTED".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Vụ việc đã hoàn tất. Vui lòng mở lại vụ việc (kèm lý do) trước khi cập nhật tiến độ.");
            }
            if (cleanInternalNote == null && cleanResolution == null) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST, "Vui lòng nhập tiến độ xử lý hoặc nội dung phản hồi cho người dân.");
            }
            upperStatus = "OPEN".equals(previousStatus) ? "IN_PROGRESS" : previousStatus;
        } else if ("RESOLVE".equals(rawAction)) {
            if ("RESOLVED".equals(previousStatus)) {
                throw new BusinessException(ErrorCode.CONFLICT, "Vụ việc này đã được hoàn tất trước đó.");
            }
            if (cleanResolution == null) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST, "Bắt buộc nhập kết quả xử lý trước khi hoàn tất sự cố.");
            }
            upperStatus = "RESOLVED";
        } else if ("RETURN_TO_QUEUE".equals(rawAction)) {
            if (!"IN_PROGRESS".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Chỉ có thể trả về hàng chờ khi sự cố đang ở trạng thái Đang xử lý.");
            }
            upperStatus = "OPEN";
        } else if ("REOPEN".equals(rawAction)) {
            if (!"RESOLVED".equals(previousStatus) && !"REJECTED".equals(previousStatus)) {
                throw new BusinessException(
                        ErrorCode.CONFLICT,
                        "Chỉ có thể mở lại vụ việc khi đang ở trạng thái Đã hoàn tất.");
            }
            if (cleanReason == null) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST, "Bắt buộc nhập lý do khi mở lại vụ việc đã hoàn tất.");
            }
            upperStatus = "IN_PROGRESS";
        } else {
            upperStatus = (safeReq.getStatus() != null && !safeReq.getStatus().isBlank())
                    ? safeReq.getStatus().trim().toUpperCase(Locale.ROOT)
                    : previousStatus;
            boolean reopeningClosedViaLegacyStatus =
                    ("RESOLVED".equals(previousStatus) || "REJECTED".equals(previousStatus))
                            && !"RESOLVED".equals(upperStatus)
                            && !"REJECTED".equals(upperStatus);
            if (reopeningClosedViaLegacyStatus) {
                if (cleanReason == null) {
                    throw new BusinessException(
                            ErrorCode.INVALID_REQUEST,
                            "Bắt buộc nhập lý do khi mở lại vụ việc đã hoàn tất.");
                }
                isLegacyReopen = true;
            }
        }

        if (!validStatuses.contains(upperStatus)) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST,
                    "Trạng thái cụm sự cố không hợp lệ. Phải là OPEN, IN_PROGRESS, RESOLVED hoặc REJECTED.");
        }

        cluster.setStatus(upperStatus);

        if ("RETURN_TO_QUEUE".equals(rawAction)) {
            cluster.setAssignedByBadge(null);
            cluster.setAssignedAt(null);
            cluster.setAssignedToOfficer(null);
            Map<String, Object> entry = buildHistoryEntry(
                    now, actorBadge, "RETURNED_TO_QUEUE", upperStatus, cluster.getAssignedUnit(), null, "INTERNAL",
                    cleanReason != null
                            ? ("Trả về hàng chờ: " + cleanReason)
                            : ("Cán bộ " + actorLabel + " trả sự cố về hàng chờ."));
            history.add(entry);
        } else if ("REOPEN".equals(rawAction) || isLegacyReopen) {
            cluster.setAssignedByBadge(actorBadge);
            cluster.setAssignedAt(now);
            // Keep detailed reopen reason & officer badge strictly INTERNAL; publish only the citizen-safe message.
            history.add(buildHistoryEntry(
                    now, actorBadge, "REOPENED_INTERNAL", upperStatus, cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "INTERNAL",
                    "Mở lại vụ việc (" + actorBadge + "): " + cleanReason));
            history.add(buildHistoryEntry(
                    now, null, "REOPENED", upperStatus, cluster.getAssignedUnit(), null, "PUBLIC",
                    PUBLIC_REOPEN_MESSAGE));
        } else if ("LOG_EXTERNAL_CONTACT".equals(rawAction) || safeReq.isConfirmExternalContact()) {
            String cleanAgency = trimToNull(safeReq.getExternalContactAgency());
            if (cleanAgency == null) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST,
                        "Vui lòng nhập tên đầu mối cơ quan bên ngoài trước khi xác nhận đã liên hệ.");
            }
            String cleanPhone = trimToNull(safeReq.getExternalContactPhone());
            String cleanPerson = trimToNull(safeReq.getExternalContactPerson());
            String cleanExtNote = trimToNull(safeReq.getExternalContactNote());
            String outcome = normalizeExternalOutcome(safeReq.getExternalContactOutcome());

            Map<String, Object> callRecord = new LinkedHashMap<>();
            callRecord.put("id", "CALL_" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
            callRecord.put("timestamp", now.toString());
            callRecord.put("actorBadge", actorBadge);
            callRecord.put("agency", cleanAgency);
            callRecord.put("dialedPhone", cleanPhone);
            callRecord.put("contactPerson", cleanPerson);
            callRecord.put("outcome", outcome);
            callRecord.put("note", cleanExtNote);
            extContacts.add(callRecord);

            cluster.setExternalContacts(extContacts);
            // Only mark cluster-level externalContactAgency / externalContactAt when external agency CONFIRMED_RECEIVED.
            // Recording NO_ANSWER or SPOKE stays in externalContacts (officer-only) and never shows "đã xác nhận liên hệ" to citizens.
            if ("CONFIRMED_RECEIVED".equals(outcome)) {
                cluster.setExternalContactAgency(cleanAgency);
                cluster.setExternalContactAt(now);
            }
            cluster.setExternalContactNote(cleanExtNote);

            String outcomeLabel = switch (outcome) {
                case "NO_ANSWER" -> "Chưa bắt máy";
                case "SPOKE" -> "Đã trao đổi";
                default -> "Đầu mối xác nhận tiếp nhận";
            };
            StringBuilder summary = new StringBuilder("Liên hệ ").append(cleanAgency);
            if (cleanPhone != null) summary.append(" (").append(cleanPhone).append(")");
            summary.append(" — ").append(outcomeLabel);
            if (cleanPerson != null) summary.append(" [Người nghe: ").append(cleanPerson).append("]");
            if (cleanExtNote != null) summary.append(": ").append(cleanExtNote);

            // Detailed call logs (dialedPhone, contactPerson, internal call notes) stay strictly INTERNAL to officers.
            // Citizens only see high-level confirmed agency + published feedback.
            history.add(buildHistoryEntry(
                    now, actorBadge, "EXTERNAL_CONTACT_CONFIRMED", upperStatus,
                    cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "INTERNAL", summary.toString()));
        } else if ("ASSIGN".equals(rawAction) || (cleanAssignedUnit != null && !"RESOLVED".equals(upperStatus) && !"PROGRESS_UPDATE".equals(rawAction))) {
            if (cleanAssignedUnit != null) {
                cluster.setAssignedUnit(cleanAssignedUnit);
            }
            if (cleanAssignedOfficer != null) {
                cluster.setAssignedToOfficer(cleanAssignedOfficer);
            }
            if (cleanTask != null) {
                cluster.setAssignmentTask(cleanTask);
            }
            cluster.setAssignedByBadge(actorBadge);
            cluster.setAssignedAt(now);
            if (cleanResolution != null) {
                cluster.setResolutionNote(cleanResolution);
            }
            String targetAssignee = cleanAssignedOfficer != null
                    ? (cleanAssignedOfficer + (cluster.getAssignedUnit() != null ? " (" + cluster.getAssignedUnit() + ")" : ""))
                    : cluster.getAssignedUnit();
            StringBuilder noteBuilder = new StringBuilder("Cán bộ ").append(actorLabel)
                    .append(" giao ").append(targetAssignee);
            if (cleanTask != null) {
                noteBuilder.append(": ").append(cleanTask);
            } else if (cleanResolution != null) {
                noteBuilder.append(" — ").append(cleanResolution);
            }
            // Officer assignment details (assignedByBadge, assignedToOfficer, assignmentTask) stay strictly INTERNAL.
            history.add(buildHistoryEntry(
                    now, actorBadge, "ASSIGNED_UNIT", upperStatus,
                    cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "INTERNAL", noteBuilder.toString()));
        } else if ("PROGRESS_UPDATE".equals(rawAction)) {
            if (cleanInternalNote != null) {
                history.add(buildHistoryEntry(
                        now, actorBadge, "INTERNAL_PROGRESS", upperStatus,
                        cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "INTERNAL", cleanInternalNote));
            }
            if (cleanResolution != null) {
                cluster.setResolutionNote(cleanResolution);
                history.add(buildHistoryEntry(
                        now, actorBadge, "CITIZEN_FEEDBACK", upperStatus,
                        cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "PUBLIC", cleanResolution));
            }
        } else if ("CLAIM".equals(rawAction) || ("IN_PROGRESS".equals(upperStatus) && "OPEN".equals(previousStatus))) {
            if (cluster.getAssignedByBadge() == null || cluster.getAssignedByBadge().isBlank()) {
                cluster.setAssignedByBadge(actorBadge);
            }
            if (cluster.getAssignedAt() == null) {
                cluster.setAssignedAt(now);
            }
            if (cleanResolution != null) {
                cluster.setResolutionNote(cleanResolution);
            }
            history.add(buildHistoryEntry(
                    now, actorBadge, "CLAIMED_IN_PROGRESS", upperStatus,
                    cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "PUBLIC",
                    cleanResolution != null ? cleanResolution : ("Cán bộ " + actorLabel + " đã nhận xử lý sự cố.")));
        } else if ("RESOLVED".equals(upperStatus)) {
            if (cleanResolution != null) {
                cluster.setResolutionNote(cleanResolution);
            }
            if (cleanInternalNote != null) {
                history.add(buildHistoryEntry(
                        now, actorBadge, "INTERNAL_PROGRESS", upperStatus,
                        cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "INTERNAL", cleanInternalNote));
            }
            history.add(buildHistoryEntry(
                    now, actorBadge, "RESOLVED", upperStatus,
                    cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "PUBLIC",
                    cleanResolution != null ? cleanResolution : "Đã hoàn tất xử lý hiện trường."));
        } else {
            if (cleanResolution != null) {
                cluster.setResolutionNote(cleanResolution);
            }
            history.add(buildHistoryEntry(
                    now, actorBadge, "STATUS_UPDATED", upperStatus,
                    cluster.getAssignedUnit(), cluster.getAssignedToOfficer(), "PUBLIC",
                    cleanResolution != null ? cleanResolution : ("Cập nhật trạng thái: " + upperStatus)));
        }

        cluster.setHandlingHistory(history);

        // Do NOT overwrite citizen lastReportedAt on administrative status change (6.4)
        // saveAndFlush() ensures Hibernate executes UPDATE and increments @Version BEFORE building the response DTO,
        // so the same officer's next sequential save receives the new version and never hits a false 409 CONFLICT.
        IssueCluster saved = clusterRepository.saveAndFlush(cluster);
        if (saved == null) {
            saved = cluster;
        }

        if ("RESOLVED".equals(upperStatus) || "REJECTED".equals(upperStatus)) {
            spatialIndexService.removeClusterLocation(clusterCode);
            log.info("Cluster {} marked as {} and removed from Redis GEO index", clusterCode, upperStatus);
        } else if (saved.getCenterLongitude() != null && saved.getCenterLatitude() != null) {
            spatialIndexService.addClusterLocation(clusterCode, saved.getCenterLongitude().doubleValue(), saved.getCenterLatitude().doubleValue());
            log.info("Cluster {} updated to status {} (v{}) in DB and Redis GEO", clusterCode, upperStatus, saved.getVersion());
        }

        return toClusterDto(saved);
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) return null;
        return value.trim();
    }

    private static String normalizeExternalOutcome(String rawOutcome) {
        if (rawOutcome == null || rawOutcome.isBlank()) {
            throw new BusinessException(
                    ErrorCode.INVALID_REQUEST,
                    "Vui lòng chọn kết quả cuộc gọi (Chưa bắt máy, Đã trao đổi hoặc Đầu mối xác nhận tiếp nhận).");
        }
        String upper = rawOutcome.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case "NO_ANSWER", "SPOKE", "CONFIRMED_RECEIVED" -> upper;
            default -> throw new BusinessException(
                    ErrorCode.INVALID_REQUEST,
                    "Kết quả cuộc gọi không hợp lệ. Chỉ chấp nhận: NO_ANSWER, SPOKE hoặc CONFIRMED_RECEIVED.");
        };
    }

    private static String resolveLastActorLabel(IssueCluster cluster) {
        if (cluster.getHandlingHistory() != null && !cluster.getHandlingHistory().isEmpty()) {
            Map<String, Object> last = cluster.getHandlingHistory().get(cluster.getHandlingHistory().size() - 1);
            if (last != null && last.get("actorBadge") != null) {
                return String.valueOf(last.get("actorBadge"));
            }
        }
        return cluster.getAssignedByBadge() != null ? cluster.getAssignedByBadge() : "cán bộ khác";
    }

    private static Map<String, Object> buildHistoryEntry(
            OffsetDateTime now,
            String actorBadge,
            String action,
            String status,
            String assignedUnit,
            String assignedToOfficer,
            String visibility,
            String note) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("timestamp", now.toString());
        entry.put("actorBadge", actorBadge);
        entry.put("action", action);
        entry.put("status", status);
        entry.put("assignedUnit", assignedUnit);
        entry.put("assignedToOfficer", assignedToOfficer);
        entry.put("visibility", visibility);
        entry.put("note", note);
        return entry;
    }

    /**
     * Public citizen lookup by clusterCode (CLUST_...) or reportCode (RPT_...).
     * Exposes handling status, assigned unit, UBND resolution feedback, and confirmed external contact,
     * while stripping sensitive photos and reporter PII.
     */
    @Transactional(readOnly = true)
    public IssueClusterDto trackIncidentForCitizen(String rawCode) {
        if (rawCode == null || rawCode.isBlank()) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Mã phản ánh hoặc mã cụm sự cố không được để trống.");
        }
        String code = rawCode.trim();
        Optional<IssueCluster> clusterOpt = clusterRepository.findByClusterCode(code);
        if (clusterOpt.isEmpty() && reportRepository != null) {
            clusterOpt = reportRepository.findByReportCode(code).map(CivicReport::getCluster);
        }
        IssueCluster cluster = clusterOpt.orElseThrow(() ->
                new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy phản ánh với mã: " + code));
        return sanitizeForPublic(toClusterDto(cluster));
    }

    /**
     * Automatically warms up and synchronizes Redis GEO spatial index from PostgreSQL
     * upon application startup (or manual trigger) to ensure fault tolerance after Redis restarts.
     *
     * @return number of active clusters indexed into Redis GEO
     */
    @EventListener(ApplicationReadyEvent.class)
    public int warmUpSpatialIndexFromDatabase() {
        try {
            int window = activeWindowHours > 0 ? activeWindowHours : 72;
            OffsetDateTime cutoffTime = OffsetDateTime.now().minusHours(window);

            List<IssueCluster> activeClusters = new ArrayList<>();
            List<IssueCluster> openClusters = clusterRepository.findByStatus("OPEN");
            if (openClusters != null) activeClusters.addAll(openClusters);

            List<IssueCluster> inProgressClusters = clusterRepository.findByStatus("IN_PROGRESS");
            if (inProgressClusters != null) activeClusters.addAll(inProgressClusters);

            int indexedCount = 0;
            for (IssueCluster cluster : activeClusters) {
                if (cluster.getCenterLatitude() == null || cluster.getCenterLongitude() == null) {
                    continue;
                }
                if (cluster.getLastReportedAt() != null && cluster.getLastReportedAt().isBefore(cutoffTime)) {
                    continue;
                }
                spatialIndexService.addClusterLocation(
                        cluster.getClusterCode(),
                        cluster.getCenterLongitude().doubleValue(),
                        cluster.getCenterLatitude().doubleValue()
                );
                indexedCount++;
            }

            log.info("[REDIS_GEO_WARMUP] Synchronized {} active clusters from PostgreSQL into Redis GEO index.", indexedCount);
            return indexedCount;
        } catch (Exception e) {
            log.warn("[REDIS_GEO_WARMUP] Failed to warm up Redis GEO index from database: {}", e.getMessage());
            return 0;
        }
    }

    private double computeCosineSimilarity(float[] v1, float[] v2) {
        if (v1 == null || v2 == null) return 0.0;
        int len = Math.min(v1.length, v2.length);
        if (len == 0) return 0.0;
        double dot = 0.0;
        for (int i = 0; i < len; i++) {
            dot += v1[i] * v2[i];
        }
        return dot;
    }

    private float[] updateRunningAverageVector(float[] oldVec, float[] newVec, int oldCount, int newCount) {
        if (newVec == null) return oldVec;
        float[] avg = new float[newVec.length];
        double sumSq = 0.0;
        for (int i = 0; i < newVec.length; i++) {
            float oldVal = (oldVec != null && i < oldVec.length) ? oldVec[i] : 0.0f;
            avg[i] = (oldVal * oldCount + newVec[i]) / newCount;
            sumSq += avg[i] * avg[i];
        }
        float norm = (float) Math.sqrt(sumSq);
        if (norm > 0) {
            for (int i = 0; i < newVec.length; i++) {
                avg[i] /= norm;
            }
        }
        return avg;
    }

    private float[] parseVector(String vectorStr) {
        if (vectorStr == null || vectorStr.isBlank()) return new float[768];
        String clean = vectorStr.trim();
        if (clean.startsWith("[")) clean = clean.substring(1);
        if (clean.endsWith("]")) clean = clean.substring(0, clean.length() - 1);

        String[] parts = clean.split(",");
        float[] res = new float[parts.length];
        for (int i = 0; i < parts.length; i++) {
            try {
                res[i] = Float.parseFloat(parts[i].trim());
            } catch (NumberFormatException e) {
                res[i] = 0.0f;
            }
        }
        return res;
    }

    private String generateReportCode() {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss"));
        String rand = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        return "RPT_" + ts + "_" + rand;
    }

    private String generateClusterCode() {
        String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String rand = UUID.randomUUID().toString().substring(0, 5).toUpperCase();
        return "CLUST_" + ts + "_" + rand;
    }
}
