# Gói công việc M2–M4 cho Agent · SmartWard AI

## Chỉ thị giao việc

Thực hiện trọn gói công việc dưới đây từ **feature/chat-scenario-certification tại d4590a9**. Làm tuần tự theo phụ thuộc, chủ động xử lý lỗi và chạy lại. Báo tiến độ tại các mốc để người giao theo dõi. Các mục cần duyệt có ghi rõ bên dưới. Trong lúc chờ duyệt, tiếp tục các phần độc lập và gom yêu cầu về một lần. Bàn giao một báo cáo tổng hợp cuối cùng cùng bằng chứng tái chạy được.

Đích đến là trợ lý công dân Web và Mobile hiểu tình huống, đưa đúng dữ kiện lên đầu, giải thích theo điều kiện có nguồn, hỏi đúng một dữ kiện còn thiếu, và ứng biến giọng “mình – bạn” phù hợp. Kết quả phải giữ quyền, quyết định và nguồn của luồng RAG hiện có.

## 1. Mốc gốc và phạm vi

- M1 đã chốt ở d6cd53a. M2-01 đã chốt ở 51f714d. Các tình huống ưu tiên về khai sinh, trích lục/kết hôn/khai tử, chủ trọ và chứng thực nằm trong chuỗi đến d4590a9. Giữ các ca đã nghiệm thu làm bộ hồi quy. Không coi những tình huống này là bằng chứng đã phủ đủ 40 thủ tục.
- Đường cơ sở backend để đối chiếu là develop@aafca68 trên cùng dữ liệu và cấu hình. Ghi rõ commit ứng viên, hash ảnh Docker, Flyway, embedding, cấu hình Gemini và trạng thái cờ. Đối chiếu thêm bản Web/Mobile d4590a9 cho thay đổi về trình bày. Nếu nguồn build khác checkout thì dùng mã/hash của bản thực chạy.
- Dùng nhánh/worktree riêng theo AGENTS.md. Giữ ngưỡng theo cấu hình, cặp dễ nhầm, RagScopeRouter, alias, truy xuất, quyền, ANSWER/CLARIFY/HITL/ABSTAIN và citation. Nội dung câu gửi giữ nguyên. Không ghép tình huống vào query, gửi thêm PII hoặc đổi dữ liệu đầu vào RAG làm lệch kết quả. So payload và quyết định ở các chuỗi nhiều lượt.
- Giữ lời chào/cảm ơn và nút thao tác đã có. Ngữ cảnh chỉ sống trong màn hình đang mở. Không huấn luyện trọng số, thêm lưu lịch sử xuyên phiên, migration, ghi API key, .docx, đọc/chạy real-holdout-30.json, merge hay push main. Giữ ngân sách 6 container tối đa 2048 MiB và cờ smartward.chat.llm-answer.enabled mặc định false.
- Để riêng HTRAP-30, thay đổi hàng đợi HITL, rewriter trước truy xuất và sửa mã catalog. Ghi trong báo cáo chỗ nào UI/câu hướng dẫn và catalog đang khác nhau, gồm TTHC-CT-01, TTHC-CT-02, TTHC-HT-13. Nếu một phần cần thay đổi phạm vi đã đóng băng thì giữ nó ở trạng thái chờ quyết định và tiếp tục phần khác.

## 2. Thứ tự chạy trong một lượt giao việc

1. Chốt bản gốc, kiểm kê 40 mục và lập tiêu chí từng ca. Chuẩn bị môi trường thử cô lập. Bắt đầu lập bộ câu đánh giá độc lập với DEV.
2. Làm M2-03 đồng thời với việc kiểm tra nguồn cho M2-04C/D. Tích hợp nối tiếp nếu cùng sửa chatContextFrame hoặc mã dựng câu trả lời.
3. Chạy M2-05 sau khi xong các nhóm và sửa lỗi phát hiện bằng bộ DEV. Chuẩn bị M3-01 với mock và cờ tắt từ khi hợp đồng dữ kiện đã ổn định.
4. Chạy M3-02 sau khi được duyệt môi trường và đã xác minh cách xử lý dữ liệu gửi ra ngoài. Trong lúc chờ có thể hoàn tất đo bản tắt cờ, kiểm thử lỗi mô phỏng, đóng gói và chuẩn bị M4.
5. M4-01 có thể chuẩn bị bản tất định trước. M4-02 dùng cùng mã build đã chốt. Đánh giá giọng Gemini dựa trên lượt thực sự dùng Gemini.

## 3. Việc phải làm và tiêu chí hoàn thành

### M2-03 · Dữ kiện đã xác minh lên đầu

