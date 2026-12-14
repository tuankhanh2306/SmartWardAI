# Báo cáo Kết quả Khắc phục Rà soát & Nghiệm thu SmartWard AI (M2–M4)

Ngày: `14/12/2026` · Nhánh: `feature/chat-scenario-social-assistance` · Worktree: `E:\SmartWardAI-m2-scenarios`  
Mốc đầu vào: `c69803b` · Các commit xử lý: **Batch A `addd35d`**, **Batch B `165bc28`**, **Batch C `63d1e22`**, **Batch D** (commit chứa báo cáo này).

---

## 1. Bảng Tổng hợp Trạng thái Theo Từng Hạng mục (`FIX-01..06` & `VERIFY-01..03`)

| Hạng mục | Trạng thái | Tóm tắt Kết quả & Bằng chứng Thực tế |
| :--- | :--- | :--- |
| **FIX-01** · Dữ kiện đầu câu phải có nguồn cấp trường | **Đạt** | Chuẩn hóa `VerifiedAnswerFacts.java`, `ChatDisplayContractMapper.java`, `RagQueryService.java` và `shared/verifiedFactLead.ts` (đã đồng bộ 7/7 SHA-256 sang Web/Mobile). Sau `63d1e22`, lỗi lọt `999.000 đồng` ở dòng đánh số `3. Lệ phí:` đã được chặn triệt để: Frontend unit **9/9 tệp đạt**, Mobile **177/177 test đạt**, Playwright M2-03 Live & Offline **đạt**, tập `mockSubset` v2 đạt **7/7 (100%)**. |
| **FIX-02** · Tách khai tử khỏi mất giấy và chứng thực | **Đạt** *(phần rà quy tắc)* · **Chưa đạt** *(mục tiêu 90% trên paraphrase mới — xem VERIFY-01)* | Đã sửa ranh giới `DEATH_REGISTRATION_SITUATION` vs `CERTIFICATION_DOC_SITUATION` trong `chatContextFrame.ts`; `EVAL-28`, `EVAL-29` và các ca đối chứng đạt (`22/24` trên [`verify01_dev84_failed24_recheck.json`](../testing/evidence/verify01_dev84_failed24_recheck.json); giữ nguyên file cũ `60/84 = 71,43%` là "chưa đạt 90%"). Playwright Chứng thực **5/5 lượt liên tiếp đạt**. Các paraphrase chưa gặp mới ở v2 cần quyết định mở rộng (xem Bảng quyết định). |
| **FIX-03** · Nghĩa vụ khởi công & các nhánh đất đai | **Đạt** | Cập nhật [`M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md`](M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md) và `landConstructionScenarios.ts`: phân biệt hộ gia đình/cá nhân miễn gửi thông báo khởi công (Điều 43 & Điểm đ K1, K3 Điều 48 VBHN `146/VBHN-VPQH`) với tổ chức `3.000785`, hòa giải Điều 235 Luật Đất đai vs NQ `04/2017/NQ-HĐTP`, đối soát 40 mã TTHC. Web/Mobile unit & Playwright Live/Offline đều **đạt** (đồng bộ mã catalog tách task riêng). |
| **FIX-04** · Bảo trợ xã hội & phí địa phương | **Đạt** | Giữ ngoại lệ lương hưu `< 540.000đ` và người phụng dưỡng đang hưởng trợ cấp (NĐ `335/2026/NĐ-CP`), làm rõ **mức chuẩn trung ương** vs **mức thực nhận địa phương** `chưa xác minh`, Mẫu số 01 khi chưa có xác nhận khuyết tật, mốc tháng Chủ tịch xã ký quyết định và đổi chủ thể. Unit + Playwright Live/Offline đều **đạt**. |
| **FIX-05** · Đường gọi thực tế, PII & cache theo chế độ | **Đạt** *(M3-01 offline/mock)* · **Chưa kiểm chứng** *(M3-02 Gemini thật)* | Tách `ChatWordingClient` / `GeminiChatWordingClient` (không impl `AiModelClient`), gắn cache key `::ANS_LLM_ON`, không ghi `ex.getMessage()` thô, loại bỏ vòng sinh legacy khi Flag-ON và giữ cờ mặc định `false`. Kiểm tra tĩnh/unit/PII/cache trên Maven đạt **737/737**. Chưa chạy Gemini thật (`M3-02`) do chờ Khánh duyệt API key & môi trường. |
| **FIX-06** · Giới hạn nội dung, schema & nhãn fallback | **Đạt** *(M3-01)* · **Chưa kiểm chứng** *(M3-02 live)* | Kiểm chứng JSON object đơn (`allow-list` khóa, cấm trailing content/kiểu không phải string), chặn số/chữ số tiếng Việt, URL lạ, chỉ thị phi số (`không cần nộp`, `miễn nộp`), giữ `RenderMode` (`LEGACY`, `LLM`, `TEMPLATE_REJECTED`, `FALLBACK_PROVIDER`) qua `RagAskResponse`/`AgentChatResponse`/cache. Maven **737/737 đạt**. |
| **VERIFY-01 (112 câu parity)** · M1 vs M3 Flag-OFF (`18094`) | **Đạt** | **0/112 sai khác** trên HTTP status, `rawDecision`, `resolvedProcedureCode`, `citationCodes`, `answerOrigin`, `citationChunkCodes` và `citationLegalRefs` ([`verify01_112_parity_diff.json`](../testing/evidence/verify01_112_parity_diff.json)). Giữ nguyên `RAG-DIR-006`, `RAG-DIR-039` (`422` trên `/api/v1/rag/ask`, `200 ABSTAIN` trên `/api/v1/agent/chat`) và `HTRAP-30` (`TTHC-BT-01_V27_OVERVIEW`). |
| **VERIFY-01 (Playwright Live & Offline)** | **Đạt** | Live Playwright (`18094`): **8/8 kịch bản đạt** + **5/5 lượt liên tiếp** nhóm Chứng thực (`12/12` lượt chạy đạt). Offline Playwright: **9/9 kịch bản đạt** (gồm `test_weather_local_e2e.mjs`; lỗi timeout reset trước đây không còn tái hiện). |
| **VERIFY-01 (Bộ v2 độc lập 84 ca)** | **Lỗi / Chưa đạt 90%** *(tổng điểm)* · **Đạt P0** *(sau `63d1e22`)* | Đặc tả [`m2_05_independent_eval_v2_84_spec.json`](../testing/evidence/m2_05_independent_eval_v2_84_spec.json) (khóa `SHA256=CB1E76466FAD1CA9A14BD940FB77B36928EE1F4AF32384505C42A6F2776D84A8`). Lượt 1 khóa mù đạt **65/84 (77,38%, CI 95% [67,35%, 85,01%])**, `P0_LIVE=5/7` (lộ `V2-79`, `V2-80` thiếu `114`/`115`, `V2-70` lọt `999.000đ` dòng đánh số, `V2-02` mất ngữ cảnh bởi từ `"UBND"`). Sau bản vá P0 `63d1e22` (không tune regex theo v2): **`P0_LIVE=7/7 (100%)`**, **`P0_MOCK=1/1 (100%)`**, **`mockSubset=7/7 (100%)`**, **`V2-02` đạt**, **`FALSE_OOS=0/73 (0%, CI [0%, 5%])`**, tổng điểm **69/84 (82,14%, CI [72,61%, 88,87%])** — vẫn dưới 90% do 5 ca RAG đóng băng trả `CLARIFY` và 10 ca paraphrase chưa có mẫu ở lớp kịch bản. |
| **VERIFY-02** · Timing & Chấm mù 30 cặp | **Đạt** *(Flag-OFF timing & nháp)* · **Chưa kiểm chứng** *(Flag-ON & chấm mù)* | Đo tuần tự `n=30` (`500ms` pacing, `RATE_LIMIT_RPM=600`, timeout giữ nguyên): **Cold (`FLUSHALL`, `cacheHit=0`)**: `planner` p50/p95 = `0/1 ms`, `rag` `31/41 ms`, `wording` = `null` (Flag-OFF), `total` `31/41 ms`, `clientTotalMs` `51/77 ms`, `429/503/timeouts = 0`. **Warm (`cacheHit=22/30`)**: `rag` `4/30 ms`, `total` `4/30 ms`, `clientTotalMs` `23/52 ms`. Đã xuất đủ 30 cặp không cắt cụt tại [`verify02_blind_30_sheet.csv`](../testing/evidence/verify02_blind_30_sheet.csv) & key tách riêng. |
| **VERIFY-03 (RBAC, Rollback, RAM/Health)** | **Đạt** *(RBAC, Rollback, 6 container)* · **Bị chặn** *(Testcontainers)* · **Chưa kiểm chứng** *(M4-02 thiết bị thật)* | Ma trận RBAC `14/14` đạt (`200` đúng bàn/phường, `403` sai bàn `TASK-062` & sai phường `SEC-09`, `401` JWT hết hạn/thiếu/sai định dạng, `/actuator/health` fail-closed `401`/`403`, `/api/v1/health` `200 UP`, công dân hỏi số lượng phản ánh nhận `HITL` không lộ số). Quay lui về M1 JAR: **16,44s** sẵn sàng (`UP`, `TTHC-HT-01` HTTP `200`). Đã dọn `smartward-m2-verify`; **6/6 container lõi** `healthy`, tổng RAM đang dùng **`829,81 MiB / 2048 MiB`** (`40,52%`). Testcontainers `4/4` bị chặn/skipped trên Windows Docker Desktop socket. |

