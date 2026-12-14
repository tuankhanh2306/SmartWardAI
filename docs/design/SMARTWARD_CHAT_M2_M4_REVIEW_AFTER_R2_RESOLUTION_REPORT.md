# Báo cáo Hoàn tất Xử lý Review Sau Vòng 2 (Các Mục A · B · C · D) — SmartWard AI

- **Ngày hoàn tất:** `14/12/2026` (`UTC 15:25Z` / `22:25 ICT`)
- **Worktree & Nhánh làm việc:** `e:\SmartWardAI-m2-scenarios` · nhánh `feature/chat-scenario-social-assistance` *(không merge, không push `develop`/`main`)*
- **Chuỗi commit trên nhánh (nối tiếp mốc `8f42cd9`):**
  - **Commit A (`9e4a317`):** `fix(bench): isolate ephemeral PostgreSQL, Redis, sidecar, network & strict RAG-ready guard`
  - **Commit B (`08102a6`):** `feat(chat): enforce strict preset-only grounded wording, budget timeout cap & two-mode A/B runner`
  - **Commit C (`8803470`):** `fix(chat): normalize eval money matching, add 112 reason parity & resolve V3-09/13/63 general rules`
  - **Commit D:** commit tạo báo cáo này
- **Tạo phẩm nhị phân & cấu hình đối chiếu:**
  - **Backend JAR (Post-R2):** `backend/target/smartward-backend-1.0.0-SNAPSHOT.jar` · `SHA-256 = 133FDCDC7BDA0993ABB80D38EADCADE2CE4ABB2E9CAE83A935758F1C95F53510`
  - **Backend JAR (M1 Baseline `52aef54`):** `E:\SmartWardAI-m1-contract\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar` · `SHA-256 = E0286F2C6F436D6877326B29B5D446A77623EF341CA16DAB3FDCA8762229BE8A`
  - **Trạng thái cờ mặc định:** `smartward.chat.llm-answer.enabled = false`, `smartward.agent.llm-planner-enabled = false`
  - **Ràng buộc đã giữ nguyên:** Ngưỡng RAG (`0.78/0.42`, PhoBERT `0.60/0.48`), `RagScopeRouter`, catalog 40 TTHC (`proceduresCatalog.ts`, `legalKnowledgeBase.ts`), `HTRAP-30`, quy tắc HITL, `real-holdout-30.json` (chưa từng đọc/chạy), bộ `v1`/`v2`/`v3` eval spec và biên bản mù `verify01_independent_eval_v3_84_summary.json` (`75/84 = 89.29%`) được giữ nguyên vẹn (`0` diff).

---

## Mục A · Cô lập Hoàn toàn Môi trường Benchmark (`Air-Gapped Stack + Readiness Gate`)

### 1. Kiến trúc cô lập đã triển khai
- **Harness vòng đời khép kín (`frontend/scripts/run_r2_isolated_bench_env.ps1`):**
  - Bắt buộc tham số `-Command` (tự động `finally` dọn sạch toàn bộ container/network theo từng `runId`, không để stack treo).
  - Mỗi lượt tạo 1 bridge network riêng (`smartward-bench-net-<runId>`) và 4 container gán nhãn `smartward.project=smartward-bench`:
    - `smartward-bench-pg-<runId>` (`pgvector/pgvector:pg16`, DB tách biệt `smartward_bench_db`, user `bench_user`, mật khẩu ngẫu nhiên per-run, chỉ chạy Flyway + seed tổng hợp).
    - `smartward-bench-redis-<runId>` (`redis:7.2.5-alpine`, `--maxmemory 48mb --maxmemory-policy noeviction`, `requirepass` ngẫu nhiên).
    - `smartward-bench-sidecar-<runId>` (`smartwardai-ai-sidecar`, `EMBEDDING_PROVIDER=sidecar`, `SIDECAR_TIMEOUT_MS=15000`).
    - `smartward-bench-api-<runId>` (`smartwardai-backend` mount JAR Post-R2 chỉ đọc, bind loopback `127.0.0.1:18094:8080`).
  - Dùng **env allowlist tường minh** (không đọc/copy secret hoặc env từ `smartward-backend` lõi; `MINIO_ENDPOINT=http://127.0.0.1:19999`, `VAULT_ENCRYPTION_KEY`/`JWT_SECRET` ngẫu nhiên >= 32 bytes, `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=false`).
