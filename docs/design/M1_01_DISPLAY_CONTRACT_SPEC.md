# M1-01 · Đặc tả Hợp đồng Hiển thị Tương thích ngược (Web & Mobile)

- **Nhánh ứng viên:** `feature/chat-display-contract` (tạo từ `develop@aafca68`)
- **Cờ LLM:** `smartward.chat.llm-answer.enabled=false` (mặc định tắt)
- **Nguyên tắc:** Mọi trường mới nằm trong object tùy chọn `display` (`ChatDisplayContract`). Không đổi tên, kiểu dữ liệu, hay giá trị các trường cũ (`answer`, `abstained`, `needsClarification`, `hitlQueued`, `citations`, `resolvedProcedureCode`, `cached`, `suggestions`, `alternativeProcedures`, `supportedFormType`, `actionCards`, `steps`). Không sửa router, alias, ngưỡng, truy xuất, citation, phân quyền hay quy tắc ghi HITL.

---

## 1. Lược đồ `display` (`ChatDisplayContract` v1.1)

| Trường | Kiểu | Ý nghĩa |
| --- | --- | --- |
| `contractVersion` | `string` | `"1.1"` |
| `rawDecision` | `ANSWER \| CLARIFY \| HITL \| ABSTAIN` | Suy từ cờ gốc: `hitlQueued -> HITL`, else `needsClarification -> CLARIFY`, else `abstained -> ABSTAIN`, else `ANSWER`. |
| `displayText` | `string` | Nội dung chuẩn duy nhất dùng để hiển thị, đọc TTS và sao chép. Khi `hitlRecordStatus` là `CACHED_PREVIOUSLY` hoặc `UNCONFIRMED`, chứa lời đáp trung tính không khẳng định vừa ghi mới. |
| `answerOrigin` | `TEMPLATE_VERIFIED \| LLM_GENERATED \| DETERMINISTIC_GUARDRAIL \| FALLBACK_OVERLOAD \| UNKNOWN` | Nguồn tạo nội dung lấy từ **nhánh thực thi thực tế** (hoặc `UNKNOWN` nếu enrich payload cũ không có ngữ cảnh sinh). Không suy `TEMPLATE_VERIFIED` từ sự hiện diện của `citations`. |
| `hitlRecordStatus` | `RECORDED \| CACHED_PREVIOUSLY \| UNCONFIRMED \| NOT_RECORDED` | `RECORDED` **chỉ** khi `hitlQueued=true`, `cached=false` **và** xác nhận `hitlRepository.save(...)` vừa lưu thành công bản ghi mới vào DB. Trùng `idempotencyKey`, đã tồn tại trong DB (`existsByQueryIgnoreCase`), hàng đợi trong bộ nhớ (`hitlRepository == null`), hoặc không xác minh được cache (`cached == null`) đều trả `UNCONFIRMED`. Cache hit (`cached=true`) trả `CACHED_PREVIOUSLY`. |
| `permissionDenied` | `boolean` | Từ chối do phân quyền vai trò (vd. công dân hỏi thống kê nội bộ). |
| `injectionBlocked` | `boolean` | Bị chặn bởi `PromptInjectionGuard`. |
| `fallbackUsed` | `boolean` | Đi qua nhánh dự phòng. |
| `cached` | `boolean` | Phản hồi được phục vụ từ bộ nhớ đệm. |
| `showCitations` | `boolean` | `citations.length > 0`. |
| `showProcedureMenu` | `boolean` | Hiển thị chip gợi ý thủ tục. Tắt khi `SCOPE_ROUTER_REDIRECT:*`, `permissionDenied`, `injectionBlocked`, hoặc `FALLBACK_OVERLOAD`. |
| `verifiedProcedureCode` | `string \| null` | Mã thủ tục đã xác minh (`resolvedProcedureCode`). |
| `sourceCount` | `number` | Số nguồn căn cứ đi kèm. |

---

## 2. Mẫu JSON cho bốn quyết định & nhánh dự phòng

### 2.1a. `ANSWER` từ mẫu / DB có cấu trúc (`TEMPLATE_VERIFIED`, `POST /api/v1/rag/ask`)

