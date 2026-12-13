# M2-02 · Hướng dẫn Theo Tình huống: Mất Giấy Khai Sinh (Nhóm Hộ tịch)

- **Nhánh:** `feature/chat-scenario-civil-status` (tách từ `51f714d`, worktree `e:\SmartWardAI-m2-scenarios`)
- **Phạm vi:** Hướng dẫn hậu quyết định theo tình huống tại [shared/civilStatusScenarios.ts](file:///e:/SmartWardAI-m2-scenarios/shared/civilStatusScenarios.ts) kết hợp máy trạng thái [shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts), đồng bộ nguyên văn sang Web (`frontend/src/utils/`) và Mobile (`mobile/src/core/`). Giữ nguyên backend (0 tệp sửa trong `backend/`), giữ nguyên câu gửi RAG gốc (`outboundQuery === raw`), giữ cờ `smartward.chat.llm-answer.enabled=false` và tách riêng lỗi `HTRAP-30`.

---

## 1. Bảng Nguồn Pháp lý Đã Đối chiếu Còn Hiệu lực

| Mã tham chiếu | Văn bản / Nguồn | Trạng thái hiệu lực | Điều khoản | Nội dung & Phạm vi áp dụng |
| :--- | :--- | :--- | :--- | :--- |
| `LHT-2014-K1D16` | **Luật Hộ tịch số 60/2014/QH13** | Còn hiệu lực | Điều 15, Khoản 1 Điều 16 | Đăng ký khai sinh (`TTHC-HT-01`, mã DVCQG `1.001193`). Khi không có Giấy chứng sinh thì nộp văn bản của người làm chứng xác nhận về việc sinh; nếu không có người làm chứng thì phải có giấy cam đoan về việc sinh. |
| `LHT-2014-D63-64` | **Luật Hộ tịch số 60/2014/QH13** | Còn hiệu lực | Điều 63, Điều 64 | Cấp bản sao trích lục hộ tịch (`TTHC-HT-04`, mã DVCQG `2.000635`) từ Sổ hộ tịch hoặc Cơ sở dữ liệu hộ tịch điện tử tại UBND cấp xã nơi đã đăng ký trước đây, UBND cấp xã nơi cư trú hoặc qua Cổng DVCQG. |
| `ND-401-VBHN-BTP` | **Nghị định 123/2015/NĐ-CP** (sửa đổi bởi **Nghị định 07/2025/NĐ-CP**, hợp nhất tại **401/VBHN-BTP** ngày `22/01/2026`) | Còn hiệu lực (NĐ 07/2025 hiệu lực từ `09/01/2025`) | Điều 24, Điều 25, Điều 26 | **Điều kiện Đăng ký lại khai sinh (Điều 24):** đã đăng ký **trước ngày 01/01/2016**, **cả bản chính lẫn Sổ hộ tịch đều mất** và **người được khai sinh còn sống**. Nếu đăng ký từ `01/01/2016` trở đi hoặc còn sổ thì chỉ xin bản sao. **Thẩm quyền (Điều 25):** UBND cấp xã nơi đã đăng ký trước đây hoặc nơi thường trú (có xác minh liên xã). **Hồ sơ & thời hạn (Điều 26):** Tờ khai có cam đoan, bản sao giấy tờ liên quan, xuất trình CCCD/VNeID; thời hạn `05 ngày làm việc` (có thể kéo dài thêm không quá `05 ngày làm việc` nếu cần xác minh). |
| `TT-22-2025-BYT` | **Thông tư 22/2025/TT-BYT** (ban hành `28/06/2025`, **thay thế & bãi bỏ** TT 17/2012, 34/2015 và `27/2019/TT-BYT`) | Có hiệu lực từ `01/10/2025` | Điều 4, Phụ lục III | Cấp lại Giấy chứng sinh bị mất tại chính **cơ sở khám bệnh, chữa bệnh đã cấp lần đầu** (Tờ khai Phụ lục III + giấy tờ tùy thân có số định danh cá nhân/hộ chiếu của người mẹ + ủy quyền hợp pháp nếu người khác nộp); thời hạn **03 ngày làm việc**. |
| `TT-281-2016-BTC` | **Thông tư 281/2016/TT-BTC** & **Thông tư 04/2020/TT-BTP** | Phần mức phí `8.000đ` vẫn đang áp dụng | Điều 4 TT 281/2016/TT-BTC | Mức thu phí cấp bản sao trích lục hộ tịch: `8.000đ/bản sao`. |
| `CATALOG-40-AG` | Dữ liệu 40 TTHC An Giang đã xác minh trong repo (`proceduresCatalog.ts`, `legalKnowledgeBase.ts`) | Đã xác minh đồng bộ `40/40` | `TTHC-HT-01`, `TTHC-HT-04` | `TTHC-HT-01` (`1.001193`): `01 ngày làm việc` (tối đa `05 ngày` nếu xác minh), miễn lệ phí đúng hạn `60 ngày`. `TTHC-HT-04` (`2.000635`): ngay trong ngày, `8.000đ/bản sao`. *(Không dùng nhầm `TTHC-HT-08` vì đó là đăng ký lại có yếu tố nước ngoài).* |

---

## 2. Kết quả Kiểm thử Từng Lượt (Chuỗi Chính & Đối chứng)

Mọi lượt đều giữ nguyên `outboundQuery === raw` khi gửi `POST /api/v1/agent/chat` trên Web SPA chạy với Live Docker API cô lập (`http://127.0.0.1:18094`):

| Lượt / Câu hỏi thử | `pendingQuestion` trước → sau | Hướng dẫn & Hành vi đã xác minh | Kết quả |
| :--- | :--- | :--- | :--- |
| 1. `"mất giấy khai sinh"` | `null` → `'LOST_PAPER_KIND'` | Phân biệt ngay 4 tình huống + nêu rõ khi nào xin bản sao (`TTHC-HT-04`, `8.000đ`) vs khi nào xét điều kiện đăng ký lại (trước `01/01/2016`, mất cả sổ & người yêu cầu còn sống); hỏi đúng 1 câu về loại giấy bị mất kèm 4 nút chọn. | Đạt (Live API & Offline) |
| 2. `"mất bản chính"` | `'LOST_PAPER_KIND'` → `'REGISTRATION_YEAR'` | Giải thích ngay mốc `01/01/2016` (từ 2016 trở lại đây xin bản sao; trước 2016 còn phụ thuộc Sổ hộ tịch); hỏi đúng 1 câu về năm đăng ký. | Đạt (Live API & Offline) |
| Đối chứng: `"tôi sinh năm 2010"` | `'REGISTRATION_YEAR'` → `'REGISTRATION_YEAR'` | Ghi nhận `birthYear = 2010`, **không** gán `registrationYear`; nhắc năm sinh khác năm đăng ký giấy tờ và hỏi lại năm đăng ký. | Đạt (Live API, Offline & Unit) |
| 3. `"2010"` | `'REGISTRATION_YEAR'` → `'CIVIL_REGISTRY_BOOK_STATUS'` | Ghi nhận `registrationYear = 2010` (`< 2016`), giải thích bản sao nếu còn sổ vs Điều 24 nếu mất sổ; hỏi đúng 1 câu về tình trạng Sổ hộ tịch tại UBND. | Đạt (Live API & Offline) |
| 4. `"không biết sổ còn không"` | `'CIVIL_REGISTRY_BOOK_STATUS'` → `null` | Hướng dẫn lộ trình 2 bước: (B1) kiểm tra Sổ hộ tịch tại UBND nơi đăng ký cũ hoặc nơi thường trú (Điều 25); (B2) còn sổ/CSDL điện tử → `TTHC-HT-04` (`8.000đ`, trong ngày), mất cả sổ & còn sống → Đăng ký lại khai sinh (Điều 24–26, `05 ngày` + tối đa `05 ngày` xác minh, ghi rõ lệ phí theo HĐND tỉnh kiểm tra tại TTPVHCC). | Đạt (Live API & Offline) |
| Nhánh 1-lượt: `"mất bản sao giấy khai sinh"` | `null` → `null` | Hướng dẫn `TTHC-HT-04` (`2.000635`), `8.000đ/bản sao`, trong ngày; không hỏi vòng. | Đạt (Live API & Offline) |
| Nhánh 1-lượt: `"mất giấy chứng sinh"` | `null` → `null` | Hướng dẫn cấp lại tại cơ sở y tế nơi sinh (`TT 22/2025/TT-BYT`, `03 ngày làm việc`) hoặc làm chứng/cam đoan (Khoản 1 Điều 16 Luật Hộ tịch) khi làm `TTHC-HT-01`. | Đạt (Live API & Offline) |
| Nhánh 1-lượt: `"chưa từng đăng ký khai sinh"` | `null` → `null` | Hướng dẫn `TTHC-HT-01` (`1.001193`), `01 ngày` (tối đa `05 ngày`), miễn lệ phí đúng hạn `60 ngày`; lưu ý lệ phí quá hạn/người lớn kiểm tra tại UBND. | Đạt (Live API & Offline) |
| Nhánh 1-lượt / phụ: `"2020"`, `"sổ vẫn còn"`, `"sổ cũng mất rồi"`, `"không nhớ rõ năm đăng ký"` | `REGISTRATION_YEAR` / `CIVIL_REGISTRY_BOOK_STATUS` → `null` | `"2020"` & `"sổ vẫn còn"` chốt `TTHC-HT-04` (không đăng ký lại); `"sổ cũng mất rồi"` hướng dẫn đủ Điều 24–26; `"không nhớ rõ năm đăng ký"` hướng dẫn mang CCCD/VNeID tra cứu tại UBND. | Đạt (Unit Web & Mobile) |
| Đối chứng: `"làm khai sinh mất bao lâu"` | `null` / active → `null` | `activeScenario = null`, `goal = 'FEE_TIME_CHECK'`, `requestedFact = 'TIME'`, `preferredSectionId = 3`; trả đúng thời hạn `01 ngày làm việc` (`TTHC-HT-01`), **không** kích hoạt kịch bản mất giấy khai sinh. | Đạt (Live API, Offline & Unit) |

---

## 3. Tóm tắt Kiểm thử & Phần Chưa Xác minh

- **Đồng bộ SHA-256:**
  - `shared/chatContextFrame.ts` / `frontend/src/utils/chatContextFrame.ts` / `mobile/src/core/chatContextFrame.ts`: `8B87F008FF7099BCE2B47436BC775DA6FEDF8FC24C0B5837CB5ED6CFA1DEFCEA`
  - `shared/civilStatusScenarios.ts` / `frontend/src/utils/civilStatusScenarios.ts` / `mobile/src/core/civilStatusScenarios.ts`: `F57AC905C313D6CA5285E058AA087DD8FA8275DFCB3DEC5C9A2F2D7EA2044B4E`
  - `node scripts/sync-shared-catalogs.mjs --check`: PASS (`40/40`).
- **Web:** `tsc --noEmit` & `vite build` 0 lỗi; `chatContextFrame.test.ts` **6/6**; `lostBirthScenario.test.ts` **3/3**; `chatDisplayContract.test.ts` **15/15**; `test_chatbox_production.mjs` **44/44**; `test_rag_gray_zone_ux.mjs` **33/33**; `test_intent_matching_regression.mjs` **49/49**; `test_challenger_robustness.mjs` **69/69**; `test_intent_resolution.mjs` PASS; Playwright `test_session_expiry_e2e.mjs` **7/7**, `test_weather_local_e2e.mjs` **3/3**, `test_context_frame_e2e.mjs` **4/4 PASS** (Live Docker `18094` & Offline), `test_lost_birth_scenario_e2e.mjs` **9/9 PASS** (Live Docker `18094` & Offline).
- **Mobile:** `tsc --noEmit` 0 lỗi; `vitest run` **22/22 file test (157/157 ca PASS)** gồm `lostBirthScenario.test.ts` **2/2** và `chatContextFrame.test.ts` **6/6**.
- **Phần chưa xác minh & Giới hạn giữ nguyên:**
  1. **Mức lệ phí cụ thể theo HĐND tỉnh** đối với *Đăng ký lại khai sinh trong nước* (chưa có mã TTHC nội địa riêng trong bộ 40 TTHC seed) và *khai sinh quá hạn / người lớn*: câu trả lời đã hướng dẫn đối chiếu trực tiếp tại UBND cấp xã / TTPVHCC thay vì tự suy đoán.
  2. **Các thủ tục hộ tịch & nhóm khác trong M2-02:** Trích lục, kết hôn, xác nhận tình trạng hôn nhân, khai tử, cư trú, chứng thực, bảo trợ chưa triển khai trong đợt này (chỉ mới hoàn tất tình huống mất giấy khai sinh theo đúng phạm vi).
  3. **Kiểm thử Mobile UI trên thiết bị thật** thuộc **M4** (chỉ mới kiểm thử qua Vitest & đối chiếu JSX).
  4. **Cờ Gemini LLM** (`smartward.chat.llm-answer.enabled`) vẫn tắt thuộc **M3**; **`HTRAP-30`** giữ ở task RAG riêng.
