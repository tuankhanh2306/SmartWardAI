package vn.edu.uth.smartward.triage.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.*;

/**
 * Unified request payload for UBND Officer incident handling (TASK-073 & TASK-074):
 * - Claim (OPEN -> IN_PROGRESS)
 * - Assign to unit & specific officer with task description
 * - Log multiple external agency calls (NO_ANSWER / SPOKE / CONFIRMED_RECEIVED)
 * - Update internal progress note & citizen-visible feedback separately
 * - Resolve (requires resolutionNote), Return to Queue (IN_PROGRESS -> OPEN), Reopen (RESOLVED -> IN_PROGRESS with mandatory reason)
 * - Optimistic concurrency check via expectedVersion (409 CONFLICT on stale write)
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Yêu cầu cập nhật xử lý sự cố hiện trường của Cán bộ UBND (TASK-073 & TASK-074)")
public class ClusterHandlingUpdateRequest {

    @Schema(description = "Trạng thái mục tiêu (OPEN, IN_PROGRESS, RESOLVED, REJECTED)")
    private String status;

    @Schema(description = "Loại thao tác tường minh: CLAIM, ASSIGN, LOG_EXTERNAL_CONTACT, PROGRESS_UPDATE, RESOLVE, RETURN_TO_QUEUE, REOPEN")
    private String actionType;

    @Schema(description = "Phiên bản hiện tại của cụm sự cố để chống ghi đè đồng thời (409 CONFLICT nếu đã thay đổi)")
    private Long expectedVersion;

    @Schema(description = "Đơn vị phụ trách xử lý")
    private String assignedUnit;

    @Schema(description = "Cán bộ / cá nhân được giao trực tiếp xử lý (tách biệt với người giao)")
    private String assignedToOfficer;

    @Schema(description = "Nội dung việc cần làm khi phân công")
    private String assignmentTask;

    @Schema(description = "Ghi chú tiến độ nội bộ ('Đã xử lý như thế nào?' — chỉ hiển thị trong nhật ký nội bộ cán bộ)")
    private String internalProgressNote;

    @Schema(description = "Kết quả xử lý / Nội dung phản hồi gửi về người dân")
    private String resolutionNote;

    @Schema(description = "Alias cũ tương thích ngược cho resolutionNote")
    private String note;

    @Schema(description = "Xác nhận cán bộ đã thực sự gọi / liên hệ cơ quan bên ngoài")
    private boolean confirmExternalContact;

    @Schema(description = "Tên cơ quan / đầu mối bên ngoài đã liên hệ (VD: Công an Phường Long Xuyên)")
    private String externalContactAgency;

    @Schema(description = "Số điện thoại thực tế cán bộ đã gọi")
    private String externalContactPhone;

    @Schema(description = "Tên người nghe máy / trực ban (nếu biết)")
    private String externalContactPerson;

    @Schema(description = "Kết quả cuộc gọi: NO_ANSWER (Chưa bắt máy), SPOKE (Đã trao đổi), CONFIRMED_RECEIVED (Đầu mối xác nhận tiếp nhận)")
    private String externalContactOutcome;

    @Schema(description = "Nội dung trao đổi trong cuộc gọi với cơ quan bên ngoài")
    private String externalContactNote;

    @Schema(description = "Lý do bắt buộc khi mở lại vụ việc đã đóng (REOPEN) hoặc trả về hàng chờ (RETURN_TO_QUEUE)")
    private String reason;
}