- Rà VerifiedAnswerFacts và nơi render trên hai ứng dụng. Chỉ lấy dữ kiện từ tập chunk đã có sau lọc phạm vi, hiệu lực, ACL, địa bàn và phiên bản. Đúng resolvedProcedureCode. Không tải thêm chunk hoặc suy ra phí, nơi nộp, hồ sơ hay thời hạn từ một thủ tục tương tự.
- Nhận diện trường phí, thời hạn, giấy tờ và nơi nộp theo cụm từ có ranh giới. Giữ ngữ cảnh cho “còn phí?” khi có thủ tục. Khi chưa rõ thủ tục, dùng một câu làm rõ. Sau reset hoặc đổi chủ đề, câu nối tiếp không được bám thủ tục cũ.
- Render trường đã hỏi trước, rồi đến các phần còn lại và nguồn. Trường thiếu ghi “chưa xác minh”. Giữ phần xác nhận HITL và lời từ chối phân quyền theo hợp đồng. Nội dung hiển thị, giọng đọc và sao chép lấy cùng nội dung người dân thấy.
- Bàn giao bảng 8 câu đã thống nhất cho bốn loại dữ kiện, chạy trên hai ứng dụng. Có đối chứng Q04/Q11 thiếu hồ sơ và Q08 trộn thủ tục. Nếu không tìm được câu gốc tương ứng, ghi thiếu fixture và dùng ca mới được gắn nhãn thay thế.
- **Đạt khi** trường được hỏi nằm đầu, truy được nguồn, trường thiếu hiện chữ đúng và các ca phủ định/đổi chủ đề không đưa dữ kiện sai.

### M2-04C · Bảo trợ xã hội và Người có công · 6 mục theo catalog

- Xuất danh sách mã đang có. Làm ca “Bà mình có được hưởng trợ cấp hằng tháng không?” trước. Phân biệt trợ cấp hưu trí xã hội, trợ cấp xã hội hằng tháng và các diện khác nếu phù hợp phạm vi. Chỉ hỏi một dữ kiện làm thay đổi hướng dẫn. Ví dụ hỏi tuổi hoặc tình trạng đang hưởng lương hưu khi đây là điều kiện cần phân nhánh và chưa được cung cấp.
- Tạo hồ sơ nguồn theo mã gồm điều kiện, đối tượng, ngoại lệ, nơi tiếp nhận, biểu mẫu, thời hạn, mức hưởng, địa bàn, ngày hiệu lực và link chính thức. Xác minh văn bản sửa đổi và điều khoản chuyển tiếp tại thời điểm thực hiện. Nếu người dân hỏi khoản chưa có nguồn địa phương, hiển thị “chưa xác minh” và hướng dẫn nơi đối chiếu phù hợp.
- Dùng ngữ cảnh đã xác nhận, tránh hỏi lại tuổi hay diện đã nêu. Bổ sung ca tuổi sát ngưỡng, đang hưởng lương hưu, tình huống đủ tuổi nhưng thiếu điều kiện, hỏi mức hưởng tại hai địa bàn, đổi đối tượng giữa chừng và API từ chối.
- **Đạt khi** Web/Mobile cho cùng hướng xử lý với cùng dữ kiện, không khẳng định đủ điều kiện chỉ từ tuổi, và có bảng nguồn cùng kết quả từng lượt.

### M2-04D · Địa chính, Đất đai và Môi trường, Xây dựng · 5 mục theo catalog

- Kiểm kê theo mã. Với mỗi mục, liệt kê ý định, loại giấy tờ hoặc việc người dân cần làm, điều kiện phân biệt và nơi có thẩm quyền đã kiểm chứng. Phân biệt cấp mới, sửa thông tin, cung cấp thông tin và tình huống ngoài phạm vi khi phù hợp catalog. Khi nguồn chưa đủ, nêu phần còn thiếu và hỏi đúng một điều làm đổi hướng.
- Không áp dụng mặc định một nơi nộp, phí hoặc thời hạn cho mọi địa bàn. Thử câu giống tên một thủ tục nhưng hỏi việc khác, câu có nhiều nhu cầu, câu ngoài thẩm quyền và tình huống thay đổi địa bàn.
- **Đạt khi** có ma trận 40/40 mã, nhóm, nguồn, trạng thái xác minh, tình huống đã phủ và phần còn chờ. Đối với nhóm đã chốt trước đó, rà các khoảng trống trong ma trận. Bổ sung phạm vi có nguồn trong gói này và ghi riêng mục còn chờ xác minh. Không báo phủ 40/40 nội dung chỉ vì đã kiểm kê 40 mã.

### M2-05 · Hồi quy và đánh giá độc lập

