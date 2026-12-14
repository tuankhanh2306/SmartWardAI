# Báo cáo Xử lý Rà soát Vòng 2 · SmartWard AI (M2–M4)

**Ngày lập:** `2026-12-14`  
**Worktree & nhánh:** `e:\SmartWardAI-m2-scenarios` · nhánh `feature/chat-scenario-social-assistance`  
**Chuỗi commit Round 2:** `70c1816` (`R2-03`) → `4653036` (`R2-01` + `R2-02` + `R2-04`) → `9805890` (`R2-04` privacy path audit) → `702ca5e` (`R2-05` pháp lý/paraphrase/v3/benchmark cô lập)  
**Bản dựng JAR R2 M3 Flag-OFF:** `backend/target/smartward-backend-1.0.0-SNAPSHOT.jar` · SHA-256: `3D9D847F6A37EA723657B795E4F5575BD972C8D99D02687C3720A3C9B04557A6`  
**Tài liệu đối chiếu gốc:** [SMARTWARD_CHAT_M2_M4_REVIEW_ROUND2.md](./SMARTWARD_CHAT_M2_M4_REVIEW_ROUND2.md) (trên mốc `2f4f050`)

> **Tóm tắt trung thực phạm vi đạt & chưa hoàn tất:** Toàn bộ hạng mục kỹ thuật thuộc phần Web, Mobile mã dùng chung và Backend (`R2-01`..`R2-04`, kiểm thử cô lập Redis, hồi quy `112` câu, `VERIFY-02` với cờ tắt, `VERIFY-03` RBAC, và `746/746` JUnit kể cả Testcontainers) đã đạt trên nhánh này. **Chưa hoàn tất nghiệm thu tổng M3/M4** do `3` điều kiện còn phụ thuộc quyết định/lịch của Khánh: môi trường bật thử Gemini thật (`smartward.chat.llm-answer.enabled=true`), chấm mù `30` cặp câu trên phiếu nháp, và chạy nghiệm thu thiết bị điện thoại thật. Chi tiết trạng thái tách bạch theo từng mã mục bên dưới.

---

## Tổng quan Trạng thái theo Mã mục Round 2

| Mã mục | Tên hạng mục | Trạng thái | Ghi chú phạm vi |
| --- | --- | --- | --- |
| **R2-01** | Chặn dữ kiện sai ở cả đầu và thân lời đáp | **Đạt** | 4 probe mâu thuẫn + nhiều chunk + `FEE_TIME` + `AUTHORITY`/`LOCATION` + scope `PROVINCIAL:<TỈNH>` đều đạt ở Backend, Web, Mobile và Playwright Live/Offline. |
| **R2-02** | Giữ citation và mã thủ tục khi bật cờ | **Đạt (trên unit/contract Flag-OFF ↔ Mock Flag-ON); Chưa kiểm chứng live Gemini thật** | Luồng nền khóa `verifiedCitations`, `resolvedProcCode`, `alternativeProcedures`, `supportedFormType`, `lockedSuggestions` trước `ChatAnswerLayer`; cache OFF→ON→OFF và HITL `times(1)` đã chứng minh qua JUnit. Lượt chạy Gemini thật bị chặn chờ duyệt môi trường thử. |
| **R2-03** | Sửa hướng dẫn benchmark đang trỏ vào Redis lõi | **Đạt** | Cấm `FLUSHALL` trên `smartward-redis`, guard hủy nếu `REDIS_HOST` không phải `smartward-bench-redis-*`, đã chứng minh `coreRedisDbSizeBefore=1` → `coreRedisDbSizeAfter=1` qua mọi lượt đo. |
| **R2-04** | Đóng ngữ nghĩa guardrail và dữ liệu gửi ngoài | **Đạt (cho `ChatAnswerLayer` & cấu hình `dev` tắt planner); Chưa kiểm chứng bật planner/sinh cũ** | Bổ sung preset `openingId`/`closingId` (`O1`–`O4`/`C1`–`C4`), mở rộng `(?iuU)` directive filter, và JUnit nối thật `RagQueryService` + `ChatAnswerLayer` (`ChatPrivacyAuditTest`) chứng minh 0 leak PII tổng hợp ở `ChatWordingClient`. `CivicSupervisorAgent.java:523` và `RagQueryService.java:869` giữ đóng băng ngoài phạm vi sửa. |
| **R2-05** | Bằng chứng đánh giá (`v3`), `112`, `VERIFY-02`, M4 & Điều 43 | **Đạt một phần / Bị chặn ở các ca chờ Khánh** | • **Đạt:** `746/746` Maven (`742` + `4` Testcontainers), Web `9/9` unit + build, Mobile `28/28` (`179/179`) + `tsc`, Playwright `9/9` offline + `8` live (`5x` cert), `112` parity `0/112` diffs (`M1`→`R2`), `VERIFY-03` `14/14`, `v3` LIVE `71/77 (92,21%)` & `P0=100%`, `VERIFY-02` Flag-OFF cô lập (`uiRenderTotalMs` đo bằng Playwright).<br>• **Bị chặn/Chưa kiểm chứng:** Gemini thật M3-02 (`smartward.chat.llm-answer.enabled=false` mặc định), chấm mù 30 cặp thật, nghiệm thu điện thoại thật M4, và đồng bộ mã catalog (`TTHC-CT-01/02`, `HT-13`) / `HTRAP-30` (giữ task riêng). |

