# SmartWard AI — Đặc tả Vận hành Thí điểm 8 Tuần (Khớp đúng mã TODO: 059 · 060 · 062 · 061 · 056)

> **Nguyên tắc ghi nhận trạng thái:** Chỉ đánh dấu hoàn thành khi đã đáp ứng đủ tiêu chí thực tế. Mọi vai trò cán bộ hiện tại là **vai trò mô phỏng** cho đến khi đơn vị vận hành thực xác nhận; **không** đánh dấu `TASK-056` hay Tuần 1 là `DONE` khi còn hạng mục chưa đo/chưa thử thực tế trên thiết bị.

---

## 1. TASK-059 — Chốt Địa bàn, Đầu mối Hai Bàn & Hiện trạng Ban đầu

- **Trạng thái:** `IN_PROGRESS` *(đã chốt phạm vi mô phỏng; số liệu hiện trạng thực tế tại đơn vị CHƯA ĐO)*
- **Địa bàn thí điểm duy nhất:** **Phường Long Xuyên** (`wardCode = AG_P_LONGXUYEN`), Tỉnh An Giang.
- **Đầu mối 2 bàn thí điểm (vai trò mô phỏng):**
  1. **Bàn TTPVHCC • Hồ sơ TTHC:** Cán bộ Tiếp nhận TTPVHCC Phường Long Xuyên *(mô phỏng: `CC-AG-8942` — Trần Quốc Bảo, Tư pháp - Hộ tịch)*. Nhận bản nháp `SW_DRAFT` (thí điểm đầu tiên: `TK-KS` khai sinh), kiểm tra ảnh/tờ khai, đánh dấu bổ sung (`SUPPLEMENT_REQUIRED`) hoặc đối chiếu cấp biên nhận (`SW_RECEIPT`), phản hồi về **Tra cứu / Ví QR** người dân.
  2. **Bàn UBND • Sự cố Địa bàn:** Cán bộ Tiếp nhận Phản ánh Địa bàn UBND Phường Long Xuyên *(mô phỏng: `CC-AG-1001` — Nguyễn Thị Minh Khai, Địa chính - Đô thị)*. Nhận ảnh sự cố gắn GPS (thí điểm: `ROAD_DAMAGE` ổ gà), xác minh hiện trường và chuyển **Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên** *(vai trò mô phỏng)* xác nhận nhận việc và cập nhật kết quả.

### Hiện trạng số liệu vận hành ban đầu (Baseline)

| Chỉ số ban đầu tại Phường Long Xuyên | Trạng thái đo | Ghi chú |
| :--- | :---: | :--- |
| Số hồ sơ TTHC tiếp nhận trung bình/ngày tại TTPVHCC | **CHƯA ĐO** | Chưa có đơn vị vận hành thực cung cấp số liệu |
| Tỷ lệ hồ sơ phải bổ sung do thiếu/sai tờ khai ban đầu | **CHƯA ĐO** | Sẽ ghi nhận trước ngày chạy thí điểm thực tế |
| Số phản ánh sự cố địa bàn trung bình/tuần & thời gian phản hồi | **CHƯA ĐO** | Đang vận hành bằng bộ dữ liệu thử mô phỏng |

---

## 2. TASK-060 — Bảng Định tuyến `Ai gửi → Nơi nhận đầu tiên → Đơn vị xử lý tiếp` (40/40 TTHC & 5/5 Nhóm Sự cố)

- **Trạng thái:** Đã lập đầy đủ bảng đối chiếu **40/40 thủ tục** (trích trực tiếp từ `backend/src/main/resources/db/seed/procedures/*.json`; tổng kiểm đếm `W1: 5 · W2: 1 · W3: 29 · W4: 2 · W5: 1 · W6: 2 = 40`) và **5/5 nhóm sự cố**.

### 2.1. Bảng định tuyến 40 thủ tục hành chính

