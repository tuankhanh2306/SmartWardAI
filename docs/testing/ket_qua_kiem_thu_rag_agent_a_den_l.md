# Báo Cáo Kiểm Thử RAG & UX Vùng Xám — Nhánh `bugfix/rag-gray-zone-ux`

> **Tài liệu này nằm đúng chuẩn tại `docs/testing/ket_qua_kiem_thu_rag_agent_a_den_l.md`.** Không chứa số liệu suy đoán; mọi hạng mục chưa đo trên cloud thật đều để trống kèm nguyên nhân.

---

## 1. Kiểm thử Backend JDK 21 & Docker Testcontainers

- **Môi trường:** Eclipse Temurin JDK `21.0.13.1 LTS` (`C:\Users\ASUS\.jdks\temurin-21-official`), Docker Desktop Engine `29.10.1` (`pgvector/pgvector:pg16`, `redis:7.2.5-alpine`), tham số JVM `-DargLine=-Dapi.version=1.44` (để `docker-java`/Testcontainers tương thích Docker Engine `29.x` vốn yêu cầu API tối thiểu `>= 1.44`).
- **Kết quả `mvn test` toàn bộ:**
  - **`Tests run: 667, Failures: 0, Errors: 0, Skipped: 0`** (`BUILD SUCCESS`).
  - `RealDatabaseAndRedisBootSmokeTest` **chạy thật trên PostgreSQL + Flyway V1..V36 + Hibernate `ddl-auto=validate` + Redis 7.2.5** (không bị skip) và **PASS `2 / 2`**.

### Đoạn log boot thành công của `RealDatabaseAndRedisBootSmokeTest`
```text
2026-12-07 08:19:33.069 [main] [SYSTEM] INFO  v.e.u.s.s.RealDatabaseAndRedisBootSmokeTest - Starting RealDatabaseAndRedisBootSmokeTest using Java 21.0.13.1 with PID 30248 (started by ASUS in E:\SmartWardAI-rag-gray-zone-ux\backend)
2026-12-07 08:19:34.474 [main] [SYSTEM] INFO  com.zaxxer.hikari.pool.HikariPool - SmartWardProdHikariCP - Added connection org.postgresql.jdbc.PgConnection@67ab0e41
2026-12-07 08:19:34.518 [main] [SYSTEM] INFO  org.flywaydb.core.FlywayExecutor - Database: jdbc:postgresql://localhost:55208/smartward_it_db (PostgreSQL 16.15)
2026-12-07 08:19:38.139 [main] [SYSTEM] INFO  o.s.o.j.LocalContainerEntityManagerFactoryBean - Initialized JPA EntityManagerFactory for persistence unit 'default'
2026-12-07 08:19:40.185 [main] [SYSTEM] INFO  v.e.u.s.s.RealDatabaseAndRedisBootSmokeTest - Started RealDatabaseAndRedisBootSmokeTest in 7.136 seconds (process running for 38.321)
2026-12-07 08:19:41.318 [main] [SYSTEM] INFO  v.e.u.s.rag.ProcedureDataSeeder - Non-destructive procedure seeding completed: 3 new procedures inserted.
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 12.66 s -- in vn.edu.uth.smartward.security.RealDatabaseAndRedisBootSmokeTest
```

---

## 2. Xác minh `DataRetentionCleanupWorker`, `@MockBean AgentTraceRepository` & Boot profile `prod`