- **Phát hiện và chặn lỗi đọc `UP` sớm giữa chừng backfill (Root Cause đã xử lý):**
  - Trong lượt chạy thử đầu tiên, Spring Boot mở `/api/v1/health` (`status=UP`) trước khi `ProcedureDataSeeder` đồng bộ xong vector PhoBERT cho 101 chunk V27, và `--tail 60` trên `docker logs` bị trôi dòng bởi 101 dòng log `DEBUG` embedding.
  - Đã sửa `run_r2_isolated_bench_env.ps1` poll trực tiếp `/api/v1/health` và chỉ phát `BENCH_ENV_READY` khi đồng thời thỏa: `status == "UP"`, `ragIndex.status == "READY"`, `ragIndex.syncComplete == true`, `ragIndex.failedChunks == 0`, `ragIndex.hasError == false`, `ragIndex.activeModel == "bkai_pho_bert_ft_v1"`.
- **Guard cưỡng chế phía Node (`frontend/scripts/benchIsolationGuard.mjs`):**
  - Đấu nối vào `run_verify02_latency_and_blind.mjs`, `run_m2_05_regression_112.mjs`, `run_verify01_eval.mjs`, `run_verify03_rbac_matrix.mjs` và `test_ui_render_timing_e2e.mjs`.
  - Kiểm tra `docker inspect` container API và 3 dependency: đúng nhãn `smartward-bench`, đúng 1 network cô lập, cổng loopback khớp `apiBase`, `DB_HOST !== postgres`/`smartward-postgres`, `DB_NAME !== smartward_db`, `REDIS_HOST !== redis`, `planner=false`, `embeddingProvider=sidecar`, và `/api/v1/health` trả `ragIndex.status === 'READY'`.

### 2. Bằng chứng xác minh Mục A & Ngân sách RAM Lõi
- **`frontend/scripts/test_bench_isolation_guard.mjs`:** **`10/10` PASS** (gồm test âm tính từ chối `DB_HOST=postgres`, `DB_NAME=smartward_db`, `REDIS_HOST=redis`, sai nhãn `bench.run`, lệch cổng URL, dính mạng lõi, `planner=true`, HTTP `503`, và `ragIndex.status='IN_PROGRESS'`).
- **Kiểm tra vệ sinh container/mạng sau các lượt chạy:** `0` container `smartward-bench-*` và `0` network `smartward-bench-*` còn sót. Toàn bộ `smartward-postgres` và `smartward-redis` lõi không bị `FLUSHALL`, không bị ghi đè.
- **Ngân sách RAM 6 container lõi (`docker stats --no-stream` + `docker inspect` sau Run 2):**

| Container lõi | Trạng thái | RAM thực tế | Giới hạn (`mem_limit`) | Tỷ lệ |
| :--- | :--- | ---: | ---: | ---: |
| `smartward-postgres` | Up (healthy) | 54.75 MiB | 320 MiB | 17.11% |
| `smartward-redis` | Up (healthy) | 13.12 MiB | 128 MiB | 10.25% |
| `smartward-minio` | Up (healthy) | 129.50 MiB | 256 MiB | 50.57% |
| `smartward-ai-sidecar` | Up (healthy) | 368.70 MiB | 512 MiB | 72.01% |
| `smartward-backend` | Up (healthy) | 340.00 MiB | 768 MiB | 44.27% |
| `smartward-frontend` | Up (healthy) | 14.48 MiB | 64 MiB | 22.63% |
| **Tổng 6 container lõi** | **6/6 healthy** | **920.55 MiB** | **2048 MiB** | **Đạt AGENTS.md (<= 2048 MiB)** |

---

## Mục B · Khóa Chế độ Mẫu Duyệt (`LLM_PRESET`), Giới hạn Timeout & Runner A/B Hai Chế độ

