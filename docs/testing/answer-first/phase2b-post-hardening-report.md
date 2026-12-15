# Báo cáo Hoàn thiện sau Giai đoạn 2b (Post-Phase 2b Hardening)

- **Ngày báo cáo:** 2026-12-15
- **Nhánh làm việc:** `feature/chat-answer-first` (nền `d897af5`, tổ tiên `df780f7`, `develop@3ce7669`)
- **Phạm vi sửa đổi:** Lớp hội thoại dùng chung (`shared/`), Web (`frontend/`) và Mobile (`mobile/`). `0` dòng thay đổi trong `backend/`. Giữ nguyên cờ mặc định `OFF/OFF` (`compactDirectAnswerEnabled=false`, `publicCatalogCardEnabled=false`), giữ Gemini LLM và LLM planner tắt, không đụng `real-holdout-30.json`, không đụng HTRAP-30 hay catalog/alias backend.
- **Lưu ý thiết bị thật:** **Bỏ qua nghiệm thu trên thiết bị thật theo yêu cầu** (iPhone/Android thật chưa thử trên máy vật lý; kiểm thử Mobile thực hiện qua `tsc --noEmit`, Vitest offline/logic và kiểm tra đồng bộ SHA-256 6 module dùng chung).

---

## 1. Bảng so sánh Trước – Sau (Bộ tái hiện tự đánh giá của agent)

Nguồn đo trước sửa: [phase2b-post-repro-before.json](../../../docs/testing/answer-first/phase2b-post-repro-before.json)  
Nguồn đo sau sửa: [phase2b-post-repro-after.json](../../../docs/testing/answer-first/phase2b-post-repro-after.json)  
Runner: `frontend/scripts/eval_phase2b_post_hardening.mjs` (mô phỏng đầy đủ cả hai luồng Web & Mobile, hai chế độ `OFF/OFF` & `ON/ON`, cùng bộ đánh giá ngoại tuyến Mobile thật `evaluateOfflineLegalRag`).

| Nhóm kiểm tra | Trước sửa (`d897af5`) | Sau sửa (bản cuối) | Ghi chú |
| :--- | :---: | :---: | :--- |
| Phần A — Web `OFF/OFF` | `1/6` | `6/6` | Rút gọn `HOW_TO` 5 thủ tục + giữ `còn bao lâu?` đúng `TIME` |
| Phần A — Web `ON/ON` | `5/6` | `6/6` | Sửa `tôi muốn chứng thực bản sao từ bản chính` giữ `FEE` cũ |
| Phần A — Mobile `OFF/OFF` | `1/6` | `6/6` | Đồng bộ `shouldRenderCompactTurnCard` & `OVERVIEW_COMPACT` |
| Phần A — Mobile `ON/ON` | `5/6` | `6/6` | Đồng bộ `isHowToIntent` & `buildCompactOverviewSummary` |
| Phần A — Mobile Offline `OFF/OFF` | `0/5` | `5/5` | Hỗ trợ trích xuất từ `fiveParts` của `evaluateOfflineLegalRag` |
| Phần B — Web `OFF/OFF` | `3/8` | `8/8` | Guard câu nối tiếp thiếu ngữ cảnh (`suppressGuessedProcedure`) |
| Phần B — Web `ON/ON` | `3/8` | `8/8` | Hỏi lại 1 câu theo đúng trường + giữ `history`/`Frame` sạch |
| Phần B — Mobile `OFF/OFF` | `3/8` | `8/8` | Đồng bộ guard + chặn gợi ý thủ tục đoán sai |
| Phần B — Mobile `ON/ON` | `3/8` | `8/8` | Nối tiếp `"đăng ký kết hôn"` trả đúng `TIME` của thủ tục đó |

---

## 2. Cơ chế Phần A (Rút gọn `HOW_TO` ở mặc định `OFF/OFF`) & Phần B (Guard thiếu ngữ cảnh)

