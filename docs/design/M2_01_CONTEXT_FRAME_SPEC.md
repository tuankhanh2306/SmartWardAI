# M2-01 · Khung Ngữ cảnh Đa lượt Trong Màn hình (Web & Mobile)

- **Nhánh:** `feature/chat-context-frame` (từ `feature/chat-display-contract@d6cd53a`)
- **Phạm vi:** Dùng chung một state machine thuần TypeScript tại [shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/shared/chatContextFrame.ts), đồng bộ 100% sang Web ([frontend/src/utils/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/frontend/src/utils/chatContextFrame.ts)) và Mobile ([mobile/src/core/chatContextFrame.ts](file:///e:/SmartWardAI-m2-context/mobile/src/core/chatContextFrame.ts)). Không lưu ra `localStorage`, `AsyncStorage`, URL hay DB; mất hoàn toàn khi đóng màn hình hoặc bấm làm mới cuộc trò chuyện. Không thay đổi backend, ngưỡng RAG, router, alias, citation, HITL hay `HTRAP-30`; cờ `smartward.chat.llm-answer.enabled` giữ tắt (`false`).

---

## 1. Kiểu dữ liệu & Bất biến truy vấn

- `goal`: `'PROCEDURE_INFO' | 'LOST_DOCUMENT' | 'RE_REGISTER' | 'COPY_EXTRACT' | 'FEE_TIME_CHECK' | 'CLARIFYING' | null`
- `documentInFocus`: `{ procedureCode: string | null; procedureName: string | null; documentType: string | null } | null`
- `requestedFact`: `'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION' | 'LEGAL_BASIS' | 'ELIGIBILITY' | 'OVERVIEW' | null`
- `confirmedFacts`: `{ registrationYear?: number; birthYear?: number; lostPaperKind?: 'ORIGINAL' | 'COPY' | 'BIRTH_CERTIFICATE' | 'UNKNOWN'; hasCivilRegistryBook?: boolean | 'UNKNOWN' }`
- `pendingQuestion`: `'REGISTRATION_YEAR' | 'LOST_PAPER_KIND' | 'CIVIL_REGISTRY_BOOK_STATUS' | 'WHICH_PROCEDURE' | 'CLARIFY_DOCUMENT' | null`
- `turnCount`: `number`
- **Bất biến `outboundQuery === raw`:** `advanceContextOnUserInput` luôn trả `outboundQuery` (và `effectiveQuery` tương thích ngược) bằng đúng câu gốc đã trim của người dùng, không ghép tên thủ tục hay mốc năm vào câu gửi RAG/offline. Ngữ cảnh chỉ hỗ trợ ở lớp hậu quyết định (`resolvePostDecisionPresentation`) và trường `history` gửi kèm theo epoch chủ đề.

---

## 2. Quy tắc chuyển trạng thái, Hậu quyết định & Chống Race Condition

1. **Xóa sạch ngữ cảnh (`createEmptyChatContextFrame`) và cô lập `history`:**
   - Bấm `"Cuộc trò chuyện mới"` / làm mới (`handleResetChat` trên [CitizenPortal.tsx](file:///e:/SmartWardAI-m2-context/frontend/src/pages/CitizenPortal.tsx) và [LegalRagChatScreen.tsx](file:///e:/SmartWardAI-m2-context/mobile/src/screens/LegalRagChatScreen.tsx)): tăng `conversationEpochRef` và `topicEpochRef`, đặt lại trạng thái loading, xóa toàn bộ tin nhắn và khung ngữ cảnh. Mọi phản hồi từ request đang bay trước khi bấm làm mới đều bị bỏ qua qua kiểm tra `conversationEpochRef.current !== requestEpoch`, không khôi phục ngữ cảnh hay chèn tin nhắn cũ.
   - Chuyển sang ngoài phạm vi (thời tiết, hộ chiếu, GPLX, giờ làm việc UBND, sự cố hiện trường...) hoặc chào hỏi / cảm ơn / tạm biệt: xóa khung ngữ cảnh và tăng `topicEpochRef` để `historyPayload` của lượt sau luôn rỗng (`[]`), không rò rỉ thủ tục cũ.
   - Đổi sang thủ tục/giấy tờ khác khi đang giữ thủ tục cũ (`topicSwitched=true`, `contextResetReason='NEW_TOPIC'`): tăng `topicEpochRef`, gửi `historyPayload = []`, xóa `confirmedFacts` và `pendingQuestion` cũ (trừ trường hợp vừa trả lời `WHICH_PROCEDURE` thì vẫn bảo toàn `requestedFact` hậu quyết định).
2. **Xử lý mốc năm (`"2010"` vs `"tôi sinh năm 2010"`):**
   - `"2010"` (năm trần / `"năm 2010"`) **chỉ** gán `confirmedFacts.registrationYear = 2010` và `justConfirmedRegistrationYear = 2010` khi `pendingQuestion === 'REGISTRATION_YEAR'`. Nếu không phải đang hỏi năm đăng ký, đặt `pendingQuestion = 'WHICH_PROCEDURE'`.
   - `"tôi sinh năm 2010"` chỉ gán `confirmedFacts.birthYear = 2010`, tuyệt đối **không** ghi đè `registrationYear`; nếu đang chờ `REGISTRATION_YEAR` thì giữ `pendingQuestion = 'REGISTRATION_YEAR'` và tạo `localClarification` dùng ở hậu quyết định.
3. **Trình bày hậu quyết định (`resolvePostDecisionPresentation`):**
   - Luôn chạy **sau** khi nhận kết quả backend/offline (`displayTextOverride`, `overrideSuggestions`, `pendingQuestionSignal`, `preferredSectionId` trong `{2, 3, 4, 5, null}`), không làm thay đổi quyết định `ANSWER/CLARIFY/HITL/ABSTAIN` hay `citations`.
   - Khi backend trả `ANSWER` hợp lệ (`!abstained && !needsClarification`): giữ nguyên `displayText` từ máy chủ và tự mở đúng mục (`preferredSectionId`, ví dụ mục `3` cho `FEE`/`TIME`).
   - Khi backend trả `CLARIFY`/`ABSTAIN` trên câu nối tiếp nguội (`"còn phí?"`), câu tách năm sinh (`"tôi sinh năm 2010"`), hoặc xác nhận mốc năm trần (`"2010"` sau `REGISTRATION_YEAR`): hiển thị lời hỏi làm rõ / ghi nhận mốc năm tương ứng mà không bịa quy định pháp lý (phần pháp lý chi tiết thuộc **M2-02**).
   - Trên Mobile, `cacheKey` phiên được phân tách theo `${wardCode}::${procScope}::${normalizedQuery}` để tránh `"còn phí?"` nguội và ấm đè cache của nhau.
4. **Suy `pendingQuestion` an toàn (`inferPendingQuestionFromReply`):**
   - Chỉ nhận từ trường tường minh `reply.pendingQuestion`, hoặc khi `needsClarification === true` và câu hỏi chứa mệnh đề nghi vấn kết thúc bằng `?` hỏi trực tiếp về năm đăng ký, loại giấy bị mất, hoặc tình trạng Sổ hộ tịch.
   - Các đoạn văn xuôi khẳng định/hướng dẫn nhắc tới `"Sổ hộ tịch"`, `"năm đăng ký"`, `"bản chính"` trong câu `ANSWER` hoặc ngoài mệnh đề `?` không bao giờ kích hoạt `CIVIL_REGISTRY_BOOK_STATUS`.

---

## 3. Kết quả kiểm thử & Ca chưa xác minh

- **Đồng bộ mã dùng chung (`shared` / `Web` / `Mobile`):** `node scripts/sync-shared-catalogs.mjs --check` PASS (`40/40` thủ tục); SHA-256 của `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts` và `mobile/src/core/chatContextFrame.ts` trùng khớp 100% (`64C39FBB10150404D5CF288A94F9BFA554CC8A1245B32C6B416F2D2C828FA305`). Không sửa tệp nào trong `backend/`.
- **Web:** `tsc --noEmit` & `npm run build` (`vite build`) 0 lỗi; `chatContextFrame.test.ts` **6/6**; `chatDisplayContract.test.ts` **15/15**; `test_chatbox_production.mjs` **44/44**; `test_rag_gray_zone_ux.mjs` **33/33**; `test_intent_matching_regression.mjs` **49/49**; `test_challenger_robustness.mjs` **69/69**; `test_intent_resolution.mjs` PASS; Playwright `test_session_expiry_e2e.mjs` **7/7**, `test_weather_local_e2e.mjs` **3/3**, `test_context_frame_e2e.mjs` **4/4 PASS ở cả 2 chế độ** (ngoại tuyến & Live Docker API cô lập `http://127.0.0.1:18094` chạy JAR M1 cùng sidecar `bkai_pho_bert_ft_v1`: đã xác minh payload `POST /api/v1/agent/chat` giữ nguyên câu gốc `"còn phí?"`, `history: []` khi nguội / sau reset / sau chuyển thời tiết, `history` mang `TTHC-HT-01` khi ấm và giải đúng lệ phí khai sinh, đồng thời bấm `"Cuộc trò chuyện mới"` khi request kết hôn đang trễ 1200ms đã hủy phản hồi cũ và không khôi phục ngữ cảnh).
- **Mobile:** `tsc --noEmit` 0 lỗi; `vitest run` **21/21 file test (155/155 ca PASS)** gồm `chatContextFrame.test.ts` **6/6** và `chatDisplayContract.test.ts` **8/8**.
- **Docker cốt lõi (6 container):** Tất cả 6 container `Up (healthy)`, tổng RAM đo thực tế `~771.1 MiB` (`<= 2048 MiB`), các container tạm `smartward-m2-*` đã được dọn sạch.
- **Các ca chưa xác minh ở M2-01:** (1) Nhánh hướng dẫn pháp lý có điều kiện cho mất bản chính/bản sao/chứng sinh & điều kiện đăng ký lại (thuộc **M2-02**); (2) Kiểm thử UI/tương tác trên thiết bị Mobile thật (thuộc **M4**); (3) Bật cờ Gemini LLM (thuộc **M3**, hiện vẫn tắt); (4) Lỗi `HTRAP-30` (đã tách thành task RAG riêng).
