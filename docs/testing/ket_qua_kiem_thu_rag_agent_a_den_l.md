# Báo Cáo Kiểm Thử RAG Scope Router, On-Demand LEGAL_BASIS & Hiệu Chuẩn PhoBERT — Nhánh `bugfix/rag-scope-router`

> Tài liệu chuẩn tại [`docs/testing/ket_qua_kiem_thu_rag_agent_a_den_l.md`](ket_qua_kiem_thu_rag_agent_a_den_l.md). Hướng dẫn vận hành & cấu hình profile xem tại [`docs/testing/TEST_INFRA.md`](TEST_INFRA.md).
> **Lưu ý phương pháp:** Mọi bảng số liệu bên dưới đều ghi rõ cỡ mẫu (`n`) và khoảng tin cậy 95% (Bootstrap `B = 2000`; riêng các ô có **0 sự kiện** `0/n` dùng **giới hạn trên 95% Clopper-Pearson** `[0, 1 - 0.025^(1/n)]`, ví dụ `0/23 -> [0, 0.1482]`, `0/24 -> [0, 0.1425]`, `0/57 -> [0, 0.0627]`, gần với quy tắc xấp xỉ `3/n`). Mọi bộ câu hỏi do agent tự tạo hoặc tự chấm (gồm 32 bẫy khó và bộ 120 câu offline A–L) được gắn nhãn **"tự đánh giá"**. Tập `test` hiện tại (`29` câu hợp lệ + `24` bẫy) được đánh dấu **"đã dùng để tham khảo"** và không được coi là holdout mù sạch.

---

## 1. Kiểm toán Rò rỉ `FAQ_ALIASES` & Viết lại Thuần Khái Niệm (5 mẫu, `35` mã chờ điền)

Khi đối chiếu nguyên văn 5 mục mẫu ban đầu trong [`faq_aliases_template.json`](../../backend/src/main/resources/db/seed/faq_aliases_template.json) với các câu `RAG-DIR` / `RAG-NAT` trong [`ground-truth.json`](../../data-pipeline/rag-dataset/ground-truth.json), phát hiện nhiều cụm từ trùng nguyên văn hoặc sát câu hỏi kiểm thử:

| Mã TTHC | Bản mẫu cũ (có rò rỉ) | Cụm trùng với `ground-truth.json` | Bản viết lại diễn đạt chung (`SAMPLE_FILLED` hiện tại) |
| :--- | :--- | :--- | :--- |
| **`TTHC-HT-01`** | `aliases`: `["làm giấy khai sinh", "khai sinh cho bé mới sinh", "đăng ký khai sinh cho con"]` | Trùng `"làm giấy khai sinh"` (`RAG-NAT-001`) | `aliases`: `["giấy chứng nhận ra đời cho trẻ", "khai báo trẻ sơ sinh", "lập bộ hộ tịch trẻ mới chào đời"]`; `sampleQuestions`: `"Con mới chào đời ở bệnh viện thì thủ tục báo sinh làm như thế nào?"`, `"Trẻ sinh ra chưa làm giấy tờ định danh thì ra phường trình báo sao?"` |
| **`TTHC-HT-02`** | `aliases`: `["đăng ký kết hôn", "làm giấy kết hôn", "ĐK kết hôn"]` | Sát `RAG-DIR-028` & `RAG-NAT-002` | `aliases`: `["lập gia đình chính thức", "hôn thú dân sự", "xin giấy chứng nhận vợ chồng"]`; `sampleQuestions`: `"Nam nữ đủ tuổi thành vợ chồng muốn làm hôn thú cần quy trình gì?"`, `"Hai bên nam nữ xin ghi nhận quan hệ vợ chồng hợp pháp cần điều kiện gì?"` |
| **`TTHC-HT-11`** | `aliases`: `["giấy xác nhận độc thân", "giấy độc thân", "xác nhận tình trạng hôn nhân"]` + `"thời hạn sử dụng bao lâu"` | Trùng ý `"giấy xác nhận độc thân"` / `"thời hạn bao lâu"` (`RAG-NAT-005`) | `aliases`: `["chứng nhận chưa lập gia đình", "giấy chứng minh chưa có vợ chồng", "xác nhận tự do kết hôn"]`; `sampleQuestions`: `"Chứng minh bản thân hiện chưa lập gia đình để vay vốn hoặc xuất cảnh thì xin ở đâu?"`, `"Ai có thẩm quyền chứng nhận tình trạng chưa kết hôn cho công dân?"` |
| **`TTHC-CR-01`** | `aliases`: `["đăng ký thường trú", "nhập khẩu", "mẫu CT01", "chuyển khẩu"]` | Trùng `"chuyển khẩu"` / `"đăng ký thường trú"` (`RAG-NAT-006`, `RAG-DIR-007`) | `aliases`: `["khai báo nơi ở lâu dài", "ghi tên vào sổ quản lý cư dân", "đổi địa chỉ cư trú ổn định"]`; `sampleQuestions`: `"Khi có chỗ ở hợp pháp ổn định tại địa phương mới thì kê khai cư dân thế nào?"`, `"Chủ nhà đồng ý cho ở lâu dài cần hồ sơ kê khai cư dân gì?"` |
| **`TTHC-CT-01`** | `aliases`: `["chứng thực bản sao", "sao y bản chính", "công chứng giấy tờ tại phường"]` + `"lệ phí bao nhiêu"` | Trùng ý `"công chứng... bằng cấp... lệ phí"` (`RAG-NAT-011`) | `aliases`: `["đóng dấu xác nhận bản photo giống bản gốc", "xác thực giấy tờ photo", "chứng nhận bản chụp tài liệu"]`; `sampleQuestions`: `"Muốn xin dấu đỏ xác nhận bản chụp đúng với bản gốc mang theo thì làm thế nào?"`, `"Mang giấy tờ bản gốc đi đóng dấu xác thực bản chụp tại một cửa cần lưu ý gì?"` |

