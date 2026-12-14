# Đặc tả M2-02 — Nhóm Bảo trợ xã hội: Trợ cấp hưu trí xã hội & Trợ cấp xã hội hằng tháng

**Ngày:** 14/12/2026  
**Nhánh:** `feature/chat-scenario-social-assistance` (tạo từ `d4590a9`, worktree `e:\SmartWardAI-m2-scenarios`)  
**Phạm vi:** Mở rộng **M2-02** sang **Nhóm Bảo trợ xã hội** (`SOCIAL_ASSISTANCE_ELIGIBILITY`) trên **Web** và **Mobile**, bắt đầu từ tình huống **`"Bà mình có được hưởng trợ cấp hằng tháng không?"`**, phân biệt rõ **Trợ cấp hưu trí xã hội hằng tháng** (`1.014027`) với **Trợ cấp xã hội hằng tháng** (`TTHC-BT-01`, mã `1.116909`), hỏi một dữ kiện có thể đổi hướng dẫn và **chỉ nêu mức hưởng khi đã xác minh theo đúng diện và địa bàn**.

---

## 1. Ràng buộc kỹ thuật được giữ nguyên

- **Backend & Catalog giữ nguyên:** `0` tệp sửa đổi dưới `backend/`, `frontend/src/data/proceduresCatalog.ts`, `mobile/src/core/legalKnowledgeBase.ts` kể từ `d4590a9`. Toàn bộ định tuyến RAG, ngưỡng (`0.78 / 0.42`), `RagScopeRouter`, citation và HITL giữ nguyên theo đường cơ sở `M1`.
- **Truy vấn thô (`outboundQuery === raw`):** Lớp ngữ cảnh dùng chung ([shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts)) chỉ chọn cách trình bày sau quyết định (`resolvePostDecisionPresentation`), không viết lại truy vấn gửi về backend.
- **Bảo vệ hồi quy Out-of-scope (`BHXH`):** `isOutOfScopeOrWeatherReset` miễn đánh dấu out-of-scope cho cụm `"lương hưu"` / `"không hưởng BHXH"` khi đang ở trong ngữ cảnh Bảo trợ xã hội (`SOCIAL_ASSISTANCE_ELIGIBILITY`) hoặc có tín hiệu hỏi chế độ hưu trí/bảo trợ, nhưng vẫn giữ `OUT_OF_SCOPE` cho câu ngoài phạm vi thật như `"rút bảo hiểm xã hội một lần ở đâu?"`.
- **Nguyên tắc mức hưởng:** Không nêu số tiền cụ thể ở lượt mở đầu hoặc khi mới biết số tuổi; chỉ nêu mức chuẩn trung ương (`540.000đ/tháng` và `540.000đ × hệ số`) sau khi xác minh đúng diện, kèm lưu ý phụ thuộc **Nghị quyết HĐND cấp tỉnh tại địa bàn cư trú** (hoặc bối cảnh **An Giang** bám sát mức chuẩn trung ương).
- **Cờ LLM, HTRAP-30 & Safety Precedence:** `smartward.chat.llm-answer.enabled=false`, `HTRAP-30` tách riêng, và `isSafetyBlockedReply(reply)` chặn ngay ở đầu `resolveSocialAssistanceScenario` để giữ nguyên lời từ chối của backend khi có `permissionDenied` hoặc `injectionBlocked`.

---

