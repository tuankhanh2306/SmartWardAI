package vn.edu.uth.smartward.rag.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * Backward-compatible display metadata derived strictly after RAG/Agent decision points.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Hợp đồng chuẩn hóa phần hiển thị tương thích ngược cho Web và Mobile")
public class ChatDisplayContract {

    @Builder.Default
    @Schema(description = "Phiên bản hợp đồng hiển thị", example = "1.1")
    private String contractVersion = "1.1";

    @Schema(description = "Quyết định gốc suy từ cờ của hệ thống (ANSWER | CLARIFY | HITL | ABSTAIN)")
    private ChatDecision rawDecision;

    @Schema(description = "Nội dung chuẩn dùng thống nhất cho hiển thị, TTS và sao chép")
    private String displayText;

    @Schema(description = "Nguồn sinh nội dung thực tế")
    private ChatAnswerOrigin answerOrigin;

    @Schema(description = "Trạng thái ghi nhận hàng đợi HITL thực tế cho lượt yêu cầu hiện tại")
    private HitlRecordStatus hitlRecordStatus;

    @Schema(description = "Yêu cầu bị từ chối do phân quyền vai trò")
    private boolean permissionDenied;

    @Schema(description = "Yêu cầu bị chặn bởi bộ lọc prompt injection")
    private boolean injectionBlocked;

    @Schema(description = "Đã đi qua nhánh dự phòng")
    private boolean fallbackUsed;

    @Schema(description = "Phản hồi được phục vụ từ bộ nhớ đệm")
    private boolean cached;

    @Schema(description = "Cho phép hiển thị danh sách căn cứ pháp lý")
    private boolean showCitations;

    @Schema(description = "Cho phép hiển thị nhóm nút gợi ý thủ tục")
    private boolean showProcedureMenu;

    @Schema(description = "Mã thủ tục đã xác minh (null nếu chưa xác định)")
    private String verifiedProcedureCode;

    @Schema(description = "Số lượng nguồn căn cứ hợp lệ đi kèm")
    private int sourceCount;

    @Schema(description = "Dữ kiện xác minh theo từng trường (FEE | TIME | DOCUMENTS | LOCATION)")
    private Map<String, VerifiedFieldFactDto> verifiedFacts;

    @Schema(description = "Chế độ kết xuất thực tế của lớp diễn đạt (LEGACY | LLM | TEMPLATE_REJECTED | FALLBACK_PROVIDER)")
    private String renderMode;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class VerifiedFieldFactDto {
        private String value;
        private String sourceCode;
        private String sourceTitle;
        private boolean verified;
        private String procedureCode;
        private String wardScope;
        private List<String> sourceCodes;
    }
}