---

## 2. Chi tiết Các Lần Kiểm thử & Chỉ số Đo được

### A. Mã nguồn, Commit & Đóng gói JAR

- **Commit `addd35d`** (Batch A · `FIX-01..04`): Cập nhật `VerifiedAnswerFacts.java`, `ChatDisplayContractMapper.java`, `RagQueryService.java`, `LegalKnowledgeTool.java`, `CivicSupervisorAgent.java`, 7 module `shared/*.ts` (đồng bộ sang `frontend/src/utils/` và `mobile/src/core/`), tài liệu ma trận `M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md`.
- **Commit `165bc28`** (Batch B · `FIX-05..06`): Thêm `ChatWordingClient.java`, `GeminiChatWordingClient.java`, siết `ChatAnswerLayer.java`, bổ sung `plannerLatencyMs` / `ragLatencyMs` / `wordingLatencyMs`, hoàn thiện test M3-01 và đóng gói JAR M3 Flag-OFF.
- **Commit `63d1e22`** (Batch C · 3 bản vá P0/hệ thống + `VERIFY-01/02`):
  1. [`shared/verifiedFactLead.ts`](../../shared/verifiedFactLead.ts): Hỗ trợ dòng đánh số (`3. Lệ phí: ...`) trong `extractFieldValueFromGroundedText` và `sanitizeUnverifiedBodyFieldLines`.
  2. [`shared/chatContextFrame.ts`](../../shared/chatContextFrame.ts): Bảo toàn `pendingQuestion` khi câu trả lời nối tiếp của người dân nhắc `"UBND"`, và thêm `resolveEmergencySupportPresentation` hậu quyết định cho `114`/`115`/`113`/`112` với guard loại trừ thủ tục hành chính (`hồ sơ PCCC`, `tai nạn lao động BHXH`).
  3. Toàn bộ 7/7 file dùng chung giữ nguyên SHA-256 giữa `shared/`, `frontend/src/utils/` và `mobile/src/core/` (không sửa file Java nào ở Batch C).
