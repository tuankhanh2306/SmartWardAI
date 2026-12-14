package vn.edu.uth.smartward.rag.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.*;

import java.util.List;

/**
 * Citizen legal inquiry response with citations, similarity metrics, and disclaimer.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Kết quả giải đáp pháp lý của hệ thống SmartWard AI")
public class RagAskResponse {

    @Schema(description = "Nội dung câu trả lời hoặc hướng dẫn thủ tục")
    private String answer;

    @Schema(description = "Trạng thái từ chối trả lời (true nếu S_max < theta hoặc ngoài phạm vi)", example = "false")
    private boolean abstained;

    @Schema(description = "Lý do hệ thống từ chối trả lời (khi abstained = true)")
    private String abstentionReason;

    @Schema(description = "Điểm tương đồng Cosine cao nhất tìm thấy trong CSDL", example = "0.864")
    private double maxSimilarity;

    @Schema(description = "Ngưỡng chốt chặn an toàn được áp dụng (theta)", example = "0.78")
    private double appliedThreshold;

    @Schema(description = "Danh sách các căn cứ pháp lý đã được hậu kiểm tra trích dẫn")
    private List<LegalCitationDto> citations;

    @Schema(description = "Phản hồi có được lấy từ Redis Cache hay không", example = "false")
    private boolean cached;

    @Schema(description = "Thời gian phản hồi tính bằng mili-giây", example = "45")
    private long responseTimeMs;

    @Schema(description = "Tuyên bố miễn trừ trách nhiệm pháp lý")
    private String disclaimer;

    @Schema(description = "Danh sách nút gợi ý nhanh liên quan (quick suggestion chips)")
    private List<String> suggestions;

    @Schema(description = "Danh sách tối đa 3 thủ tục ứng viên thay thế cho nút 'Không đúng? Chọn thủ tục khác'")
    private List<String> alternativeProcedures;

    @Schema(description = "Mã thủ tục hành chính xác định được từ dữ liệu (VD: TTHC-HT-01)")
    private String resolvedProcedureCode;

    @Schema(description = "Mã biểu mẫu trực tuyến được hỗ trợ (CT01 | TK-KS | TK-KH | TK-BTXH, hoặc null nếu chưa có mẫu điện tử)")
    private String supportedFormType;

    @Schema(description = "Trạng thái thực sự đã ghi câu hỏi vào hàng đợi rà soát cán bộ trên máy chủ hay chưa", example = "false")
    private boolean hitlQueued;

    @Schema(description = "Cờ cho biết hệ thống đang hỏi làm rõ câu hỏi ngắn/mơ hồ hoặc nhiều thủ tục ứng viên", example = "false")
    private boolean needsClarification;

    @Schema(description = "Hợp đồng chuẩn hóa phần hiển thị tương thích ngược (v1.1)")
    private ChatDisplayContract display;

    @Schema(description = "Thời gian riêng của lớp diễn đạt (ms), null nếu không qua lớp diễn đạt")
    private Long wordingLatencyMs;
}
