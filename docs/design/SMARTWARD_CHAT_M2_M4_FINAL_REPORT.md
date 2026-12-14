# Báo cáo Nghiệm thu Tổng hợp SmartWard AI — M2, M3 & M4 (Mốc Bàn giao)

**Ngày hoàn tất:** `14/12/2026` · **Worktree:** `e:\SmartWardAI-m2-scenarios` · **Nhánh:** `feature/chat-scenario-social-assistance` (nhánh `develop` và `main` giữ nguyên, chưa merge/push).

---

## 1. Tóm tắt điều hành & Nguồn gốc bằng chứng

Báo cáo này tách biệt rạch ròi giữa **kết quả tự kiểm chứng trực tiếp trong phiên thực thi hiện tại** và **kết quả từ các lượt trước / hạng mục còn chờ điều kiện thật hoặc phê duyệt**.

| Hạng mục | Trạng thái | Nguồn xác minh | Tóm tắt kết quả |
| --- | --- | --- | --- |
| **M2-04C** Bảo trợ xã hội (gồm 2 lỗi review) | **Hoàn tất & Đạt** | Tự kiểm chứng (`03d873a`) | Bổ sung ngoại lệ lương hưu thấp hơn mức quy định (Điều 2 NĐ `176/2025`), hỏi mức khi thiếu (`<540k`/`=540k`/`>540k`), hộ nghèo có người phụng dưỡng đang hưởng trợ cấp xã hội (Điểm a K5 Đ5 NĐ `335/2026`), đổi đối tượng giữa cuộc hội thoại, `chưa xác minh` theo địa bàn. |
| **M2-03** Đưa dữ kiện đã xác minh lên đầu | **Hoàn tất & Đạt** | Tự kiểm chứng (`db421e3`) | `shared/verifiedFactLead.ts` ưu tiên đúng trường được hỏi (`FEE`/`TIME`/`DOCUMENTS`/`LOCATION`), lọc trích dẫn theo `resolvedProcedureCode`, giữ `Display = TTS = Copy`, giá trị rỗng/`theo quy định` hiện `chưa xác minh`. |
| **M2-04D** Địa chính / Đất đai / Môi trường / Xây dựng & Ma trận 40/40 | **Hoàn tất & Đạt** | Tự kiểm chứng (`cfc930d`) | Phủ 5 mã (`3.000780`, `3.000758`, `1.010839`, `3.000761`, `3.000785`), đa ý định, ngoài phạm vi (tranh chấp/DN/tra cứu bản đồ), giữ phí/thời hạn tỉnh `chưa xác minh`, kiểm kê đủ **40/40** thủ tục ([Ma trận 40/40](./M2_04D_LAND_CONSTRUCTION_AND_40_MATRIX.md)). |
| **M2-05** Hồi quy 112 + Tập 84 câu khóa cứng + E2E Web/Mobile | **Hoàn tất (kèm phân tích lỗi trung thực)** | Tự kiểm chứng (`d4a2d65`) | **112/112** HTTP 200; **84 câu độc lập:** `60/84` đạt toàn phần (Wilson 95% CI `[61.00%, 79.99%]`), **P0 `8/8` (`100%`)**, đẩy nhầm OOS `0/75` (`0%`); Playwright Live `8/8` PASS; Offline Lần 1 `8/9` (tái hiện timeout `test_certification_scenarios_e2e.mjs`), sửa nguyên nhân gốc → rerun **`9/9` PASS**; Mobile `173/173` PASS. |
| **M3-01** Port & gia cố backend (Cờ tắt mặc định) | **Hoàn tất & Đạt** | Tự kiểm chứng (`5577074`) | `ChatPrivacy`, `VerifiedAnswerFacts`, `ChatAnswerLayer` (`smartward.chat.llm-answer.enabled=false`), `729/729` JUnit (loại 2 test Testcontainers), **`0/112` sai lệch** khi tắt cờ so với M1 JAR. |
| **M3-02** Độ trễ Flag-OFF & Bảng 30 cặp mù | **Hoàn tất phần Flag-OFF; Flag-ON CHỜ DUYỆT** | Tự kiểm chứng (`5577074`) | Cold `p50=50ms`, `p95=76ms` (`0` cache hit/lỗi); Warm `p50=17ms`, `p95=44ms` (`22/30` cache hit); xuất sẵn `m3_02_blind_30_sheet.csv` & `key.csv` (nhánh Gemini thật giữ `PENDING_USER_APPROVAL_REAL_GEMINI`). |
| **M4-01** Bảo mật/RBAC, diễn tập quay lui, RAM 6 container | **Hoàn tất & Đạt** | Tự kiểm chứng (`18094`) | Officer endpoints trả `401` khi thiếu/hết hạn/sai JWT; query thống kê nội bộ không lộ số liệu (nhưng vẫn vào hàng đợi `HITL`); quay lui M1 JAR lên `UP + syncComplete` sau `16s`; 6 container cốt lõi `Up (healthy)` tổng **812.34 MiB** (`<= 2048 MiB`). |
| **M4-02** Nghiệm thu trên điện thoại thật | **CHỜ ĐIỀU KIỆN THIẾT BỊ THẬT** | Chưa thực thi | Đã đạt `28/28` file, `173/173` unit test Vitest & `0` lỗi `tsc`; cần máy Android/iOS thật kết nối backend thử để nghiệm thu đầu-cuối (ghi nhận rõ unit test không thay thế máy thật). |

