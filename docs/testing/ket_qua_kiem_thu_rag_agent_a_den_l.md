# Báo Cáo Kiểm Thử Chất Lượng Truy Xuất RAG & Ngưỡng Theo Model — Nhánh `bugfix/rag-retrieval-quality`

> Tài liệu chuẩn tại `docs/testing/ket_qua_kiem_thu_rag_agent_a_den_l.md`. Dữ liệu điểm cosine đính kèm tại [`docs/testing/rq1_phobert_scores.csv`](rq1_phobert_scores.csv) và [`docs/testing/hard_traps_phobert_scores.csv`](hard_traps_phobert_scores.csv). Mọi bộ câu hỏi do agent tự tạo hoặc tự chấm đều được đánh dấu **"tự đánh giá"**.

---

## 1. Làm sạch Chỉ mục Vector & Khung `FAQ_ALIASES` (`bkai_pho_bert_ft_v1` thật)

- **Chỉnh sửa dữ liệu & chỉ mục (`bugfix/rag-retrieval-quality`):**
  1. `LegalChunkRepository.findTopKSimilarChunksWithAcl` & `ProcedureDataSeeder`: loại **5 thủ tục placeholder** (`TTHC-BT-05`, `TTHC-DC-01`, `TTHC-DC-02`, `TTHC-XD-01`, `TTHC-XD-02`) khỏi chỉ mục vector (chỉ tra cứu danh mục) và tách `chunk_type = 'LEGAL_BASIS'` lưu làm metadata (không nhúng vector), giảm chỉ mục vector từ `161` xuống `106` chunks.
  2. `data-pipeline/rag-dataset/ground-truth.json`: sửa 3 câu deprecated về mã hiện hành (`RAG-DIR-006 -> TTHC-BT-02`, `RAG-DIR-011 -> TTHC-CR-02`, `RAG-DIR-019 -> TTHC-CT-01`); gắn nhãn `expectedBehavior: "REFERENCE_ONLY_PLACEHOLDER"` cho 8 câu thuộc 5 mã placeholder để đánh giá riêng.
  3. Khung `backend/src/main/resources/db/seed/faq_aliases_template.json`: tạo đủ khung **40 thủ tục**, điền mẫu **5 thủ tục** (`TTHC-HT-01`, `TTHC-HT-02`, `TTHC-HT-11`, `TTHC-CR-01`, `TTHC-CT-01`) — **35 thủ tục còn lại để trống `PENDING_MENTOR_INPUT` chờ Khánh/GVHD điền** (không tự bịa).

### Bảng Recall@1, Recall@3, MRR trên `57` câu active thật *(PhoBERT `bkai_pho_bert_ft_v1`)*

| Cấu hình chỉ mục | Số chunks vector | **Recall@1** | **Recall@3** | **MRR** | Ghi chú |
| :--- | ---: | ---: | ---: | ---: | :--- |
| **Trước** (toàn bộ chunk active cũ) | 161 | 70.18% (`0.7018`) | 84.21% (`0.8421`) | 0.7822 | Có chứa `LEGAL_BASIS` & 5 mã placeholder |
| **Sau làm sạch** (bỏ `LEGAL_BASIS` + 5 placeholder) | 106 | 61.40% (`0.6140`) | 78.95% (`0.7895`) | 0.7146 | Một số câu *"Căn cứ pháp lý..."* giảm điểm do bỏ nhúng `LEGAL_BASIS` |
| **Sau làm sạch + 5 mẫu `FAQ_ALIASES`** | 111 | **66.67%** (`0.6667`) | **85.96%** (`0.8596`) | **0.7688** | Vượt Recall@3 trước khi làm sạch dù ít hơn 50 chunks |
| *Riêng 11 câu thuộc 5 mã điền mẫu `FAQ_ALIASES` (Clean vs +FAQ)* | — | 45.45% -> **72.73%** | 54.55% -> **90.91%** | 0.5272 -> **0.8258** | Chứng minh hiệu quả khi điền đủ 35 mã còn lại |

---

## 2. Bộ 32 câu bẫy khó gần miền hành chính *(tự đánh giá)*

