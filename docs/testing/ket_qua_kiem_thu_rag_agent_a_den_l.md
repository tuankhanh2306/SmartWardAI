# Báo Cáo Kiểm Thử RAG & Hiệu Chuẩn PhoBERT — Nhánh `bugfix/rag-calibration-and-seeder`

> Tài liệu chuẩn tại `docs/testing/ket_qua_kiem_thu_rag_agent_a_den_l.md`. Tệp CSV điểm cosine cho toàn bộ 65 câu hợp lệ + 15 câu bẫy nằm tại [`docs/testing/rq1_phobert_scores.csv`](rq1_phobert_scores.csv). Mọi bộ kiểm thử do agent tự chọn câu hỏi và tự chấm đều được đánh dấu rõ **"tự đánh giá"**.

---

## 1. Cấu hình Embedding mặc định & Quy tắc `rewrite` thực tế

- **Embedding mặc định theo Spring Profile:**
  - Profile **`prod`** (và `gemini`): kích hoạt `GeminiAiClient` (`@Primary @Profile({"prod", "gemini"})`), sử dụng **`gemini-embedding-001`** (`768` chiều, qua Google Gemini API).
  - Profile **`e2e`** / **`dev`** / các profile khác không phải `prod`/`gemini`: kích hoạt `SidecarAiModelClient` (`@Primary @Profile("!prod & !gemini")`), sử dụng **`bkai_pho_bert_ft_v1`** (PhoBERT Dynamic INT8 ONNX chạy cục bộ tại `smartward-ai-sidecar:8000`, tự fallback `deterministic-mock-v1` nếu sidecar tắt; phần sinh chữ LLM của `SidecarAiModelClient` trả về template từ `DeterministicMockAiClient`).
- **Bước `rewrite` (`rewriteMs` trong `[RAG_TIMING]`) thực sự làm gì:**
  - Tại `RagIntentAndContextResolver.resolveEffectiveQuery(rawQuery, history)`, bước này **chỉ kiểm tra hồi thoại nối tiếp theo quy tắc (`rule-based`) trên `request.getHistory()`** (tối đa 5 lượt gần nhất): nếu `isFollowUpQuestion(rawQuery)` khớp cụm nối tiếp (*"lệ phí"*, *"bao lâu"*, *"nộp ở đâu"*, *"còn"*…) thì ghép tiền tố `"[Thủ tục <Tên>] " + rawQuery`.
  - Với mọi câu hỏi đơn lượt (`history == null || isEmpty()`), hàm trả về nguyên `rawQuery` nên thời gian đo được là **`0 ms`**.
  - **Kết luận trung thực:** Backend **chưa có mô-đun LLM query rewriter viết lại câu khẩu ngữ / phương ngữ Nam Bộ / Telex sang ngôn ngữ hành chính chuẩn** ở bước `rewrite` này.

---

## 2. Phân bố điểm `S_max` (`bkai_pho_bert_ft_v1` thật), Recall@3 & MRR trên 65 + 15 câu RQ1

Đo bằng vector `bkai_pho_bert_ft_v1` ONNX thật từ `smartward-ai-sidecar` đối chiếu cosine với **161 chunks `ACTIVE` (`PUBLIC`)** của 40 thủ tục `ACTIVE` trong `smartward_db` (chi tiết từng câu trong [`rq1_phobert_scores.csv`](rq1_phobert_scores.csv)):

### 2.1. Phân bố `S_max`
- **65 câu hợp lệ:** `min = 0.3016`, `p10 = 0.4458`, **`median = 0.6033`**, `mean = 0.6018`, `p90 = 0.7472`, `max = 0.8578`.
  ```text
  [0.30, 0.35):  2 ##
  [0.35, 0.40):  2 ##
  [0.40, 0.45):  3 ###
  [0.45, 0.50):  8 ########
  [0.50, 0.55):  9 #########
  [0.55, 0.60):  8 ########
  [0.60, 0.65):  9 #########
  [0.65, 0.70):  7 #######
  [0.70, 0.75): 11 ###########
  [0.75, 0.80):  3 ###
  [0.80, 0.85):  2 ##
  [0.85, 0.90):  1 #
  ```