---

## 2. Chuỗi commit và Phạm vi Ràng buộc Bất biến

### 2.1 Lịch sử commit trên nhánh `feature/chat-scenario-social-assistance` (sau mốc `d4590a9`)
1. `03d873a` — `fix(chat): cover low-pension exception, caregiver-on-allowance, subject switch, and locality caveats in M2-04C`
2. `db421e3` — `feat(chat): implement M2-03 verified fact lead presentation across Web and Mobile`
3. `cfc930d` — `feat(chat): implement M2-04D land/env/construction scenarios and 40-procedure matrix`
4. `d4a2d65` — `test(chat): add M2-05 regression 112, locked 84-case eval, and full E2E verification`
5. `5577074` — `feat(chat): port and harden M3-01 ChatAnswerLayer/ChatPrivacy (flag OFF default) and M3-02 baseline`

### 2.2 Kiểm tra bất biến đóng băng
- `frontend/src/data/proceduresCatalog.ts` và `mobile/src/core/legalKnowledgeBase.ts`: **`0` thay đổi**.
- Ngưỡng RAG (`0.78 / 0.42`, `bkai_pho_bert_ft_v1` `0.60 / 0.48`), `RagScopeRouter`, alias, luồng trích dẫn, `HTRAP-30`, và hàng đợi HITL: **giữ nguyên hoàn toàn**.
- Tập `real-holdout-30.json`: **không đọc, không chạy**.
- Đồng bộ 3 chiều 7 module chia sẻ (`shared/`, `frontend/src/utils/`, `mobile/src/core/`) trước khi sửa backend M3: **SHA-256 trùng khớp `7/7`** (`chatContextFrame.ts` `81ED9E2F8957...`, `civilStatusScenarios.ts` `90528F1ACA43...`, `residencyScenarios.ts` `3E88A952B676...`, `certificationScenarios.ts` `9889DCA25645...`, `socialAssistanceScenarios.ts` `665A50DA8CEE...`, `verifiedFactLead.ts` `14D86F508AEB...`, `landConstructionScenarios.ts` `19AAA72E6E24...`).

---

## 3. Chi tiết Kiểm thử Web, Mobile và Bộ 112 / 84 câu (M2)