*(35 thủ tục còn lại trong `faq_aliases_template.json` vẫn giữ nguyên trạng thái `PENDING_MENTOR_INPUT` với mảng rỗng chờ Khánh/GVHD bổ sung.)*

---

## 2. Truy xuất `LEGAL_BASIS` Theo Ý Định & So Sánh Recall / MRR (`bkai_pho_bert_ft_v1`)

- `RagIntentAndContextResolver.isLegalBasisIntent(query)` phát hiện ý định hỏi căn cứ pháp lý (`căn cứ`, `quy định`, `nghị định`, `luật`, `thông tư`, `quyết định`, `cơ sở pháp lý`, `điều khoản`).
- `LegalChunkRepository` bổ sung `findTopKSimilarChunksWithAclIncludingLegalBasis` và `findTopKFullTextChunksWithAclIncludingLegalBasis`; mặc định vẫn giữ `c.chunk_type <> 'LEGAL_BASIS'` và loại `5` thủ tục placeholder trong cả vector lẫn FTS để tránh loãng điểm ngữ nghĩa thường ngày.
- Kết quả thực nghiệm trên PhoBERT thật với **Bootstrap 95% CI (`B = 2000`)**:

| Cấu hình truy xuất | Cỡ mẫu (`n`) | **Recall@1** (95% CI) | **Recall@3** (95% CI) | **MRR** (95% CI) |
| :--- | ---: | :--- | :--- | :--- |
| **Clean** (bỏ `LEGAL_BASIS`, không `FAQ_ALIASES`) | `57` | `0.6140` `[0.4912, 0.7368]` | `0.7895` `[0.6842, 0.8947]` | `0.7146` `[0.6140, 0.8137]` |
| **On-demand `LEGAL_BASIS`** (không `FAQ_ALIASES`) | `57` | `0.6316` `[0.5088, 0.7544]` | `0.8070` `[0.7018, 0.8947]` | `0.7346` `[0.6378, 0.8297]` |
| **On-demand `LEGAL_BASIS` + 5 mẫu `FAQ_ALIASES` viết lại chung** | `57` | **`0.6491`** `[0.5263, 0.7719]` | **`0.8421`** `[0.7368, 0.9298]` | **`0.7525`** `[0.6590, 0.8427]` |
| **Loại `11` câu thuộc 5 mã điền mẫu** *(kiểm tra không lệ thuộc mẫu)* | `46` | **`0.6522`** `[0.5217, 0.7826]` | **`0.8478`** `[0.7391, 0.9348]` | **`0.7548`** `[0.6480, 0.8528]` |

---

