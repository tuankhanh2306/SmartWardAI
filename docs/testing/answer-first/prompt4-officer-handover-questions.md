# Phiếu Câu Hỏi Bàn Giao Cán Bộ — Đối Chiếu 26 Ô Dữ Kiện Còn Mở (Mục C)

- **Phạm vi:** 26 ô `PENDING` trong tổng số 44 ô (11 thủ tục × 4 trường dữ kiện) theo [hồ sơ nguồn Giai đoạn 3](../../../shared/sourceVerifiedFacts.ts) và [bản kiểm kê đầu vào 44 ô](officer-fact-approval-handover.csv).
- **Trạng thái hiện hành (giữ nguyên nguyên tắc Giai đoạn 3):** `18 SOURCE_VERIFIED` · `26 PENDING` (`14 CONFLICT` + `12 UNVERIFIED_REFERENCE`) · `0 OFFICER_APPROVED`. **Không** tự đánh dấu `humanApproved=true`. Vai trò đối chiếu trong hệ thống giữ nguyên `"nhóm phát triển"`.
- **Đối chiếu lệch đếm giữa 2 bảng:**
  - `officer-fact-approval-handover.csv` (lập ở `1f15b41` dựa trên so sánh tự động DB/catalog): `22 VERIFIED`, `17 CONFLICT`, `5 MISSING`.
  - `shared/sourceVerifiedFacts.ts` (lọc theo tiêu chuẩn nguồn chính thức Giai đoạn 3 tại `c67ef7c`): `18 SOURCE_VERIFIED`, `14 CONFLICT`, `12 UNVERIFIED_REFERENCE` (`26 PENDING`). Nguyên nhân chênh lệch: nhiều ô `VERIFIED` trong bản kiểm kê tự động (ví dụ hồ sơ bị cắt ở ký tự 260 của `BT-01`, `HT-02`, `CR-01`, `CR-03`, hoặc nơi nộp chưa chốt điểm tiếp nhận cụ thể tại Phường Rạch Giá của `HT-01`, `HT-04`, `BT-03`, hoặc `CT-01` còn lệch mã `1.001606` / `2.000843` vs `2.000815`) bị hạ về `PENDING` khi áp cổng xác minh nguồn chính thức.

---

## 5 nhóm câu hỏi ưu tiên cần Cán bộ / Mentor xác nhận ký duyệt

### 1. Chứng thực bản sao từ bản chính (`TTHC-CT-01` — 4 ô `CONFLICT`)
- **Mâu thuẫn hiện có:** Danh mục TTPVHCC cấp xã tại An Giang niêm yết mã **`2.000815`** cho *Chứng thực bản sao từ bản chính* (`2.000đ/trang` cho 2 trang đầu, `1.000đ/trang` từ trang 3, tối đa `200.000đ/bản` theo Thông tư `226/2016/TT-BTC`). Trên DVCQG từng tồn tại mã **`2.000843`** (yếu tố nước ngoài), còn DB lõi cũ từng gắn nhầm **`1.001606`** (Bộ Ngoại giao, ghi miễn phí theo Thông tư `264/2016/TT-BTC`).
- **Câu hỏi gửi cán bộ:**
  1. UBND / TTPVHCC Phường Rạch Giá hiện áp dụng thống nhất **mã thủ tục `2.000815`** cho toàn bộ chứng thực bản sao từ bản chính (không tách riêng `2.000843` tại cấp xã) đúng không?
  2. Mức thu trực tiếp vẫn áp dụng **`2.000đ/trang` (2 trang đầu) / `1.000đ/trang` từ trang 3 / tối đa `200.000đ/bản`**, hay khi chứng thực bản sao điện tử qua DVCQG có áp dụng miễn **`0đ`** theo Nghị quyết `02/2026/NQ-HĐND` tỉnh An Giang?
  3. Xác nhận cách tiếp nhận khi công dân xuất trình giấy tờ qua **VNeID** hoặc đề nghị khai thác từ CSDL (khoản 8–9 Điều 9 sửa đổi bởi Nghị định `280/2025/NĐ-CP` không yêu cầu xuất trình lại bản chính tương ứng nếu đủ căn cứ đối chiếu).

### 2. Lệ phí hộ tịch quá hạn & bản sao trích lục (`TTHC-HT-01`, `TTHC-HT-04`, `TTHC-HT-13`)
- **Mâu thuẫn hiện có:** DB/catalog cũ ghi cứng `"Miễn phí"` cho `HT-01` (khai sinh) và `"0đ"` chung cho `HT-13` (khai tử), đồng thời `HT-13` từng gắn mã `1.000874` thay vì mã cấp xã công bố **`1.000656`** (`934`). `HT-04` (trích lục) ghi `"8,000 VNĐ"` thiếu đơn vị `/bản sao` và diện miễn.
- **Câu hỏi gửi cán bộ:**
  1. Xác nhận bảng thu **Nghị quyết `46/2026/NQ-HĐND`** tại Phường Rạch Giá (hiệu lực từ `09/09/2026` đến trước `01/03/2027` — mốc Luật Hộ tịch `03/2026/QH16`): khai sinh/kết hôn/khai tử **đúng hạn miễn lệ phí**; đăng ký **quá hạn** thu mức cụ thể bao nhiêu (theo công bố `8.000đ` cho khai sinh/khai tử quá hạn)?
  2. Khi công dân nộp **trực tuyến** các thủ tục hộ tịch có thu lệ phí (trích lục `HT-04`, đăng ký quá hạn), Phường Rạch Giá có miễn thu **`0đ`** theo NQ `02/2026/NQ-HĐND` hay vẫn thu `8.000đ/bản sao` theo Thông tư `281/2016/TT-BTC`?
  3. Đối với **khai tử liên thông** (`TTHC-HT-13` / `TTHC-CR-02` theo Nghị định `301/2026/NĐ-CP`), xác nhận mốc xử lý bước đăng ký khai tử tại phường (`trong ngày / sau 15h trả ngày làm việc tiếp theo` cho đơn lẻ, vs **`24 giờ` / tối đa `03 ngày làm việc` nếu xác minh** cho liên thông).