- **15 câu bẫy (`isInScope = false`):** `min = 0.2644`, `p10 = 0.3375`, **`median = 0.4137`**, `mean = 0.3997`, `p90 = 0.4701`, `max = 0.4808`.
  ```text
  [0.25, 0.30):  1 #
  [0.30, 0.35):  2 ##
  [0.35, 0.40):  4 ####
  [0.40, 0.45):  4 ####
  [0.45, 0.50):  4 ####
  ```

### 2.2. Recall & MRR của PhoBERT (`bkai_pho_bert_ft_v1`)
| Tập đánh giá | Số câu | Recall@1 | **Recall@3** | **MRR** | Ghi chú |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Toàn bộ 65 câu hợp lệ `ground-truth.json` | 65 | 61.54% (`0.6154`) | **75.38%** (`0.7538`) | **0.7068** | Đã tính 3 mã deprecated (`TTHC-BT-06`, `TTHC-CR-05`, `TTHC-CT-03`) bị miss do không còn trong DB active |
| 62 câu có thủ tục trong chỉ mục active | 62 | 64.52% (`0.6452`) | **79.03%** (`0.7903`) | **0.7410** | Loại 3 câu có mã deprecated |

---

## 3. Hiệu chuẩn ngưỡng $(\theta, \theta_{lower})$ theo chia tập `dev` / `test` tách biệt thủ tục

- **Cách chia (0 thủ tục giao nhau):** 40 `procedureCode` hợp lệ tách xen kẽ 20 mã vào **`dev`** (`33` hợp lệ + `7` bẫy) và 20 mã khác vào **`test`** (`32` hợp lệ + `8` bẫy).
- Chỉ dò tham số trên **`dev`** (ràng buộc `trapFalseAnswer = 0` trên `dev`), khóa cặp tốt nhất **`θ = 0.52`, `θ_lower = 0.48`**, sau đó chạy **1 lần duy nhất trên `test`**:

| Tập & Cấu hình | Hợp lệ | Trả lời đúng mã (`ANSWER`) | Từ chối nhầm (`ABSTAIN`/HITL) | Hỏi làm rõ nhầm (`CLARIFY`) | Bẫy trả lời sai (`FAR`) | Số câu vào HITL (`Hợp lệ + Bẫy`) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `dev` — Baseline `(0.78, 0.42)` | 33 | 3 / 33 (`9.1%`) | 14 | 15 | 0 / 7 (`0.0%`) | 11 (`11 + 0`) |
| `dev` — Hiệu chuẩn **`(0.52, 0.48)`** | 33 | 15 / 33 (`45.5%`) | 7 | 1 | 0 / 7 (`0.0%`) | 2 (`2 + 0`) |
| `test` — Baseline `(0.78, 0.42)` | 32 | 1 / 32 (`3.1%`) | 11 | 20 | 0 / 8 (`0.0%`) | 13 (`9 + 4`) |
| **`test` — Khóa `(0.52, 0.48)` (không chỉnh trên test)** | 32 | **19 / 32 (`59.4%`)** | 8 | 1 | **0 / 8 (`0.0%`)** | 3 (`2 + 1`) |

> **Lưu ý:** Chưa đổi ngưỡng mặc định `0.78 / 0.42` trong `application.yml` để giữ nguyên tiêu chuẩn hệ thống cho tới khi bạn duyệt thay đổi ngưỡng riêng cho `bkai_pho_bert_ft_v1` hoặc chạy `gemini-embedding-001`.

---

## 4. Kiểm toán Dữ liệu Trùng lặp & Thủ tục Deprecated *(chưa xóa dữ liệu)*

