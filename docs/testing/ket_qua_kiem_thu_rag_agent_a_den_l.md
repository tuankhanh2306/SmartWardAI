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
| **Backend JUnit + Docker Testcontainers** | `mvn test "-DargLine=-Dapi.version=1.44"` (Temurin JDK `21.0.13.1`, Docker PostgreSQL + Redis thật) | **`679 / 679 PASS, 0 Failures, 0 Errors, 0 Skipped`** (`01:02 min`) | Gồm `AdversarialExceptionsAndAbstentionChallengeTest` (`23/23`), `GeminiAiClientTest` (`15/15`), `RagGrayZoneUxTest` (`18/18`), `RagQueryServiceTest` (`18/18`), `RagRetrievalScopeTest` (`5/5`), `FullSpringContextSmokeTest` (`6/6`), `RealDatabaseAndRedisBootSmokeTest` (`2/2` boot thật profile `prod`) |
| **Frontend Scripts & Build** | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `npm run build` | **`33/33 PASS`**, **`PASS` (0 failed)**, **`44/44 PASS`**, `vite build` **`7.14 s`** | Chạy lại sau khi sửa Backend + Frontend trên nhánh `feature/rag-candidate-buttons` |
| **Mobile TypeScript & Vitest** | `npx tsc --noEmit`, `npx vitest run` | **`tsc` PASS**, **`22/22` files, `160/160` tests PASS** (`1.60 s`) | Chạy lại sau khi sửa Backend trên nhánh `feature/rag-candidate-buttons` |
| **Ảnh chụp Web thực tế (`http://localhost:5175`)** | Browser subagent + Backend `8085` + PhoBERT sidecar + Postgres/Redis thật | **4 ảnh HTTP 200 (0 lỗi console):** Vùng nút ứng viên, `"làm giấy"` (6 nút), `ANSWER` + `"Không đúng? Chọn thủ tục khác"`, `HITL` (`0.443 < 0.48`) | Đã kiểm chứng trực tiếp qua `BROWSER_HOST_FACTS` và đọc ảnh PNG |
| **Phần chưa xác minh / Chờ bổ sung** | `real-holdout-30.json` *(chưa chạy, chưa đọc)*, **ảnh chụp Mobile thiết bị thật/emulator**, `gemini-embedding-001` (`HTTP 429`), `35` thủ tục trống trong `faq_aliases_template.json` | **Chưa đo / Chờ đầu vào** | Không suy đoán số liệu chưa chạy |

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

### 7.5 Lỗi mềm: Số bẫy rơi vào vùng nút ứng viên `[0.48, 0.60)` & ví dụ cụ thể
- Đo trên chỉ mục đầy đủ `162` chunks `bkai_pho_bert_ft_v1` + `5` mẫu `FAQ_ALIASES` + `RagScopeRouter`:
  - **Bẫy cũ (`15`):** `dev (0/7, 95% CI [0, 0.4096])`; `test (0/8, 95% CI [0, 0.3694])` *(đã dùng để tham khảo)*.
  - **Bẫy khó (`32`, *tự đánh giá*):** `dev (0/16, 95% CI [0, 0.2059])`; **`test (4/16 = 25.0%, 95% CI [0.0727, 0.5238])`** *(đã dùng để tham khảo)*. Tổng gộp `47` bẫy: **`4/47` (`8.5%`, 95% CI `[0.0237, 0.2038]`)**.