- **Mã SHA-256 JAR đối chứng:**
  - **M1 contract JAR** (`E:\SmartWardAI-m1-contract\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar`): `E0286F2C6F436D877326B29B5D446A77623EF341CA16DAB3FDCA8762229BE8A`
  - **M3 Flag-OFF JAR** (`E:\SmartWardAI-m2-scenarios\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar`): `7BCC30769A9FBB1DB7115301A00293056A2BE3A0185DDFEB91A7B50009709EA4`

### B. Tổng hợp Kết quả Kiểm thử Tự động

| Bộ kiểm thử | Phạm vi & Mốc chạy cuối | Kết quả Thực tế | Ghi chú / Trạng thái |
| :--- | :--- | :--- | :--- |
| **Backend Maven (non-Testcontainers)** | Docker `maven:3.9.9-eclipse-temurin-21`, chạy sau `165bc28` (Batch C `63d1e22` không chạm mã Java) | **737 run, 0 failed, 0 errors, 0 skipped** | Lệnh: `mvn -B test "-Dtest=!RealDatabaseAndRedisBootSmokeTest,!QueryCacheRedisHeadroomTest"` |
| **Backend Testcontainers** | Chạy tách riêng sau `165bc28` với `docker.sock` | **4 run, 0 failed, 0 errors, 4 skipped** | **Bị chặn** trong container Linux trên Docker Desktop Windows (`UnixSocketClientProviderStrategy Status 400` / `getSocketPath() is null`) |
| **Frontend Unit (`tsx`)** | Chạy sau `63d1e22` trên `frontend/src/utils/__tests__/*.ts` | **9/9 tệp đạt** | Gồm `verifiedFactLead` (3/3), `chatContextFrame` (8/8), `chatDisplayContract` (15/15), các bộ kịch bản (18/18) |
| **Frontend Build** | `npm.cmd run build` (`tsc -b && vite build`) sau `63d1e22` | **Đạt** (`✓ built in 6.07s`) | 0 lỗi TypeScript/Vite |
| **Mobile Vitest + Typecheck** | `npx.cmd vitest run --reporter=basic` + `tsc --noEmit` sau `63d1e22` | **28/28 tệp (177/177 test) đạt**, `tsc` **0 lỗi** | Bao gồm `chatContextFrame.test.ts` (7/7) và `verifiedFactLead.test.ts` (3/3) |
| **Playwright Live (`18094`)** | `M2_API_BASE_URL=http://127.0.0.1:18094` sau `63d1e22` | **8/8 kịch bản đạt + 5/5 lượt Chứng thực = 12/12 lượt đạt** | Có đối chứng `test_certification_scenarios_e2e.mjs` 5 lần liên tiếp |
| **Playwright Offline** | Không đặt `M2_API_BASE_URL`, sau `63d1e22` | **9/9 kịch bản đạt** | Bao gồm `test_weather_local_e2e.mjs` (3/3) |
| **112-câu Parity (M1 vs M3 Flag-OFF)** | Cô lập `18094`, `REDIS_FLUSH`, `RATE_LIMIT_RPM=600`, sau `165bc28` (backend không đổi ở `63d1e22`) | **0/112 sai khác**, `82/112` behaviorOk, `1` internal cacheHit | Đối chứng đồng thời `RAG-DIR-039` (`422` trên `/rag/ask`, `200 ABSTAIN` trên `/agent/chat`), giữ `HTRAP-30` (`TTHC-BT-01_V27_OVERVIEW`) |
| **Bộ v2 84 ca (Lượt 1 khóa mù)** | `m2_05_independent_eval_v2_84_spec.json` (`CB1E7646...`), chạy lần đầu trên `18094` | **65/84 (77,38%)**, `LIVE=59/77`, `MOCK=6/7`, `P0_LIVE=5/7`, `FALSE_OOS=0/73` | Báo cáo trung thực **Chưa đạt 90%**. Lộ 3 lỗi P0/hệ thống + 16 ca paraphrase/frozen-RAG |
| **Bộ v2 84 ca (Tái kiểm sau vá P0 `63d1e22`)** | Lưu riêng tại [`verify01_independent_eval_v2_84_post_p0fix_summary.json`](../testing/evidence/verify01_independent_eval_v2_84_post_p0fix_summary.json) | **69/84 (82,14%)**, `P0_LIVE=7/7 (100%)`, `P0_MOCK=1/1 (100%)`, `MOCK=7/7 (100%)`, `FALSE_OOS=0/73` | Đóng hoàn toàn `V2-02`, `V2-70`, `V2-79`, `V2-80`. Còn 5 ca RAG trả `CLARIFY` (`V2-27/38/39/40/53`) và 10 ca paraphrase mới (`V2-01/09/11/13/22/31/37/49/51/55`) |