## 2. Bảng nguồn pháp lý còn hiệu lực (Đối chiếu ngày `14/12/2026`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `SA-LUAT-BHXH-41-2024-ND-176-2025` | Luật Bảo hiểm xã hội `41/2024/QH15` & Nghị định `176/2025/NĐ-CP` (sửa đổi bởi Nghị định `335/2026/NĐ-CP`) | Luật `41/2024` & NĐ `176/2025` hiệu lực `01/07/2025`; NĐ `335/2026` hiệu lực `05/10/2026` (mức mới từ `01/07/2026`) | **Điều 21–24 Luật BHXH 2024; Điều 2, 3, 4 NĐ `176/2025/NĐ-CP`:** **Trợ cấp hưu trí xã hội hằng tháng** (mã cấp xã **`1.014027`**) cho công dân Việt Nam từ đủ **`75 tuổi`** (hoặc **`70–dưới 75 tuổi` thuộc hộ nghèo/hộ cận nghèo**), không hưởng lương hưu/trợ cấp BHXH hằng tháng (hoặc hưởng thấp hơn mức trợ cấp hưu trí xã hội), có `Mẫu số 01`. Mức chuẩn trung ương tăng từ `500.000đ` lên **`540.000đ/tháng`** (HĐND cấp tỉnh có thể hỗ trợ thêm). Nếu đồng thời thuộc diện trợ cấp xã hội hằng tháng thì hưởng mức cao hơn; kèm thẻ **BHYT** và **hỗ trợ chi phí mai táng**. |
| `SA-ND-335-2026` | Nghị định `335/2026/NĐ-CP` ngày `21/08/2026` về chính sách trợ giúp xã hội | Hiệu lực `05/10/2026` (thay thế NĐ `20/2021` & NĐ `76/2024`) | **Điều 4, Điều 5, Điều 6, Khoản 2 Điều 8:** **Trợ cấp xã hội hằng tháng (`TTHC-BT-01`, mã `1.116909`)** với mức chuẩn trung ương **`540.000đ/tháng`** (HĐND cấp tỉnh có thể nâng cao hơn). Hệ số người cao tuổi hộ nghèo không người phụng dưỡng: `60–dưới 75 tuổi` (`1,5` = `810.000đ`), `>= 75 tuổi` (`2,0` = `1.080.000đ`), có người chăm sóc tại cộng đồng (`3,0` = `1.620.000đ`). Khuyết tật `>= 60 tuổi`: nặng (`2,0` = `1.080.000đ`), đặc biệt nặng (`2,5` = `1.350.000đ`); dưới `60 tuổi`: nặng (`1,5`), đặc biệt nặng (`2,0`). **Chủ tịch UBND cấp xã** giải quyết trong **`07 ngày làm việc`**, lệ phí `0đ`, `Mẫu số 01`, hưởng từ tháng ký quyết định. |
| `SA-ANGIANG-QD-4595-2026` | Quyết định `4595/QĐ-UBND` ngày `07/10/2026` của UBND tỉnh An Giang | Còn hiệu lực năm 2026 | Công bố danh mục TTHC Bảo trợ xã hội cấp xã gồm **`1.014027`** và **`1.116909`** (`07 ngày làm việc`, nộp tại UBND/TTPVHCC cấp xã, bưu chính hoặc DVCQG). Tại **An Giang** hiện bám sát mức chuẩn chung `540.000đ/tháng` của Chính phủ (chưa ghi nhận nghị quyết riêng của HĐND tỉnh nâng mức chuẩn cao hơn trong dữ liệu đã xác minh). |

---

### 2.1 Cập nhật bổ sung M2-04C (sau đối chiếu Điều 2 NĐ `176/2025/NĐ-CP`, Điểm a Khoản 5 Điều 5 NĐ `335/2026/NĐ-CP` & đủ 6 mã catalog)