## 3. Bộ Định Tuyến Chủ Đề Ngoài Thẩm Quyền (`RagScopeRouter`)

- [`RagScopeRouter.java`](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagScopeRouter.java) phủ **10 nhóm cơ quan ngoài UBND cấp xã**: Tòa án (`COURT`), Xuất nhập cảnh (`IMMIGRATION`), CSGT (`VEHICLE_REG`), Bộ phận Căn cước Công an (`CCCD`), Sở GTVT (`DRIVER_LICENSE`), Cơ quan Thuế (`TAX`), BHXH (`SOCIAL_INSURANCE`), Sở KH&ĐT / Phòng ĐKKD (`BUSINESS_REG`), Sở Tư pháp (`CRIMINAL_RECORD`), Văn phòng Đăng ký đất đai (`PROVINCIAL_LAND`).
- **Quy tắc chống chặn nhầm & nguồn xây dựng:** Chỉ xây dựng từ phân cấp thẩm quyền chung + tập `dev` (tuyệt đối không đọc phrasing của `test`), đồng thời bảo toàn các ngoại lệ thuộc thẩm quyền xã/liên thông (`ghi vao so ho tich` / `so ho tich`, `bo ngoai giao`, `chung thuc ban sao` / `sao y`, và câu hỏi xã có kèm từ khóa `CCCD` như khai sinh/kết hôn/chứng thực).
- **Chặn nhầm trên tập hợp lệ:** **`0 / 57` (`0.0%`, 95% Clopper-Pearson CI `[0, 0.0627]`, xấp xỉ `3/n = 0.0526`)** câu hỏi hợp lệ bị `REDIRECT` nhầm.
- **Kết quả trên `32` bẫy khó *(tự đánh giá)*:**

| Tập đánh giá bẫy khó *(tự đánh giá)* | Cỡ mẫu (`n`) | **`REDIRECT` đúng cơ quan** | `FAR @ 0.52` | `FAR @ 0.60` (95% CI) | `FAR @ 0.78` (95% CI) | Ghi chú nguồn |
| :--- | ---: | ---: | ---: | :--- | :--- | :--- |
| **Toàn bộ `32` bẫy khó** | `32` | **`19`** | `1` | **`0`** `[0, 0.1089]` | **`0`** `[0, 0.1089]` | Không phụ thuộc ngưỡng `0.52/0.60/0.78` khi khớp router |
| **Tập `dev` bẫy khó** | `16` | **`15`** | `0` `[0, 0.2059]` | **`0`** `[0, 0.2059]` | **`0`** `[0, 0.2059]` | Dùng để tinh chỉnh danh sách quy tắc chung |
2. **Giới hạn của `RagScopeRouter` (bắt buộc lưu ý):** Router được xây dựng từ quy tắc thẩm quyền chung và tập `dev` (`15/16`), nên trên tập bẫy `test` *(tự đánh giá)* chỉ đạt **`4/16` (`25.0%`, 95% Clopper-Pearson CI `[0.0727, 0.5238]`) `REDIRECT` đúng** (`12/16` còn lại dựa vào ngưỡng/HITL). **Không được dùng `RagScopeRouter` để khẳng định hệ thống đã bảo vệ chung cho mọi câu hỏi ngoài thẩm quyền.**

---

## 4. Siết Near-Tie & Tín Hiệu Thứ Hai (FTS / Domain Cue Consensus)

- **Nguyên nhân `dev` bị `CLARIFY` nhiều ở `(0.60, 0.42)`:** Điểm nền PhoBERT cho nhiều chunk khác nhau nằm sát quanh `0.42–0.47` nên dễ vượt sàn `0.42` để kích hoạt nhánh *near-tie* (`16/28` câu `dev` bị `CLARIFY`).
- **Cơ chế mới trong `RagQueryService.java`:**
  1. Nâng sàn `top2Score >= thetaLower + 0.04` (tức `0.52` khi `thetaLower = 0.48`).
  2. Siết `allowedGap`: `0.04` nếu 2 ứng viên thuộc cùng họ thủ tục (`HT`, `CT`, `CR`, `BT`, `DC`, `XD`), `0.08` nếu khác họ.
  3. Bật tín hiệu thứ hai (**Hybrid FTS `ts_rank_cd` / từ khóa domain**): khi vector top-1 ở vùng tự trả lời hoặc vùng xám nhưng khác hoàn toàn top-1 từ khóa có độ tin cậy, hạ xuống vùng cần xác nhận để giảm *Trả lời sai thủ tục*.

