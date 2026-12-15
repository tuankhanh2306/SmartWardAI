# Giai đoạn 3 — Đối chiếu nguồn cho dữ kiện chatbot

## 1. Nhánh nền và bản kiểm kê

Nhánh `feature/fact-source-verified` tách từ `feature/chat-answer-first@1f15b41` trong worktree riêng. Mốc này đã có bản sửa Giai đoạn 2b và bản vá V42. Nhánh `feature/answer-first-data` còn có migration V42 riêng về schema duyệt, nên không đưa migration đó vào nhánh này. Chưa merge hoặc push.

Đầu vào duy nhất là [bản bàn giao 44 ô](officer-fact-approval-handover.csv) tại `1f15b41`. Bản 40 ô được tạo tại `67436aa` trong `docs/report-input/fact-approval-sheet.csv` của nhánh `feature/answer-first-data`. Đối chiếu theo mã thủ tục và trường, bỏ cột mới `dia_ban` và khoảng trắng đầu/cuối:

| Kết quả so sánh | Số ô |
| --- | ---: |
| Trùng tất cả cột chung | 34 |
| Cùng nội dung, thêm ghi chú | 2 |
| Cùng nội dung, đổi nhãn kiểm kê chứng thực sang `CONFLICT` | 4 |
| Chỉ bản mới có, 4 trường của khai tử | 4 |

Bản cũ thiếu 4 ô khai tử. Cả 40 ô chung đều có cùng giá trị đề xuất. Bản 44 ô có 22 nhãn kiểm kê `VERIFIED`, 17 `CONFLICT` và 5 `MISSING`. Các nhãn kiểm kê này chỉ là đầu vào để rà nguồn.

## 2. Trạng thái, nguồn và hiệu lực

Dashboard hiển thị 3 trạng thái riêng. Tại ngày 15/12/2026, có **18 SOURCE_VERIFIED, 26 PENDING và 0 OFFICER_APPROVED**. [Mã nguồn hồ sơ nguồn](../../../shared/sourceVerifiedFacts.ts)

| Thủ tục | SOURCE_VERIFIED | PENDING và lý do |
| --- | --- | --- |
| BT-01 Trợ cấp xã hội hằng tháng | Phí, thời hạn, nơi nộp | Hồ sơ trong bảng xuất bị cắt, cần đối chiếu đủ hồ sơ theo từng diện trước khi công bố. |
| BT-03 Tiếp nhận vào cơ sở trợ giúp xã hội | Hồ sơ Mẫu 04 | Phí, nơi nộp theo diện tiếp nhận và thời hạn. Quyết định 4937 ghi 5 ngày cho thủ tục này, catalog cũ ghi 10 ngày. Mốc 7 ngày thuộc mã trợ cấp hằng tháng BT-01. |
| CR-01 Đăng ký thường trú | Phí riêng cho nộp qua VNeID trong kỳ, thời hạn, nơi nộp | Hồ sơ cần phân tách theo diện. Biểu lệ phí các kênh khác trong ô phí vẫn chưa công bố qua lớp này. |
| CR-03 Đăng ký tạm trú | Phí riêng cho nộp qua VNeID trong kỳ, thời hạn, nơi nộp | Hồ sơ cần phân tách theo loại chỗ ở và tình huống. Biểu lệ phí các kênh khác trong ô phí vẫn chưa công bố qua lớp này. |
| CR-06 Thông báo lưu trú | Phí, nơi thông báo | Hồ sơ/thông tin cần khai và thời điểm thông báo cần tách khỏi thời gian xử lý. |
| CR-07 Khai báo tạm vắng | Phí, nơi khai báo | Hồ sơ tùy nhóm. Trang thủ tục mới ghi giờ làm việc ở mục thời hạn, cần đối chiếu lại mốc 1–2 ngày. |
| CT-01 Chứng thực bản sao | — | 4 ô chờ xác nhận ánh xạ địa bàn. Cổng DVCQG có các trang `2.000815` và `2.000843`, DB từng dẫn `1.001606`. |
| HT-01 Khai sinh | Hồ sơ cơ bản lần đầu theo Điều 16 | Phí quá hạn, thời hạn và nơi tiếp nhận cụ thể tại địa bàn. |
| HT-02 Kết hôn trong nước | Phí, nơi nộp | Hồ sơ bị cắt trong bản kiểm kê, thời hạn thường/xác minh còn lệch giữa dữ liệu. |
| HT-04 Trích lục hộ tịch | — | Biểu phí cả kênh trực tiếp/trực tuyến, thời hạn, hồ sơ làm thay và đầu mối theo khả năng khai thác sổ/CSDL. |
| HT-13 Khai tử trong nước | Thẩm quyền theo Điều 32 | Phí quá hạn, thời hạn và hồ sơ theo từng trường hợp đơn lẻ/liên thông, cần xác nhận đầu mối cụ thể tại Phường Rạch Giá. |

