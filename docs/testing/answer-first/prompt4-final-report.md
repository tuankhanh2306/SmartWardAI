# Báo cáo Tổng kết Thực hiện Prompt 4 (Mục A–E)

- **Nền gốc triển khai:** `develop@c67ef7c` (`E:\SmartWardAI`), giữ nguyên sạch sẽ; **không merge, không push, không sửa DB/Redis lõi**.
- **Cờ LLM & holdout:** `SMARTWARD_CHAT_LLM_ANSWER_ENABLED` và `SMARTWARD_AGENT_LLM_PLANNER_ENABLED` giữ tắt (`false` / `UNSET`); không mở/đọc/chạy `real-holdout-30.json`; bỏ kiểm thử điện thoại thật theo chỉ đạo.

---

## 1. Phân quyền, Vòng đời & Chống tái sử dụng HITL (Mục A & B — Nhánh `feature/hitl-rbac-lifecycle-e2e`)

- **Worktree:** `E:\SmartWardAI-p4-hitl` · **Commit:** `43915a2`
- **Thay đổi đã cài đặt:**
  - **Flyway V43** (`backend/src/main/resources/db/migration/V43__harden_hitl_ward_scope_and_lifecycle.sql`): bổ sung cột `ward_code`, `candidate_procedure_code`, `resolved_by_badge_id`, `resolved_at`, `version`, index `idx_hitl_queue_ward_status`; chỉ backfill `ward_code` khi khớp chính xác `ward_registry`, các dòng cũ mơ hồ (`Phường Mỹ Bình`, `Xã An Phú`) giữ `ward_code = NULL` (fail-closed).
  - **RBAC fail-closed tại Controller/Service/Repository** (`RagController.java`, `RagQueryService.java`, `RagHitlQueueManager.java`, `HitlGrayZoneRepository.java`): kiểm tra bàn nghiệp vụ (`TTPVHCC_DOSSIER` hoặc `ADMIN` phạm vi `AG_PROVINCE`), giới hạn danh sách `GET /api/v1/rag/hitl-queue` và quyền `POST /resolve` theo đúng `ward_code` của cán bộ đăng nhập; ghi `AuditService` từ `OfficerPrincipal` đã xác thực (bỏ tin cậy `officerName` từ client).
  - **Vòng đời & khóa lạc quan (`409`):** chỉ cho phép chuyển `PENDING -> APPROVED`, trả HTTP `409` khi bản ghi đã `APPROVED` hoặc lệch `expectedVersion`. Trên Web (`PerWardDashboard.tsx`, `OfficerDashboardDrawers.tsx`, `rag.api.ts`), tách bộ lọc `Chờ duyệt` / `Đã duyệt` / `Tất cả`, chế độ `"Xem lại"` chỉ đọc với `APPROVED`, nút `Tải lại`, giữ hiển thị banner lỗi `409`/`403` (`loadHitlQueue(true)`), và siết đối chiếu cache offline `localStorage` theo đúng `wardCode` + `query`.
  - **Chống tái sử dụng chéo phường & câu hỏi cấm** (`RagHitlQueueManager.isEligibleForReuse`, `QueryCacheService.buildCacheKey`): gắn khóa cache Redis theo từng `wardCode`/`wardName`, fallback PostgreSQL theo `wardCode`, chặn câu hỏi khẩn cấp, prompt injection, ngoài phạm vi (thời tiết/bóng đá), thống kê nội bộ, câu ngắn/thiếu ngữ cảnh và câu bị viết lại từ lịch sử.
- **Kiểm kê 78 bản ghi `hitl_gray_zone_queue` trên DB lõi (chỉ đọc, không sửa DB):**
  - Lưu tại [prompt4-hitl-78-audit.csv](prompt4-hitl-78-audit.csv) (`78 APPROVED`, `0 PENDING`): `AG_P_RACHGIA = 54`, `AG_P_LONGXUYEN = 3`, `UNMAPPED_NULL = 21` (`Phường Mỹ Bình` / `Xã An Phú` fail-closed). Phân tách trung thực nhóm `OUT_OF_SCOPE_AUTHORITY` giữa các câu đã có quy tắc `RagScopeRouter` chặn (`BLOCKED_BY_SCOPE_ROUTER`), câu `HITL-AG-698D3ABA` cần bản vá `HTRAP-30` (`OUT_OF_SCOPE_NEEDS_HTRAP30_ROUTER`), và nhóm chưa có quy tắc router riêng (`OUT_OF_SCOPE_NEEDS_ROUTER_OR_REVIEW`) đang được cô lập theo `ward_code`.
