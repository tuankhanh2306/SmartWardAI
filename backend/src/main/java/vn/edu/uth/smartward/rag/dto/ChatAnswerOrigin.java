package vn.edu.uth.smartward.rag.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Nguồn tạo nội dung câu trả lời hiện hành")
public enum ChatAnswerOrigin {
    TEMPLATE_VERIFIED,
    LLM_GENERATED,
    DETERMINISTIC_GUARDRAIL,
    FALLBACK_OVERLOAD,
    UNKNOWN
}