| STT | Mã nội bộ | Tên thủ tục | Luồng | Ai gửi / thao tác | Nơi nhận đầu tiên | Đơn vị thẩm định → Thẩm quyền ký/quyết định |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | `TTHC-BT-01` | Thực hiện trợ cấp xã hội và nhận chăm sóc, nuôi dưỡng, hỗ trợ kinh phí nhận chăm sóc, nuôi dưỡng hằng tháng | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công bất kỳ trong tỉnh An Giang | Phòng Văn hóa - Xã hội → Chủ tịch UBND cấp xã |
| 2 | `TTHC-BT-02` | Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Văn hóa - Xã hội → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 3 | `TTHC-BT-03` | Tiếp nhận đối tượng bảo trợ xã hội có hoàn cảnh đặc biệt khó khăn vào cơ sở trợ giúp xã hội | `W4` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Văn hóa - Xã hội cấp xã → UBND xã ký đề nghị → Người đứng đầu Cơ sở trợ giúp xã hội quyết định tiếp nhận |
| 4 | `TTHC-BT-04` | Hỗ trợ chi phí mai táng đối với đối tượng hưởng trợ cấp hưu trí xã hội | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Văn hóa - Xã hội → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 5 | `TTHC-BT-05` | [Chờ xác minh An Giang] Hỗ trợ chi phí mai táng / Trợ cấp xã hội đột xuất (đang đối chiếu QĐ 4937/QĐ-UBND) | `W3` | Công dân (Chỉ tra cứu) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Văn hóa - Xã hội → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 6 | `TTHC-CR-01` | Đăng ký thường trú | `W1` | Công dân (Kê khai/Kênh ngoài — không vào bàn UBND) | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | Cán bộ đăng ký cư trú - Công an cấp xã → Trưởng Công an cấp xã |
| 7 | `TTHC-CR-02` | Liên thông điện tử: Đăng ký khai tử, xóa đăng ký thường trú, giải quyết mai táng phí, tử tuất | `W2` | Công dân (Kê khai/Kênh liên thông) | Cổng Dịch vụ công Quốc gia / VNeID (Liên thông NĐ 63/2024/NĐ-CP) | Tư pháp xã • Công an xã • VH-XH / BHXH → Nhiều cơ quan độc lập (Khai tử, Xóa thường trú, Mai táng phí/Tử tuất) |
| 8 | `TTHC-CR-03` | Đăng ký tạm trú | `W1` | Công dân (Kê khai/Kênh ngoài — không vào bàn UBND) | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | Cán bộ đăng ký cư trú - Công an cấp xã → Trưởng Công an cấp xã |
| 9 | `TTHC-CR-04` | Thủ tục gia hạn tạm trú, cấp thị thực mới cho người nước ngoài đang tạm trú ở Việt Nam tại cơ quan có thẩm quyền ở trong nước của Bộ Ngoại giao | `W6` | Công dân (Chỉ tra cứu) | Cơ quan có thẩm quyền của Bộ Ngoại giao | Cục Lãnh sự / Sở Ngoại vụ → Bộ Ngoại giao |
| 10 | `TTHC-CR-06` | Thông báo lưu trú | `W1` | Công dân (Kê khai/Kênh ngoài — không vào bàn UBND) | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | Cán bộ đăng ký cư trú - Công an cấp xã → Trưởng Công an cấp xã |
| 11 | `TTHC-CR-07` | Khai báo tạm vắng | `W1` | Công dân (Kê khai/Kênh ngoài — không vào bàn UBND) | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | Cán bộ đăng ký cư trú - Công an cấp xã → Trưởng Công an cấp xã |
| 12 | `TTHC-CR-08` | Xác nhận thông tin về cư trú | `W1` | Công dân (Kê khai/Kênh ngoài — không vào bàn UBND) | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | Cán bộ đăng ký cư trú - Công an cấp xã → Trưởng Công an cấp xã |
| 13 | `TTHC-CR-09` | Xác nhận của Ủy ban nhân dân cấp xã nơi hộ gia đình cư trú về việc hộ gia đình đang gặp khó khăn về kinh tế | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức chuyên môn cấp xã → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 14 | `TTHC-CR-10` | Thủ tục xác nhận thông tin hộ tịch | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 15 | `TTHC-CT-01` | Thủ tục Chứng thực bản sao từ bản chính các giấy tờ, văn bản do cơ quan có thẩm quyền cấp hoặc chứng nhận | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Chuyên viên tiếp nhận / Công chức Tư pháp tại TTPVHCC → Chủ tịch UBND cấp xã (hoặc Lãnh đạo TTPVHCC khi có QĐ ủy quyền còn hiệu lực) |
| 16 | `TTHC-CT-02` | Thủ tục Chứng thực chữ ký trong các giấy tờ, văn bản | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Chuyên viên tiếp nhận / Công chức Tư pháp tại TTPVHCC → Chủ tịch UBND cấp xã (hoặc Lãnh đạo TTPVHCC khi có QĐ ủy quyền còn hiệu lực) |
| 17 | `TTHC-CT-04` | Chứng thực văn bản phân chia di sản mà di sản là động sản, quyền sử dụng đất, nhà ở | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 18 | `TTHC-CT-05` | Thủ tục ghi vào Sổ hộ tịch việc ly hôn, hủy việc kết hôn của công dân Việt Nam đã được giải quyết tại cơ quan có thẩm quyền của nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 19 | `TTHC-CT-06` | Thủ tục ghi vào Sổ hộ tịch việc hộ tịch khác của công dân Việt Nam đã được giải quyết tại cơ quan có thẩm quyền của nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 20 | `TTHC-CT-07` | Chứng thực văn bản từ chối nhận di sản | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 21 | `TTHC-CT-08` | Chứng thực di chúc | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 22 | `TTHC-DC-01` | Đăng ký biến động quyền sử dụng đất, quyền sở hữu tài sản gắn liền với đất | `W5` | Công dân (Chỉ tra cứu) | Trung tâm Phục vụ hành chính công (phi địa giới trong tỉnh) | Chi nhánh Văn phòng Đăng ký đất đai (+ Cơ quan Thuế) → Chi nhánh Văn phòng Đăng ký đất đai |
| 23 | `TTHC-DC-02` | Đăng ký đất đai, tài sản gắn liền với đất, cấp Giấy chứng nhận lần đầu cho hộ gia đình, cá nhân, cộng đồng dân cư | `W3` | Công dân (Chỉ tra cứu) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Kinh tế - Hạ tầng - Địa chính - Môi trường → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 24 | `TTHC-HT-01` | Thủ tục đăng ký khai sinh | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 25 | `TTHC-HT-02` | Thủ tục đăng ký kết hôn | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 26 | `TTHC-HT-03` | Thủ tục đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 27 | `TTHC-HT-04` | Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 28 | `TTHC-HT-05` | Thủ tục đăng ký nhận cha, mẹ, con có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 29 | `TTHC-HT-06` | Thủ tục đăng ký giám hộ | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 30 | `TTHC-HT-07` | Thủ tục đăng ký chấm dứt giám hộ có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 31 | `TTHC-HT-08` | Thủ tục đăng ký lại khai sinh có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 32 | `TTHC-HT-09` | Thủ tục đăng ký lại kết hôn có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 33 | `TTHC-HT-10` | Thủ tục đăng ký lại khai tử có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 34 | `TTHC-HT-11` | Thủ tục cấp Giấy xác nhận tình trạng hôn nhân | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 35 | `TTHC-HT-12` | Thủ tục thay đổi, cải chính, bổ sung thông tin hộ tịch, xác định lại dân tộc có yếu tố nước ngoài | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 36 | `TTHC-HT-13` | Thủ tục Đăng ký khai tử (trong nước) | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Tư pháp - Hộ tịch → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 37 | `TTHC-MT-01` | Thủ tục Đăng ký môi trường cấp xã | `W3` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Kinh tế - Hạ tầng - Địa chính - Môi trường → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 38 | `TTHC-NCC-01` | Tiếp nhận hồ sơ giải quyết chế độ ưu đãi đối với Người có công với cách mạng | `W4` | Công dân (Web/Mobile • Bản nháp) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Văn hóa - Xã hội cấp xã → UBND xã xác nhận → Cơ quan chuyên ngành cấp tỉnh quyết định chế độ |
| 39 | `TTHC-XD-01` | Cấp giấy phép xây dựng mới đối với nhà ở riêng lẻ | `W3` | Công dân (Chỉ tra cứu) | Trung tâm Phục vụ hành chính công cấp xã | Công chức Kinh tế - Hạ tầng - Địa chính - Môi trường → Chủ tịch / Phó Chủ tịch UBND cấp xã |
| 40 | `TTHC-XD-02` | Thông báo khởi công xây dựng công trình nhà ở riêng lẻ (Chỉ tra cứu hướng dẫn diện miễn thủ tục) | `W6` | Công dân (Chỉ tra cứu) | UBND cấp xã (chỉ áp dụng diện bắt buộc) | Bộ phận Quản lý trật tự xây dựng → Miễn thủ tục đối với nhà ở riêng lẻ thông thường |