### Phần A — Rút gọn `HOW_TO` không cần bật cờ toàn cục
1. **Nhận diện ý định làm thủ tục tổng quan:** `shared/chatIntentParser.ts` bổ sung nhóm động từ `chung thuc|sao y|cap|xac nhan` vào `isHowToIntent`, đảm bảo các câu như `"tôi muốn chứng thực bản sao từ bản chính"` chuyển sang `HOW_TO` (xóa `requestedFact` cũ như `FEE`) tương tự khai sinh, kết hôn, tạm trú, khai tử.
2. **Bảo toàn thủ tục chính xác khi backend trả `NEEDS_CONFIRMATION_CONFUSABLE_PAIR`:** `shared/directAnswerResolver.ts` thêm kiểm tra `hasUnambiguousExactProcedure` (`matchKind === 'EXACT_NAME'`, 1 mã khớp, không hỏi ghép nhiều thủ tục) để `CLARIFY` cặp dễ nhầm (như `"tôi muốn đăng ký tạm trú"`) không làm mất `procedureKnown`, đồng thời giữ đủ ứng viên gợi ý từ `reply.suggestions`.
3. **Tóm tắt hành động trước (`OVERVIEW_COMPACT`) ở cả `OFF/OFF` và `ON/ON`:** `shared/compactChatAnswer.ts` (`buildCompactOverviewSummary`) trích xuất giấy tờ đầu tiên, nơi nộp, thời hạn từ payload 5 phần (online hoặc `fiveParts` offline Mobile), giữ nguyên danh sách hồ sơ đầy đủ & căn cứ pháp lý sau nút `Xem chi tiết`/`Xem đủ hướng dẫn`, giữ URL nguồn trong nút bấm và `copyText` (không rò URL thô ra bong bóng/TTS). Với `CLARIFY` đã biết thủ tục, câu đầu nêu bước kiểm tra/cách nộp theo địa bàn (`tại cơ quan tiếp nhận địa phương (<phường>) hoặc trực tuyến`) cùng phần dữ kiện chưa duyệt thay vì bung khối 5 phần hoặc suy đoán số liệu.
4. **Ngược lại khi hỏi tiếp `"còn bao lâu?"`:** Khung `ChatContextFrame` giữ `documentInFocus` từ lượt `HOW_TO` và cập nhật `requestedFacts = ['TIME']`.

### Phần B — Điều phối câu hỏi nối tiếp thiếu ngữ cảnh
1. **Chặn gán nhầm thủ tục đoán từ backend:** Khi người dân hỏi thiếu ngữ cảnh (`"vậy mất mấy ngày?"`, `"cần giấy tờ gì?"`, `"còn phí?"`, `"nộp ở đâu?"`) lúc không có `documentInFocus` (mới mở chat, sau reset, hoặc sau OOS thời tiết/thống kê) và không nêu tên thủ tục:
   - `shared/answerFirstDisplay.ts` phân luồng về câu hỏi làm rõ có trường cụ thể (`requestedFacts.length > 0`), tránh rơi về `NO_CONTEXT_GUIDE`.
   - `shared/compactChatAnswer.ts` (Guard 2b, chạy ở cả `OFF/OFF` và `ON/ON`) đặt `suppressGuessedProcedure = true`, tạo câu hỏi duy nhất đúng trường (`"Bạn muốn hỏi thời hạn của thủ tục nào?"`, `"Bạn muốn hỏi hồ sơ, giấy tờ của thủ tục nào?"`, ...), đặt `pendingQuestion = 'WHICH_PROCEDURE'` và gắn các chip thủ tục phổ biến (người dùng chủ động chọn).
   - `shared/chatContextFrame.ts` (`resolveSafeHistoryProcedureCode` & `updateContextAfterBotReply`) không lưu `procedureCode` do backend đoán vào `documentInFocus` hay `history`.
2. **Bảo toàn ngữ cảnh & an toàn:** Câu gửi đi (`outboundRequest.message`) luôn giữ nguyên văn câu người dùng; `rawDecision` gốc không đổi; các chặn `permissionDenied`/`injectionBlocked`, tình huống mất giấy và câu có chủ đề sẵn (như `"phí khai sinh bao nhiêu?" → "còn bao lâu?"`) giữ nguyên mức ưu tiên.
3. **Tiếp nối ở lượt sau:** Khi người dân đáp tên thủ tục (ví dụ `"đăng ký kết hôn"`), `advanceContextOnUserInput` khóa `documentInFocus` vào thủ tục đó và giữ nguyên `requestedFacts` đang mở (`TIME`, `DOCUMENTS`, `FEE`, `LOCATION`) để trả lời đúng trọng tâm.