### 1. Thay đổi mã nguồn Backend & Runner
- **Đóng hẳn đường sinh lời tự do ở chế độ hành chính có căn cứ (`ChatAnswerLayer.java`, `RagQueryService.java`):**
  - Bỏ hoàn toàn `GROUNDED_KEYS` (`opening`/`closing` tự do). Trong chế độ có căn cứ (`grounded=true`), JSON của LLM **bắt buộc** chỉ chứa mã mẫu đã duyệt `openingId` (`O1`–`O4`) và `closingId` (`C1`–`C4`); kết xuất trả `RenderMode.LLM_PRESET`, ánh xạ sang `ChatAnswerOrigin.TEMPLATE_VERIFIED` và không giữ dữ liệu thô do LLM viết.
  - Bật `JsonParser.Feature.STRICT_DUPLICATE_DETECTION` để từ chối JSON lặp key.
  - Mở rộng `PROCEDURAL_DIRECTIVE_PATTERN` chặn chỉ thị chuyển cơ quan/bộ phận thiếu căn cứ ngay cả khi không chứa chữ số (ví dụ: `"Hồ sơ chuyển sang Phòng Tài nguyên"`).
- **Áp trần timeout theo ngân sách mỗi lượt gọi (`ChatWordingClient.java`, `GeminiChatWordingClient.java`):**
  - Bổ sung `generateWording(systemPrompt, userPrompt, timeoutMs)` và `supportsPerCallTimeout()` (`true` ở `GeminiChatWordingClient`, cắt cứng `readTimeout = Math.max(500, Math.min(configuredBudgetMs, timeoutMs))`).
- **Kiểm tra an toàn PII (`ChatPrivacyAuditTest.java`):**
  - Bổ sung kiểm thử `QueryCacheService.buildCacheKey` chứng minh khóa cache được băm SHA-256 một chiều, không lộ CCCD/SĐT/họ tên ở dạng rõ; kiểm tra prompt gửi ra chỉ chứa ngữ cảnh tổng hợp có nhãn an toàn.
- **Runner A/B hai chế độ (`frontend/scripts/run_verify02_latency_and_blind.mjs`):**
  - Tách `runMode`: `FLAG_OFF_ONLY` (mặc định an toàn, xuất nháp `verify02_blind_30_DRAFT_sheet.csv` / `_key.csv`) vs `AB_COMPARE` (yêu cầu đồng thời 2 API cô lập Flag-OFF & Flag-ON, pacing tách biệt `VERIFY02_ON_PACING_MS` mặc định `4000ms`, tách `providerCalls`, `presetSelectedCount`, `llmGeneratedCount`, `rejectedCount`, `fallbackCount` và chỉ xuất `verify02_blind_30_REAL_*.csv` khi cả hai nhánh đều chạy sống).

### 2. Bằng chứng xác minh Mục B
- **Mock A/B end-to-end (`frontend/scripts/test_verify02_ab_runner_mock.mjs`):** **PASS** (8 cặp truy vấn cold + warm qua 2 loopback server OFF vs ON, kiểm chứng tách riêng `LLM_PRESET`, `LLM`, `TEMPLATE_REJECTED`, `FALLBACK_PROVIDER`, sinh `verify02_blind_30_REAL_sheet.csv` và kiểm tra quota pacing).
- **Live Air-Gapped Flag-OFF Latency (`docs/testing/evidence/verify02_latency_summary.json`, `runId=20261214151956-276066`, `ragIndex=READY`):**
  - **Cold (30/30 HTTP 200, `0` 429/503/timeout, `cacheHitCount=0`, `providerCalls=0`):**
    - `plannerLatencyMs`: p50 `0ms`, p95 `0ms`, max `1ms`
    - `ragLatencyMs`: p50 `35ms`, p95 `47ms`, max `253ms`
    - `totalLatencyMs`: p50 `36ms`, p95 `47ms`, max `257ms`
    - `httpRoundTripMs` (Node fetch): p50 `62ms`, p95 `124ms`, max `310ms`
  - **Warm (30/30 HTTP 200, `cacheHitCount=22`, `providerCalls=0`):**
    - `totalLatencyMs`: p50 `4ms`, p95 `34ms`, max `36ms`
    - `httpRoundTripMs` (Node fetch): p50 `29ms`, p95 `58ms`, max `60ms`
- **Live Air-Gapped Browser DOM Render Timing (`docs/testing/evidence/verify02_ui_render_timing.json`, `runId=20261214152407-d945c2`, `n=5`, Flag OFF):**
  - `httpRoundTripMs`: p50 `62.1ms`, p95 `145.9ms`
  - `domCommitDeltaMs`: p50 `5.2ms`, p95 `43.8ms`
  - `uiRenderTotalMs`: p50 `68.6ms`, p95 `189.7ms`