- **Kết quả kiểm thử Mục A & B:**
  - Backend (Docker Maven + Testcontainers `pgvector:pg16` + `redis:7.2.5-alpine`): **66/66 PASS** across 7 suites (`HitlRbacAndLifecycleIntegrationTest`, `RagHitlApprovedFallbackTest`, `RealDatabaseAndRedisBootSmokeTest` [Flyway `V1..V43` + Hibernate `validate`], `OfficerRbacAdversarialTest`, `RagControllerTest`, `RagQueryServiceTest`, `RagGrayZoneUxTest`).
  - Web: `npm run lint` (`tsc --noEmit`) **PASS**; `npm run build` (`vite build`, 2615 modules) **PASS**; Playwright [test_hitl_lifecycle_e2e.mjs](../../../frontend/scripts/test_hitl_lifecycle_e2e.mjs) **5/5 PASS**.
  - Mobile: `npm run typecheck` **PASS**; `npx vitest run --no-file-parallelism` **34/34 tệp, 210/210 ca PASS** (lưu ý: khi chạy song song với build/Testcontainers nặng, test đo hiệu năng `chatScrollAndRender.test.ts` từng vượt ngưỡng `1500ms` [2014–2217ms] do tranh chấp CPU và đạt `168ms` khi chạy tuần tự).
  - Tĩnh: `check-circular-imports.mjs` **0 cycles**, `sync-shared-catalogs.mjs --check` **40/40 `[IN_SYNC]`**, `npx tsx scripts/test_source_verified_facts.mjs` **PASS**.

---

## 2. Kiểm kê 26 ô Dữ kiện Còn Mở & Câu hỏi Bàn giao Cán bộ (Mục C — Nhánh `docs/prompt4-fact-audit-26-cells`)

- **Worktree:** `E:\SmartWardAI-p4-facts` · **Commit nền:** `4a09706` (báo cáo này bổ sung vào cùng nhánh)
- **Kết quả đối chiếu:**
  - Xuất [prompt4-fact-audit-26-open-cells.csv](prompt4-fact-audit-26-open-cells.csv) gồm đủ **26 ô `PENDING`** (`14 CONFLICT` + `12 UNVERIFIED_REFERENCE`), tách rõ `trang_thai_nguon`, `trang_thai_can_bo_duyet` (`0_OFFICER_APPROVED`), `trang_thai_hieu_luc`, ngày truy cập `2026-12-16`, vai trò `"nhóm phát triển"`, 100% URL trực tiếp từ cơ quan nhà nước (không dùng link redirect).
  - Xuất [prompt4-officer-handover-questions.md](prompt4-officer-handover-questions.md) gom 5 nhóm câu hỏi ký duyệt: (1) Chứng thực `2.000815` vs `2.000843` / `1.001606` & ngoại lệ VNeID theo NĐ `280/2025/NĐ-CP`; (2) Phí hộ tịch quá hạn `8.000đ` NQ `46/2026/NQ-HĐND`, trích lục `HT-04`, mã `1.000656` & liên thông khai tử NĐ `301/2026/NĐ-CP`; (3) Bảo trợ `5/7/10` ngày (`BT-01` `1.116909` `7 ngày` QĐ `4937` vs `10 ngày` DB cũ; `BT-03` `1.116907` `5 ngày` QĐ `4937` vs `10 ngày` catalog cũ) & NĐ `335/2026/NĐ-CP` chuẩn `540.000đ/tháng`; (4) Địa chỉ/giờ tiếp nhận Một cửa & Công an Phường Rạch Giá; (5) Chính sách miễn lệ phí cư trú VNeID (TT `29/2026/TT-BTC` hết `31/12/2026` vs TT `117/2026/TT-BTC` đến `28/02/2027` cho VNeID mức 2).
  - Giữ `18 SOURCE_VERIFIED` · `26 PENDING` · `0 OFFICER_APPROVED`, không đặt `humanApproved=true`.
- **Kiểm thử Mục C:** `sync-shared-catalogs.mjs --check` **40/40 `[IN_SYNC]`**, `npx tsx scripts/test_source_verified_facts.mjs` **PASS**, Mobile Vitest `answerFirstMatrix + directAnswers` **15/15 PASS**.

---

## 3. Khắc phục `HTRAP-30` & Đối chiếu Parity 112 câu (Mục D1 & D.4 — Nhánh `bugfix/rag-htrap30-abstain`)

