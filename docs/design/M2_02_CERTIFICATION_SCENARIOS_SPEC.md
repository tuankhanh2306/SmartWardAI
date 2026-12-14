# Đặc tả M2-02 — Nhóm Chứng thực: Phân biệt sao y bản chính & chứng thực chữ ký

**Ngày:** 14/12/2026  
**Nhánh:** `feature/chat-scenario-certification` (worktree `e:\SmartWardAI-m2-scenarios`)  
**Phạm vi:** Mở rộng **M2-02** sang **Nhóm Chứng thực** (`CERTIFICATION_DOC_SITUATION`) trên **Web** và **Mobile**, bắt đầu từ tình huống **`"Mình chỉ có bản photocopy, đi chứng thực được không?"`**, phân biệt rõ **Chứng thực bản sao từ bản chính** (`TTHC-CT-01`, mã An Giang `2.000815`) với **Chứng thực chữ ký** (`TTHC-CT-02`, mã cấp xã An Giang `2.000884`), phân biệt trường hợp chỉ có bản photo thuần túy với trường hợp giấy đã tích hợp trên `VNeID` hoặc khai thác được từ CSDL (**Khoản 8 & Khoản 9 Điều 9 NĐ `23/2015/NĐ-CP`**, bổ sung bởi **NĐ `280/2025/NĐ-CP`**), rà mốc trả kết quả sau `15 giờ` tại An Giang, trả lời theo giấy tờ người dân đang có và hỏi đúng 1 câu làm rõ nếu thiếu dữ kiện.

---

## 1. Ràng buộc kỹ thuật được giữ nguyên

