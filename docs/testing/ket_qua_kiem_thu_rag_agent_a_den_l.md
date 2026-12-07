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
| **Tập `test` bẫy khó** *(đã dùng để tham khảo)* | `16` | **`4`** | `1` | **`0`** `[0, 0.2059]` | **`0`** `[0, 0.2059]` | Chưa nhìn phrasing khi viết router; `12` câu còn lại rơi an toàn về `ABSTAIN`/HITL |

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
| **Backend JUnit + Docker Testcontainers** | `mvn test "-DargLine=-Dapi.version=1.44"` (Temurin JDK `21.0.13.1`, Docker PostgreSQL + Redis thật) | **`678 / 678 PASS, 0 Failures, 0 Errors, 0 Skipped`** (`54.374 s`) | Gồm `AdversarialExceptionsAndAbstentionChallengeTest` (`23/23`), `GeminiAiClientTest` (`15/15`), `RagGrayZoneUxTest` (`17/17`), `RagQueryServiceTest` (`18/18`), `FullSpringContextSmokeTest` (`6/6`), `RealDatabaseAndRedisBootSmokeTest` (`2/2` boot thật profile `prod`) |
| **Frontend Scripts & Build** | `test_rag_gray_zone_ux.mjs`, `test_intent_matching_regression.mjs`, `test_chatbox_production.mjs`, `npm run build` | **`33/33 PASS`**, **`PASS` (0 failed)**, **`44/44 PASS`**, `vite build` **`6.62 s`** | Kiểm chứng trước khi commit |
| **Mobile TypeScript & Vitest** | `npx tsc --noEmit`, `npx vitest run` | **`tsc` PASS**, **`22/22` files, `160/160` tests PASS** (`2.06 s`) | Kiểm chứng sau sửa mobile offline idempotency & guard |
| **Phần chưa xác minh / Chờ bổ sung** | Gemini embedding `gemini-embedding-001` (`HTTP 429`), `35` thủ tục trống trong `faq_aliases_template.json`, `real-holdout-30.json`, thiết bị thật `.apk`/`.ipa` | **Chưa đo / Chờ đầu vào** | Không suy đoán số liệu chưa chạy |