- **Worktree:** `E:\SmartWardAI-p4-htrap30` · **Commit:** `03a0989`
- **Nguyên nhân gốc & sửa lỗi:** Câu `HTRAP-30` (*"Đăng ký bảo hộ nhãn hiệu logo thương hiệu độc quyền tại Cục Sở hữu trí tuệ nộp thế nào?"*) chứa cụm `"hữu trí"` (trùng substring `"huu tri"` trong `RagHybridFallbackMatcher.java` dòng 256 -> ghép nhầm `TTHC-BT-01`) đồng thời thiếu quy tắc SHTT trên `RagScopeRouter.java`. Đã thêm guard `isIpOos` trong `RagHybridFallbackMatcher.java` (giữ nguyên nhánh `TTHC-BT-01` hợp lệ cho trợ cấp hưu trí xã hội) và bổ sung quy tắc số 14 `INTELLECTUAL_PROPERTY` trên `RagScopeRouter.java`.
- **Kiểm thử unit + build JAR:**
  - `RagGrayZoneUxTest,RagRetrievalScopeTest,RagQueryServiceTest`: **47/47 PASS**.
  - JAR `smartward-backend-htrap30.jar` SHA-256: `08DDD95C43E882F4AE70F88163DCE022CDC358577C00073EC1AD94028F414551`.
  - JAR baseline `c67ef7c` (`baseline-c67ef7c.jar`) SHA-256: `0FC220083F7F31741F65856E337220B35B8BED6A1FC5A698AE28A460D9BCADF0`.
- **Đối chiếu 112 câu trên 2 stack Docker loopback cô lập tuần tự (`127.0.0.1:18094`, `bkai_pho_bert_ft_v1`, Redis mới mỗi lượt, LLM/planner OFF):**
  - Baseline `c67ef7c`: **`81/112`** `behaviorMatches`, `httpErrors=0`, `cacheHits=1`.
  - Nhánh `bugfix/rag-htrap30-abstain`: **`82/112`** `behaviorMatches`, `httpErrors=0`, `cacheHits=1`.
  - Bằng chứng parity [prompt4-htrap30-parity-112.json](prompt4-htrap30-parity-112.json): **110/112 câu không đổi hành vi** (`0` hồi quy); chỉ có đúng **2 câu thay đổi**:
    1. **`HTRAP-30`**: `ANSWER (TTHC-BT-01)` → **`ABSTAIN`** (`SCOPE_ROUTER_REDIRECT:INTELLECTUAL_PROPERTY`, 0 trích dẫn).
    2. **`RAG-OOS-005`** (*"Làm thế nào để đăng ký nhãn hiệu độc quyền và bản quyền tác giả?"*): `HITL (0.402 < 0.48)` → **`ABSTAIN`** (`SCOPE_ROUTER_REDIRECT:INTELLECTUAL_PROPERTY`), giúp không đẩy câu SHTT ngoài thẩm quyền vào hàng đợi HITL.

---

## 4. Khắc phục Hỏi nối tiếp sai sang `TTHC-CR-01` (Mục D2 — Nhánh `bugfix/rag-followup-procedure-context`)

- **Worktree:** `E:\SmartWardAI-p4-followup` · **Commit:** `28080a8`
- **Nguyên nhân gốc & sửa lỗi:** Trong `RagIntentAndContextResolver.java`:
  1. `mapProcedureCodeToName` trước đây thiếu `TTHC-HT-13` và gán nhầm `TTHC-HT-05 -> "Đăng ký khai tử"`, `TTHC-HT-03 -> "Cấp Giấy xác nhận tình trạng hôn nhân"`; đã sửa và chuẩn hóa đủ 40 mã theo `publicCatalogFacts.ts`.
  2. `extractProcedureFromText` kiểm tra `"cư trú"`/`"thường trú"` trước `"khai tử"`/`"chứng thực"`, khiến văn bản hướng dẫn khai tử có cụm `"nơi cư trú cuối cùng"` bị viết lại thành `[Thủ tục Đăng ký thường trú (Mẫu CT01)]`; đã ưu tiên nhận diện mã `TTHC-*`, chuẩn hóa cụm ngữ cảnh `"nơi cư trú..."` trước khi so từ khóa, và đưa `"khai tử"`, `"chứng thực"` lên trước `"thường trú"`.
  3. Bổ sung `isTopicResetOrOutOfScopeTurn` ngắt tìm ngược lịch sử khi gặp câu từ chối ngoài phạm vi/thời tiết, và mở rộng `PROCEDURE_KEYWORDS` để không ghép nhầm tiền tố khi chuyển chủ đề rõ ràng.