```json
{
  "answer": "Mình hiểu bạn hỏi về Thủ tục đăng ký kết hôn.\n\n1. TÓM TẮT THỦ TỤC: ...",
  "abstained": false,
  "abstentionReason": null,
  "maxSimilarity": 0.6862,
  "appliedThreshold": 0.60,
  "citations": [
    {
      "chunkCode": "TTHC-HT-02_V27_OVERVIEW",
      "procedureCode": "TTHC-HT-02",
      "procedureName": "Thủ tục đăng ký kết hôn",
      "title": "Tổng quan Thủ tục đăng ký kết hôn",
      "legalReference": "Luật Hộ tịch 2014"
    }
  ],
  "cached": false,
  "resolvedProcedureCode": "TTHC-HT-02",
  "supportedFormType": "TK-KH",
  "suggestions": ["Hồ sơ cần những gì?", "Lệ phí bao nhiêu?"],
  "hitlQueued": false,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "ANSWER",
    "displayText": "Mình hiểu bạn hỏi về Thủ tục đăng ký kết hôn.\n\n1. TÓM TẮT THỦ TỤC: ...",
    "answerOrigin": "TEMPLATE_VERIFIED",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": true,
    "showProcedureMenu": true,
    "verifiedProcedureCode": "TTHC-HT-02",
    "sourceCount": 1
  }
}
```

### 2.1b. `ANSWER` có citation nhưng nội dung do `generateChatResponse` / Gemini sinh (`LLM_GENERATED`)

```json
{
  "answer": "[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh được giải quyết trong ngày và miễn lệ phí...",
  "abstained": false,
  "abstentionReason": null,
  "maxSimilarity": 0.89,
  "appliedThreshold": 0.60,
  "citations": [
    {
      "chunkCode": "KS-01-DK_OVERVIEW",
      "procedureCode": "TTHC-HT-01",
      "procedureName": "Thủ tục đăng ký khai sinh",
      "title": "Thủ tục đăng ký khai sinh",
      "legalReference": "Điều 15 Luật Hộ tịch"
    }
  ],
  "cached": false,
  "resolvedProcedureCode": "TTHC-HT-01",
  "supportedFormType": "TK-KS",
  "suggestions": ["Hồ sơ cần những gì?", "Lệ phí bao nhiêu?"],
  "hitlQueued": false,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "ANSWER",
    "displayText": "[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh được giải quyết trong ngày và miễn lệ phí...",
    "answerOrigin": "LLM_GENERATED",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": true,
    "showProcedureMenu": true,
    "verifiedProcedureCode": "TTHC-HT-01",
    "sourceCount": 1
  }
}
```

### 2.2. `CLARIFY` (`POST /api/v1/rag/ask`)