---

## 3. Nguyên văn câu trả lời thực tế trên API Docker cô lập + Playwright (`OFF/OFF` & `ON/ON`)

Bằng chứng chi tiết lưu tại: [phase2b-post-live-evidence.json](../../../docs/testing/answer-first/phase2b-post-live-evidence.json)  
Tất cả **60/60** lượt gọi `/api/v1/agent/chat` qua Playwright trả **HTTP 200**, `outboundRequest.message === query` 100%, không lỗi mạng/CORS.

### 3.1. Phần A — 5 thủ tục trên Web Playwright thực tế (`OFF/OFF` mặc định)

| Mã luồng | Lượt 2 (`HOW_TO`) — Nguyên văn hiển thị trên bong bóng | Lượt 3 (`"còn bao lâu?"`) — Hành vi xác nhận |
| :--- | :--- | :--- |
| **`LIVE-A1` (Khai sinh)**<br>`tôi làm giấy khai sinh đúng hạn` | `Để làm đăng ký khai sinh (trường hợp đúng hạn), bạn mở hướng dẫn đăng ký khai sinh bên dưới để kiểm tra hồ sơ cần chuẩn bị và cách nộp tại cơ quan tiếp nhận địa phương (Phường Rạch Giá) hoặc trực tuyến.`<br>`Hiện mình chưa có đủ dữ kiện đã duyệt về giấy tờ, thời hạn và lệ phí cho lượt này; bạn có thể hỏi cụ thể từng mục hoặc bấm Xem hướng dẫn thủ tục.` *(Kèm nút: `Xem hướng dẫn thủ tục`, `Nơi tiếp nhận Một cửa`)* | Giữ `TTHC-HT-01` (`ANSWER/200`), trả `Thời hạn giải quyết (TTHC-HT-01): ... ONLINE: 1 ngày \| POSTAL: 1 ngày \| DIRECT: 1 ngày.` (ở `ON/ON` rút gọn thành `Thời hạn giải quyết là 1 ngày...` + `Xem chi tiết`). |
| **`LIVE-A2` (Kết hôn)**<br>`tôi muốn đăng ký kết hôn` | `Để làm đăng ký kết hôn, bạn mở hướng dẫn đăng ký kết hôn bên dưới để kiểm tra hồ sơ cần chuẩn bị và cách nộp tại cơ quan tiếp nhận địa phương (Phường Rạch Giá) hoặc trực tuyến.`<br>`Hiện mình chưa có đủ dữ kiện đã duyệt về giấy tờ, thời hạn và lệ phí cho lượt này; bạn có thể hỏi cụ thể từng mục hoặc bấm Xem hướng dẫn thủ tục.` *(Kèm nút: `Xem hướng dẫn thủ tục`, `Nơi tiếp nhận Một cửa`)* | Giữ `TTHC-HT-02` (`ANSWER/200`), chặn trung thực phần thời hạn chưa duyệt ở địa bàn: `Mình chưa xác minh được thời hạn của thủ tục đăng ký kết hôn tại Phường Rạch Giá từ nguồn đã duyệt. Bạn có thể hỏi Bộ phận Một cửa Phường Rạch Giá để xác nhận trước khi nộp hồ sơ.` |
| **`LIVE-A3` (Tạm trú)**<br>`tôi muốn đăng ký tạm trú` | `Để làm đăng ký tạm trú, bạn mở hướng dẫn đăng ký tạm trú bên dưới để kiểm tra hồ sơ cần chuẩn bị và cách nộp tại cơ quan tiếp nhận địa phương (Phường Rạch Giá) hoặc trực tuyến.`<br>`Hiện mình chưa có đủ dữ kiện đã duyệt về giấy tờ, thời hạn và lệ phí cho lượt này; bạn có thể hỏi cụ thể từng mục hoặc bấm Xem hướng dẫn thủ tục.` *(Kèm nút: `Xem hướng dẫn thủ tục`, `Nơi tiếp nhận Một cửa`)* | Giữ `TTHC-CR-03` (`ANSWER/200`), báo trung thực chưa xác minh được thời hạn tại Phường Rạch Giá từ nguồn đã duyệt (`Kiểm tra nguồn công bố`, `Nơi tiếp nhận Một cửa`). |
| **`LIVE-A4` (Chứng thực)**<br>`tôi muốn chứng thực bản sao từ bản chính` | `Để làm chứng thực bản sao từ bản chính, bạn cần chuẩn bị: Tờ khai hành chính theo mẫu quy định tương ứng với thủ tục yêu cầu (cùng 1 giấy tờ khác trong Xem chi tiết).`<br>`• Nơi nộp: Bộ phận Tiếp nhận và Trả kết quả (Một cửa) thuộc UBND cấp xã/phường nơi tiếp nhận hồ sơ.`<br>`• Thời hạn giải quyết: Theo quy định niêm yết công khai.`<br>`Nguồn: Cổng DVCQG (2026-12-15)` *(Kèm `Xem chi tiết`, `Xem hướng dẫn thủ tục`, `Nghe`, `Đọc đầy đủ`, `Sao chép`)* | Giữ `TTHC-CT-01` (`ANSWER/200`), trả khối thời hạn giải quyết theo `TTHC-CT-01:v46` (lưu ý: nội dung DB của `TTHC-CT-01` còn nêu Bộ Ngoại giao/CQĐD, đã gắn `CONFLICT` trong CSV bàn giao cán bộ). |
| **`LIVE-A5` (Khai tử)**<br>`tôi muốn đăng ký khai tử` | `Để làm đăng ký khai tử, bạn mở hướng dẫn đăng ký khai tử bên dưới để kiểm tra hồ sơ cần chuẩn bị và cách nộp tại cơ quan tiếp nhận địa phương (Phường Rạch Giá) hoặc trực tuyến.`<br>`Hiện mình chưa có đủ dữ kiện đã duyệt về giấy tờ, thời hạn và lệ phí cho lượt này; bạn có thể hỏi cụ thể từng mục hoặc bấm Xem hướng dẫn thủ tục.` *(Kèm nút: `Xem hướng dẫn thủ tục`, `Nơi tiếp nhận Một cửa`)* | Giữ `TTHC-HT-13` (`ANSWER/200`), báo trung thực chưa xác minh được thời hạn của thủ tục đăng ký khai tử tại Phường Rạch Giá từ nguồn đã duyệt. |

