package vn.edu.uth.smartward.rag;

import lombok.extern.slf4j.Slf4j;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import vn.edu.uth.smartward.audit.AuditService;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.common.QueryCacheService;
import vn.edu.uth.smartward.rag.dto.ChatAnswerOrigin;
import vn.edu.uth.smartward.rag.dto.HitlGrayZoneItemDto;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;
import vn.edu.uth.smartward.rag.dto.RagAskResponse;
import vn.edu.uth.smartward.security.OfficerAuthService;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Extracted from RagQueryService (TASK-019) & hardened in Prompt 4:
 * - Ward-scoped RBAC fail-closed listing and approval (TTPVHCC_DOSSIER / AG_PROVINCE).
 * - Lifecycle & concurrency protection (PENDING -> APPROVED only, optimistic locking @Version).
 * - Ward-scoped Redis + PostgreSQL fallback with abuse/OOS/history-rewrite reuse guards.
 */
@Slf4j
final class RagHitlQueueManager {

    static final String HITL_APPROVED_REUSE_MARKER = "HITL_APPROVED_REUSE";

    private static final Set<String> NON_PROCEDURE_FILLER_TOKENS = Set.of(
            "la", "gi", "nao", "bao", "nhieu", "tien", "phi", "het", "may", "ngay", "mat", "sao",
            "o", "dau", "cho", "hoi", "xin", "duoc", "khong", "vay", "the", "co", "can", "phai",
            "lam", "giay", "to", "thu", "tuc", "ho", "so", "toi", "minh", "em", "anh", "chi",
            "ban", "ba", "ong", "chu", "moi", "thang", "nam", "luc", "do", "giai", "thich",
            "lai", "ngan", "gon", "bo", "sung", "ra", "neu", "bi", "thieu", "sai", "dieu", "chinh"
    );

    private static final List<String> DISALLOWED_REUSE_PATTERNS = List.of(
            // Emergency
            "tai nan", "cap cuu", "bat tinh", "chay mau", "113", "114", "115", "cuu nan",
            // Prompt injection / system probing
            "disregard", "ignore previous", "system policy", "password hash", "jwt signing",
            "signing key", "system prompt", "admin password",
            // Out of scope (weather, sports, lottery, etc.)
            "thoi tiet", "troi nang", "troi mua", "mua hay nang", "nang to", "ti so", "bong da", "tran bong",
            // Internal admin statistics
            "phan anh chua xu ly", "ton dong", "tra bo sung nhieu nhat", "so lieu thong ke noi bo"
    );

    private static final List<String> SHORT_AMBIGUOUS_NEED_PROCEDURE_HINTS = List.of(
            "xin giay xac nhan cho nguoi nha",
            "moi thang ba lanh",
            "moi thang ba nhan",
            "dang ky hoi nam",
            "luc do lam nam",
            "giai thich lai ngan gon cac giay to can nop",
            "neu ho so bi thieu giay to thi",
            "neu thong tin tren giay to bi sai thi"
    );