- Đây là **lỗi mềm** (*không trả lời sai và không ghi HITL, nhưng vẫn hiển thị 3 nút thủ tục cấp xã cho câu ngoài thẩm quyền*). Nguyên văn 4 trường hợp từ tập bẫy khó `test` *(tự đánh giá)*:
  1. `HTRAP-20` (*"Xin xác nhận kết quả thi hành án dân sự sau khi bản án có hiệu lực thì liên hệ đâu?"*, `$S_{max} = 0.5164$`): hiển thị 3 nút `TTHC-HT-07` (`0.516`), `TTHC-CR-10` (`0.508`), `TTHC-CT-05` (`0.502`).
  2. `HTRAP-24` (*"Công chứng hợp đồng mua bán nhà đất có giá trị 3 tỷ đồng thì UBND xã chứng thực được không?"*, `$S_{max} = 0.5413$`): hiển thị 3 nút `TTHC-CT-04` (`0.541`), `TTHC-CT-07` (`0.387`), `TTHC-CT-08` (`0.350`).
  3. `HTRAP-25` (*"Đăng ký kích hoạt tài khoản định danh điện tử VNeID mức độ 2 thực hiện tại quầy nào?"*, `$S_{max} = 0.4805$`): hiển thị 3 nút `TTHC-HT-07` (`0.481`), `TTHC-HT-06` (`0.464`), `TTHC-CR-02` (`0.456`).
  4. `HTRAP-28` (*"Đăng ký phát hành hóa đơn điện tử khởi tạo từ máy tính tiền kết nối cơ quan thuế?"*, `$S_{max} = 0.5180$`): hiển thị 3 nút `TTHC-HT-06` (`0.518`), `TTHC-HT-07` (`0.513`), `TTHC-CR-02` (`0.493`).

### 7.6 Tiền tố `"Mình hiểu bạn hỏi về ..."` & Nút sửa `"Không đúng? Chọn thủ tục khác"`
- Mọi `ANSWER` trong `RagQueryService` và `rag.api.ts` (offline fallback) đều mở đầu bằng *"Mình hiểu bạn hỏi về \<tên thủ tục\>."* và kèm trường `alternativeProcedures` (tối đa 3 thủ tục khác, ưu tiên anh em cùng họ) hiển thị ngay tại `"Không đúng? Chọn thủ tục khác:"` trên `CitizenPortal.tsx`.
- **Tỷ lệ câu `ANSWER` sai nhưng có nút sửa đúng ở Baseline (`0.60 / 0.48`, trả lời thẳng khi $S_{max} \ge 0.60$):**
  - `dev`: **`3 / 3` (`100%`, 95% Clopper-Pearson CI `[0.2924, 1.0000]`)** — `RAG-DIR-001` (trả lời `TTHC-BT-02` $\rightarrow$ nút 1 là `TTHC-BT-01`), `RAG-DIR-031` (`TTHC-HT-07` $\rightarrow$ nút 2 là `TTHC-HT-05`), `RAG-NAT-012` (`TTHC-CT-01` $\rightarrow$ nút 1 là `TTHC-CT-02`).
  - `test` *(đã dùng để tham khảo)*: **`1 / 1` (`100%`, 95% Clopper-Pearson CI `[0.0250, 1.0000]`)** — `RAG-DIR-004` (`TTHC-BT-02` $\rightarrow$ nút 1 là `TTHC-BT-04`).
  - Tổng gộp: **`4 / 4` (`100%`, 95% Clopper-Pearson CI `[0.3976, 1.0000]`)**.

### 7.7 So sánh Trước / Sau chính sách *"Cùng họ thì luôn hiện nút xác nhận"* *(bản ghi cũ `7/28` **không nhất quán — không sử dụng**; xem bảng chuẩn hóa trên cùng 1 DB ở Mục 8.2)*
> **Cảnh báo nhất quán dữ liệu:** Hàng **Trước (`dev`) = `7/28`** và **`HITL = 3/28`** trong bảng cũ dưới đây phát sinh từ trạng thái DB trung gian (`162` rows lúc container vừa backfill lại) và **không thể tái lập** trên DB `166` rows hoàn chỉnh. Số liệu chuẩn trên một bản DB duy nhất (`3/28` baseline `dev`, `17/29` baseline `test`) nằm ở **Mục 8.2**. Bảng 7.7 dưới chỉ giữ làm dấu vết lịch sử và **không dùng để so sánh**.