### Bảng so sánh Ablation trên `dev` và `test` *(đã dùng để tham khảo)* kèm `n` & 95% CI

| Cấu hình & Tập (`dev`: `vN=28, tN=23`; `test`: `vN=29, tN=24`) | **Trả lời đúng mã** (`n`, 95% CI) | **Trả lời sai thủ tục** (`n`, 95% CI) | Từ chối / Vùng xám (`ABSTAIN`/GZ) | Hỏi làm rõ (`CLARIFY`) | Bẫy `REDIRECT` đúng | **Bẫy trả lời sai (`FAR`)** (95% CI) | Tổng vào HITL |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | ---: |
| `dev` — Baseline `(0.60, 0.42)`, near-tie cũ, không router | `3 / 28` (`0.1071`, `[0, 0.2143]`) | `3 / 28` (`0.1071`, `[0, 0.2143]`) | `6` | `16` | `0` | `0 / 23` (`0`, `[0, 0.1482]`) | `7` |
| `test` *(tham khảo)* — Baseline `(0.60, 0.42)` | `17 / 29` (`0.5862`, `[0.4138, 0.7586]`) | `1 / 29` (`0.0345`, `[0, 0.1034]`) | `4` | `7` | `0` | `0 / 24` (`0`, `[0, 0.1425]`) | `9` |
| `dev` — `(0.60, 0.48)` + Tight Near-tie + `ScopeRouter` | `3 / 28` (`0.1071`, `[0, 0.2143]`) | `3 / 28` (`0.1071`, `[0, 0.2143]`) | `18` | **`4`** | **`20`** | `0 / 23` (`0`, `[0, 0.1482]`) | `12` |
| `test` *(tham khảo)* — `(0.60, 0.48)` + Tight Near-tie + `ScopeRouter` | `17 / 29` (`0.5862`, `[0.4138, 0.7586]`) | `1 / 29` (`0.0345`, `[0, 0.1034]`) | `8` | **`3`** | **`8`** | `0 / 24` (`0`, `[0, 0.1425]`) | `5` |
| `dev` — **`(0.60, 0.48)` + Tight + Router + 2nd Signal (FTS/KW)** | `3 / 28` (`0.1071`, `[0, 0.2143]`) | **`1 / 28`** (`0.0357`, `[0, 0.1071]`) | `20` | **`4`** | **`20`** | `0 / 23` (`0`, `[0, 0.1482]`) | `14` |
| `test` *(tham khảo)* — **`(0.60, 0.48)` + Tight + Router + 2nd Signal** | `17 / 29` (`0.5862`, `[0.4138, 0.7586]`) | `1 / 29` (`0.0345`, `[0, 0.1034]`) | `8` | **`3`** | **`8`** | `0 / 24` (`0`, `[0, 0.1425]`) | `5` |

*(Ghi chú: mọi ô `0/n` ở bảng trên sử dụng giới hạn trên 95% Clopper-Pearson `[0, 1 - 0.025^(1/n)]`; với `n=23` là `0.1482` ≈ `3/23 = 0.1304`, với `n=24` là `0.1425` ≈ `3/24 = 0.1250`.)*

---

## 5. Cấu hình Mặc Định `prod` Sang PhoBERT Local & Khung Holdout `30` Câu Thật

1. **Mặc định `prod` dùng PhoBERT sidecar:**
   - [`application.yml`](../../backend/src/main/resources/application.yml) & [`GeminiAiClient.java`](../../backend/src/main/java/vn/edu/uth/smartward/ai/GeminiAiClient.java): `embedding-provider: ${EMBEDDING_PROVIDER:sidecar}` (`ProcedureDataSeeder` cũng tự động đi qua `GeminiAiClient` nên không gọi Gemini embedding trừ khi bật `EMBEDDING_PROVIDER=gemini`).
