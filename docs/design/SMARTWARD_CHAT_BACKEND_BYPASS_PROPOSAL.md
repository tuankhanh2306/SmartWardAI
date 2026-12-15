# Đề xuất đường trả dữ kiện tất định phía Backend (T08)

**Ngày lập:** 15/12/2026 · **Nhánh:** `feature/chat-direct-answers` · **Trạng thái:** Đề xuất (chưa sửa mã Backend theo giới hạn Mục 8)

## 1. Quan sát tại mã nguồn hiện tại (`develop@a073b4f`)

1. **`CivicSupervisorAgent.java:487-525` (`buildExecutionPlan`):**
   - Đã bỏ qua LLM planner cho câu chào, câu ngắn/mơ hồ, tư vấn nhiều hướng và tra cứu một thủ tục (`isDirectProcedureLookupQuery`).
   - Khi `llmPlannerEnabled` bật và truy vấn rơi vào fallback mặc định với ngân sách còn `>= 4000 ms`, vẫn gọi `aiModelClient.generateChatResponse(...)`.

2. **`RagQueryService.java:344-349` và `869-897` (`generateGroundedAnswerWithOrigin`):**
   - Tắt cờ `smartward.chat.llm-answer.enabled=false` chỉ tắt bước **diễn đạt/chọn preset cuối** (`ChatAnswerLayer`), nhưng với profile có Gemini (`dev,gemini` / production), `RagQueryService` vẫn gọi `aiModelClient.generateChatResponse(systemPrompt, guardedQuery)` ở dòng `876` để sinh toàn bộ bài hướng dẫn 5 mục từ `llmChunks`.
   - Với câu hỏi đơn về sự thật công khai (`FEE`, `TIME`, `DOCUMENTS`, `LOCATION`) đã có `candidateChunks` xác thực và `resolvedProcCode`, bước gọi LLM sinh bài văn 5 mục gây ra độ trễ ~2.500–5.900 ms dù phần hiển thị trực tiếp (`CompactChatAnswer` / `VerifiedAnswerFacts`) chủ yếu dùng dữ kiện cấu trúc đã kiểm chứng từ DB và trích dẫn.
   - Đáng chú ý, ngay tại dòng `883` đã tồn tại hàm tất định `buildStructuredFallbackAnswer(candidateChunks, ward.wardName(), ward.officeAddress())` với `ChatAnswerOrigin.TEMPLATE_VERIFIED`.

## 2. Đề xuất thay đổi cộng thêm (sau cờ thử nghiệm riêng)

Đề xuất bổ sung công tắc độc lập, **tắt mặc định**:
`smartward.rag.deterministic-fact-bypass.enabled: false`

### Điều kiện kích hoạt an toàn (tất cả phải đồng thời đúng)
1. Đã vượt qua toàn bộ chốt kiểm tra quyền (`CitizenScopeGuard`), chống tiêm chỉ thị (`PromptInjectionFilter`), định tuyến phạm vi (`RagScopeRouter`), ngưỡng RAG và xác nhận cặp dễ nhầm (`CONFIRM_CONFUSABLE_PAIR` ở dòng `319-341`).
2. Quyết định cuối cùng là `ANSWER` (tuyệt đối không bỏ qua cho `CLARIFY`, `HITL`, `ABSTAIN`).
3. Câu hỏi chỉ cần sự thật cấu trúc của một thủ tục đã xác minh (`resolvedProcCode` rõ ràng, `citations` cùng mã thủ tục & khớp địa bàn, `VerifiedAnswerFacts` trích xuất được dữ kiện).
4. Không thuộc câu hỏi cần tổng hợp phức tạp đa điều kiện tự do.

### Hành vi khi bật cờ
- Giữ nguyên toàn bộ `verifyCitations`, `verifiedFacts`, `resolvedProcCode`, `alternativeProcedures`, `supportedFormType`, `lockedSuggestions`, và bảo toàn hợp đồng hiển thị `ChatDisplayContract` (`answerOrigin = TEMPLATE_VERIFIED`).
- Bỏ qua bước gọi `aiModelClient.generateChatResponse` sinh bài 5 mục ở dòng `876` và dùng trực tiếp `buildStructuredFallbackAnswer(...)` kết hợp `VerifiedAnswerFacts`, giúp `llmMs ~ 1–5 ms` thay vì `2.500–5.900 ms`.
- Đếm tách biệt số lần gọi thật của planner (`llmPlannerCalled`), legacy draft LLM (`legacyDraftLlmCalled`), và wording LLM (`wordingLlmCalled`) trong response metadata để nghiệm thu minh bạch trên profile `dev,gemini` trước khi bật mặc định.

## 3. Phương án quay lui
- Tắt `smartward.rag.deterministic-fact-bypass.enabled=false` ngay trong cấu hình môi trường; hành vi Backend quay về 100% đường gọi cũ không cần sửa lại mã nguồn hoặc DB.
