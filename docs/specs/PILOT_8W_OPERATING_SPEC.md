# SmartWard AI — Đặc tả Vận hành Thí điểm 8 Tuần (Tuần 1: TASK-059 → 060 → 062 → 061)

> **Phạm vi:** Đặc tả phát triển & thí điểm giai đoạn 8 tuần (`Thí điểm 8 tuần`). Mọi vai trò cán bộ bên dưới được đánh dấu rõ là **vai trò mô phỏng** cho đến khi đơn vị vận hành thực tế ký xác nhận quy trình và thẩm quyền.

---

## 1. TASK-059 — Chốt Địa bàn Thí điểm & Hai Dòng Định tuyến Vận hành

- **Địa bàn thí điểm duy nhất:** **Phường Long Xuyên** (`wardCode = AG_P_LONGXUYEN`), Tỉnh An Giang.
- **Nguyên tắc phân tách cứng:**
  1. Hồ sơ thủ tục hành chính (`SW_DRAFT` → `SW_RECEIPT`) đi qua **Bàn TTPVHCC • Hồ sơ TTHC**, tách biệt hoàn toàn khỏi sự cố hiện trường và KHÔNG nhận hồ sơ cư trú thuộc Công an (`W1`: `CR-01`, `CR-03`, `CR-06`, `CR-07`, `CR-08`).
  2. Phản ánh sự cố hiện trường (gắn GPS + ảnh) đi qua **Bàn UBND • Sự cố Địa bàn** rồi chuyển đơn vị thi công thực hiện.

### Hai câu hỏi điều phối bắt buộc (Đã chốt)

| Luồng thí điểm | Gửi đến ai? | Phản hồi / Chuyển xử lý ở đâu? |
| :--- | :--- | :--- |
| **1. Bản khai sinh (`TK-KS`, mã `SW_DRAFT`)** | **Cán bộ Tiếp nhận TTPVHCC Phường Long Xuyên** *(vai trò mô phỏng: `CC-AG-8942` — Trần Quốc Bảo, Tư pháp - Hộ tịch)* | Cán bộ mở ảnh đính kèm & tờ khai ngay trên **Bàn Cán bộ → Tab `TTPVHCC • Hồ sơ TTHC`** (Web `/officer/ward/AG_P_LONGXUYEN` hoặc Mobile Officer), đánh dấu ô sai (`NEEDS_REVISION`) hoặc đối chiếu & xác nhận biên nhận chính thức (`SW_RECEIPT` → `RECEIVED`). Phản hồi trả thẳng về **Tra cứu / Ví QR** trên app người dân (và email nếu có). |
| **2. Ảnh ổ gà (`ROAD_DAMAGE`, gắn GPS)** | **Cán bộ Tiếp nhận Phản ánh Địa bàn UBND Phường Long Xuyên** *(vai trò mô phỏng: `CC-AG-1001` — Nguyễn Thị Minh Khai, Địa chính - Đô thị)* | Cán bộ xem vị trí GPS + ảnh trên **Bàn Cán bộ → Tab `UBND • Sự cố Địa bàn`**, xác minh hiện trường và chuyển cho **Đơn vị thi công / Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên** *(vai trò mô phỏng)* để đơn vị xác nhận nhận việc và cập nhật kết quả sửa chữa; người dân tra cứu được rõ 2 mốc *"Đã chuyển đơn vị"* và *"Đơn vị đã nhận"*. |

---

## 2. TASK-060 — Ma trận Phân quyền & Cô lập Địa bàn (`AG_P_LONGXUYEN`)

