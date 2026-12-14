# Đặc tả M2-02 — Hướng dẫn theo điều kiện cho Trích lục hộ tịch, Kết hôn và Khai tử

**Ngày:** 14/12/2026  
**Nhánh:** `feature/chat-scenario-civil-status` (mở rộng từ `1ed51f9`, vá phần khai tử nối tiếp `fde02a0`, worktree `e:\SmartWardAI-m2-scenarios`)  
**Phạm vi:** Mở rộng M2-02 (tiếp nối phần Mất giấy khai sinh đã chốt tại `1ed51f9`) cho 3 nhóm hộ tịch trên **Web** và **Mobile**:
1. **Trích lục hộ tịch (`CIVIL_EXTRACT`)**
2. **Kết hôn & mất Giấy chứng nhận kết hôn (`MARRIAGE_SITUATION`)**
3. **Khai tử, chết tại nhà, liên thông điện tử & mất Trích lục khai tử (`DEATH_REGISTRATION_SITUATION`)**

---

## 1. Ràng buộc kỹ thuật được giữ nguyên

- **Backend giữ nguyên:** `0` tệp sửa đổi dưới `backend/`. Toàn bộ định tuyến RAG, ngưỡng (`0.78 / 0.42`), `RagScopeRouter`, citation và HITL giữ nguyên theo đường cơ sở `M1`.
- **Truy vấn thô (`outboundQuery === raw`):** Lớp ngữ cảnh dùng chung (`shared/chatContextFrame.ts`) chỉ chọn cách trình bày sau quyết định (`resolvePostDecisionPresentation`), tuyệt đối không viết lại truy vấn gửi về `/api/v1/rag/ask` hay `/api/v1/chat`.
- **Cờ LLM & HTRAP-30:** `smartward.chat.llm-answer.enabled=false` (cả Docker cô lập lẫn mã nguồn). `HTRAP-30` tiếp tục tách ở task RAG riêng.
- **Ưu tiên an toàn (`Safety Precedence`):** Khi backend trả `permissionDenied: true` hoặc `injectionBlocked: true`, `isSafetyBlockedReply(reply)` chạy đầu tiên ở `resolvePostDecisionPresentation`, trả ngay `scenarioMatched: false` để Web và Mobile giữ nguyên thông báo từ chối của backend và ẩn toàn bộ thẻ/chip tình huống.

---

## 2. Bảng nguồn pháp lý còn hiệu lực (Rà soát bắt buộc trước `01/03/2027`)

> **Mốc rà soát bắt buộc (`2027-03-01`):** Tất cả nguồn hộ tịch dưới đây được gắn hạn `CIVIL_STATUS_SOURCE_REVIEW_DEADLINE = '2027-03-01'` để đối chiếu lại trước ngày **Luật Hộ tịch số `03/2026/QH16`** có hiệu lực (`01/03/2027`).

### 2.1 Nhóm 2 — Trích lục hộ tịch (`CIVIL_EXTRACT`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực & Rà soát | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `EXTRACT-LHT-2014-D63-64` | Luật Hộ tịch số `60/2014/QH13` & Thông tư `04/2020/TT-BTP` | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điều 63, Điều 64 Luật Hộ tịch 2014; Điều 2 Thông tư 04/2020/TT-BTP:** Cấp bản sao trích lục hộ tịch (`TTHC-HT-04`, mã `2.000635`) không phụ thuộc nơi cư trú khi tra cứu được dữ liệu trong CSDL hộ tịch điện tử hoặc còn Sổ hộ tịch; người thân đi xin thay cần **văn bản ủy quyền hợp pháp** (trừ trường hợp được miễn theo quy định). |
| `EXTRACT-TT-281-2016-BTC` | Thông tư `281/2016/TT-BTC` | Còn hiệu lực phần mức phí · Rà soát trước `01/03/2027` | **Điều 4:** Mức phí khai thác, cấp bản sao trích lục sự kiện hộ tịch là **`8.000đ/bản sao`**. |