Các ô công bố có URL chi tiết, căn cứ, ngày truy cập, tóm lược trích đoạn, điều kiện, phạm vi, ngày hiệu lực và vai trò đối chiếu `nhóm phát triển`. Chính sách có thời hạn phải có ngày kết thúc. Trạng thái cán bộ yêu cầu dấu duyệt cũ và chứng cứ gồm tên, ngày duyệt. Giai đoạn này chưa có hồ sơ cán bộ cung cấp nên chưa nhập dữ liệu duyệt.

Theo điểm c khoản 1 Điều 2 và khoản 1 Điều 3 Thông tư 29/2026/TT-BTC, cửa sổ áp dụng đã dùng là 01/04/2026–31/12/2026, tính theo ngày Việt Nam. Ngày 30/12 trả miễn có điều kiện và nhãn chưa có cán bộ xác nhận. Ngày 01/01/2027 hoặc thiếu ngày kết thúc trả lời kiểm tra chính sách hiện hành. Khoản miễn theo Thông tư 117/2026/TT-BTC có điều kiện khác, chưa nhập làm dữ kiện công bố. [Thông tư 29](https://vanban.chinhphu.vn/?classid=1&docid=217366&pageid=27160) · [Thông tư 117](https://vanban.chinhphu.vn/?classid=0&docid=219230&pageid=27160)

Các nguồn cần cán bộ đối chiếu thêm gồm [hai mã chứng thực](https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-hanh-chinh.html?ma_thu_tuc=2.000815), [dòng 2.000843](https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=2764), [nghị quyết phí hộ tịch địa phương](https://angiang.gov.vn/vi/an-giang-quy-dinh-muc-thu-mien-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich), [quy trình tiếp nhận trợ giúp xã hội](https://candang.angiang.gov.vn/sites/default/files/2026/11/van-ban/4937-qd-ubndsignedsigned.pdf#page=4) và [danh mục trợ cấp xã hội cấp xã](https://candang.angiang.gov.vn/sites/default/files/2026/10/van-ban/4595-qd-ubndsignedsigned.pdf#page=4).

## 3. Lỗi dữ liệu và hội thoại

- Hồ sơ bị cắt nằm ở bản xuất kiểm kê. CSV giữ đúng 260 ký tự và dừng giữa từ hoặc giữa câu. Truy vấn chỉ đọc `SELECT chunk_code, length(content), substring(content from 241 for 60) FROM legal_chunks ...` trên DB lõi ghi nhận CR-03 có 4.832 ký tự, HT-01 7.919, HT-02 7.016. Đoạn sau ký tự 260 có nội dung hoàn chỉnh tiếp nối. Không sửa đoạn hồ sơ gốc trong DB.
- V42 sửa `processing_time` đã có riêng tại `bugfix/seed-data-errors@a50a92f` và nằm trong lịch sử nhánh nền. Smoke test DB hiện có kiểm tra thời hạn, phí, phiên bản thủ tục và đoạn RAG. DB lõi kiểm tra chỉ đọc đang ở Flyway 41 và vẫn còn lỗi. Chưa triển khai V42 lên DB đó trong lượt này.
- Thêm 5 chuỗi chống nhầm thủ tục vào [ma trận Giai đoạn 2b](phase2b-dev-matrix.json), gồm khai tử, kết hôn, tạm trú, chứng thực và bảo trợ. Khi có chủ đề và API trả mã thường trú sai, thẻ chỉ dùng căn cứ của thủ tục đang hỏi hoặc báo chưa xác minh. Không sửa cách backend chọn mã hay ngưỡng RAG. Chạy thêm 10 lượt trên API Docker cô lập và lớp trình bày dùng chung. Lượt hỏi nơi nộp cho khai tử nhận `ANSWER / TTHC-CR-01`, thẻ và chủ đề vẫn là `TTHC-HT-13` và trích Điều 32. Ca bảo trợ nhận `TTHC-BT-04`, thẻ giữ `TTHC-BT-01`. Cả 5 chuỗi giữ đúng chủ đề ở lượt cuối.
- Các câu thuộc phạm vi quản lý dữ kiện dùng chung nhãn trong nội dung, TTS và bản sao. Nút tài liệu dẫn nguồn đã dùng, hạn chế hiển thị lại trích dẫn hoặc thẻ thao tác từ kết quả backend mâu thuẫn. Luồng an toàn, HITL và câu hỏi phân nhánh vẫn có quyền ưu tiên. Trong nội dung tình huống thuộc phạm vi, ẩn mức thu ghi bằng số, các mã chứng thực đang xung đột và thời hạn xử lý lẫn trong hướng dẫn cũ. Các thủ tục ngoài 11 mã và các dữ kiện khác loại như ngưỡng tuổi, thời hạn thực hiện nghĩa vụ, mức trợ cấp cá nhân giữ cơ chế cũ; chúng chưa được đối chiếu bằng ma trận 44 ô.

## 4. Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| Backend Maven | 742 ca thường và 4 ca Testcontainers, 746/746 đạt |
| Web | Build và 13 bộ hồi quy qua. Hai tệp unit Direct Answers, Matrix đạt. Playwright Web mock và ngắt API đạt, gồm nhãn trong bong bóng và ẩn phí PENDING. |
| Mobile | Typecheck và 33/33 tệp Vitest, 207/207 ca. Bộ chuyên biệt chạy cả renderer Web/Mobile, online mô phỏng và Mobile offline thực thi logic cục bộ. |
| Kiểm thử chính sách | 30/12/2026 và 01/01/2027, thêm thiếu ngày hết hạn, sai host nguồn, sai địa bàn và ranh nửa đêm tại Việt Nam. |
| Ma trận hội thoại | 50/50 câu đơn. 5/5 chuỗi P3 trên từng chế độ. Tổng 29/31 Web và Mobile mô phỏng, 30/31 Mobile offline. CH-15 lệch kiểu làm rõ cũ và CH-23 lệch nhãn ý định. |
| Hồi quy 112 câu | 0/112 đổi quyết định. Mỗi lượt 41 ANSWER, 22 CLARIFY, 14 HITL, 35 ABSTAIN. Đối chiếu cùng JAR, Redis/PostgreSQL tạm mới cho mỗi lượt, Gemini và planner tắt, 1 cache hit nội bộ mỗi lượt. |
| Kiểm tra tĩnh | Đồng bộ 40/40 catalog, 0 vòng import. |

Hồi quy dùng JAR SHA-256 bắt đầu `133FDCDC7BDA`, cùng một JAR cho hai lượt do nhánh Giai đoạn 3 chỉ thay đổi lớp client. Hai lượt đạt cùng 81/112 kỳ vọng bộ cũ, HTRAP-30 vẫn là sai khác với đáp án chuẩn có từ trước. [Kết quả đối chiếu](phase3-rag-parity.json)

## 5. Giới hạn và trạng thái bàn giao

Chưa có file duyệt do người thật cung cấp. Chưa nghiệm thu iPhone/Android thật. DB lõi vẫn chờ một lượt triển khai có chủ đích cho V42, dữ kiện có tranh chấp và biểu phí quá hạn giữ PENDING. Giai đoạn 3 dùng logic đối chiếu nguồn, không thay đổi Java RAG, catalog thủ tục, tài khoản hay quyền phê duyệt.