### 2.2. Bảng định tuyến 5 nhóm sự cố hiện trường

| STT | Mã danh mục (Backend) | Nhóm sự cố | Ai gửi | Nơi nhận đầu tiên | Đơn vị xử lý tiếp theo (vai trò mô phỏng tại Long Xuyên) |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `ROAD_DAMAGE` | Đường / Ổ gà, hư hỏng mặt đường | Người dân (Web/Mobile + ảnh + GPS) | Cán bộ UBND phường nơi xảy ra sự cố (`CC-AG-1001` tại `AG_P_LONGXUYEN`) | Tổ Duy tu Hạ tầng – Đô thị Phường Long Xuyên |
| 2 | `FLOODING` | Ngập nước / Nghẹt cống thoát nước | Người dân (Web/Mobile + ảnh + GPS) | Cán bộ UBND phường nơi xảy ra sự cố (`CC-AG-1001`) | Tổ Thoát nước & Hạ tầng Kỹ thuật Đô thị |
| 3 | `LIGHTING_ELECTRICAL` | Đèn đường / Sự cố chiếu sáng – lưới điện | Người dân (Web/Mobile + ảnh + GPS) | Cán bộ UBND phường nơi xảy ra sự cố (`CC-AG-1001`) | Đội Chiếu sáng Công cộng / Điện lực khu vực Long Xuyên |
| 4 | `ENVIRONMENT` | Rác thải tồn đọng / Ô nhiễm môi trường | Người dân (Web/Mobile + ảnh + GPS) | Cán bộ UBND phường nơi xảy ra sự cố (`CC-AG-1001`) | Công ty Môi trường Đô thị / Tổ Thu gom Rác Phường |
| 5 | `ORDER_SECURITY` | Trật tự đô thị / Lấn chiếm lòng lề đường | Người dân (Web/Mobile + ảnh + GPS) | Cán bộ UBND phường nơi xảy ra sự cố (`CC-AG-1001`) | Tổ Trật tự Đô thị phối hợp Công an Phường Long Xuyên |

