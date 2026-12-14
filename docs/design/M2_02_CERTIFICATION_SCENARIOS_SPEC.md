# Đặc tả M2-02 — Nhóm Chứng thực: Phân biệt sao y bản chính & chứng thực chữ ký

**Ngày:** 14/12/2026  
**Nhánh:** `feature/chat-scenario-certification` (tạo từ `50c9ed0`, worktree `e:\SmartWardAI-m2-scenarios`)  
**Phạm vi:** Mở rộng **M2-02** sang **Nhóm Chứng thực** (`CERTIFICATION_DOC_SITUATION`) trên **Web** và **Mobile**, bắt đầu từ tình huống **`"Mình chỉ có bản photocopy, đi chứng thực được không?"`**, phân biệt rõ **Chứng thực bản sao từ bản chính** (`TTHC-CT-01`) với **Chứng thực chữ ký** (`TTHC-CT-02`), trả lời theo giấy tờ người dân đang có và hỏi đúng 1 câu làm rõ nếu thiếu dữ kiện.

---

## 1. Ràng buộc kỹ thuật được giữ nguyên

- **Backend & Catalog giữ nguyên:** `0` tệp sửa đổi dưới `backend/`, `frontend/src/data/proceduresCatalog.ts`, `mobile/src/core/legalKnowledgeBase.ts`. Toàn bộ định tuyến RAG, ngưỡng (`0.78 / 0.42`), `RagScopeRouter`, citation và HITL giữ nguyên theo đường cơ sở `M1`.
- **Truy vấn thô (`outboundQuery === raw`):** Lớp ngữ cảnh dùng chung ([shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts)) chỉ chọn cách trình bày sau quyết định (`resolvePostDecisionPresentation`), không viết lại truy vấn gửi về backend.
- **Cờ LLM & HTRAP-30:** `smartward.chat.llm-answer.enabled=false`. `HTRAP-30` tiếp tục tách ở task RAG riêng.
- **Ưu tiên an toàn (`Safety Precedence`):** Khi backend trả `permissionDenied: true` hoặc `injectionBlocked: true`, `isSafetyBlockedReply(reply)` chặn ngay ở đầu `resolveCertificationScenario` và `resolvePostDecisionPresentation`, trả `scenarioMatched: false` để Web/Mobile giữ nguyên lời từ chối của backend và ẩn chip tình huống.

---

## 2. Bảng nguồn pháp lý còn hiệu lực (Đối chiếu ngày `14/12/2026`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `CERT-ND-23-2015-280-2025-COPY` | Nghị định `23/2015/NĐ-CP` (sửa đổi bởi Nghị định `07/2025/NĐ-CP` và Nghị định `280/2025/NĐ-CP`) | NĐ `07/2025` (`09/01/2025`); NĐ `280/2025` (`01/11/2025`) | **Điều 7, Điều 20, Điều 22:** Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã DVCQG `1.001606` giấy / `2.000815` bản sao điện tử từ bản chính). Bắt buộc xuất trình **bản chính** đối chiếu (bản photocopy/ảnh chụp/bản sao cũ không chứng thực bản sao được); 6 trường hợp từ chối theo Điều 22 (tẩy xóa, hư hỏng/cũ nát, dấu mật, trái pháp luật, giấy tờ nước ngoài chưa hợp pháp hóa lãnh sự trừ diện miễn, giấy tờ cá nhân tự lập không có xác nhận/đóng dấu cơ quan). Thẩm quyền cấp xã thuộc **Chủ tịch UBND cấp xã** (hoặc người được ủy quyền/phân công tại TTPVHCC cấp xã) và **tổ chức hành nghề công chứng**. Giải quyết **trong ngày**, nhận **sau `15 giờ`** -> trả kết quả **ngày làm việc tiếp theo**. Theo NĐ `280/2025`, cơ quan tiếp nhận không yêu cầu bản sao chứng thực giấy nếu đã có bản điện tử hợp pháp / tích hợp trên `VNeID`. |
| `CERT-ND-23-2015-280-2025-SIG` | Nghị định `23/2015/NĐ-CP` (sửa đổi bởi Nghị định `280/2025/NĐ-CP`) | Còn hiệu lực (NĐ `280/2025` hiệu lực `01/11/2025`) | **Điều 7, Điều 23, Điều 24, Điều 25:** **Chứng thực chữ ký (`TTHC-CT-02`, mã DVCQG `1.001590`)** áp dụng cho giấy tờ, văn bản cá nhân tự lập (đơn, cam kết, tờ khai, giấy ủy quyền không thù lao/không bồi hoàn/không chuyển tài sản hay bất động sản); xuất trình CCCD/Hộ chiếu/VNeID còn hạn và **ký trước mặt cán bộ**; chỉ xác thực chữ ký, **không** dùng cho hợp đồng, giao dịch mua bán/chuyển nhượng tài sản (**Khoản 4 Điều 25**). Giải quyết trong ngày (nhận **sau `15 giờ`** -> trả ngày làm việc tiếp theo). |
| `CERT-TT-226-2016-BTC` | Thông tư `226/2016/TT-BTC` của Bộ Tài chính | Còn hiệu lực năm 2025–2026 | **Điều 4:** Chứng thực bản sao từ bản chính **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa **`200.000đ/bản`** theo số trang bản chính). Chứng thực chữ ký **`10.000đ/trường hợp`** (1 hoặc nhiều chữ ký trên cùng 1 giấy tờ). |