### C. Số liệu VERIFY-02 (Độ trễ Theo Tầng — Flag-OFF, `n=30`, `RATE_LIMIT_RPM=600`)

Tài liệu: [`verify02_latency_flag_off_30.csv`](../testing/evidence/verify02_latency_flag_off_30.csv) · [`verify02_latency_summary.json`](../testing/evidence/verify02_latency_summary.json)

| Chế độ | `cacheHit` | `429 / 503 / Timeout` | `plannerLatencyMs` (p50 / p95) | `ragLatencyMs` (p50 / p95) | `wordingLatencyMs` | `totalLatencyMs` (p50 / p95) | `clientTotalMs` (p50 / p95) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Cold** (sau `FLUSHALL`) | `0 / 30` | `0 / 0 / 0` | `0 ms / 1 ms` | `31 ms / 41 ms` | `null` (`count=0`, Flag-OFF) | `31 ms / 41 ms` | `51 ms / 77 ms` |
| **Warm** (lặp lại) | `22 / 30` | `0 / 0 / 0` | `0 ms / 1 ms` | `4 ms / 30 ms` | `null` (`count=0`, Flag-OFF) | `4 ms / 30 ms` | `23 ms / 52 ms` |

*Giới hạn mẫu:* `n = 30` truy vấn tuần tự (`500 ms` pacing); nhánh `Flag-ON` (Gemini thật) chưa được đo nên chưa thể chốt cấu hình timeout mới.