---

## 3. TASK-062 — Ma trận Quyền & Bộ Dữ liệu Thử

- **Trạng thái:** `VERIFIED_BACKEND` *(đã triển khai `desk_scope` trong DB/JWT qua `V28__officer_desk_scope.sql` + `OfficerDeskAuthorization` + kiểm thử `OfficerDeskAuthorizationTask062Test` xác nhận 2 cán bộ cùng phường `AG_P_LONGXUYEN` nhưng khác bàn bị chặn `403 FORBIDDEN` khi thao tác ngoài bàn)*

### 3.1. Ma trận quyền & thực trạng thực thi ở Backend

| Vai trò / Tài khoản thử (`dev`/`test`) | Phạm vi địa bàn | `deskScope` | Quyền thiết kế | Thực thi & Kiểm thử Backend |
| :--- | :--- | :---: | :--- | :--- |
| **Người dân (`CITIZEN`)** — không đăng nhập | Chọn phường (`AG_P_LONGXUYEN`) | — | Tra cứu 40 TTHC, lập bản nháp `SW_DRAFT`, xuất `CT01`, báo sự cố GPS, tra cứu trạng thái/QR | ✅ Chặn `/officer/*`, `/admin/*` |
| **Cán bộ TTPVHCC (`CC-AG-8942`)** — Tư pháp - Hộ tịch | `AG_P_LONGXUYEN` | `TTPVHCC_DOSSIER` | Chỉ xử lý bàn **Hồ sơ TTHC** (`SW_DRAFT` → `SW_RECEIPT`), không xem/sửa bàn Sự cố | ✅ Đã chặn `403 FORBIDDEN` khi gọi `/api/v1/issues/officer/clusters`, `/officer/photos/*`, `/clusters/{code}/status` (cùng phường `AG_P_LONGXUYEN`) & chặn chéo phường (`SEC-09`) |
| **Cán bộ UBND (`CC-AG-1001`)** — Địa chính - Đô thị | `AG_P_LONGXUYEN` | `UBND_INCIDENT` | Chỉ xử lý bàn **Sự cố Địa bàn** (xác minh, gộp cụm, cập nhật trạng thái), không xem/duyệt hồ sơ TTHC | ✅ Đã chặn `403 FORBIDDEN` khi gọi `/api/v1/dossiers/officer/list`, `/officer/by-qr`, `/{code}/review` (cùng phường `AG_P_LONGXUYEN`) & chặn chéo phường (`SEC-09`) |
| **Quản trị Tỉnh (`ADM-AG-0001`, `ADM-AG-0002`)** | `AG_PROVINCE` | `ADMIN_READONLY` | Chỉ đọc liên xã (`/api/v1/admin/wards/{wardCode}/overview`), duyệt đề xuất 40 TTHC | ✅ Chặn `403 FORBIDDEN` trên cả 2 bàn hồ sơ & sự cố |