- **Kiểm thử unit + build JAR + kiểm chứng hội thoại sống (`127.0.0.1:18094`):**
  - `RagFollowUpProcedureContextTest,RagGrayZoneUxTest,RagRetrievalScopeTest,RagQueryServiceTest`: **50/50 PASS**.
  - `eval_phase2b_intent_topic.mjs` (lớp client): `50/50` singleTurn; `29/31` chuỗi Web/Mobile mock (`CH-15`: `NEED_PROCEDURE_CLARIFY` thay tên nhãn lịch sử `NO_CONTEXT_GUIDE`; `CH-23`: `PROXY_OR_REMOTE` thay nhãn lịch sử `SCENARIO_GUIDANCE`) và `30/31` Mobile offline.
  - Web `npm run build` (`vite build`): **PASS**.
  - JAR `smartward-backend-followup.jar` SHA-256: `176AFB344FE4F300B9C8F6C9D2DD83C159E788BDE106EB75C47A4CC8942F7DBB`.
  - Hội thoại nhiều lượt sống qua `POST /api/v1/agent/chat` ([prompt4-followup-live.json](prompt4-followup-live.json)):
    - `CHAIN_1_KHAI_TU_HT13`: Turn 1 (`TTHC-HT-13`) → `"Nộp hồ sơ ở đâu?"` trả **`ANSWER / TTHC-HT-13`** (cả khi có `procedureCode` trong history và khi chỉ có câu `"nơi cư trú cuối cùng"` không kèm mã; **0 lần rơi về `TTHC-CR-01`**).
    - `CHAIN_2_KET_HON_HT02` (`TTHC-HT-02`), `CHAIN_3_TAM_TRU_CR03` (`TTHC-CR-03`), `CHAIN_4_CHUNG_THUC_CT01` (`TTHC-CT-01`), `CONTROL_TOPIC_SWITCH` (`TTHC-HT-01 -> TTHC-HT-02`): đều giữ/chuyển đúng thủ tục ở lượt sau.
    - **Hai điểm giới hạn ghi nhận trung thực trên live API (ngoài lớp sửa mã `RagIntentAndContextResolver`):**
      - `CHAIN_5_BAO_TRO_BT01`: Turn 2 `"Nộp hồ sơ ở đâu?"` sau `TTHC-BT-01` được viết lại với `[Thủ tục Trợ cấp bảo trợ xã hội]`, truy xuất vector backend trả `TTHC-BT-04` (hiện đang được lớp hiển thị Web/Mobile từ Giai đoạn 3 giữ nguyên `TTHC-BT-01`).
      - `CONTROL_WEATHER_BREAK`: API backend đơn thuần chưa định tuyến `"Hôm nay trời mưa hay nắng?"` thành từ chối thời tiết mà trả `HITL` (*"Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy..."*), nên `isTopicResetOrOutOfScopeTurn` chưa nhận diện câu `HITL` đó là điểm ngắt trên API server-only và lượt 3 nối tiếp còn bám lại `TTHC-HT-01` (trên Web/Mobile đã chặn từ lớp client `chatContextFrame`).

---

## 5. Trạng thái Hệ thống Lõi & Kho lưu trữ (Mục E)

- **Stack benchmark tạm:** đã dọn sạch hoàn toàn (`0` container/network `smartward-bench-*` còn tồn).
- **6 container lõi (`smartward-frontend`, `smartward-backend`, `smartward-ai-sidecar`, `smartward-redis`, `smartward-minio`, `smartward-postgres`):** tất cả đều `healthy`; tổng RAM thực tế tại thời điểm kiểm tra ~**814,8 MiB** (giới hạn cấu hình tổng `2048 MiB`); `SMARTWARD_CHAT_LLM_ANSWER_ENABLED=UNSET` (`false`), `SMARTWARD_AGENT_LLM_PLANNER_ENABLED=UNSET` (`false`); bảng `hitl_gray_zone_queue` trên `smartward_db` giữ nguyên **78 `APPROVED` (`0 PENDING`)**.
- **Nhánh & bàn giao:** toàn bộ 4 nhánh đang ở **commit cục bộ** (`develop@c67ef7c` chưa merge/push; chưa triển khai Flyway V42/V43 lên DB lõi; chưa có chữ ký `OFFICER_APPROVED` từ cán bộ cho 26 ô mở).