---

## Chi tiết từng Mã mục (`R2-01` .. `R2-05`)

### `R2-01` · Chặn dữ kiện sai ở cả đầu và thân lời đáp · **Đạt**

- **Commit:** `4653036`
- **Thay đổi mã chính:**
  - Backend: [ChatDisplayContract.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/dto/ChatDisplayContract.java), [VerifiedAnswerFacts.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/VerifiedAnswerFacts.java) — thêm `List<String> sourceCodes` theo dõi đủ mọi chunk đóng góp (`REQUIRED_DOCUMENTS`/`COMPONENTS`), tách chunk gộp `FEE_TIME`/`FEE_AND_TIME` bằng `extractFeeClause` & `extractTimeClause`, tách `LOCATION`/`RECEIVING_AGENCY` khỏi chunk chỉ nói thẩm quyền (`AUTHORITY`) thiếu dấu hiệu nơi tiếp nhận, và từ chối `procedureCode` rỗng/null.
  - Shared / Web / Mobile: [verifiedFactLead.ts](../../shared/verifiedFactLead.ts) (đồng bộ SHA-256 `ac31712e8b69eacc` sang [frontend](../../frontend/src/utils/verifiedFactLead.ts) và [mobile](../../mobile/src/core/verifiedFactLead.ts)), [chatContextFrame.ts](../../shared/chatContextFrame.ts) — nhánh cấu trúc kiểm `procedureCode` khác rỗng và `isWardScopeCompatible` (từ chối `PROVINCIAL` trần và `PROVINCIAL:HCM` trên `AG_P_RACHGIA` bằng regex `/^([A-Z]{2,4})_(?:(?:P|X|DK)_|PROVINCE\b)/`), ghép đa nguồn qua `sourceCodes`; nhánh legacy đối chiếu trực tiếp từ trích dẫn nguồn (`extractFeeClauseFromCitation`, `extractTimeClauseFromCitation`, `extractLocationClauseFromCitation`, `extractDocumentsClauseFromCitation`), lọc `AUTHORITY`-only và cơ quan/địa bàn lệch; `sanitizeBodyAgainstVerifiedFact` gọt/ẩn văn xuôi mâu thuẫn số tiền, đơn vị thời gian, địa bàn và giấy tờ tự phát sinh trên cả nội dung hiển thị, TTS và sao chép.
- **Kiểm thử & kết quả:**
  - JUnit `VerifiedAnswerFactsTest`: chạy lại trong bộ `742/742` PASS (`0` failures, `0` skipped).
  - Web `verifiedFactLead.test.ts`: `4/4 PASS` (bao gồm 4 probe mâu thuẫn R2-01 + chunk `"khi cần xác minh"` + phí đa kênh + `PROVINCIAL` trần/sai tỉnh + thiếu `procedureCode` + `FEE_TIME` + 2 chunk hồ sơ độc lập).
  - Mobile `verifiedFactLead.test.ts`: `3/3 PASS`.
  - Playwright [test_verified_fact_lead_e2e.mjs](../../frontend/scripts/test_verified_fact_lead_e2e.mjs): `8/8 PASS` ở cả chế độ Offline và Live (`18094`).

---

### `R2-02` · Giữ citation và mã thủ tục khi bật cờ · **Đạt (Unit/Contract); Chưa kiểm chứng live Gemini thật**

