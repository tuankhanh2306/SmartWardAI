# Hướng dẫn & Kết quả Tiền kiểm Chấm mù Lời mở/kết (VERIFY-02 Framing-Only A/B)

- **Phạm vi:** Chuẩn bị + sửa lỗi hiển thị `verifiedFactLead.ts` (đồng bộ `shared`/`frontend`/`mobile`) + tiền kiểm cô lập Flag-OFF trên worktree `E:\SmartWardAI-m2-scenarios`, nhánh `feature/chat-scenario-social-assistance`, xuất phát từ mốc backend `fad3ca2`.
- **Ràng buộc đã giữ:** Không gọi Gemini, không đọc/dùng `.env` hay API key, không bật `smartward.chat.llm-answer.enabled`, không sửa backend hay ngưỡng/router/alias/RAG/HITL/catalog, không đọc/chạy `real-holdout-30.json`, không sửa bộ câu `verify02_framing_30_dataset.json`, giữ nguyên toàn bộ các bảng bằng chứng cũ (`verify02_blind_30_REAL_*`, `verify02_latency_*`, `verify02_ab_parity_citations.json`, `verify02_framing_30_preflight.json`). Đây là bộ chấm giọng văn **có điều kiện**, không tính vào đánh giá độc lập `v4`.

---

## 1. Vì sao phải tách Harness Framing-Only khỏi Runner A/B kỹ thuật cũ?

Qua đối chiếu mã nguồn ở mốc `fad3ca2`:

1. **Runner cũ (`frontend/scripts/run_verify02_latency_and_blind.mjs`) so sánh `LEGACY` vs khung mới `toCitizenBlock`:**
   - Khi tắt cờ (`Flag-OFF`), `ChatAnswerLayer.composeGrounded()` trả `legacyAnswer` (chưa có lời mở/kết preset `withTemplate`) với `RenderMode.LEGACY`.
   - Khi bật cờ (`Flag-ON`), kể cả lúc fallback về mặc định (`RenderMode.FALLBACK_PROVIDER`), backend trả `withTemplate(factualBlock)` nên cấu trúc văn bản đã khác `LEGACY` từ thân bài (`LAT-03` từng khác chữ dù Gemini timeout).
2. **Tương tác giữa `fallbackUsed = true` và `verifiedFactLead.ts` (dòng `578`):**
   - Trong `verifiedFactLead.ts`, nếu `reply.display?.fallbackUsed` là `true` (xảy ra khi chạy container với `mock-key-for-local-testing` → `RenderMode.FALLBACK_PROVIDER`), `resolveVerifiedFactLead()` trả `null` nên **không** gắn khối tóm tắt dữ kiện đầu câu (`**Lệ phí:** ... • **Nguồn đối chiếu:** ...`) cho các câu hỏi `FEE`/`TIME`/`DOCUMENTS`/`LOCATION`.
   - Ngược lại, nhánh `LLM_PRESET` thật có `fallbackUsed = false` nên `resolveVerifiedFactLead()` gắn `leadBlock` ở đầu rồi giữ nguyên phần thân còn lại.
   - Bản sửa mới tại `shared/verifiedFactLead.ts` (`splitVerifiedFramingBlocks`, đồng bộ byte-for-byte sang `frontend/src/utils/verifiedFactLead.ts` và `mobile/src/core/verifiedFactLead.ts`, SHA-256 `45DAFC8BE9A18CE8E5350D29C715294629F0AD2F3AAC895F66F594D681638D21`) tách tối đa 1 cặp `opening`/`closing` thuộc tập đã duyệt và 1 `LEGAL_DISCLAIMER` chính xác ở biên trước khi chạy bộ lọc mâu thuẫn trên khối `factualBody`. Nhờ vậy câu hỏi `DOCUMENTS` (gồm cả `C1` chứa `"thành phần hồ sơ"` và `LEGAL_DISCLAIMER` chứa `"hồ sơ"`) giữ nguyên vẹn khung và disclaimer đúng 1 lần mà không bị xóa nhầm, không thêm disclaimer vào payload vốn không có, và vẫn lọc bỏ các dòng mâu thuẫn hoặc disclaimer/closing giả mạo chứa dữ kiện sai.
