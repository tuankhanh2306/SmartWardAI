package vn.edu.uth.smartward.triage.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UrgentIncidentAlertDto {
    private String clusterCode;
    private String category;
    private String title;
    private String addressText;
    private String wardCode;
    private String status;
    private String urgencyReason;
    private Integer reportCount;
    private Integer photoCount;
    private String claimedByBadge;
    private String claimedByName;
    private String assignedToOfficer;
    private String assignedUnit;
    private OffsetDateTime firstReportedAt;
    private OffsetDateTime lastReportAt;
}