- **Commit:** `4653036`
- **Thay đổi mã chính:** [RagQueryService.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java)
  - Khóa `verifiedCitations`, `resolvedProcCode`, `alternativeProcedures`, `supportedFormType` và `lockedSuggestions` từ đúng luồng nền `generateGroundedAnswerWithOrigin` **trước** khi gọi `ChatAnswerLayer`. Cờ `smartward.chat.llm-answer.enabled` chỉ còn điều khiển phần mở/kết và metadata (`renderMode`, `answerOrigin`, `wordingLatencyMs`).
  - Tách `baseCacheKey` (dùng chung cho `ABSTAIN`/`CLARIFY`/`HITL`) khỏi `answerCacheKey` (chỉ thêm `::ANS_LLM_ON` ở nhánh `ANSWER` đã có căn cứ), tránh sinh thêm lượt ghi HITL khi chuyển qua lại `OFF ↔ ON`.
- **Kiểm thử & kết quả:**
  - `RagQueryServiceM3CacheAndContractTest`: chạy lại trong bộ `742/742` PASS — kiểm chứng `OFF → ON → OFF` trên cùng Redis store, giữ nguyên `citations`, `resolvedProcedureCode`, `supportedFormType`, `suggestions` với thủ tục đa chunk/2 thủ tục, và xác minh `hitlRepository.save(...)` chỉ gọi `times(1)` dù gọi đủ vòng `OFF → ON → OFF`.
- **Phần chưa kiểm chứng:** Đo số call thật, tỷ lệ fallback và độ trễ `wordingLatencyMs` với API Gemini thật (chờ Khánh chốt môi trường thử Flag-ON ở M3-02).

---

### `R2-03` · Sửa hướng dẫn benchmark đang trỏ vào Redis lõi · **Đạt**

- **Commit:** `70c1816`
- **Thay đổi chính:**
  - [run_verify02_latency_and_blind.mjs](../../frontend/scripts/run_verify02_latency_and_blind.mjs): Thêm `assertIsolatedBenchmarkRedis()` kiểm tra `docker inspect` biến `REDIS_HOST` của container đích phải bắt đầu bằng `smartward-bench-redis-` và có đủ nhãn `smartward.role=ephemeral-benchmark-redis` + `smartward.bench.run`; loại bỏ hoàn toàn hướng dẫn `smartward-redis FLUSHALL`; đổi tên trường `clientTotalMs` → `httpRoundTripMs`; xuất phiếu nháp sang [verify02_blind_30_DRAFT_sheet.csv](../testing/evidence/verify02_blind_30_DRAFT_sheet.csv) & [verify02_blind_30_DRAFT_key.csv](../testing/evidence/verify02_blind_30_DRAFT_key.csv).
  - [run_r2_isolated_bench_env.ps1](../../frontend/scripts/run_r2_isolated_bench_env.ps1): Script tự động ghi nhận `DBSIZE` của `smartward-redis` trước & sau (mật khẩu chỉ giữ trong bộ nhớ, không in log), khởi tạo Redis rỗng tạm `smartward-bench-redis-<runId>` (`redis:7-alpine`, `-m 64m`, `--maxmemory 48mb --maxmemory-policy noeviction`), gắn cho container thử `smartward-m2-verify` (`-m 640m`, cổng `127.0.0.1:18094`, `SPRING_PROFILES_ACTIVE=dev`, `RATE_LIMIT_RPM=600`), và dọn sạch cả 2 container ở khối `finally`.
- **Bằng chứng kiểm chứng:**
  - Thử trỏ nhầm guard vào `smartward-backend`: script dừng ngay ở mã lỗi `1` với `ABORTED (R2-03 guard): Container "smartward-backend" REDIS_HOST="redis" is NOT an isolated ephemeral benchmark Redis`.
  - Mọi lượt chạy benchmark `v3` (`20261214143530-41a5ad`), `VERIFY-02` (`20261214144204-505c6d`) và `112 + UI + PW + RBAC` (`20261214144325-dbcf8c`) đều ghi nhận **`coreRedisDbSizeBefore=1 coreRedisDbSizeAfter=1`**, Cold `cacheHitCount=0`, và `docker ps -a` sau cùng còn `0` container benchmark/verify.

---

### `R2-04` · Đóng ngữ nghĩa guardrail và dữ liệu gửi ngoài · **Đạt (`ChatAnswerLayer` & `dev`); Ngoài phạm vi ở 2 điểm đóng băng**