---

## 3. Phân nhánh xử lý theo giấy tờ đang có & Câu hỏi làm rõ

| Trạng thái giấy tờ (`certificationDocState`) | Nội dung trả lời điều kiện | `pendingQuestionSignal` & Gợi ý |
| :--- | :--- | :--- |
| **`PHOTOCOPY_OR_PHOTO_ONLY`** — `"Mình chỉ có bản photocopy, đi chứng thực được không?"` | Khẳng định **KHÔNG thể chứng thực bản sao từ bản chính** nếu chỉ có bản photo/ảnh chụp/bản sao cũ (Điều 20 NĐ `23/2015`); phân biệt rõ `TTHC-CT-01` (`1.001606`/`2.000815`, `2.000đ/1.000đ`) vs `TTHC-CT-02` (`1.001590`, `10.000đ/trường hợp`, không dùng sao y bản photo); gợi ý lấy bản chính, xin bản sao từ sổ gốc, hoặc kiểm tra bản điện tử/`VNeID` (NĐ `280/2025`). | `CERTIFICATION_DOC_STATE` (1 câu hỏi xác định loại giấy/tình trạng bản chính + 4 chip gợi ý) |
| **`SELF_WRITTEN_FOR_SIGNATURE`** — Văn bản cá nhân tự viết cần ký xác nhận | Hướng dẫn **Chứng thực chữ ký (`TTHC-CT-02`, `1.001590`, Điều 23–25)**: mang CCCD/VNeID + văn bản **chưa ký sẵn** để ký trước mặt cán bộ tại Chủ tịch UBND cấp xã / TTPVHCC bất kỳ hoặc tổ chức hành nghề công chứng; `10.000đ/trường hợp`; giải quyết trong ngày (sau `15 giờ` -> ngày làm việc tiếp theo); không dùng cho hợp đồng chuyển nhượng tài sản. | `null` |
| **`HAS_ORIGINAL_VALID`** — Có thể lấy bản chính hợp lệ | Hướng dẫn **Chứng thực bản sao từ bản chính (`TTHC-CT-01`, `1.001606` giấy hoặc `2.000815` điện tử)**: `2.000đ/trang` (trang 1–2), `1.000đ/trang` từ trang 3 (tối đa `200.000đ/bản`), trong ngày (sau `15 giờ` -> ngày làm việc tiếp theo). | `null` |
| **`ORIGINAL_DAMAGED_OR_ALTERED`** — Bản chính bị rách/mờ hoặc tẩy xóa | Dẫn Khoản 1–2 Điều 22 NĐ `23/2015` (không chứng thực bản sao khi tẩy xóa, rách nát không rõ nội dung) và hướng dẫn xin cấp lại / cấp bản sao từ sổ gốc tại cơ quan đã cấp (hoặc trích lục/đăng ký lại nếu là giấy hộ tịch cũ). | `null` |
| **`FOREIGN_DOCUMENT`** — Giấy tờ do cơ quan nước ngoài cấp | Dẫn Khoản 5 Điều 22 NĐ `23/2015`: bản chính phải được **hợp pháp hóa lãnh sự** (trừ trường hợp miễn theo điều ước quốc tế / có đi có lại — kiểm tra cụ thể tại bộ phận Tư pháp / cơ quan ngoại giao). | `null` |
| **`CONTRACT_OR_TRANSACTION`** — Hợp đồng mua bán nhà/đất, di chúc | Dẫn Khoản 4 Điều 25 NĐ `23/2015`: **KHÔNG dùng chứng thực chữ ký** (ngoại lệ Điều 24 chỉ cho giấy ủy quyền không thù lao, không bồi hoàn, không chuyển tài sản/BĐS) -> hướng dẫn **Chứng thực hợp đồng, giao dịch** tại UBND cấp xã hoặc **Công chứng**. | `null` |
| **Mở đầu so sánh chung (`undefined`)** | Phân biệt ngắn gọn `TTHC-CT-01` vs `TTHC-CT-02`, mức phí TT `226/2016/TT-BTC`, thời hạn Điều 7 (`15 giờ`), và hỏi tình trạng giấy tờ hiện có. | `CERTIFICATION_DOC_STATE` |