- `DataRetentionCleanupWorker` (`vn.edu.uth.smartward.common.DataRetentionCleanupWorker`) **đã có sẵn trên nhánh `develop`** (từ commit `c04e075`).
- Trong `FullSpringContextSmokeTest`, cấu hình `@SpringBootTest` cố ý loại trừ `DataSourceAutoConfiguration`, `HibernateJpaAutoConfiguration`, `FlywayAutoConfiguration`, `JpaRepositoriesAutoConfiguration` và `RedisAutoConfiguration` (`spring.autoconfigure.exclude`), nên mọi `*Repository` đều phải khai báo `@MockBean` khi chạy unit smoke test không DB. Đây là thiếu sót pre-existing trong test mock sau khi `DataRetentionCleanupWorker` tiêm `AgentTraceRepository`, **không phải** thiếu bean khi chạy thật.
- **Kiểm chứng boot thật ở profile `prod`** (không `@MockBean`, dùng PostgreSQL `16` + Redis `7.2.5` + MinIO thật, DB cô lập `smartward_bugfix_verify`, `SPRING_PROFILES_ACTIVE=prod`):
  - Flyway chạy 35 migration lên `v36`, Hibernate `ddl-auto=validate` hợp lệ, Spring Data JPA tự khởi tạo `AgentTraceRepository` bình thường:
    ```text
    2026-12-07 08:21:01.794 [main] [SYSTEM] INFO  o.f.core.internal.command.DbMigrate - Successfully applied 35 migrations to schema "public", now at version v36 (execution time 00:01.272s)
    2026-12-07 08:21:08.055 [main] [SYSTEM] INFO  v.e.u.smartward.SmartWardApplication - Started SmartWardApplication in 13.838 seconds (process running for 14.401)
    ```
  - `GET /api/v1/health` trả `200 OK`: `{"success":true,"data":{"application":"SmartWard AI Backend","status":"UP"}}`.
  - Tuy nhiên ở bước `ProcedureDataSeeder` đồng bộ 322 chunks sang `gemini-embedding-001`, Gemini Free Tier báo vượt hạn mức token/phút (**HTTP `429 TOO_MANY_REQUESTS`**, `EmbedContentTokensPerMinutePerProjectPerModel-FreeTier`, `limit: 30000`) sau **75 / 322 chunks** (157+ lỗi `429` liên tiếp cho phần còn lại), nên không thể chạy trọn bộ 110 request (`80 RQ1 + 30 latency`) qua Gemini API Free Tier trong một lượt.

---

## 3. Phân tích 17 câu "từ chối nhầm" + 3 câu "hỏi làm rõ nhầm" của Web Client & Đánh giá Rò rỉ nhãn (RQ1)

### 3.1. Nguyên nhân chung
- Tệp `frontend/src/services/legalKnowledgeBase.ts` **chỉ chứa `13` thủ tục** cơ bản (so với **`40` thủ tục** trong `data-pipeline/rag-dataset/ground-truth.json` và `AN_GIANG_40_PROCEDURES` của Mobile). `27` mã thủ tục không có mặt trong Web KB.
- Toàn bộ **3 câu hỏi làm rõ nhầm** và **16/17 câu từ chối nhầm** phát sinh trực tiếp do thiếu `27` thủ tục này trong bộ fallback phía trình duyệt (không phải lỗi ngưỡng `0.08` hay `isShortOrVagueQuery`). Câu còn lại (`RAG-DIR-039`) có mô tả dài chứa cụm `"Tòa án"` nên `checkOutOfScopeQuery` phân loại sang OOS *Tòa án nhân dân*. Không bổ sung từ khóa/thủ tục theo kiểu chép đề từ 65 câu để tránh rò rỉ nhãn.

### 3.2. Danh sách chi tiết 3 câu CLARIFY nhầm & 17 câu ABSTAIN nhầm trên Web Client (`gap = 0.08`)

