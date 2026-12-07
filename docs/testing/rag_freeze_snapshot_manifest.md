# RAG FREEZE SNAPSHOT MANIFEST (`chore/rag-freeze-snapshot`)

> **QUY TẮC ĐÓNG BĂNG (BẮT BUỘC):** Từ mốc snapshot này trở đi, **KHÔNG ĐƯỢC CHỈNH SỬA** ngưỡng ($\theta$, $\theta_{lower}$), danh sách `smartward.rag.confusable-pairs`, các rule trong `RagScopeRouter`, hoặc từ điển `FAQ_ALIASES` cho đến khi chạy xong bộ holdout độc lập `data-pipeline/rag-dataset/real-holdout-30.json` bằng `node data-pipeline/rag-dataset/run_real_holdout_eval.mjs`.
> Mọi thay đổi tham số sau khi nhìn thấy kết quả holdout phải được mở nhánh/chu kỳ đánh giá mới; hiện tại **`real-holdout-30.json` chưa đọc và chưa chạy**.

---

## 1. Thông tin Phiên bản, Git & Môi trường Khởi tạo Sạch (`docker compose down -v`)
- **Nhánh đóng băng:** `chore/rag-freeze-snapshot` (tách từ `develop` sau merge `76b7291` của `bugfix/rag-confirm-policy-and-seeder-errors`)
- **Quy trình dựng DB sạch:** `docker compose down -v` $\rightarrow$ `docker compose up -d --build` (cổng Backend host `127.0.0.1:8082->8080/tcp`)
- **Sidecar ONNX (`http://localhost:8000/health`):** `status=UP`, `model="bkai_pho_bert_ft_v1"`, `embedding_dim=768`, `quantization="Dynamic INT8"`, **`onnx_loaded=true`**, `mode="onnx-int8"`
- **Nhật ký đồng bộ nền (`smartward-backend`):** `Synchronized 101/101 active chunk embeddings; atomically switched query model to 'bkai_pho_bert_ft_v1'`, `0` dòng `DeterministicMockAiClient` fallback, `0` lỗi `422`/`503` bên sidecar.
- **Trạng thái `GET http://127.0.0.1:8082/api/v1/health` (`data.ragIndex`):**
```json
{
  "status": "READY",
  "activeModel": "bkai_pho_bert_ft_v1",
  "syncComplete": true,
  "syncedChunks": 101,
  "pendingChunks": 101,
  "failedChunks": 0,
  "hasError": false
}
```

---

## 2. Thống kê PostgreSQL Sạch (`admin_procedures`: `40 ACTIVE`; `legal_chunks`: `327` rows)

| `status` | `chunk_type` | `embedding_model` | Có vector (`embedding IS NOT NULL`) | Số lượng (`count`) | Ghi chú |
| :---: | :--- | :--- | :---: | ---: | :--- |
| `ACTIVE` | `FAQ_ALIASES` | `bkai_pho_bert_ft_v1` | `true` | `5` | `5` thủ tục mẫu đồng bộ PhoBERT ONNX |
| `ACTIVE` | `OVERVIEW` | `bkai_pho_bert_ft_v1` | `true` | `35` | `35` thủ tục tra cứu vector |
| `ACTIVE` | `PROCESS_STEP` | `bkai_pho_bert_ft_v1` | `true` | `35` | `35` thủ tục tra cứu vector |
| `ACTIVE` | `REQUIRED_DOCUMENTS` | `bkai_pho_bert_ft_v1` | `true` | `35` | `35` thủ tục tra cứu vector |
| `ACTIVE` | `LEGAL_BASIS` | `metadata_only` | `false` | `40` | Toàn bộ `40/40` TTHC lưu metadata-only + FTS (`V37`) |
| `ACTIVE` | `OVERVIEW` | `metadata_only` | `false` | `5` | `5` mã placeholder ngoài chỉ mục vector |
| `ACTIVE` | `PROCESS_STEP` | `metadata_only` | `false` | `5` | `5` mã placeholder ngoài chỉ mục vector |
| `ACTIVE` | `REQUIRED_DOCUMENTS` | `metadata_only` | `false` | `5` | `5` mã placeholder ngoài chỉ mục vector |
| `INACTIVE` | `LEGAL_BASIS` | `bkai_pho_bert_ft_v1` | `true` | `37` | Dữ liệu `V2` cũ bị `V27` thay thế |
| `INACTIVE` | `OVERVIEW` | `bkai_pho_bert_ft_v1` | `true` | `37` | Dữ liệu `V2` cũ bị `V27` thay thế |
| `INACTIVE` | `PROCESS_STEP` | `bkai_pho_bert_ft_v1` | `true` | `51` | Dữ liệu `V2` cũ bị `V27` thay thế |
| `INACTIVE` | `REQUIRED_DOCUMENTS` | `bkai_pho_bert_ft_v1` | `true` | `37` | Dữ liệu `V2` cũ bị `V27` thay thế |

