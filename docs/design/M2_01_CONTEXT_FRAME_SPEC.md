# M2-01 · Khung Ngữ cảnh Đa lượt Trong Màn hình (Web & Mobile)

- **Nhánh:** `feature/chat-context-frame` (từ `feature/chat-display-contract@d6cd53a`)
- **Phạm vi:** Dùng chung một state machine thuần TypeScript tại [shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/shared/chatContextFrame.ts), đồng bộ 100% sang Web ([frontend/src/utils/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/frontend/src/utils/chatContextFrame.ts)) và Mobile ([mobile/src/core/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/mobile/src/core/chatContextFrame.ts)). Không lưu ra `localStorage`, `AsyncStorage`, URL hay DB; mất hoàn toàn khi đóng màn hình hoặc bấm làm mới cuộc trò chuyện. Không thay đổi backend, ngưỡng RAG, router, alias, citation, HITL hay `HTRAP-30`; cờ LLM mặc định tắt (`false`).

---

## 1. Kiểu dữ liệu (`ChatContextFrame`)

- `goal`: `'PROCEDURE_INFO' | 'LOST_DOCUMENT' | 'RE_REGISTER' | 'COPY_EXTRACT' | 'FEE_TIME_CHECK' | 'CLARIFYING' | null`
- `documentInFocus`: `{ procedureCode: string | null; procedureName: string | null; documentType: string | null } | null`
- `requestedFact`: `'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION' | 'LEGAL_BASIS' | 'ELIGIBILITY' | 'OVERVIEW' | null`
- `confirmedFacts`: `{ registrationYear?: number; birthYear?: number; lostPaperKind?: 'ORIGINAL' | 'COPY' | 'BIRTH_CERTIFICATE' | 'UNKNOWN'; hasCivilRegistryBook?: boolean | 'UNKNOWN' }`
- `pendingQuestion`: `'REGISTRATION_YEAR' | 'LOST_PAPER_KIND' | 'CIVIL_REGISTRY_BOOK_STATUS' | 'WHICH_PROCEDURE' | 'CLARIFY_DOCUMENT' | null`
- `turnCount`: `number`

---

## 2. Quy tắc chuyển trạng thái

