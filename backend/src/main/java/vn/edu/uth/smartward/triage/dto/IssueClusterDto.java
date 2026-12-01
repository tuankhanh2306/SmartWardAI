package vn.edu.uth.smartward.triage.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Incident cluster DTO for ward officer map view and dashboard.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Schema(description = "Thông tin cụm sự cố hiện trường phục vụ bản đồ cán bộ UBND")
public class IssueClusterDto {

    @Schema(description = "ID cụm sự cố", example = "1")
    private Long id;

    @Schema(description = "Mã định danh cụm sự cố", example = "CLUST_20261104_001")
    private String clusterCode;

    @Schema(description = "Lĩnh vực sự cố (ROAD_DAMAGE, FLOODING, ENVIRONMENT, LIGHTING_ELECTRICAL, ORDER_SECURITY, TRAFFIC_ACCIDENT)", example = "ROAD_DAMAGE")
    private String category;

    @Schema(description = "Tiêu đề tóm tắt sự cố", example = "Đoạn trước số 15 Võ Oanh có ổ gà khá sâu")
    private String title;

    @Schema(description = "Tọa độ vĩ độ tâm cụm", example = "10.8035600")
    private BigDecimal centerLatitude;

    @Schema(description = "Tọa độ kinh độ tâm cụm", example = "106.7142160")
    private BigDecimal centerLongitude;

    @Schema(description = "Số lượng phản ánh trùng lặp đã gộp vào cụm", example = "5")
    private Integer reportCount;

    @Schema(description = "Trạng thái xử lý (OPEN, IN_PROGRESS, RESOLVED)", example = "OPEN")
    private String status;

    @Schema(description = "Phiên bản lạc quan chống ghi đè đồng thời")
    private Long version;

    @Schema(description = "Địa chỉ hiện trường đại diện")
    private String addressText;

    @Schema(description = "Nguồn gốc tọa độ (GPS, PIN_DRAGGED, MANUAL)")
    private String locationSource;

    @Schema(description = "Sai số định vị (m)")
    private Double locationAccuracyM;

    @Schema(description = "Mã đơn vị hành chính cấp xã/phường", example = "AG_P_LONGXUYEN")
    private String wardCode;

    @Schema(description = "Thời điểm nhận phản ánh đầu tiên")
    private OffsetDateTime firstReportedAt;

    @Schema(description = "Thời điểm nhận phản ánh gần nhất")
    private OffsetDateTime lastReportedAt;

    @Schema(description = "Danh sách đường dẫn xem ảnh hiện trường dành riêng cho Cán bộ UBND (bị xóa sạch ở API công khai)")
    private List<String> photoUrls;

    @Schema(description = "Tổng số ảnh hiện trường đính kèm trong cụm (0 ở API công khai)")
    private Integer photoCount;

    @Schema(description = "Đơn vị / tổ phụ trách xử lý sự cố (UBND giao việc)")
    private String assignedUnit;

    @Schema(description = "Cán bộ / cá nhân được giao trực tiếp xử lý")
    private String assignedToOfficer;

    @Schema(description = "Nội dung việc cần làm khi phân công")
    private String assignmentTask;

    @Schema(description = "Mã cán bộ UBND đã tiếp nhận / phân công (người giao)")
    private String assignedByBadge;

    @Schema(description = "Thời điểm phân công xử lý")
    private OffsetDateTime assignedAt;

    @Schema(description = "Kết quả xử lý & phản hồi gửi về người dân")
    private String resolutionNote;

    @Schema(description = "Đầu mối cơ quan bên ngoài đã liên hệ gần nhất (chỉ có khi cán bộ thực sự xác nhận)")
    private String externalContactAgency;

    @Schema(description = "Thời điểm cán bộ xác nhận đã liên hệ cơ quan bên ngoài gần nhất")
    private OffsetDateTime externalContactAt;

    @Schema(description = "Ghi chú nội dung đã liên hệ cơ quan bên ngoài gần nhất")
    private String externalContactNote;

    @Schema(description = "Danh sách nhiều cuộc gọi liên hệ cơ quan bên ngoài (TASK-073)")
    private List<ExternalContactEntry> externalContacts;

    @Schema(description = "Lịch sử xử lý từng bước của sự cố")
    private List<HandlingHistoryEntry> handlingHistory;

    @Schema(description = "Danh sách phản ánh con trong cụm (chỉ trả về cho Cán bộ UBND)")
    private List<ClusterReportItem> reports;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ExternalContactEntry {
        private String id;
        private String timestamp;
        private String actorBadge;
        private String agency;
        private String dialedPhone;
        private String contactPerson;
        private String outcome; // NO_ANSWER | SPOKE | CONFIRMED_RECEIVED
        private String note;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class HandlingHistoryEntry {
        private String timestamp;
        private String actorBadge;
        private String action;
        private String status;
        private String assignedUnit;
        private String assignedToOfficer;
        private String visibility; // INTERNAL | PUBLIC
        private String note;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ClusterReportItem {
        private String reportCode;
        private String description;
        private OffsetDateTime submittedAt;
        private List<String> photoUrls;
        private String reporterPhone;
        private String addressText;
        private BigDecimal latitude;
        private BigDecimal longitude;
    }
}
