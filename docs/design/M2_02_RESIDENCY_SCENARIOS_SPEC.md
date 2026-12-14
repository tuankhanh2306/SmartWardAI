# Đặc tả M2-02 — Nhóm Cư trú: Chủ trọ yêu cầu giấy tờ cư trú

**Ngày:** 14/12/2026  
**Nhánh:** `feature/chat-scenario-residency` (tạo từ `b5185e0`, worktree `e:\SmartWardAI-m2-scenarios`)  
**Phạm vi:** Mở rộng **M2-02** sang **Nhóm Cư trú**, bắt đầu với tình huống **chủ trọ yêu cầu giấy tờ cư trú** (`LANDLORD_RESIDENCY_DOCS`) trên **Web** và **Mobile**, phân biệt rõ giữa **Xác nhận thông tin về cư trú (`CT07`)**, **Đăng ký tạm trú (`CT01`)**, và **Thông báo lưu trú (`< 30 ngày`)**.

---

## 1. Ràng buộc kỹ thuật được giữ nguyên

- **Backend & Catalog giữ nguyên:** `0` tệp sửa đổi dưới `backend/`, `frontend/src/data/proceduresCatalog.ts`, `mobile/src/core/legalKnowledgeBase.ts`. Toàn bộ định tuyến RAG, ngưỡng (`0.78 / 0.42`), `RagScopeRouter`, citation và HITL giữ nguyên theo đường cơ sở `M1`.
- **Truy vấn thô (`outboundQuery === raw`):** Lớp ngữ cảnh dùng chung ([shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts)) chỉ chọn cách trình bày sau quyết định (`resolvePostDecisionPresentation`), không viết lại truy vấn gửi về backend.
- **Cờ LLM & HTRAP-30:** `smartward.chat.llm-answer.enabled=false`. `HTRAP-30` tiếp tục tách ở task RAG riêng.
- **Ưu tiên an toàn (`Safety Precedence`):** Khi backend trả `permissionDenied: true` hoặc `injectionBlocked: true`, `isSafetyBlockedReply(reply)` chặn ngay ở đầu `resolveResidencyScenario` và `resolvePostDecisionPresentation`, trả `scenarioMatched: false` để Web/Mobile giữ nguyên lời từ chối của backend và ẩn chip tình huống.

---

## 2. Bảng nguồn pháp lý còn hiệu lực (Đối chiếu ngày `14/12/2026`)