### 3.2. Bộ dữ liệu thử thí điểm (`AG_P_LONGXUYEN`)

1. **Hồ sơ khai sinh (`TTHC-HT-01` / `TK-KS`):** Công dân nhập thông tin trẻ + mẹ + số giấy chứng sinh (`GCS-2026-0099`), gửi về `AG_P_LONGXUYEN` → tạo bản nháp `SW_DRAFT` → `CC-AG-8942` mở ảnh đính kèm, đánh dấu 1 ô sai → công dân sửa trên cùng hồ sơ → `CC-AG-8942` đối chiếu cấp `SW_RECEIPT`.
2. **Hồ sơ thường trú (`TTHC-CR-01` / `CT01`):** Kê khai nhiều thành viên → xuất mẫu & hướng dẫn nộp Công an cấp xã/VNeID; xác minh **không** xuất hiện trên bàn `CC-AG-8942`.
3. **Sự cố ổ gà (`ROAD_DAMAGE`):** Công dân đứng/cư trú ở phường khác báo vị trí ổ gà thuộc `AG_P_LONGXUYEN` → vào đúng bàn `CC-AG-1001`; 2 người báo cùng tọa độ trong bán kính 25m → gom cụm.

---

## 4. TASK-061 — Ba Lối vào Người dân & Hiển thị Nơi nhận Trước khi Gửi

- **Trạng thái:** `IN_PROGRESS` *(thiếu lối vào thứ 3 `Cần trợ giúp khẩn cấp` trên Web/Mobile)*