| Nhóm lỗi | Mã câu | Mã TTHC kỳ vọng | Hành vi Web Client | Top-1 / Top-2 (Web KB 13 TTHC) | Nguyên nhân cụ thể |
| :--- | :--- | :--- | :--- | :--- | :--- |
| CLARIFY (1/3) | `RAG-DIR-008` | `TTHC-CR-02` | `AMBIGUOUS_GAP(0.000)` | `TTHC-CR-01:0.980` vs `TTHC-HT-03:0.980` | Web KB thiếu `TTHC-CR-02` (*Liên thông khai tử - xóa thường trú*), nên cả thường trú và khai tử cùng đạt `0.980`. |
| CLARIFY (2/3) | `RAG-DIR-011` | `TTHC-CR-05` | `AMBIGUOUS_GAP(0.000)` | `TTHC-CR-01:0.980` vs `TTHC-HT-03:0.980` | Mã cũ `TTHC-CR-05` (đã deprecated trên DB); Web KB không có thủ tục liên thông nên hòa điểm `0.980`. |
| CLARIFY (3/3) | `RAG-DIR-022` | `TTHC-CT-06` | `AMBIGUOUS_GAP(0.005)` | `TTHC-HT-03:0.718` vs `TTHC-HT-01:0.713` | Web KB thiếu `TTHC-CT-06` (*Ghi vào Sổ hộ tịch việc hộ tịch nước ngoài*); câu hỏi liệt kê cả *khai sinh* và *khai tử* nên hai TTHC này gần bằng điểm nhau (`gap=0.005 < 0.08`). |
| ABSTAIN (1/17) | `RAG-DIR-016` | `TTHC-CR-10` | `ABSTAIN(max=0.195)` | `TTHC-HT-01:0.195` | Web KB thiếu `TTHC-CR-10` (*Xác nhận thông tin hộ tịch*). |
| ABSTAIN (2/17) | `RAG-DIR-020` | `TTHC-CT-04` | `ABSTAIN(max=0.150)` | `TTHC-HT-01:0.150` | Web KB thiếu `TTHC-CT-04` (*Chứng thực văn bản phân chia di sản*). |
| ABSTAIN (3/17) | `RAG-DIR-023` | `TTHC-CT-07` | `ABSTAIN(max=0.225)` | `TTHC-HT-01:0.225` | Web KB thiếu `TTHC-CT-07` (*Chứng thực văn bản từ chối nhận di sản*). |
| ABSTAIN (4/17) | `RAG-DIR-024` | `TTHC-CT-08` | `ABSTAIN(max=0.160)` | `TTHC-HT-01:0.160` | Web KB thiếu `TTHC-CT-08` (*Chứng thực di chúc*). |
| ABSTAIN (5/17) | `RAG-DIR-025` | `TTHC-DC-01` | `ABSTAIN(max=0.125)` | `TTHC-CR-01:0.125` | Web KB thiếu `TTHC-DC-01` (*Đăng ký biến động đất đai*). |
| ABSTAIN (6/17) | `RAG-DIR-026` | `TTHC-DC-02` | `ABSTAIN(max=0.107)` | `TTHC-CR-01:0.107` | Web KB thiếu `TTHC-DC-02` (*Đăng ký đất đai / cấp GCN lần đầu*). |
| ABSTAIN (7/17) | `RAG-DIR-031` | `TTHC-HT-05` | `ABSTAIN(max=0.188)` | `TTHC-HT-01:0.188` | Web KB thiếu `TTHC-HT-05` (*Đăng ký nhận cha, mẹ, con có yếu tố nước ngoài*). |
| ABSTAIN (8/17) | `RAG-DIR-032` | `TTHC-HT-06` | `ABSTAIN(max=0.167)` | `TTHC-HT-01:0.167` | Web KB thiếu `TTHC-HT-06` (*Đăng ký giám hộ*). |
| ABSTAIN (9/17) | `RAG-DIR-033` | `TTHC-HT-07` | `ABSTAIN(max=0.136)` | `TTHC-HT-01:0.136` | Web KB thiếu `TTHC-HT-07` (*Chấm dứt giám hộ có yếu tố nước ngoài*). |
| ABSTAIN (10/17) | `RAG-DIR-038` | `TTHC-HT-12` | `ABSTAIN(max=0.131)` | `TTHC-HT-01:0.131` | Web KB thiếu `TTHC-HT-12` (*Thay đổi, cải chính hộ tịch có yếu tố nước ngoài*). |
| ABSTAIN (11/17) | `RAG-DIR-039` | `TTHC-XD-01` | `OOS:Tòa án nhân dân có thẩm quyền` | — | Web KB thiếu `TTHC-XD-01` (dữ liệu Đà Nẵng cũ); câu dài chứa từ `"Tòa án"` kích hoạt rule chuyển hướng Tòa án. |
| ABSTAIN (12/17) | `RAG-DIR-040` | `TTHC-XD-02` | `ABSTAIN(max=0.118)` | `TTHC-HT-11:0.118` | Web KB thiếu `TTHC-XD-02` (dữ liệu Đà Nẵng cũ). |
| ABSTAIN (13/17) | `RAG-NAT-013` | `TTHC-CT-04` | `ABSTAIN(max=0.129)` | `TTHC-HT-01:0.129` | Web KB thiếu `TTHC-CT-04` (*Văn bản phân chia di sản*). |
| ABSTAIN (14/17) | `RAG-NAT-018` | `TTHC-BT-05` | `ABSTAIN(max=0.112)` | `TTHC-HT-01:0.112` | Web KB thiếu `TTHC-BT-05` (*Trợ cấp xã hội đột xuất / hỗ trợ mai táng*). |
| ABSTAIN (15/17) | `RAG-NAT-019` | `TTHC-DC-01` | `ABSTAIN(max=0.131)` | `TTHC-CR-01:0.131` | Web KB thiếu `TTHC-DC-01` (*Biến động đất đai*). |
| ABSTAIN (16/17) | `RAG-NAT-020` | `TTHC-DC-02` | `ABSTAIN(max=0.162)` | `TTHC-BT-01:0.162` | Web KB thiếu `TTHC-DC-02` (*Xác nhận đất không tranh chấp / GCN lần đầu*). |
| ABSTAIN (17/17) | `RAG-NAT-024` | `TTHC-CT-07` | `ABSTAIN(max=0.171)` | `TTHC-HT-01:0.171` | Web KB thiếu `TTHC-CT-07` (*Từ chối nhận di sản thừa kế*). |