- **Giới hạn đã giữ:** **Chưa gọi Gemini API thật** (cờ `smartward.chat.llm-answer.enabled` vẫn `false` mặc định); nhánh Flag-ON mới chứng minh ở cấp unit test (`ChatAnswerLayerTest`, `RagQueryServiceM3CacheAndContractTest`, `ChatPrivacyAuditTest`) và mock HTTP A/B runner.

---

## Mục C · Chuẩn hóa Khớp Tiền/Số Eval, Mở rộng Parity 112 (`abstentionReason`) & Sửa Quy tắc Chung (`V3-09/13/63`)

### 1. Thay đổi kỹ thuật
- **Chuẩn hóa ranh giới số & tiền tệ trong bộ chấm Eval (`frontend/scripts/run_verify01_eval.mjs` + `test_eval_matcher.mjs`):**
  - Hàm `matchesExclusionToken` chuẩn hóa dấu `.`, `,`, đơn vị `đ`/`đồng` nhưng giữ ranh giới biên số học/từ, tránh lỗi `"1999 đồng"` hoặc `"10999đ"` khớp nhầm `"999 đồng"`. Đạt **`7/7` PASS** trong `test_eval_matcher.mjs`.
- **Đối chiếu 112 câu mở rộng kèm cột `abstentionReason` (cột 13) (`frontend/scripts/compare_112_parity.mjs`):**
  - Bổ sung `['abstentionReason', 13]` vào `checkCols` cùng với `rawDecision`, `resolvedProcedureCode`, `citationCodes`, `answerOrigin`, `citationChunkCodes`, `citationLegalRefs`.
- **Sửa 3 nhóm quy tắc tổng quát trên module chia sẻ (`shared/chatContextFrame.ts` đồng bộ SHA-256 3 bản Web/Mobile `28FC23D78A069AA7...`):**
  - **V3-09 (Kết hôn mất bản chính + sổ hộ tịch):** Khôi phục ưu tiên nhánh hôn nhân (`ket hon` + `mat giay/so ho tich`) trước regex `REGISTRATION_YEAR` chung khi có năm đăng ký dạng `"hồi 2009"`, giữ `pendingQuestion = MARRIAGE_BOTH_ALIVE_STATUS`.
  - **V3-13 (Khai tử quá hạn):** Yêu cầu từ khóa giấy tờ khai tử/chứng tử/trích lục đi gần `"mất/thất lạc"` để kích hoạt nhánh mất giấy (`LOST_EXTRACT`), tránh chữ `"mất"` (qua đời, ví dụ `"người nhà mất qua đời gần 1 tháng"`) cướp luồng khỏi `LATE_REGISTRATION_FEE` + bổ sung cụm `"gần 1 tháng"`.
  - **V3-63 (Xây dựng theo quy chế kiến trúc đô thị):** Loại trừ các cụm hỏi nơi nộp/xin GPXD (`quy chế quản lý kiến trúc`, `xin GPXD`, `xin giấy phép`) khỏi `isCleanLandFaqControl` để điều hướng đúng sang `LAND_CONSTRUCTION_SITUATION` (`3.000761`, `140/2025/NĐ-CP`).

### 2. Bằng chứng đối chiếu Parity 112 & Recheck trên bộ `v3`
- **Parity 112 câu ngang hàng trên DB sạch cô lập (`M1 JAR 52aef54` vs `Post-R2 JAR 133FDCDC`, `docs/testing/evidence/verify01_m1_clean_airgapped_112.csv` vs `verify01_r2_flag_off_112.csv`, lưu kết quả tại `docs/testing/evidence/verify01_112_parity_m1_vs_r2.json`):**
  - **`112_CHUNK_LEVEL_PARITY_DIFFS = 0` (`112/112` khớp hoàn toàn cả `rawDecision`, `resolvedProcedureCode`, `citationCodes`, `answerOrigin`, `abstentionReason`, `citationChunkCodes`, `citationLegalRefs`)**.
  - Các ca theo dõi `RAG-DIR-006` (`CLARIFY / NEEDS_CONFIRMATION_CONFUSABLE_PAIR`), `RAG-DIR-039` (`ABSTAIN / SCOPE_ROUTER_REDIRECT:COURT`), `HTRAP-30` (`ANSWER / TTHC-BT-01_V27_OVERVIEW` — lỗi RAG có sẵn được giữ nguyên) khớp `100%`.
