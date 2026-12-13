package vn.edu.uth.smartward.rag.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Quyết định thô sau chốt chặn của hệ thống cho một lượt hỏi")
public enum ChatDecision {
    ANSWER,
    CLARIFY,
    HITL,
    ABSTAIN
}