> **Lưu ý hiệu lực biểu mẫu cư trú:** **Thông tư `116/2026/TT-BCA`** (ban hành `29/06/2026`, hiệu lực từ **`01/07/2026`**) đã **thay thế và bãi bỏ** các Thông tư `55/2021/TT-BCA`, `56/2021/TT-BCA`, `57/2021/TT-BCA`, `66/2023/TT-BCA` và Điều 1–2 Thông tư `53/2025/TT-BCA`. Do đó mô-đun chỉ dẫn chiếu văn bản đang có hiệu lực.

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `RES-LCT-2020-D27-28` | Luật Cư trú số `68/2020/QH14` | Còn hiệu lực | **Điều 27, Điều 28:** Thuê trọ từ **`30 ngày` trở lên** ngoài phạm vi cấp xã nơi thường trú phải **Đăng ký tạm trú** (`TTHC-CR-03`, mã DVCQG `1.116789` / `1.004194`) tại **Công an cấp xã**; tối đa **`02 năm`/lần**, giải quyết **`03 ngày làm việc`**. |
| `RES-LCT-2020-D30` | Luật Cư trú số `68/2020/QH14` | Còn hiệu lực | **Khoản 6 Điều 2, Điều 30:** Ở lại **dưới `30 ngày`** thực hiện **Thông báo lưu trú** (`TTHC-CR-06`, mã `2.001159`); trách nhiệm **chủ nhà trọ / đại diện cơ sở** khai qua VNeID mức 2 / Công an cấp xã **trước `23 giờ`** (đến sau `23 giờ` -> trước **`08 giờ` hôm sau**; chủ vắng mặt thì người ở tự thông báo); **miễn phí (`0đ`)**. |
| `RES-ND-154-2024-58-2026` | Nghị định `154/2024/NĐ-CP` (sửa đổi bởi Nghị định `58/2026/NĐ-CP`) | NĐ `154/2024` (`10/01/2025`); NĐ `58/2026` (`13/02/2026`) | **Điều 4 NĐ `58/2026/NĐ-CP` sửa Điểm a Khoản 3 Điều 5 NĐ `154/2024/NĐ-CP`:** Văn bản cho thuê, cho mượn, cho ở nhờ **không bắt buộc phải công chứng hoặc chứng thực**; ưu tiên dữ liệu điện tử; gia hạn tạm trú khi chủ sở hữu đồng ý không cần nộp lại giấy tờ chứng minh chỗ ở. |
| `RES-TT-116-2026-BCA` | Thông tư `116/2026/TT-BCA` của Bộ Công an | Hiệu lực từ `01/07/2026` | Hệ thống biểu mẫu `CT01`–`CT16`. **Giấy xác nhận thông tin về cư trú (`CT07`, `TTHC-CR-08`, mã `1.010041`)** có giá trị **`01 năm`** kể từ ngày cấp (hết sớm hơn nếu thông tin thay đổi); nộp trực tuyến qua VNeID/DVCQG hoặc tại **bất kỳ Công an cấp xã nào**; **miễn phí (`0đ`)**; giải quyết **không quá `1/2 ngày làm việc`** (tối đa **`03 ngày làm việc`** nếu xác minh). |
| `RES-TT-75-2022-BTC` | Thông tư `75/2022/TT-BTC` của Bộ Tài chính | Hiệu lực từ `05/02/2023` | Lệ phí đăng ký tạm trú / gia hạn tạm trú (cá nhân, hộ gia đình): **`15.000đ/lần`** (trực tiếp) / **`7.000đ/lần`** (trực tuyến); theo danh sách `10.000đ` / `5.000đ`; **miễn lệ phí** theo Điều 4 (trẻ em, người cao tuổi, người khuyết tật, người có công, hộ nghèo, xã biên giới/đảo/ĐBKK...). Chính sách miễn/giảm thêm trực tuyến tùy địa phương (HĐND cấp tỉnh). |

---

## 3. Phân nhánh xử lý theo mục đích giấy tờ & Câu hỏi làm rõ

| Điều kiện / Mục đích (`residencyPurpose`) | Nội dung trả lời điều kiện | `pendingQuestionSignal` & Gợi ý |
| :--- | :--- | :--- |
| **Mở đầu chưa rõ mục đích** (`null`) — ví dụ `"chủ trọ yêu cầu giấy tờ cư trú"` hoặc `"thuê trọ cần làm tạm trú hay xác nhận cư trú?"` | Phân biệt ngay **`CT07` (`1.010041`, chứng minh nơi cư trú hiện có, `0đ`, `1/2 ngày`, `01 năm`, không thay tạm trú)** vs **Đăng ký tạm trú (`CT01`, `1.116789`/`1.004194`, `>= 30 ngày`, hợp đồng thuê không cần công chứng)** vs **Thông báo lưu trú (`2.001159`, `< 30 ngày`, chủ trọ khai trước `23h`, `0đ`)**. | `RESIDENCY_DOC_PURPOSE` (đúng 01 câu hỏi làm rõ mục đích + 4 chip lựa chọn) |
| **`CONFIRM_CURRENT_RESIDENCE_CT07`** — Chủ trọ cần xác nhận nơi ở/nhân thân hiện tại | Hướng dẫn xin **`CT07` (`1.010041`)** tại bất kỳ Công an cấp xã nào hoặc VNeID/DVCQG, `0đ`, `1/2 ngày` (xác minh tối đa `03 ngày`), `01 năm`; nhắc xuất trình VNeID mức 2 và cảnh báo **`CT07` không thay thế đăng ký tạm trú** nếu thuê `>= 30 ngày`. | `null` |
| **`REGISTER_TEMP_RESIDENCE_30D_PLUS`** — Thuê ở từ `30 ngày` trở lên | Hướng dẫn **Đăng ký tạm trú (`CT01`, `1.116789`/`1.004194`)** tại **Công an cấp xã** / DVCQG / VNeID; văn bản thuê không cần công chứng (NĐ `58/2026`); giải quyết `03 ngày làm việc`, tối đa `02 năm`; lệ phí `15.000đ` trực tiếp / `7.000đ` trực tuyến (TT `75/2022`). | `null` |
| **`STAY_NOTICE_UNDER_30D`** — Ở tạm dưới `30 ngày` | Hướng dẫn **Thông báo lưu trú (`2.001159`, Điều 30 LCT 2020)**: không phải đăng ký tạm trú; chủ nhà trọ khai qua VNeID/Công an xã trước `23h` (`08h` hôm sau nếu đến sau `23h`); `0đ`. | `null` |
| **`LANDLORD_REFUSES_OR_NO_CONTRACT`** — Chủ trọ không ký / chưa có hợp đồng công chứng | Giải thích NĐ `58/2026` không buộc công chứng; không dùng `CT07` thay tạm trú; hướng dẫn liên hệ **Công an cấp xã** địa bàn nếu chủ trọ vẫn từ chối ký/xác nhận VNeID. | `null` |