3. **Cách giữ A và B khác nhau DUY NHẤT ở lời mở/kết (`0` sửa backend):**
   - Công cụ **`frontend/scripts/run_verify02_framing_blind.mjs`** dùng đồng thời resolver thật của cả Web (`frontend/src/utils/chatDisplayContract.ts`) và Mobile (`mobile/src/core/chatDisplayContract.ts`) cùng `resolvePostDecisionPresentation()` (`shared/chatContextFrame.ts`), hỗ trợ 2 chiến lược:
     - **`PRESET_SWAP_FROM_VARIANT` (Khuyến nghị cho đủ các `infoType`):** Chạy 1 stack Flag-ON cô lập lấy phản hồi `LLM_PRESET` thật của Gemini (`O1`–`O4` / `C1`–`C4`, `fallbackUsed=false`), sau đó dựng bản đối chứng `CONTROL_DEFAULT_PRESET` từ chính phản hồi đó bằng cách thay duy nhất dòng `opening`/`closing` về `DEFAULT_CONTROL_OPENING` (`"Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có."`) và `DEFAULT_CONTROL_CLOSING` (`"Nếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ."`) của `ChatAnswerLayer.java:321-325`.
     - **`DUAL_STACK` (2 container độc lập):** Chỉ thuần túy so sánh lời mở/kết cho các câu `OVERVIEW` (`requestedFact='NONE'`, không qua `verifiedFactLead.ts`), trừ phi tầng sản phẩm có chế độ đối chứng riêng với `fallbackUsed=false`.

---

## 2. Tiêu chuẩn `ELIGIBLE_TONE` & Cổng Fail-Closed xuất phiếu `REAL`

Harness tách bạch hoàn toàn **`runFramingAbCompare`** (đường xuất phiếu thật) khỏi **`runFramingAbCompareMock`** (helper mô phỏng/fixture luôn xuất `_DRAFT_`, không bao giờ gắn nhãn `REAL` kể cả khi đặt `VERIFY02_FRAMING_LIVE_REAL=true`).

### 2.1. Điều kiện chặt để một cặp vào nhóm `ELIGIBLE_TONE` (`classifyFramingPair`)
Một cặp chỉ được đánh nhãn `ELIGIBLE_TONE` khi thỏa **tất cả** điều kiện sau (thiếu bất kỳ điều kiện nào sẽ bị loại vào phân loại kỹ thuật tương ứng kèm `rejectionReason`):
1. Cả hai vế đều có `rawDecision === 'ANSWER'` và không bị `scenarioMatched`, `permissionDenied`, hay `injectionBlocked` ghi đè.
2. Biến thể (Variant) có `fallbackUsed === false`, `renderMode === 'LLM_PRESET'` (loại mọi giá trị khác như `LEGACY`, `LLM`, `CONTROL_PRESET`, `TEMPLATE_REJECTED`, `FALLBACK_PROVIDER`), và `cached === false`.
3. Ở đường xuất phiếu thật (`requireFreshLiveEvidence = true`), phải có bằng chứng runtime từ stack cô lập đã xác thực và `wordingLatencyMs > 0` hữu hạn (không coi cấu hình `llmAnswerEnabled=true` là chứng cứ đã gọi Gemini).
4. Câu hỏi gốc được giữ nguyên (`outboundQuery === query` ở cả hai vế).
5. Nội dung hiển thị và trạng thái `showCitations` trên Web khớp 100% với Mobile (`webMobileAligned === true`).
6. Cả hai vế có `citations` hợp lệ (`citationCount > 0`, `citationCodes` & `citationChunkCodes` khác rỗng, `showCitations === true` trên cả Web & Mobile) và không lệch `procedureCode:chunkCode`.
7. `resolvedProcedureCode` hai vế khớp nhau và khớp đúng `expectedProcedureCode` của bộ câu.
8. Giữ nguyên văn `leadBlock`, `factualBody` (khác rỗng), `LEGAL_DISCLAIMER` đúng nguyên văn, và đủ cả `opening` lẫn `closing` thuộc tập preset hợp lệ, chỉ khác nhau ở lời mở/kết.