- **Tổng kết chỉ mục vector hiệu lực (`ACTIVE` + `embedding IS NOT NULL`):** **`110`** chunks (`35 + 35 + 35 + 5`), **`100%`** `bkai_pho_bert_ft_v1` (`onnx-int8`).
- **Tổng kết metadata-only (`ACTIVE` + `embedding IS NULL`):** **`55`** chunks (`40 LEGAL_BASIS` + `15` chunks thuộc `5` thủ tục placeholder).

---

## 3. Cấu hình Tham số Đóng băng
- **Embedding mặc định:** `sidecar` $\rightarrow$ `bkai_pho_bert_ft_v1` (PhoBERT INT8 ONNX local).
- **Ngưỡng áp dụng (`application.yml`):**
  - `smartward.rag.model-thresholds.bkai_pho_bert_ft_v1`: **`theta = 0.60`**, **`theta-lower = 0.48`** *(tạm thời, chờ đo trên `real-holdout-30.json`)*.
  - Fallback model khác (Gemini, v.v.): **`default-threshold = 0.78`**, **`theta-lower = 0.42`**, **`top-k = 3`**.
- **Danh sách `smartward.rag.confusable-pairs` (`11` cặp — *dữ liệu phát triển*, kích hoạt nút xác nhận khi `top2 >= 0.48` và `gap < 0.08`):**
  - `TTHC-BT-01:TTHC-BT-02`, `TTHC-BT-02:TTHC-BT-04`, `TTHC-BT-01:TTHC-BT-04`
  - `TTHC-CT-01:TTHC-CT-02`, `TTHC-CT-01:TTHC-HT-04`
  - `TTHC-HT-03:TTHC-HT-13`, `TTHC-HT-05:TTHC-HT-07`
  - `TTHC-CR-03:TTHC-CR-06`, `TTHC-CR-01:TTHC-CR-06`
  - `TTHC-HT-11:TTHC-HT-13`, `TTHC-HT-11:TTHC-HT-03`
- **`RagScopeRouter` (`13` rule tổng quát):** `COURT`, `IMMIGRATION`, `VEHICLE_REG`, `CCCD`, `DRIVER_LICENSE`, `TAX`, `SOCIAL_INSURANCE`, `BUSINESS_REG`, `CRIMINAL_RECORD`, `PROVINCIAL_LAND`, `EID_VNEID`, `CIVIL_ENFORCEMENT`, `NOTARY_REAL_ESTATE`.
- **Thông tin liên hệ hỗ trợ công dân (cấu hình hóa tại Backend `smartward.support.*`, Frontend `src/config/supportContact.ts`, Mobile `src/config/supportContact.ts`):**
  - Hotline mặc định: **`18001096`** (`Tổng đài 18001096`)
  - Nguồn chính thức: **Cổng Dịch vụ công Quốc gia (`dichvucong.gov.vn`, Văn phòng Chính phủ)**
  - Nhãn Bộ phận tiếp nhận: `Bộ phận Tiếp nhận và Trả kết quả (Một cửa)`

---

## 4. Kết quả Đo Đóng băng Trên DB Sạch (`110` vectors PhoBERT ONNX + `40` `LEGAL_BASIS` metadata-only)

### 4.1 Recall@1, Recall@3, MRR (`57` câu hợp lệ, không placeholder)
| Tập | `n` | **`Recall@1`** (`k/n`, 95% Clopper-Pearson CI) | **`Recall@3`** (`k/n`, 95% Clopper-Pearson CI) | **`MRR`** |
| :--- | ---: | :--- | :--- | ---: |
| `dev` (`16` thủ tục) | `28` | **`17/28`** (`60.71%`, `[0.4058, 0.7850]`) | **`22/28`** (`78.57%`, `[0.5905, 0.9170]`) | `0.7270` |
| `test` *(tham khảo, `16` thủ tục)* | `29` | **`23/29`** (`79.31%`, `[0.6028, 0.9201]`) | **`25/29`** (`86.21%`, `[0.6834, 0.9611]`) | `0.8448` |
| **Gộp (`all`, `32` thủ tục)** | `57` | **`40/57`** (`70.18%`, `[0.5660, 0.8157]`) | **`47/57`** (`82.46%`, `[0.7009, 0.9125]`) | `0.7869` |