```json
{
  "answer": "Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?",
  "abstained": true,
  "abstentionReason": "NEEDS_CLARIFICATION_MULTI_CANDIDATE",
  "citations": [],
  "cached": false,
  "suggestions": ["Thủ tục đăng ký khai sinh", "Thủ tục cấp bản sao trích lục hộ tịch"],
  "resolvedProcedureCode": null,
  "hitlQueued": false,
  "needsClarification": true,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "CLARIFY",
    "displayText": "Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": true,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

### 2.3. `HITL`: Ghi DB mới (`RECORDED`) vs Trùng / In-memory (`UNCONFIRMED`) vs Cache (`CACHED_PREVIOUSLY`)

**a) Xác nhận vừa lưu bản ghi mới vào DB (`cached=false` và `hitlRepository.save(...)` thành công -> `RECORDED`):**
```json
{
  "answer": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.",
  "abstained": true,
  "abstentionReason": "Điểm tương đồng cao nhất (0.328) thấp hơn ngưỡng sàn (0.48): Ghi nhận hàng đợi HITL để cán bộ bổ sung.",
  "citations": [],
  "cached": false,
  "suggestions": ["Đăng ký khai sinh", "Đăng ký kết hôn"],
  "hitlQueued": true,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "HITL",
    "displayText": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": true,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

**b) Không xác nhận ghi DB mới (`UNCONFIRMED`) — trùng `idempotencyKey`, đã tồn tại trong DB, hàng đợi trong bộ nhớ (`hitlRepository == null`), hoặc `cached == null`:**
```json
{
  "answer": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.",
  "abstained": true,
  "citations": [],
  "cached": false,
  "suggestions": ["Đăng ký khai sinh", "Đăng ký kết hôn"],
  "hitlQueued": true,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "HITL",
    "displayText": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Bạn có thể chọn thủ tục gợi ý bên dưới hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã/phường để được hướng dẫn chính xác.",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "UNCONFIRMED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": true,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

**c) Lượt trúng Redis cache (`cached=true` -> `CACHED_PREVIOUSLY`):**
```json
{
  "answer": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.",
  "abstained": true,
  "citations": [],
  "cached": true,
  "suggestions": ["Đăng ký khai sinh", "Đăng ký kết hôn"],
  "hitlQueued": true,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "HITL",
    "displayText": "Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Bạn có thể chọn thủ tục gợi ý bên dưới hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã/phường để được hướng dẫn chính xác.",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "CACHED_PREVIOUSLY",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": true,
    "showCitations": false,
    "showProcedureMenu": true,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

### 2.4. `ABSTAIN` (Ngoài phạm vi & Từ chối phân quyền RBAC)

**Ngoài phạm vi (`SCOPE_ROUTER_REDIRECT:*`):**
```json
{
  "answer": "Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.",
  "abstained": true,
  "abstentionReason": "SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE",
  "citations": [],
  "cached": false,
  "suggestions": ["Đăng ký khai sinh", "Đăng ký kết hôn"],
  "hitlQueued": false,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "ABSTAIN",
    "displayText": "Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": false,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

**Từ chối phân quyền (`POST /api/v1/agent/chat`, công dân hỏi thống kê nội bộ):**
```json
{
  "answer": "Chức năng thống kê vận hành nội bộ (hồ sơ quá hạn SLA, tổng hợp sự cố cấp xã) chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.",
  "role": "CITIZEN",
  "abstained": true,
  "fallbackUsed": false,
  "injectionBlocked": false,
  "citations": [],
  "hitlQueued": false,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "ABSTAIN",
    "displayText": "Chức năng thống kê vận hành nội bộ (hồ sơ quá hạn SLA, tổng hợp sự cố cấp xã) chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.",
    "answerOrigin": "DETERMINISTIC_GUARDRAIL",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": true,
    "injectionBlocked": false,
    "fallbackUsed": false,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": false,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

### 2.5. `FALLBACK` (`POST /api/v1/agent/chat` quá tải)

```json
{
  "answer": "Hệ thống trợ lý đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã.",
  "role": "CITIZEN",
  "abstained": true,
  "fallbackUsed": true,
  "citations": [],
  "hitlQueued": false,
  "needsClarification": false,
  "display": {
    "contractVersion": "1.1",
    "rawDecision": "ABSTAIN",
    "displayText": "Hệ thống trợ lý đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã.",
    "answerOrigin": "FALLBACK_OVERLOAD",
    "hitlRecordStatus": "NOT_RECORDED",
    "permissionDenied": false,
    "injectionBlocked": false,
    "fallbackUsed": true,
    "cached": false,
    "showCitations": false,
    "showProcedureMenu": false,
    "verifiedProcedureCode": null,
    "sourceCount": 0
  }
}
```

---

## 3. Quy tắc tương thích ngược & Bảng ánh xạ UI (dùng chung cho Web M1-02 và Mobile M1-03)

Khi `response.display` vắng mặt (payload từ backend cũ hoặc cache/KB offline), Web và Mobile phải suy về cùng cấu trúc chuẩn ở client:
- `rawDecision`: `hitlQueued ? HITL : needsClarification ? CLARIFY : abstained ? ABSTAIN : ANSWER`.
- `hitlRecordStatus`: nếu `!hitlQueued` -> `NOT_RECORDED`; nếu `hitlQueued && cached === true` -> `CACHED_PREVIOUSLY`; mọi trường hợp `hitlQueued === true` còn lại không có `display.hitlRecordStatus === 'RECORDED'` -> `UNCONFIRMED` (tuyệt đối **không** tự suy thành `RECORDED`).
- `answerOrigin`: nếu không có `display.answerOrigin`, gắn `UNKNOWN` (cho `ANSWER`) hoặc `DETERMINISTIC_GUARDRAIL` (cho `CLARIFY`/`HITL`/`ABSTAIN`).
- `displayText`: nếu `hitlRecordStatus` là `CACHED_PREVIOUSLY` hoặc `UNCONFIRMED`, không dùng *"Câu hỏi đã được ghi nhận..."* mà dùng thông điệp trung tính không khẳng định đã ghi. Mọi UI render, TTS và nút Sao chép phải đọc chung từ `displayText`.

| Trường hợp (`rawDecision` / trạng thái) | Văn bản hiển thị, TTS & Sao chép | Menu gợi ý thủ tục (`showProcedureMenu`) | Trích dẫn (`showCitations`) | Dock / Banner hành động |
| --- | --- | --- | --- | --- |
| `ANSWER` (`TEMPLATE_VERIFIED`, `LLM_GENERATED`, hoặc `UNKNOWN`) | `display.displayText` | Chỉ chip câu hỏi tiếp theo của đúng thủ tục (hoặc ẩn nếu không có) | Hiển thị nút xem căn cứ (`sourceCount > 0`) | Mở form nếu có `supportedFormType`; nút chọn thủ tục khác nếu có `alternativeProcedures`; không gán nhãn "mẫu cố định" khi `answerOrigin=LLM_GENERATED` hoặc `UNKNOWN` |
| `CLARIFY` | `display.displayText` | Hiện tối đa 3–6 chip ứng viên theo `suggestions` | Ẩn (`false`) | Nhấn chip để hỏi tiếp thủ tục tương ứng |
| `HITL` + `RECORDED` (chỉ khi DB xác nhận lưu mới) | `display.displayText` | Theo `display.showProcedureMenu` | Ẩn (`false`) | Dock hỗ trợ ghi nhận đã chuyển rà soát + số ĐT & chỉ đường UBND |
| `HITL` + `CACHED_PREVIOUSLY` / `UNCONFIRMED` | Lời đáp trung tính (không khẳng định vừa ghi nhận) | Theo `display.showProcedureMenu` | Ẩn (`false`) | Dock hỗ trợ chỉ dẫn liên hệ Một cửa UBND (tuyệt đối không ghi "đã được ghi nhận") |
| `ABSTAIN` (ngoài phạm vi / `SCOPE_ROUTER_REDIRECT`) | `display.displayText` | **Ẩn (`false`)** — không chèn menu 40 thủ tục sau câu thời tiết/ngoài phạm vi | Ẩn (`false`) | Không mở form hành chính |
| `ABSTAIN` (`permissionDenied=true` hoặc `injectionBlocked=true`) | `display.displayText` | **Ẩn (`false`)** | Ẩn (`false`) | Nhãn từ chối theo phân quyền / an toàn, không hiển thị card tạo hồ sơ |
| `ABSTAIN` + `FALLBACK_OVERLOAD` (hoặc mất mạng offline) | `display.displayText` (hoặc mẫu lỗi mạng/offline) | **Ẩn (`false`)** | Ẩn nếu không từ dữ kiện xác minh | Cho phép thử lại |

---

## 4. Giới hạn đường cơ sở M0 & Tracking cho M1-02 / M1-03 / M1-04

1. **Phạm vi tập đo:** 112 câu (`data-pipeline/rag-dataset/ground-truth.json` 80 câu `sha=AA4F5EAC7493` + `hard-traps-out-of-scope.json` 32 câu `sha=07073CA6D192`). Không đọc/chạy `real-holdout-30.json`.
2. **Hai tập DEV chưa có file độc lập:** `DEV 40` và `DEV-2 16` chưa tồn tại dưới dạng tệp riêng trong repo/worktree.
3. **Đặc thù tập đo trên `develop@aafca68`:** Bộ đo có **1 lượt `cache_hit` nội bộ** (`RAG-DIR-006`) và **1 ca `HTTP 422`** (`RAG-DIR-039`, `len=1165 > 1000`).
4. **Lỗi RAG có sẵn tách riêng (`HTRAP-30`):** `HTRAP-30` chuyển từ `HITL` (`8ccf4db`) sang `ANSWER` (`TTHC-BT-01`, `sim=0.6200`) trên `develop@aafca68`. Giữ nguyên `HTRAP-30` trong bảng hồi quy M1 và **không sửa `RagHybridFallbackMatcher` trong M1**; mở task điều tra riêng để giữ bằng chứng M1 đạt **0 thay đổi quyết định và nguồn** so với `develop@aafca68`.