- **Backend & Catalog giữ nguyên:** `0` tệp sửa đổi dưới `backend/`, `frontend/src/data/proceduresCatalog.ts`, `mobile/src/core/legalKnowledgeBase.ts` kể từ `50c9ed0` / `53c7091`. Toàn bộ định tuyến RAG, ngưỡng (`0.78 / 0.42`), `RagScopeRouter`, citation và HITL giữ nguyên theo đường cơ sở `M1`.
- **Truy vấn thô (`outboundQuery === raw`):** Lớp ngữ cảnh dùng chung ([shared/chatContextFrame.ts](file:///e:/SmartWardAI-m2-scenarios/shared/chatContextFrame.ts)) chỉ chọn cách trình bày sau quyết định (`resolvePostDecisionPresentation`), không viết lại truy vấn gửi về backend.
- **Cờ LLM & HTRAP-30:** `smartward.chat.llm-answer.enabled=false`. `HTRAP-30` tiếp tục tách ở task RAG riêng.
- **Ưu tiên an toàn (`Safety Precedence`):** Khi backend trả `permissionDenied: true` hoặc `injectionBlocked: true`, `isSafetyBlockedReply(reply)` chặn ngay ở đầu `resolveCertificationScenario` và `resolvePostDecisionPresentation`, trả `scenarioMatched: false` để Web/Mobile giữ nguyên lời từ chối của backend và ẩn chip tình huống (áp dụng cho cả câu `PHOTOCOPY_WITH_VNEID_OR_DB`).

---

## 2. Bảng nguồn pháp lý còn hiệu lực (Đối chiếu ngày `14/12/2026`)

| Mã nguồn | Văn bản / Nguồn chính thức | Hiệu lực | Điều khoản / Phạm vi áp dụng |
| :--- | :--- | :--- | :--- |
| `CERT-ND-23-2015-280-2025-COPY` | [Nghị định `280/2025/NĐ-CP` sửa đổi, bổ sung Nghị định `23/2015/NĐ-CP`](https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/10/280-cp.signed.pdf#page=4) (cùng NĐ `07/2025/NĐ-CP`) | NĐ `07/2025` (`09/01/2025`); NĐ `280/2025` (`01/11/2025`) | **Điều 7, Khoản 8 & Khoản 9 Điều 9 (Khoản 4 Điều 1 NĐ `280/2025`), Điều 20, Điều 21, Điều 22:** Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã công bố chung tại An Giang **`2.000815`**). Bỏ cách tách chưa xác minh `1.001606` giấy / `2.000815` điện tử. Nếu chỉ có bản photocopy **và** cơ quan chứng thực không có nguồn hợp lệ để đối chiếu -> **không** chứng thực bản sao được (Điều 20). Theo **Khoản 8 Điều 9**, không yêu cầu nộp, xuất trình bản chính hoặc bản sao giấy tờ đã tích hợp trên **`VNeID`** khi đã xuất trình thông tin tương ứng từ `VNeID`; theo **Khoản 9 Điều 9**, khi đề nghị và cán bộ khai thác được từ **CSDLQG về dân cư / CSDL khác** theo quy định thì cán bộ khai thác và không yêu cầu xuất trình bản chính, bản sao từ sổ gốc hoặc bản sao có chứng thực đối với phần thông tin đã khai thác. **Thời hạn giải quyết (Điều 7, Điều 21 & công bố An Giang):** giải quyết **trong ngày** tiếp nhận; nếu nhận yêu cầu **sau `15 giờ`** -> trả kết quả trong **ngày làm việc tiếp theo**; trường hợp chứng thực số lượng nhiều, bản chính nhiều trang hoặc phức tạp có thể kéo dài **không quá `02 ngày làm việc`** (hoặc lâu hơn theo thỏa thuận bằng văn bản) và có **phiếu hẹn**. |
| `CERT-ND-23-2015-280-2025-SIG` | [Danh mục TTHC TTPVHCC Phú Quốc, An Giang](https://phuquoc.angiang.gov.vn/sites/default/files/2026/11/filedinhkembaiviet/phu-luc.pdf#page=3) · NĐ `23/2015/NĐ-CP` & `280/2025/NĐ-CP` | Còn hiệu lực (NĐ `280/2025` hiệu lực `01/11/2025`) | **Điều 7, Khoản 8 & 9 Điều 9, Điều 23, Điều 24, Điều 25:** **Chứng thực chữ ký (`TTHC-CT-02`, mã cấp xã tại An Giang `2.000884`)** áp dụng cho văn bản cá nhân tự lập (đơn, cam kết, tờ khai, giấy ủy quyền không thù lao/không bồi hoàn/không chuyển tài sản hay BĐS); xuất trình CCCD/Hộ chiếu/thông tin định danh `VNeID` còn hạn và **ký trước mặt cán bộ**; **không** dùng cho hợp đồng giao dịch tài sản (**Khoản 4 Điều 25**). Giải quyết trong ngày; nhận **sau `15 giờ`** -> trả trong **ngày làm việc tiếp theo**. |
| `CERT-TT-226-2016-BTC` | Thông tư `226/2016/TT-BTC` của Bộ Tài chính | Còn hiệu lực năm 2025–2026 | **Điều 4:** Chứng thực bản sao từ bản chính **`2.000đ/trang`** (trang 1–2), **`1.000đ/trang`** từ trang 3 (tối đa **`200.000đ/bản`** theo số trang bản chính). Chứng thực chữ ký **`10.000đ/trường hợp`** (1 hoặc nhiều chữ ký trên cùng 1 giấy tờ). |
| `CERT-ANGIANG-TTHC-LIST` | [Phụ lục TTHC TTPVHCC Phú Quốc, An Giang](https://phuquoc.angiang.gov.vn/sites/default/files/2026/11/filedinhkembaiviet/phu-luc.pdf#page=3) · Đối chiếu [Danh mục Bộ Ngoại giao](https://files.thuvienphapluat.vn/uploads/FilePDFUpload/703909.pdf#page=11) | Niêm yết hiện hành năm 2026 | Xác nhận 02 mã cấp xã tại An Giang là **`2.000815`** (Chứng thực bản sao từ bản chính) và **`2.000884`** (Chứng thực chữ ký). Mã `1.001590` thuộc thủ tục chứng thực chữ ký tại cơ quan đại diện Việt Nam ở nước ngoài (Bộ Ngoại giao), không áp dụng cho cấp xã. |

---

## 3. Phân nhánh xử lý theo giấy tờ đang có & Câu hỏi làm rõ

| Trạng thái giấy tờ (`certificationDocState`) | Nội dung trả lời điều kiện | `pendingQuestionSignal` & Gợi ý |
| :--- | :--- | :--- |
| **`PHOTOCOPY_WITH_VNEID_OR_DB`** *(mới)* — `"mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID"` | Dẫn **Khoản 8 & Khoản 9 Điều 9 NĐ `23/2015/NĐ-CP`** (bổ sung bởi **Khoản 4 Điều 1 NĐ `280/2025/NĐ-CP`**): **không yêu cầu nộp/xuất trình lại bản chính hoặc bản sao giấy** khi đã xuất trình thông tin tương ứng từ **`VNeID`** (K8) hoặc khi đề nghị và người thực hiện chứng thực khai thác được từ **CSDLQG về dân cư / CSDL khác** (K9). Nêu giới hạn thực tế nếu dữ liệu `VNeID` chưa đủ hoặc hệ thống chưa khai thác được thì mới cần bản chính/bản sao từ sổ gốc; giữ mã `2.000815`, mức phí TT `226/2016` và thời hạn trong ngày (sau `15 giờ` -> ngày làm việc tiếp theo; nhiều trang/phức tạp không quá `02 ngày làm việc` kèm phiếu hẹn). | `null` (3 chip tiếp theo) |
| **`PHOTOCOPY_OR_PHOTO_ONLY`** — `"Mình chỉ có bản photocopy, đi chứng thực được không?"` | Phân biệt rõ: nếu chỉ có bản photo **và không có nguồn đối chiếu hợp lệ** (chưa xuất trình trên `VNeID` và chưa khai thác được từ CSDL) -> **KHÔNG thể chứng thực bản sao từ bản chính** (Điều 20); đồng thời dẫn ngoại lệ **Khoản 8 & 9 Điều 9 (NĐ `280/2025`)**. Phân biệt `TTHC-CT-01` (`2.000815`) vs `TTHC-CT-02` (`2.000884`). Không còn câu khẳng định cứng `"bắt buộc mang bản chính"` bỏ sót ngoại lệ VNeID/CSDL. | `CERTIFICATION_DOC_STATE` (1 câu hỏi + 4 chip gồm tùy chọn VNeID) |
| **`SELF_WRITTEN_FOR_SIGNATURE`** — Văn bản cá nhân tự viết cần ký xác nhận | Hướng dẫn **Chứng thực chữ ký (`TTHC-CT-02`, mã `2.000884`, Điều 23–25)**: mang CCCD/Hộ chiếu/thông tin `VNeID` + văn bản **chưa ký sẵn** để ký trước mặt cán bộ tại Chủ tịch UBND cấp xã / TTPVHCC bất kỳ hoặc tổ chức hành nghề công chứng; `10.000đ/trường hợp`; giải quyết trong ngày (sau `15 giờ` -> ngày làm việc tiếp theo); không dùng cho hợp đồng chuyển nhượng tài sản. | `null` |
| **`HAS_ORIGINAL_VALID`** — Có thể lấy bản chính hợp lệ | Hướng dẫn **Chứng thực bản sao từ bản chính (`TTHC-CT-01`, mã `2.000815`)**: `2.000đ/trang` (trang 1–2), `1.000đ/trang` từ trang 3 (tối đa `200.000đ/bản`), giải quyết trong ngày (nhận **sau `15 giờ`** -> **ngày làm việc tiếp theo**; trường hợp số lượng nhiều/nhiều trang/phức tạp kéo dài **không quá `02 ngày làm việc`** hoặc theo thỏa thuận bằng văn bản và có **phiếu hẹn**). Nhắc ngoại lệ Khoản 8–9 Điều 9. | `null` |
| **`ORIGINAL_DAMAGED_OR_ALTERED`** — Bản chính bị rách/mờ hoặc tẩy xóa | Dẫn Khoản 1–2 Điều 22 NĐ `23/2015` (không chứng thực bản sao khi tẩy xóa, rách nát không rõ nội dung) và hướng dẫn xin cấp lại / cấp bản sao từ sổ gốc tại cơ quan đã cấp (hoặc trích lục/đăng ký lại nếu là giấy hộ tịch cũ; hoặc kiểm tra thông tin trên `VNeID`/CSDL theo K8–9 Đ9). | `null` |
| **`FOREIGN_DOCUMENT`** — Giấy tờ do cơ quan nước ngoài cấp | Dẫn Khoản 5 Điều 22 NĐ `23/2015`: bản chính phải được **hợp pháp hóa lãnh sự** (trừ trường hợp miễn theo điều ước quốc tế / có đi có lại — kiểm tra cụ thể tại bộ phận Tư pháp / cơ quan ngoại giao); mã `TTHC-CT-01` là `2.000815`. | `null` |
| **`CONTRACT_OR_TRANSACTION`** — Hợp đồng mua bán nhà/đất, di chúc | Dẫn Khoản 4 Điều 25 NĐ `23/2015`: **KHÔNG dùng chứng thực chữ ký (`2.000884`)** (ngoại lệ Điều 24 chỉ cho giấy ủy quyền không thù lao, không bồi hoàn, không chuyển tài sản/BĐS) -> hướng dẫn **Chứng thực hợp đồng, giao dịch** tại UBND cấp xã hoặc **Công chứng**. | `null` |
| **Mở đầu so sánh chung (`undefined`)** | Phân biệt `TTHC-CT-01` (`2.000815`) vs `TTHC-CT-02` (`2.000884`), ngoại lệ `VNeID`/CSDL theo Khoản 8 & 9 Điều 9 NĐ `280/2025`, mức phí TT `226/2016/TT-BTC`, thời hạn sau `15 giờ` & trần `02 ngày làm việc` kèm phiếu hẹn, và hỏi tình trạng giấy tờ hiện có. | `CERTIFICATION_DOC_STATE` |

---

## 4. Kết quả kiểm thử thực tế (Sau lần sửa mã cuối cùng)

### 4.1 Đồng bộ mã nguồn dùng chung (Byte-for-Byte SHA-256) & Kiểm tra sạch mã cũ
- `Select-String -Path shared/certificationScenarios.ts,shared/chatContextFrame.ts -Pattern '1\.001590|1\.001606'`: **`0` dòng khớp**.
- `shared/chatContextFrame.ts`, `frontend/src/utils/chatContextFrame.ts`, `mobile/src/core/chatContextFrame.ts`:
  - `SHA-256`: `C9EB4031F5EB54267EECA84912159372663566A889E0B67A3B85CBD10E6AB10D` (khớp 3/3 bản)
- `shared/civilStatusScenarios.ts`, `frontend/src/utils/civilStatusScenarios.ts`, `mobile/src/core/civilStatusScenarios.ts`:
  - `SHA-256`: `90528F1ACA4386E0E02A5C3F2A0928DB7B69C9A8BB0D537F0E97C19D6BC7AE14` (khớp 3/3 bản)
- `shared/residencyScenarios.ts`, `frontend/src/utils/residencyScenarios.ts`, `mobile/src/core/residencyScenarios.ts`:
  - `SHA-256`: `3E88A952B676E54BFCE53202C1CCB8E6B40FD1D4757EB6377027A59BC201D025` (khớp 3/3 bản)
- `shared/certificationScenarios.ts`, `frontend/src/utils/certificationScenarios.ts`, `mobile/src/core/certificationScenarios.ts`:
  - `SHA-256`: `9889DCA25645BCC48EE4D44CE9A4A952D51745580CED7B3ED73702540514F969` (khớp 3/3 bản)
- `node scripts/sync-shared-catalogs.mjs --check`: **PASS** (`40/40` thủ tục Web ↔ Mobile khớp, catalog giữ nguyên không sửa).
- `git diff --name-only 53c7091 -- backend/ frontend/src/data/proceduresCatalog.ts mobile/src/core/legalKnowledgeBase.ts`: **0 tệp**.

### 4.2 Web Unit Tests & Production Build
- `chatContextFrame.test.ts`: **6/6 PASS** (`0` failed)
- `lostBirthScenario.test.ts`: **4/4 PASS** (`0` failed)
- `civilStatusScenarios.test.ts`: **4/4 PASS** (`0` failed)
- `residencyScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `certificationScenarios.test.ts`: **3/3 PASS** (`0` failed)
- `chatDisplayContract.test.ts`: **15/15 PASS** (`0` failed)
- `npm run build` (`tsc -b && vite build`): **PASS** (`0` lỗi TypeScript, build hoàn tất trong `5.87s`).

### 4.3 Mobile Typecheck & Vitest
- `npx tsc --noEmit`: **0 lỗi**
- `npx vitest run`: **25/25 tệp, 166/166 bài kiểm thử PASS** (`certificationScenarios.test.ts` **3/3**, `residencyScenarios.test.ts` **2/2**, `civilStatusScenarios.test.ts` **3/3**, `chatContextFrame.test.ts` **6/6**, `lostBirthScenario.test.ts` **3/3**, `chatDisplayContract.test.ts` **8/8** và toàn bộ bộ hồi quy Mobile).

### 4.4 Web Playwright E2E — Offline & Live Docker API cô lập (`http://127.0.0.1:18094`)
Môi trường Live API cô lập (`smartward-m2-pg`, `smartward-m2-redis`, `smartward-m2-app`, `SPRING_PROFILES_ACTIVE=dev`, `SIDECAR_ENABLED=true`, `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`; `/api/v1/health`: `UP`, `activeModel=bkai_pho_bert_ft_v1`, `syncComplete=true`, `syncedChunks=101`, `failedChunks=0`):

| Kịch bản Playwright | Offline | Live API `18094` | Nội dung đã xác minh |
| :--- | :---: | :---: | :--- |
| `scripts/test_certification_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | (1) `"Mình chỉ có bản photocopy, đi chứng thực được không?"` -> từ chối sao y khi không có VNeID/CSDL, nêu K8 & K9 Đ9 NĐ `280/2025`, phân biệt `2.000815` / `2.000884` (không còn `1.001590`/`1.001606`) -> `"Văn bản mình tự viết cần ký xác nhận"` (`2.000884`, `10.000đ`, sau `15 giờ`); (2) -> `"Mình có thể lấy bản chính hợp lệ"` (`2.000815`, `2.000đ/trang`, sau `15 giờ` / tối đa `02 ngày làm việc` + phiếu hẹn); (3) -> `"Bản chính bị rách/mờ hoặc tẩy xóa"` (Đ22, bản sao từ sổ gốc); (4) Giấy tờ nước ngoài (`2.000815`, K5 Đ22); (5) Hợp đồng mua bán nhà (`2.000884`, K4 Đ25); (6) `permissionDenied`; (7) Đối chứng FAQ; (8) **`"mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID"`** -> K8 & K9 Đ9 NĐ `280/2025/NĐ-CP`, `VNeID`, CSDLQG về dân cư, `2.000815`, `outboundQuery === raw`. |
| `scripts/test_residency_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên toàn bộ nhóm Cư trú & 2 ca đối chứng (`50c9ed0`). |
| `scripts/test_civil_status_scenarios_e2e.mjs` | **8/8 PASS** | **8/8 PASS** | Giữ nguyên nhóm Trích lục, Kết hôn, Khai tử (`b5185e0`). |
| `scripts/test_lost_birth_scenario_e2e.mjs` | **12/12 PASS** | **12/12 PASS** | Giữ nguyên nhóm Mất giấy khai sinh (`1ed51f9`). |
| `scripts/test_context_frame_e2e.mjs` | **4/4 PASS** | **4/4 PASS** | Giữ nguyên khung ngữ cảnh M2-01 (`outboundQuery === raw`). |
| `scripts/test_weather_local_e2e.mjs` | **3/3 PASS** | *(n/a)* | Giữ nguyên thời tiết cục bộ & giờ UBND. |

### 4.5 Trạng thái Docker sau dọn dẹp
- Sau `docker rm -f smartward-m2-app smartward-m2-redis smartward-m2-pg`: 6 container lõi (`smartward-frontend` `11.27MiB`, `smartward-backend` `349.6MiB`, `smartward-redis` `9.277MiB`, `smartward-minio` `108.5MiB`, `smartward-postgres` `42.17MiB`, `smartward-ai-sidecar` `263MiB`) đều `Up (healthy)`, tổng RAM thực tế ~`783,8 MiB <= 2048 MiB`.

---

## 5. Phần chưa xác minh tại địa bàn & Mục đang mở

1. **Lệch mã thủ tục trong catalog (`proceduresCatalog.ts` & `legalKnowledgeBase.ts`):** `TTHC-CT-01` (`1.001606`) và `TTHC-CT-02` (`1.001590`) trong catalog dùng chung (cũng như `TTHC-HT-13` `1.000874`) được **giữ ngoài phạm vi bản vá tình huống này** theo yêu cầu không sửa catalog; cần một PR đồng bộ catalog riêng sau khi đối chiếu đủ 40 thủ tục với danh mục DVCQG/An Giang.
2. **Danh mục quốc gia/loại giấy tờ được miễn hợp pháp hóa lãnh sự theo từng điều ước quốc tế:** Hướng dẫn cụ thể kiểm tra theo quốc gia cấp và văn bản tại bộ phận Tư pháp / cơ quan ngoại giao trước khi nộp.
3. **Mục đang mở từ các lượt trước:** Chính sách miễn/giảm lệ phí dịch vụ công trực tuyến theo từng địa phương, kiểm thử Mobile trên thiết bị vật lý (**M4**), nhóm Bảo trợ xã hội trong M2-02, M3 Gemini và `HTRAP-30`.