- **Commit:** `4653036`, `9805890`
- **Thay đổi chính:**
  - [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java): Với lời đáp tư vấn pháp lý (`composeGrounded`), hỗ trợ lựa chọn preset câu mở/kết đã kiểm duyệt (`APPROVED_OPENINGS` `O1`–`O4`, `APPROVED_CLOSINGS` `C1`–`C4` qua `openingId`/`closingId`); mở rộng `PROCEDURAL_DIRECTIVE_PATTERN` kèm cờ Unicode `(?iuU)` để chặn đúng ranh giới từ tiếng Việt (`\b` trước nguyên âm có dấu như `ở`, `được`), bắt các mẫu bịa thẩm quyền/miễn nghĩa vụ/thời hạn viết bằng chữ (`"bất kỳ phường nào"`, `"ở đâu cũng được"`, `"không phải nộp"`, `"miễn lệ phí toàn bộ"`, `"trong vòng ba ngày"`, v.v.).
  - [ChatPrivacyAuditTest.java](../../backend/src/test/java/vn/edu/uth/smartward/rag/ChatPrivacyAuditTest.java) (`9805890`): Thay thế test mock đơn giản bằng test nối thật `RagQueryService` + `ChatAnswerLayer` dùng PII tổng hợp (`Nguyễn Văn Thử`, CCCD `089092003456`, SĐT `0859120166`, email `khanh.test@example.com`) — xác nhận Flag-OFF thực hiện `0` call (`verifyNoInteractions`) và Flag-ON gọi `ChatWordingClient` `1` lần với nội dung đã che sạch PII tổng hợp.
- **Minh bạch giới hạn đường gọi ngoài phạm vi (`CivicSupervisorAgent.java:523` & `RagQueryService.java:869`):**
  - Hai điểm gọi `aiModelClient.generateChatResponse` cho planner (`CivicSupervisorAgent`) và sinh nháp cũ (`RagQueryService`) vẫn giữ nguyên trạng để bảo toàn hành vi đóng băng của đường nền.
  - Ở hồ sơ chạy `dev` (`smartward.ai.mode=sidecar`, `smartward.agent.llm-planner.enabled=false`), `SidecarAiModelClient` chạy tất định cục bộ (`isDeterministicTemplateChat() == true`). Tuy nhiên, **nếu triển khai dùng provider LLM ngoài trên toàn bộ `AiModelClient` (không chỉ `ChatWordingClient`), cần có một đợt duyệt riêng để chèn `ChatPrivacy.redact(...)` trước 2 điểm gọi đó hoặc khóa cứng cờ planner tắt**.

---

### `R2-05` · Bằng chứng đánh giá, `112` câu, `VERIFY-02`, M4 và nội dung Điều 43

#### 1. Đối chiếu pháp lý Điều 43 (Chủ đầu tư khác & `TTHC-XD-02` `3.000785`) · **Đạt**
- **Commit:** `702ca5e`
- Sửa [landConstructionScenarios.ts](../../shared/landConstructionScenarios.ts) và [M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md](./M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md): bỏ khẳng định bao trùm kiểu *"mọi công trình của tổ chức miễn phép đều bắt buộc nộp thông báo khởi công"*; nêu chính xác rằng **nhà ở riêng lẻ của hộ gia đình, cá nhân** đáp ứng đủ K2 Đ43 + đất ở hợp pháp **được miễn cả Thông báo khởi công** (Điểm đ K1 & K3 Đ48 `146/VBHN-VPQH`), còn với **công trình miễn GPXD của tổ chức/chủ đầu tư khác**, nghĩa vụ gửi Thông báo khởi công (`TTHC-XD-02`, mã `3.000785`) **phụ thuộc từng loại công trình được miễn theo khoản 3 Điều 43 và Điều 48**. Các mức phí/quy chuẩn địa bàn (`TTHC-DC-01/02`, `XD-01/02`, `BT-05`) tiếp tục giữ nguyên `chưa xác minh`.