1. **Xóa sạch ngữ cảnh (`createEmptyChatContextFrame`) khi:**
   - Người dùng bấm làm mới cuộc trò chuyện (`handleResetChat` trên [CitizenPortal.tsx](file:///e:/SmartWardAI-m2-context/frontend/src/pages/CitizenPortal.tsx) và [LegalRagChatScreen.tsx](file:///e:/SmartWardAI-m2-context/mobile/src/screens/LegalRagChatScreen.tsx)).
   - Chuyển sang ngoài phạm vi (thời tiết, hộ chiếu, GPLX, giờ làm việc UBND, báo sự cố hiện trường...) hoặc chào hỏi / cảm ơn / tạm biệt.
   - Đổi sang thủ tục/giấy tờ khác khi đang giữ thủ tục cũ (`topicSwitched=true`, `contextResetReason='NEW_TOPIC'`) -> xóa toàn bộ `confirmedFacts` và `pendingQuestion` cũ, chỉ giữ thủ tục mới (người dùng đang trả lời `WHICH_PROCEDURE` thì vẫn giữ `requestedFact` từ câu hỏi ngay trước đó).
2. **Xử lý mốc năm (`"2010"` vs `"tôi sinh năm 2010"`):**
   - `"2010"` (năm trần / `"năm 2010"`) **chỉ** gán `confirmedFacts.registrationYear = 2010` khi `pendingQuestion === 'REGISTRATION_YEAR'`. Nếu không phải đang hỏi năm đăng ký, không gán `registrationYear` mà hỏi làm rõ thủ tục/ý nghĩa mốc năm (`pendingQuestion = 'WHICH_PROCEDURE'`).
   - `"tôi sinh năm 2010"` (có ngữ cảnh năm sinh) chỉ gán `confirmedFacts.birthYear = 2010`, tuyệt đối **không** ghi đè `registrationYear`; nếu đang chờ `REGISTRATION_YEAR` thì giữ nguyên `pendingQuestion = 'REGISTRATION_YEAR'` và hỏi lại năm đăng ký giấy tờ (phần hướng dẫn pháp lý theo tình huống để sang **M2-02**).
3. **Câu hỏi nối tiếp ngắn (`"còn phí?"`, `"mất bao lâu?"`, `"nộp ở đâu?"`):**
   - Khi đã có `documentInFocus`: giữ nguyên `documentInFocus` & `confirmedFacts`, cập nhật `requestedFact`, tạo `effectiveQuery` đầy đủ ngữ cảnh gửi cho bộ tra cứu (bong bóng câu hỏi vẫn hiển thị nguyên văn lời người dân).
   - Khi chưa có `documentInFocus`: gán `requestedFact`, đặt `pendingQuestion = 'WHICH_PROCEDURE'` và trả `CLARIFY` cục bộ hỏi rõ thủ tục nào kèm 4 nút gợi ý. Nếu người dân chọn/gõ tên thủ tục ngay lượt kế tiếp, hệ thống giữ `requestedFact` và dựng `effectiveQuery` đúng câu hỏi ban đầu cho thủ tục đó.
4. **Cập nhật sau phản hồi của bot (`updateContextAfterBotReply`):**
   - Xóa khung nếu phản hồi là `SCOPE_ROUTER_REDIRECT:*` hoặc `ABSTAIN` ẩn menu.
   - Đồng bộ `documentInFocus` theo `resolvedProcedureCode` / `citations[0]` khi câu trả lời có căn cứ; suy `pendingQuestion` khi bot đang hỏi năm đăng ký, loại giấy bị mất, sổ hộ tịch, hoặc làm rõ thủ tục.

---

## 3. Kết quả kiểm thử & Ca chưa xác minh

- **Kiểm tra đồng bộ (`shared` / `Web` / `Mobile`):** `node scripts/sync-shared-catalogs.mjs --check` PASS (`40/40` thủ tục); hash SHA-256 của `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts` và `mobile/src/core/chatContextFrame.ts` trùng khớp 100% (`D4157F75...`).
- **Web:** `tsc --noEmit` & `npm run build` (`vite build`) 0 lỗi; `chatContextFrame.test.ts` **5/5**; `chatDisplayContract.test.ts` **15/15**; `test_chatbox_production.mjs` **44/44**; `test_rag_gray_zone_ux.mjs` **33/33**; `test_intent_matching_regression.mjs` **49/49**; `test_challenger_robustness.mjs` **69/69**; `test_intent_resolution.mjs` PASS; Playwright `test_session_expiry_e2e.mjs` **7/7**, `test_weather_local_e2e.mjs` **3/3**, `test_context_frame_e2e.mjs` **PASS** (4 kịch bản đa lượt `"còn phí?"`, làm mới & đổi chủ đề).
- **Mobile:** `tsc --noEmit` 0 lỗi; `vitest run` **21/21 file test (154/154 ca PASS)** gồm `chatContextFrame.test.ts` **5/5** và `chatDisplayContract.test.ts` **8/8**.
- **Các ca chưa xác minh ở M2-01:** (1) Nhánh hướng dẫn pháp lý có điều kiện cho mất bản chính/bản sao/chứng sinh & điều kiện đăng ký lại (thuộc **M2-02**); (2) Tương tác đa lượt trực tiếp qua API backend Docker sống trên chuỗi hội thoại 3–4 bước (`test_context_frame_e2e.mjs` chạy với API ngắt để kiểm tra cô lập phía client); (3) Kiểm thử trên điện thoại Mobile thật (thuộc **M4**) và bật cờ Gemini (thuộc **M3**, hiện vẫn tắt).
