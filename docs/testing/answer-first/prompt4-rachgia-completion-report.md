# Prompt 4 — Báo cáo bàn giao Rạch Giá

## 1. Mốc và phạm vi

- Nhánh bàn giao `feature/prompt4-rachgia-completion` tách từ `develop@c67ef7c`. Các thay đổi ứng dụng F–I ở `db984f1`. Các bản A–E được cherry-pick vào `10e17b6`, `f9c5842`, `3dbfb72`, `92838f2`, `5b0d2e5`.
- Bản dùng để kiểm thử Maven và chạy AI nội bộ là JAR SHA-256 `543B574347269576E4EC0745E35C5BA147C31F018021B72C87BC13A187F8DB75`. Flyway đã khởi tạo schema đến V45 trên cơ sở dữ liệu thử. Thay đổi giữ ở commit cục bộ, chưa merge/push, chưa cài lên stack lõi.
- Phạm vi gồm hồ sơ và phản ánh tại Rạch Giá, danh bạ thí điểm một đầu mối mỗi nhóm. Thiết bị thật, OCR nội bộ mới, ký số, thanh toán, tích hợp cơ sở dữ liệu quốc gia và vận hành toàn tỉnh ở ngoài đợt này.

## 2. Kết quả theo từng mục

| Mục | Kết quả triển khai | Điểm cần lưu ý |
| --- | --- | --- |
| A–B · HITL | Giới hạn địa bàn và bàn nghiệp vụ, hiển thị tách chờ duyệt/đã duyệt, không duyệt lại bản đã chốt, ghi audit, kiểm thử Redis và PostgreSQL cô lập. | Các bản ghi cũ thiếu địa bàn rõ ràng không nằm trong hàng đợi địa bàn sau V43. |
| C · Dữ kiện | Bảng đối chiếu 26 ô còn mở và câu hỏi bàn giao cán bộ. | 18 SOURCE_VERIFIED, 26 PENDING, 0 OFFICER_APPROVED. Rà soát nguồn không phải quyết định phê duyệt của cơ quan. |
| D · RAG | Bản vá HTRAP-30 và giữ ngữ cảnh khai tử khi hỏi tiếp được đưa vào nhánh bàn giao. | Bằng chứng 112 câu trước đó thuộc nhánh HTRAP-30 riêng. API trực tiếp còn giới hạn ở chuỗi bảo trợ và ngắt chủ đề bằng thời tiết như báo cáo A–E. |
| F · Hồ sơ | Đọc lại ảnh/PDF còn lưu qua đường có xác thực và đối chiếu hồ sơ, bàn, địa bàn. Mỗi lần mở ghi audit, phản hồi no-store. Mã xem một lần cũ vẫn đi theo vòng đời cũ. V44 lưu nháp theo hồ sơ và cán bộ, có phiên bản tránh ghi đè. | Lưu ghi chú và tệp/trang đính kèm cuối. Với PDF nhiều trang mở trong trình xem trình duyệt, vị trí bên trong PDF chưa được khôi phục. Bài thử mở lại dùng ảnh tổng hợp. |
| G · AI nội bộ | `SMARTWARD_AI_LOCAL_ONLY=true` chặn Gemini cho planner, tạo đáp án và diễn đạt, giữ PhoBERT xử lý embedding. OCR ảnh ở máy chủ trả UNAVAILABLE trong chế độ này. Tiền kiểm dữ liệu nhập tay vẫn hoạt động. | Hồ sơ thực tế và stack lõi chưa bật chế độ này. Lượt smoke đã kiểm tra chatbot công dân và bốn điểm vào tiền kiểm trên mạng chặn egress. Chưa kiểm chứng trợ lý thống kê với phiên cán bộ qua cùng stack đó. |
| H · Giao diện | Dải tên dùng “Bàn cán bộ”. Khung “Trợ lý AI” rút gọn tiêu đề, nhãn gợi ý, tái sử dụng thẻ thống kê và bỏ phần lặp lại. | Playwright kiểm desktop và chiều rộng 390 px ở luồng cán bộ dữ liệu thử. |
| I · Danh bạ | V45 có bản nháp, bản công bố, lịch sử và quyền theo địa bàn. UBND Rạch Giá có thể quản lý các nhóm y tế, công an, PCCC/cứu nạn qua tài khoản bàn sự cố được phân công. Web/Mobile và chatbot đọc bản công bố. | Chưa công bố số thật. Khi không lấy được danh bạ thí điểm, Web/Mobile giữ đầu số toàn quốc và báo thiếu danh bạ địa phương. Không lưu bản công bố địa phương ngoại tuyến để tránh hiện lại số đã rút. |

## 3. Kiểm thử đã xác nhận

