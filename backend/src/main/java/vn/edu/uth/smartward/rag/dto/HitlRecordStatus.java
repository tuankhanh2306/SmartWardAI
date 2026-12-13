package vn.edu.uth.smartward.rag.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Trạng thái xác nhận ghi nhận hàng đợi HITL cho lượt gọi hiện tại")
public enum HitlRecordStatus {
    RECORDED,
    CACHED_PREVIOUSLY,
    UNCONFIRMED,
    NOT_RECORDED
}