- Dùng 112 câu của M0 gồm ground-truth 80 và hard-traps 32 đúng tệp/hash đã chốt. Ghi riêng HTRAP-30 có sẵn. Báo RAG-DIR-006 cache hit nội bộ và RAG-DIR-039 HTTP 422 với nguyên nhân/số lần, không loại khỏi báo cáo. Nếu chưa có DEV 40/DEV-2 16 độc lập, ghi chưa có. Không thay bằng bộ mới rồi dùng nhãn DEV cũ.
- Tách Redis và cache câu trả lời cho mỗi bản. Làm sạch cache thử trước mỗi lượt và ghi hit. So từng mã về quyết định, mã thủ tục, chunk, nguồn. Mục tiêu **0 thay đổi do lớp trình bày**. So thêm payload hội thoại nối tiếp có history, reset giữa yêu cầu đang chạy, đổi thủ tục và từ chối an toàn.
- Chuẩn bị ít nhất **80 ca mới**. Khóa câu và kỳ vọng trước khi chạy, có nhãn ca quan sát chính và đối chứng. Giữ tách biệt bộ chấm với ca dùng để sửa. Chấm đúng ý hoặc hỏi đúng điều cần làm rõ, đúng điều kiện, sai phạm vi, sai dữ kiện và nguồn. Báo tử/mẫu và Wilson 95%. Mục tiêu ≥90% quan sát, tỷ lệ câu hợp lệ bị đẩy nhầm không tăng, P0 qua toàn bộ ca đã thử, 0 dữ kiện bịa trong bộ đã chấm. Ghi rõ phạm vi suy luận từ mẫu.
- Chạy build/typecheck, Web Playwright offline + API cô lập, Mobile Vitest/typecheck và các suite backend liên quan. Khi chạm backend ở M3, chạy đầy đủ JUnit gồm Testcontainers nếu Docker sẵn. Ghi số chạy, đạt và bỏ qua. Các ca giữ lại gồm thời tiết, làm rõ thiếu thông tin, chào/cảm ơn, khẩn cấp và đối chứng hành chính, từ chối thống kê khách, payload cũ, HITL cache, TTS/sao chép, số năm và “còn phí?”.
- **Đạt khi** có CSV theo câu, tổng hợp sai khác, lệnh chạy lại, dữ liệu thử và lý do của mọi ca lỗi/bỏ qua.

### M3-01 · Gemini có kiểm soát

- Rà mã ChatAnswerLayer, VerifiedAnswerFacts và ChatPrivacy ở nhánh trước, xác minh phần nào đã thực sự tồn tại trong bản gốc. Chỉ đưa qua phần phù hợp. Lớp diễn đạt đặt sau quyết định, cờ mặc định false. Cờ tắt phải qua kiểm thử tương đương.
- Chế độ xã giao và tư vấn có căn cứ dùng prompt/schema riêng. Gemini chỉ được viết mở/kết ngắn hoặc xã giao. Khối giấy tờ, phí, thời hạn, nơi nộp, điều kiện, căn cứ, mã và nguồn lắp tất định. Khẩn cấp, phân quyền, thiếu dữ liệu, lời từ chối an toàn và lỗi dùng mẫu đã duyệt.
- Che CCCD, số điện thoại, họ tên có nhãn và hạn chế lịch sử gửi ngoài tối đa 4 lượt theo kế hoạch. Kiểm thử bằng dữ liệu giả ở payload gửi model, log, cache và response. Điểm gửi khác như rewriter phải được kiểm kê riêng. Nếu còn đường gửi dữ liệu gốc, báo chờ duyệt cho điểm đó và tiếp tục phần mock; không xác nhận an toàn toàn luồng.
- Bộ kiểm tra chặn sai schema, số/khoản tiền/mã TTHC/thời hạn không có trong dữ kiện kể cả dạng chữ, nguồn tự tạo, quy định hoặc lời khẳng định hành chính ngoài phạm vi. Sai thì bỏ phần sinh và dùng mẫu. Ghi answerOrigin/mode đúng nhánh thực tế. Không ghi nội dung định danh vào telemetry.
- **Đạt khi** cờ tắt giữ nguyên hành vi, toàn bộ ca tiêm lỗi đã định nghĩa bị chặn, và 429/503/timeout/mạng lỗi/thiếu khóa đều về mẫu minh bạch. Phân biệt test mock với Gemini thật.

### M3-02 · Độ trễ và chấm mù