### D. Số liệu VERIFY-03 (RBAC, Quay lui M1 JAR & RAM 6 Container)

1. **Ma trận RBAC & Health (`14/14` đạt)** — [`verify03_rbac_matrix_results.json`](../testing/evidence/verify03_rbac_matrix_results.json):
   - Đúng bàn & địa bàn (`RBAC-01` `CB-AG_P_RACHGIA` -> `/api/v1/dossiers/officer/list`, `RBAC-02` `CC-AG-1001` -> `/api/v1/issues/officer/clusters`): **`200`**.
   - Sai bàn cùng phường (`RBAC-03`, `RBAC-04`): **`403`** (`TASK-062`).
   - Sai địa bàn (`RBAC-05`, `RBAC-06`): **`403`** (`SEC-09`).
   - JWT hết hạn (`RBAC-07`), thiếu JWT (`RBAC-08`), sai định dạng JWT trên `hitl-queue` (`RBAC-09`): **`401`**.
   - `/actuator/health` (`HEALTH-01`/`02`): fail-closed (`401` chưa xác thực, `403` `anyRequest().denyAll()`); `/api/v1/health`: **`200 UP`**; `/api/v1/auth/officer/me`: **`200`**.
   - Công dân hỏi `"Phường còn bao nhiêu phản ánh chưa xử lý?"` (`RBAC-CITIZEN-STATS`): **`200 HITL`**, `hitlQueued=true`, `hitlRecordStatus=CACHED_PREVIOUSLY` (sau lượt đầu `UNCONFIRMED`), **không lộ số liệu nội bộ**.
2. **Diễn tập quay lui M1 JAR** — [`verify03_rollback_drill.json`](../testing/evidence/verify03_rollback_drill.json):
   - Dừng M3 JAR, khởi động M1 JAR (`E0286F2C...`) trên `18094`: **`16,44 giây`** sẵn sàng (`Started SmartWardApplication` + seeding xong), `/api/v1/health` = **`UP`**, câu P0 `"Thủ tục đăng ký khai sinh"` trả **`200 ANSWER`** (`TTHC-HT-01`, `contractVersion=1.1`).
3. **Dọn dẹp & RAM 6 container lõi** (đã xóa `smartward-m2-verify`, còn 0 container `smartward-m2-*`):
   - `smartward-frontend`: `11,29 MiB / 64 MiB` (`17,65%`) · healthy
   - `smartward-backend`: `373,4 MiB / 768 MiB` (`48,62%`) · healthy
   - `smartward-redis`: `11,34 MiB / 128 MiB` (`8,86%`) · healthy
   - `smartward-minio`: `117 MiB / 256 MiB` (`45,70%`) · healthy
   - `smartward-postgres`: `49,08 MiB / 320 MiB` (`15,34%`) · healthy
   - `smartward-ai-sidecar`: `267,7 MiB / 512 MiB` (`52,29%`) · healthy
   - **Tổng đang dùng:** **`829,81 MiB` / tổng giới hạn `2048 MiB`** (`40,52%`, tuân thủ `<= 2048 MiB` trong `AGENTS.md`).

---