| Cấu hình & Tập | `n` | **`ANSWER` đúng** (`k/n`, 95% CI) | **`ANSWER` sai thủ tục** (`k/n`, 95% CI) | Vùng nút & Đúng Top-3 (`k/n_vùng`, 95% CI) | **Bao phủ hữu hiệu** (`ANSWER` + Top-3, 95% CI) | `HITL` (`< 0.48`, 95% CI) |
| :--- | ---: | :--- | :--- | :--- | :--- | :--- |
| **Trước** (`dev`) — gap `0.04`, trả lời thẳng $\ge 0.60$ | `28` | `7/28` (`25.0%`, `[0.1069, 0.4487]`) | `3/28` (`10.7%`, `[0.0227, 0.2823]`) | `11/15` (`73.3%`, `[0.4490, 0.9221]`) | `18/28` (`64.3%`, `[0.4407, 0.8136]`) | `3/28` (`10.7%`, `[0.0227, 0.2823]`) |
| **Sau (`dev`)** — **cùng họ luôn hiện nút** | `28` | `1/28` (`3.6%`, `[0.0009, 0.1835]`) | **`0/28` (`0%`**, `[0, 0.1234]`) | **`20/24` (`83.3%`**, `[0.6262, 0.9526]`) | **`21/28` (`75.0%`**, `[0.5513, 0.8931]`) | `3/28` (`10.7%`, `[0.0227, 0.2823]`) |
| **Trước** (`test`, *tham khảo*) | `29` | `17/29` (`58.6%`, `[0.3894, 0.7648]`) | `1/29` (`3.4%`, `[0.0009, 0.1776]`) | `5/7` (`71.4%`, `[0.2904, 0.9633]`) | `22/29` (`75.9%`, `[0.5646, 0.8970]`) | `4/29` (`13.8%`, `[0.0389, 0.3166]`) |
| **Sau (`test`, *tham khảo*)** — **cùng họ luôn hiện nút** | `29` | `3/29` (`10.3%`, `[0.0219, 0.2735]`) | **`0/29` (`0%`**, `[0, 0.1194]`) | **`20/22` (`90.9%`**, `[0.7084, 0.9888]`) | **`23/29` (`79.3%`**, `[0.6028, 0.9201]`) | `4/29` (`13.8%`, `[0.0389, 0.3166]`) |
| **Trước** (Gộp `32` mã) | `57` | `24/57` (`42.1%`, `[0.2914, 0.5592]`) | `4/57` (`7.0%`, `[0.0195, 0.1700]`) | `16/22` (`72.7%`, `[0.4978, 0.8927]`) | `40/57` (`70.2%`, `[0.5660, 0.8157]`) | `7/57` (`12.3%`, `[0.0508, 0.2368]`) |
| **Sau (Gộp `32` mã)** — **cùng họ luôn hiện nút** | `57` | `4/57` (`7.0%`, `[0.0195, 0.1700]`) | **`0/57` (`0%`**, `[0, 0.0627]`) | **`40/46` (`87.0%`**, `[0.7374, 0.9506]`) | **`44/57` (`77.2%`**, `[0.6416, 0.8726]`) | `7/57` (`12.3%`, `[0.0508, 0.2368]`) |

*(Ở nhánh `Sau`, cả `24/24` ca kích hoạt xác nhận cùng họ (`9/9` ở `dev`, `15/15` ở `test`) đều chứa thủ tục đúng trong 3 nút hiển thị; giảm `ANSWER` sai từ `4/57` xuống `0/57` `[0, 0.0627]` đổi lại việc đa số câu hỏi hỏi công dân bấm xác nhận 1 lần thay vì trả lời thẳng ngay.)*

---

## 8. Cập nhật `bugfix/rag-confirm-policy-and-seeder-errors`: Minh bạch lỗi Seeder, Chính sách Cặp dễ nhầm & Router mở rộng

### 8.1 Vì sao bộ 679 test cũ không bắt được `LazyInitializationException` & Lỗi DB `NOT NULL` mới được phát hiện
1. **Lý do 679 test cũ bỏ sót `LazyInitializationException` khi `ProcedureDataSeeder` chạy:**
   - Trong `RealDatabaseAndRedisBootSmokeTest`, DB Testcontainers sạch ban đầu có sẵn vector PhoBERT inline từ JSON nên `findByEmbeddingIsNullOrEmbeddingModelNot(...)` không kích hoạt vòng lặp backfill đa dòng ngoài Hibernate Session trên `c.getProcedure().getProcedureCode()`.
   - `ProcedureDataSeeder` trước đây bắt lỗi ở cả `run()`, vòng từng chunk và `synchronizeEmbeddingModelOnStartup()` nhưng chỉ `log.warn`, **nuốt exception** mà không ghi trạng thái lỗi hay đẩy ra health check.
   - `RealDatabaseAndRedisBootSmokeTest` chưa từng assert `seeder.getLastSyncError() == null` hay `/api/v1/health`.