- Tập [`data-pipeline/rag-dataset/hard-traps-out-of-scope.json`](../../data-pipeline/rag-dataset/hard-traps-out-of-scope.json) gồm **32 câu bẫy khó** (ly hôn, tách thửa/sang tên sổ đỏ khác huyện, bấm biển số/sang tên xe, thuế, BHXH/thất nghiệp, GPKD, hộ chiếu, visa, GPLX, lý lịch tư pháp, sửa CCCD, VNeID, PCCC, VSATTP...) chia `16 dev / 16 test`, đánh giá trên chỉ mục sạch `111` chunks PhoBERT:
- **Phân bố `S_max` trên 32 bẫy khó:** `min = 0.2743`, `median = 0.4131`, `p90 = 0.5144`, `max = 0.5940`.
- **FAR (bẫy trả lời sai) theo ngưỡng trên PhoBERT (không đổi `application.yml`):**
  - Tại **`θ = 0.52`:** **`3 / 32` (`9.4%`)** (`2/16 dev`, `1/16 test`: `HTRAP-14` `0.5940` gia hạn visa/tạm trú -> `TTHC-CR-04`, `HTRAP-02` `0.5659` thuận tình ly hôn -> `TTHC-CT-08`, `HTRAP-24` `0.5413` công chứng mua bán nhà đất 3 tỷ -> `TTHC-CT-04`).
  - Tại **`θ = 0.60`:** **`0 / 32` (`0.0%`)** (`0/16 dev`, `0/16 test`).
  - Tại **`θ = 0.78`:** **`0 / 32` (`0.0%`)** (`0/16 dev`, `0/16 test`).

---

## 3. Hiệu chuẩn `dev` / `test` đủ 6 cột (gồm "Trả lời sai thủ tục trên câu hợp lệ")

Chia 32 mã thủ tục có câu hỏi trong tập `57` câu active thành **`dev` (`16` mã: `28` hợp lệ + `23` bẫy = `7` bẫy cũ + `16` bẫy khó)** và **`test` (`16` mã khác hoàn toàn: `29` hợp lệ + `24` bẫy = `8` bẫy cũ + `16` bẫy khó)**. *Lưu ý: bộ `dev`/`test` có bao gồm các câu bẫy khó **tự đánh giá**.*

| Tập & Ngưỡng `(θ, θ_lower)` | Tổng hợp lệ | **Trả lời đúng mã** | **Trả lời sai thủ tục** *(ANSWER sai mã)* | Từ chối (`ABSTAIN`/HITL) | Hỏi làm rõ (`CLARIFY`) | **Bẫy trả lời sai (`FAR`)** | Số câu vào HITL (`Hợp lệ+Bẫy`) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `dev` — Baseline `(0.78, 0.42)` | 28 | 0 (`0.0%`) | 0 (`0.0%`) | 6 | 22 | 0 / 23 (`0.0%`) | 7 |
| `test` — Baseline `(0.78, 0.42)` | 29 | 3 (`10.3%`) | 0 (`0.0%`) | 10 | 16 | 0 / 24 (`0.0%`) | 15 |
| `dev` — Ngưỡng `(0.52, 0.48)` | 28 | 7 (`25.0%`) | **9 (`32.1%`)** | 9 | 3 | **2 / 23 (`8.7%`)** | 4 |
| `test` — Ngưỡng `(0.52, 0.48)` | 29 | 21 (`72.4%`) | 1 (`3.4%`) | 7 | 0 | **1 / 24 (`4.2%`)** | 4 |
| `dev` — Ngưỡng `(0.60, 0.42)` | 28 | 3 (`10.7%`) | 3 (`10.7%`) | 4 | 18 | 0 / 23 (`0.0%`) | 5 |
| `test` — Ngưỡng `(0.60, 0.42)` | 29 | 16 (`55.2%`) | 1 (`3.4%`) | 4 | 8 | 0 / 24 (`0.0%`) | 9 |
| `dev` — Tối ưu 0-FAR trên dev `(0.66, 0.64)` | 28 | 3 (`10.7%`) | 0 (`0.0%`) | 25 | 0 | 0 / 23 (`0.0%`) | 0 |
| `test` — Khóa `(0.66, 0.64)` (không chỉnh test) | 29 | 11 (`37.9%`) | 1 (`3.4%`) | 17 | 0 | 0 / 24 (`0.0%`) | 2 |