---

## 4. Kết quả kiểm thử thực tế (Sau lần sửa mã cuối cùng)

### 4.1 Đồng bộ mã nguồn dùng chung (Byte-for-Byte SHA-256)
- `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts`, `mobile/src/core/chatContextFrame.ts`:
  - `SHA-256`: `AB66EDF7D7CCC67AA58C5262E80D332792745056E5C7C6FBCCDB024CD4F1EA2F` (khớp 3/3 bản)
- `shared/civilStatusScenarios.ts`, `frontend/src/utils/civilStatusScenarios.ts`, `mobile/src/core/civilStatusScenarios.ts`:
  - `SHA-256`: `90528F1ACA4386E0E02A5C3F2A0928DB7B69C9A8BB0D537F0E97C19D6BC7AE14` (khớp 3/3 bản)
- `shared/residencyScenarios.ts`, `frontend/src/utils/residencyScenarios.ts`, `mobile/src/core/residencyScenarios.ts`:
  - `SHA-256`: `2077697C6B1AD8640E679786370EAE01381C7411E35F3C6C0DE08BB5805954A2` (khớp 3/3 bản)
- `node scripts/sync-shared-catalogs.mjs --check`: **PASS** (`40/40` thủ tục Web ↔ Mobile khớp, catalog giữ nguyên không sửa).

