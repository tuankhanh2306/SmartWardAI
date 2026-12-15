# Kiểm chứng Prompt 2 trên SmartWardAI

Đối chiếu ngày 15/12/2026 giữa `develop@3ce7669` và nhánh `feature/chat-answer-first`. Antigravity rà thẻ và điều hướng tại `32d162f`, sau đó sửa nút nguồn ở cấu hình mặc định tại `1d474c9`. Kết quả API dùng dữ liệu thử với Docker cô lập. Mã Backend tại hai mốc tính năng khớp với develop.

## Các lỗi tìm thấy

| Lỗi | Kết quả rà soát |
| --- | --- |
| Hai thẻ so sánh cư trú dùng cùng mã cho hai thủ tục | `TTHC-CR-06` là Thông báo lưu trú. `TTHC-CR-08` là Xác nhận thông tin về cư trú. Các lựa chọn trong thẻ đối chiếu với catalog Web và Mobile. [Thông báo lưu trú](https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-hanh-chinh.html?ma_thu_tuc=2.001159) · [Xác nhận thông tin về cư trú](https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-nganh-doc.html?ma_thu_tuc=1.010041) |
| Thẻ hộ tịch ghép sai tên với mã thủ tục | Thẻ dùng đúng tên đăng ký nhận cha, mẹ, con có yếu tố nước ngoài và đăng ký chấm dứt giám hộ có yếu tố nước ngoài cho hai mã trong catalog. |
| Thẻ CLARIFY dùng dữ kiện chưa đủ căn cứ | Dữ kiện đưa lên thẻ qua kiểm tra phê duyệt, nguồn, phạm vi và hiệu lực. Điều kiện áp dụng đi cùng dữ kiện. |
| Nút tra cứu bị dùng như một câu hỏi mới | Các nút dùng điều hướng tới hồ sơ, thông tin Một cửa hoặc trang nguồn. |
| Hỏi phí khai sinh ở cấu hình mặc định thiếu nút nguồn | Ca Playwright qua API cô lập tái hiện lỗi sau bản vá đầu tiên. Thẻ hiện nút kiểm tra nguồn và hướng dẫn tra cứu tại Một cửa trong cả hai chế độ hiển thị. [Trang thủ tục đăng ký khai sinh](https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193) |

## So sánh 112 câu trên API

Mỗi lượt chạy bắt đầu bằng PostgreSQL, Redis, Sidecar và API mới. Hai lượt dùng cùng JAR được build từ mã Backend giống nhau ở hai nhánh. PhoBERT `bkai_pho_bert_ft_v1` đồng bộ đủ 101 chunk. Cả cờ diễn đạt bằng LLM và cờ planner đều tắt.

| Chỉ số | Develop | Nhánh tính năng |
| --- | ---: | ---: |
| HTTP 200 tại `/api/v1/agent/chat` | 112 | 112 |
| ANSWER | 41 | 41 |
| CLARIFY | 22 | 22 |
| HITL | 14 | 14 |
| ABSTAIN | 35 | 35 |
| Trùng nhãn hành vi mong đợi | 81/112 | 81/112 |
| Trúng cache trong chính lượt đo | 1 | 1 |

**0/112 thay đổi** về HTTP, quyết định, mã thủ tục, mã chunk, nguồn và lý do từ chối. Ca `RAG-DIR-006` trúng cache trong bộ, sau đó được chạy riêng trên stack mới với `cached=false` và vẫn trả `CLARIFY`. Ca `RAG-DIR-039` trả HTTP 200 và `ABSTAIN` tại Agent Chat, HTTP 422 tại RAG Ask. `HTRAP-30` vẫn được ghép với `TTHC-BT-01` và là lỗi RAG đã có. [Kết quả máy đọc được](p2-backend-parity-evidence.json)

## Kiểm thử và nghiệm thu

- Backend chạy Java 21 đạt **746/746** test, gồm Testcontainers. Số lỗi và số bỏ qua đều bằng 0.
- Mobile đạt **202/202** test trong **33** tệp, TypeScript đạt và Expo xuất được gói iOS với chế độ trả lời gọn.
- Web đạt **13/13** nhóm trong lượt Antigravity chạy cuối, gồm QA-3.7. Lượt kiểm độc lập có một ca QA-3.7 hết thời gian khi chờ phản hồi trong phép thử đổi PIN tạm. Chạy lại riêng trên bản build đó đạt **7/7**. Bộ Playwright trả lời trực tiếp đạt **5/5** nhóm với phản hồi giả lập.
- Playwright qua API Docker đạt ở cấu hình mặc định và cấu hình trả lời gọn. Mỗi cấu hình mở được hộp thoại Một cửa và màn hình tra cứu hồ sơ, hiển thị đúng địa chỉ trang nguồn, giữ mã `TTHC-HT-01` khi hỏi tiếp về thời hạn. Nhấp nút điều hướng không phát sinh tin nhắn. [Kết quả Playwright](p2-live-ui-evidence.json)
- Hai bộ kiểm tra độc lập đạt **88/88** ca đối chiếu tên thủ tục và **44/44** ca kiểm soát dữ kiện.
- Chỉ số giảm hỏi lại trên DEV và DEV-2 được đánh giá từ phản hồi mô phỏng. Kết quả dùng để kiểm tra thay đổi hiển thị. [12 câu trả lời và số liệu DEV](p2-12-cases-verbatim.md)
- Nghiệm thu thao tác trên iPhone và Android thật còn mở. Các mức phí dùng ô đã phê duyệt trong ca kiểm thử vẫn là dữ liệu giả lập. Chờ dữ liệu có chữ ký của người duyệt trước khi nạp dữ kiện cho người dân.

## Lỗi hỏi tiếp được phát hiện trên iPhone

Chuỗi `phí khai sinh bao nhiêu` → `tôi làm giấy khai sinh` cho thấy phiên chat kéo trường lệ phí sang một lượt yêu cầu hướng dẫn chung. Bản sửa giữ thủ tục trong ngữ cảnh và bỏ trường cũ ở lượt này. Câu hỏi nối tiếp như `còn bao lâu?` lấy loại dữ kiện từ lượt mới. Nếu câu trước hỏi phí nhưng thiếu tên thủ tục, câu trả lời bổ sung tên vẫn giữ ý định hỏi phí.

Playwright qua API Docker xác nhận ở cả hai chế độ hiển thị. Lượt đầu hiện nút nguồn và tránh in URL trong thẻ. Lượt thứ hai hiện nút **Xem hướng dẫn thủ tục** ngay cả khi quyết định gốc là `CLARIFY`. Chuỗi giữ mã `TTHC-HT-01` khi hỏi tiếp về thời hạn. Đường dẫn xuất hiện trong nội dung sao chép để người nhận tra được nguồn.

Mobile đạt **203/203** test. Web đạt **13/13** nhóm hồi quy và **5/5** nhóm Playwright trả lời trực tiếp. Khi chạy thêm toàn bộ kiểm thử đơn vị Web, hai tệp `chatDisplayContract.test.ts` và `verifiedFactLead.test.ts` có cùng các lỗi đã tái hiện trên mốc trước bản vá `0338441`. Bản mới chưa thử lại trên iPhone thật.