- **Ngoại lệ lương hưu thấp hơn mức quy định (Điều 2 NĐ `176/2025/NĐ-CP`):** Đã thống nhất trên mọi nhánh nhắc điều kiện Trợ cấp hưu trí xã hội (`1.014027`). Khi người dân chỉ nói đang hưởng lương hưu/BHXH mà chưa nêu mức, bot giải thích ngoại lệ và **hỏi mức đang hưởng hằng tháng** trước khi kết luận; tách rõ 3 mức so với chuẩn trung ương `540.000đ/tháng`: dưới (`400.000đ` -> đủ điều kiện nếu đạt tuổi), bằng (`540.000đ` -> giải thích yêu cầu "thấp hơn" + kiểm tra nghị quyết HĐND tỉnh), trên (`3 triệu` -> không thuộc `1.014027`).
- **Hộ nghèo có người phụng dưỡng đang hưởng trợ cấp xã hội hằng tháng (Điểm a Khoản 5 Điều 5 NĐ `335/2026/NĐ-CP`):** Mở rộng đủ cả hai vế của Điểm a Khoản 5 Điều 5 (không có người phụng dưỡng **hoặc** có người phụng dưỡng nhưng người đó đang hưởng trợ cấp xã hội hằng tháng), áp dụng hệ số `1,5` (`60–dưới 75`) và `2,0` (`>= 75`) cho `TTHC-BT-01` (`1.116909`).
- **Đối chiếu 6 mã catalog M2-04C:** `TTHC-BT-01` (`1.116909`), `TTHC-BT-02` (`1.116910`), `TTHC-BT-03` (`1.116907`), `TTHC-BT-04` (`1.014028`), `TTHC-BT-05` (`3.000731` — chờ xác minh An Giang / QĐ `4937/QĐ-UBND`), `TTHC-NCC-01` (`1.009472`). Mức hỗ trợ riêng của từng địa phương giữ trạng thái **`chưa xác minh`**.

## 3. Phân nhánh tình huống & Kiểm soát công bố mức hưởng

| Tình huống đầu vào | Kết luận & Quy tắc công bố mức hưởng | `pendingQuestionSignal` |
| :--- | :--- | :--- |
| **Mở đầu chung** (`"Bà mình có được hưởng trợ cấp hằng tháng không?"`) | Phân biệt `1.014027` vs `1.116909`, nêu nguyên tắc hưởng mức cao hơn. **Tuyệt đối không nêu con số tiền**; hỏi 1 câu về tuổi, lương hưu/BHXH và hộ nghèo/khuyết tật. | `SOCIAL_ASSISTANCE_PROFILE` |
| **Mới biết số tuổi** (`"Bà 76 tuổi"`) | Xác nhận mốc tuổi, **không chốt con số tiền** khi chưa biết lương hưu/diện hộ/khuyết tật; hỏi đúng 1 dữ kiện quyết định. | `SOCIAL_ASSISTANCE_PROFILE` |
| **Đủ điều kiện Hưu trí xã hội** (`76 tuổi, không lương hưu, An Giang` hoặc `72 tuổi, hộ cận nghèo, không lương hưu`) | Xác nhận diện **`1.014027`**, nêu mức chuẩn trung ương **`540.000đ/tháng`** (NĐ `335/2026/NĐ-CP`) kèm lưu ý địa bàn An Giang / HĐND cấp tỉnh, BHYT, `Mẫu số 01`, `07 ngày làm việc`, `0đ`. | `null` |
| **Đối chứng `72 tuổi`, hộ bình thường, không lương hưu, không khuyết tật** | Khẳng định **CHƯA đủ điều kiện hưởng** cả `1.014027` lẫn `1.116909`; giải thích mốc `75 tuổi` vs `70–74` hộ nghèo/cận nghèo; **không nêu số tiền được hưởng**. | `null` |
| **Đối chứng `78 tuổi` đang hưởng lương hưu** | Không thuộc diện `1.014027` (trừ trường hợp lương hưu thấp hơn mức chuẩn `540.000đ/tháng` hoặc mức địa phương); rà thêm `1.116909` nếu có khuyết tật nặng/đặc biệt nặng. | `null` |
| **Hộ nghèo không người phụng dưỡng** (`68 tuổi` / `76 tuổi`) | Thuộc **`1.116909`** (Điểm a K5 Đ5 & Đ6 NĐ `335/2026/NĐ-CP`): `60–dưới 75` hệ số `1,5` (`810.000đ/tháng` chuẩn TW); `>= 75` hệ số `2,0` (`1.080.000đ/tháng` chuẩn TW) kèm lưu ý địa bàn. Nếu chưa biết tuổi -> chỉ nêu khung hệ số, hỏi tuổi. | `null` *(hoặc `SOCIAL_ASSISTANCE_PROFILE` nếu thiếu tuổi)* |
| **Khuyết tật nặng / đặc biệt nặng / nhẹ** | Nặng `>= 60` (`2,0` = `1.080.000đ/tháng`), đặc biệt nặng `>= 60` (`2,5` = `1.350.000đ/tháng`) theo chuẩn TW + lưu ý địa bàn (`1.116909`, không phụ thuộc hộ nghèo/tuổi 75). Khuyết tật nhẹ -> **không** hưởng theo diện khuyết tật, chuyển rà `1.014027`. | `null` *(hoặc `SOCIAL_ASSISTANCE_PROFILE` nếu thiếu tuổi/dữ kiện)* |