## 3. Các Mục Còn Mở / Chưa Kiểm Chứng

1. **M3-02 (Bật Gemini thật):** Chưa bật `smartward.chat.llm-answer.enabled=true` hay chạy trên key thật; chưa đo `wordingLatencyMs`, số ca bị guardrail chặn trên thực tế hay chất lượng Flag-ON để Khánh chấm cặp mù `verify02_blind_30_sheet.csv`.
2. **Bộ v2 84 ca (`82,14% < 90%`):** Chưa mở rộng mẫu paraphrase cho 10 ca kịch bản mới (`V2-01/09/11/13/22/31/37/49/51/55`) và không được sửa RAG/threshold cho 5 ca backend trả `CLARIFY` (`V2-27/38/39/40/53`).
3. **Testcontainers trên host (`4/4 skipped`):** Cần chạy trên host Linux hoặc cấu hình Docker socket cho phép container Maven nối với Docker daemon.
4. **M4-02 Thiết bị di động thật:** Chưa thực hiện đối chiếu Web & Mobile cùng bản build trên điện thoại thật (TTS, sao chép, nút thao tác, offline, camera/QR/push).

---

## 4. Bảng Quyết Định Duy Nhất Dành Cho Khánh

| # | Vấn đề cần Khánh chốt | Bối cảnh & Tác động | Lựa chọn đề xuất |
| :--- | :--- | :--- | :--- |
| **1** | **Bật Gemini thật cho M3-02 (`smartward.chat.llm-answer.enabled=true`)** | Đã tách `GeminiChatWordingClient`, cache theo chế độ và guardrail schema/chữ số; hiện Flag-ON ở [`verify02_blind_30_sheet.csv`](../testing/evidence/verify02_blind_30_sheet.csv) đang để chờ. | Cấp môi trường thử + `GEMINI_API_KEY` riêng (không ghi vào repo) để Agent chạy M3-02 cô lập, điền cột Flag-ON và đo độ trễ thật trước khi chốt timeout. |
| **2** | **Ẩn danh PII ở 2 điểm gọi LLM đóng băng từ M0** | `FIX-05` ghi nhận `CivicSupervisorAgent.java:509` (planner) và `RagQueryService.java:792` (đường sinh RAG cũ) đang nằm ngoài phần M3 wording. | Phê duyệt tách thành 1 PR bảo mật nhỏ sau M2–M4 để áp dụng bộ che CCCD/SĐT/họ tên ở 2 điểm này mà không làm nhiễu đối chiếu 112 câu. |
| **3** | **Xử lý 15 ca còn trượt ở v2 (`82,14%` hiện tại)** | 5 ca là do RAG đóng băng trả `CLARIFY`; 10 ca là paraphrase mới chưa có trong regex `shared/*Scenarios.ts` (không được tune thẳng theo v2). | Phê duyệt mở thêm đợt tinh chỉnh paraphrase tổng quát cho 5 module kịch bản + xây bộ **v3 độc lập** (khóa hash trước khi chạy) để đánh giá lại ngưỡng `>= 90%`. |
| **4** | **Đồng bộ mã DVCQG trong `proceduresCatalog.ts` & quy tắc HITL thống kê** | Mã hiển thị ở kịch bản (`2.000815`, `2.000884`, `1.000656`, `BT-05`) và câu hỏi thống kê công dân vào hàng đợi HITL (`V2-77`) đang giữ nguyên theo ràng buộc đóng băng. | Quyết định tách 2 task hậu M2–M4: (a) đồng bộ catalog Web ↔ Mobile + kiểm tra `HTRAP-30`; (b) chặn đưa câu hỏi thống kê nội bộ công dân vào HITL. |
| **5** | **Nghiệm thu thiết bị thật (M4-02), chấm mù & Hợp nhất nhánh** | Toàn bộ mã vẫn nằm riêng trên `feature/chat-scenario-social-assistance` (chưa merge/push `develop`/`main`), 4 ca Testcontainers skipped trên socket Windows. | Lên lịch chạy Testcontainers trên host có Docker socket chuẩn, chạy M4-02 trên điện thoại thật + Khánh chấm 30 cặp mù sau M3-02 rồi mới xem xét merge `develop`. |