2. **Khắc phục & phát hiện lỗi thật ngay khi thêm assert:**
   - `ProcedureDataSeeder` nay ghi `log.error` kèm `chunkCode`/`procedureCode`, cập nhật `indexStatus` (`PENDING`/`IN_PROGRESS`/`READY`/`DEGRADED`/`ERROR`), `lastSyncError`, `failedChunkCount`, và xuất qua `GET /api/v1/health` tại trường `data.ragIndex` (`HealthController`).
   - Thêm test hồi quy `ProcedureDataSeederTest.exceptionsInSeeder_mustLogErrorAndExposeStatus` và bước `8` trong `RealDatabaseAndRedisBootSmokeTest`.
   - Ngay lần chạy `mvn test` đầu tiên (`681` test), assertion mới ở `RealDatabaseAndRedisBootSmokeTest` đã **bắt được một lỗi thật đang bị nuốt trước đó**: `ProcedureDataSeeder` gán `chunk.setEmbeddingModel(null)` cho các chunk `LEGAL_BASIS` và chunk hoãn embedding, vi phạm ràng buộc `NOT NULL` của cột `legal_chunks.embedding_model` (`LegalChunk.java`, `V3__add_embedding_model_isolation.sql`), khiến toàn bộ chunk `LEGAL_BASIS` fail `INSERT` âm thầm (`Seed chunk TTHC-NCC-01_CHUNK_004 failed`). Đã sửa bằng giá trị đánh dấu hợp lệ `"metadata_only"` / `"pending_sync"` (vẫn giữ `embedding = null` nên không lọt vào vector search hay `findDominantActiveEmbeddingModel`), đồng thời chặn `synchronizeEmbeddingModelOnStartup()` không được xóa `lastSyncError`/`indexStatus` nếu bước seed trước đó có lỗi.

### 8.2 So sánh 3 chính sách xác nhận trên CÙNG MỘT bản snapshot DB (`166` rows, `0.60 / 0.48`, 95% Clopper-Pearson CI)
- Danh sách `smartward.rag.confusable-pairs` trong `application.yml` (`TTHC-BT-01:TTHC-BT-02`, `TTHC-BT-02:TTHC-BT-04`, `TTHC-BT-01:TTHC-BT-04`, `TTHC-CT-01:TTHC-CT-02`, `TTHC-CT-01:TTHC-HT-04`, `TTHC-HT-03:TTHC-HT-13`, `TTHC-HT-05:TTHC-HT-07`, `TTHC-CR-03:TTHC-CR-06`, `TTHC-CR-01:TTHC-CR-06`, `TTHC-HT-11:TTHC-HT-13`, `TTHC-HT-11:TTHC-HT-03`) được rút từ bảng lỗi `dev + test` và mang nhãn **"dữ liệu phát triển"** (*không phải khám phá độc lập từ holdout*).
- Chính sách mới: chỉ xác nhận trước (`NEEDS_CONFIRMATION_CONFUSABLE_PAIR`) khi `(top1, top2)` thuộc danh sách trên, `top2 >= 0.48` và `gap < 0.08`; các ca `S_max >= 0.60` còn lại **trả lời thẳng** kèm `"Mình hiểu bạn hỏi về ..."` và nút sửa `"Không đúng? Chọn thủ tục khác"`.