| Lối vào theo tiêu chí đã chốt | Vai trò cho người dân | Hiện trạng trên Web & Mobile | Yêu cầu hiển thị nơi nhận trước khi gửi |
| :--- | :--- | :--- | :--- |
| **1. Làm giấy tờ** | Tra cứu 40 TTHC, hỏi đáp AI, chuẩn bị & kiểm tra tờ khai | ⚠️ Đang tách làm 2 tab/mục riêng (*40 TTHC / Hỏi đáp* và *Kiểm tra tờ khai*); chưa gom dưới 1 nhóm lối vào "Làm giấy tờ" | Hiển thị rõ **Nơi nhận hồ sơ** (`Công an cấp xã` cho `W1`, `Cổng DVC liên thông` cho `W2`, `TTPVHCC Phường Long Xuyên` cho `W3/W4`, `Chỉ tra cứu` cho 6 mã khóa gửi) trước khi bấm gửi |
| **2. Phản ánh địa phương** | Báo sự cố hạ tầng, ngập, đèn, rác, trật tự đô thị kèm GPS + ảnh | ✅ Đã tách riêng tab `Báo cáo sự cố` (Mobile) và `Báo Sự Cố` (Web) | Hiển thị rõ **UBND phường/xã tiếp nhận** theo tọa độ/địa chỉ sự cố trước khi bấm gửi |
| **3. Cần trợ giúp khẩn cấp** | Tiếp cận nhanh số khẩn cấp (113 Công an · 114 PCCC · 115 Cấp cứu), đường dây nóng Công an/UBND/Trạm Y tế Phường Long Xuyên & cảnh báo không nộp đơn hành chính khi khẩn cấp | ❌ **CHƯA CÓ lối vào riêng trên Web/Mobile** (mới chỉ có SĐT liên hệ trong mục sự cố) | Cần bổ sung nút/màn hình `Cần trợ giúp khẩn cấp` gọi trực tiếp 1 chạm (kèm rõ đơn vị tiếp nhận khẩn cấp) trước khi chốt `TASK-061` là DONE |

---

## 5. TASK-056 — Nhật ký Kiểm thử Thực tế (`TESTING` — CHƯA ĐÁNH DẤU DONE)

> **Trạng thái:** **`TESTING`** — Đã sửa các lỗi nhận sai mẫu/chất lượng trên Web & Mobile trong mã nguồn và thêm bộ kiểm thử hành vi (`test_vision_gate_task056.ts` 8/8, `visionQualityGate.test.ts` 12/12, `birthDocumentWorkflow.test.ts` 5/5). **Chưa đóng task** cho tới khi chụp thử đủ **4 ảnh thật trên iPhone** và điền kín bảng nghiệm thu dưới đây.

### Bảng ghi chép nghiệm thu 4 ảnh thật trên iPhone (CHƯA THỬ TRÊN MÁY THẬT)

| STT | Ảnh chụp thật trên iPhone | Loại giấy hệ thống nhận diện | Lý do chặn / kết luận hiển thị | Các ô đã nhập tay trước đó có bị thay đổi/xóa không? | Kết luận |
| :---: | :--- | :--- | :--- | :---: | :---: |
| 1 | Trang sách thông thường (chụp rõ nét) | _Chờ thử trên iPhone_ | _Chờ thử trên iPhone_ | _Kỳ vọng: KHÔNG thay đổi_ | `PENDING_IPHONE` |
| 2 | Bài viết / đoạn báo có chữ **"đăng ký khai sinh"** | _Chờ thử trên iPhone_ | _Chờ thử trên iPhone_ | _Kỳ vọng: KHÔNG thay đổi_ | `PENDING_IPHONE` |
| 3 | Giấy đúng (`TK-KS` hoặc `Giấy chứng sinh`) bị lóa đèn | _Chờ thử trên iPhone_ | _Chờ thử trên iPhone_ | _Kỳ vọng: KHÔNG thay đổi, KHÔNG đề xuất điền_ | `PENDING_IPHONE` |
| 4 | Giấy đúng (`TK-KS` hoặc `Giấy chứng sinh`) rõ chữ, đọc được | _Chờ thử trên iPhone_ | _Chờ thử trên iPhone_ | _Kỳ vọng: CHỈ đề xuất điền sau xác nhận, không tự xóa ô khác_ | `PENDING_IPHONE` |