### 2.2. Cổng Fail-Closed `evaluateRealExportGate` (không tin cờ môi trường đơn lẻ)
Lệnh xuất phiếu thật chỉ dùng tiền tố `verify02_framing_REAL_*` khi **tất cả** điều kiện sau đều được chứng minh bằng metadata runtime (không lấy `VERIFY02_FRAMING_LIVE_REAL=true` hoặc `llmAnswerEnabled=true` làm bằng chứng thật):
- Có yêu cầu chạy thật (`liveRequested === true`).
- **Không** có hook giả lập (`inspectFn` / `httpGetFn` phải đều vắng mặt).
- Stack cô lập (Variant, và Control nếu `DUAL_STACK`) đạt `isValidIsolatedRealProof`: có `readinessVerified=true`, `ragIndex.status='READY'`, `syncComplete=true`, `activeModel='bkai_pho_bert_ft_v1'`, `llmPlannerEnabled=false`, `llmAnswerEnabled=true`, tên container/network cô lập khớp `benchRun`, và `jarSha256` là chuỗi SHA-256 `64` ký tự hex hợp lệ (loại `'MOCK-JAR'`, `'unknown'`). Với `DUAL_STACK`, hai stack phải dùng cùng `jarSha256` và khác `benchRun`.
- Có ít nhất `1` cặp `ELIGIBLE_TONE` mang chứng cứ `LLM_PRESET` mới (`cached === false` và `wordingLatencyMs > 0`).

Nếu thiếu bất kỳ điều kiện nào, hệ thống **fail closed** về chế độ `FRAMING_AB_COMPARE_DRAFT_FAIL_CLOSED`, chỉ xuất `verify02_framing_DRAFT_*`, đặt `exportLabel: 'DRAFT'`, và liệt kê đầy đủ `blockedReasons` + `requiredConditions` trong báo cáo JSON kỹ thuật.

---

## 3. Bộ câu chốt & Kết quả Tiền kiểm sau bản sửa `verifiedFactLead.ts`

- **Tệp dữ liệu (đã khóa):** [`docs/testing/evidence/verify02_framing_30_dataset.json`](../../docs/testing/evidence/verify02_framing_30_dataset.json) (`v1.1`, `0` PII thật, `0` trùng lặp với `LAT-01..30`, `0` thủ tục tham chiếu placeholder `BT-05/DC-01/DC-02/XD-01/XD-02`).
- **Tập chính (`mainQueries` — 30 câu `TONE-01`..`TONE-30`):** **Hộ tịch (`11`)**, **Cư trú (`11`)**, **Chứng thực (`4`)**, **Bảo trợ xã hội (`4`)**; phủ đủ 5 `infoType`: **OVERVIEW (`5`)**, **FEE (`5`)**, **TIME (`7`)**, **LOCATION (`5`)**, **DOCUMENTS (`8`)**.
- **Tập dự phòng (`backupQueries` — 10 câu `TONE-B01`..`TONE-B10`):** lưu riêng, gồm thêm đại diện **Người có công (`TTHC-NCC-01`, `TONE-B09`)** và **Đất đai & Môi trường (`TTHC-MT-01`, `TONE-B10`)**.