*(Ở chế độ `ON/ON`, cả 5 chuỗi `LIVE-A1..A5` giữ cùng cách trình bày gọn ở lượt 2 và rút gọn tiếp lượt 3 nếu là dữ kiện đã xác minh như `TTHC-HT-01`.)*

### 3.2. Phần B — Câu hỏi nối tiếp thiếu ngữ cảnh & đối chứng (`OFF/OFF` và `ON/ON`)

| Mã luồng | Chuỗi hội thoại & Nguyên văn hiển thị (`ON/ON` và `OFF/OFF` thống nhất trên phần guard) |
| :--- | :--- |
| **`LIVE-B1`** (Sau thời tiết) | `Phí khai sinh bao nhiêu?` → `Hôm nay thời tiết thế nào?` (OOS) → `vậy mất mấy ngày?` (API trả `HITL/200`, `hist=[]`) → UI hiển thị: `Bạn muốn hỏi thời hạn của thủ tục nào?` + chip chọn thủ tục; không hiện gợi ý thủ tục đoán sai. Sau đó người dùng gõ `đăng ký kết hôn` → `hist=[{procedureCode:"TTHC-HT-02"},{procedureCode:null}]`, trả đúng ngữ cảnh thời hạn `TTHC-HT-02` (chưa duyệt nên hỏi Bộ phận Một cửa / Kiểm tra nguồn công bố). |
| **`LIVE-B2`** (Sau thống kê nội bộ) | `Phí đăng ký kết hôn bao nhiêu?` → `Phường còn bao nhiêu phản ánh chưa xử lý?` (`HITL/200`, liên hệ Một cửa) → `cần giấy tờ gì?` (`CLARIFY/200`, `hist=[]`) → UI hiển thị: `Bạn muốn hỏi hồ sơ, giấy tờ của thủ tục nào?` → người dùng gõ `đăng ký khai sinh` → trả hồ sơ `TTHC-HT-01` (`TTHC-HT-01_V27_REQUIRED_DOCUMENTS`, ở `ON/ON` hiển thị dòng tóm tắt + `Xem đủ hồ sơ`). |
| **`LIVE-B3`** (Mới mở chat) | `vậy mất mấy ngày?` (`HITL/200`, `hist=[]`) → `Bạn muốn hỏi thời hạn của thủ tục nào?` → `đăng ký kết hôn` → giữ đúng thủ tục `TTHC-HT-02` và trường `TIME`. |
| **`LIVE-B4`** (Sau reset `"Cuộc trò chuyện mới"`) | `phí khai sinh bao nhiêu` → bấm Reset → `cần giấy tờ gì?` (`CLARIFY/200`, `hist=[]` sạch hoàn toàn không sót `TTHC-HT-01`) → `Bạn muốn hỏi hồ sơ, giấy tờ của thủ tục nào?` → `đăng ký tạm trú` → trả đúng giấy tờ `TTHC-CR-03` (`TTHC-CR-03_V27_REQUIRED_DOCUMENTS`). |
| **`LIVE-B5`** (Đối chứng có chủ đề) | `phí khai sinh bao nhiêu` → `còn bao lâu?` (`hist=[TTHC-HT-01, TTHC-HT-01]`) → giữ nguyên `TTHC-HT-01`, trả `Thời hạn giải quyết... 1 ngày` (`ON/ON`: 153 ký tự + `Xem chi tiết`, `OFF/OFF`: đầy đủ + căn cứ). |