---

## 4. Kết quả kiểm thử thực tế (Sau lần sửa mã cuối cùng)

### 4.1 Đồng bộ mã nguồn dùng chung (Byte-for-Byte SHA-256)
- `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts`, `mobile/src/core/chatContextFrame.ts`:
  - `SHA-256`: `70EF35515532874C3524FD53D789A64D143CFE92487E5CB488CB53D58151D633` (khớp 3/3 bản)
- `shared/socialAssistanceScenarios.ts`, `frontend/src/utils/socialAssistanceScenarios.ts`, `mobile/src/core/socialAssistanceScenarios.ts`:
  - `SHA-256`: `B8746E433AAB6FCE81F884622A3EBDF3A869DA13A4BF7A8AA581D7F0B48B449E` (khớp 3/3 bản)
- Các module M2-02 khác giữ nguyên SHA-256 như trước (`civilStatusScenarios.ts`, `residencyScenarios.ts`, `certificationScenarios.ts`, khớp 3/3).
- `node scripts/sync-shared-catalogs.mjs --check`: **PASS** (`40/40` thủ tục Web ↔ Mobile khớp, catalog giữ nguyên không sửa).
- `git diff --name-only d4590a9 -- backend/ frontend/src/data/proceduresCatalog.ts mobile/src/core/legalKnowledgeBase.ts`: **0 tệp**.