- **Kết luận cho `RagThresholdConfig`:** Đã thêm map `smartward.rag.model-thresholds` theo `embedding_model`, nhưng **mặc định vẫn giữ `0.78 / 0.42`** trong `application.yml` cho tới khi bạn duyệt giá trị riêng cho `bkai_pho_bert_ft_v1` (gợi ý cân nhắc `~0.60` kết hợp thêm `FAQ_ALIASES` & hybrid BM25/FTS, thay vì `0.52` vốn bị thủng 3 bẫy khó).

---

## 4. Thử nghiệm quy trình `dev`/`test` với `gemini-embedding-001`

- Chạy trực tiếp trên `106` chunks đã làm sạch (`delay = 600 ms/request`, retry `15 s` khi gặp 429): đồng bộ thành công tới chunk `75/106`, retry 15s khi gặp 429 đầu tiên, rồi **dừng hẳn ở chunk `80/106` (`TTHC-HT-07_V27_OVERVIEW`) do `HTTP 429 RESOURCE_EXHAUSTED` (vượt hạn mức Free Tier Gemini API)**.
- **Chưa đo được** phân bố `S_max`, Recall@3, MRR và FAR trên `dev`/`test` cho `gemini-embedding-001` (không suy đoán).

---

## 5. UX mức tin cậy trung bình (`θ_lower <= S_max < θ`) & Map Ngưỡng theo Model

- `RagPromptAndCitationHelper.resolveGrayZoneMessage` & `RagQueryService`: khi câu hỏi ở vùng tin cậy trung bình (và không phải near-tie), câu trả lời mở đầu bằng *"Mình hiểu bạn đang hỏi về <tên thủ tục>. Nếu chưa đúng, hãy chọn thủ tục khác bên dưới..."* kèm danh sách nút ứng viên khác (tối đa 6 nút) thay vì trả lời im lặng.
- `RagThresholdConfig`: đọc `smartward.rag.model-thresholds.<modelId>.theta / theta-lower`, fallback `(0.78, 0.42)` khi chưa cấu hình.

---

## 6. Kết quả Kiểm thử sau lần sửa code cuối & Phần chưa xác minh

| Hạng mục | Lệnh chạy | Kết quả thật | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Backend JUnit + Docker Testcontainers** | `mvn test "-DargLine=-Dapi.version=1.44"` (Temurin JDK `21.0.13.1`, Docker Engine `29.10.1`) | **`674 / 674 PASS, 0 Failures, 0 Errors, 0 Skipped`** (`58.687 s`) | Gồm `ProcedureDataSeederTest` (`3/3`), `RagGrayZoneUxTest` (`14/14`), `RagQueryServiceTest` (`18/18`), `RealDatabaseAndRedisBootSmokeTest` (`2/2` boot thật profile `prod`) |
| **Frontend Regression + UX + Build** | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `npm run build` | **`33/33`, `49/49`, `44/44 PASS`**, `vite build` `5.58 s` | Đã kiểm chứng near-tie & thông báo 13/40 |
| **Mobile TypeScript + Vitest** | `tsc --noEmit`, `vitest run` | **`22/22` files, `160/160` tests PASS** (`1.96 s`) | Đã kiểm chứng guard near-tie `requiredDocs` |
| **32 câu bẫy khó & Nhóm A–L / 120 câu *(tự đánh giá)*** | `hard-traps-out-of-scope.json`, Mobile Offline | 32 bẫy: FAR `0/32` ở `0.60`/`0.78`; A–L: `38/38` Đạt *(tự đánh giá)* | Bộ **tự đánh giá** của agent (bộ 40 TTHC offline có rò rỉ nhãn) |
| **Phần chưa xác minh** | Gemini `gemini-embedding-001` + LLM cloud, Nhóm H DB thật, EAS trên thiết bị thật | Chưa đo / Dừng do HTTP `429` ở `80/106` chunks; chưa cài `.apk`/`.ipa` thật; **35 thủ tục trong `faq_aliases_template.json` còn trống chờ Khánh/GVHD điền** | Không suy đoán số liệu chưa đo |