---

## 4. Kết quả kiểm thử thực tế (Sau lần sửa mã cuối cùng)

### 4.1 Đồng bộ mã nguồn dùng chung (Byte-for-Byte SHA-256)
- `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts`, `mobile/src/core/chatContextFrame.ts`:
  - `SHA-256`: `E547B47B69CB875F3300CC2914B3EB36B41D93B2AF583DC028FE87FF13E54D5A` (khớp 3/3 bản)
- `shared/civilStatusScenarios.ts`, `frontend/src/utils/civilStatusScenarios.ts`, `mobile/src/core/civilStatusScenarios.ts`:
  - `SHA-256`: `90528F1ACA4386E0E02A5C3F2A0928DB7B69C9A8BB0D537F0E97C19D6BC7AE14` (khớp 3/3 bản)
- `shared/residencyScenarios.ts`, `frontend/src/utils/residencyScenarios.ts`, `mobile/src/core/residencyScenarios.ts`:
  - `SHA-256`: `3E88A952B676E54BFCE53202C1CCB8E6B40FD1D4757EB6377027A59BC201D025` (khớp 3/3 bản)
- `shared/certificationScenarios.ts`, `frontend/src/utils/certificationScenarios.ts`, `mobile/src/core/certificationScenarios.ts`:
  - `SHA-256`: `C5569B33323CCE6247E094290B2974ADFE0DB8AED91D220F8F554BD17C43EEB5` (khớp 3/3 bản)
- `node scripts/sync-shared-catalogs.mjs --check`: **PASS** (`40/40` thủ tục Web ↔ Mobile khớp, catalog giữ nguyên không sửa).

### 4.2 Web Unit Tests & Production Build
- `chatContextFrame.test.ts`: **6/6 PASS** (`0` failed)
- `lostBirthScenario.test.ts`: **4/4 PASS** (`0` failed)
- `civilStatusScenarios.test.ts`: **4/4 PASS** (`0` failed)
- `residencyScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `certificationScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `chatDisplayContract.test.ts`: **15/15 PASS** (`0` failed)
- `npm run build` (`tsc -b && vite build`): **PASS** (`0` lỗi TypeScript, build hoàn tất trong `6.51s`).

### 4.3 Mobile Typecheck & Vitest
- `npx tsc --noEmit`: **0 lỗi**
- `npx vitest run`: **25/25 tệp, 165/165 bài kiểm thử PASS** (`certificationScenarios.test.ts` **2/2**, `residencyScenarios.test.ts` **2/2**, `civilStatusScenarios.test.ts` **3/3**, `chatContextFrame.test.ts` **6/6**, `lostBirthScenario.test.ts` **3/3**, `chatDisplayContract.test.ts` **8/8** và toàn bộ bộ hồi quy Mobile).