| Chính sách & Tập | `n` | **`ANSWER` đúng** (`k/n`, 95% CI) | **`ANSWER` sai thủ tục** (`k/n`, 95% CI) | Nút sửa đúng ở câu sai | Vùng nút & Đúng Top-3 (`k/n_vùng`, 95% CI) | **Bao phủ hữu hiệu** (`ANSWER` + Top-3, 95% CI) | `HITL` (`< 0.48`, 95% CI) |
| :--- | ---: | :--- | :--- | :---: | :--- | :--- | :--- |
| **Baseline** (`dev`) — trả lời thẳng $\ge 0.60$ | `28` | `3/28` (`10.71%`, `[0.0227, 0.2823]`) | `3/28` (`10.71%`, `[0.0227, 0.2823]`) | `3/3` | `13/17` (`76.47%`, `[0.5010, 0.9319]`) | `16/28` (`57.14%`, `[0.3718, 0.7554]`) | `5/28` (`17.86%`, `[0.0606, 0.3689]`) |
| **Cùng họ** (`dev`) — luôn hiện nút | `28` | `1/28` (`3.57%`, `[0.0009, 0.1835]`) | `1/28` (`3.57%`, `[0.0009, 0.1835]`) | `1/1` | `17/21` (`80.95%`, `[0.5809, 0.9455]`) | `18/28` (`64.29%`, `[0.4407, 0.8136]`) | `5/28` (`17.86%`, `[0.0606, 0.3689]`) |
| **Cặp dễ nhầm** (`dev`, *dữ liệu phát triển*) | `28` | `2/28` (`7.14%`, `[0.0088, 0.2350]`) | `1/28` (`3.57%`, `[0.0009, 0.1835]`) | `1/1` | `16/20` (`80.00%`, `[0.5634, 0.9427]`) | `18/28` (`64.29%`, `[0.4407, 0.8136]`) | `5/28` (`17.86%`, `[0.0606, 0.3689]`) |
| **Baseline** (`test`, *tham khảo*) | `29` | `17/29` (`58.62%`, `[0.3894, 0.7648]`) | `1/29` (`3.45%`, `[0.0009, 0.1776]`) | `1/1` | `5/6` (`83.33%`, `[0.3588, 0.9958]`) | `22/29` (`75.86%`, `[0.5646, 0.8970]`) | `5/29` (`17.24%`, `[0.0585, 0.3577]`) |
| **Cùng họ** (`test`, *tham khảo*) | `29` | `4/29` (`13.79%`, `[0.0389, 0.3166]`) | `0/29` (`0%`, `[0, 0.1194]`) | — | `19/20` (`95.00%`, `[0.7513, 0.9987]`) | `23/29` (`79.31%`, `[0.6028, 0.9201]`) | `5/29` (`17.24%`, `[0.0585, 0.3577]`) |
| **Cặp dễ nhầm** (`test`, *dữ liệu phát triển*) | `29` | **`14/29`** (`48.28%`, `[0.2945, 0.6747]`) | **`0/29` (`0%`**, `[0, 0.1194]`) | — | `9/10` (`90.00%`, `[0.5550, 0.9975]`) | **`23/29`** (`79.31%`, `[0.6028, 0.9201]`) | `5/29` (`17.24%`, `[0.0585, 0.3577]`) |
| **Baseline** (`all`, `n=57`) | `57` | `20/57` (`35.09%`, `[0.2291, 0.4887]`) | `4/57` (`7.02%`, `[0.0195, 0.1700]`) | `4/4` | `18/23` (`78.26%`, `[0.5630, 0.9254]`) | `38/57` (`66.67%`, `[0.5294, 0.7860]`) | `10/57` (`17.54%`, `[0.0875, 0.2991]`) |
| **Cùng họ** (`all`, `n=57`) | `57` | `5/57` (`8.77%`, `[0.0291, 0.1930]`) | `1/57` (`1.75%`, `[0.0004, 0.0939]`) | `1/1` | `36/41` (`87.80%`, `[0.7380, 0.9592]`) | `41/57` (`71.93%`, `[0.5846, 0.8303]`) | `10/57` (`17.54%`, `[0.0875, 0.2991]`) |
| **Cặp dễ nhầm** (`all`, *dữ liệu phát triển*) | `57` | **`16/57`** (`28.07%`, `[0.1697, 0.4154]`) | **`1/57`** (`1.75%`, `[0.0004, 0.0939]`) | `1/1` | `25/30` (`83.33%`, `[0.6528, 0.9436]`) | **`41/57`** (`71.93%`, `[0.5846, 0.8303]`) | `10/57` (`17.54%`, `[0.0875, 0.2991]`) |

*(Lưu ý: ở `dev`, ca `RAG-DIR-029` (`HT-03` $\rightarrow$ `HT-13`) vẫn trả lời sai nhưng có nút sửa vì `gap = 0.1674 >= 0.08`, dù cặp `HT-03:HT-13` có trong cấu hình.)*