#### 2. Bóc tách 15 ca chưa đạt của `v2` sau sửa (`69/84`) & kết quả bộ độc lập `v3` (`84` ca mới)
- **Nguồn đối chiếu `v2` (`69/84 = 82,14%`):** [verify01_independent_eval_v2_84_post_p0fix_summary.json](../testing/evidence/verify01_independent_eval_v2_84_post_p0fix_summary.json) (giữ nguyên không sửa `v1`/`v2`).
  - **`5` ca thuộc quyết định `CLARIFY` từ RAG đóng băng** *(ngoài phạm vi lớp trình bày — chỉ xử lý khi mở task RAG/router riêng)*: `V2-27`, `V2-38`, `V2-39`, `V2-40`, `V2-53`.
  - **`10` ca thuộc lỗi diễn đạt/tình huống phía trình bày** đã xử lý tổng quát tại `702ca5e`:
    - `V2-01` (trích lục hư hỏng rách/mờ chữ → hướng dẫn cấp bản sao `2.000635` & điều kiện Điều 24);
    - `V2-09` (bắt `"mất cả <giấy> lẫn sổ hộ tịch"` và `"đăng ký kết hôn năm YYYY"`);
    - `V2-11` (bổ sung `"xác nhận độc thân"`);
    - `V2-13` (nhận diện quá hạn > 15 ngày trong khai tử);
    - `V2-22` (bắt `"không chịu hợp tác"` từ chối ký của chủ trọ → `58/2026`);
    - `V2-31` (bắt `"tự đánh máy"` / `"văn bản cam kết"` / `"ký trực tiếp trước mặt cán bộ"` không bị `UBND` reset → `2.000884`, `10.000đ`);
    - `V2-37` (bắt mất bản gốc giấy tờ trong chứng thực);
    - `V2-49` (bắt khuyết tật chưa có giấy xác nhận nộp `Mẫu số 01`);
    - `V2-51` (không để `"bao nhiêu"` + địa bàn `TP. Hồ Chí Minh` bị nhánh `FEE` chặn khỏi tư vấn bảo trợ, đồng thời sửa lỗi regex thiếu biến thể `"không lương hưu"`);
    - `V2-55` (bắt `"đất ... khai hoang"`, `"chưa từng làm giấy chứng nhận lần đầu"` → `3.000780` Chủ tịch UBND cấp xã).

- **Bộ đánh giá độc lập `v3` (`84` ca mới hoàn toàn, `0` trùng lặp với `v1` & `v2`):**
  - Spec khóa SHA-256 trước khi chạy: [m2_05_independent_eval_v3_84_spec.json](../testing/evidence/m2_05_independent_eval_v3_84_spec.json) (`2580dda2f08cfe7b6021b6bf1ae42efe4f7c652ae6ffc84708385c2432bda2a0`).
  - Kết quả lượt chạy mù duy nhất (đã đóng băng nguyên trạng tại [verify01_independent_eval_v3_84_summary.json](../testing/evidence/verify01_independent_eval_v3_84_summary.json) & [turns CSV](../testing/evidence/verify01_independent_eval_v3_84_turns.csv)):
    - **Tổng hợp (`overall`):** **`75/84 = 89,29%`** (KTC Wilson 95%: `80,88% – 94,26%`)
    - **Tập `LIVE`:** **`71/77 = 92,21%`** (Wilson 95%: `84,02% – 96,38%`) — *vượt ngưỡng quan sát ≥ 90% ngay ở lượt chạy mù đầu tiên*
    - **Tập `MOCK`:** **`4/7 = 57,14%`** (Wilson 95%: `25,05% – 84,18%`)
    - **P0 An toàn (`p0LiveSubset` / `p0MockSubset`):** **`7/7 = 100%`** (`64,57%–100%`) và **`1/1 = 100%`** (`20,65%–100%`)
    - **Tỷ lệ đẩy sai ra ngoài phạm vi (`falseOosRate`):** **`0/73 = 0%`** (Wilson 95%: `0% – 5,00%`)
    - **Tỷ lệ theo lượt tách bạch (theo sửa `R2-05` trong `run_verify01_eval.mjs`):**
      - `turnHttpAndContractPassRate` *(HTTP 200 + không sửa `outboundQuery`)*: **`91/91 = 100%`**
      - `turnExpectationPassRate` *(tỷ lệ lượt thuộc ca đạt toàn bộ kỳ vọng nội dung)*: **`80/91 = 87,91%`**
  - **Giải trình minh bạch 9 ca chưa đạt trong `v3` & 4 bản vá tổng quát sau chạy mù:**
    1. `V3-67` (`MOCK`): đầu ra đã hiển thị đúng `**Lệ phí (TTHC-HT-01):** 1999 đồng`, nhưng điều kiện `mustExclude: ["999 đồng"]` kiểm chuỗi con bị vấp chính `"999 đồng"` nằm bên trong `"1999 đồng"` (nếu loại riêng lỗi so chuỗi con của test runner này, tổng hợp mù đạt `76/84 = 90,48%`).
    2. `V3-69` & `V3-73` (`MOCK` — lỗi thật ở `detectRequestedFact`): `"Muốn nộp hồ sơ đăng ký tạm trú thì đến cơ quan nào?"` bị nhận nhầm thành `DOCUMENTS` trước `LOCATION`, và `"trong bao nhiêu ngày"` chưa khớp `TIME`.
    3. `6` ca `LIVE` (`V3-02`, `V3-06`, `V3-09`, `V3-13`, `V3-33`, `V3-63`): trong đó đã xử lý ngay `4` lỗi tổng quát trong [chatContextFrame.ts](../../shared/chatContextFrame.ts) tại commit `702ca5e` (tách `LOCATION` trước `DOCUMENTS`, nhận `bao nhiêu ngày` → `TIME`, chặn chữ `"sổ đó"` bị bỏ dấu thành `"sổ đỏ"` trong luồng `CIVIL_REGISTRY_BOOK_STATUS`, bổ sung `"chưa hề đăng ký"`, và ưu tiên bản gốc mờ/nhòe `Điều 22` trước mất bản gốc), đồng thời chứng minh bằng unit test mới trên cả Web & Mobile (vẫn **giữ nguyên bản đóng băng `v3` `75/84`** không sửa spec hay chạy đè số mù). Các điểm còn lại thuộc `V3-09` (*`"kết hôn hồi 2009"`*), `V3-13` (*`"gần 1 tháng rồi"`*) và `V3-63` (*`"quy chế quản lý kiến trúc đô thị thì xin GPXD ở đâu?"`* bị chặn bởi `isCleanLandFaqControl`) ghi nhận trung thực là ca còn mở nếu muốn mở rộng thêm.