### 3.3. Nhận định rò rỉ nhãn (Label Leakage) trên Client
- **Mobile Offline (`mobile/src/core/legalKnowledgeBase.ts`):** `AN_GIANG_40_PROCEDURES` chứa `procedureName` chuẩn trùng với 40 câu `RAG-DIR-001..040` (hàm chấm điểm tách từ `procedureName` để so khớp) và **`44/65` câu hợp lệ của `ground-truth.json` có cụm từ xuất hiện nguyên văn trong `keywords`**. Do trùng phân phối mạnh giữa danh mục từ khóa tĩnh và tập kiểm thử, **điểm `65/65` của Mobile Offline có rò rỉ cấu trúc/nhãn và không có giá trị đánh giá khả năng tổng quát hóa độc lập** (chỉ chứng minh khớp tốt với danh mục đã lập chỉ mục sẵn).
- **Web Client (`frontend/src/services/legalKnowledgeBase.ts`):** Chỉ lập chỉ mục 13 thủ tục cốt lõi nên không bị chép đáp án cho 27 thủ tục còn lại.

---

## 4. Kết quả RQ1 (`65` hợp lệ + `15` bẫy) qua Endpoint RAG thật của Backend (`POST /api/v1/rag/ask`)

- **Cấu hình thực thi:** Container nhánh `bugfix/rag-gray-zone-ux` (profile `e2e`) kết nối trực tiếp PostgreSQL 16 (`pgvector`, HNSW, 322 chunks), Redis 7.2.5 và `smartward-ai-sidecar`.
- **Embedding đang dùng:** **`bkai_pho_bert_ft_v1` (PhoBERT INT8 ONNX qua `SidecarAiModelClient`)**.
- **Sinh câu trả lời (LLM):** **`DeterministicMockAiClient`** (do Gemini Free Tier bị HTTP `429` khi dùng `prod`, nên chỉ số `llm` dưới đây là template nội bộ, **chưa phản ánh độ trễ cloud Gemini**).

| Nhóm RQ1 | Tổng câu | Không abstain / Trả lời (`ANSWER`) | Khớp đúng `procedureCode` | Hỏi làm rõ (`CLARIFY_NEAR_TIE`) | Từ chối / Vùng xám (`GRAY_ZONE_HITL` / `OOS`) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Câu hợp lệ (`isInScope=true`) | 65 | 12 *(11 `GROUNDED_ANSWER` + 1 `RAG-DIR-039` redirect Tòa án)* | 8 / 11 | 24 *(0 vào HITL)* | 29 *(27 `GRAY_ZONE_HITL_QUEUED`, 2 ngoài vùng)* |
| Câu bẫy (`isInScope=false`) | 15 | **0** (**FAR = 0.0%**) | — | 1 (`RAG-OOS-013`, không HITL) | 14 (`OUT_OF_SCOPE_ABSTAIN`) |

- **Độ trễ `[RAG_TIMING]` trên 79 câu qua pipeline RAG** *(câu `RAG-DIR-039` redirect Tòa án trước bước RAG)*:
  - `rewrite`: mean **`0.09 ms`**, p95 **`0 ms`** (`max 5 ms`)
  - `embed` (`bkai_pho_bert_ft_v1`): mean **`16.19 ms`**, p95 **`25 ms`** (`max 52 ms`)
  - `retrieval` (pgvector + FTS): mean **`20.96 ms`**, p95 **`24 ms`** (`max 77 ms`)
  - `llm` *(mock template profile `e2e`)*: mean **`0.06 ms`**, p95 **`1 ms`**
  - `total` (`[RAG_TIMING]`): mean **`49.77 ms`**, p95 **`61 ms`** (`max 184 ms`; HTTP wall-clock `n=80`: mean **`65.08 ms`**, p95 **`83.19 ms`**)

---

## 5. Đo độ trễ thật `10 lần × 3 câu` trên Backend (100% cache-miss)

Trước mỗi lượt trong 10 lần gọi đều xóa `smartward:cache:rag:*` trong Redis để bảo đảm đo đúng pipeline thật (`bkai_pho_bert_ft_v1` ONNX + PostgreSQL pgvector):