### 4.2 Web Unit Tests & Production Build
- `chatContextFrame.test.ts`: **6/6 PASS** (`0` failed)
- `lostBirthScenario.test.ts`: **4/4 PASS** (`0` failed)
- `civilStatusScenarios.test.ts`: **4/4 PASS** (`0` failed)
- `residencyScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `certificationScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `socialAssistanceScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `chatDisplayContract.test.ts`: **15/15 PASS** (`0` failed)
- `npm run build` (`tsc -b && vite build`): **PASS** (`0` lỗi TypeScript, build hoàn tất trong `6.39s`).

### 4.3 Mobile Typecheck & Vitest
- `npx tsc --noEmit`: **0 lỗi**
- `npx vitest run`: **26/26 tệp, 169/169 bài kiểm thử PASS** (`socialAssistanceScenarios.test.ts` **3/3**, `certificationScenarios.test.ts` **3/3**, `residencyScenarios.test.ts` **2/2**, `civilStatusScenarios.test.ts` **3/3**, `chatContextFrame.test.ts` **6/6**, `lostBirthScenario.test.ts` **3/3**, `chatDisplayContract.test.ts` **8/8** và toàn bộ bộ hồi quy Mobile).

### 4.4 Web Playwright E2E — Offline & Live Docker API cô lập (`http://127.0.0.1:18094`)
Môi trường Live API cô lập (`smartward-m2-pg`, `smartward-m2-redis`, `smartward-m2-app`, `SPRING_PROFILES_ACTIVE=dev`, `SIDECAR_ENABLED=true`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`; `/api/v1/health`: `UP`, `activeModel=bkai_pho_bert_ft_v1`, `syncComplete=true`, `syncedChunks=101`, `failedChunks=0`):

| Kịch bản Playwright | Offline | Live API `18094` | Nội dung đã xác minh |
| :--- | :---: | :---: | :--- |
| `scripts/test_social_assistance_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | (1) Mở đầu -> `"Bà 76 tuổi"` (chưa chốt tiền) -> `"Bà không có lương hưu, ở An Giang"` (`1.014027`, `540.000đ/tháng`, An Giang, `07 ngày làm việc`); (2) `72 tuổi, hộ cận nghèo, không có lương hưu` (`1.014027`, lưu ý HĐND cấp tỉnh); (3) Đối chứng `72 tuổi, hộ bình thường, không có lương hưu, không khuyết tật` (chưa đủ điều kiện, không nêu số tiền); (4) Đối chứng `78 tuổi đang hưởng lương hưu`; (5) `68 tuổi, hộ nghèo không người phụng dưỡng` (`1.116909`, hệ số `1,5` = `810.000đ/tháng` chuẩn TW); (6) `70 tuổi, khuyết tật nặng` (`1.116909`, `2,0` = `1.080.000đ/tháng` chuẩn TW); (7) `permissionDenied`; (8) Đối chứng FAQ & `"rút bảo hiểm xã hội một lần ở đâu?"`. |
| `scripts/test_certification_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên nhóm Chứng thực & VNeID (`d4590a9`). |
| `scripts/test_residency_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên nhóm Cư trú & 2 ca đối chứng (`50c9ed0`). |
| `scripts/test_civil_status_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên nhóm Trích lục, Kết hôn, Khai tử (`b5185e0`). |
| `scripts/test_lost_birth_scenario_e2e.mjs` | **12/12 PASS** | **12/12 PASS** | Giữ nguyên nhóm Mất giấy khai sinh (`1ed51f9`). |
| `scripts/test_context_frame_e2e.mjs` | **4/4 PASS** | **4/4 PASS** | Giữ nguyên khung ngữ cảnh M2-01 (`outboundQuery === raw`). |
| `scripts/test_weather_local_e2e.mjs` | **3/3 PASS** | *(n/a)* | Giữ nguyên thời tiết cục bộ & giờ UBND. |

*Ghi chú lần chạy Live:* Ở lượt Live đầu tiên, `test_certification_scenarios_e2e.mjs` gặp 1 lỗi timeout tại nút reset giữa Chain 2 và Chain 3 (`resetChatSession`); khi chạy lại ngay trên cùng cấu hình cô lập, toàn bộ 6/6 kịch bản Live (bao gồm `8/8` `certification` và `8/8` `social_assistance`) đều **PASS** ổn định.

### 4.5 Trạng thái Docker sau dọn dẹp
- Sau `docker rm -f smartward-m2-app smartward-m2-redis smartward-m2-pg`: 6 container lõi (`smartward-frontend` `11.28MiB`, `smartward-backend` `350.8MiB`, `smartward-redis` `9.27MiB`, `smartward-minio` `109.3MiB`, `smartward-postgres` `44.28MiB`, `smartward-ai-sidecar` `263.1MiB`) đều `Up (healthy)`, tổng RAM thực tế ~`788,0 MiB <= 2048 MiB`.

---

## 5. Phần chưa xác minh tại địa bàn & Mục đang mở

1. **Nghị quyết HĐND riêng của từng tỉnh/thành phố (bao gồm rà soát bổ sung tại An Giang cuối năm 2026):** Mức tiền hiển thị là mức chuẩn trung ương theo Nghị định `335/2026/NĐ-CP`; nếu địa phương có nghị quyết hỗ trợ thêm cao hơn `540.000đ/tháng`, cần cập nhật bảng dữ kiện địa bàn tương ứng.
2. **Mục đang mở từ các lượt trước:** Đồng bộ mã thủ tục trong catalog (`TTHC-CT-01`/`02`, `TTHC-HT-13`), kiểm thử Mobile trên thiết bị vật lý (**M4**), các nhóm thủ tục M2-02 còn lại (Đất đai/Xác nhận/Thủ tục khác), M3 Gemini và `HTRAP-30`.