### 3. Bảo trợ xã hội `5 / 7 / 10` ngày làm việc & thành phần hồ sơ đầy đủ (`TTHC-BT-01`, `TTHC-BT-03`)
- **Mâu thuẫn hiện có:** `TTHC-BT-01` (`1.116909`): `QĐ 4595/QĐ-UBND` và `QĐ 4937/QĐ-UBND` ghi **`07 ngày làm việc`**, còn `admin_procedures` lõi ghi **`10 ngày làm việc`**. `TTHC-BT-03` (`1.116907`): `QĐ 4937/QĐ-UBND` / DVCQG ghi **`05 ngày làm việc`**, còn catalog Mobile cũ ghi **`10 ngày`**.Ngoài ra CSV kiểm kê cũ cắt đoạn hồ sơ ở ký tự 260 (trong DB dài hơn nhiều và cần đối chiếu theo từng diện của Nghị định `335/2026/NĐ-CP` mức chuẩn `540.000đ/tháng`).
- **Câu hỏi gửi cán bộ:**
  1. Xác nhận áp dụng thống nhất tại Phường Rạch Giá: `TTHC-BT-01` (`1.116909`) là **`07 ngày làm việc`** (thay vì `10 ngày` trong bảng DB cũ), và `TTHC-BT-03` (`1.116907`) là **`05 ngày làm việc`** theo quy trình nội bộ `QĐ 4937/QĐ-UBND` đúng không?
  2. Ký duyệt danh mục giấy tờ đầy đủ theo từng đối tượng của **`TTHC-BT-01`** (Mẫu `01–07` theo Nghị định `335/2026/NĐ-CP`) và thẩm quyền/điểm nộp **`TTHC-BT-03`** (TTPVHCC cấp xã tiếp nhận chuyển Cơ sở trợ giúp xã hội).

### 4. Địa chỉ, giờ tiếp nhận Một cửa địa phương & bộ hồ sơ cư trú / hộ tịch còn thiếu (`12 UNVERIFIED_REFERENCE`)
- **Câu hỏi gửi cán bộ:**
  1. Xác nhận **địa chỉ chính xác, khung giờ tiếp nhận sáng/chiều và kênh trả kết quả** của **Trung tâm Phục vụ hành chính công Phường Rạch Giá** (và lịch tiếp dân Công an Phường Rạch Giá đối với nhóm cư trú `CR-01`, `CR-03`, `CR-06`, `CR-07`).
  2. Rà soát phần hồ sơ gốc đầy đủ (không cắt 260 ký tự) cho `CR-01`, `CR-03`, `CR-06`, `CR-07`, `HT-02`, `HT-04`, `HT-13` để đủ điều kiện phê duyệt hiển thị công dân.

### 5. Chính sách miễn lệ phí cư trú qua VNeID & gia hạn công dân số (`TTHC-CR-01`, `TTHC-CR-03`)
- **Hiện trạng pháp lý:**
  - **Thông tư `29/2026/TT-BTC`** (hiệu lực `01/04/2026 – 31/12/2026`) miễn 100% lệ phí đăng ký cư trú khi thực hiện qua **VNeID**.
  - **Thông tư `117/2026/TT-BTC`** (hiệu lực `15/08/2026 – 28/02/2027`) tiếp tục miễn phí, lệ phí cho **công dân Việt Nam có tài khoản VNeID mức độ 2 đã tích hợp đủ giấy tờ** theo Nghị quyết `66.22/2026/NQ-CP`.
  - Hiện tại hệ thống chỉ đánh dấu `SOURCE_VERIFIED (partialScope=true)` đối với nhánh VNeID của Thông tư `29/2026/TT-BTC` đến hết `31/12/2026`; từ `01/01/2027` đồng hồ chính sách tự chuyển về yêu cầu kiểm tra văn bản hiện hành, còn kênh nộp trực tiếp (`20.000đ` thường trú / `15.000đ` tạm trú) và DVCQG (`10.000đ` / `7.000đ`) vẫn giữ `PENDING` chờ xác nhận.
- **Câu hỏi gửi cán bộ:**
  1. Sau ngày `31/12/2026`, Công an Phường Rạch Giá áp dụng phạm vi miễn theo **Thông tư `117/2026/TT-BTC`** (chỉ người có VNeID mức 2 đã tích hợp đủ giấy tờ, hết `28/02/2027`) như thế nào để hệ thống cập nhật chính xác điều kiện?
  2. Xác nhận biểu thu trực tiếp & Cổng DVCQG ngoài diện VNeID (`TT 75/2022/TT-BTC`, sửa đổi `TT 71/2025/TT-BTC`) và thời điểm triển khai bản vá DB **V42** (đang giữ sẵn ở nhánh sửa lỗi hạt giống để sửa ô `processing_time` của `TTHC-CR-03`).