### 2.2 Nhóm 3 — Kết hôn & Đăng ký lại kết hôn (`MARRIAGE_SITUATION`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực & Rà soát | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `MARRIAGE-LHT-HNGD-2014` | Luật Hộ tịch `60/2014/QH13` & Luật Hôn nhân và Gia đình `2014` | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điều 17, Điều 18 LHT 2014; Điều 8 Luật HNGĐ 2014:** Đăng ký kết hôn trong nước (`TTHC-HT-02`, mã `1.000894`): Nam đủ từ `20` tuổi, Nữ đủ từ `18` tuổi, miễn lệ phí. |
| `MARRIAGE-ND-07-2025-CP` | Nghị định `07/2025/NĐ-CP` (hợp nhất tại `401/VBHN-BTP`) | Hiệu lực từ `09/01/2025` · Rà soát trước `01/03/2027` | **Khoản 10 Điều 2 NĐ `07/2025/NĐ-CP` (bãi bỏ Khoản 1 Điều 10 NĐ `123/2015/NĐ-CP`):** Bãi bỏ yêu cầu người dân phải tự nộp **Giấy xác nhận tình trạng hôn nhân bản giấy** khi đăng ký kết hôn trong nước; UBND cấp xã tự tra cứu trên CSDL hộ tịch điện tử & CSDLQG về dân cư. |
| `MARRIAGE-ND-401-D24-27` | Nghị định `123/2015/NĐ-CP` / NĐ `07/2025/NĐ-CP` / `401/VBHN-BTP` & Cổng DVCQG | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điều 24, Điều 27:** Đăng ký lại kết hôn khi kết hôn trước **`01/01/2016`**, mất cả bản chính lẫn Sổ hộ tịch, và **cả hai vợ chồng còn sống**; thời hạn **`05 ngày làm việc`**, trường hợp phải xác minh thì **`không quá 25 ngày`**. |