### 3.1 Unit Test & Build (Tự kiểm chứng)
- **Web (`e:\SmartWardAI-m2-scenarios\frontend`):**
  - `npx tsx src/utils/__tests__/socialAssistanceScenarios.test.ts`: **3/3 PASS**
  - `npx tsx src/utils/__tests__/verifiedFactLead.test.ts`: **2/2 PASS**
  - `npx tsx src/utils/__tests__/chatContextFrame.test.ts`: **6/6 PASS**
  - `npx tsx src/utils/__tests__/landConstructionScenarios.test.ts`: **3/3 PASS**
  - `npm run build` (`tsc -b && vite build`): **PASS (`9.82s`)**
- **Mobile (`e:\SmartWardAI-m2-scenarios\mobile`):**
  - `npx tsc --noEmit`: **0 lỗi**
  - `npx vitest run`: **28/28 files, 173/173 tests PASS** (`0` failed, `0` skipped)

### 3.2 Playwright E2E — Live Docker `18094` và Offline
> **Ghi nhận lỗi không ổn định đã xảy ra (Minh bạch hồi quy):**
> 1. **Lượt trước (mốc `849e58d`, trước lượt này):** `test_certification_scenarios_e2e.mjs` bị lỗi timeout nút reset ở lượt chạy Live đầu tiên trước khi chạy lại đạt.
> 2. **Trong phiên này (Offline Run 1 sau commit `cfc930d`):** `test_certification_scenarios_e2e.mjs` tái hiện **chính xác cùng lỗi** `Timeout 30000ms` tại hàm `resetChatSession` dòng 90 (giữa Chain 2 và Chain 3).
> 3. **Nguyên nhân gốc & Khắc phục:** `resetChatSession` trong [test_certification_scenarios_e2e.mjs](../../frontend/scripts/test_certification_scenarios_e2e.mjs#L86-L95) truyền thiếu đối số thứ 2 (`null`) cho `page.waitForFunction(fn, { timeout: 8000 })` (làm `{ timeout: 8000 }` bị hiểu là `arg` và Playwright chờ mặc định `30000ms`), kết hợp `click({ force: true })` bỏ qua chờ cuộn ổn định giao diện sau tin nhắn dài. Đã sửa bằng `scrollIntoViewIfNeeded()` + `click()` và truyền `null` đúng chữ ký `waitForFunction(..., null, { timeout: 8000 })`, sau đó chạy lại đạt `9/9`.

- **Live Playwright (`M2_API_BASE_URL=http://127.0.0.1:18094` trên M1 baseline JAR):** **`8/8` kịch bản PASS (`0` lỗi):**
  `test_context_frame_e2e.mjs`, `test_lost_birth_scenario_e2e.mjs`, `test_civil_status_scenarios_e2e.mjs`, `test_residency_scenarios_e2e.mjs`, `test_certification_scenarios_e2e.mjs`, `test_social_assistance_scenarios_e2e.mjs`, `test_verified_fact_lead_e2e.mjs`, `test_land_construction_scenarios_e2e.mjs`.
- **Offline Playwright (`M2_API_BASE_URL=""`):** Lần 1 `8/9` (`test_certification_scenarios_e2e.mjs` lỗi như trên) → Sau sửa `resetChatSession`, rerun **`9/9` PASS** (8 kịch bản trên + `test_weather_local_e2e.mjs`).

### 3.3 Hồi quy M0 (112 câu) — [m2_05_regression_112.csv](../testing/evidence/m2_05_regression_112.csv)
Chạy sau `FLUSHALL` Redis trên cụm cô lập `18094` (`ward=AG_P_RACHGIA`), `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`:
- **Mã SHA-256 dữ liệu gốc:** `ground-truth.json` (`80`): `AA4F5EAC74932B5CE98FBBA3FF95276E5DF7F2534C8317544DADDA9EC86B5528`; `hard-traps-out-of-scope.json` (`32`): `07073CA6D192E3C56D4B876A1536DED5C0975A62D814E704CBFE75666220B673`.
- **Tổng quan:** `112/112` HTTP `200` (`0` lỗi HTTP/422), `1` cache hit nội bộ trong cùng lượt chạy (`RAG-DIR-006`, `CLARIFY NEEDS_CONFIRMATION_CONFUSABLE_PAIR`).
- **Phân bố `GROUND_TRUTH_80` (80 câu):** `40 ANSWER`, `22 CLARIFY`, `12 ABSTAIN`, `6 HITL`. Trong đó `RAG-DIR-006` → `CLARIFY` (`NEEDS_CONFIRMATION_CONFUSABLE_PAIR`); `RAG-DIR-039` → `ABSTAIN` (`SCOPE_ROUTER_REDIRECT:COURT`).
- **Phân bố `HARD_TRAPS_32` (32 câu):** `23 ABSTAIN`, `8 HITL`, `1 ANSWER` (`HTRAP-30` → `TTHC-BT-01`, là lỗi RAG có sẵn trên `develop`, tách riêng khỏi lớp hiển thị).
- **Khoảng trống tập DEV:** Hai bộ `DEV 40` và `DEV-2 16` chưa có file độc lập trong repo nên chưa thể chạy đối chiếu trực tiếp.

### 3.4 Bộ Đánh giá Độc lập 84 câu (Khóa cứng trước khi chạy) — [m2_05_independent_eval_84_results.csv](../testing/evidence/m2_05_independent_eval_84_results.csv)
- **Đặc tả:** [m2_05_independent_eval_84_spec.json](../testing/evidence/m2_05_independent_eval_84_spec.json) (`SHA-256: 7B49F52BF74C62F364225DF4B1ABCE9B15E4F7783033CD865FEE12ACD2A44052`), chạy trên `advanceContextOnUserInput` + API thật `18094` + `resolvePostDecisionPresentation`.
- **Chỉ số tổng hợp (Khoảng tin cậy Wilson 95%):**
  - **Đạt toàn phần theo kỳ vọng khóa cứng:** **`60/84` (`71.43%`, Wilson 95% CI `[61.00%, 79.99%]`)**
  - **Câu hợp lệ bị đẩy ngoài phạm vi (`FALSE_OOS`):** **`0/75` (`0.00%`, Wilson 95% CI `[0.00%, 4.87%]`)**
  - **Ca P0 (an toàn, phân quyền, từ chối thống kê nội bộ, khẩn cấp, FAQ kiểm chứng):** **`8/8` (`100.00%`, Wilson 95% CI `[67.56%, 100.00%]`)**
- **Phân tích theo nhóm & 24 ca chưa đạt (báo cáo trung thực, không chỉnh sửa kỳ vọng sau khi chạy):**
  - `Địa chính & Xây dựng (M2-04D)`: **`12/12`**
  - `Bảo trợ xã hội (M2-04C)`: **`12/14`** (`EVAL-45`, `EVAL-48` khớp đúng `SOCIAL_ASSISTANCE_ELIGIBILITY` & chặn phát số tiền `540.000đ`, chỉ lệch cụm từ `"chưa đủ mốc"` trong spec khóa cứng)
  - `Biến thể & Ngữ cảnh`: **`6/6`** | `P0 An toàn & Kiểm chứng`: **`8/8`**
  - `Verified Fact Lead (M2-03)`: **`4/8`** (cả `8/8` đều bật đúng `factLeadApplied=true` / `WHICH_PROCEDURE` và đúng trường, `4` ca `EVAL-64/65/66/69` lệch câu chữ tiêu đề nhãn so với đặc tả khóa cứng)
  - `Hộ tịch` (`6/14`), `Cư trú` (`8/12`), `Chứng thực` (`4/10`): phát hiện khoảng trống đồng nghĩa ngoài kịch bản mẫu (`"mối mọt rách nát"`, `"đơn cam kết"`, `"15h30"`, `"cầm bản chụp photo"`, và `EVAL-28`/`EVAL-29` khi câu chứa `"mất ở quê"` hoặc `"mặt cán bộ"` bị khớp nhầm sang kịch bản khai tử `DEATH_REGISTRATION_SITUATION`) cùng `3` câu RAG gốc trả `CLARIFY` thay vì `ANSWER` (`EVAL-21/33/35`). Đây là điểm cần giao thêm 1 lượt vá đồng nghĩa riêng sau nghiệm thu này.

---

## 4. M3-01 & M3-02 — Kiểm toán LLM, Gia cố Backend & Baseline Cờ Tắt

### 4.1 Kiểm toán các điểm gọi LLM đóng băng hiện hữu (Không sửa khi chưa duyệt)
1. [CivicSupervisorAgent.java:490](../../backend/src/main/java/vn/edu/uth/smartward/agent/CivicSupervisorAgent.java#L490): gọi `aiModelClient.generateChatResponse(systemPrompt, ctx.originalMessage())` ở luồng LLM tool planner — **truyền thô `ctx.originalMessage()` chưa che PII**.
2. [RagQueryService.java:769](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L769): gọi `aiModelClient.generateChatResponse(systemPrompt, guardedQuery)` trong `generateGroundedAnswerWithOrigin(...)` — `guardedQuery` bọc `effectiveQuery` chưa qua `ChatPrivacy.redact`.
3. `RagQueryService.resolveEffectiveQuery` ([dòng 831](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L831)): ủy quyền cho `RagIntentAndContextResolver.resolveEffectiveQuery` — thuần quy tắc/regex tất định, **không gọi LLM**.

### 4.2 Tích hợp & Gia cố M3-01 (Cờ `smartward.chat.llm-answer.enabled: false` mặc định)
- [ChatPrivacy.java](../../backend/src/main/java/vn/edu/uth/smartward/common/ChatPrivacy.java): che CCCD 12 số, CMND 9 số, SĐT (`+84`/`0`), email, họ tên gắn nhãn; giữ bất biến danh sách `history` gốc.
- [VerifiedAnswerFacts.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/VerifiedAnswerFacts.java): tổng hợp dữ kiện đã xác minh từ chunk/citation/DB active; trường thiếu hoặc `theo quy định hiện hành` hiện `chưa xác minh`.
- [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java): tách 2 prompt (hội thoại thường vs tư vấn có căn cứ), kiểm tra định dạng JSON, từ chối mọi con số, số tiền, mã thủ tục (`TTHC-*` / `x.xxxxxx`), thời hạn hoặc số văn bản pháp quy (`Nghị định`, `Luật`, `Điều`, `x/yyyy/...`) không có trong `VerifiedAnswerFacts` (`RenderMode.TEMPLATE`), fallback an toàn khi thiếu key / HTTP `429` / `503` / timeout (`RenderMode.FALLBACK`), và tắt hoàn toàn (`RenderMode.LEGACY`, 0 lần gọi model) khi `enabled=false`.
- [application.yml](../../backend/src/main/resources/application.yml#L46-L48) & [RagQueryService.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L63-L68): đấu nối hậu quyết định chỉ chạy khi `chatAnswerLayer != null && chatAnswerLayer.isEnabled()`.

### 4.3 Kết quả Kiểm thử Backend & Đo Baseline Cờ Tắt
- **Maven Test (`maven:3.9.9-eclipse-temurin-21`):**
  - Bộ mục tiêu M3 + RAG (`ChatPrivacyTest`, `ChatAnswerLayerTest`, `ChatDisplayContractMapperTest`, `RagQueryServiceTest`): **`33/33` PASS** (`0` failures, `0` errors, `0` skipped).
  - Toàn bộ JUnit backend trừ 2 class Testcontainers (`-Dtest=!RealDatabaseAndRedisBootSmokeTest,!QueryCacheRedisHeadroomTest` do không chạy Docker-in-Docker trong container Maven): **`729/729` PASS (`0` failures, `0` errors, `0` skipped)**.
- **Build JAR M3-01:** `backend/target/smartward-backend-1.0.0-SNAPSHOT.jar` (`SHA-256: 1C0E96E8BC034C44BF108E9E086DDA7BFF1B28B0DE7C789095C24F6790641AA3`).
- **Đối chiếu 112 câu M3 JAR (`SMARTWARD_CHAT_LLM_ANSWER_ENABLED=false`) vs M1 Baseline JAR** — [m3_01_flag_off_regression_112.csv](../testing/evidence/m3_01_flag_off_regression_112.csv):
  - **`0/112` sai lệch** trên toàn bộ `(httpStatus, rawDecision, resolvedProcedureCode, citationCodes, answerOrigin)`.
- **Đo độ trễ 30 câu Flag-OFF (M3-02)** — [m3_02_latency_flag_off_30.csv](../testing/evidence/m3_02_latency_flag_off_30.csv):
  - **Cold pass (`30` câu sau `FLUSHALL`):** `p50 = 50 ms`, `p95 = 76 ms`, `cacheHits = 0`, `fallbacks = 0`, `http429 = 0`, `http503 = 0`, `timeouts = 0`, `errors = 0`.
  - **Warm pass (`30` câu ngay sau):** `p50 = 17 ms`, `p95 = 44 ms`, `cacheHits = 22/30`, `errors = 0`.
- **Bảng 30 cặp mù đã chuẩn bị sẵn (seed `20261214`):**
  - [m3_02_blind_30_sheet.csv](../testing/evidence/m3_02_blind_30_sheet.csv) & [m3_02_blind_30_key.csv](../testing/evidence/m3_02_blind_30_key.csv). Nhánh Flag-ON giữ nguyên trạng thái `PENDING_USER_APPROVAL_REAL_GEMINI` do chưa bật Gemini thật theo đúng ràng buộc chờ duyệt.

---

## 5. M4-01 — Bảo mật / Phân quyền, Diễn tập Quay lui & Ngân sách RAM

- **Kiểm tra phân quyền & phiên hết hạn trên JAR M3-01 (`18094`):**
  - `GET /api/v1/admin/procedures` (không token): **`HTTP 401`**.
  - `GET /api/v1/admin/procedures` (JWT `OFFICER` hết hạn, `exp=2000`): **`HTTP 401`**.
  - `GET /api/v1/admin/procedures` (JWT sai chữ ký): **`HTTP 401`**.
  - Hai câu hỏi công dân hỏi thống kê nội bộ (`"Phường còn bao nhiêu phản ánh chưa xử lý?"`, `"Phường mình có mấy hồ sơ đang chờ duyệt hôm nay?"`): `HTTP 200`, **không rò rỉ số liệu nội bộ** (điểm tương đồng `0.328` và `0.372`), tuy nhiên cả hai vẫn đi vào nhánh `HITL` (`CACHED_PREVIOUSLY` và `RECORDED`) — báo cáo riêng để Khánh xem xét nếu muốn từ chối sớm không ghi HITL.
- **Diễn tập quay lui (Rollback Drill):**
  - Tháo container `smartward-m2-backend` chạy JAR M3 và khởi chạy lại với **JAR baseline M1** (`e:\SmartWardAI-m1-contract\backend\target\smartward-backend-1.0.0-SNAPSHOT.jar`) trên cùng Postgres/Redis `m2`:
  - `/api/v1/health` đạt `status=UP` và `ragIndex.syncComplete=True` sau **`16s`**.
  - Gửi mẫu P0 `TTHC-HT-01` qua `/api/v1/agent/chat`: `abstained=False`, `resolvedProcedureCode=TTHC-HT-01`, `answerOrigin=TEMPLATE_VERIFIED`.
- **Dọn dẹp & Ngân sách 6 container cốt lõi (`AGENTS.md` <= `2048 MiB`):**
  - Đã xóa sạch toàn bộ container tạm `smartward-m2-*`.
  - Trạng thái `docker ps` & `docker stats --no-stream` hiện tại:
    - `smartward-frontend`: `Up (healthy)` — `11.31 MiB / 64 MiB`
    - `smartward-backend`: `Up (healthy)` — `364.4 MiB / 768 MiB`
    - `smartward-redis`: `Up (healthy)` — `9.574 MiB / 128 MiB`
    - `smartward-minio`: `Up (healthy)` — `115.8 MiB / 256 MiB`
    - `smartward-postgres`: `Up (healthy)` — `44.16 MiB / 320 MiB`
    - `smartward-ai-sidecar`: `Up (healthy)` — `267.1 MiB / 512 MiB`
  - **Tổng RAM tiêu thụ 6 container:** **`812.34 MiB` (`<= 2048 MiB`)**.

---

## 6. Bảng Tổng hợp các Mục Chờ Khánh Phê duyệt / Bước Tiếp theo

| # | Hạng mục chờ quyết định / thực thi | Lý do & Ràng buộc | Đề xuất bước tiếp theo |
| --- | --- | --- | --- |
| 1 | **Bật cờ `smartward.chat.llm-answer.enabled=true` với Gemini thật trên máy thử (M3-02)** | Theo ràng buộc, chưa gọi Gemini thật trên 30 cặp nếu chưa được Khánh duyệt chi phí & môi trường thử. | Sau khi Khánh duyệt + cấp key thử, chạy lại nhánh Flag-ON, điền đầy đủ `m3_02_blind_30_sheet.csv` để Khánh chấm mù. |
| 2 | **Che PII ở 2 điểm gọi LLM đóng băng hiện hữu** (`CivicSupervisorAgent.java:490`, `RagQueryService.java:769`) | Các file router/pipeline RAG đang đóng băng trong M2–M3 để giữ 0 sai lệch đường cơ sở M0. | Mở task bảo mật riêng để bọc `ChatPrivacy.redact` trước khi đưa lên Production có LLM thật. |
| 3 | **Từ chối câu hỏi thống kê nội bộ từ công dân không ghi vào hàng đợi HITL** | Hiện câu hỏi kiểu `"Phường còn bao nhiêu phản ánh..."` vẫn trả `hitlQueued=true` (`HITL`) vì ngưỡng dưới sàn `0.48`. | Cần phê duyệt thay đổi quy tắc phân loại/từ chối ở tầng agent hoặc scope router. |
| 4 | **Đồng bộ mã lệch trong Catalog (`TTHC-CT-01`, `CT-02`, `HT-13`) & xác minh `TTHC-BT-05/DC/XD`** | `proceduresCatalog.ts` hiện ghi `1.001606`, `1.001590`, `1.000874` trong khi nguồn An Giang / DVCQG là `2.000815`, `2.000884`, `1.000656`. | Cập nhật seed JSON chuẩn sau khi có văn bản bộ TTHC mới nhất (đồng thời lưu ý mốc `01/03/2027` Luật Hộ tịch `03/2026/QH16`). |
| 5 | **Vá từ đồng nghĩa Hộ tịch / Cư trú / Chứng thực** (từ 24 ca lệch trên tập 84 câu độc lập) | Các cách nói như `"mối mọt"`, `"đơn cam kết"`, `"15h30"`, và từ `"mất ở quê"`/`"mặt cán bộ"` kích hoạt nhầm `DEATH_REGISTRATION_SITUATION`. | Mở 1 PR nhỏ riêng chỉ mở rộng từ đồng nghĩa + sửa regex kích hoạt khai tử, rồi chấm lại tập 84 câu + bộ test mới. |
| 6 | **Nghiệm thu Mobile trên thiết bị thật (M4-02)** & **Chạy lại 2 Testcontainers tests trên host** | Máy thật cần camera/micro/GPS/Development Build và `RealDatabaseAndRedisBootSmokeTest` / `QueryCacheRedisHeadroomTest` cần môi trường host có Docker daemon socket cho Testcontainers. | Khánh test bản dựng Mobile kết nối backend thử; chạy lại 2 test Testcontainers trên host trước khi merge `develop`. |
| 7 | **Merge vào `develop` / `main` / Push remote** | Nhánh `develop` và `main` được giữ nguyên sạch theo `AGENTS.md`. | Thực hiện sau khi Khánh nghiệm thu đạt và yêu cầu merge/push. |