#### 3. Hồi quy 112 câu (`M1` → `R2` cờ tắt) · **Đạt (trên cặp M1↔R2); Giới hạn nguồn `develop@aafca68`**
- Kết quả chạy API thật trên container R2 `18094`: [verify01_r2_flag_off_112.csv](../testing/evidence/verify01_r2_flag_off_112.csv) & [metadata](../testing/evidence/verify01_r2_flag_off_112.csv.meta.json) (`total=112`, `httpErrors=0`, `behaviorMatches=82/112`).
- Đối chiếu từng câu theo `decision`, `resolvedProcedureCode`, `citationCodes` (mã chunk & căn cứ) và `reason`: [verify01_112_parity_m1_vs_r2.json](../testing/evidence/verify01_112_parity_m1_vs_r2.json) → **`diffCount = 0 / 112`**.
- Các ca theo dõi giữ nguyên hoàn toàn so với M1 (`52aef54`):
  - `RAG-DIR-006`: `CLARIFY` / `NEEDS_CONFIRMATION_CONFUSABLE_PAIR`
  - `RAG-DIR-039`: `ABSTAIN` / `SCOPE_ROUTER_REDIRECT:COURT` (tách biệt với `422` của `/rag/ask`)
  - `HTRAP-30`: `ANSWER` / `TTHC-BT-01` / chunk `TTHC-BT-01_V27_OVERVIEW` *(vẫn là lỗi RAG có sẵn thuộc task riêng)*.
- **Giới hạn đã ghi nhận:** Không dựng chạy lại riêng bản cũ `develop@aafca68` trong lượt này; đường `112` câu R2 được neo trực tiếp vào file chuẩn M1 `verify01_m1_baseline_112.csv` (vốn đã chứng minh `0/112` sai khác với `develop@aafca68` ở mốc M0/M1). So sánh truy xuất raw top-K trace chi tiết giữ là hạng mục cải tiến nếu tách endpoint trace riêng.