2. **Ngưỡng tạm thời theo model & fallback:**
   - [`application.yml`](../../backend/src/main/resources/application.yml) **giữ fallback `0.78 / 0.42`** cho các model khác (như Gemini), đồng thời khai báo **ngưỡng tạm thời cho `bkai_pho_bert_ft_v1`** (`theta: 0.60`, `theta-lower: 0.48`, kèm chú thích *tạm thời, chờ đo trên holdout thật*).
   - [`application-e2e.yml`](../../backend/src/main/resources/application-e2e.yml) và [`application-dev.yml`](../../backend/src/main/resources/application-dev.yml) cũng khai báo đồng bộ ngưỡng tạm thời `0.60 / 0.48` cho `bkai_pho_bert_ft_v1`.
3. **Khung chờ `30` câu hỏi thật của người dùng:**
   - Đã tạo sẵn tệp rỗng [`data-pipeline/rag-dataset/real-holdout-30.json`](../../data-pipeline/rag-dataset/real-holdout-30.json) và script khung [`data-pipeline/rag-dataset/run_real_holdout_eval.mjs`](../../data-pipeline/rag-dataset/run_real_holdout_eval.mjs) (**chưa chạy**, giữ nguyên trạng thái chờ Khánh điền 30 câu thật).

---

## 6. Kết Quả Kiểm Thử Sau Lần Sửa Code Cuối & Phần Chưa Xác Minh

| Hạng mục | Lệnh chạy & Môi trường | Kết quả thật quan sát được | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Backend JUnit + Docker Testcontainers** | `mvn test "-DargLine=-Dapi.version=1.44"` (Temurin JDK `21.0.13.1`, Docker PostgreSQL + Redis thật) | **`678 / 678 PASS, 0 Failures, 0 Errors, 0 Skipped`** (`53.138 s`) | Gồm `AdversarialExceptionsAndAbstentionChallengeTest` (`23/23`), `GeminiAiClientTest` (`15/15`), `RagGrayZoneUxTest` (`17/17`), `RagQueryServiceTest` (`18/18`), `RagRetrievalScopeTest` (`5/5`), `FullSpringContextSmokeTest` (`6/6`), `RealDatabaseAndRedisBootSmokeTest` (`2/2` boot thật profile `prod`) |
| **Frontend Scripts & Build** | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `npm run build` | **`33/33 PASS`**, **`PASS` (0 failed)**, **`44/44 PASS`**, `vite build` **`6.62 s`** | Chạy kiểm chứng trước khi tạo nhánh `feature/rag-candidate-buttons` |
| **Mobile TypeScript & Vitest** | `npx tsc --noEmit`, `npx vitest run` | **`tsc` PASS**, **`22/22` files, `160/160` tests PASS** (`2.06 s`) | Chạy kiểm chứng trước khi tạo nhánh `feature/rag-candidate-buttons` |
| **Phần chưa xác minh / Chờ bổ sung** | Gemini embedding `gemini-embedding-001` (`HTTP 429`), `35` thủ tục trống trong `faq_aliases_template.json`, `real-holdout-30.json`, thiết bị thật `.apk`/`.ipa` | **Chưa đo / Chờ đầu vào** | Không suy đoán số liệu chưa chạy |

---

## 7. Nút Ứng Viên Top-3 Cho Vùng $[\theta_{lower}, \theta)$ & Bảng Lỗi 32 Thủ Tục — Nhánh `feature/rag-candidate-buttons`

### 7.1 Thay đổi UX vùng tin cậy trung bình & điều kiện HITL
- **Vùng $[\theta_{lower}, \theta)$ (tức $[0.48, 0.60)$ tạm thời cho `bkai_pho_bert_ft_v1`):** Hiển thị tối đa **3 nút thủ tục ứng viên** đứng đầu (`RagQueryService.buildTop3CandidateSuggestions`), kèm câu trả lời thân thiện không thuật ngữ (*"Mình chưa chắc. Có phải bạn hỏi về ...?"*) và **không ghi vào hàng đợi HITL** (`needsClarification = true`, `hitlQueued = false`).
- **Dưới ngưỡng sàn ($S_{max} < \theta_{lower}$):** Chỉ khi $S_{max} < \theta_{lower}$ (và không thuộc ngoại lệ chuyển hướng cơ quan ngoài xã/công an cư trú) mới ghi vào **hàng đợi HITL** (`hitlQueued = true`).

### 7.2 Kết quả tỷ lệ "Thủ tục đúng nằm trong Top-3 nút hiển thị" *(95% Clopper-Pearson CI)*

