package vn.edu.uth.smartward.triage;

import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Dedicated public-facing DTO sanitizer for incident clusters (extracted from TwoStageTriageService).
 * Enforces:
 * - Coarse GPS rounding (3 decimals ~ 110m) & stripping reporter PII/photos/internal notes
 * - Explicit allowlist for citizen-visible handlingHistory actions
 * - Rewriting REOPENED notes to neutral public wording
 * - Exposing externalContactAgency ONLY when CONFIRMED_RECEIVED is recorded
 */
public final class IncidentClusterPublicSanitizer {

    public static final String PUBLIC_REOPEN_MESSAGE = "UBND đã mở lại vụ việc để tiếp tục xử lý";

    private static final Set<String> PUBLIC_HISTORY_ALLOWED_ACTIONS = Set.of(
            "CITIZEN_FEEDBACK",
            "RESOLVED",
            "CLAIMED_IN_PROGRESS",
            "REOPENED",
            "STATUS_UPDATED"
    );

    private IncidentClusterPublicSanitizer() {
    }

    public static IssueClusterDto sanitize(IssueClusterDto dto) {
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
}
