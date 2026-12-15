# Rà soát sau bản sửa vòng 2 · SmartWard AI

Ngày 14/12/2026 · Bản kiểm tra **8f42cd9** tại feature/chat-scenario-social-assistance. Tài liệu này ghi các việc còn lại để giao Agent một lần.

## Kết quả xác minh

| Mục | Kết quả |
| --- | --- |
| R2-01 và nhóm tình huống | Chạy lại Playwright ngoại tuyến trên dist có sẵn. Dữ kiện 8/8, chứng thực 8/8, đất đai/xây dựng 3/3 chuỗi gồm 9 lượt. Ca giá sai, sai đơn vị thời gian và sai địa bàn có đối chứng đạt. |
| R2-02 | Qua đọc mã, ứng viên, citation, mã thủ tục và form đã được xác định trước lớp diễn đạt. Chạy lại so sánh hai CSV lưu sẵn, 0/112 khác biệt trên các cột script kiểm. Chưa chạy lại API 112 câu hoặc cờ bật thật. |
| R2-03 | Đã bỏ thao tác xóa Redis lõi khỏi đường chạy mới. Chỉ xác nhận cách ly Redis theo mã nguồn. PostgreSQL và cơ chế đóng môi trường còn việc bên dưới. |
| R2-04 | Đường chọn preset và test che PII có tiến triển. Vẫn cần đóng đường nhận lời dẫn tự do và kiểm chứng môi trường thực sự chỉ cho client tạo lời gọi ra ngoài. |
| M2-05 | Hash v3 khớp. Lượt đóng băng ghi 75/84 (89,29%), LIVE 71/77 (92,21%), MOCK 4/7. Chỉ số tổng chưa đạt 90%. |
| M3-02 và M4 | Timing cờ tắt, RBAC và test báo từ Agent. Phiếu A/B thật, test điện thoại và chấm mù còn mở. |

746/746 JUnit, 179/179 Mobile, kết quả Live Docker và RAM là số từ báo cáo Agent. Lượt này chưa chạy lại các phần đó. Không dùng báo cáo đã qua trên bộ unit để thay cho kết quả v3 hoặc chấm thật. Worktree có .m2-cache và tài liệu đang untracked, giữ ngoài commit mã và không xóa dữ liệu người khác.

## A · Cách ly toàn bộ lượt chạy trước khi bật Gemini

**Bằng chứng.** Harness hiện tạo Redis mới nhưng chạy API trên mạng nội bộ của cụm lõi và sao chép biến môi trường của smartward-backend. Nó thay Redis, profile, rate limit và cờ diễn đạt. DB_HOST, DB_NAME và SIDECAR_URL vẫn được giữ. Docker lõi hiện khai báo DB_HOST=postgres, DB_NAME=smartward_db. Profile dev dùng hai biến này để nối database. Seeder có đường ghi dữ liệu và probe HITL có thể ghi vào DB. Đây là nguy cơ từ mã và wiring, chưa xác minh lần trước đã ghi gì vào DB lõi. DBSIZE trước/sau bằng nhau chỉ là số lượng key Redis. [Harness](../../frontend/scripts/run_r2_isolated_bench_env.ps1) · [Cấu hình dev](../../backend/src/main/resources/application-dev.yml) · [Seeder](../../backend/src/main/java/vn/edu/uth/smartward/rag/ProcedureDataSeeder.java)

**Việc cần làm.**

1. Dùng mạng thử riêng, PostgreSQL/Redis riêng cho run ID và bộ seed tổng hợp đã kiểm version. Tách kho đối tượng, cache, hàng đợi và điểm gửi thông báo nếu API thử có thể chạm các thành phần đó. Chỉ dùng sidecar đã định danh và xác minh là an toàn để chia sẻ, hoặc dựng riêng. Khai báo biến thử bằng danh sách cho phép, không sao chép hàng loạt biến/khóa từ container lõi. Key Gemini riêng đọc từ biến phiên khi được duyệt. Giữ cờ planner tắt rõ ràng và chứng minh client chính cho RAG cũ chạy cục bộ. Backend thử lắng nghe loopback.
2. Dùng tên duy nhất cho cả API, DB, Redis. Kiểm tra nhãn project và cùng run ID của mục tiêu, URL cổng thực sự trỏ vào API thử, biến datasource/Redis hiệu dụng và trạng thái readiness trước khi gửi query. Với riêng script timing, guard hiện kiểm container và Redis nhưng URL request lấy riêng từ biến môi trường. Cần buộc cả hai thuộc cùng instance. Không dựa vào tên container hoặc DBSIZE để kết luận cô lập.
3. Chỉ dọn tài nguyên của đúng run. Bỏ thao tác dọn API theo tên cố định trước khi chạy. Bảo đảm nhánh lỗi và nhánh thiếu command đều có kết quả rõ ràng, tránh sót tài nguyên. Giữ bản thử OFF/ON dùng dữ liệu và điều kiện tương đương. Không chạy lại bộ benchmark cũ trên hạ tầng lõi để lấy bằng chứng mới.