### Giải thích chênh lệch giữa Tiền kiểm Ngoại tuyến (`10/10` dự phòng) và Live Flag-OFF (`6/10` dự phòng)
- **`OFFLINE_PREFLIGHT`** dựng phản hồi mô phỏng đã là `ANSWER` + đúng `expectedProcedureCode` + đủ `citations`, nên kiểm chứng thuần túy **lớp trình bày hậu quyết định & bảo toàn khung/disclaimer** trên Web & Mobile → **`30/30` tập chính + `10/10` tập dự phòng PASS** (`100%`).
- **`FLAG_OFF_PREFLIGHT`** gửi câu thật vào backend RAG đóng băng `fad3ca2` (Flag-OFF, `0` Gemini): **`30/30` tập chính PASS (`100%`)**, nhưng **`4/10` câu dự phòng không trả đúng `ANSWER`** ở tầng RAG (`TONE-B02` ra `TTHC-HT-10` thay vì `TTHC-HT-08`; `TONE-B07` ra `CLARIFY`; `TONE-B09` ra `CLARIFY`; `TONE-B10` ra `HITL`). Chênh lệch `10/10` vs `6/10` phản ánh đúng ranh giới tầng trình bày so với độ phủ RAG của nhóm dự phòng.

### Kết quả kiểm thử đã chạy sau bản sửa (không gọi Gemini)

| Lượt kiểm tra | Môi trường | Kết quả | Chi tiết |
| :--- | :--- | :--- | :--- |
| **`test_verify02_framing_blind_mock.mjs`** + `OFFLINE_PREFLIGHT` | Ngoại tuyến + loopback mock HTTP | **7/7 nhóm PASS (`0` fail, `0` skip)** | - Dataset `30+10` hợp lệ, `0` trùng `LAT-01..30`.<br>- **`OFFLINE_PREFLIGHT` sau sửa `verifiedFactLead.ts`: `30/30` chính + `10/10` dự phòng + `3/3` phản chứng an toàn PASS** dưới cổng `LEGAL_DISCLAIMER` & `opening && closing` chặt chẽ.<br>- Đủ `10` phản chứng `classifyFramingPair`, `5` chặn fail-closed + `1` đối chứng dương `evaluateRealExportGate`, mock `DUAL_STACK` & `PRESET_SWAP_FROM_VARIANT` (`8/8` bucket), và E2E fail-closed `runFramingAbCompare`. |
| **`test_bench_isolation_guard.mjs`** | Ngoại tuyến | **10/10 PASS (`0` fail, `0` skip)** | Bảo toàn đủ các chốt chặn DB/Redis/Sidecar lõi, planner tắt và `ragIndex=READY`. |
| **Web Unit + `lint` + `build` + Playwright E2E** | Node `tsx` + Vite + Chromium | **9/9 file unit + `lint` + `build` + 9/9 E2E + 13/13 `run_all_tests` PASS** | - `verifiedFactLead.test.ts` (`5/5` PASS) + `8` file unit Web khác (`certificationScenarios` `4/4`, `chatContextFrame` `10/10`, `chatDisplayContract` `15/15`, `civilStatusScenarios` `4/4`, `landConstructionScenarios` `3/3`, `lostBirthScenario` `4/4`, `residencyScenarios` `3/3`, `socialAssistanceScenarios` `4/4`).<br>- `npm run lint` (`tsc --noEmit`) & `npm run build` (`tsc -b && vite build`) PASS.<br>- `test_verified_fact_lead_e2e.mjs` (`9/9` PASS, gồm Ca 9 `DOCUMENTS` `LLM_PRESET` giữ `O1`, `C1` `"thành phần hồ sơ"`, `LEGAL_DISCLAIMER` `"hồ sơ"` đúng `1` lần trên UI & Copy).<br>- `CI_FRONTEND_ONLY=true node frontend/scripts/run_all_tests.mjs`: `13/13` suite PASS (`0` fail, `0` skip). |
| **Mobile Vitest + `typecheck`** | Vitest + `tsc --noEmit` | **28/28 file (`180/180` test) + `tsc --noEmit` PASS** | Đã bao gồm hồi quy `VERIFY02` mới trong `mobile/src/__tests__/verifiedFactLead.test.ts` (`4/4` test trong file), `0` fail, `0` skip. |
| **`FLAG_OFF_PREFLIGHT` mới** *(Live Air-Gapped Flag-OFF Docker)* | Stack cô lập `127.0.0.1:18094` (`runId=20261214172711-22f905`, `ragIndex=READY` `101/101`, `llmAnswerEnabled=false`, **`0` lượt Gemini**) | **`30/30` tập chính ĐẠT (`100%`)**<br>**`6/10` tập dự phòng ĐẠT** | - Artefact mới: [`docs/testing/evidence/verify02_framing_30_preflight_post_vfl_fix.json`](../../docs/testing/evidence/verify02_framing_30_preflight_post_vfl_fix.json) (giữ nguyên artefact cũ `verify02_framing_30_preflight.json`).<br>- `30/30` `mainQueries` trả HTTP `200`, `rawDecision=ANSWER`, đúng `expectedProcedureCode`, `citationsDisplayed=true`, `rawQueryPreserved=true`, `scenarioMatched=false`, `Web == Mobile`. |