| Vai trò | Tài khoản thí điểm (dev/test) | Phạm vi địa bàn | Quyền được phép | Ràng buộc chặn cứng |
| :--- | :--- | :--- | :--- | :--- |
| **Người dân (`CITIZEN`)** | Không cần đăng nhập | Chọn phường (`AG_P_LONGXUYEN` mặc định thí điểm) | Tra cứu 40 TTHC, hỏi đáp AI RAG, kiểm tra tờ khai, tải/chụp giấy tờ, gửi bản nháp `SW_DRAFT`, xuất mẫu `CT01`, báo sự cố GPS, tra cứu trạng thái bằng mã/QR | Không truy cập `/officer/*`, `/admin/*`; không tự nâng trạng thái bản nháp thành `RECEIVED` |
| **Cán bộ TTPVHCC (`OFFICER`)** | `CC-AG-8942` (`Trần Quốc Bảo — Tư pháp - Hộ tịch`, vai trò mô phỏng) | Chỉ `AG_P_LONGXUYEN` | Xem/sơ duyệt hồ sơ `AG_P_LONGXUYEN`, yêu cầu bổ sung (`NEEDS_REVISION`), quét QR & xác nhận biên nhận chính thức (`confirm-intake` → `SW_RECEIPT`), cập nhật `RESULT_READY` / `RETURNED` | Chặn truy cập chéo phường (`SEC-09`); không nhận hồ sơ `W1` Công an (`CT01`); chức năng ký Đợt 3 bị khóa cho tới khi `SigningDelegationService` xác thực đúng `job_title`, đơn vị, thủ tục và hiệu lực văn bản ủy quyền |
| **Cán bộ UBND Địa bàn (`OFFICER`)** | `CC-AG-1001` (`Nguyễn Thị Minh Khai — Địa chính - Đô thị`, vai trò mô phỏng) | Chỉ `AG_P_LONGXUYEN` | Xem bản đồ & danh sách sự cố GPS thuộc `AG_P_LONGXUYEN`, gộp phản ánh trùng, chuyển nhầm địa bàn, phân công cho Tổ Duy tu Hạ tầng – Đô thị và theo dõi xác nhận nhận việc | Tách hàng đợi khỏi hồ sơ TTHC; chặn truy cập dữ liệu phường khác (`SEC-09`) |
| **Quản trị Tỉnh (`ADMIN`)** | `ADM-AG-0001`, `ADM-AG-0002` | `AG_PROVINCE` (Liên xã — chỉ đọc) | Xem thống kê liên xã (read-only), duyệt đề xuất chỉnh sửa danh mục 40 TTHC | `OfficerGuard` chặn tuyệt đối không cho `ADMIN` vào `/officer/*` xử lý hồ sơ hay sự cố trực tiếp |

---

## 3. TASK-062 — Kiến trúc 3 Lối vào Rõ ràng cho Người dân (Web & Mobile)

Người dân không cần biết phân cấp nội bộ UBND hay TTPVHCC; mọi thao tác đi qua đúng **3 lối vào chính**:

| Lối vào | Mục đích cho người dân | Mobile (`BottomTabNavigator`) | Web (`Header` & Routes) | Nguyên tắc điều hướng |
| :--- | :--- | :--- | :--- | :--- |
| **1. Tra cứu & Hỏi đáp 40 TTHC** | Hỏi cần giấy tờ gì, lệ phí, nơi nộp; xem danh mục 40 thủ tục đã phân nhóm `W1–W6` | Tab **`40 TTHC`** (`LegalRagChatScreen`) | **`Hỏi Đáp AI`** (`/citizen`) + **`40 Thủ Tục`** (`/citizen/procedures`) | Chọn thủ tục nào → hệ thống tự xác định kênh nộp: `W1/W2` dẫn sang Công an / Liên thông; `W3/W4` mở nút chuẩn bị tờ khai; 6 mã chưa xác minh chỉ cho tra cứu |
| **2. Chuẩn bị & Kiểm tra Tờ khai** | Chụp ảnh giấy tờ (Vision Gate), điền tờ khai, đối chiếu chéo, gửi bản nháp `SW_DRAFT` hoặc xuất mẫu `CT01` | Tab **`Kiểm tra tờ khai`** (`SmartFormPrecheckScreen`) | **`Kiểm Tra Tờ Khai`** (`/citizen/form#form`) | Chỉ ảnh đúng mẫu + đọc rõ mới được đề xuất điền dữ liệu (`TASK-056`); `CT01` không gửi vào hàng đợi UBND; `TK-KS` tạo `SW_DRAFT` trước khi đối chiếu biên nhận |
| **3. Báo Sự cố Hiện trường (GPS)** | Chụp ảnh ổ gà, đèn hỏng, rác thải, ngập úng kèm tọa độ GPS | Tab **`Báo cáo sự cố`** (`FieldIncidentReportScreen`) | **`Báo Sự Cố`** (`/citizen/form#incident`) | Độc lập hoàn toàn với giấy tờ hành chính; tự định tuyến về đúng bàn UBND của phường xảy ra sự cố (dù người báo đang cư trú ở phường khác) |

---

## 4. TASK-061 — Cổng Chuyển bước (Exit Criteria) & Nhật ký Kiểm thử `TESTING`

### Tiêu chí chuyển bước giữa các tuần