| Tập đánh giá | Hợp lệ (`n`) | **`ANSWER` đúng** (`k/n`, 95% CI) | **`ANSWER` sai thủ tục** (`k/n`, 95% CI) | Vùng nút $[\theta_{lower}, \theta)$ (`n_vùng`) | **Đúng trong Top-3 nút** (`k/n_vùng`, 95% CI) | **Bao phủ hữu hiệu** (`ANSWER` + Top-3, 95% CI) | **`HITL` (`< 0.48`)** (`k/n`, 95% CI) | Bẫy `n_bẫy` *(tự đánh giá)* | Bẫy `REDIRECT` (`k/n_bẫy`, 95% CI) | Bẫy `FAR` (`k/n_bẫy`, 95% CI) |
| :--- | ---: | :--- | :--- | ---: | :--- | :--- | :--- | ---: | :--- | :--- |
| **`dev` (16 mã)** | `28` | `3/28` (`10.7%`, `[0.0227, 0.2823]`) | `3/28` (`10.7%`, `[0.0227, 0.2823]`) | `16` | **`12/16` (`75.0%`**, `[0.4762, 0.9273]`) | **`15/28` (`53.6%`**, `[0.3387, 0.7249]`) | `6/28` (`21.4%`, `[0.0830, 0.4095]`) | `23` | `20/23` (`87.0%`, `[0.6641, 0.9722]`) | `0/23` (`0%`, `[0, 0.1482]`) |
| **`test` (16 mã)** *(đã dùng để tham khảo)* | `29` | `17/29` (`58.6%`, `[0.3894, 0.7648]`) | `1/29` (`3.4%`, `[0.0009, 0.1776]`) | `6` | **`5/6` (`83.3%`**, `[0.3588, 0.9958]`) | **`22/29` (`75.9%`**, `[0.5646, 0.8970]`) | `5/29` (`17.2%`, `[0.0585, 0.3577]`) | `24` | `8/24` (`33.3%`, `[0.1563, 0.5532]`) | `0/24` (`0%`, `[0, 0.1425]`) |
| **Gộp (`32` mã)** *(có `test` đã tham khảo)* | `57` | `20/57` (`35.1%`, `[0.2291, 0.4887]`) | `4/57` (`7.0%`, `[0.0195, 0.1700]`) | `22` | **`17/22` (`77.3%`**, `[0.5463, 0.9218]`) | **`37/57` (`64.9%`**, `[0.5113, 0.7709]`) | `11/57` (`19.3%`, `[0.1005, 0.3191]`) | `47` | `28/47` (`59.6%`, `[0.4427, 0.7363]`) | `0/47` (`0%`, `[0, 0.0755]`) |

*(Trên tập bẫy `tự đánh giá`: ở `dev` có `3` bẫy rơi `< 0.48` vào HITL và `0` bẫy vào vùng nút; ở `test` có `2` bẫy rơi vào vùng nút không HITL và `14` bẫy rơi `< 0.48` vào HITL.)*

### 7.3 Bảng lỗi chi tiết theo từng thủ tục (`dev + test` gộp — `32` thủ tục, `n = 57`)