- **Backend 104/104, 0 lỗi, 0 bỏ qua** trên 10 suite qua Maven Docker, gồm Testcontainers PostgreSQL/Redis, HITL, Vault, RAG, hồ sơ và kiểm tra riêng tư. Ca tích hợp danh bạ xác nhận nháp → công bố → chatbot đọc → rút công bố. Ca nháp xác nhận dữ liệu riêng theo cán bộ, 409 khi phiên bản cũ và không đổi trạng thái hồ sơ. Suite hồ sơ chạy nộp khai sinh → yêu cầu bổ sung → gửi bổ sung → tiếp nhận trên DB cô lập, dùng fixture Long Xuyên. Không dùng làm bằng chứng một lượt UI đầu cuối tại Rạch Giá.
- **Web 13/13 nhóm hồi quy**, build đạt. Dossier integrity 44/44. Playwright 5 ca HITL và một luồng cán bộ gồm mở cùng ảnh 3 lần, lưu nháp và khôi phục sau reload. API của Playwright được mô phỏng để kiểm giao diện; phân quyền và lưu dữ liệu được kiểm riêng qua Backend.
- **Mobile 210/210 trên 34 tệp**, typecheck đạt. Đồng bộ catalog 40/40 và kiểm vòng import 0.
- **Smoke AI nội bộ** chạy trong container qua mạng Docker `Internal=true`. Kiểm health model `bkai_pho_bert_ft_v1` READY, POST hỏi đáp, 4 nhóm tiền kiểm nhập liệu trả phản hồi, OCR ảnh thử trả UNAVAILABLE, danh bạ thí điểm rỗng khi chưa có bản công bố.
- **Kiểm thử so sánh trước đó** ở [báo cáo A–E](prompt4-final-report.md) và [bằng chứng HTRAP-30](prompt4-htrap30-parity-112.json). Nhánh HTRAP-30 giữ hành vi 110/112, khớp kỳ vọng của bộ câu 82/112. Kết quả này không đại diện cho toàn bộ nhánh bàn giao.

## 4. Rà soát và bàn giao dữ liệu

- [26 ô đang chờ xác nhận](prompt4-fact-audit-26-open-cells.csv) và [câu hỏi dành cho cán bộ](prompt4-officer-handover-questions.md).
- Danh bạ thí điểm còn trống. Dữ kiện cần có trước khi công bố gồm tên đầu mối phục vụ, số liên hệ công khai, trang nguồn nhà nước, ngày đối chiếu. Người dân thấy nguồn, tên UBND cập nhật và ngày công bố. Định danh người thao tác thuộc lịch sử nội bộ.
- Tài liệu mở lại giữ thời hạn lưu đang có và giữ watermark có sẵn của tệp. Trường hợp tệp đã hết thời hạn, cán bộ nhận thông báo để xử lý theo luồng hồ sơ.

## 5. Việc còn mở và lệnh chạy lại

- Lượt chạy lại 112 câu trên nhánh bàn giao, bộ hồi quy riêng về phản ánh và lượt smoke chạy lại qua harness cuối chưa thu được kết quả. Docker Desktop/WSL mất phản hồi khi các stack tạm chồng thời gian chạy. Mình đã khởi động lại Docker Desktop và xác nhận Web local trả HTTP 200, Backend UP, RAG READY, cả sáu container SmartWard khỏe. Đã xác nhận không còn container hoặc mạng benchmark. PostgreSQL lõi vẫn ở V42 với 78 HITL đã duyệt, 0 đang chờ. Docker còn chạy dịch vụ của dự án khác và bộ nhớ khả dụng chỉ còn khoảng 113 MiB trong lần kiểm cuối. Chưa nghiệm thu trọn hai luồng demo trên UI tại Rạch Giá.
- Chạy lại khi Docker đủ bộ nhớ để dựng thêm một stack. Chạy từng stack một và so sánh 112 câu với nền có cùng seed, Redis riêng.
- Web: `npm run build`, `node scripts/test_hitl_lifecycle_e2e.mjs`, `npm run test:dossier`. Mobile: `npm run typecheck`, `npm test -- --no-file-parallelism`.
- Trên Docker Desktop, Testcontainers trong Maven container dùng `DOCKER_API_VERSION=1.44`, `JAVA_TOOL_OPTIONS=-Dapi.version=1.44` và `TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal`. Dùng JAR từ commit bàn giao, gọi `frontend/scripts/run_r2_isolated_bench_env.ps1` với `-LocalOnly` và command `node frontend/scripts/test_prompt4_local_ai.mjs`. Với hồi quy 112 câu, dùng harness chế độ thường, cờ LLM tắt, chạy `frontend/scripts/run_m2_05_regression_112.mjs`.