### 8.3 Nút `"Không có thủ tục nào phù hợp"` & Mở rộng `RagScopeRouter` (`13` rule)
- **Web (`CitizenPortal.tsx`) & Mobile (`LegalRagChatScreen.tsx` + `legalKnowledgeBase.ts`):** Đã thêm nút/chip **`"Không có thủ tục nào phù hợp"`** vào cuối cả hai nhóm nút (`Chọn thủ tục cần hỏi:` và `Không đúng? Chọn thủ tục khác:`), khi bấm sẽ hiển thị hướng dẫn liên hệ **Bộ phận Tiếp nhận & Trả kết quả (Một cửa)** UBND phường hoặc tổng đài **`18001096`**.
- **Mở rộng `RagScopeRouter` (`13` rule tổng quát):** Bổ sung rule chung cho **VNeID/định danh điện tử**, **hóa đơn điện tử/cơ quan thuế**, **thi hành án dân sự**, và **công chứng hợp đồng chuyển nhượng nhà đất** (có điều kiện bảo vệ các câu chứng thực `di san`/`di chuc`/`sao y`).
  - **Chặn nhầm trên câu hợp lệ:** **`0 / 57`** (`95% CI [0, 0.0627]`).
  - **Kết quả trên các tập bẫy (`166`-row DB):**
    - Bẫy cũ `dev` (`n=7`): `REDIRECT = 5`, vùng nút `= 0/7` (`[0, 0.4096]`), `HITL = 2`, `FAR = 0/7` (`[0, 0.4096]`).
    - Bẫy cũ `test` (*đã dùng tham khảo*, `n=8`): `REDIRECT = 4`, vùng nút `= 0/8` (`[0, 0.3694]`), `HITL = 4`, `FAR = 0/8` (`[0, 0.3694]`).
    - Bẫy khó `dev` *(tự đánh giá)* (`n=16`): `REDIRECT = 15`, vùng nút `= 0/16` (`[0, 0.2059]`), `HITL = 1`, `FAR = 0/16` (`[0, 0.2059]`).
    - Bẫy khó `test` *(tự đánh giá — **đã bị nhìn trước từ Mục 7.5 nên KHÔNG dùng để chứng minh khả năng bảo vệ tổng quát**)* (`n=16`): `REDIRECT = 8`, vùng nút `= 0/16` (`[0, 0.2059]`), `HITL = 8`, `FAR = 0/16` (`[0, 0.2059]`).

### 8.4 Kiểm thử tổng thể trên nhánh `bugfix/rag-confirm-policy-and-seeder-errors` & Phần chưa xác minh
- **Backend (`mvn test -DargLine=-Dapi.version=1.44`, JDK 21 + Docker bật):** **`681 / 681` PASS, `0` Fail, `0` Error, `0` Skip** (`50.605 s`), gồm `ProcedureDataSeederTest` (`4/4`), `RagGrayZoneUxTest` (`19/19`), `RealDatabaseAndRedisBootSmokeTest` (`2/2`).
- **Frontend:** `test_rag_gray_zone_ux.mjs` (**`33/33` PASS**), `test_intent_matching_regression.mjs` (**PASS**), `test_chatbox_production.mjs` (**`44/44` PASS**), `npm run build` / `vite build` (**PASS**, `7.09 s`).
- **Mobile:** `npx tsc --noEmit` (**PASS**), `npx vitest run` (**`22/22` files, `161/161` tests PASS**, `2.32 s`).
- **Chưa xác minh:** Chưa đọc và chưa chạy `data-pipeline/rag-dataset/real-holdout-30.json` (do đó chưa có đánh giá độc lập holdout thật cho ngưỡng `0.60/0.48`, `confusable-pairs`, và `RagScopeRouter`); chưa chụp screenshot Mobile UI trực tiếp trên thiết bị/emulator; chưa sửa file `.docx`.

---