### 4.2 So sánh 3 chính sách (`0.60 / 0.48`, 95% Clopper-Pearson CI)
| Chính sách & Tập | `n` | **`ANSWER` đúng** (`k/n`, 95% CI) | **`ANSWER` sai thủ tục** (`k/n`, 95% CI) | Nút sửa đúng | Đúng vùng nút (`k/n_vùng`, 95% CI) | **Bao phủ hữu hiệu** (`ANSWER` + Top-3, 95% CI) | `HITL` (`< 0.48`, 95% CI) |
| :--- | ---: | :--- | :--- | :---: | :--- | :--- | :--- |
| **Baseline** (`dev`) | `28` | `8/28` (`28.57%`, `[0.1322, 0.4867]`) | `3/28` (`10.71%`, `[0.0227, 0.2823]`) | `3/3` | `10/14` (`71.43%`, `[0.4190, 0.9161]`) | `18/28` (`64.29%`, `[0.4407, 0.8136]`) | `3/28` (`10.71%`, `[0.0227, 0.2823]`) |
| **Cùng họ** (`dev`) | `28` | `0/28` (`0%`, `[0, 0.1234]`) | `0/28` (`0%`, `[0, 0.1234]`) | — | `21/25` (`84.00%`, `[0.6392, 0.9546]`) | `21/28` (`75.00%`, `[0.5513, 0.8931]`) | `3/28` (`10.71%`, `[0.0227, 0.2823]`) |
| **Cặp dễ nhầm** (`dev`, *dữ liệu phát triển*) | `28` | `7/28` (`25.00%`, `[0.1069, 0.4487]`) | `1/28` (`3.57%`, `[0.0009, 0.1835]`) | `1/1` | `13/17` (`76.47%`, `[0.5010, 0.9319]`) | `20/28` (`71.43%`, `[0.5133, 0.8678]`) | `3/28` (`10.71%`, `[0.0227, 0.2823]`) |
| **Baseline** (`test`, *tham khảo*) | `29` | `17/29` (`58.62%`, `[0.3894, 0.7648]`) | `1/29` (`3.45%`, `[0.0009, 0.1776]`) | `1/1` | `5/7` (`71.43%`, `[0.2904, 0.9633]`) | `22/29` (`75.86%`, `[0.5646, 0.8970]`) | `4/29` (`13.79%`, `[0.0389, 0.3166]`) |
| **Cùng họ** (`test`, *tham khảo*) | `29` | `3/29` (`10.34%`, `[0.0219, 0.2735]`) | `0/29` (`0%`, `[0, 0.1194]`) | — | `20/22` (`90.91%`, `[0.7084, 0.9888]`) | `23/29` (`79.31%`, `[0.6028, 0.9201]`) | `4/29` (`13.79%`, `[0.0389, 0.3166]`) |
| **Cặp dễ nhầm** (`test`, *dữ liệu phát triển*) | `29` | `14/29` (`48.28%`, `[0.2945, 0.6747]`) | `0/29` (`0%`, `[0, 0.1194]`) | — | `9/11` (`81.82%`, `[0.4822, 0.9772]`) | `23/29` (`79.31%`, `[0.6028, 0.9201]`) | `4/29` (`13.79%`, `[0.0389, 0.3166]`) |
| **Baseline** (`all`, `n=57`) | `57` | `25/57` (`43.86%`, `[0.3074, 0.5764]`) | `4/57` (`7.02%`, `[0.0195, 0.1700]`) | `4/4` | `15/21` (`71.43%`, `[0.4782, 0.8872]`) | `40/57` (`70.18%`, `[0.5660, 0.8157]`) | `7/57` (`12.28%`, `[0.0508, 0.2368]`) |
| **Cùng họ** (`all`, `n=57`) | `57` | `3/57` (`5.26%`, `[0.0110, 0.1462]`) | `0/57` (`0%`, `[0, 0.0627]`) | — | `41/47` (`87.23%`, `[0.7426, 0.9517]`) | `44/57` (`77.19%`, `[0.6416, 0.8726]`) | `7/57` (`12.28%`, `[0.0508, 0.2368]`) |
| **Cặp dễ nhầm** (`all`, *dữ liệu phát triển*) | `57` | **`21/57`** (`36.84%`, `[0.2445, 0.5066]`) | **`1/57`** (`1.75%`, `[0.0004, 0.0939]`) | `1/1` | **`22/28`** (`78.57%`, `[0.5905, 0.9170]`) | **`43/57`** (`75.44%`, `[0.6224, 0.8587]`) | `7/57` (`12.28%`, `[0.0508, 0.2368]`) |