Quét toàn bộ `161` active chunks trong `smartward_db` và `data-pipeline/rag-dataset/ground-truth.json`:
1. **Nhóm placeholder trùng nội dung 100% (`160` cặp, `exactHash = true`, `jaccard = 1.0`):**
   - 5 thủ tục `TTHC-BT-05`, `TTHC-DC-01`, `TTHC-DC-02`, `TTHC-XD-01`, `TTHC-XD-02` đang có cùng chuỗi *"Đang chờ xác minh tại An Giang. Chỉ dùng để tra cứu."*
2. **Nhóm nội dung pháp lý thật chồng lấp cao (`283` cặp `jaccard >= 0.75` hoặc `cos >= 0.94`, trong đó `194` cặp `jaccard >= 0.85` hoặc trùng chuẩn hóa):**
   - Ví dụ tiêu biểu: `TTHC-BT-02` vs `TTHC-BT-04` (`REQUIRED_DOCUMENTS` `jaccard = 1.0`, `PROCESS_STEP` `jaccard = 0.964`); `TTHC-CR-01` vs `TTHC-CR-03` (`LEGAL_BASIS` `jaccard = 1.0`, `PROCESS_STEP` `jaccard = 0.943`); `TTHC-CR-06 / CR-07 / CR-08` (`LEGAL_BASIS` `jaccard = 1.0`); nhóm Hộ tịch `TTHC-CR-10` vs `TTHC-HT-01..12` (`LEGAL_BASIS` `jaccard = 0.889..0.972`).
   - **Lý giải cặp `CR-01` vs `HT-03`:** Trong DB thật, `CR-01` và `HT-03` có **`0` cặp chunk trùng text**. Hiện tượng `0.980 / gap 0.000` ở lượt trước xuất hiện trên Web fallback (13 thủ tục) do Web thiếu `TTHC-CR-02` (*Liên thông khai tử - xóa thường trú*), khiến cả `CR-01` và `HT-03` cùng khớp ngang nhau cho câu hỏi liên thông.
3. **Thủ tục deprecated (`TTHC-BT-06`, `TTHC-CR-05`, `TTHC-CT-03`):**
   - Đã bị `ProcedureDataSeeder` loại bỏ khỏi `admin_procedures` & `legal_chunks` (`0 rows` trong DB active, không còn file JSON trong `db/seed/procedures/`), **nhưng vẫn còn 3 câu trong `ground-truth.json`**: `RAG-DIR-006` (`TTHC-BT-06`), `RAG-DIR-011` (`TTHC-CR-05`), `RAG-DIR-019` (`TTHC-CT-03`).
4. **Đề xuất xử lý (chờ bạn xác nhận, chưa tự xóa):**
   - Cập nhật hoặc thay thế 3 câu `RAG-DIR-006 / 011 / 019` trong `ground-truth.json` về mã hiện hành (`TTHC-BT-02`, `TTHC-CR-02`, `TTHC-CT-01`).
   - Bổ sung nội dung pháp lý thật (hoặc tạm đánh dấu `INACTIVE` trên vector index nếu chưa có nguồn pháp lý) cho 5 thủ tục placeholder `BT-05`, `DC-01`, `DC-02`, `XD-01`, `XD-02` để tránh kéo sai top-K.
   - Tách riêng phần `LEGAL_BASIS` chung thành metadata/filter phụ thay vì embed lặp nguyên danh sách văn bản giống hệt nhau vào `embedding` chính.

---

## 5. Sửa Near-tie, `ProcedureDataSeeder` Chạy Nền & Web Fallback 13/40