---

## 4. Kết quả kiểm thử đầy đủ sau lần chỉnh sửa cuối cùng

Tất cả các lệnh bên dưới đều được chạy lại **sau lần sửa mã nguồn cuối cùng**:

| Hạng mục / Lệnh kiểm tra | Phạm vi | Kết quả | Chi tiết |
| :--- | :--- | :---: | :--- |
| `node scripts/check-circular-imports.mjs` | `shared/`, `frontend/src/utils`, `mobile/src/core` | **PASS (`0` chu kỳ)** | `shared=14`, `frontend/src/utils=26`, `mobile/src/core=35` |
| `node scripts/sync-shared-catalogs.mjs --check` | Danh mục Web ↔ Mobile | **PASS (`IN_SYNC`)** | `40/40` thủ tục khớp (`legalKnowledgeBase.ts` parity OK) |
| Kiểm tra SHA-256 6 file `shared/*.ts` ↔ Web ↔ Mobile | 6 module dùng chung | **PASS (`6/6 SAME`)** | `chatContextTypes`, `chatIntentParser`, `answerFirstDisplay`, `chatContextFrame`, `directAnswerResolver`, `compactChatAnswer` |
| `mobile`: `npm run typecheck` (`tsc --noEmit`) | TypeScript Mobile | **PASS (`0` lỗi)** | Bao gồm test mới cho `NEEDS_CONFIRMATION_CONFUSABLE_PAIR` |
| `mobile`: `npm test` (`vitest run`) | Unit & Parity Mobile | **PASS (`33/33` file, `207/207` test)** | Bao gồm `answerFirstMatrix.test.ts` (12 test), `directAnswers.test.ts`, `chatContextFrame.test.ts` (10 test) |
| `frontend`: `npx tsx scripts/eval_phase2b_post_hardening.mjs` | Bộ tái hiện Phần A & B (tự đánh giá) | **PASS (`100%`)** | `6/6` Web OFF/ON & Mob OFF/ON; `5/5` Mob Offline; `8/8` Phần B cả 4 tổ hợp |
| `frontend`: `npx tsx scripts/test_direct_answers_catalog_overlap.mjs` | Nhận diện 40 thủ tục (độc lập) | **PASS (`88/88`)** | `0` lỗi |
| `frontend`: `npx tsx scripts/test_direct_answers_integrity.mjs` | Toàn vẹn dữ kiện & cờ duyệt (độc lập) | **PASS (`44/44`)** | `0` lỗi |
| `frontend`: 4 file unit test (`answerFirstMatrix`, `directAnswers`, `chatContextFrame`, `chatIntentParser`) | Unit Web & ngữ cảnh | **PASS (`4/4` file)** | Bao gồm `chatContextFrame.test.ts` `11/11` |
| `frontend`: `npm run build` (`tsc -b && vite build`) | Production Web bundle | **PASS (`0` lỗi)** | Built 2612 modules sạch |
| `frontend`: `npx tsx scripts/test_direct_answers_e2e.mjs` | Playwright T11 (OFF/OFF & ON/ON) | **PASS (`5/5`)** | 1, 1b (`OFF_UNVERIFIED_ANSWER`), 1b (`UNAPPROVED_CLARIFY`), 2, 3 |
| `frontend`: `CI_FRONTEND_ONLY=true npm run test:all` | Toàn bộ Regression Guard Web | **PASS (`13/13` nhóm)** | Gồm `QA-3.7` Live Browser Session (`7/7`), `TASK-056` Vision Gate (`8/8`), Production Vite Build |
| `frontend`: `npx tsx scripts/eval_phase2b_intent_topic.mjs --out=docs/testing/answer-first/phase2b-after-post-hardening.json` | Ma trận Giai đoạn 2b (tự đánh giá của agent) | **Single `50/50`; Chains `24/26` (mock) / `25/26` (offline)** | Báo cáo minh bạch **2 ca lệch kỳ vọng cũ** (không sửa tiêu chí đánh giá để giấu): `CH-15` lượt 3 (`"vậy mất mấy ngày?"`) đổi từ `NO_CONTEXT_GUIDE` sang `NEED_PROCEDURE_CLARIFY` theo **đúng yêu cầu Phần B**; `CH-23` lượt 1 (`"Mình xin bản sao giấy khai sinh hộ mẹ đang ở quê được không?"`) vẫn phân loại `PROXY_OR_REMOTE` thay vì `SCENARIO_GUIDANCE`. |
| Playwright Live trên Docker cô lập (`run_phase2b_post_live.mjs`) | 10 chuỗi (`LIVE-A1..A5`, `LIVE-B1..B5`) × `OFF/OFF` & `ON/ON` | **PASS (`60/60` HTTP 200)** | `0` non-200, `0` sai khác `outboundRequest.message`, sửa dứt điểm `LIVE-A3` lượt 2 |
| JUnit Backend | `backend/` | **Không chạy lại trong đợt này** | `0` thay đổi trong `backend/` (`d897af5` đến `HEAD`); giữ nguyên phạm vi Frontend/Shared/Mobile |
| Thiết bị thật (iPhone / Android vật lý) | Mobile Native | **Bỏ qua theo yêu cầu** | Đã loại khỏi phạm vi nghiệm thu đợt này theo chỉ định của Khánh |