| Thứ tự | Tuần | Chuỗi Task | Điều kiện bắt buộc trước khi sang tuần tiếp theo |
| :---: | :---: | :--- | :--- |
| 1 | Tuần 1 | `059 → 060 → 062 → 061` | Đã chốt `AG_P_LONGXUYEN`, ghi rõ 2 dòng vai trò mô phỏng, hoàn thiện `jobTitle` + ma trận quyền, chốt 3 lối vào Web/Mobile |
| 2 | Tuần 2 | `056 → 057 → 063` | Chạy thử 3 ca ảnh (`TASK-056`) — chỉ ca giấy đúng & đọc được mới đề xuất điền dữ liệu; lập bảng đối chiếu từng ô 4 mẫu giấy (`057`, `063`) |
| 3 | Tuần 3 | `065 → 064 → 066 → 067` | Quét CCCD người đi khai không ghi đè tên/ngày sinh trẻ (`TK-KS`); CT01 nhiều thành viên; 2 nhánh hộ tịch; trợ cấp & tìm kiếm dẫn đúng mẫu |
| 4 | Tuần 4 | `058 → 068 → 069` | **Mốc demo #1:** Khai sinh iPhone → Cán bộ mở đúng ảnh, đánh dấu 1 ô sai → Người dân sửa cùng hồ sơ → Quét QR, cấp biên nhận `SW_RECEIPT` → Trả kết quả |
| 5 | Tuần 5 | `070 → 071 → 072` | Ổ gà ở phường B do người phường A báo về đúng bàn phường B; gộp 2 người báo cùng vụ; chuyển sự cố khi chọn nhầm địa bàn |
| 6 | Tuần 6 | `073 → 074` | **Mốc demo #2:** Cán bộ phân công → Đơn vị xác nhận nhận việc → Cập nhật kết quả → Người báo tra được rõ *"Đã chuyển"* vs *"Đơn vị đã nhận"* |
| 7 | Tuần 7 | `075 → 076 → 077` | Kiểm thử mất mạng, máy chủ tắt, gửi lại không tạo bản trùng |
| 8 | Tuần 8 | `008` | Nghiệm thu cuối đợt toàn bộ luồng thí điểm |

### Nhật ký Kiểm thử `TASK-056` (Cập nhật trực tiếp trong quá trình thực hiện)

> Quy tắc `TESTING`: Luôn ghi lại kết quả trên bản hiện tại TRƯỚC khi sửa, chỉ sửa các phần thất bại, và chạy lại để xác nhận PASS 100%.

| Ca kiểm thử (`TASK-056`) | Mô tả đầu vào | Kết quả kỳ vọng | Bản trước khi sửa | Sau khi sửa |
| :--- | :--- | :--- | :---: | :---: |
| **Ca A — Trang sách chụp rất rõ** | Ảnh nét (`CLEAR`), `detectedDocumentType = OTHER_TEXT`/`UNKNOWN`, kể cả đổi tên file thành `TK-KS.jpg` / `CT01.jpg` | Từ chối khớp mẫu (`templateMatched = false`, `isVerifiedForSubmission = false`), **KHÔNG** đề xuất điền dữ liệu | **Mobile:** PASS · **Web:** FAIL (`verifyTemplateMatch` trả `templateMatched: true` khi `UNKNOWN` hoặc dựa vào tên file) · **Backend:** FAIL (thiếu lỗi `UNIDENTIFIED_DOCUMENT`) | **PASS 100%** (Mobile + Web + Backend đều chặn & từ chối điền dữ liệu) |
| **Ca B — Giấy đúng nhưng bị lóa (`GLARE`) / mờ (`BLURRY`)** | Ảnh đúng loại mẫu (`TK-KS` / `BIRTH_CERT` / `CT01`) nhưng `readabilityStatus = GLARE`/`BLURRY` (dù OCR có đọc được vài trường) | Chặn chất lượng (`qualityStatus = GLARE/BLURRY`, `isVerifiedForSubmission = false`), **KHÔNG** đề xuất điền dữ liệu | **Mobile:** FAIL (`BirthDocumentCaptureCard` chỉ kiểm tra `templateMatchStatus === 'MATCHED_FILLED'`, vẫn hiện khung điền dữ liệu khi bị lóa/mờ) · **Web:** FAIL (chưa tính `glareScore`/`isGlared`, `useFormOcrUpload` đặt `templateMatched: true` khi lỗi chất lượng) · **Backend:** FAIL (thiếu lỗi `READABILITY_FAILED`) | **PASS 100%** (`canProposeOcrPrefill` chặn Mobile; Web có `glareScore`/`GLARED` + chặn từ backend; Backend sinh `READABILITY_FAILED`) |
| **Ca C — Giấy đúng, rõ chữ, đọc được** | Ảnh đúng loại mẫu, `readabilityStatus = CLEAR`, trích xuất được trường dữ liệu | Khớp mẫu (`templateMatchStatus = MATCHED_FILLED`, `isVerifiedForSubmission = true`), **ĐƯỢC** đề xuất đối chiếu & điền dữ liệu | **Mobile:** PASS · **Web:** PASS một phần (`extractFormWithTesseract` chưa trả `rawText` & chỉ phân loại `CT01`/`CCCD`) · **Backend:** PASS | **PASS 100%** (cả 4 mẫu `CT01`, `TK-KS`/`BIRTH_CERT`, `TK-KH`, `TK-BTXH`) |