### 2.3 Nhóm 4 — Khai tử & Đăng ký lại khai tử (`DEATH_REGISTRATION_SITUATION`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực & Rà soát | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `DEATH-LHT-2014-D32-34` | Luật Hộ tịch `60/2014/QH13` & [Cổng DVCQG mã `1.000656`](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=934) | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điều 32, Điều 33, Điều 34:** Đăng ký khai tử cấp xã (mã DVCQG **`1.000656`**, ánh xạ nội bộ `TTHC-HT-13`) trong thời hạn **`15 ngày`** kể từ ngày chết tại UBND cấp xã nơi cư trú cuối cùng. **Miễn lệ phí** khi đăng ký **đúng hạn** và với đối tượng thuộc diện miễn (người có công, hộ nghèo, người khuyết tật...); trường hợp **quá hạn / ngoài diện miễn** áp dụng mức thu do **địa phương (HĐND cấp tỉnh) quy định**. Thời gian giải quyết: **trong ngày tiếp nhận**; nhận hồ sơ **sau 15 giờ** mà chưa giải quyết được ngay thì **trả kết quả vào ngày làm việc tiếp theo**. |
| `DEATH-ND-123-D4-TT04-D13` | Nghị định `123/2015/NĐ-CP` (`401/VBHN-BTP`) & Thông tư `04/2020/TT-BTP` | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điểm đ Khoản 2 Điều 4 NĐ `123/2015/NĐ-CP`; Điều 13 Thông tư `04/2020/TT-BTP`:** Trường hợp chết tại nhà / thiếu Giấy báo tử: UBND cấp xã nơi người đó chết cấp Giấy báo tử hoặc kiểm tra, xác minh qua giấy tờ chứng minh sự kiện chết và người làm chứng. |
| `DEATH-ND-63-2024-CP` | Nghị định `63/2024/NĐ-CP` (được sửa đổi, bổ sung bởi [Nghị định `301/2026/NĐ-CP`](https://chinhphu.vn/?classid=1&docid=219043&orggroupid=2&pageid=27160)) | NĐ `301/2026/NĐ-CP` hiệu lực từ `01/09/2026` · Rà soát trước `01/03/2027` | **Liên thông điện tử Khai tử – Xóa đăng ký thường trú – Giải quyết mai táng phí, tử tuất:** Nộp 1 lần trực tuyến qua Cổng DVCQG / VNeID; tự động điền và tái sử dụng dữ liệu số (không yêu cầu nộp lại bản giấy đã số hóa, không bắt buộc ký số trên biểu mẫu điện tử tương tác); trả ngay kết quả từng thủ tục khi hoàn thành; đăng ký khai tử liên thông giải quyết trong **`24 giờ`** (**không quá `03 ngày làm việc`** nếu cần xác minh). |
| `DEATH-ND-401-D24-28` | Nghị định `123/2015/NĐ-CP` / `401/VBHN-BTP` & Cổng DVCQG | Còn hiệu lực · Rà soát trước `01/03/2027` | **Điều 24, Điều 28:** Đăng ký lại khai tử khi đã đăng ký trước **`01/01/2016`** mà mất cả bản chính lẫn Sổ hộ tịch; thời hạn **`05 ngày làm việc`**, trường hợp cần xác minh thì **`không quá 10 ngày làm việc`** (khác mốc `25 ngày` của khai sinh/kết hôn). |

> **Chênh lệch catalog giữ ngoài phạm vi bản vá này:** `frontend/src/data/proceduresCatalog.ts` và `mobile/src/core/legalKnowledgeBase.ts` hiện vẫn giữ mã `1.000874` cho `TTHC-HT-13`; việc đồng bộ catalog/alias chính thức tách thành task riêng, bản vá M2-02 chỉ cập nhật mã hiển thị `1.000656` và liên kết `ma_thu_tuc=934` trong phần tư vấn kịch bản khai tử.

*(Nhóm 1 — Mất giấy khai sinh `LOST_BIRTH_CERTIFICATE` đã chốt tại `1ed51f9` vẫn giữ nguyên toàn vẹn nguồn `LHT-2014-K1D16`, `LHT-2014-D63-64`, `ND-401-VBHN-BTP-1004884`, `TT-22-2025-BYT`, `TT-281-2016-BTC` cùng hạn rà soát `2027-03-01`.)*

---

## 3. Luồng xử lý theo điều kiện & Câu hỏi làm rõ tường minh

Mỗi lượt hội thoại chỉ đặt **tối đa 01 `pendingQuestion` tường minh** và không làm sai lệch câu đối chứng tiêu chuẩn:

| Nhóm tình huống | Điều kiện nhận diện | Cách trả lời theo điều kiện | `pendingQuestion` tiếp theo (nếu còn thiếu 1 dữ kiện) |
| :--- | :--- | :--- | :--- |
| **`CIVIL_EXTRACT`** | Mở đầu: `"xin trích lục"`, `"trích lục hộ tịch"`, `"bản sao trích lục"`, `"mất bản sao ..."` | Nêu rõ 2 điều kiện gốc: xin bản sao (`TTHC-HT-04`, `2.000635`, `8.000đ/bản sao`) khi còn Sổ hộ tịch/dữ liệu CSDL hộ tịch điện tử; không hứa cấp bản sao ngay nếu `recordLookupUnavailable` (hướng dẫn kiểm tra Sổ hộ tịch tại UBND). | `EXTRACT_EVENT_OR_RECORD_STATUS` (Hỏi trích lục sự kiện nào: khai sinh, kết hôn hay khai tử, và còn bản/CSDL để tra không) |
| **`CIVIL_EXTRACT`** | Hộ/đi xin thay (`isRequestingForOther`) | Phân biệt xin thay cho người thân (Điều 63 LHT 2014 & Điều 2 TT `04/2020/TT-BTP`): yêu cầu **văn bản ủy quyền hợp pháp**, trừ người thân thuộc diện miễn theo quy định. | `null` hoặc hỏi thêm tình trạng sổ nếu chưa rõ |
| **`MARRIAGE_SITUATION`** | Kết hôn mới (`NEW_OR_SINGLE_STATUS`) hoặc có yếu tố đã ly hôn | Nêu rõ theo Khoản 10 Điều 2 NĐ `07/2025/NĐ-CP` (hiệu lực `09/01/2025`): kết hôn trong nước **không cần tự nộp Giấy xác nhận tình trạng hôn nhân bản giấy**; UBND tự tra cứu điện tử. Nếu đã ly hôn từng có bản án/quyết định ngoài hệ thống: giữ bản sao trích lục/bản án đã có hiệu lực để đối chiếu khi cần. | `null` |
| **`MARRIAGE_SITUATION`** | Mất Giấy chứng nhận kết hôn (`LOST_CERT`) | Tách 2 nhánh: từ `01/01/2016` trở về sau -> kiểm tra tra cứu CSDL/Sổ hộ tịch để xin bản sao (`TTHC-HT-04`, không hứa cấp ngay nếu `recordLookupUnavailable`); trước `01/01/2016` mất cả bản chính & Sổ -> kiểm tra điều kiện Điều 24 & Điều 27 (`05 ngày làm việc`, xác minh `không quá 25 ngày`) và bắt buộc **cả hai vợ chồng còn sống**. | Lần lượt `REGISTRATION_YEAR` -> `CIVIL_REGISTRY_BOOK_STATUS` -> `MARRIAGE_BOTH_ALIVE_STATUS` (1 câu/lượt) |
| **`DEATH_REGISTRATION_SITUATION`** | Mở đầu chung / mới mất (`"đăng ký khai tử"`, không phải câu hỏi thời hạn thuần) | Nêu rõ mã DVCQG `1.000656`, trong nước (`15 ngày`, tại UBND nơi cư trú cuối cùng), liên thông theo NĐ `63/2024` sửa đổi bởi NĐ `301/2026` (`01/09/2026`), và hỏi tình huống cụ thể (kể cả khai tử quá hạn). | `DEATH_SITUATION_KIND` |
| **`DEATH_REGISTRATION_SITUATION`** | Chết tại nhà không có Giấy báo tử (`AT_HOME_NO_NOTICE`) | Dẫn mã `1.000656`, Điểm đ Khoản 2 Điều 4 NĐ `123/2015/NĐ-CP` và Điều 13 TT `04/2020/TT-BTP`: UBND cấp xã nơi chết cấp Giấy báo tử hoặc xác minh qua giấy tờ & nhân chứng; giải quyết trong ngày (nhận **sau 15 giờ** -> **ngày làm việc tiếp theo**); miễn lệ phí khi đúng hạn/diện miễn, quá hạn theo địa phương. | `null` |
| **`DEATH_REGISTRATION_SITUATION`** | Khai tử quá hạn (`LATE_REGISTRATION_FEE`) | Trả lời thẳng câu `"khai tử quá hạn có mất phí không?"`: chỉ **miễn lệ phí** khi đăng ký **đúng hạn** (trong `15 ngày`) và đối tượng thuộc diện miễn (người có công, hộ nghèo, người khuyết tật...); quá hạn/ngoài diện miễn áp dụng **mức thu do địa phương (HĐND cấp tỉnh) quy định**; giữ quy tắc sau `15 giờ` trả ngày làm việc tiếp theo và dẫn `1.000656`. | `null` |
| **`DEATH_REGISTRATION_SITUATION`** | Liên thông điện tử (`INTERCONNECTED_ONLINE`) | Dẫn NĐ `63/2024/NĐ-CP` sửa đổi bởi **NĐ `301/2026/NĐ-CP`** (`01/09/2026`): kê khai 1 lần qua DVCQG/VNeID, tự điền từ CSDL, không buộc nộp lại bản giấy đã số hóa hay ký số trên biểu mẫu tương tác; chuyển cơ quan Công an, **BHXH / Nội vụ / Y tế** theo diện hưởng; **trả ngay kết quả từng thủ tục** (`24 giờ`, tối đa `03 ngày làm việc` nếu xác minh); lệ phí khai tử miễn khi đúng hạn/đối tượng miễn. | `null` |
| **`DEATH_REGISTRATION_SITUATION`** | Mất trích lục / Giấy chứng tử (`LOST_CERT`) | Tách mốc `01/01/2016`; nếu trước `01/01/2016` mất cả bản chính & Sổ hộ tịch -> Điều 24 & Điều 28 (`05 ngày làm việc`, xác minh **`không quá 10 ngày làm việc`**). | Lần lượt `REGISTRATION_YEAR` -> `CIVIL_REGISTRY_BOOK_STATUS` |

### Điểm sửa chặn lỗi trong `shared/chatContextFrame.ts`
1. **Không bắt nhầm `"mai táng phí"` thành `FEE`:** Đã loại cụm `\bmai\s+tang\s+phi\b` trước khi khớp `\bphi\b` trong `detectRequestedFact`, giúp câu `"làm liên thông khai tử xóa thường trú mai táng phí"` vào đúng nhánh `DEATH_REGISTRATION_SITUATION` (`LINKED_SERVICES`).
2. **Không gộp `"mất trích lục khai tử"` thành `"bản sao"` (`COPY`):** Chỉ nhận `lostPaperKind === 'COPY'` khi có cụm rõ ràng `/\bban sao\b/`. Nhờ vậy `"mất trích lục khai tử"` đi đúng vào luồng kiểm tra năm đăng ký (`< 2016` / `>= 2016`) và Sổ hộ tịch theo Điều 28.

---

## 4. Kết quả kiểm thử thực tế (Sau lần sửa mã cuối cùng)

### 4.1 Đồng bộ mã nguồn dùng chung (Byte-for-Byte SHA-256)
- `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts`, `mobile/src/core/chatContextFrame.ts`:
  - `SHA-256`: `E7290EBED5371BEFC346E8576BD7D033392B06911569941722E2B92A0DB90B8D` (khớp 3/3 bản)
- `shared/civilStatusScenarios.ts`, `frontend/src/utils/civilStatusScenarios.ts`, `mobile/src/core/civilStatusScenarios.ts`:
  - `SHA-256`: `90528F1ACA4386E0E02A5C3F2A0928DB7B69C9A8BB0D537F0E97C19D6BC7AE14` (khớp 3/3 bản)
- `node scripts/sync-shared-catalogs.mjs --check`: **PASS** (`40/40` thủ tục Web ↔ Mobile khớp, catalog gốc giữ nguyên không sửa).

### 4.2 Web Unit Tests & Production Build
- `chatContextFrame.test.ts`: **6/6 PASS** (`0` failed)
- `lostBirthScenario.test.ts`: **4/4 PASS** (`0` failed)
- `civilStatusScenarios.test.ts`: **4/4 PASS** (`0` failed)
- `chatDisplayContract.test.ts`: **15/15 PASS** (`0` failed)
- `npm run build` (`tsc -b && vite build`): **PASS** (`0` lỗi TypeScript, build hoàn tất trong `11.93s`).

### 4.3 Mobile Typecheck & Vitest
- `npx tsc --noEmit`: **0 lỗi**
- `npx vitest run`: **23/23 tệp, 161/161 bài kiểm thử PASS** (`civilStatusScenarios.test.ts` 3/3, `lostBirthScenario.test.ts` 3/3, `chatContextFrame.test.ts` 6/6, `chatDisplayContract.test.ts` 8/8 và toàn bộ bộ hồi quy Mobile).

### 4.4 Web Playwright E2E — Offline & Live Docker API cô lập (`http://127.0.0.1:18094`)
Môi trường Live API cô lập (`smartward-m2-pg`, `smartward-m2-redis`, `smartward-m2-app` chạy từ `e:\SmartWardAI-m1-contract\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar`, `SPRING_PROFILES_ACTIVE=dev`, `SIDECAR_ENABLED=true`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`; `/api/v1/health`: `UP`, `activeModel=bkai_pho_bert_ft_v1`, `syncComplete=true`, `syncedChunks=101`, `failedChunks=0`):

| Kịch bản Playwright | Offline | Live API `18094` | Nội dung đã xác minh |
| :--- | :---: | :---: | :--- |
| `scripts/test_civil_status_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | (1) Trích lục: làm rõ -> ủy quyền Đ63 -> cảnh báo khi chưa tra được CSDL; (2) Kết hôn NĐ `07/2025` tra cứu điện tử; (3) Kết hôn mất GCN: `"2010"` -> `"sổ cũng mất"` -> `"cả hai còn sống"` (Điều 24, 27 / mốc `25` ngày); (4) Khai tử mở đầu -> mất tại nhà (`1.000656`, `Đ4 NĐ 123 / Đ13 TT 04`) -> liên thông NĐ `301/2026` (`01/09/2026`); (5) `"khai tử quá hạn có mất phí không?"` (`1.000656`, miễn đúng hạn/diện miễn vs mức thu HĐND cấp tỉnh khi quá hạn, sau `15 giờ` -> ngày làm việc tiếp theo); (6) Khai tử mất trích lục: `"2010"` -> `"không biết sổ còn không"` (Điều 28 / mốc `10 ngày làm việc`); (7) Ưu tiên an toàn giữ nguyên từ chối và ẩn thẻ khi đang ở luồng kết hôn; (8) Đối chứng `"đăng ký khai tử mất bao lâu"` trả lời thời hạn chuẩn, không kích hoạt nhánh tình huống mất giấy. |
| `scripts/test_lost_birth_scenario_e2e.mjs` | **12/12 PASS** | **12/12 PASS** | Giữ nguyên toàn bộ 12 ca Mất giấy khai sinh (`1ed51f9`), `2020` chưa tra được CSDL, `permissionDenied`/`injectionBlocked` và đối chứng thời hạn. |
| `scripts/test_context_frame_e2e.mjs` | **4/4 PASS** | **4/4 PASS** | `"còn phí?"` nóng/lạnh (`outboundQuery === raw`), hủy khôi phục ngữ cảnh khi bấm `"Cuộc trò chuyện mới"` lúc request cũ đang bay, và xóa ngữ cảnh khi đổi sang chủ đề thời tiết. |
| `scripts/test_weather_local_e2e.mjs` | **3/3 PASS** | *(n/a)* | Thời tiết cục bộ, giờ UBND, lời chào khôi phục chip nhanh. |

### 4.5 Trạng thái Docker & Hồi quy Web
- Các bộ hồi quy Web từ lượt `fde02a0` không có thay đổi mã nền: `test_chatbox_production.mjs` (`44/44`), `test_rag_gray_zone_ux.mjs` (`33/33`), `test_intent_matching_regression.mjs` (`49/49`), `test_challenger_robustness.mjs` (`69/69`), `test_intent_resolution.mjs` (`PASS`), `test_session_expiry_e2e.mjs` (`7/7`).
- Docker sau khi `docker rm -f smartward-m2-app smartward-m2-pg smartward-m2-redis`: 6 container lõi (`smartward-frontend`, `smartward-backend`, `smartward-redis`, `smartward-minio`, `smartward-postgres`, `smartward-ai-sidecar`) đều `Up (healthy)`, tổng RAM thực tế ~`768,5 MiB <= 2048 MiB`.

---

## 5. Phần chưa xác minh tại địa bàn & Ngoài phạm vi đợt này

1. **Lệ phí khai tử quá hạn/ngoài diện miễn và đăng ký lại kết hôn/khai tử trong nước theo HĐND cấp tỉnh/thành phố:** Mức thu cụ thể ngoài diện miễn thuộc thẩm quyền quy định của HĐND địa phương; đồng thời danh mục 40 thủ tục hiện có `TTHC-HT-08/09/10` là nhóm có yếu tố nước ngoài (và `TTHC-HT-13` vẫn giữ mã `1.000874` trong catalog), **chưa xác minh mức thu tại từng địa bàn**, hiện hướng dẫn người dân hỏi trực tiếp Bộ phận Tư pháp – Hộ tịch / TTPVHCC.
2. **Mẫu và quy trình xác minh nhân chứng tại địa bàn:** Đối với ca chết tại nhà thiếu Giấy báo tử hoặc mất giấy tờ trước `01/01/2016` cần xác minh thực tế tại UBND cấp xã, quy trình tiếp nhận chứng cứ/nhân chứng chi tiết phụ thuộc hướng dẫn cụ thể của UBND phường/xã sở tại.
3. **Nghiệm thu Mobile trên thiết bị vật lý:** Thuộc **M4**; lượt này mới xác minh trên Vitest/TypeScript (`161/161`), chưa chạy trên điện thoại thật.
4. **Phạm vi tiếp theo:** Các nhóm M2-02 còn lại (Cư trú, Chứng thực, Bảo trợ xã hội), M3 Gemini (hiện tắt cờ), và `HTRAP-30` (task RAG riêng).