| Mã TTHC | Tập | `n` | Đúng | Sai | Từ chối (`<0.48`) | Vùng nút | Đúng Top-3 nút | `R@1` | `R@3` | `$S_{max}$` TB | Chunks | `FAQ` | Bị nhầm top-1 sang (`điểm`) |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :--- |
| `TTHC-BT-01` | `dev` | 2 | 0 | 1 | 0 | 1 | 1 | 0.50 | 1.00 | 0.5835 | 3 | Không | `TTHC-BT-02(0.62)` |
| `TTHC-BT-02` | `test` | 3 | 3 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 0.6519 | 3 | Không | — |
| `TTHC-BT-03` | `dev` | 2 | 1 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.6308 | 3 | Không | — |
| `TTHC-BT-04` | `test` | 1 | 0 | 1 | 0 | 0 | 0 | 0.00 | 1.00 | 0.7108 | 3 | Không | `TTHC-BT-02(0.71)` |
| `TTHC-CR-01` | `dev` | 2 | 0 | 0 | 1 | 1 | 1 | 0.00 | 1.00 | 0.5199 | 4 | Có | `TTHC-CR-06(0.47)` |
| `TTHC-CR-02` | `test` | 3 | 2 | 0 | 1 | 0 | 0 | 0.67 | 0.67 | 0.6376 | 3 | Không | `TTHC-CR-01(0.43)` |
| `TTHC-CR-03` | `dev` | 2 | 0 | 0 | 0 | 2 | 0 | 0.00 | 0.00 | 0.5584 | 3 | Không | `TTHC-CR-06(0.59)`, `TTHC-CR-06(0.53)` |
| `TTHC-CR-04` | `test` | 1 | 1 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 0.6888 | 3 | Không | — |
| `TTHC-CR-06` | `dev` | 2 | 0 | 0 | 1 | 1 | 1 | 0.50 | 1.00 | 0.5083 | 3 | Không | *(trúng mã `0.47` `<0.48`)* |
| `TTHC-CR-07` | `test` | 2 | 1 | 0 | 1 | 0 | 0 | 1.00 | 1.00 | 0.5325 | 3 | Không | *(trúng mã `0.45` `<0.48`)* |
| `TTHC-CR-08` | `dev` | 2 | 0 | 0 | 0 | 2 | 2 | 0.50 | 1.00 | 0.5220 | 3 | Không | — |
| `TTHC-CR-09` | `test` | 1 | 1 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 0.7131 | 3 | Không | — |
| `TTHC-CR-10` | `dev` | 1 | 0 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.5892 | 3 | Không | — |
| `TTHC-CT-01` | `test` | 3 | 2 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.7397 | 5 | Có | — |
| `TTHC-CT-02` | `dev` | 2 | 1 | 1 | 0 | 0 | 0 | 0.50 | 1.00 | 0.6858 | 3 | Không | `TTHC-CT-01(0.66)` |
| `TTHC-CT-04` | `test` | 2 | 1 | 0 | 1 | 0 | 0 | 0.50 | 1.00 | 0.5595 | 3 | Không | `TTHC-CR-09(0.31)` |
| `TTHC-CT-05` | `dev` | 1 | 0 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.4958 | 3 | Không | — |
| `TTHC-CT-06` | `test` | 1 | 0 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.5473 | 3 | Không | — |
| `TTHC-CT-07` | `dev` | 2 | 1 | 0 | 1 | 0 | 0 | 0.50 | 1.00 | 0.6112 | 3 | Không | `TTHC-HT-13(0.43)` |
| `TTHC-CT-08` | `test` | 2 | 0 | 0 | 0 | 2 | 2 | 1.00 | 1.00 | 0.5389 | 3 | Không | — |
| `TTHC-HT-01` | `dev` | 2 | 0 | 0 | 1 | 1 | 1 | 1.00 | 1.00 | 0.4513 | 4 | Có | *(trúng mã `0.37` `<0.48`)* |
| `TTHC-HT-02` | `test` | 2 | 1 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.5886 | 4 | Có | — |
| `TTHC-HT-03` | `dev` | 2 | 0 | 1 | 1 | 0 | 0 | 0.00 | 0.50 | 0.4930 | 3 | Không | `TTHC-HT-13(0.60)`, `TTHC-BT-02(0.38)` |
| `TTHC-HT-04` | `test` | 2 | 1 | 0 | 0 | 1 | 0 | 0.50 | 0.50 | 0.6096 | 3 | Không | `TTHC-CT-01(0.51)` |
| `TTHC-HT-05` | `dev` | 2 | 0 | 0 | 1 | 1 | 1 | 0.50 | 0.50 | 0.5056 | 3 | Không | `TTHC-HT-01(0.46)` |
| `TTHC-HT-06` | `test` | 1 | 1 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 0.6507 | 3 | Không | — |
| `TTHC-HT-07` | `dev` | 1 | 0 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.5148 | 3 | Không | — |
| `TTHC-HT-08` | `test` | 2 | 1 | 0 | 1 | 0 | 0 | 0.50 | 1.00 | 0.5480 | 3 | Không | `TTHC-HT-13(0.45)` |
| `TTHC-HT-09` | `dev` | 1 | 0 | 0 | 0 | 1 | 1 | 1.00 | 1.00 | 0.5928 | 3 | Không | — |
| `TTHC-HT-10` | `test` | 1 | 1 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 0.6998 | 3 | Không | — |
| `TTHC-HT-11` | `dev` | 2 | 0 | 0 | 0 | 2 | 0 | 0.00 | 0.00 | 0.4913 | 4 | Có | `TTHC-HT-13(0.50)`, `TTHC-HT-03(0.49)` |
| `TTHC-HT-12` | `test` | 2 | 1 | 0 | 1 | 0 | 0 | 0.50 | 0.50 | 0.5006 | 3 | Không | `TTHC-HT-01(0.31)` |