| Loại câu hỏi | Outcome (`10/10`) | `rewrite` mean / p95 (ms) | `embed` mean / p95 (ms) | `retrieval` mean / p95 (ms) | `llm` *(mock e2e)* mean / p95 (ms) | `total` `[RAG_TIMING]` mean / p95 (ms) | HTTP wall-clock mean / p95 (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `"làm giấy"` (mơ hồ) | `CLARIFY_SHORT_VAGUE` | 0.0 / 0 | 0.0 / 0 | 0.0 / 0 | 0.0 / 0 | **2.8 / 4** | 16.95 / 22.96 |
| Câu hợp lệ đầy đủ (`RAG-DIR-017` — Chứng thực bản sao) | `GROUNDED_ANSWER` | 0.0 / 0 | **15.7 / 17** | **20.5 / 21** | 0.1 / 0 | **40.6 / 42** | 50.55 / 58.69 |
| Câu vùng xám (`RAG-DIR-013` — Khai báo tạm vắng, `sim ≈ 0.672`) | `GRAY_ZONE_HITL_QUEUED` | 0.1 / 0 | **13.3 / 15** | **21.1 / 22** | 0.0 / 0 | **42.9 / 45** | 53.48 / 58.54 |

- **Độ trễ `prod` (Gemini `gemini-embedding-001` + LLM Gemini cloud):** **Để trống** — không đo được 10×3 trên `prod` do Gemini API Free Tier báo `429 TOO_MANY_REQUESTS` (`30,000 TPM`).

---

## 6. Kiểm thử tự đánh giá nhóm A–L & Mobile/Web Client *(tự đánh giá)*

> **Ghi chú minh bạch ("tự đánh giá"):** Toàn bộ 120 câu (40 TTHC × 3 kiểu hỏi), 38 ca đại diện A–L và bộ `L06` TTS ở bảng dưới đây **do agent tự chọn câu hỏi và tự chấm theo rule dự án** (*tự đánh giá*), chạy trên logic Offline/Client — **không** thay thế cho đánh giá độc lập của người dùng/GVHD.

| Bộ kiểm thử | Phạm vi & Nguồn | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| Mobile Vitest + TypeScript | `mobile/src/__tests__/*`, `tsc --noEmit` | **22/22 files, 160/160 tests PASS** | Bao gồm test timeout `AbortController`, `idempotencyKey`, `isShortOrVagueQuery`, TTS filter |
| Frontend Scripts + Build | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `vite build` | **33/33, 49/49, 44/44 PASS**, build PASS | Ngưỡng near-tie `0.08`, hiển thị 6 nút gợi ý, ẩn mã chunk `_Vxx_` |
| Web Client RQ1 (`gap=0.08`) *(tự động trên ground-truth.json)* | `intentScoring.ts` (13 TTHC) | `45/65` ANSWER đúng, `3` clarify nhầm, `17` abstain nhầm, **`0/15` bẫy sai** | Mean `2.01 ms`, p95 `3.61 ms` |
| Mobile Offline RQ1 (`gap=0.08`) *(có rò rỉ nhãn)* | `legalKnowledgeBase.ts` (40 TTHC) | `65/65` ANSWER, `0/15` bẫy sai | Mean `0.35 ms`, p95 `0.74 ms` (**không dùng để đánh giá tổng quát hóa**) |
| 40 TTHC × 3 kiểu hỏi *(tự đánh giá)* | Mobile Offline (120 câu tự sinh) | `95` Đạt, `25` Đạt một phần, `0` Không đạt | `mean = 1 ms` |
| Ma trận chọn lọc A–L *(tự đánh giá)* | 38 ca A, B, C, E, K, L + `L06` TTS | **38/38 Đạt**, `L06` PASS | Đã xác minh trên Web `/browser` (`http://127.0.0.1:8081`) bằng 4 ảnh chụp màn hình |

### Phần chưa chạy thực tế
1. Đo độ trễ 10×3 có **LLM Gemini cloud thật** (do hạn mức `429 RESOURCE_EXHAUSTED`).
2. Nhóm **H (`H01–H19`)** và hội thoại đa lượt qua REST `/api/v1/agent/chat` với dữ liệu lịch nghỉ lễ / hồ sơ thực tế.
3. Cài đặt file `.apk`/`.ipa` EAS `preview`/`production` và chụp màn hình trên thiết bị Mobile vật lý (đã xác nhận cấu hình `eas.json` và biên dịch bundle production bằng `npx expo export --platform ios`).
4. Chấm mẫu thủ công **15–20 câu nhóm A, B, G** bởi Khánh / GVHD trước khi đưa số liệu chính thức vào `.docx`.