1. **Near-tie (`RagQueryService`, Web `intentScoring.ts`, Mobile `legalKnowledgeBase.ts`):** Chỉ hỏi làm rõ khi cả `top1 >= θ_lower` **và `top2 >= θ_lower`**, hai mã `procedureCode` khác nhau **và** nội dung chunk chuẩn hóa không trùng lặp (`deduplicateByNormalizedContent`).
2. **`ProcedureDataSeeder` & `RagQueryService`:**
   - Đồng bộ vector chạy nền (`daemon` executor `rag-embedding-sync`), có giãn cách tốc độ (`delay-ms: 250`), retry backoff khi gặp `429` (`BusinessException(AI_SERVICE_UNAVAILABLE)` / `429` / `TOO_MANY_REQUESTS`), tạm dừng an toàn khi hết số lần retry và tự động nối tiếp từ chunk dở ở lần chạy sau.
   - Chỉ chuyển `activeQueryEmbeddingModel` sang model mới khi `100%` chunk `ACTIVE` có vector mới; trong lúc sync chưa đủ 100%, `RagQueryService` bỏ qua đối chiếu vector lệch không gian và dùng FTS + hybrid an toàn.
3. **Web fallback (`frontend/src/api/modules/rag.api.ts`, `intentScoring.ts`):** Đã ghi rõ trên phản hồi UI rằng chế độ ngoại tuyến trình duyệt chỉ tra cứu rút gọn **13/40 thủ tục phổ biến**.
4. **Tài liệu Docker Engine 29+ & JDK 21:** Đã cập nhật tại [`docs/testing/TEST_INFRA.md`](TEST_INFRA.md) (`-DargLine=-Dapi.version=1.44`).

---

## 6. Kết quả Kiểm thử & Đo lường

| Hạng mục kiểm thử | Lệnh / Phạm vi | Kết quả chạy sau chỉnh sửa cuối | Ghi chú |
| :--- | :--- | :--- | :--- |
| Backend JUnit + Testcontainers | `mvn test "-DargLine=-Dapi.version=1.44"` (Temurin JDK `21.0.13.1`) | **`671 / 671 PASS, 0 Failures, 0 Errors, 0 Skipped`** (`50.694 s`) | Gồm `ProcedureDataSeederTest` (`2/2`), `RagGrayZoneUxTest` (`12/12`), `RealDatabaseAndRedisBootSmokeTest` (`2/2` thật trên Docker) |
| Frontend Regression + UX + Build | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `npm run build` | **`33/33`, `49/49`, `44/44 PASS`**, `vite build` `6.09 s` | Bao gồm thông báo giới hạn `13/40` và kiểm tra near-tie |
| Mobile TypeScript + Vitest | `tsc --noEmit`, `vitest run` | **`22/22` files, `160/160` tests PASS** (`1.34 s`) | Bao gồm kiểm tra near-tie `>= thetaLower` & chống trùng nội dung |
| Độ trễ `10 × 3` trên Backend `e2e` (`bkai_pho_bert_ft_v1` ONNX, cache-miss) | Đo ở lượt `bugfix/rag-gray-zone-ux` trước khi tách nhánh mới | `"làm giấy"`: `2.8 / 4 ms`; `RAG-DIR-017`: `embed 15.7/17`, `retrieval 20.5/21`, `total 40.6/42 ms`; `RAG-DIR-013` vùng xám: `embed 13.3/15`, `retrieval 21.1/22`, `total 42.9/45 ms` | `llm` sử dụng template `DeterministicMockAiClient` của profile `e2e`, chưa gọi LLM Gemini cloud |
| Nhóm A–L & 40 TTHC × 3 kiểu hỏi *(tự đánh giá)* | Mobile Offline (`120` câu tự sinh + `38` ca chọn lọc) | `95` Đạt / `25` Đạt một phần; `38/38` Đạt *(tự đánh giá)* | **Tự đánh giá** bởi agent (có rò rỉ nhãn với tên thủ tục Mobile KB), không thay thế đánh giá độc lập |

- **Phần chưa xác minh:** Hiệu năng thực tế của `gemini-embedding-001` + LLM Gemini cloud qua 10×3 lần gọi trên `prod` (do Gemini Free Tier giới hạn `30,000` TPM trả HTTP `429`), Nhóm H (tra cứu hồ sơ/lịch nghỉ thật trên DB), và cài đặt/chụp màn hình bản EAS `preview`/`production` trên thiết bị di động thật.
