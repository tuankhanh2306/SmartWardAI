# M2-02 · Hướng dẫn Theo Tình huống: Mất Giấy Khai Sinh (Nhóm Hộ tịch)

- **Nhánh:** `feature/chat-scenario-civil-status` (worktree `e:\SmartWardAI-m2-scenarios`, tách từ `51f714d`)
- **Mốc rà soát nguồn bắt buộc:** **Trước ngày `01/03/2027`** — thời điểm **Luật Hộ tịch số `03/2026/QH16`** có hiệu lực ([Cổng TTĐT Chính phủ](https://chinhphu.vn/?classid=1&docid=218094&orggroupid=1&pageid=27160)).
- **Phạm vi:** Hướng dẫn hậu quyết định tại [shared/civilStatusScenarios.ts](file:///e:/SmartWardAI-m2-scenarios/shared/civilStatusScenarios.ts) và máy trạng thái [shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts), đồng bộ byte-for-byte sang Web (`frontend/src/utils/`) và Mobile (`mobile/src/core/`). **0 tệp sửa trong `backend/`**, giữ nguyên `outboundQuery === raw`, giữ cờ `smartward.chat.llm-answer.enabled=false` và giữ `HTRAP-30` ở task RAG riêng.

---

## 1. Bảng Nguồn Pháp lý Còn Hiệu lực & Lịch Rà soát Trước `01/03/2027`

| Mã tham chiếu | Văn bản / Nguồn | Trạng thái hiệu lực | Điều khoản / Mã TTHC | Mốc rà soát | Nội dung & Giới hạn áp dụng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `LHT-2014-K1D16` | **Luật Hộ tịch 60/2014/QH13** | Còn hiệu lực đến trước `01/03/2027` | Điều 15, Khoản 1 Điều 16 (`TTHC-HT-01`, `1.001193`) | Trước `01/03/2027` (`03/2026/QH16`) | Đăng ký khai sinh; thiếu Giấy chứng sinh thì thay bằng văn bản người làm chứng hoặc giấy cam đoan về việc sinh. |
| `LHT-2014-D63-64` | **Luật Hộ tịch 60/2014/QH13** | Còn hiệu lực đến trước `01/03/2027` | Điều 63, Điều 64 (`TTHC-HT-04`, `2.000635`) | Trước `01/03/2027` (`03/2026/QH16`) | Cấp bản sao trích lục hộ tịch **với điều kiện còn Sổ hộ tịch hoặc tra cứu được thông tin** trong Cơ sở dữ liệu hộ tịch điện tử. |
| `ND-401-VBHN-BTP-1004884` | **NĐ 123/2015/NĐ-CP** (sửa bởi **NĐ 07/2025/NĐ-CP**, hợp nhất tại [401/VBHN-BTP](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/401-vbhn-btp.pdf#page=15) `22/01/2026`) & [DVCQG `1.004884`](https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.004884) | Còn hiệu lực (`NĐ 07/2025` từ `09/01/2025`) | Điều 24, 25, 26; Thủ tục **`1.004884`** | Trước `01/03/2027` (`03/2026/QH16`) | **Điều 24:** Đăng ký lại khai sinh chỉ áp dụng khi đã đăng ký **trước `01/01/2016`**, **mất cả bản chính lẫn Sổ hộ tịch** và **người được khai sinh còn sống** (đăng ký từ `01/01/2016` trở đi nằm ngoài diện đăng ký lại, nhưng việc xin bản sao vẫn phụ thuộc khả năng tra cứu thông tin hộ tịch). **Thời hạn công bố DVCQG `1.004884`:** **`05 ngày làm việc`**, trường hợp phải xác minh thì **`không quá 25 ngày`**; cách áp dụng cụ thể theo từng địa bàn hướng dẫn liên hệ trực tiếp bộ phận Tư pháp – Hộ tịch / TTPVHCC. |
| `TT-22-2025-BYT` | **Thông tư 22/2025/TT-BYT** *(thay thế & bãi bỏ TT 17/2012, 34/2015 và `27/2019/TT-BYT`)* | Hiệu lực từ `01/10/2025` | Điều 4, Phụ lục III | Theo cập nhật Bộ Y tế | Cấp lại Giấy chứng sinh tại chính cơ sở khám chữa bệnh đã cấp lần đầu trong **`03 ngày làm việc`**. |
| `TT-281-2016-BTC` | **Thông tư 281/2016/TT-BTC** & **TT 04/2020/TT-BTP** | Phần mức phí `8.000đ` còn áp dụng | Điều 4 TT 281/2016/TT-BTC | Trước `01/03/2027` | Mức thu phí cấp bản sao trích lục hộ tịch: **`8.000đ/bản sao`**. |
| `CATALOG-40-AG` | Dữ liệu 40 TTHC An Giang đã đồng bộ trong repo (`proceduresCatalog.ts`, `legalKnowledgeBase.ts`) | Đồng bộ `40/40` | `TTHC-HT-01`, `TTHC-HT-04` | Trước `01/03/2027` | `TTHC-HT-01` (`1.001193`): `01 ngày làm việc` (tối đa `05 ngày` xác minh), miễn lệ phí đúng hạn `60 ngày`. `TTHC-HT-04` (`2.000635`): `8.000đ/bản sao`. *(Không dùng nhầm `TTHC-HT-08` vì là yếu tố nước ngoài).* |

---

## 2. Quyền Ưu tiên Bảo mật (`permissionDenied` / `injectionBlocked`)

- Hàm `isSafetyBlockedReply` trong [shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts) kiểm tra `reply.display?.permissionDenied === true || reply.display?.injectionBlocked === true` (và các mã `PERMISSION_DENIED` / `RBAC` / `INJECTION` trong `abstentionReason`) **trước** `resolvePostDecisionPresentation`, `resolveLostBirthCertificateScenario` ([shared/civilStatusScenarios.ts](file:///e:/SmartWardAI-m2-scenarios/shared/civilStatusScenarios.ts#L67)) và `updateContextAfterBotReply`.
- Khi API trả `permissionDenied` hoặc `injectionBlocked` ngay cả khi người dùng đang hỏi trong chuỗi mất giấy khai sinh: Web và Mobile giữ nguyên lời từ chối từ backend, ẩn thẻ/gợi ý tình huống (`scenarioMatched: false`, `showProcedureMenu: false`), và xóa ngữ cảnh tình huống đang mở.

---

## 3. Kết quả Từng Lượt (Chuỗi Chính, `"2020 nhưng chưa tra được thông tin"` & An toàn)

Toàn bộ các ca chạy trực tiếp trên Web SPA với Live Docker API cô lập (`http://127.0.0.1:18094`) giữ nguyên `outboundQuery === raw`:

| Lượt / Ca đối chứng | `pendingQuestion` trước → sau | Hành vi & Nội dung đã xác minh | Kết quả |
| :--- | :--- | :--- | :--- |
| 1. `"mất giấy khai sinh"` | `null` → `'LOST_PAPER_KIND'` | Phân biệt 4 trường hợp; nêu điều kiện xin bản sao (`TTHC-HT-04`, cần tra được thông tin/còn sổ) vs Điều 24 đăng ký lại (`1.004884`, trước `01/01/2016`); hỏi 1 câu về loại giấy. | Đạt (Live API & Offline) |
| 2. `"mất bản chính"` | `'LOST_PAPER_KIND'` → `'REGISTRATION_YEAR'` | Giải thích mốc `01/01/2016`: từ `01/01/2016` trở lại đây nằm ngoài diện đăng ký lại nhưng vẫn cần tra được thông tin để xin bản sao; hỏi năm đăng ký. | Đạt (Live API & Offline) |
| Đối chứng: `"tôi sinh năm 2010"` | `'REGISTRATION_YEAR'` → `'REGISTRATION_YEAR'` | Ghi nhận `birthYear = 2010`, không gán `registrationYear`, giải thích khác biệt và hỏi lại năm đăng ký. | Đạt (Live API, Offline & Unit) |
| 3. `"2010"` | `'REGISTRATION_YEAR'` → `'CIVIL_REGISTRY_BOOK_STATUS'` | Ghi nhận `registrationYear = 2010` (`< 2016`), nêu điều kiện bản sao vs `1.004884` (Điều 24); hỏi tình trạng Sổ hộ tịch. | Đạt (Live API & Offline) |
| 4. `"không biết sổ còn không"` | `'CIVIL_REGISTRY_BOOK_STATUS'` → `null` | Bước 1: liên hệ bộ phận Tư pháp – Hộ tịch tại UBND cũ hoặc nơi thường trú để kiểm tra Sổ hộ tịch / CSDL điện tử (Điều 25); Bước 2: còn sổ/tra được → `TTHC-HT-04`; mất cả sổ & còn sống → đủ điều kiện xem xét `1.004884` (**`05 ngày làm việc`**, trường hợp phải xác minh thì **`không quá 25 ngày`**; cách áp dụng địa bàn xác nhận trực tiếp tại bộ phận hộ tịch). | Đạt (Live API & Offline) |
| Đối chứng: `"mất bản chính"` → `"2020 nhưng chưa tra được thông tin"` | `'REGISTRATION_YEAR'` → `null` | Nằm ngoài điều kiện đăng ký lại theo Điều 24; **không** khẳng định *"xin bản sao ngay"*; hướng dẫn mang CCCD/VNeID & giấy tờ liên quan tới bộ phận Tư pháp – Hộ tịch nơi đã đăng ký để kiểm tra Sổ hộ tịch giấy & đồng bộ dữ liệu trước khi xin trích lục. | Đạt (Live API, Offline & Unit) |
| Đối chứng bảo mật: `permissionDenied` & `injectionBlocked` trong luồng mất giấy | Active → reset (`null`) | Giữ nguyên lời từ chối của backend, **không** hiển thị thẻ hướng dẫn hay nút gợi ý tình huống trên Web & Mobile. | Đạt (Playwright E2E & Unit Web/Mobile) |
| Nhánh 1-lượt: `"mất bản sao giấy khai sinh"`, `"mất giấy chứng sinh"`, `"chưa từng đăng ký khai sinh"` | `null` → `null` | Tách rõ `TTHC-HT-04` (`8.000đ` khi còn sổ/tra được dữ liệu), **TT `22/2025/TT-BYT`** (`03 ngày`) + K1 Đ16 LHT (`1.001193`), và đăng ký mới `TTHC-HT-01`. | Đạt (Live API & Offline) |
| Đối chứng: `"làm khai sinh mất bao lâu"` | `null` / active → `null` | `activeScenario = null`, `goal = 'FEE_TIME_CHECK'`, trả thời hạn `01 ngày` (`TTHC-HT-01`), không kích hoạt kịch bản mất giấy. | Đạt (Live API, Offline & Unit) |

---

## 4. Số liệu Kiểm thử Thực chạy & Phần Chưa Xác minh

- **SHA-256 đồng bộ (`shared` / `frontend` / `mobile`):**
  - `chatContextFrame.ts`: `264047FB112C3864CF6634937E9A3F8046CBEFC3D0696B8FA91CD566B284B7F8`
  - `civilStatusScenarios.ts`: `51D81CE21A31107A58DD296314D2CB8C91114FACE31FDDBAB8A611AE6975D0E6`
  - `node scripts/sync-shared-catalogs.mjs --check`: PASS (`40/40`).
- **Web (`e:\SmartWardAI-m2-scenarios\frontend`):** `npx.cmd tsc --noEmit` & `vite build` 0 lỗi; `chatContextFrame.test.ts` **6/6**; `lostBirthScenario.test.ts` **4/4**; `chatDisplayContract.test.ts` **15/15**; `test_chatbox_production.mjs` **44/44**; `test_rag_gray_zone_ux.mjs` **33/33**; `test_intent_matching_regression.mjs` **49/49**; `test_challenger_robustness.mjs` **69/69**; `test_intent_resolution.mjs` PASS; Playwright `test_session_expiry_e2e.mjs` **7/7**, `test_weather_local_e2e.mjs` **3/3**, `test_context_frame_e2e.mjs` **4/4 PASS** (Live Docker `18094` & Offline), `test_lost_birth_scenario_e2e.mjs` **12/12 PASS** (Live Docker `18094` & Offline).
- **Mobile (`e:\SmartWardAI-m2-scenarios\mobile`):** `npx.cmd tsc --noEmit` 0 lỗi; `vitest run` **22/22 file test (158/158 ca PASS)** gồm `lostBirthScenario.test.ts` **3/3**, `chatContextFrame.test.ts` **6/6**, `chatDisplayContract.test.ts` **8/8**.
- **Phần chưa xác minh & Việc tách riêng:**
  1. **Cách áp dụng thủ tục `1.004884` và lệ phí cụ thể theo địa bàn / HĐND tỉnh:** Chưa có mã TTHC đăng ký lại trong nước trong bộ 40 TTHC An Giang nên câu trả lời chỉ nêu điều kiện chung và hướng dẫn xác nhận trực tiếp tại bộ phận Tư pháp – Hộ tịch / TTPVHCC địa phương.
  2. **Các nhóm thủ tục khác của M2-02** (trích lục, kết hôn, xác nhận tình trạng hôn nhân, khai tử, cư trú, chứng thực, bảo trợ) chưa triển khai ở nhánh này.
  3. **Kiểm thử Mobile UI trên thiết bị thật** (**M4**), bật cờ **Gemini LLM** (**M3**, đang tắt) và sửa **`HTRAP-30`** (task RAG riêng).
  4. **Lịch rà soát nguồn bắt buộc:** Cập nhật lại toàn bộ hướng dẫn hộ tịch **trước ngày `01/03/2027`** theo Luật Hộ tịch `03/2026/QH16`.