- Đo ít nhất 30 câu trước/sau cùng máy, phiên bản dữ liệu, model, mức tải. Tách đơn luồng giãn nhịp dưới quota đã xác minh với đo tải. Ghi p50/p95 planner, RAG, lớp diễn đạt và tổng đến lúc UI hiện. Ghi cache hit, lạnh/ấm, lỗi, timeout, fallback, cỡ mẫu. Tính tỷ lệ bị chặn trên số đầu ra được kiểm tra, fallback trên tổng lượt và số lượt Gemini thật.
- Xuất 30 cặp CSV ngoài holdout, gồm xã giao, tư vấn có điều kiện, lỗi hệ thống và nối tiếp. Xáo A/B theo seed, lưu nhãn và mode riêng đến khi mở kết quả. Chấm đúng ý, đủ điều kiện, giọng phù hợp và câu hỏi tiếp hữu ích. Tách fallback khi phân tích Gemini.
- Chưa đổi timeout khi chưa có số. Sau đo đề xuất ngân sách backend và đệm UI theo p95, lỗi và quota; diễn giải cách UI báo “Đang tra cứu…”. Số đo thật chỉ chạy trên môi trường đã duyệt, khóa đọc từ biến môi trường.
- **Đạt khi** có lệnh chạy, CSV timing, CSV chấm mù, khóa nhãn riêng và các mục chưa thể đo. Không kết luận giọng tự nhiên hơn trước khi có điểm.

### M4-01 · Đóng gói và quay lui

- Dựng ảnh/JAR từ mã đã chốt, ghi hash, cấu hình an toàn và trạng thái 6 container. Kiểm tra health, RAM và luồng quyền công dân/cán bộ theo bàn, địa bàn và phiên hết hạn. Dùng môi trường thử. Ghi rõ bản Docker và bản Web/Mobile được dùng, để tránh so nhầm cổng 3000 với bản preview.
- Diễn tập tắt cờ và quay về ảnh trước. Sau quay lui chạy health và ca P0 mẫu. Thu dọn tài nguyên thử của lượt này. Dừng mở rộng khi có sai dữ kiện P0, rò thông tin, thay đổi quyết định nền hoặc vượt giới hạn RAM.
- **Đạt khi** có hướng dẫn tái dựng, lệnh rollback đã thử, bảng hash/trạng thái và log đã che, tổng giới hạn 6 container ≤2048 MiB.

### M4-02 · Thiết bị thật và duyệt giọng văn

- Dùng cùng bản chốt trên Web Docker và điện thoại thật. Kiểm tra mạng ổn định/chập chờn, hội thoại nối tiếp, reset, TTS và thao tác nguồn. Chạy ca P0, ghi thiết bị, phiên bản, kỳ vọng, kết quả và ảnh đã che.
- Khánh chấm 30 cặp. Nếu có người chấm thứ hai, chấm độc lập tối thiểu 10 cặp đã chọn trước. Báo thắng/hòa/thua, bất đồng và phân nhóm theo mode sau mở nhãn. Ghi rõ khi thiếu thiết bị, người chấm hoặc lượt Gemini thật.
- **Đạt khi** có biên bản lỗi còn lại và quyết định phát hành theo đúng bản đã thử. Các mục chưa đủ chứng cứ giữ trạng thái chưa nghiệm thu.

## 4. Yêu cầu người giao xác nhận một lần

Agent chỉ cần gom yêu cầu có liên quan vào một thông báo, kèm phần việc đã chạy được.

| Khi nào | Điều cần Khánh cung cấp hoặc duyệt | Phần có thể làm tiếp |
| --- | --- | --- |
| Trước lượt bật Gemini thật | Môi trường thử, model, khóa đã đặt qua biến môi trường và phạm vi bật thử | Mock, đo cờ tắt, build, test hồi quy, chuẩn bị CSV mù |
| M4 | Điện thoại/tài khoản thử và kết quả chấm mù | Báo cáo Web/Backend, diễn tập rollback, chuẩn bị dữ liệu đã che |
| Phát hiện thiếu nguồn hoặc cần đổi RAG/HITL/catalog | Nguồn áp dụng hoặc quyết định giao task riêng | Các mã đã xác minh, mẫu trung tính, đối chiếu hồi quy |

## 5. Báo cáo cuối

Giao một Markdown tổng hợp theo từng mã task, trạng thái **Đạt / Lỗi / Bị chặn / Chưa kiểm chứng**. Mỗi dòng có commit, môi trường, tệp bằng chứng, số chạy/đạt/bỏ qua và việc tồn. Đính kèm ma trận 40 mã, bảng nguồn, CSV hồi quy 112 câu, bộ chấm độc lập, CSV đo độ trễ, 30 cặp mù, bằng chứng rollback và số RAM nếu các phần đó đã chạy. Báo riêng **kết quả tự kiểm**, **kết quả ghi nhận từ Agent khác**, và **phần cần người dùng nghiệm thu**. Nêu rõ bản nào đủ điều kiện thử và các mục chưa đủ bằng chứng.