- **Các thủ tục kém nhất & nguyên nhân quan sát được:**
  1. **`TTHC-CR-03` (Đăng ký tạm trú):** `R@1 = 0, R@3 = 0, 0/2` trong Top-3 nút, cả 2 câu đều bị nhầm top-1 sang **`TTHC-CR-06` (Thông báo lưu trú)** (`0.59`, `0.53`). Nguyên nhân quan sát từ dữ liệu nguồn: chưa có `FAQ_ALIASES`, chỉ có `3` chunks, trùng nhiều thuật ngữ cư trú / Thông tư 116 / mẫu `CT01` với các mã cư trú khác.
  2. **`TTHC-HT-11` (Giấy xác nhận tình trạng hôn nhân):** `R@1 = 0, R@3 = 0, 0/2` trong Top-3 nút (`$S_{max}$` TB `0.4913`), bị nhầm sang `TTHC-HT-13` (`0.50`) và `TTHC-HT-03` (`0.49`) dù đã có mẫu `FAQ_ALIASES` viết lại thuần khái niệm. Nguyên nhân chi tiết vì sao PhoBERT ưu tiên 2 thủ tục khai tử ở đây hiện **chưa rõ**.
  3. **`TTHC-HT-03` (Khai tử có yếu tố nước ngoài tại biên giới):** `0/2` đúng (`1` trả lời sai sang `TTHC-HT-13` Khai tử trong nước ở `0.60`, `1` từ chối `< 0.48`). Nguyên nhân quan sát: nội dung *"khai tử / Giấy báo tử"* trùng ngữ nghĩa rất mạnh với `TTHC-HT-13` trong khi chưa có `FAQ_ALIASES`.
  4. **`TTHC-BT-04` (Mai táng phí hưu trí xã hội) & `TTHC-BT-01`:** Bị nhầm sang **`TTHC-BT-02`** (Mai táng phí bảo trợ xã hội) ở `0.7108` và `0.62`. Nguyên nhân quan sát: trùng cụm *"Hỗ trợ chi phí mai táng"* trong tiêu đề/nội dung và cả `TTHC-BT-01`, `TTHC-BT-04` đều chưa có `FAQ_ALIASES`.
  5. **`TTHC-CT-02` (Chứng thực chữ ký):** `1` câu bị nhầm sang `TTHC-CT-01` (`0.66`) do trùng từ vựng *"chứng thực / bản chính / giấy tờ"* và chưa có `FAQ_ALIASES`.
  6. **`TTHC-HT-04` (Cấp bản sao Trích lục hộ tịch):** `1` câu bị nhầm top-1 sang `TTHC-CT-01` (`0.51`) do trùng khái niệm *"cấp bản sao / chứng thực bản sao"* và chưa có `FAQ_ALIASES`.
  7. **Các câu rơi dưới sàn `< 0.48` dù `R@1 = 1.0` (`TTHC-CR-06`, `TTHC-CR-07`, `TTHC-HT-01`):** Đúng mã ở vị trí top-1 nhưng cosine tuyệt đối `< 0.48` (`0.47`, `0.45`, `0.37`); nguyên nhân chi tiết cho độ thấp cosine trên từng câu khẩu ngữ này hiện **chưa rõ**.

### 7.4 Chuẩn bị chạy Holdout 30 câu thật *(chưa chạy, chưa đọc)*
- Script [`data-pipeline/rag-dataset/run_real_holdout_eval.mjs`](../../data-pipeline/rag-dataset/run_real_holdout_eval.mjs) đã được nâng cấp để đo cả tỷ lệ đúng trong **top-3 nút ứng viên**, tỷ lệ trả lời đúng/sai, HITL và **95% Clopper-Pearson CI**, sẵn sàng chạy ngay khi bạn nhập 30 câu hỏi có nhãn người vào [`real-holdout-30.json`](../../data-pipeline/rag-dataset/real-holdout-30.json). *(Chưa đọc nội dung file và chưa chạy trước.)*