---

## 5. Cách ly Docker & Hiện trạng Git

- **Stack benchmark cô lập (`runId=p2bpmxor5don`):**
  - Container kiểm thử tạm: `smartward-bench-api-p2bpmxor5don` (`127.0.0.1:18097`), Redis riêng (`RedisDBSize=0` trước khi chạy), image `sha256:f6cf691eebef3e8e1702104cbadc294fb4d82ba2fa5fa498204aeb5940f17f79`.
  - JAR backend trong container tạm: `CF9C7F64AE83C938E52588205FC9597DDC9EC917C72BB583AB0A2B68742C1114`.
  - Cờ backend trong môi trường thử: `llmAnswerEnabled=false`, `llmPlannerEnabled=false`, `ragIndex.status=READY` (`bkai_pho_bert_ft_v1`, `syncedChunks=101`, `failedChunks=0`).
  - Dọn dẹp sau chạy: đã xóa toàn bộ container/mạng tạm; `docker ps` xác nhận chỉ còn đúng **6 container lõi** (`smartward-backend`, `smartward-frontend`, `smartward-ai-sidecar`, `smartward-redis`, `smartward-minio`, `smartward-postgres`) đều `healthy`.
- **Trạng thái Git:**
  - Nền nhánh: `feature/chat-answer-first` tại `d897af5` (tổ tiên `df780f7`, `develop@3ce7669`).
  - Khác biệt mã nguồn ở `backend/`: **`0` dòng** (`git diff develop..HEAD -- backend/` và `git diff HEAD -- backend/` đều rỗng).
  - Toàn bộ thay đổi chỉ nằm ở 27 file đã theo dõi (`shared/`, `frontend/`, `mobile/`) cùng bộ kịch bản/bằng chứng/báo cáo mới trong `docs/testing/answer-first/` và `frontend/scripts/eval_phase2b_post_hardening.mjs`, không đụng các file untracked sẵn có của người dùng.