**Đạt khi** test từ chối nếu API dùng PostgreSQL lõi, Redis lõi, nhãn khác run hoặc URL trỏ cổng khác. Probe READY và báo cáo ghi hash JAR, danh tính container đúng run, DB/Redis thử, profile, trạng thái cờ và kết quả dọn an toàn. Không in khóa. R2-03 được ghi “đạt phần Redis” cho đến khi kiểm chứng xong phần DB và API.

## B · Chốt chính sách diễn đạt và runner A/B thật

**Bằng chứng.** Prompt tư vấn yêu cầu openingId/closingId trong danh sách duyệt, nhưng parser vẫn nhận schema opening/closing tự do và lọc bằng regex. Câu khẳng định chưa nằm trong mẫu lọc vẫn có thể lọt. Chưa chạy Gemini thật. Runner timing hiện vẫn sinh nhãn FLAG_OFF và placeholder cố định. Truyền cờ bật vào harness chưa tạo ra một phép A/B đúng nghĩa. [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java#L166) · [Runner timing](../../frontend/scripts/run_verify02_latency_and_blind.mjs#L305)

**Việc cần làm.**

1. Tư vấn có căn cứ chỉ nhận mã lời mở/kết hợp lệ, hoặc dùng mẫu tất định đã duyệt. Từ chối text tự do, key lạ, ID lạ, key lặp và kiểu sai. Thử một câu nghiệp vụ không có số hoặc cụm bị chặn, ví dụ “Hồ sơ chuyển sang Phòng Tài nguyên”. Với xã giao, kiểm thử rằng phần này chỉ xử lý đúng nhóm câu được phép và không ghi đè từ chối của backend. Xác minh lời chào/cảm ơn viết sẵn. Phân biệt preset do Gemini chọn với lời do Gemini tự viết trong báo cáo.
2. Dùng canary tổng hợp để kiểm tra request gửi ra ngoài, log, lỗi và cache. Với planner và sinh cũ còn đường gửi dữ liệu thô, giữ việc sửa riêng. Phép thử này chỉ được chạy khi đã chứng minh hai đường cũ dùng cấu hình cục bộ, planner tắt, client tạo lời đã che dữ liệu và DB chỉ có dữ liệu thử. Kiểm thử Flag-OFF→ON→OFF cùng nguồn và khóa cache để không đổi decision, mã thủ tục, citation, nút thao tác hay ghi HITL.
3. Thêm runner hai chế độ hoặc hai lượt có metadata rõ. Đo cùng câu, bản dữ liệu, model và điều kiện, giữ cache cùng trạng thái. Giãn nhịp lời gọi thật theo quota đã xác minh, không bê 500 ms từ lượt cờ tắt sang. Ghi số request provider, lỗi, retry, timeout, số lần chọn preset/sinh thật, số bị chặn, fallback, p50/p95 các chặng và UI. Giới hạn lời gọi theo ngân sách còn lại, kiểm tra giới hạn thời gian riêng của client tạo lời khi ngân sách gần hết. Giữ timeout hiện tại trước khi có số đủ.
4. Khi được duyệt môi trường, điền nguyên văn đủ 30 cặp, lưu key/seed/mode riêng và đo chỉ số vận hành. Gửi phiếu mù sau khi cả hai vế có dữ liệu thật hoặc ghi rõ cặp không dùng được. Chưa có điểm chấm thì giữ trạng thái chưa nghiệm thu giọng văn.

**Đạt khi** test mock đi qua đường hợp lệ và các lỗi trên, có chứng cứ data/guard/citation ở cùng API, rồi mới bật thử trên môi trường được duyệt. 30 cặp có nhãn giấu và truy được mode thực tế. Báo cáo số liệu với mẫu số và điều kiện đo.

## C · Phân biệt kết quả đánh giá và sửa các ca còn mở

- Giữ nguyên hash và kết quả v3. 75/84 là số chính thức. 76/84 là tính toán giả định nếu xử lý cách chấm V3-67, chưa phải kết quả từ bộ chấm đã cập nhật. Sửa runner để kiểm giá trị tiền đầy đủ, tránh match “999 đồng” bên trong “1999 đồng”. Kiểm thêm điều kiện và số đơn vị bị phủ định. Lưu score đã chuẩn hóa dưới tên mới với diff và lý do. Không ghi đè v3.
- “Không trùng chữ” chưa chứng minh một tập tình huống độc lập. Ví dụ V3-01–05 và V2-01–05 dùng cùng dạng khó và gần cùng đường phân nhánh. Có thể dùng chúng để đo khả năng hiểu cách diễn đạt khác. Với lượt nghiệm thu tiếp, chọn phiên bản đóng băng trước khi chạy, giữ test mới ngoài tập đã dùng để vá, lấy thêm tình huống khác nhau theo chủ thể/điều kiện/địa bàn, ghi người tạo và kỳ vọng. Báo LIVE/MOCK riêng, tỷ lệ tổng, Wilson 95% và lỗi theo nhóm. Đối chiếu đúng chỉ số 90% tổng trong kế hoạch hoặc xin chốt trước nếu muốn dùng chỉ số LIVE riêng. [Spec v3](../testing/evidence/m2_05_independent_eval_v3_84_spec.json) · [Kết quả v3](../testing/evidence/verify01_independent_eval_v3_84_summary.json)
- Rà ba ca còn mở bằng quy tắc tổng quát và đối chứng. V3-09 cần nhận “kết hôn hồi 2009” là năm đăng ký khi khớp ngữ cảnh, rồi hỏi còn sống nếu đã biết mất cả bản chính và sổ. V3-13 hỏi khai tử gần một tháng và lệ phí, hướng dẫn đúng hạn/ngoài diện miễn theo địa bàn. V3-63 hỏi giấy phép và nơi nộp trong khu có quy chế kiến trúc, giữ tình huống và chỉ nêu thẩm quyền đã xác minh. Bảo toàn RAG và nguồn. Câu nào thiếu căn cứ địa phương ghi chưa xác minh. Rà lại cả các ca đã vá sau v3 trên build cuối, tách khỏi điểm mù.
- Kết quả parity hiện là M1→R2 cờ tắt. Lưu rõ giới hạn khi chưa có lượt develop→ứng viên cùng endpoint và dữ liệu. Script kiểm status, decision, mã thủ tục, citation và origin, nhưng chưa có cột reason trong checkCols. Nếu báo cáo “reason như nhau”, thêm reason vào so sánh hoặc chỉ nói đúng phạm vi cột. Giữ RAG-DIR-006, RAG-DIR-039 và HTRAP-30 trong đối chứng. [Script so sánh](../../frontend/scripts/compare_112_parity.mjs)

## D · Đóng nghiệm thu

- Sau các bản vá, chạy Web/Mobile unit và E2E, JUnit cùng Testcontainers trên đúng commit. Chạy benchmark mới sau khi A đạt. Báo tách kết quả mock, live, máy thật và số Agent trước cung cấp.
- Khánh duyệt môi trường Gemini riêng. Agent chỉ cần gom lần duyệt này cùng lịch điện thoại và phiếu chấm. Trong lúc chờ có thể hoàn tất A, B phần mock và C. Nghiệm thu M4 dùng cùng bản build Web/Mobile, ca nối tiếp, reset giữa request, TTS, sao chép, nguồn, mạng chập chờn và quyền đúng bàn/phường. Ghi tổng giới hạn RAM và RAM thực của sáu container.
- Giữ cờ mặc định tắt. Giữ nguyên catalog, HTRAP-30, hàng đợi HITL và các điểm trước quyết định trong gói sửa này. Không sử dụng real-holdout-30.json, không ghi khóa, không merge/push. Bàn giao một báo cáo theo A/B/C/D với commit, lệnh, số đạt/bỏ qua và link. Chỉ chốt mục có bằng chứng đúng bản chạy.