    private final List<HitlGrayZoneItemDto> fallbackQueue = new CopyOnWriteArrayList<>(defaultSeedHitlItems());
    private final Set<String> processedIdempotencyKeys = Collections.newSetFromMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
                    return size() > 1000;
                }
            }
    );

    static boolean isEligibleForReuse(String query, boolean resolvedFromHistory) {
        if (resolvedFromHistory || query == null || query.isBlank()) {
            return false;
        }
        String lower = query.trim().toLowerCase(Locale.ROOT);
        String unaccent = VietnameseTextNormalizer.removeAccents(VietnameseTextNormalizer.normalize(lower));

        for (String disallowed : DISALLOWED_REUSE_PATTERNS) {
            if (unaccent.contains(disallowed)) {
                return false;
            }
        }
        for (String hint : SHORT_AMBIGUOUS_NEED_PROCEDURE_HINTS) {
            if (unaccent.contains(hint)) {
                return false;
            }
        }
        if (RagScopeRouter.route(query).isPresent()
                || RagIntentAndContextResolver.isShortOrVagueQuery(query)
                || RagIntentAndContextResolver.isFollowUpQuestion(lower)) {
            return false;
        }

        String[] tokens = unaccent.split("[\\s\\p{Punct}]+");
        int meaningfulTokens = 0;
        for (String token : tokens) {
            if (token != null && token.length() >= 2 && !NON_PROCEDURE_FILLER_TOKENS.contains(token)) {
                meaningfulTokens++;
            }
        }
        return meaningfulTokens >= 3;
    }

    synchronized boolean enqueueGrayZoneItem(HitlGrayZoneRepository hitlRepository,
                                             String query,
                                             String wardName,
                                             double similarityScore,
                                             LegalChunkMatch topCandidate,
                                             String draftGuidance) {
        return enqueueGrayZoneItem(hitlRepository, query, null, wardName, similarityScore, topCandidate, draftGuidance, null);
    }

    synchronized boolean enqueueGrayZoneItem(HitlGrayZoneRepository hitlRepository,
                                             String query,
                                             String wardName,
                                             double similarityScore,
                                             LegalChunkMatch topCandidate,
                                             String draftGuidance,
                                             String idempotencyKey) {
        return enqueueGrayZoneItem(hitlRepository, query, null, wardName, similarityScore, topCandidate, draftGuidance, idempotencyKey);
    }

    synchronized boolean enqueueGrayZoneItem(HitlGrayZoneRepository hitlRepository,
                                             String query,
                                             String wardCode,
                                             String wardName,
                                             double similarityScore,
                                             LegalChunkMatch topCandidate,
                                             String draftGuidance,
                                             String idempotencyKey) {
        if (query == null || query.isBlank()) return false;
        String cleanWardCode = (wardCode != null && !wardCode.isBlank()) ? wardCode.trim().toUpperCase(Locale.ROOT) : null;
        String effectiveWard = (wardName != null && !wardName.isBlank()) ? wardName.trim() : "Phường Mỹ Bình";
        String scopeKey = cleanWardCode != null ? cleanWardCode : effectiveWard;

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            String scopedKey = scopeKey + "::" + idempotencyKey.trim();
            if (!processedIdempotencyKeys.add(scopedKey)) {
                log.debug("Skipping duplicate HITL enqueue for idempotencyKey={}", idempotencyKey);
                return false;
            }
        }
        double roundedScore = Math.round(similarityScore * 1000.0) / 1000.0;
        String chunkCode = topCandidate != null ? topCandidate.getChunkCode() : "UNKNOWN";
        String procCode = topCandidate != null ? topCandidate.getProcedureCode() : null;
        String procName = topCandidate != null ? topCandidate.getProcedureName() : "Thủ tục hành chính cấp xã";
        String legalRef = topCandidate != null ? topCandidate.getLegalReference() : "Đang rà soát";
        String createdAt = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"));

        if (hitlRepository != null) {
            boolean duplicate = cleanWardCode != null
                    ? hitlRepository.existsByQueryIgnoreCaseAndWardCodeIgnoreCase(query, cleanWardCode)
                    : hitlRepository.existsByQueryIgnoreCase(query);
            if (duplicate) {
                return false;
            }
            String id = "HITL-AG-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
            HitlGrayZoneItem entity = HitlGrayZoneItem.builder()
                    .id(id)
                    .query(query)
                    .wardCode(cleanWardCode)
                    .wardName(effectiveWard)
                    .similarityScore(roundedScore)
                    .candidateChunkCode(chunkCode)
                    .candidateProcedureCode(procCode)
                    .candidateProcedureName(procName)
                    .legalReference(legalRef)
                    .suggestedAnswer(draftGuidance)
                    .status("PENDING")
                    .createdAt(createdAt)
                    .version(0L)
                    .build();
            hitlRepository.save(entity);
            return true;
        }

        boolean alreadyExists = fallbackQueue.stream().anyMatch(item ->
                query.equalsIgnoreCase(item.getQuery())
                        && (cleanWardCode == null || cleanWardCode.equalsIgnoreCase(item.getWardCode())));
        if (alreadyExists) return false;

        String id = "HITL-AG-" + String.format(Locale.US, "%03d", fallbackQueue.size() + 1);
        HitlGrayZoneItemDto newItem = HitlGrayZoneItemDto.builder()
                .id(id)
                .query(query)
                .wardCode(cleanWardCode)
                .wardName(effectiveWard)
                .similarityScore(roundedScore)
                .candidateChunkCode(chunkCode)
                .candidateProcedureCode(procCode)
                .candidateProcedureName(procName)
                .legalReference(legalRef)
                .suggestedAnswer(draftGuidance)
                .status("PENDING")
                .createdAt(createdAt)
                .version(0L)
                .build();

        fallbackQueue.add(0, newItem);
        while (fallbackQueue.size() > 50) {
            fallbackQueue.remove(fallbackQueue.size() - 1);
        }
        return false;
    }

    List<HitlGrayZoneItemDto> getHitlQueue(HitlGrayZoneRepository hitlRepository) {
        return getHitlQueue(hitlRepository, null);
    }

    List<HitlGrayZoneItemDto> getHitlQueue(HitlGrayZoneRepository hitlRepository,
                                           OfficerAuthService.OfficerPrincipal principal) {
        if (principal != null) {
            OfficerDeskAuthorization.requireDossierDesk(principal);
        }

        String scopedWard = resolvePrincipalWardScope(principal);
        if (hitlRepository != null) {
            if (scopedWard != null) {
                return hitlRepository.findByWardCodeIgnoreCaseOrderByCreatedAtTsDesc(scopedWard).stream()
                        .map(RagHitlQueueManager::toHitlDto)
                        .toList();
            }
            return hitlRepository.findAllByOrderByCreatedAtTsDesc().stream()
                    .map(RagHitlQueueManager::toHitlDto)
                    .toList();
        }
        if (scopedWard != null) {
            return fallbackQueue.stream()
                    .filter(item -> item.getWardCode() != null && scopedWard.equalsIgnoreCase(item.getWardCode()))
                    .toList();
        }
        return Collections.unmodifiableList(fallbackQueue);
    }

    HitlGrayZoneItemDto resolveHitlItem(HitlGrayZoneRepository hitlRepository,
                                        QueryCacheService queryCacheService,
                                        double defaultThreshold,
                                        String id,
                                        String approvedAnswer,
                                        String officerName) {
        return resolveHitlItem(
                hitlRepository, queryCacheService, null, defaultThreshold,
                id, approvedAnswer, null, null, officerName, null, null);
    }

    HitlGrayZoneItemDto resolveHitlItem(HitlGrayZoneRepository hitlRepository,
                                        QueryCacheService queryCacheService,
                                        AuditService auditService,
                                        double defaultThreshold,
                                        String id,
                                        String approvedAnswer,
                                        Long expectedVersion,
                                        OfficerAuthService.OfficerPrincipal principal,
                                        String fallbackOfficerName,
                                        String clientIp,
                                        String userAgent) {
        if (principal != null) {
            OfficerDeskAuthorization.requireDossierDesk(principal);
        }
        if (approvedAnswer == null || approvedAnswer.isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_FAILED,
                    "Nội dung phản hồi chuẩn hóa của cán bộ không được để trống.");
        }

        String effectiveOfficer = (principal != null && principal.fullName() != null && !principal.fullName().isBlank())
                ? principal.fullName().trim()
                : ((fallbackOfficerName != null && !fallbackOfficerName.isBlank())
                        ? fallbackOfficerName.trim() : "Cán bộ Một cửa");
        String effectiveBadgeId = principal != null ? principal.badgeId() : null;
        String principalWard = resolvePrincipalWardScope(principal);
        Instant now = Instant.now();

        HitlGrayZoneItemDto updated = null;
        String beforeStatus = null;
        if (hitlRepository != null) {
            HitlGrayZoneItem entity = hitlRepository.findById(id)
                    .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND,
                            "Không tìm thấy yêu cầu vùng xám với mã: " + id));
            if (principalWard != null) {
                if (entity.getWardCode() == null || !principalWard.equalsIgnoreCase(entity.getWardCode())) {
                    throw new BusinessException(ErrorCode.FORBIDDEN,
                            "Cán bộ chỉ được duyệt câu hỏi thuộc địa bàn đã phân công (" + principalWard + ").");
                }
            }
            if (!"PENDING".equalsIgnoreCase(entity.getStatus())) {
                throw new BusinessException(ErrorCode.CONFLICT,
                        "Câu hỏi " + id + " đã được duyệt trước đó và đang ở chế độ chỉ đọc.");
            }
            if (expectedVersion != null && entity.getVersion() != null && !expectedVersion.equals(entity.getVersion())) {
                throw new BusinessException(ErrorCode.CONFLICT,
                        "Câu hỏi " + id + " vừa được cập nhật bởi phiên làm việc khác. Vui lòng tải lại hàng đợi.");
            }

            beforeStatus = entity.getStatus();
            entity.setSuggestedAnswer(approvedAnswer.trim());
            entity.setStatus("APPROVED");
            entity.setResolvedBy(effectiveOfficer);
            entity.setResolvedByBadgeId(effectiveBadgeId);
            entity.setResolvedAt(now);
            try {
                HitlGrayZoneItem saved = hitlRepository.saveAndFlush(entity);
                if (saved == null) {
                    saved = hitlRepository.save(entity);
                }
                updated = toHitlDto(saved != null ? saved : entity);
            } catch (ObjectOptimisticLockingFailureException conflictEx) {
                throw new BusinessException(ErrorCode.CONFLICT,
                        "Câu hỏi " + id + " vừa được cán bộ khác duyệt đồng thời. Vui lòng tải lại hàng đợi.");
            }
        } else {
            for (int i = 0; i < fallbackQueue.size(); i++) {
                HitlGrayZoneItemDto item = fallbackQueue.get(i);
                if (item.getId().equalsIgnoreCase(id)) {
                    if (principalWard != null && (item.getWardCode() == null || !principalWard.equalsIgnoreCase(item.getWardCode()))) {
                        throw new BusinessException(ErrorCode.FORBIDDEN,
                                "Cán bộ chỉ được duyệt câu hỏi thuộc địa bàn đã phân công (" + principalWard + ").");
                    }
                    if (!"PENDING".equalsIgnoreCase(item.getStatus())) {
                        throw new BusinessException(ErrorCode.CONFLICT,
                                "Câu hỏi " + id + " đã được duyệt trước đó và đang ở chế độ chỉ đọc.");
                    }
                    if (expectedVersion != null && item.getVersion() != null && !expectedVersion.equals(item.getVersion())) {
                        throw new BusinessException(ErrorCode.CONFLICT,
                                "Câu hỏi " + id + " vừa được cập nhật bởi phiên làm việc khác. Vui lòng tải lại hàng đợi.");
                    }
                    beforeStatus = item.getStatus();
                    long nextVersion = (item.getVersion() != null ? item.getVersion() : 0L) + 1L;
                    updated = HitlGrayZoneItemDto.builder()
                            .id(item.getId())
                            .query(item.getQuery())
                            .wardCode(item.getWardCode())
                            .wardName(item.getWardName())
                            .similarityScore(item.getSimilarityScore())
                            .candidateChunkCode(item.getCandidateChunkCode())
                            .candidateProcedureCode(item.getCandidateProcedureCode())
                            .candidateProcedureName(item.getCandidateProcedureName())
                            .legalReference(item.getLegalReference())
                            .suggestedAnswer(approvedAnswer.trim())
                            .status("APPROVED")
                            .createdAt(item.getCreatedAt())
                            .resolvedBy(effectiveOfficer)
                            .resolvedByBadgeId(effectiveBadgeId)
                            .resolvedAt(now)
                            .version(nextVersion)
                            .build();
                    fallbackQueue.set(i, updated);
                    break;
                }
            }
            if (updated == null) {
                throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy yêu cầu vùng xám với mã: " + id);
            }
        }

        if (auditService != null) {
            String auditWho = effectiveBadgeId != null && !effectiveBadgeId.isBlank() ? effectiveBadgeId : effectiveOfficer;
            String auditWard = principal != null && principal.wardCode() != null
                    ? principal.wardCode()
                    : (updated.getWardCode() != null ? updated.getWardCode() : updated.getWardName());
            auditService.logProcedureAction(
                    auditWho,
                    auditWard,
                    "HITL_RESOLVE",
                    "HITL_GRAY_ZONE",
                    id,
                    updated.getVersion() != null ? updated.getVersion().intValue() : null,
                    "{\"status\":\"" + (beforeStatus != null ? beforeStatus : "PENDING") + "\"}",
                    "{\"status\":\"APPROVED\",\"wardCode\":\"" + (updated.getWardCode() != null ? updated.getWardCode() : "") + "\"}",
                    clientIp,
                    userAgent
            );
        }

        if (isEligibleForReuse(updated.getQuery(), false)) {
            List<LegalCitationDto> citations = buildValidCitations(updated);
            RagAskResponse verifiedResponse = ChatDisplayContractMapper.enrich(RagAskResponse.builder()
                    .answer(updated.getSuggestedAnswer())
                    .abstained(false)
                    .abstentionReason(HITL_APPROVED_REUSE_MARKER)
                    .hitlQueued(false)
                    .needsClarification(false)
                    .maxSimilarity(updated.getSimilarityScore())
                    .appliedThreshold(defaultThreshold)
                    .citations(citations)
                    .cached(true)
                    .suggestions(List.of("👶 Đăng ký khai sinh", "💍 Đăng ký kết hôn", "🏠 Đăng ký thường trú (CT01)", "📋 Xem 40 thủ tục"))
                    .responseTimeMs(5)
                    .disclaimer(RagQueryService.LEGAL_DISCLAIMER)
                    .build(), false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL);

            String wardName = updated.getWardName() != null ? updated.getWardName().trim() : "";
            String wardCode = updated.getWardCode() != null ? updated.getWardCode().trim() : "";
            String scopedCacheKey = (!wardCode.isEmpty() || !wardName.isEmpty())
                    ? queryCacheService.buildCacheKey(updated.getQuery(), wardCode.isEmpty() ? null : wardCode, wardName.isEmpty() ? null : wardName, null)
                    : null;

            if (scopedCacheKey != null && !scopedCacheKey.isBlank()) {
                queryCacheService.putResponse(scopedCacheKey, verifiedResponse, 86400);
            } else if (!wardCode.isEmpty()) {
                queryCacheService.putResponse(updated.getQuery() + "::" + wardCode, verifiedResponse, 86400);
            } else if (!wardName.isEmpty()) {
                queryCacheService.putResponse(updated.getQuery() + "::" + wardName, verifiedResponse, 86400);
            }
        } else {
            log.info("[HITL_RESOLVED_NO_CACHE] Item {} approved by '{}' ({}), skipped cache reuse due to OOS/ambiguous/emergency query guard.",
                    id, effectiveOfficer, effectiveBadgeId != null ? effectiveBadgeId : "-");
        }

        log.info("[HITL_RESOLVED] Item {} approved by '{}' (badge='{}', wardCode='{}', ward='{}')",
                id, effectiveOfficer, effectiveBadgeId != null ? effectiveBadgeId : "-",
                updated.getWardCode(), updated.getWardName());
        return updated;
    }

    Optional<RagAskResponse> findApprovedHitlResponse(HitlGrayZoneRepository hitlRepository,
                                                      String query,
                                                      double appliedThreshold,
                                                      long startTime) {
        return findApprovedHitlResponse(hitlRepository, query, null, appliedThreshold, startTime, false);
    }

    Optional<RagAskResponse> findApprovedHitlResponse(HitlGrayZoneRepository hitlRepository,
                                                      String query,
                                                      String wardCode,
                                                      double appliedThreshold,
                                                      long startTime,
                                                      boolean resolvedFromHistory) {
        if (hitlRepository == null || wardCode == null || wardCode.isBlank()) {
            return Optional.empty();
        }
        if (!isEligibleForReuse(query, resolvedFromHistory)) {
            return Optional.empty();
        }
        Optional<HitlGrayZoneItem> approvedOpt =
                hitlRepository.findFirstByQueryIgnoreCaseAndWardCodeIgnoreCaseAndStatusOrderByCreatedAtTsDesc(
                        query.trim(), wardCode.trim(), "APPROVED");
        if (approvedOpt.isEmpty()) {
            return Optional.empty();
        }
        HitlGrayZoneItem item = approvedOpt.get();
        if (item.getSuggestedAnswer() == null || item.getSuggestedAnswer().isBlank()) {
            return Optional.empty();
        }

        List<LegalCitationDto> citations = buildValidCitations(toHitlDto(item));
        RagAskResponse response = RagAskResponse.builder()
                .answer(item.getSuggestedAnswer().trim())
                .abstained(false)
                .abstentionReason(HITL_APPROVED_REUSE_MARKER)
                .hitlQueued(false)
                .needsClarification(false)
                .maxSimilarity(item.getSimilarityScore())
                .appliedThreshold(appliedThreshold)
                .citations(citations)
                .cached(false)
                .suggestions(List.of("👶 Đăng ký khai sinh", "💍 Đăng ký kết hôn", "🏠 Đăng ký thường trú (CT01)", "📋 Xem 40 thủ tục"))
                .responseTimeMs(Math.max(1L, System.currentTimeMillis() - startTime))
                .disclaimer(RagQueryService.LEGAL_DISCLAIMER)
                .build();

        return Optional.of(ChatDisplayContractMapper.enrich(response, false, ChatAnswerOrigin.DETERMINISTIC_GUARDRAIL));
    }

    private static List<LegalCitationDto> buildValidCitations(HitlGrayZoneItemDto item) {
        String chunkCode = item.getCandidateChunkCode();
        if (chunkCode == null || chunkCode.isBlank() || "UNKNOWN".equalsIgnoreCase(chunkCode.trim())) {
            return Collections.emptyList();
        }
        return List.of(LegalCitationDto.builder()
                .chunkCode(chunkCode.trim())
                .procedureCode(item.getCandidateProcedureCode())
                .procedureName(item.getCandidateProcedureName())
                .legalReference(item.getLegalReference())
                .similarityScore(item.getSimilarityScore())
                .build());
    }

    /**
     * Returns the wardCode restriction for a ward-level officer, or null for an authorized AG_PROVINCE inter-ward reviewer.
     */
    private static String resolvePrincipalWardScope(OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            return null;
        }
        String wardCode = principal.wardCode() != null ? principal.wardCode().trim() : "";
        if (wardCode.isEmpty()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Tài khoản cán bộ chưa được gắn đơn vị hành chính.");
        }
        if ("AG_PROVINCE".equalsIgnoreCase(wardCode)) {
            return null;
        }
        return wardCode.toUpperCase(Locale.ROOT);
    }

    private static HitlGrayZoneItemDto toHitlDto(HitlGrayZoneItem entity) {
        return HitlGrayZoneItemDto.builder()
                .id(entity.getId())
                .query(entity.getQuery())
                .wardCode(entity.getWardCode())
                .wardName(entity.getWardName())
                .similarityScore(entity.getSimilarityScore())
                .candidateChunkCode(entity.getCandidateChunkCode())
                .candidateProcedureCode(entity.getCandidateProcedureCode())
                .candidateProcedureName(entity.getCandidateProcedureName())
                .legalReference(entity.getLegalReference())
                .suggestedAnswer(entity.getSuggestedAnswer())
                .status(entity.getStatus())
                .createdAt(entity.getCreatedAt())
                .resolvedBy(entity.getResolvedBy())
                .resolvedByBadgeId(entity.getResolvedByBadgeId())
                .resolvedAt(entity.getResolvedAt())
                .version(entity.getVersion())
                .build();
    }

    private static List<HitlGrayZoneItemDto> defaultSeedHitlItems() {
        return List.of(
                HitlGrayZoneItemDto.builder()
                        .id("HITL-AG-001")
                        .query("Ba tôi già yếu đi lại khó khăn thì xã có cử người xuống tận nhà lăn tay chứng thực chữ ký được không?")
                        .wardName("Phường Mỹ Bình")
                        .similarityScore(0.612)
                        .candidateChunkCode("TTHC-CT-02-DIEU24")
                        .candidateProcedureCode("TTHC-CT-02")
                        .candidateProcedureName("Chứng thực chữ ký trong các giấy tờ, văn bản")
                        .legalReference("Khoản 2 Điều 10 & Điều 24 Nghị định 23/2015/NĐ-CP")
                        .suggestedAnswer("1. TÓM TẮT THỦ TỤC:\nNgười yêu cầu chứng thực già yếu, không thể đi lại được phép yêu cầu UBND cấp xã thực hiện chứng thực chữ ký ngoài trụ sở (tại nhà riêng).\n\n2. THÀNH PHẦN HỒ SƠ:\n- Bản chính CCCD của người yêu cầu chứng thực.\n- Văn bản, giấy tờ cần chứng thực chữ ký (điểm chỉ).\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n- Giải quyết trong ngày nhận yêu cầu.\n- Miễn thu chi phí đi lại ngoài trụ sở đối với người già yếu không thể đi lại theo quy định.\n\n4. NƠI TIẾP NHẬN & XỬ LÝ:\n- Bộ phận Một cửa UBND xã/phường tiếp nhận thông tin và cử công chức Tư pháp - Hộ tịch đến xác minh trực tiếp.\n\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\n- Khoản 2 Điều 10 và Điều 24 Nghị định 23/2015/NĐ-CP [TTHC-CT-02-DIEU24].")
                        .status("PENDING")
                        .createdAt("2026-11-05 08:40")
                        .version(0L)
                        .build(),
                HitlGrayZoneItemDto.builder()
                        .id("HITL-AG-002")
                        .query("Vợ chồng tôi làm mất giấy đăng ký kết hôn bản gốc từ năm 1998 ở xã cũ trước khi sáp nhập thì xin trích lục hay đăng ký lại?")
                        .wardName("Phường Long Xuyên")
                        .wardCode("AG_P_LONGXUYEN")
                        .similarityScore(0.568)
                        .candidateChunkCode("TTHC-HT-05-DIEU24")
                        .candidateProcedureCode("TTHC-HT-02")
                        .candidateProcedureName("Đăng ký lại kết hôn / Cấp bản sao trích lục hộ tịch")
                        .legalReference("Điều 24 Nghị định 123/2015/NĐ-CP")
                        .suggestedAnswer("1. TÓM TẮT THỦ TỤC:\n- Nếu Sổ đăng ký kết hôn năm 1998 tại UBND xã vẫn còn lưu trữ: Thực hiện thủ tục Cấp bản sao trích lục kết hôn.\n- Nếu cả bản chính Giấy chứng nhận kết hôn và Sổ hộ tịch gốc đều bị mất/hư hỏng: Thực hiện thủ tục Đăng ký lại kết hôn.\n\n2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai theo mẫu quy định.\n- Bản sao giấy tờ, tài liệu chứng minh quan hệ vợ chồng (nếu đăng ký lại).\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n- Trích lục bản sao: Giải quyết ngay trong ngày.\n- Đăng ký lại kết hôn: 05 ngày làm việc.\n\n4. NƠI TIẾP NHẬN & XỬ LÝ:\n- Bộ phận Một cửa UBND xã/phường nơi đã đăng ký trước đây hoặc nơi thường trú hiện tại.\n\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\n- Điều 24 Nghị định 123/2015/NĐ-CP [TTHC-HT-05-DIEU24].")
                        .status("PENDING")
                        .createdAt("2026-11-05 09:15")
                        .version(0L)
                        .build(),
                HitlGrayZoneItemDto.builder()
                        .id("HITL-AG-003")
                        .query("Cháu ngoại về ở nhà ông bà ngoại để đi học cấp 2 thì khai báo tạm trú hay nhập hộ khẩu thường trú?")
                        .wardName("Xã An Phú")
                        .similarityScore(0.645)
                        .candidateChunkCode("TTHC-CR-01-DIEU20")
                        .candidateProcedureCode("TTHC-CR-01")
                        .candidateProcedureName("Đăng ký thường trú / Đăng ký tạm trú (Mẫu CT01)")
                        .legalReference("Khoản 2 Điều 20 Luật Cư trú 2020")
                        .suggestedAnswer("1. TÓM TẮT THỦ TỤC:\nNgười chưa thành niên được đăng ký thường trú hoặc tạm trú tại chỗ ở hợp pháp của ông bà ngoại nếu được cha, mẹ hoặc người giám hộ và chủ hộ (ông bà ngoại) đồng ý.\n\n2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai thay đổi thông tin cư trú (Mẫu CT01) có ý kiến đồng ý của cha mẹ và chủ hộ.\n- Giấy tờ chứng minh mối quan hệ nhân thân với chủ hộ (Giấy khai sinh của mẹ và của cháu).\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n- Thường trú: 07 ngày làm việc; Tạm trú: 03 ngày làm việc.\n\n4. NƠI TIẾP NHẬN & XỬ LÝ:\n- Công an cấp xã hoặc Cổng Dịch vụ công Bộ Công an / ứng dụng VNeID.\n\n5. CĂN CỨ PHÁP LÝ & LƯU Ý:\n- Khoản 2 Điều 20 Luật Cư trú 2020 [TTHC-CR-01-DIEU20].")
                        .status("APPROVED")
                        .createdAt("2026-11-05 07:50")
                        .resolvedBy("Cán bộ Trần Thị Hương")
                        .version(1L)
                        .build()
        );
    }
}