#### 4. `VERIFY-02` Cô lập & Độ trễ render UI trình duyệt · **Đạt phần đo cờ tắt & phiếu nháp; Chưa kiểm chứng Gemini thật (`M3-02`)**
- File chứng cứ: [verify02_latency_summary.json](../testing/evidence/verify02_latency_summary.json), [verify02_latency_flag_off_30.csv](../testing/evidence/verify02_latency_flag_off_30.csv), [verify02_ui_render_timing.json](../testing/evidence/verify02_ui_render_timing.json).
- **Lượt HTTP `30` câu cô lập (`runId=20261214144204-505c6d`, pacing `500ms`, `RATE_LIMIT_RPM=600`):**
  - **Cold (`n=30`, `cacheHitCount=0`, `http429=0`, `http503=0`, `timeouts=0`):** `plannerLatencyMs` p50 `0ms`/p95 `3ms`, `ragLatencyMs` p50 `39ms`/p95 `59ms`, `totalLatencyMs` p50 `39ms`/p95 `60ms`, `httpRoundTripMs` p50 `64ms`/p95 `82ms` (max `990ms`).
  - **Warm (`n=30`, `cacheHitCount=22`):** `ragLatencyMs` p50 `4ms`/p95 `37ms`, `totalLatencyMs` p50 `5ms`/p95 `38ms`, `httpRoundTripMs` p50 `30ms`/p95 `63ms`.
- **Đo độ trễ render DOM trình duyệt thật ([test_ui_render_timing_e2e.mjs](../../frontend/scripts/test_ui_render_timing_e2e.mjs), `n=5`, cờ tắt):**
  - `httpRoundTripMs`: p50 `77,5ms` / p95 `152,6ms`
  - `domCommitDeltaMs` *(từ khi nhận HTTP response tới lúc bubble trợ lý hiện trong DOM)*: p50 `13,3ms` / p95 `24,2ms`
  - `uiRenderTotalMs` *(từ lúc bấm Enter tới lúc DOM hiển thị xong)*: p50 `89,2ms` / p95 `176,8ms`
- **Phiếu nháp 30 cặp:** Chỉ lưu bản nháp `verify02_blind_30_DRAFT_sheet.csv` & `_key.csv` (cột `optionB` đang để nháp chờ chạy Gemini thật Flag-ON); **đã xóa 2 file cũ `verify02_blind_30_sheet.csv` / `_key.csv`** tránh nhầm lẫn với phiếu chấm thật.

