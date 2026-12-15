# Báo cáo Nghiệm thu Nâng cấp Hội thoại Trả lời Trực diện (T01–T13)

- **Kế hoạch tham chiếu:** [SMARTWARD_CHAT_DIRECT_ANSWERS_PLAN.md](file:///E:/SmartWardAI/docs/design/SMARTWARD_CHAT_DIRECT_ANSWERS_PLAN.md)
- **Nhánh làm việc:** `feature/chat-direct-answers` (tách từ `develop@a073b4f`)
- **Ngày cập nhật nghiệm thu T13:** 2026-12-15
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
| T13 (đóng gói) | `6097d8c` | Đóng gói `rag-parity-112.csv/.json`, `ui-render-timing.json` và báo cáo nghiệm thu ban đầu |
| T13 (bổ sung 1) | `c2af92f` | Sửa hợp đồng 2 tham số trong `capture_direct_answers_baseline.mjs`, lọc phí gài trong `TIME` và bỏ lặp khi tách `LOCATION`, thêm nguồn chờ duyệt An Giang vào T02 (`humanApproved=false`) |
| T13 (hoàn tất) | *(commit T13 cuối trên nhánh)* | Xóa toàn bộ cắt chuỗi `.slice` theo ngân sách ký tự (nén nguyên ý & phân ranh giới câu/mệnh đề trọn vẹn), tách `SCENARIO_LEGAL_BASIS` không gắn nhầm `RAG_VERIFIED`, gộp kênh `TIME` tiếng Việt tự nhiên, thống nhất thông báo phí khai sinh chưa duyệt, làm giàu `OVERVIEW`, sửa render thẻ gọn trên Web `CitizenPortal.tsx`, giữ ngữ cảnh khi người dùng đã nêu rõ thủ tục kể cả khi backend/citation lệch mã (`resolveSafeHistoryProcedureCode`), thêm lệnh opt-in `npm --prefix mobile run start:compact` (giữ mặc định `OFF/OFF`, không sửa `.env`) |

### 1.2 Khóa bất biến Backend, Holdout & Dữ liệu mù

- **Diff Backend so với `develop`:** `git diff --exit-code develop -- backend/` trả mã thoát `0` (**0 dòng thay đổi**).
- **SHA-256 Backend JAR repo (`backend/target/smartward-backend-1.0.0-SNAPSHOT.jar`):** `F549A557BAF9D157D92CC744AD0F40E4B4FB7A46A7AE2907A61F2FC0E70E3536` (không đổi từ T01 đến T13).
- **SHA-256 Container đang phục vụ (`$TEMP\smartward-mobile-check-1797303234750\current.jar`):** `CF9C7F64AE83C938E52588205FC9597DDC9EC917C72BB583AB0A2B68742C1114`.
  - **Quy tắc chống so chéo:** Số liệu đo trên `CF9C7F64...` (Mục 2A) chỉ đối chiếu với bản gốc [mobile-a073b4f-running-jar.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/baseline/mobile-a073b4f-running-jar.json) dùng cùng JAR `CF9C7F64...`. Không so chéo số ký tự/đầu ra giữa JAR `CF9C7F64...` và JAR `F549A557...` (T01 ngày 10/12).
- **Bộ đánh giá mù `blind-eval-120-draft.json`:**
  - `contentSha256`: `6A204AB13069B3A057974C45FF935CE091F4B3D3965634916FED50F68D107FD7`
  - `reviewerStatus`: `DRAFT_PENDING_INDEPENDENT_REVIEWER`, `blindSetLocked`: `false`
  - Tách biệt hoàn toàn khỏi tập tự sinh DEV và **không đọc/chạy `real-holdout-30.json`**.
- **Phiếu chấm mù 30 cặp Trước/Sau:** [before-after-blind-30-sheet.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/before-after-blind-30-sheet.csv). Bảng khóa giải mã (`before-after-blind-30-key.csv`) lưu ngoài Git tại thư mục scratch phiên làm việc (`C:\Users\ASUS\.gemini\antigravity\brain\0d48ff6d-2d7a-4958-80a0-0a239bfe76f0\scratch\before-after-blind-30-key.csv`).
- **Gemini thật:** Không gọi Gemini thật, không đọc `.env`/API key trong suốt T01–T13.

### 1.3 Ma trận 4 chế độ cờ tính năng & Hành vi mặc định trên Mobile

Định nghĩa tại [directAnswerFlags.ts](file:///E:/SmartWardAI/shared/directAnswerFlags.ts) (`DIRECT_ANSWER_DISPLAY_VERSION = '2026-12-15.da-v2'`): mặc định cả hai cờ đều **`false`** (`DEFAULT_DIRECT_ANSWER_FLAGS`) và đọc trực tiếp tĩnh `process.env.EXPO_PUBLIC_COMPACT_DIRECT_ANSWER`, `process.env.EXPO_PUBLIC_PUBLIC_CATALOG_CARD` cho Metro/Expo iOS. Để thử bản Mobile gọn khi dev mà không sửa `.env` hoặc đụng Metro đang chạy, dùng lệnh opt-in `npm --prefix mobile run start:compact` ([start-compact-dev.mjs](file:///E:/SmartWardAI/mobile/scripts/start-compact-dev.mjs), mặc định cổng `8082`).

| Chế độ `(compactDirectAnswerEnabled / publicCatalogCardEnabled)` | Trạng thái | Hành vi thực tế đã xác minh |
|---|---|---|
| **`OFF / OFF` (Mặc định Mobile & Web khi chưa đặt env)** | Mặc định phát hành an toàn | Giữ thẻ tương thích ngược (`fiveParts=true` khi hỏi tổng quan `T7-06`, mở đoạn đầy đủ ở `T7-02/03`), nhưng đã áp dụng: (1) giữ xuống dòng/bullet trong `sanitizeCitizenAnswerText`, (2) định tuyến đổi ý `T7-08` sang `TTHC-HT-04` (bản sao), (3) chặn rò rỉ dữ kiện phí thiếu điều kiện / sai địa bàn (`129` ký tự thống nhất cho phí khai sinh `T7-01/04/05/07/10` trên `CF9C7F64...`, `129` ký tự ở `T7-01/04/05` và `52` ký tự ở `T7-07/10` trên `F549A557...`). |
| **`ON / OFF`** | Bật thẻ gọn, tắt T02 | Thu gọn mặc định theo đúng trường được hỏi và không cắt cụt giữa từ/ngoặc: `TIME` gộp kênh tiếng Việt (`83` ký tự trên `CF9C7F64...`), `LOCATION` còn `114` ký tự, `OVERVIEW` trích câu dẫn có nghĩa (`109` ký tự trên `CF9C7F64...`, `102` trên `F549A557...`), câu làm rõ thiếu thủ tục còn `33` ký tự (`T7-09`), thẻ kịch bản gắn loại nguồn `SCENARIO_LEGAL_BASIS` (`Căn cứ tham chiếu: ...`, không gắn nhầm `RAG_VERIFIED`). |
| **`OFF / ON`** | Tắt thẻ gọn, bật T02 | Với bảng T02 hiện tại (`humanApproved: false`, `AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF`), bộ lọc chứng cứ chặn **100%** mọi trường chưa được người duyệt ký trên `summary`, `details`, `copyText`, `ttsShortText`, `ttsFullText`. |
| **`ON / ON` (với T02 thật chưa duyệt)** | Bật cả hai cờ (chờ người duyệt T02) | Cho kết quả y hệt **`ON / OFF`** vì toàn bộ 160 ô `publicCatalogFacts` đều giữ `humanApproved: false`. |

---

## 2. Đối chiếu trên JAR repo `F549A557...` (Live Docker `127.0.0.1:18094`, `AG_P_RACHGIA`)

Nguồn Trước (T01): [baseline-10-turns.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/baseline/baseline-10-turns.json) (`20261215024708-cc5b92`).  
Nguồn Sau (T13 cuối): [eval-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/eval-summary.json) (`20261215040951-e01c41`, `defaultLength` / `expandedLength`).

| Lượt | Câu hỏi | Trước (T01 Baseline) — `length` | Sau (`OFF / OFF`) — `length` | Sau (`ON / OFF` & `ON / ON` T02 chưa duyệt) — `default / expanded` |
|---|---|---|---|---|
| **T7-01** | `phí khai sinh như thế nào ?` | `CLARIFY`, `286` | `CLARIFY`, `129` | `129 / 129` (`UNVERIFIED_HONEST`) |
| **T7-02** | `còn bao lâu?` | `ANSWER`, `8.649` | `ANSWER`, `65` | `65 / 65` (`UNVERIFIED_HONEST`) |
| **T7-03** | `nộp ở đâu?` | `ANSWER`, `9.174` | `ANSWER`, `9.171` | `146 / 9.225` (`RAG_VERIFIED`) |
| **T7-04** | `phí làm giấy khai sinh` | `CLARIFY`, `286` | `CLARIFY`, `129` | `129 / 129` (`UNVERIFIED_HONEST`) |
| **T7-05** | `Đăng ký khai sinh hết bao nhiêu tiền?` | `CLARIFY`, `286` | `CLARIFY`, `129` | `129 / 129` (`UNVERIFIED_HONEST`) |
| **T7-06** | `Đăng ký khai sinh` | `ANSWER`, `8.691` | `ANSWER`, `8.694` | `102 / 8.796` (`RAG_VERIFIED`) |
| **T7-07** | `chi phí làm giấy bao nhiêu` | `ANSWER`, `8.924` | `ANSWER`, `52` | `52 / 52` (`UNVERIFIED_HONEST`) |
| **T7-08** | `không, mình xin bản sao` | `CLARIFY`, `358` | `CLARIFY` (`TTHC-HT-04`), `881` | `131 / 1.012` (`SAFETY_OR_SCENARIO`) |
| **T7-09** | `chi phí làm giấy bao nhiêu` | `CLARIFY`, `102` | `CLARIFY`, `102` | `33 / 33` (`UNVERIFIED_HONEST`) |
| **T7-10** | `khai sinh` | `ANSWER`, `8.694` | `ANSWER`, `52` | `52 / 52` (`UNVERIFIED_HONEST`) |

---

## 2A. Đối chiếu cùng-JAR `CF9C7F64...` (bản chạy container đang phục vụ)

> **Lưu ý phương pháp:** Bảng này đối chiếu trên **cùng một JAR** (`CF9C7F64AE83C938E52588205FC9597DDC9EC917C72BB583AB0A2B68742C1114`), dùng script đã sửa theo đúng hợp đồng 2 tham số của `updateContextAfterBotReply` và luồng thực tế của `LegalRagChatScreen` + `ChatTurnCard` ([capture_direct_answers_baseline.mjs](file:///E:/SmartWardAI/frontend/scripts/capture_direct_answers_baseline.mjs)). Đây là **mô phỏng luồng hàm Mobile trên API Docker cô lập trước bước render native**, **không phải phép đo trên thiết bị iPhone thật**.

- **Bản gốc Trước (`a073b4f`):** [mobile-a073b4f-running-jar.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/baseline/mobile-a073b4f-running-jar.json) (`run: 20261215025357-9fc88e`)
- **Bản Sau (`feature/chat-direct-answers`):** [mobile-after-running-jar.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/mobile-after-running-jar.json) (`runId: 20261215041112-5b24f3`)

| Lượt | Câu hỏi | `origin` | Trước (`a073b4f`, `CF9C7F64`) | Sau `OFF/OFF` Mặc định | Sau `ON/OFF` & `ON/ON` (T02 chưa duyệt) (`def / exp`) | Ghi nhận kỹ thuật trên cùng JAR `CF9C7F64` |
|---|---|---|---|---|---|---|
| **1** | `phí khai sinh như thế nào ?` | `api` | `CLARIFY`, `286` ký tự | `CLARIFY`, **`129`** ký tự | **`129 / 129`** (`UNVERIFIED_HONEST`) | Thống nhất câu trả lời ngắn gọn, dễ hiểu: `"Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại Phường Rạch Giá. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé."` |
| **2** | `còn bao lâu?` | `api` | `ANSWER` (`TTHC-HT-01`), `1.378` ký tự *(dính `"Mức phí/lệ phí: Miễn phí"`)* | `ANSWER`, `1.267` ký tự (`LEGACY`) | **`83 / 1.115`** (`RAG_VERIFIED`) | Gộp kênh tự nhiên bằng tiếng Việt: `"Thời hạn giải quyết là 1 ngày (áp dụng cho nộp trực tiếp, trực tuyến và bưu chính)."`, bỏ `ONLINE`/`POSTAL`/`DIRECT` và sạch chuỗi phí gài. |
| **3** | `nộp ở đâu?` | `api` | `ANSWER` (`TTHC-HT-01`), `1.586` ký tự | `ANSWER`, `1.482` ký tự (`LEGACY`) | **`114 / 1.485`** (`RAG_VERIFIED`) | Tách tóm tắt nơi tiếp nhận gọn (`"Nơi tiếp nhận là UBND Phường Rạch Giá, Tỉnh An Giang — Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang."`), chi tiết giữ đầy đủ cơ quan thẩm định trong phần mở rộng (`1.485`). |
| **4** | `phí làm giấy khai sinh` | `api` | `CLARIFY`, `286` ký tự | `CLARIFY`, **`129`** ký tự | **`129 / 129`** (`UNVERIFIED_HONEST`) | Cùng thông báo thống nhất `129` ký tự như lượt 1, không hỏi ngược tên thủ tục. |
| **5** | `Đăng ký khai sinh hết bao nhiêu tiền?` | `api` | `CLARIFY`, `286` ký tự | `CLARIFY`, **`129`** ký tự | **`129 / 129`** (`UNVERIFIED_HONEST`) | Nhất quán tuyệt đối với lượt 1 & 4. |
| **6** | `Đăng ký khai sinh` | `api` | `ANSWER` (`TTHC-HT-01`), `fiveParts: true`, `1.128` ký tự | `ANSWER`, `fiveParts: true`, `1.029` ký tự | **`109 / 1.141`** (`RAG_VERIFIED`, `fiveParts: false` khi thu gọn) | Mặc định `OFF/OFF` vẫn giữ thẻ 5 phần; khi bật `ON/OFF` đưa ngay thông tin hữu ích `"Thủ tục đăng ký khai sinh cho trẻ mới sinh được giải quyết trong 01 ngày làm việc tại Ủy ban nhân dân cấp xã."` + nút mở đủ chi tiết (`1.141`). |
| **7** | `chi phí làm giấy bao nhiêu` | `api` | `ANSWER` (`TTHC-HT-01`), `1.191` ký tự *(lộ `"Miễn phí / Không thu lệ phí"` thiếu điều kiện)* | `ANSWER`, **`129`** ký tự (`UNVERIFIED_HONEST`) | **`129 / 129`** (`UNVERIFIED_HONEST`) | **Đã chặn rò rỉ phí thiếu điều kiện từ `CF9C7F64` và thống nhất lời đáp với lượt 1, 4, 5:** không tự đoán miễn phí, không nhắc lặp cụm `"xác minh đủ mức lệ phí miễn"`. |
| **8** | `không, mình xin bản sao` | `api` | `CLARIFY` (kẹt `TTHC-HT-01`), `358` ký tự | `CLARIFY` -> **`TTHC-HT-04`**, **`881`** ký tự | **`131 / 1.014`** (`SAFETY_OR_SCENARIO`, `TTHC-HT-04`) | Tóm tắt nguyên ý + câu làm rõ trọn vẹn (`"Để cấp bản sao, cơ quan hộ tịch cần tra được thông tin trong sổ hoặc cơ sở dữ liệu. Bạn cần bản sao khai sinh, kết hôn hay khai tử?"`) và giữ đủ hướng dẫn TT 281/2016 + rà sổ trước `01/01/2016` trong phần chi tiết (`1.014`); gắn `SCENARIO_LEGAL_BASIS`. |
| **9** | `chi phí làm giấy bao nhiêu` | `mobile` | `CLARIFY` (`null`), `102` ký tự | `CLARIFY`, `102` ký tự (`LEGACY`) | **`33 / 33`** (`UNVERIFIED_HONEST`) | Xác nhận chạy qua đường cục bộ `mobile` Fast Path A khi không có thủ tục đang xét; `ON/OFF` nén gọn còn `"Bạn đang hỏi phí làm giấy gì vậy?"`. |
| **10** | `khai sinh` | `api` | `ANSWER` (`TTHC-HT-01`), `1.191` ký tự *(lộ `"Miễn phí"` thiếu điều kiện)* | `ANSWER`, **`129`** ký tự (`UNVERIFIED_HONEST`) | **`129 / 129`** (`UNVERIFIED_HONEST`) | Giữ đúng ý định hỏi `FEE` từ lượt 9, chặn miễn phí thiếu điều kiện và dùng chung thông báo thống nhất `129` ký tự. |

---

## 3. Phân tách 3 tầng Bằng chứng & Kết quả Kiểm thử (Section 8 — Nhóm 3)

Để tránh lẫn lộn giữa kiểm chứng thực tế trên API với dữ liệu tự sinh hay phần còn chờ con người/thiết bị thật, toàn bộ bằng chứng T01–T13 được tách thành 3 tầng độc lập:

1. **Tầng 1 — API Live trên Docker cô lập (không sửa backend, không Gemini thật):**
   - Đối chiếu cùng-JAR `CF9C7F64...` (Mục 2A, [mobile-after-running-jar.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/mobile-after-running-jar.json)).
   - Đối chiếu `F549A557...` Mục 7.1 (Mục 2, [eval-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/eval-summary.json)).
   - Đo độ trễ Cold/Warm (`180` mẫu) & UI Playwright ([latency-summary.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/latency-summary.json), [ui-render-timing.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/ui-render-timing.json)).
   - Đối chiếu hồi quy `112` câu RAG ([rag-parity-112.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.csv), [rag-parity-112.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.json)).
2. **Tầng 2 — Dữ liệu tự sinh & Mô phỏng nội bộ (KHÔNG tính là điểm mù hay duyệt pháp lý):**
   - Kiểm kê tự động 40×4 T02 ([facts-40x4.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/facts-40x4.csv)) với toàn bộ `160/160` ô đặt `humanApproved = false`.
   - Bộ phát triển tự sinh `dev-400.json` (`400` lượt mô phỏng) và các suite kiểm thử logic/Playwright offline (`overlap 88/88`, `integrity 44/44`, `Mobile 32/32`, `Frontend 11/11`).
3. **Tầng 3 — Điểm mù độc lập & Thiết bị thật (CHƯA XÁC MINH):**
   - Tập [blind-eval-120-draft.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/blind-eval-120-draft.json) đang ở trạng thái `DRAFT_PENDING_INDEPENDENT_REVIEWER` (`blindSetLocked: false`).
   - Phiếu chấm mù 30 cặp [before-after-blind-30-sheet.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/before-after-blind-30-sheet.csv) đang chờ người chấm.
   - Cuộn bàn phím, cảm giác giật, tốc độ LAN/WAN và hành vi thực tế trên **iPhone / Android thật** chưa được đo trực tiếp.

### 3.1 Kiểm kê 40×4 T02 & Nguồn chờ duyệt An Giang cho Khai sinh ([facts-40x4.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/facts-40x4.csv))

- Tổng số ô: **160 ô** (`40` thủ tục × `{FEE, TIME, DOCUMENTS, LOCATION}`):
  - `VERIFIED`: **87** | `MISSING`: **36** | `CONFLICT`: **33** | `NOT_APPLICABLE`: **4**
  - Trạng thái phê duyệt toàn bảng: **`humanApproved: false`** (`160/160` ô, `reviewerStatus = "AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF"`). Không tự đánh dấu duyệt.
- **Danh sách nguồn chờ duyệt T02 đã gắn vào trường `pendingReviewSources` của Đăng ký khai sinh (`TTHC-HT-01`):**
  1. **Nghị quyết 46/2026/NQ-HĐND tỉnh An Giang — Điều 3** (`FEE`): miễn lệ phí đăng ký khai sinh đúng hạn cho công dân Việt Nam cư trú trong nước và các nhóm miễn khác gồm trẻ em; không suy diễn cứ quá hạn là phải đóng phí; rà lại khoản 3 trước `01/03/2027` ([Cổng TTĐT An Giang](https://angiang.gov.vn/vi/an-giang-quy-dinh-muc-thu-mien-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich)).
  2. **Bảng công bố mức thu lệ phí hộ tịch kèm NQ 46/2026/NQ-HĐND** (`FEE`): xã Bình An ghi `8.000` đồng cho nhóm không đúng hạn hoặc đăng ký lại; cần xét diện miễn và kênh nộp trước khi áp dụng, không dùng cho bản sao ([UBND xã Bình An](https://binhan.angiang.gov.vn/trien-khai-nghi-quyet-hoi-dong-nhan-tinh-quy-dinh-muc-thu-miem-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich-tren-dia-ban-tinh-an-giang-kem-theo-nghi)).
  3. **Nghị quyết 02/2026/NQ-HĐND tỉnh An Giang** (`FEE`): mức thu `0` đồng đối với phí/lệ phí thuộc thẩm quyền HĐND tỉnh khi nộp dịch vụ công trực tuyến (tham chiếu Thông báo niêm yết P. Vĩnh Thông tr. 3; kiểm tra phạm vi và hiệu lực theo ngày nộp) ([Cổng TTĐT An Giang](https://angiang.gov.vn/vi/nghi-quyet-quy-dinh-muc-thu-0-dong-doi-voi-phi-le-phi-thuoc-tham-quyen-quyet-dinh-cua-hoi-dong-nhan-dan-tinh-khi-thuc-hien-dich-vu-cong-truc-tuyen-tren-dia-ban-tinh-an-giang)).
  4. **Quyết định 73/QĐ-UBND tỉnh An Giang, trang 3** (`TIME`, `LOCATION`): quy tắc riêng cho hồ sơ nhận sau 15 giờ; đối chiếu bản thay thế mới nhất theo mã `1.001193` ([File PDF QĐ 73](https://angiang.gov.vn/sites/default/files/2026/01/tap-tin-dinh-kem/73-qd-ubndsignedsigned.pdf#page=3)).

### 3.2 Độ trễ & Cuộn/Render (Tầng 1 — Docker cô lập `F549A557...`, `127.0.0.1:18094`)

| Nhóm phép đo | Số mẫu | p50 | p95 | Max | Ghi chú |
|---|---|---|---|---|---|
| **Cold HTTP** (`clientHttpMs`) | 90/90 HTTP 200 | 49,98 ms | 61,67 ms | 242,49 ms | `100% <= 1.500 ms`; `serverTotalMs` p50 `34 ms` / p95 `40 ms` |
| **Warm HTTP** (`clientHttpMs`) | 90/90 HTTP 200 | 14,83 ms | 25,48 ms | 26,78 ms | `100% <= 1.500 ms`; `serverTotalMs` p50 `3 ms` / p95 `4 ms` |
| **Playwright UI DOM** (`ui-render-timing.json`) | 5 lượt | 68,7 ms | 173,1 ms | 173,1 ms | `domCommitDeltaMs` p50 `4,8 ms` / p95 `60,4 ms` |
| **Mô phỏng chậm & Timeout** | 4 kịch bản | — | — | — | `4/4` Đạt (`scrollActionOnSettle="NONE"`, `acceptedLateReply=false`) |

### 3.3 Đối chiếu Hồi quy 112 câu ([rag-parity-112.csv](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.csv), [rag-parity-112.json](file:///E:/SmartWardAI/docs/testing/evidence/direct-answers/20261215-direct-answers/rag-parity-112.json))

- Chạy trên Docker cô lập (`F549A557...`): `112/112` HTTP 200, `0` lỗi HTTP, `behaviorMatches = 81/112` (`0` sai khác `matchesExpectedBehavior` so với `verify01_r2_flag_off_112.csv`).
- Các lỗi nền giữ nguyên trạng từ `develop` (không do nhánh này): `RAG-DIR-006` (`CLARIFY`), `RAG-DIR-039` (`ABSTAIN` trên `/agent/chat`, HTTP 422 trên `/rag/ask`), `HTRAP-30` (`ANSWER TTHC-BT-01`). Sai khác mã thủ tục/citation so với bản R2 cũ (`133FDCDC...`) đến từ các commit backend trước khi tách nhánh (`git diff --exit-code develop -- backend/` = 0).

### 3.4 Chỉ số Mô phỏng trên `DEV-400` (Tầng 2 — Tách biệt khỏi điểm mù)

> **Lưu ý:** Số liệu bảng này chạy trên bộ dữ liệu tự sinh `dev-400.json` với phản hồi mô phỏng (`DEV_400_SIMULATED`), **không phải điểm mù `blind-eval-120-draft.json` hay đánh giá của người dùng**.

| Chỉ số (`DEV_400_SIMULATED`, 400 lượt / 40 hội thoại) | Tử / Mẫu | Tỷ lệ | KTC Wilson 95% | Giải thích |
|---|---|---|---|---|
| **Khớp đúng mã thủ tục lượt đầu** (`firstTurnClearCodeMatch`) | `276 / 286` | **96,5%** | `[93,68%, 98,09%]` | Đạt mục tiêu `>= 95%` nhận diện đúng mã thủ tục ngay lượt đầu trên DEV mô phỏng |
| — *Trong đó trả đủ dữ kiện đã xác minh* (`firstTurnVerifiedFactDelivered`) | `158 / 286` | **55,24%** | `[49,45%, 60,9%]` | Phần còn lại gồm các câu hỏi vào ô chưa duyệt T02 hoặc thiếu trường nguồn hợp lệ |
| — *Trong đó chặn trung thực vì chưa xác minh* (`firstTurnHonestUnverifiedBlocked`) | `118 / 286` | **41,26%** | `[35,71%, 47,04%]` | Không tính làm "trả đủ dữ kiện", hiển thị trung thực lý do chưa xác minh |
| **Hỏi ngược thừa** (`redundantClarify`) | `0 / 400` | **0,0%** | `[0,00%, 0,95%]` | Đạt mục tiêu `<= 5%` |
| **Ghi nhớ ngữ cảnh đa lượt** (`multiTurnConversations`) | `40 / 40` | **100,0%** | `[91,24%, 100,0%]` | Đạt mục tiêu `>= 95%` (kèm test giữ ngữ cảnh khi backend/citation lệch mã ở `chatContextFrame`) |
| **Câu đơn <= 220 ký tự** (`singleFactUnder220`) | `292 / 311` | **93,89%** | `[90,66%, 96,05%]` | **Đạt mục tiêu `>= 90%` trên DEV-400 mô phỏng** với phép đo tính cả phần điều kiện hiển thị trong thẻ thu gọn (`summary + essentialConditions`) và không cắt chuỗi `.slice` giữa câu. `19` lượt vượt 220 ký tự là câu giải thích/điều kiện đơn nguyên ý được giữ nguyên để không cắt mất ngoại lệ pháp lý. |

### 3.5 Kết quả chạy lại toàn bộ các bộ kiểm thử sau lần sửa cuối tại T13

| Kiểm thử / Lệnh | Phạm vi & Kết quả mới nhất | Mã thoát |
|---|---|---|
| `git diff --exit-code develop -- backend/` | 0 dòng thay đổi ở `backend/` | `0` |
| `node scripts/sync-shared-catalogs.mjs --check` | 9 nhóm đồng bộ, **40/40** thủ tục khớp | `0` |
| `node scripts/check-circular-imports.mjs --strict` | **`totalCycles: 0`** (`shared`: 13; `frontend/src/utils`: 24; `mobile/src/core`: 33) | `0` |
| `npx tsx frontend/scripts/test_direct_answers_catalog_overlap.mjs` *(không sửa)* | **`88 / 88` passed** | `0` |
| `npx tsx frontend/scripts/test_direct_answers_integrity.mjs` *(không sửa)* | **`44 / 44` passed** (`failures: []`) | `0` |
| `npm --prefix mobile run typecheck` | `tsc --noEmit` đạt (0 lỗi) | `0` |
| `npm --prefix mobile test` | **`32 / 32` file**, **`194 / 194` tests passed** | `0` |
| `npm --prefix frontend run lint` & `run build` | `tsc --noEmit` & `tsc -b && vite build` (2.610 modules) đạt | `0` |
| `frontend/src/utils/__tests__/*.test.ts` (via `tsx`) | **`11 / 11` file đạt** | `0` |
| `node frontend/scripts/test_bench_isolation_guard.mjs` | **`10 / 10` passed** | `0` |
| `npx tsx frontend/scripts/test_eval_matcher.mjs` | **`7 / 7` passed** | `0` |
| `npx tsx frontend/scripts/test_verify02_framing_blind_mock.mjs` | **`7 / 7` test groups passed** (`0 failed, 0 skipped`) | `0` |
| `node frontend/scripts/test_verified_fact_lead_e2e.mjs` | **`10 / 10` passed** (Playwright) | `0` |
| `node frontend/scripts/test_direct_answers_e2e.mjs` | **`3 / 3` phases passed** (`OFF/OFF`, `ON/ON` unapproved + nút `"Xem chi tiết"` / `"Đọc đầy đủ"` TTS trên DOM, multi-turn + 0 `/rag/feedback`) | `0` |
| `CI_FRONTEND_ONLY=true node frontend/scripts/run_all_tests.mjs` | **`13 / 13` suites Web/Browser PASS** (bỏ qua JUnit #13 theo `CI_FRONTEND_ONLY=true`; JUnit do người dùng chạy riêng) | `0` |
| `npx expo export --platform ios --no-bytecode` *(thư mục tạm với `EXPO_PUBLIC_COMPACT_DIRECT_ANSWER=true`, đã xóa tạm)* | Đóng gói **`5.663.249` bytes (~5,7 MB)**, 3.541 modules, `HAS_ENV_OBJ_LOOKUP=False`, `HAS_DYNAMIC_EXPO_KEY=False`, `HAS_VERSION_V2=True` | `0` |
| Docker sau dọn (`smartward-bench` & 6 container lõi) | **0** bench container/network sót; **6/6** container lõi `healthy`; tổng RAM **`685,07 MiB / 2048 MiB`** (`frontend 13,46 + backend 323,8 + ai-sidecar 183,2 + redis 9,402 + minio 113,5 + postgres 41,71 MiB`) | `0` |

---

## 4. Bảng điểm Mục tiêu Mục 3, Rollback & Việc cần làm tiếp (Section 8 — Nhóm 4)

### 4.1 Bảng điểm Nghiệm thu

| Tiêu chí Mục 3 | Mục tiêu | Bằng chứng & Đánh giá |
|---|---|---|
| Trả lời đúng ngay lượt đầu | `>= 95%` (DEV) | **Đạt trên DEV mô phỏng & live:** `276/286` (`96,5%`) trên `DEV_400_SIMULATED`; 10/10 lượt live đúng ý định trên cả `CF9C7F64` và `F549A557`. |
| Hỏi ngược không cần thiết | `<= 5%` | **Đạt:** `0/400` (`0%`) trên `DEV_400_SIMULATED`; 0 lỗi ở 10/10 lượt live. |
| Độ dài câu trả lời đơn | `<= 220` ký tự cho `>= 90%` | **Đạt trên `DEV_400_SIMULATED`:** `292/311` (`93,89%`) tính cả phần điều kiện hiển thị trong thẻ thu gọn và không cắt chuỗi giữa câu (*chưa tính điểm trên tập mù thật*). |
| Tốc độ phản hồi | `p95 <= 1,5s` LAN | **Đạt trên loopback Docker (`dev` tắt LLM):** Cold `p95 = 61,67 ms`, Warm `25,48 ms`, Playwright UI `173,1 ms` (*chưa đo WAN/Gemini/thiết bị thật*). |
| Ghi nhớ ngữ cảnh | `>= 95%` | **Đạt trên mô phỏng & test:** `40/40` (`100%`) đa lượt + `10/10` `chatContextFrame.test.ts`. |
| Giật, nhảy màn hình | `0` lần mất vị trí đọc | **Đạt trên test logic (`ChatTurnCard` + `chatScrollController`, bỏ 6 `scrollToEnd` & `instantPreview`)**; **chưa xác minh trên iPhone/Android thật**. |
| Vòng lặp import | `0` | **Đạt:** giảm từ `18` xuống **`0`**. |
| Phạm vi kiểm chứng 40×4 | 40 thủ tục × 4 dữ kiện | **Mới hoàn thành rà tự động (`160/160` ô, `humanApproved=false`)**, đã bổ sung nguồn chờ duyệt An Giang cho `TTHC-HT-01`; **chưa có người duyệt ký**. |
| Bộ mù 120 & Chấm mù 30 cặp | 120 mù + 30 cặp | **Chưa xác minh:** đã sinh bản nháp `blind-eval-120-draft.json` & phiếu `before-after-blind-30-sheet.csv`, chờ người rà và người chấm độc lập. |

### 4.2 Phương án Rollback tức thì
1. **Tắt cả hai cờ mặc định hoặc qua biến môi trường:** Giữ `compactDirectAnswerEnabled = false`, `publicCatalogCardEnabled = false` trong [directAnswerFlags.ts](file:///E:/SmartWardAI/shared/directAnswerFlags.ts) hoặc đặt `EXPO_PUBLIC_COMPACT_DIRECT_ANSWER=false`, `EXPO_PUBLIC_PUBLIC_CATALOG_CARD=false`, `VITE_COMPACT_DIRECT_ANSWER=false`, `VITE_PUBLIC_CATALOG_CARD=false`.
2. **Tắt riêng T02:** Giữ `compactDirectAnswerEnabled = true`, đặt `publicCatalogCardEnabled = false` hoặc giữ `humanApproved: false`.
3. **Vô hiệu hóa cache lịch sử client:** Tăng `DIRECT_ANSWER_DISPLAY_VERSION`.

### 4.3 Việc còn lại cần con người / thiết bị thật
1. **Duyệt bảng T02 (160 ô) & nhóm nguồn An Giang của `TTHC-HT-01`:** Người duyệt đối chiếu `NQ 46/2026/NQ-HĐND Điều 3`, bảng phí `8.000đ` quá hạn/đăng ký lại, `NQ 02/2026/NQ-HĐND` trực tuyến và `QĐ 73/QĐ-UBND` trước khi chuyển `humanApproved: true` cho từng ô hợp lệ.
2. **Chốt bộ mù & chấm mù:** Người rà độc lập khóa `blind-eval-120-draft.json` và người chấm hoàn tất `before-after-blind-30-sheet.csv`.
3. **Thử nghiệm trên điện thoại iPhone/Android thật** (cả mặc định `OFF/OFF` lẫn build/dev opt-in `npm --prefix mobile run start:compact` trên cổng `8082`) và chạy bộ JUnit backend đầy đủ (do người dùng thực hiện riêng) trước khi merge vào `develop`.
