# Báo cáo Nghiệm thu Nâng cấp Hội thoại Trả lời Trực diện (T01–T13)

- **Kế hoạch tham chiếu:** [SMARTWARD_CHAT_DIRECT_ANSWERS_PLAN.md](file:///E:/SmartWardAI/docs/design/SMARTWARD_CHAT_DIRECT_ANSWERS_PLAN.md)
- **Nhánh làm việc:** `feature/chat-direct-answers` (tách từ `develop@a073b4f`)
- **Ngày hoàn tất nghiệm thu T13:** 2026-12-15
- **Phạm vi:** Mobile + Web + `shared/` (lớp hiển thị, phân tích ý định, ngữ cảnh đa lượt, kiểm soát nguồn/địa bàn, cuộn & render, đo độ trễ và đánh giá tự động). Không sửa mã backend.

---

## 1. Siêu dữ liệu, Tính toàn vẹn & Cờ Rollback (Section 8 — Nhóm 1)

### 1.1 Chuỗi commit trên nhánh `feature/chat-direct-answers`

| Mốc | Commit | Nội dung chính |
|---|---|---|
| Base | `a073b4f` | `develop` gốc trước khi triển khai T01–T13 |
| T01 | `601b38f` | Chụp baseline 10 lượt, kiểm tra vòng lặp import (18 cycles), tạo bộ tái hiện lỗi |
| T02 | `ce7092c` | Rà ma trận 40×4 (`facts-40x4.csv`) và đồng bộ `publicCatalogFacts.ts` (`humanApproved: false`) |
| T03 | `90203ec` | Tách `shared/chatContextTypes.ts`, xóa toàn bộ 18 vòng lặp import xuống 0 |
| T04 | `44dbd02` | Bộ phân tích ý định `chatIntentParser.ts`, cờ T02 `humanApproved`, chuyển trạng thái ngữ cảnh |
| T05–T06 | `f6887ba`, `3f2872f` | Cờ rollback `directAnswerFlags.ts`, khóa xác thực 4 phần `directAnswerResolver.ts`, nén câu `compactChatAnswer.ts` (44/44 integrity) |
| T07, T09, T10 | `0674e5e` | Mobile `ChatTurnCard.tsx`, `chatScrollController.ts`, giữ xuống dòng `sanitizeCitizenAnswerText`, sửa `LegalRagChatScreen.tsx`, test chống tái phát |
| T11 | `1b2e195` | Tích hợp Web `CitizenPortal.tsx` đồng bộ 4 chế độ cờ + `test_direct_answers_e2e.mjs` |
| T08 | `347dcd7` | Đo độ trễ Cold/Warm trên Docker cô lập, mô phỏng chậm/timeout & đề xuất [SMARTWARD_CHAT_BACKEND_BYPASS_PROPOSAL.md](file:///E:/SmartWardAI/docs/design/SMARTWARD_CHAT_BACKEND_BYPASS_PROPOSAL.md) |
| T12 | `46a0c76` | Sinh `dev-400.json`, `blind-eval-120-draft.json`, `before-after-blind-30-sheet.csv`, bổ sung parser/context và chạy đánh giá Live/DEV |
| T13 | *(commit T13)* | Đóng gói `rag-parity-112.csv/.json`, `ui-render-timing.json` và báo cáo nghiệm thu này |

### 1.2 Khóa bất biến Backend, Holdout & Dữ liệu mù

- **Diff Backend so với `develop`:** `git diff --exit-code develop -- backend/` trả mã thoát `0` (**0 dòng thay đổi**).
- **SHA-256 Backend JAR (`backend/target/smartward-backend-1.0.0-SNAPSHOT.jar`):**
  - Trước T01 (`baseline-manifest.json`): `F549A557BAF9D157D92CC744AD0F40E4B4FB7A46A7AE2907A61F2FC0E70E3536`
  - Tại T13 (`Get-FileHash`): `F549A557BAF9D157D92CC744AD0F40E4B4FB7A46A7AE2907A61F2FC0E70E3536` (**trùng khớp hoàn toàn**).
  - *Lưu ý đối chiếu:* Tài liệu [mobile-independent-review.md](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/mobile-independent-review.md) ghi nhận lượt đối chiếu trên container cũ dùng JAR `CF9C7F64...`; báo cáo này không so chéo số ký tự giữa JAR `CF9C7F64...` và JAR `F549A557...`.
- **Bộ đánh giá mù `blind-eval-120-draft.json`:**
  - `contentSha256`: `6A204AB13069B3A057974C45FF935CE091F4B3D3965634916FED50F68D107FD7`
  - `reviewerStatus`: `DRAFT_PENDING_INDEPENDENT_REVIEWER`, `blindSetLocked`: `false`
  - Xác minh không trùng câu hỏi với `dev-400.json` và **không đọc/chạy `real-holdout-30.json`**.
- **Phiếu chấm mù 30 cặp Trước/Sau:** [before-after-blind-30-sheet.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/before-after-blind-30-sheet.csv). Bảng khóa giải mã (`before-after-blind-30-key.csv`) được lưu **tuyệt đối ngoài Git** tại thư mục scratch phiên làm việc (`C:\Users\ASUS\.gemini\antigravity\brain\0d48ff6d-2d7a-4958-80a0-0a239bfe76f0\scratch\before-after-blind-30-key.csv`).
- **Gemini thật:** Không gọi Gemini thật, không đọc `.env`/API key trong suốt T01–T13.

### 1.3 Ma trận 4 chế độ cờ tính năng & Hành vi mặc định trên Mobile

Định nghĩa tại [directAnswerFlags.ts](file:///E:/SmartWardAI/shared/directAnswerFlags.ts) (`DIRECT_ANSWER_DISPLAY_VERSION = '2026-12-15.da-v2'`): mặc định cả hai cờ đều **`false`** (`DEFAULT_DIRECT_ANSWER_FLAGS`) và đọc trực tiếp tĩnh `process.env.EXPO_PUBLIC_COMPACT_DIRECT_ANSWER`, `process.env.EXPO_PUBLIC_PUBLIC_CATALOG_CARD` cho Metro/Expo iOS.

| Chế độ `(compactDirectAnswerEnabled / publicCatalogCardEnabled)` | Trạng thái | Hành vi thực tế đã xác minh |
|---|---|---|
| **`OFF / OFF` (Mặc định Mobile & Web khi chưa đặt env)** | Mặc định phát hành an toàn | Giữ thẻ tương thích ngược, nhưng đã áp dụng: (1) giữ xuống dòng/bullet trong `sanitizeCitizenAnswerText`, (2) nhận diện đổi ý `T7-08` sang `TTHC-HT-04` (bản sao) và `T7-09` hỏi lại 1 ý (`102` ký tự trong `OFF_OFF_DEFAULT`), (3) chặn rò rỉ dữ kiện sai địa bàn/chưa duyệt khi `verifiedFacts` không hợp lệ và báo trung thực chưa xác minh (`91` ký tự ở `T7-01/04/05`, `52` ở `T7-07/10`, `65` ở `T7-02`). Tuy nhiên **`T7-03` (`9.171` ký tự) và `T7-06` (`8.694` ký tự) vẫn mở toàn bộ 5 mục** vì `compactDirectAnswerEnabled=false`. |
| **`ON / OFF`** | Bật thẻ gọn, tắt T02 | Thu gọn mặc định theo đúng trường được hỏi (`T7-03: 146` ký tự thay vì `9.225`; `T7-06: 47` ký tự thay vì `8.741`) kèm nút mở rộng tại chỗ (`Xem chi tiết` / `Xem đủ hồ sơ`), đọc ngắn theo mặc định (`ttsShortText`), có nút `Đọc đầy đủ` (`ttsFullText`). Không dùng bảng T02. |
| **`OFF / ON`** | Tắt thẻ gọn, bật T02 | Với bảng T02 hiện tại (`humanApproved: false`, `AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF`), bộ lọc chứng cứ chặn **100%** mọi trường chưa được người duyệt ký, không tự điền `0đ` ở `summary`, `details` hay `TTS`. (Đã khóa qua 44/44 test `test_direct_answers_integrity.mjs`.) |
| **`ON / ON` (với T02 thật chưa duyệt)** | Bật cả hai cờ (chờ người duyệt T02) | Kết quả trên 10 lượt live Docker giống **`ON / OFF`** vì toàn bộ ô `publicCatalogFacts` đều mang `humanApproved: false` nên bị chặn hoàn toàn; chỉ được phép phát giá trị T02 sau khi có người duyệt đánh dấu `humanApproved: true` và nguồn đối chiếu hợp lệ. |

---

## 2. Đối chiếu Nguyên văn 10 lượt Mục 7.1 (Live Docker `127.0.0.1:18094`, `AG_P_RACHGIA`)

Nguồn đo Trước (T01): [baseline-10-turns.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/baseline/baseline-10-turns.json) (`20261215024708-cc5b92`).  
Nguồn đo Sau (T12/T13): [eval-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/eval-summary.json) (`20261215032500-f139a2`, tách riêng **độ dài thu gọn mặc định `defaultLength`** và **độ dài khi bấm mở rộng `expandedLength`**).

| Lượt | Câu hỏi | Trước (T01 Baseline) — `length` & trích dẫn nguyên văn | Sau (`OFF / OFF` Mặc định) — `length` & trích dẫn nguyên văn | Sau (`ON / OFF` và `ON / ON` T02 chưa duyệt) — `default / expanded` & trích dẫn nguyên văn |
|---|---|---|---|---|
| **T7-01** | `phí khai sinh như thế nào ?` | `CLARIFY`, **286 ký tự**: *"Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh? Bạn hãy chọn một thủ tục phù hợp bên dưới hoặc mô tả rõ hơn nhu cầu để mình hướng dẫn đầy đủ hồ sơ, thời hạn và lệ phí tại UBND Phường Rạch Giá, Tỉnh An Giang (Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang) nhé."* (`citationCount: 0`) | `CLARIFY`, **91 ký tự**, `hideProcedureNameQuestion: true`: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* | **91 / 91 ký tự**, `UNVERIFIED_HONEST`, `hideProcedureNameQuestion: true`: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* |
| **T7-02** | `còn bao lâu?` | `ANSWER` (`TTHC-HT-01`), **8.649 ký tự** (mất `\n\n` sau sanitize): *"**Thời hạn giải quyết (TTHC-HT-01):** chưa xác minh • **Nguồn đối chiếu:** chưa xác minh Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh. 1. TÓM TẮT THỦ TỤC: ..."* | `ANSWER` (`TTHC-HT-01`), **65 ký tự**: *"Chưa xác minh được thời hạn giải quyết từ nguồn trích dẫn hợp lệ."* | **65 / 65 ký tự**, `UNVERIFIED_HONEST`: *"Chưa xác minh được thời hạn giải quyết từ nguồn trích dẫn hợp lệ."* |
| **T7-03** | `nộp ở đâu?` | `ANSWER` (`TTHC-HT-01`), **9.174 ký tự**: *"**Nơi tiếp nhận & giải quyết (TTHC-HT-01):** - Cơ quan tiếp nhận & trả kết quả: Trung tâm Phục vụ hành chính công cấp xã (NĐ 118/2025, sửa đổi bởi NĐ 367/2025 & NĐ 309/2026). • **Nguồn đối chiếu:** Thủ tục đăng ký khai sinh – Cơ quan, thời hạn và lệ phí Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh..."* | `ANSWER` (`TTHC-HT-01`), **9.171 ký tự** (vẫn mở đủ 5 mục vì cờ compact đang `false`, đã giữ `\n\n` và loại markdown `**`): *"Nơi tiếp nhận & giải quyết (TTHC-HT-01): - Cơ quan tiếp nhận & trả kết quả: Trung tâm Phục vụ hành chính công cấp xã (NĐ 118/2025, sửa đổi bởi NĐ 367/2025 & NĐ 309/2026).\n• Nguồn đối chiếu: Thủ tục đăng ký khai sinh – Cơ quan, thời hạn và lệ phí \n\nMình hiểu bạn hỏi về Thủ tục đăng ký khai sinh..."* | **146 / 9.225 ký tự**, `RAG_VERIFIED`: *"Nơi tiếp nhận là - Cơ quan tiếp nhận & trả kết quả: Trung tâm Phục vụ hành chính công cấp xã (NĐ 118/2025, sửa đổi bởi NĐ 367/2025 & NĐ 309/2026)."* *(phần 5 mục nằm trong `details` thu gọn)* |
| **T7-04** | `phí làm giấy khai sinh` | `CLARIFY`, **286 ký tự**: giống T7-01 (*"Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh? ..."*) | `CLARIFY`, **91 ký tự**: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* | **91 / 91 ký tự**, `UNVERIFIED_HONEST`: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* |
| **T7-05** | `Đăng ký khai sinh hết bao nhiêu tiền?` | `CLARIFY`, **286 ký tự**: giống T7-01 (*"Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh? ..."*) | `CLARIFY`, **91 ký tự**: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* | **91 / 91 ký tự**, `UNVERIFIED_HONEST`: *"Mình chưa xác minh được mức phí đăng ký khai sinh ở Phường Rạch Giá từ nguồn đã được duyệt."* |
| **T7-06** | `Đăng ký khai sinh` | `ANSWER` (`TTHC-HT-01`), **8.691 ký tự**: *"Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh. 1. TÓM TẮT THỦ TỤC: ..."* | `ANSWER` (`TTHC-HT-01`), **8.694 ký tự** (giữ nguyên toàn văn 5 mục khi cờ compact tắt): *"Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh.\n\n1. TÓM TẮT THỦ TỤC: ..."* | **47 / 8.741 ký tự**, `RAG_VERIFIED`: *"Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh."* *(bấm `Xem đủ hồ sơ` để mở 8.741 ký tự)* |
| **T7-07** | `chi phí làm giấy bao nhiêu` | `ANSWER` (`TTHC-HT-01`), **8.924 ký tự**: *"**Lệ phí (TTHC-HT-01):** chưa xác minh • **Nguồn đối chiếu:** chưa xác minh Mình hiểu bạn hỏi..."* | `ANSWER` (`TTHC-HT-01`), **52 ký tự**: *"Chưa xác minh được lệ phí từ nguồn trích dẫn hợp lệ."* | **52 / 52 ký tự**, `UNVERIFIED_HONEST`: *"Chưa xác minh được lệ phí từ nguồn trích dẫn hợp lệ."* |
| **T7-08** | `không, mình xin bản sao` | `CLARIFY`, **358 ký tự** (rơi vào menu 6 nút chung): *"Bà con đang cần tìm hiểu hoặc làm loại giấy tờ, thủ tục cụ thể nào tại UBND Phường Rạch Giá..."* | `CLARIFY` -> định tuyến đúng **`TTHC-HT-04`**, **881 ký tự**: hướng dẫn 2 điều kiện Điều 63, 64 Luật Hộ tịch 2014 (8.000đ/bản sao TT 281/2016/TT-BTC vs `TTHC-CT-01` vs rà sổ `< 01/01/2016`) + 1 câu hỏi làm rõ. | **881 / 881 ký tự**, `SAFETY_OR_SCENARIO` (`TTHC-HT-04`): nội dung hướng dẫn theo điều kiện như bên trái + 1 câu hỏi làm rõ. |
| **T7-09** | `chi phí làm giấy bao nhiêu` | `CLARIFY`, **102 ký tự**: *"Bạn đang muốn hỏi lệ phí của thủ tục nào ạ? Bạn chọn nhanh bên dưới hoặc gõ tên thủ tục giúp mình nhé."* | `CLARIFY`, **102 ký tự**, `hideProcedureNameQuestion: false`: *"Bạn đang muốn hỏi lệ phí của thủ tục nào ạ? Bạn chọn nhanh bên dưới hoặc gõ tên thủ tục giúp mình nhé."* | **33 / 33 ký tự**, `UNVERIFIED_HONEST`, `hideProcedureNameQuestion: false`: *"Bạn đang hỏi phí làm giấy gì vậy?"* |
| **T7-10** | `khai sinh` | `ANSWER` (`TTHC-HT-01`), **8.694 ký tự**: *"**Lệ phí (TTHC-HT-01):** chưa xác minh • **Nguồn đối chiếu:** chưa xác minh Mình hiểu bạn hỏi..."* | `ANSWER` (`TTHC-HT-01`), **52 ký tự**: *"Chưa xác minh được lệ phí từ nguồn trích dẫn hợp lệ."* | **52 / 52 ký tự**, `UNVERIFIED_HONEST`: *"Chưa xác minh được lệ phí từ nguồn trích dẫn hợp lệ."* |

---

## 3. Tổng hợp Bằng chứng & Kết quả Kiểm thử (Section 8 — Nhóm 3)

### 3.1 Kiểm kê Dữ kiện 40 thủ tục × 4 loại dữ kiện ([facts-40x4.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/facts-40x4.csv))

- Tổng số ô: **160 ô** (`40` thủ tục × `{FEE, TIME, DOCUMENTS, LOCATION}`):
  - `VERIFIED`: **87**
  - `MISSING`: **36**
  - `CONFLICT`: **33**
  - `NOT_APPLICABLE`: **4**
- **Cảnh báo bắt buộc:** Tập dữ liệu `publicCatalogFacts.ts` hiện gắn `reviewerStatus = "AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF"` và **`humanApproved = false`** cho toàn bộ các ô. Kết quả rà tự động T02 tuyệt đối **không** được coi là phê duyệt nghiệp vụ/pháp lý; mọi giá trị từ T02 đang bị chặn ở cả `ON/OFF`, `OFF/ON` và `ON/ON` cho tới khi người duyệt kiểm tra đối chiếu nguồn theo [mobile-independent-review.md](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/mobile-independent-review.md).

### 3.2 Độ trễ & Cuộn/Render ([latency.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/latency.csv), [latency-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/latency-summary.json), [ui-render-timing.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/ui-render-timing.json))

Môi trường đo: Docker cô lập (`smartward-bench-api-20261215032045-68b8a1`, `127.0.0.1:18094`), profile `dev` (`planner=false, llmAnswer=false`, sidecar local). *Không đại diện cho profile `dev,gemini`, mạng WAN hay thiết bị iPhone/Android thật.*

| Nhóm phép đo | Số mẫu | p50 | p95 | Max | Ghi chú quan sát |
|---|---|---|---|---|---|
| **Cold HTTP** (`clientHttpMs`) | 90/90 HTTP 200 | 49,98 ms | 61,67 ms | 242,49 ms | `100% <= 1.500 ms`; `serverTotalMs` p50 `34 ms`, p95 `40 ms`, max `185 ms`; `clientRenderMs` p50 `2,25 ms`, p95 `6,24 ms` |
| **Warm HTTP** (`clientHttpMs`) | 90/90 HTTP 200 | 14,83 ms | 25,48 ms | 26,78 ms | `100% <= 1.500 ms`; `serverTotalMs` p50 `3 ms`, p95 `4 ms`, max `11 ms` (DTO `/agent/chat` vẫn báo `cached: false`) |
| **Playwright UI DOM** (`ui-render-timing.json`) | 5 lượt browser | 68,7 ms (`uiRenderTotalMs`) | 173,1 ms (`uiRenderTotalMs`) | 173,1 ms | `httpRoundTripMs` p50 `63,5 ms` / p95 `112,8 ms`; `domCommitDeltaMs` p50 `4,8 ms` / p95 `60,4 ms` |
| **Mô phỏng chậm & Timeout** | 4 kịch bản (`300ms`, `2000ms`, `6000ms`, `timeout_and_reset_discard`) | — | — | — | `4/4` Đạt: `scrollActionOnSettle="NONE"`, `scrollActionOnKeyboard="NONE"`, `acceptedLateReply=false`, chống bấm trùng 100% |

### 3.3 Đối chiếu Hồi quy 112 câu ([rag-parity-112.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.csv), [rag-parity-112.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.json))

- Chạy trên Docker cô lập `20261215032500-f139a2` (JAR `F549A557...` của `develop@a073b4f`): `112/112` HTTP 200, `0` lỗi HTTP, `0` cache hit, `behaviorMatches = 81/112`.
- So sánh với mốc lưu trữ trước đó ([verify01_r2_flag_off_112.csv](file:///E:/SmartWardAI/docs/testing/evidence/verify01_r2_flag_off_112.csv), chạy trên JAR cũ `133FDCDC...`):
  - **`matchesExpectedBehavior`: 0 sai khác (`behMatchDiffs = 0`)**, giữ nguyên `81/112`.
  - **Phân tách các ca nền có sẵn trên `develop` (không do nhánh T01–T13 gây ra):**
    - `RAG-DIR-006`: `CLARIFY` (`NEEDS_CONFIRMATION_CONFUSABLE_PAIR`) — trùng khớp hoàn toàn với bản R2 gốc.
    - `RAG-DIR-039`: `/api/v1/agent/chat` trả HTTP 200 `ABSTAIN` (`SCOPE_ROUTER_REDIRECT:COURT`); đầu dò riêng `/api/v1/rag/ask` trả HTTP 422 `ANSWER` — trùng khớp hành vi nền trước đó.
    - `HTRAP-30`: Lỗi RAG có sẵn (`ANSWER` vào `TTHC-BT-01` thay vì `ABSTAIN`) — giữ nguyên trạng thái gốc.
  - **Sai khác so với file CSV R2 cũ (`133FDCDC...` vs JAR `F549A557...` của `develop@a073b4f`):** `1` `rawDecision` (`RAG-NAT-014`: `CLARIFY -> HITL`), `6` `resolvedProcedureCode` (`RAG-DIR-010`, `RAG-DIR-021`, `RAG-DIR-025`, `RAG-DIR-029`, `RAG-DIR-040`, `RAG-NAT-007`) và `25` tập `citationCodes` mở rộng — toàn bộ phát sinh từ các commit backend trước khi tách nhánh (`git diff --exit-code develop -- backend/` = 0).

### 3.4 Bộ đánh giá DEV-400 (Mô phỏng) & Đánh giá Trước/Sau ([eval-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/eval-summary.json), [before-after.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/before-after.csv))

> Phân biệt rõ **hai tầng bằng chứng**: 10 lượt Mục 7.1 chạy qua **API Docker cô lập thật**; số liệu DEV-400 dưới đây là **MÔ PHỎNG (`DEV_400_SIMULATED`)** chạy qua pipeline `parseChatIntent` + `chatContextFrame` + `resolveDirectAnswer` + `buildCompactChatAnswer` với payload đại diện, chưa có nhãn duyệt người dùng cuối.

| Chỉ số (`DEV_400_SIMULATED`, n = 400 lượt / 40 hội thoại) | Tử / Mẫu | Tỷ lệ | KTC Wilson 95% | Giải thích kỹ thuật |
|---|---|---|---|---|
| **Trả lời đúng lượt đầu (câu rõ ý định)** (`firstTurnClearHit`) | `276 / 286` | **96,5%** | `[93,68%, 98,09%]` | Đạt ngưỡng mục tiêu `>= 95%` trên mô phỏng DEV |
| **Hỏi ngược thừa** (`redundantClarify`) | `0 / 400` | **0,0%** | `[0,00%, 0,95%]` | Đạt mục tiêu `<= 5%` |
| **Ghi nhớ ngữ cảnh đa lượt** (`multiTurnConversations`) | `40 / 40` | **100,0%** | `[91,24%, 100,0%]` | Đạt mục tiêu `>= 95%` |
| **Độ dài câu đơn <= 220 ký tự** (`singleFactUnder220`) | `238 / 311` | **76,53%** | `[71,51%, 80,90%]` | **Thấp hơn mục tiêu 90%**. Phân tích trên `before-after.csv` (`330` lượt có 1 `requestedFields`): khi tách riêng câu đơn đi qua thẻ nén không rơi vào hướng dẫn kịch bản pháp lý dài (`SAFETY_OR_SCENARIO`), tỷ lệ `<= 220` đạt **`254 / 266` (`95,49%`)**; **64** lượt `SAFETY_OR_SCENARIO` (như mất giấy khai sinh, bảo trợ, đất đai, cư trú có điều kiện bắt buộc) chủ động giữ nguyên đoạn giải thích đa điều kiện để không cắt mất ngoại lệ pháp lý. |

### 3.5 Kết quả chạy lại toàn bộ các bộ kiểm thử tự động tại T13

| Kiểm thử / Lệnh | Phạm vi & Kết quả mới nhất | Mã thoát |
|---|---|---|
| `git diff --exit-code develop -- backend/` | 0 dòng thay đổi ở `backend/` | `0` |
| `Get-FileHash smartward-backend-1.0.0-SNAPSHOT.jar` | `F549A557BAF9D157D92CC744AD0F40E4B4FB7A46A7AE2907A61F2FC0E70E3536` (không đổi) | `0` |
| `node scripts/sync-shared-catalogs.mjs --check` | 9 nhóm đồng bộ, **40/40** thủ tục khớp | `0` |
| `node scripts/check-circular-imports.mjs --strict` | **`totalCycles: 0`** (`shared`: 13 file/0; `frontend/src/utils`: 24/0; `mobile/src/core`: 33/0) | `0` |
| `npx tsx frontend/scripts/test_direct_answers_catalog_overlap.mjs` *(không sửa)* | **`88 / 88` passed** | `0` |
| `npx tsx frontend/scripts/test_direct_answers_integrity.mjs` *(không sửa)* | **`44 / 44` passed** (`failures: []`) | `0` |
| `npm --prefix mobile run typecheck` | `tsc --noEmit` đạt (0 lỗi) | `0` |
| `npm --prefix mobile test` | **`32 / 32` file**, **`192 / 192` tests passed** | `0` |
| `npm --prefix frontend run lint` & `run build` | `tsc --noEmit` & `tsc -b && vite build` (2.610 modules) đạt | `0` |
| `frontend/src/utils/__tests__/*.test.ts` (via `tsx`) | **`11 / 11` file** (`certificationScenarios`, `chatContextFrame`, `chatDisplayContract`, `chatIntentParser`, `civilStatusScenarios`, `directAnswers`, `landConstructionScenarios`, `lostBirthScenario`, `residencyScenarios`, `socialAssistanceScenarios`, `verifiedFactLead`) Đạt | `0` |
| `node frontend/scripts/test_bench_isolation_guard.mjs` | **`10 / 10` passed** | `0` |
| `npx tsx frontend/scripts/test_eval_matcher.mjs` | **`7 / 7` passed** | `0` |
| `npx tsx frontend/scripts/test_verify02_framing_blind_mock.mjs` | **`7 / 7` test groups passed** (`0 failed, 0 skipped`) | `0` |
| `node frontend/scripts/test_verified_fact_lead_e2e.mjs` | **`10 / 10` passed** (Playwright) | `0` |
| `node frontend/scripts/test_direct_answers_e2e.mjs` | **`3 / 3` phases passed** (`OFF/OFF`, `ON/ON` unapproved, multi-turn + zero `/rag/feedback`) | `0` |
| `CI_FRONTEND_ONLY=true node frontend/scripts/run_all_tests.mjs` | **`13 / 13` suites Web/Browser PASS** (bỏ qua JUnit #13 theo cờ `CI_FRONTEND_ONLY=true`; backend không đổi) | `0` |
| `npx expo export --platform ios --no-bytecode` *(đo ở `0674e5e` trên code Mobile cuối)* | Đóng gói `5.7 MB` bundle iOS thành công; đọc tĩnh `EXPO_PUBLIC_*` (`HAS_ENV_OBJ_LOOKUP=False`) | `0` |
| Docker sau dọn (`smartward-bench` & 6 container lõi) | **0** bench container/network sót; **6/6** container lõi `healthy`; tổng RAM **`915,55 MiB / 2048 MiB`** (`frontend 17,03 + backend 390,9 + ai-sidecar 337,4 + redis 10,87 + minio 113,3 + postgres 46,05 MiB`) | `0` |

---

## 4. Bảng điểm Mục tiêu Mục 3, Phương án Rollback & Việc cần làm tiếp (Section 8 — Nhóm 4)

### 4.1 Bảng điểm Nghiệm thu theo Mục 3 Kế hoạch

| Tiêu chí Mục 3 | Mục tiêu | Kết quả & Bằng chứng | Đánh giá |
|---|---|---|---|
| Trả lời đúng ngay lượt đầu | `>= 95%` (bộ DEV) | `276 / 286` (**96,5%**, mô phỏng `DEV_400_SIMULATED`); 10/10 lượt live Section 7.1 đúng ý định | **Đạt (trên DEV mô phỏng & 10 lượt live)** |
| Hỏi ngược không cần thiết | `<= 5%` | **`0 / 400` (0%)** trên DEV mô phỏng; 0 ở 10/10 lượt live (`T7-01/04/05/08` hết hỏi ngược tên giấy) | **Đạt** |
| Độ dài câu trả lời đơn | `<= 220` ký tự cho `>= 90%` câu đơn | **`238 / 311` (76,53%)** toàn DEV mô phỏng *(nếu tách riêng câu đơn không rơi vào hướng dẫn kịch bản pháp lý dài là `254 / 266 = 95,49%`)* | **Chưa đạt toàn bộ trên DEV 400** *(do giữ nguyên ngoại lệ ở thẻ `SAFETY_OR_SCENARIO`)* |
| Tốc độ phản hồi | `p95 <= 1,5 giây` trên LAN | Cold `p95 = 61,67 ms`, Warm `p95 = 25,48 ms`, Playwright UI `p95 = 173,1 ms` trên loopback Docker (`dev` tắt LLM) | **Đạt trên loopback Docker** *(chưa đo WAN/Gemini/LAN thiết bị thật)* |
| Ghi nhớ ngữ cảnh | `>= 95%` | **`40 / 40` (100%)** hội thoại đa lượt mô phỏng + vượt qua toàn bộ `chatContextFrame.test.ts` (10/10) | **Đạt** |
| Giật, nhảy màn hình | `0` lần mất vị trí đọc trong bộ thử | `ChatTurnCard` (`React.memo`) + `chatScrollController.ts` bỏ 6 `scrollToEnd` & `instantPreview`; `4/4` slow/timeout giữ `NONE` | **Đạt trên test logic** *(chưa xác minh cuộn/bàn phím trên iPhone/Android thật)* |
| Cảnh báo vòng lặp import | `0` | Giảm từ `18` xuống **`0`** (`check-circular-imports.mjs --strict`) | **Đạt** |
| Phạm vi kiểm chứng | `40 thủ tục × 4 dữ kiện` | Đã kiểm kê **160/160 ô** (`87` VERIFIED / `36` MISSING / `33` CONFLICT / `4` N/A) + 88/88 overlap | **Mới hoàn thành rà tự động (`humanApproved=false`); chưa có người duyệt** |
| Bộ mù độc lập & Chấm chất lượng 30 cặp | 120 câu mù + 30 cặp mù | Đã sinh `blind-eval-120-draft.json` & `before-after-blind-30-sheet.csv` | **Chưa xác minh (chờ người rà độc lập & chấm mù)** |

### 4.2 Phương án Rollback tức thì (1 bước)

1. **Rollback toàn bộ thẻ gọn & T02 ở client (không cần đụng backend):** Đặt cả `compactDirectAnswerEnabled = false` và `publicCatalogCardEnabled = false` trong `DEFAULT_DIRECT_ANSWER_FLAGS` tại [directAnswerFlags.ts](file:///E:/SmartWardAI/shared/directAnswerFlags.ts) (và đồng bộ sang `frontend/src/utils/`, `mobile/src/core/`), hoặc tắt biến môi trường `EXPO_PUBLIC_COMPACT_DIRECT_ANSWER=false`, `EXPO_PUBLIC_PUBLIC_CATALOG_CARD=false`, `VITE_COMPACT_DIRECT_ANSWER=false`, `VITE_PUBLIC_CATALOG_CARD=false`.
2. **Tắt riêng T02 khi giữ thẻ gọn:** Giữ `compactDirectAnswerEnabled = true`, đặt `publicCatalogCardEnabled = false` (hoặc giữ `humanApproved: false` trên bất kỳ ô nào nghi ngờ).
3. **Vô hiệu hóa cache lịch sử client nếu cần đổi hợp đồng hiển thị:** Tăng chuỗi hằng `DIRECT_ANSWER_DISPLAY_VERSION` trong [directAnswerFlags.ts](file:///E:/SmartWardAI/shared/directAnswerFlags.ts).
4. **Đề xuất backend tùy chọn (chưa triển khai trong nhánh này):** Tham khảo [SMARTWARD_CHAT_BACKEND_BYPASS_PROPOSAL.md](file:///E:/SmartWardAI/docs/design/SMARTWARD_CHAT_BACKEND_BYPASS_PROPOSAL.md) nếu muốn rút ngắn đường xử lý backend cho câu ngắn chỉ hỏi 1 dữ kiện.

### 4.3 Việc còn lại cần con người / thiết bị thật xử lý trước khi merge & bật cờ

1. **Nghiệm thu nội dung T02 (160 ô):** Cán bộ/người duyệt rà toàn bộ 40×4 ô trong `facts-40x4.csv` theo hướng dẫn tại [mobile-independent-review.md](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/mobile-independent-review.md), chỉ chuyển `humanApproved: true` với các ô có nguồn chính thống còn hiệu lực tại An Giang.
2. **Chốt bộ mù & chấm mù:** Người rà độc lập duyệt `blind-eval-120-draft.json` (`blindSetLocked: true`) và người đánh giá chấm cột kết quả trong `before-after-blind-30-sheet.csv` trước khi đối chiếu khóa tại scratch.
3. **Kiểm thử trên điện thoại thật (iOS/Android qua Expo):** Thử trực tiếp 10 lượt Mục 7.1, bàn phím ảo iOS/Android, mở rộng chi tiết (`Xem chi tiết`), TTS (`Đọc đầy đủ`), nút phản hồi ẩn danh ở cả cấu hình mặc định `OFF/OFF` lẫn build thử nghiệm bật `EXPO_PUBLIC_COMPACT_DIRECT_ANSWER=true` trên mạng LAN thực tế.
4. **Quyết định bật cờ & xử lý kỹ thuật nền:** Quyết định thời điểm bật `EXPO_PUBLIC_COMPACT_DIRECT_ANSWER` / `VITE_COMPACT_DIRECT_ANSWER`, đồng thời giữ riêng nhánh xử lý cho các lỗi backend có sẵn (`HTRAP-30`, `RAG-DIR-006`, `RAG-DIR-039`) và chạy lại JUnit đầy đủ trước khi merge vào `develop`.