### 4.2 Web Unit Tests & Production Build
- `chatContextFrame.test.ts`: **6/6 PASS** (`0` failed)
- `lostBirthScenario.test.ts`: **4/4 PASS** (`0` failed)
- `civilStatusScenarios.test.ts`: **4/4 PASS** (`0` failed)
- `residencyScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `chatDisplayContract.test.ts`: **15/15 PASS** (`0` failed)
- `npm run build` (`tsc -b && vite build`): **PASS** (`0` lỗi TypeScript, build hoàn tất trong `6.58s`).

### 4.3 Mobile Typecheck & Vitest
- `npx tsc --noEmit`: **0 lỗi**
- `npx vitest run`: **24/24 tệp, 163/163 bài kiểm thử PASS** (`residencyScenarios.test.ts` **2/2**, `civilStatusScenarios.test.ts` **3/3**, `chatContextFrame.test.ts` **6/6**, `lostBirthScenario.test.ts` **3/3**, `chatDisplayContract.test.ts` **8/8** và toàn bộ bộ hồi quy Mobile).

### 4.4 Web Playwright E2E — Offline & Live Docker API cô lập (`http://127.0.0.1:18094`)
Môi trường Live API cô lập (`smartward-m2-pg`, `smartward-m2-redis`, `smartward-m2-app`, `SPRING_PROFILES_ACTIVE=dev`, `SIDECAR_ENABLED=true`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`; `/api/v1/health`: `UP`, `activeModel=bkai_pho_bert_ft_v1`, `syncComplete=true`, `syncedChunks=101`, `failedChunks=0`):

| Kịch bản Playwright | Offline | Live API `18094` | Nội dung đã xác minh |
| :--- | :---: | :---: | :--- |
| `scripts/test_residency_scenarios_e2e.mjs` | **6/6 PASS** | **6/6 PASS** | (1) Mở đầu `"chủ trọ yêu cầu giấy tờ cư trú"` -> `"chủ trọ cần giấy xác nhận cư trú (CT07)"` (`1.010041`, TT `116/2026`, `01 năm`, không thay tạm trú); (2) `>= 30 ngày` (`Công an cấp xã`, NĐ `58/2026` không bắt buộc công chứng, TT `75/2022` `15.000đ`/`7.000đ`); (3) `< 30 ngày` (Thông báo lưu trú `2.001159`, trước `23h`, `0đ`); (4) `"chủ trọ không ký cho đăng ký tạm trú"`; (5) `permissionDenied` giữ nguyên từ chối và ẩn chip; (6) Đối chứng `"đăng ký tạm trú mất bao lâu"` không kích hoạt kịch bản chủ trọ. |
| `scripts/test_civil_status_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên hồi quy Trích lục, Kết hôn, Khai tử (`b5185e0`). |
| `scripts/test_lost_birth_scenario_e2e.mjs` | **12/12 PASS** | **12/12 PASS** | Giữ nguyên hồi quy Mất giấy khai sinh (`1ed51f9`). |
| `scripts/test_context_frame_e2e.mjs` | **4/4 PASS** | **4/4 PASS** | Giữ nguyên hồi quy M2-01 (`outboundQuery === raw`, reset trong lúc chờ phản hồi). |
| `scripts/test_weather_local_e2e.mjs` | **3/3 PASS** | *(n/a)* | Giữ nguyên thời tiết cục bộ & giờ UBND. |

### 4.5 Trạng thái Docker sau dọn dẹp
- Sau `docker rm -f smartward-m2-app smartward-m2-pg smartward-m2-redis`: 6 container lõi (`smartward-frontend`, `smartward-backend`, `smartward-redis`, `smartward-minio`, `smartward-postgres`, `smartward-ai-sidecar`) đều `Up (healthy)`, tổng RAM thực tế ~`779,1 MiB <= 2048 MiB`.

---

## 5. Phần chưa xác minh tại địa bàn & Mục đang mở

1. **Chính sách miễn/giảm thêm lệ phí trực tuyến theo Nghị quyết HĐND từng tỉnh/thành phố:** Thông tư `75/2022/TT-BTC` quy định khung `15.000đ` / `7.000đ`, nhưng một số địa phương áp dụng giảm về `0đ` hoặc mức ưu đãi riêng cho dịch vụ công trực tuyến — **chưa xác minh cho từng tỉnh**, hiện hướng dẫn công dân kiểm tra trên Cổng DVC địa phương / Công an cấp xã tiếp nhận.
2. **Đồng bộ mã trong catalog:** `TTHC-HT-13` trong catalog vẫn giữ `1.000874` (ngoài phạm vi bản vá này, tách task riêng).
3. **Nghiệm thu Mobile trên thiết bị vật lý (M4):** Đợt này mới xác minh trên Vitest/TypeScript (`163/163`), chưa kiểm thử trên điện thoại thật.
4. **Phạm vi tiếp theo:** Các tình huống Cư trú khác (như nhập hộ/xóa đăng ký thường trú), Chứng thực, Bảo trợ xã hội; M3 Gemini (đang tắt cờ); và `HTRAP-30` (task RAG riêng).