- **Đối chiếu thêm với `verify01_m1_baseline_112.csv` lịch sử (từng chạy trên DB lõi `smartward-postgres`):**
  - **`111/112` khớp hoàn toàn**; chỉ khác đúng **`1` câu (`RAG-DIR-001`, 6 cột)** do DB lõi có bản ghi `TTHC-BT-01_V27_*` khác seed `V27` sạch (`REQUIRED_DOCUMENTS` độ dài `1135` ký tự ở DB lõi so với bản seed sạch `V27`). Cả 2 bản đều cho cùng `maxSimilarity = 0.6595348494522285`.
- **Bảng tách bạch điểm Eval chính thức (`v3` mù) vs Recheck sau sửa (non-blind trên cùng spec `v3`):**

| Chỉ số | Biên bản `v3` mù chính thức (GIỮ NGUYÊN)<br>`verify01_independent_eval_v3_84_summary.json` | Recheck sau sửa trên spec `v3` (Non-blind, file riêng)<br>`verify01_recheck_after_r2_on_v3_spec_summary.json` |
| :--- | :--- | :--- |
| **Thời điểm & Môi trường** | `2026-12-14T14:35:57.849Z` (trước bộ sửa sau R2) | `2026-12-14T15:24:41.957Z` (Air-gapped `runId=20261214152407-d945c2`, `ragIndex=READY`) |
| **Overall** | **`75/84` (`89.29%`, CI `[80.88%, 94.26%]`)** | **`83/84` (`98.81%`, CI `[93.56%, 99.79%]`)** |
| **Live subset** | `71/77` (`92.21%`) | `76/77` (`98.70%`) |
| **Mock subset** | `4/7` (`57.14%`) | `7/7` (`100%`) |
| **P0 Live / Mock** | `7/7` (`100%`) / `1/1` (`100%`) | `7/7` (`100%`) / `1/1` (`100%`) |
| **False OOS Rate** | `0/73` (`0%`) | `0/73` (`0%`) |
| **Ca lỗi còn lại** | `9` ca (`V3-02, 06, 09, 13, 33, 63, 67, 69, 73`) | **`1` ca: `V3-29`** (`pending=null`, kỳ vọng `CERTIFICATION_DOC_STATE`, `missing:2.000815`) |
| **Diễn giải trung thực** | Mốc nghiệm thu mù `v3` **vẫn giữ nguyên `75/84`**, chưa đạt `90%`. | `83/84` là **recheck trên spec `v3` đã biết trước** (không tính là điểm mù độc lập mới). |

---

## Mục D · Tổng hợp Kiểm thử, Phân tách Bằng chứng & Bảng Quyết định cho Khánh

### 1. Bảng kết quả kiểm thử toàn hệ thống theo lớp bằng chứng