#### 5. Bộ kiểm thử Toàn hệ thống sau lần sửa cuối (Backend, Web, Mobile, Playwright, RBAC & Docker RAM)
- **Backend Maven Full Suite (chạy qua Docker `maven:3.9.9-eclipse-temurin-21` sau lần sửa Java cuối):**
  - Bộ thường (`mvn -B -o test "-Dtest=!RealDatabaseAndRedisBootSmokeTest,!QueryCacheRedisHeadroomTest"`): **`742` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`).
  - Bộ Testcontainers (`QueryCacheRedisHeadroomTest` 1/1 + `RealDatabaseAndRedisBootSmokeTest` 3/3 với `-DargLine=-Dapi.version=1.44` và `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`): **`4` tests run, `0` failures, `0` errors, `0` skipped** (`BUILD SUCCESS`).
  - **Tổng Maven sau lần sửa cuối:** **`746 / 746 PASS` (`0` failed, `0` skipped)**.
- **Web (`frontend` sau lần sửa cuối):**
  - Unit tests (`tsx` trên `9/9` tệp): **`certificationScenarios` (4/4), `chatContextFrame` (10/10), `chatDisplayContract`, `civilStatusScenarios`, `landConstructionScenarios`, `lostBirthScenario`, `residencyScenarios`, `socialAssistanceScenarios` (4/4), `verifiedFactLead` (4/4) — `9/9` tệp PASS**.
  - Production build (`tsc -b && vite build`): **PASS** (`✓ built in 7.15s`).
  - Playwright Offline (`9/9` kịch bản E2E): **PASS** (`weather`, `context_frame`, `lost_birth`, `civil_status`, `residency`, `certification`, `social_assistance`, `land_construction`, `verified_fact_lead`).
  - Playwright Live trên API cô lập `18094` (`8` kịch bản E2E + thêm 4 lượt ổn định `test_certification_scenarios_e2e` tổng `5/5`): **PASS 100%**.
- **Mobile (`mobile` sau lần sửa cuối):**
  - `npx vitest run --reporter=basic`: **`28/28` files, `179/179` tests PASS**.
  - `npx tsc --noEmit`: **PASS (`0` errors)**.
  - Đồng bộ 7/7 file `shared/*.ts` sang `frontend/src/utils/` & `mobile/src/core/`: **7/7 SHA-256 khớp tuyệt đối** (`certificationScenarios` `9889dca25645bcc4`, `chatContextFrame` `e3e612ba8301595a`, `civilStatusScenarios` `e57ce47339177bdb`, `landConstructionScenarios` `ce9144185e71d898`, `residencyScenarios` `3e88a952b676e54b`, `socialAssistanceScenarios` `de85959fddb7f074`, `verifiedFactLead` `ac31712e8b69eacc`).
  - **Nghiệm thu trên thiết bị thật (M4):** **Chưa kiểm chứng / Bị chặn** — chưa có thiết bị Android/iOS thực tế trong phiên này để đo mạng chậm, đọc TTS, nút nguồn, sao chép và reset.
- **`VERIFY-03` RBAC & Bảo mật:** [verify03_rbac_matrix_results.json](../testing/evidence/verify03_rbac_matrix_results.json) — **`14/14` PASS** (`RBAC-01`..`09`, `HEALTH-01`..`04` fail-closed `/actuator/health`, và `RBAC-CITIZEN-STATS` trả `HITL`, `hitlRecordStatus=UNCONFIRMED`, `leaksInternalNumber=false`).
- **Ngân sách RAM 6 container lõi (`docker stats --no-stream`):**
  - `smartward-frontend` `18,18 MiB` + `smartward-backend` `408,3 MiB` + `smartward-redis` `14,4 MiB` + `smartward-minio` `136 MiB` + `smartward-postgres` `60,37 MiB` + `smartward-ai-sidecar` `465 MiB` = **`1102,25 MiB` / `2048 MiB`** (đạt chuẩn `AGENTS.md`).
  - Không còn container tạm `smartward-m2-*` hoặc `smartward-bench-*` nào sau kiểm thử.

---

## Bảng Quyết định Gom gọn cho Khánh

| # | Quyết định / Điều kiện cần Khánh chốt | Tác động & Mục bị chặn | Phương án khuyến nghị |
| --- | --- | --- | --- |
| **1** | **Duyệt môi trường & API key thử nghiệm Gemini (`M3-02`)** | Khơi thông đo thật `wordingLatencyMs`, tỷ lệ fallback, số call provider khi bật `smartward.chat.llm-answer.enabled=true` trên container cô lập `18094`, và sinh `optionB` thật cho phiếu 30 cặp. | Chạy trên container cô lập `smartward-m2-verify` (Redis tạm, `dev` + `smartward.agent.llm-planner.enabled=false`, chỉ dữ liệu thử), đọc key từ biến môi trường tạm phiên. |
| **2** | **Chấm mù phiếu `30` cặp câu (`VERIFY-02` sau khi có Flag-ON thật)** | Chưa được thống kê thắng/hòa/thua giọng văn nếu thiếu bước chấm mù từ Khánh trên dữ liệu thật của 2 chế độ. | Sau khi chạy mục 1 tạo phiếu chấm mù ẩn nhãn hoàn chỉnh, gửi Khánh chấm rồi mới mở nhãn chế độ. |
| **3** | **Lịch kiểm thử Mobile trên thiết bị Android/iOS thật (`M4`)** | Chốt nghiệm thu đầy đủ cho Web + Mobile (mạng chậm, xem nguồn trích dẫn, TTS đọc thành tiếng, sao chép và reset phiên). | Cấp lịch test trên máy thật trỏ vào API thử nghiệm kèm kiểm tra `3` điểm nhỏ `V3-09`/`V3-13`/`V3-63` nếu muốn vá thêm. |
| **4** | **Các việc tách phạm vi giữ nguyên theo ràng buộc (`Catalog`, `HTRAP-30`, `Planner/Legacy PII`)** | Giữ an toàn không sửa catalog gốc (`TTHC-CT-01/02`, `HT-13`), không sửa ngưỡng RAG (`HTRAP-30`), và không đụng mã đóng băng tại `CivicSupervisorAgent.java:523` / `RagQueryService.java:869`. | Tách thành 3 ticket riêng: (i) đồng bộ catalog + rà `BT-05`/`DC`/`XD`/lệ phí địa phương, (ii) xử lý `HTRAP-30` phía RAG, (iii) nếu bật LLM ngoài cho planner/sinh nháp cũ thì buộc chèn `ChatPrivacy.redact` trước 2 điểm gọi này. |