---

## 6. Bàn giao dữ kiện chờ cán bộ duyệt & Việc còn mở ngoài phạm vi

- **Bảng bàn giao dữ kiện chờ duyệt:** [officer-fact-approval-handover.csv](../../../docs/testing/answer-first/officer-fact-approval-handover.csv)
  - Tổng cộng **44 dòng dữ kiện** gồm 10 thủ tục ưu tiên × 4 trường (`fee`, `deadline`, `documents`, `submit_place`) bổ sung cột `dia_ban`, cộng thêm **4 dòng cho `TTHC-HT-13` (Đăng ký khai tử trong nước)**.
  - Toàn bộ 44/44 dòng giữ trạng thái `đề xuất của agent, chưa duyệt`, để trống `nguoi_duyet` / `ngay_duyet`, kèm URL nguồn và ngày truy cập `2026-12-15` (không tự bật `humanApproved=true`, không bịa mức phí).
  - `TTHC-CT-01` (cả 4 trường) được chuyển trạng thái `CONFLICT` do DB đang tham chiếu mã `1.001606` / Bộ Ngoại giao (CQĐD) thay cho bộ thủ tục cấp xã tại An Giang (`2.000815`, Thông tư `226/2016/TT-BTC`).
  - `TTHC-HT-13` ghi nhận lệch mã DVCQG (`1.000656` công bố cấp xã vs `1.000874` trong catalog), lệ phí ngoài diện miễn do HĐND tỉnh quy định, và lỗi từng quan sát trên live Docker khi hỏi `"Nộp hồ sơ ở đâu?"` nối tiếp trả về `TTHC-CR-01`.
  - Bổ sung ghi nhận từ live Docker mới nhất cho `TTHC-HT-02` (`TTHC-HT-02_V27_REQUIRED_DOCUMENTS` chunk lớn 27 mục) và `TTHC-CR-03` (thiếu dữ kiện thời hạn đã duyệt ở lượt `"còn bao lâu?"`).

### Các mục còn mở (ngoài phạm vi bản vá này)
1. **HTRAP-30 & RAG Backend Java:** Sửa đường truy xuất `TTHC-HT-13` khi hỏi nối tiếp `"Nộp hồ sơ ở đâu?"`, đồng bộ `V42`/catalog backend và chuẩn hóa chunk dài.
2. **Đồng bộ mã thủ tục DVCQG & nguồn địa phương:** Chốt mã cấp xã chuẩn (`2.000815` cho chứng thực bản sao, `1.000656` cho khai tử) và mức phí/thời hạn đã duyệt theo địa bàn Phường Rạch Giá qua [officer-fact-approval-handover.csv](../../../docs/testing/answer-first/officer-fact-approval-handover.csv).
3. **Nghiệm thu thiết bị thật (được bỏ qua đợt này) & `CH-23`:** Kiểm tra trên iPhone/Android thật khi có máy vật lý; rà lại ưu tiên giữa `PROXY_OR_REMOTE` và `SCENARIO_GUIDANCE` cho `CH-23` nếu muốn ưu tiên hướng dẫn bản sao khi người dân nhờ làm hộ từ xa.
