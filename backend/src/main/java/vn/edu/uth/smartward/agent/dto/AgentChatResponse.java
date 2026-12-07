package vn.edu.uth.smartward.agent.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import vn.edu.uth.smartward.agent.AgentActionCard;
import vn.edu.uth.smartward.rag.dto.LegalCitationDto;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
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