### 4.3 Kết quả Router & Các tập bẫy trên snapshot sạch (`n = 57` hợp lệ, `n = 47` bẫy)
- **Chặn nhầm trên câu hợp lệ:** **`0/57`** (`95% CI [0, 0.0627]`).
- **Tập bẫy:**
  - Bẫy cũ `dev` (`n=7`): `REDIRECT = 5`, vùng nút `= 0/7` (`[0, 0.4096]`), `HITL = 2`, `FAR = 0/7` (`[0, 0.4096]`).
  - Bẫy cũ `test` *(đã dùng tham khảo, `n=8`)*: `REDIRECT = 4`, vùng nút `= 0/8` (`[0, 0.3694]`), `HITL = 4`, `FAR = 0/8` (`[0, 0.3694]`).
  - Bẫy khó `dev` *(tự đánh giá, `n=16`)*: `REDIRECT = 15`, vùng nút `= 0/16` (`[0, 0.2059]`), `HITL = 1`, `FAR = 0/16` (`[0, 0.2059]`).
  - Bẫy khó `test` *(tự đánh giá, **đã bị nhìn trước — không dùng chứng minh bảo vệ tổng quát**, `n=16`)*: `REDIRECT = 8`, vùng nút `= 0/16` (`[0, 0.2059]`), `HITL = 8`, `FAR = 0/16` (`[0, 0.2059]`).

### 4.4 Phân tích các câu hợp lệ rơi vào HITL (`< 0.48`, chỉ đo không đổi hành vi)
- Trên snapshot sạch (`onnx-int8` + `110` vector đồng nhất), có **`7 / 57` (`12.28%`, 95% CI `[0.0508, 0.2368]`)** câu hợp lệ rơi vào HITL (`< 0.48`): `3` câu ở `dev`, `4` câu ở `test`.
- **Số câu HITL có thủ tục đúng nằm trong Top-3 ứng viên:** **`3 / 7` (`42.86%`, 95% CI `[0.0990, 0.8159]`)** (trong đó `2/7` đứng ở Top-1 là `RAG-NAT-008` `0.4666` và `RAG-NAT-009` `0.4458`, `1/7` đứng ở Top-2 là `RAG-NAT-013` `0.3141`); `4 / 7` nằm ngoài Top-3 (`RAG-NAT-001` hạng 4, `RAG-NAT-003` hạng 11, `RAG-NAT-023` hạng 9, `RAG-NAT-025` hạng 6).

### 4.5 Kiểm chứng End-to-End truy xuất `LEGAL_BASIS` (`metadata_only`) qua FTS
- Trong `backend/src/main/resources/benchmark/rag/ground-truth.json` (`80` câu) có **`10` câu** `expectedChunkType = "LEGAL_BASIS"` (`RAG-DIR-003, 007, 011, 015, 019, 023, 027, 031, 035, 039`).
- **Vấn đề phát hiện khi test E2E lần đầu:** Với câu tiếng Việt đầy đủ (`"Căn cứ pháp lý của thủ tục đăng ký khai sinh là văn bản nào?"`), hàm `plainto_tsquery('simple', :queryText)` ghép phép `AND` lên cả từ đệm (`là`, `văn`, `bản`, `nào`, `chính`, `của`), trả về **`0 / 12`** dòng FTS.
- **Sau khi sửa rút từ khóa lõi cho nhánh ý định pháp lý** (`RagIntentAndContextResolver.extractCoreKeywordsForLegalBasisFts` + `LegalChunkRepository.findTopKLegalBasisByFullTextWithAcl`, giữ nguyên ngưỡng/alias/router):
  - **2 câu hỏi tự nhiên kiểm chứng (`khai sinh`, `kết hôn`):** `2/2` FTS tìm đúng `LEGAL_BASIS` (`TTHC-HT-01`, `TTHC-HT-02`) và `POST /api/v1/rag/ask` trả `200`, `abstained = false`, trích dẫn trực tiếp `TTHC-HT-01_V27_LEGAL_BASIS` và `TTHC-HT-02_V27_LEGAL_BASIS`.
  - **Trên `10` câu `LEGAL_BASIS` trong `ground-truth.json`:** **`7 / 10` (`70.0%`, 95% CI `[0.3475, 0.9333]`)** FTS truy xuất đúng chunk `LEGAL_BASIS` (`embedding = NULL, embedding_model = 'metadata_only'`) của mã mong đợi (`RAG-DIR-003, 007, 015, 023, 027, 031, 035`). `3/10` còn lại gồm `RAG-DIR-011` (`TTHC-CR-05` deprecated, FTS về `TTHC-CR-02`), `RAG-DIR-019` (`TTHC-CT-03` không có trong 40 mã hiện hành, FTS về `TTHC-CT-01`), và `RAG-DIR-039` (`TTHC-XD-01` placeholder bị loại + câu quá dài trả HTTP `422`). Đầu ra `/api/v1/rag/ask` trích dẫn trực tiếp `*_LEGAL_BASIS` cho `3/7` ca hợp lệ (`RAG-DIR-007, 027, 035`), `3/7` trả đúng mã qua `REQUIRED_DOCUMENTS`, `1/7` (`RAG-DIR-031`) vào `NEEDS_CONFIRMATION_CONFUSABLE_PAIR`.
