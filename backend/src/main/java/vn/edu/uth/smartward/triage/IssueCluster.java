package vn.edu.uth.smartward.triage;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.ColumnTransformer;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "issue_clusters")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class IssueCluster {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cluster_code", nullable = false, unique = true, length = 50)
    private String clusterCode;

    @Column(name = "category", nullable = false, length = 50)
    private String category;

    @Column(name = "title", nullable = false, columnDefinition = "TEXT")
    private String title;

    @Column(name = "center_latitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal centerLatitude;

    @Column(name = "center_longitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal centerLongitude;

    @Column(name = "center_embedding", columnDefinition = "vector(768)")
    @ColumnTransformer(write = "CAST(? AS vector)")
    private String centerEmbedding;

    @Column(name = "embedding_model", nullable = false, length = 100)
    @Builder.Default
    private String embeddingModel = "bkai_pho_bert_ft_v1";

    @Column(name = "report_count", nullable = false)
    @Builder.Default
    private Integer reportCount = 1;

    @Column(name = "status", nullable = false, length = 50)
    @Builder.Default
    private String status = "OPEN";

    @Version
    @Column(name = "version", nullable = false)
    @Builder.Default
    private Long version = 0L;

    @Column(name = "assigned_unit", length = 200)
    private String assignedUnit;

    @Column(name = "assigned_to_officer", length = 160)
    private String assignedToOfficer;

    @Column(name = "assignment_task", columnDefinition = "TEXT")
    private String assignmentTask;

    @Column(name = "assigned_by_badge", length = 64)
    private String assignedByBadge;

    @Column(name = "assigned_at")
    private OffsetDateTime assignedAt;

    @Column(name = "resolution_note", columnDefinition = "TEXT")
    private String resolutionNote;

    @Column(name = "external_contact_agency", length = 200)
    private String externalContactAgency;

    @Column(name = "external_contact_at")
    private OffsetDateTime externalContactAt;

    @Column(name = "external_contact_note", columnDefinition = "TEXT")
    private String externalContactNote;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "external_contacts", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private List<Map<String, Object>> externalContacts = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "handling_history", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private List<Map<String, Object>> handlingHistory = new ArrayList<>();

    @Column(name = "ward_code", length = 64)
    private String wardCode;

    @OneToMany(mappedBy = "cluster", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    @Builder.Default
    private List<CivicReport> reports = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "first_reported_at", nullable = false, updatable = false)
    private OffsetDateTime firstReportedAt;

    @UpdateTimestamp
    @Column(name = "last_reported_at", nullable = false)
    private OffsetDateTime lastReportedAt;
}