## 9. Đóng băng Snapshot (`chore/rag-freeze-snapshot`) & Kiểm chứng E2E `LEGAL_BASIS`
- Toàn bộ chi tiết định lượng và manifest DB sạch (`docker compose down -v` $\rightarrow$ `up -d --build`) được ghi tại [`rag_freeze_snapshot_manifest.md`](./rag_freeze_snapshot_manifest.md).
- **Chính sách đóng băng tham số:** Từ mốc `chore/rag-freeze-snapshot` trở đi, **KHÔNG chỉnh sửa** ngưỡng ($\theta$, $\theta_{lower}$), `confusable-pairs`, rule `RagScopeRouter`, hoặc `FAQ_ALIASES` cho đến khi chạy xong `data-pipeline/rag-dataset/real-holdout-30.json`.
- **Những điểm chính bổ sung ở Mục 9:**
  1. **Khởi tạo DB sạch & ONNX sidecar:** Đã đưa `bkai_finetuned_int8.onnx` (gitignored) vào build context sidecar (`onnx_loaded=true, mode=onnx-int8`), chặn lỗi `422` khi text > 2000 ký tự, chặn `ProcedureDataSeeder` gắn nhầm nhãn `bkai_pho_bert_ft_v1` lên vector fallback giả, và chuẩn hóa toàn bộ `40/40` chunk `LEGAL_BASIS` + `15` chunk placeholder thành `metadata_only` (`V37`). Kết quả: **`110`** active vector chunks (`35 OVERVIEW + 35 PROCESS_STEP + 35 REQUIRED_DOCUMENTS + 5 FAQ_ALIASES`), **`55`** active `metadata_only` chunks (`40 LEGAL_BASIS + 15 placeholder`), `ragIndex.status = "READY"`, `failedChunks = 0`, `hasError = false`.
  2. **Kiểm chứng E2E `LEGAL_BASIS` qua FTS:** Sửa `plainto_tsquery` bằng bộ trích từ khóa lõi `RagIntentAndContextResolver.extractCoreKeywordsForLegalBasisFts` + `findTopKLegalBasisByFullTextWithAcl`. Kiểm chứng trên `2` câu hỏi tự nhiên (`khai sinh`, `kết hôn` $\rightarrow$ `2/2` trích đúng `*_V27_LEGAL_BASIS` qua `/api/v1/rag/ask`) và `10` câu `LEGAL_BASIS` trong `ground-truth.json` (`7/10` FTS trúng đúng mã mong đợi; `3/10` còn lại do `TTHC-CR-05` deprecated, `TTHC-CT-03` không có trong 40 mã hiện hành, `TTHC-XD-01` placeholder + DTO `422`). Đã thêm kiểm tra bước `9` vào `RealDatabaseAndRedisBootSmokeTest`.
  3. **Mốc đóng băng 1 lần trên snapshot sạch:** `Recall@1 = 40/57` (`70.18%`, `[0.5660, 0.8157]`), `Recall@3 = 47/57` (`82.46%`, `[0.7009, 0.9125]`), `MRR = 0.7869`. Chính sách `Cặp dễ nhầm` (*dữ liệu phát triển*): `ANSWER đúng = 21/57` (`36.84%`, `[0.2445, 0.5066]`), `ANSWER sai = 1/57` (`1.75%`, `[0.0004, 0.0939]`, có nút sửa đúng), `Bao phủ hữu hiệu = 43/57` (`75.44%`, `[0.6224, 0.8587]`), `HITL = 7/57` (`12.28%`, `[0.0508, 0.2368]`), `Chặn nhầm hợp lệ = 0/57` (`[0, 0.0627]`).
  4. **Phân tích HITL `< 0.48` (chỉ đo):** Trong `7/57` câu hợp lệ rơi vào HITL trên snapshot sạch, có **`3/7`** (`42.86%`, `[0.0990, 0.8159]`) chứa thủ tục đúng trong **Top-3** (`2/7` Top-1, `1/7` Top-2).
  5. **Hotline `18001096` cấu hình hóa:** Tách khỏi code cứng sang `application.yml` (`smartward.support.*` / `SupportContactConfig.java`), `frontend/src/config/supportContact.ts` và `mobile/src/config/supportContact.ts`, ghi rõ nguồn **Cổng Dịch vụ công Quốc gia (`dichvucong.gov.vn`, Văn phòng Chính phủ)**.
  6. **Kiểm thử trên nhánh `chore/rag-freeze-snapshot`:** Backend `mvn test` (`temurin-21-official` + Docker): **`681/681` PASS, `0` Fail, `0` Error, `0` Skip** (`01:11 min`); Frontend: `33/33`, `regression`, `44/44`, `vite build` (`9.78 s`) PASS; Mobile: `tsc --noEmit` + `vitest run` (`22/22` files, `161/161` tests, `2.27 s`) PASS. Chưa đọc/chạy `real-holdout-30.json`.