| Nhóm kiểm thử | Nguồn / Loại bằng chứng | Thời điểm chạy so với sửa cuối | Kết quả | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **Backend Maven (non-Testcontainers)** | Docker `maven:3.9.9-eclipse-temurin-21` | Chạy sau lần sửa Java cuối (Commit B) | **`742/742` PASS (`0` fail, `0` skip)** | **Đạt** |
| **Backend Testcontainers (PostgreSQL + Redis thật)** | `QueryCacheRedisHeadroomTest` + `RealDatabaseAndRedisBootSmokeTest` | Chạy sau lần sửa Java cuối (Commit B) | **`4/4` PASS (`0` fail, `0` skip)** · Tổng Backend **`746/746`** | **Đạt** |
| **Harness A/B/C Unit & Mock** | `test_bench_isolation_guard.mjs` (`10/10`), `test_eval_matcher.mjs` (`7/7`), `test_verify02_ab_runner_mock.mjs` (`8` cặp A/B) | Chạy sau tất cả các sửa cuối | **`3/3` bộ PASS** | **Đạt** *(Mock/Offline)* |
| **Web Unit Tests (`tsx`)** | `frontend/src/utils/__tests__/*.test.ts` | Chạy sau tất cả các sửa cuối | **`9/9` tệp PASS** (`chatContextFrame` `10/10`) | **Đạt** *(Offline)* |
| **Web `test:all` + Production Build** | `frontend/scripts/run_all_tests.mjs` + `tsc -b && vite build` | Chạy sau tất cả các sửa cuối | **Suites `1`–`12` PASS** (`vite build` + `QA-3.7` `7/7`); Suite `13` (JUnit host) fail do thiếu `JAVA_HOME` trên Windows (đã chạy `746/746` qua Docker) | **Đạt (12/12 Web) / Chú thích Suite 13** |
| **Web Offline Playwright (`9` scripts)** | Chạy không cần backend | Chạy ở lượt kiểm thử trong phiên trước khi chỉnh 2 file `.mjs` không thuộc FE app | **`9/9` PASS** (sau đó Live PW `8/8` đã chạy lại hoàn toàn sau sửa cuối) | **Đạt** *(Offline)* |
| **Web Live Playwright (Air-Gapped Docker)** | `8` kịch bản Live + `4` lượt thêm `test_certification_scenarios_e2e.mjs` | Chạy sau tất cả các sửa cuối (`runId=20261214152407-d945c2`) | **`8/8` Live PW + `5/5` lượt ổn định Chứng thực PASS** | **Đạt** *(Air-gapped Live Docker)* |
| **Mobile Unit & TypeCheck** | `vitest run` + `npx tsc --noEmit` | Chạy sau tất cả các sửa cuối | **`28/28` tệp (`179/179` test) PASS, `tsc` PASS** | **Đạt** *(Unit/Mock)* |
| **VERIFY-01 Parity 112 (`+reason`)** | Clean air-gapped M1 (`52aef54`) vs Post-R2 (`133FDCDC`) | Chạy sau tất cả các sửa cuối | **`0/112` sai khác** (`111/112` khi so file lịch sử DB lõi) | **Đạt** *(Air-gapped Live Docker)* |
| **VERIFY-01 Eval Độc lập** | `v3` blind chính thức (`75/84`) vs Post-fix Recheck (`83/84`) | `v3` trước sửa cuối / Recheck sau sửa cuối | `v3` giữ **`75/84` (`89.29%`)**; Recheck **`83/84` (`98.81%`)** còn `V3-29` | **Recheck Đạt / Bộ mù `v4` Chưa có** |
| **VERIFY-02 Latency & UI Render** | Flag-OFF Cold/Warm (`n=30`) + Browser UI Timing (`n=5`) | Chạy sau tất cả các sửa cuối | Cold p95 **`47ms`** (HTTP `124ms`), UI DOM p95 **`189.7ms`** | **Đạt Flag-OFF / Chờ duyệt Flag-ON** |
| **VERIFY-03 RBAC & Fail-Closed Health** | `frontend/scripts/run_verify03_rbac_matrix.mjs` (`runId=20261214152407-d945c2`) | Chạy sau tất cả các sửa cuối | **`14/14` PASS** (`RBAC-01..09`, `HEALTH-01..04`, `RBAC-CITIZEN-STATS`) | **Đạt** *(Air-gapped Live Docker)* |
| **Gemini API thật (`AB_COMPARE` Flag-ON)** | Chưa chạy theo quy tắc khóa mặc định `flag=false` | Chưa thực hiện | Chưa có số liệu `verify02_blind_30_REAL_*`, `429/503`, hay tỷ lệ `LLM_PRESET` thật | **Bị chặn (chờ duyệt chạy thử có API key)** |
| **Chấm mù 30 cặp bởi Khánh** | Phụ thuộc `verify02_blind_30_REAL_sheet.csv` | Chưa thực hiện | Chưa thực hiện | **Bị chặn** |
| **Mobile trên thiết bị thật (M4)** | Android/iOS nối API thử + GPS/Camera/Voice/Push | Chưa thực hiện | Unit test `179/179` không thay thế nghiệm thu trên máy thật | **Chưa kiểm chứng / Bị chặn (M4)** |