### 4.4 Web Playwright E2E — Offline & Live Docker API cô lập (`http://127.0.0.1:18094`)
Môi trường Live API cô lập (`smartward-m2-pg`, `smartward-m2-redis`, `smartward-m2-app`, `SPRING_PROFILES_ACTIVE=dev`, `SIDECAR_ENABLED=true`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`; `/api/v1/health`: `UP`, `activeModel=bkai_pho_bert_ft_v1`, `syncComplete=true`, `syncedChunks=101`, `failedChunks=0`):

| Kịch bản Playwright | Offline | Live API `18094` | Nội dung đã xác minh |
| :--- | :---: | :---: | :--- |
| `scripts/test_certification_scenarios_e2e.mjs` | **7/7 PASS** | **7/7 PASS** | (1) `"Mình chỉ có bản photocopy, đi chứng thực được không?"` -> từ chối sao y bản photo, phân biệt `CT-01`/`CT-02`, hỏi tiếp -> `"Văn bản mình tự viết cần ký xác nhận"` (`1.001590`, `10.000đ`, sau `15 giờ`); (2) -> `"Mình có thể lấy bản chính hợp lệ"` (`1.001606`, `2.000815`, `2.000đ/trang`); (3) -> `"Bản chính bị rách/mờ hoặc tẩy xóa"` (Đ22, bản sao từ sổ gốc); (4) Giấy tờ nước ngoài (K5 Đ22 hợp pháp hóa lãnh sự); (5) Hợp đồng mua bán nhà (K4 Đ25 từ chối chứng thực chữ ký); (6) `permissionDenied` giữ nguyên từ chối và ẩn chip; (7) Đối chứng `"Chứng thực sao y bản chính tại UBND xã mất bao nhiêu tiền và bao lâu?"`. |
| `scripts/test_residency_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên toàn bộ nhóm Cư trú & 2 ca đối chứng (`50c9ed0`). |
| `scripts/test_civil_status_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên nhóm Trích lục, Kết hôn, Khai tử (`b5185e0`). |
| `scripts/test_lost_birth_scenario_e2e.mjs` | **12/12 PASS** | **12/12 PASS** | Giữ nguyên nhóm Mất giấy khai sinh (`1ed51f9`). |
| `scripts/test_context_frame_e2e.mjs` | **4/4 PASS** | **4/4 PASS** | Giữ nguyên khung ngữ cảnh M2-01 (`outboundQuery === raw`). |
| `scripts/test_weather_local_e2e.mjs` | **3/3 PASS** | *(n/a)* | Giữ nguyên thời tiết cục bộ & giờ UBND. |

### 4.5 Trạng thái Docker sau dọn dẹp
- Sau `docker rm -f smartward-m2-app smartward-m2-pg smartward-m2-redis`: 6 container lõi (`smartward-frontend`, `smartward-backend`, `smartward-redis`, `smartward-minio`, `smartward-postgres`, `smartward-ai-sidecar`) đều `Up (healthy)`, tổng RAM thực tế ~`781,2 MiB <= 2048 MiB`.

---

## 5. Phần chưa xác minh tại địa bàn & Mục đang mở

1. **Danh mục quốc gia/loại giấy tờ được miễn hợp pháp hóa lãnh sự theo từng điều ước quốc tế:** Hướng dẫn cụ thể kiểm tra theo quốc gia cấp và văn bản tại bộ phận Tư pháp / cơ quan ngoại giao trước khi nộp.
2. **Mục đang mở từ các lượt trước:** Chính sách miễn/giảm lệ phí dịch vụ công trực tuyến theo từng địa phương, đồng bộ mã `TTHC-HT-13` trong catalog, kiểm thử Mobile trên thiết bị vật lý (**M4**), nhóm Bảo trợ xã hội trong M2-02, M3 Gemini và `HTRAP-30`.