---

## 4. Cổng Chạy thật `FRAMING_AB_COMPARE` & Bước Tiếp theo cho Khánh

- **Trạng thái hiện tại:** Đã **đạt đủ điều kiện tiền kiểm** (`30/30` ngoại tuyến chặt + `30/30` Flag-OFF Docker + 100% Web/Mobile/Playwright PASS), nhưng **dừng đúng quy trình tại cổng chạy Gemini thật** vì `BENCH_GEMINI_API_KEY` chưa được nạp ở phiên chạy (`Process=False`, `User=False`). Chưa sinh phiếu `REAL`.
- **Bước tối thiểu Khánh cần làm để chạy `FRAMING_AB_COMPARE` thật (khi muốn chấm mù 30 cặp):**
  1. Nạp biến môi trường `BENCH_GEMINI_API_KEY` vào phiên PowerShell (hoặc scope `User`) — không dán vào chat, không lưu vào repo/file.
  2. Chạy một lệnh sau trên stack Flag-ON cô lập (`PRESET_SWAP_FROM_VARIANT`, `gemini-3.5-flash-lite`, `pacing=4500ms`):
     ```powershell
     powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'E:\SmartWardAI-m2-scenarios\frontend\scripts\run_r2_isolated_bench_env.ps1' -LlmAnswerEnabled 'true' -HostPort 18095 -RunLabel 'verify02-framing-real' -Command "Set-Location 'E:\SmartWardAI-m2-scenarios\frontend'; `$env:VERIFY02_FRAMING_MODE='FRAMING_AB_COMPARE'; `$env:VERIFY02_CONTROL_STRATEGY='PRESET_SWAP_FROM_VARIANT'; `$env:VERIFY02_FRAMING_LIVE_REAL='true'; `$env:M2_API_BASE_URL_ON=`$env:M2_API_BASE_URL; `$env:VERIFY_CONTAINER_ON=`$env:VERIFY_CONTAINER; `$env:VERIFY02_ON_PACING_MS='4500'; node .\node_modules\tsx\dist\cli.mjs .\scripts\run_verify02_framing_blind.mjs"
     ```
  3. Kiểm tra `docs/testing/evidence/verify02_framing_REAL_technical_report.json` và chấm riêng `docs/testing/evidence/verify02_framing_REAL_tone_sheet.csv` (giữ kín `verify02_framing_REAL_tone_key.csv` cho tới khi chấm xong).
  4. Xóa `BENCH_GEMINI_API_KEY` khỏi môi trường sau khi chạy xong. Đánh giá độc lập `v4` và kiểm thử Mobile trên thiết bị thật vẫn là các hạng mục riêng.
