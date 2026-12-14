package vn.edu.uth.smartward.agent.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import vn.edu.uth.smartward.agent.AgentActionCard;
import vn.edu.uth.smartward.rag.dto.ChatDisplayContract;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Kết quả phản hồi đa bước của CivicSupervisorAgent")
public class AgentChatResponse {

    private String answer;
    private String role;
    private List<AgentStepDto> steps;
    private List<AgentActionCard> actionCards;
    private List<LegalCitationDto> citations;
    private boolean abstained;
    private boolean fallbackUsed;
    private boolean budgetExhausted;
    private boolean injectionBlocked;
    private String traceId;
    private long totalLatencyMs;
    private String disclaimer;
    private String resolvedProcedureCode;
    private String supportedFormType;
    private List<String> suggestions;
    private List<String> alternativeProcedures;
    private boolean hitlQueued;
    private boolean needsClarification;
    private String abstentionReason;
    private Double maxSimilarity;
    private Double appliedThreshold;

    @Schema(description = "Hợp đồng chuẩn hóa phần hiển thị tương thích ngược (v1.1)")
    private ChatDisplayContract display;

    @Schema(description = "Thời gian phân tuyến công cụ (ms)")
    private Long plannerLatencyMs;

    @Schema(description = "Thời gian thực thi bước RAG (ms)")
    private Long ragLatencyMs;

    @Schema(description = "Thời gian lớp diễn đạt ChatAnswerLayer (ms)")
    private Long wordingLatencyMs;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AgentStepDto {
        private int stepIndex;
        private String toolName;
        private String label;
        private boolean success;
        private long latencyMs;
    }
}