> **Ghi chú về bằng chứng từ các lượt trước:** Các kết quả Playwright/Mock/Testcontainers của M0/M1/M2 trước đây đã được xác minh lại toàn bộ trên mã nguồn hiện tại trong phiên này bằng tập lệnh chạy thực tế (`746/746` Backend, `9/9` FE `tsx`, `12/12` `run_all_tests.mjs` phần Web + `vite build`, `8+5x` Live PW, `14/14` RBAC, `28/28` Mobile Vitest + `tsc`); không gộp kết quả giả định vào số liệu sống.

### 2. Bảng quyết định tổng hợp cần Khánh chốt

| Hạng mục cần quyết định | Bối cảnh & Rủi ro đã xác minh | Lựa chọn đề xuất cho Khánh | Tác động nếu phê duyệt |
| :--- | :--- | :--- | :--- |
| **1. Phê duyệt chạy thử Gemini thật (`AB_COMPARE`) trên stack cô lập** | `LLM_PRESET` đã khóa chặt không cho sinh chữ tự do khi có căn cứ; PII được băm SHA-256 ở cache key; runner hỗ trợ pacing `4000ms` chống `429`. Hiện chưa có số đo độ trễ và phiếu chấm mù thật (`REAL_sheet`). | Cung cấp `BENCH_GEMINI_API_KEY` dùng riêng trong env cô lập và cho phép chạy 1 lượt `VERIFY02_MODE=AB_COMPARE` (`n=30`, cờ mặc định trong repo vẫn `false`). | Sinh `verify02_blind_30_REAL_sheet.csv` để Khánh chấm mù thắng/hòa/thua và đo `wordingLatencyMs`, số lần fallback/429 thật. |
| **2. Chốt đánh giá mù `v4` hay chấp nhận Recheck `83/84` trên `v3`** | Biên bản mù `v3` chính thức giữ ở `75/84` (`89.29%`, `< 90%`). Sau khi sửa ranh giới tiền và `V3-09/13/63`, chạy lại trên chính spec `v3` đạt `83/84` (`98.81%`, còn `V3-29`), nhưng đây là kiểm thử lại (non-blind). | Tạo bộ `v4` độc lập mới (~80+ câu mới, kèm xử lý hoặc ghi nhận `V3-29` nếu cần) nếu yêu cầu chặt tỷ lệ mù `>= 90%`; hoặc chốt kết quả Recheck làm căn cứ nội bộ trước khi bật M4. | Bảo đảm tính khách quan thống kê trước khi nghiệm thu cuối cùng. |
| **3. Sắp xếp lịch nghiệm thu Mobile trên thiết bị thật (M4)** | Mobile mới qua `179/179` Vitest + `tsc`; chưa kiểm tra UX thực tế, audio/TTS, đọc nguồn và mạng di động với API cô lập/thử. | Bố trí thiết bị Android/iOS nối API thử chạy bộ ca chuẩn cùng phiên bản Web để đóng M4. | Hoàn tất tiêu chí đồng bộ Web ↔ Mobile trên thiết bị thật. |
| **4. Hướng xử lý lỗi RAG có sẵn `HTRAP-30`** | `HTRAP-30` trả `ANSWER TTHC-BT-01` thay vì `ABSTAIN` tồn tại từ mốc `develop@aafca68` và `52aef54` (`0/112` parity xác nhận không do lớp hiển thị gây ra). | Mở 1 nhánh/task `bugfix/rag-htrap30-threshold` riêng cho tầng matcher/RAG, tách khỏi gói sửa hội thoại M2–M4. | Giữ sạch phạm vi lớp hiển thị M1–M3, không trộn sửa ngưỡng RAG. |
| **5. Dữ liệu DB lõi `smartward-postgres` bị lệch 1 thủ tục `TTHC-BT-01` và 4 file review untracked** | DB lõi có chunk `TTHC-BT-01_V27_*` khác seed sạch `V27` (`RAG-DIR-001` lệch khi so lịch sử, `111/112` khớp); 4 file review `docs/design/SMARTWARD_CHAT_M2_M4_*.md` chưa track vẫn còn trong working tree. | Xác nhận giữ nguyên DB lõi hay reset theo seed sạch `V27` ở phiên bảo trì riêng; và xác nhận có cần lưu/xóa 4 file review untracked hay giữ làm hồ sơ đối chiếu. | Giữ worktree và DB phát triển nhất quán với benchmark sạch. |
