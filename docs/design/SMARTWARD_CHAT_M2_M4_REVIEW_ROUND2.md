# Rà soát vòng 2 · SmartWard AI M2–M4

Ngày 14/12/2026 · Bản kiểm tra: 2f4f050, feature/chat-scenario-social-assistance · So với phiếu rà soát c69803b.

**Kết luận: chưa nghiệm thu M2–M4 và chưa bật Gemini thật.** Bản sửa đã đóng được các ca tái hiện cũ. Còn lỗi kiểm chứng dữ kiện, khác biệt về đường sinh citation khi bật cờ, và một lệnh tái chạy benchmark có thể xóa Redis lõi. M2 vẫn dưới mục tiêu chất lượng. Giao tất cả phần dưới trong một lượt.

## Bằng chứng mình đã chạy

| Hạng mục | Kết quả trên worktree 2f4f050 |
| --- | --- |
| Web Playwright ngoại tuyến | Dữ kiện đầu câu 7/7, Chứng thực 8/8, Địa chính/Xây dựng 3/3 chuỗi gồm 9 lượt. Ca phí giả cũ 999.000 đồng với nguồn tổng quan đã bị chặn. |
| Probe dữ kiện với fixture giả | Tái hiện 4 ca dữ kiện sai vẫn được đưa lên đầu và gắn nguồn. Xem R2-01. |
| Testcontainers từng bị skip | Chạy lại riêng QueryCacheRedisHeadroomTest và RealDatabaseAndRedisBootSmokeTest trên host. **4/4 đạt, 0 lỗi, 0 skipped**. Không cộng thành một lần chạy toàn suite. |
| CSV M1 → M3 cờ tắt | Chạy lại script so sánh trên hai tệp đã lưu, **0/112 khác biệt trên các cột được so**. Chưa chạy lại API 112 câu trong lượt này. Kết quả này không chứng minh tương đương khi bật cờ. |
| Đánh giá v2 | Báo cáo lưu **65/84** ở lượt khóa mù. Sau dùng lỗi v2 để sửa, **69/84 = 82,14%**, LIVE **62/77 = 80,52%**, P0 LIVE 7/7. Số sau sửa là tái kiểm, vẫn dưới mục tiêu 90%. |

Lệnh đã dùng cho hai lớp Backend từ thư mục backend với Temurin 21 và Maven 3.9.9 cài trên host:

~~~powershell
mvn -o '-DargLine=-Dapi.version=1.44' '-Dtest=QueryCacheRedisHeadroomTest,RealDatabaseAndRedisBootSmokeTest' test
~~~

## R2-01 · Chặn dữ kiện sai ở cả đầu và thân lời đáp

**Tái hiện ngay trên resolveVerifiedFactLead.** Payload cũ có ANSWER, cùng procedureCode, cùng chunkCode và citation có content. Dữ liệu giả dùng để kiểm giới hạn của bộ đối chiếu:

| Trường | Citation nói | Câu trả lời đầu vào | Kết quả sai đã thấy |
| --- | --- | --- | --- |
| FEE | Lệ phí: 1999 đồng | Lệ phí: 999 đồng | 999 đồng được gắn với nguồn |
| TIME | Thời hạn giải quyết: 3 ngày | Thời hạn giải quyết: 3 tháng | 3 tháng được gắn với nguồn |
| LOCATION | Nơi tiếp nhận: Công an Phường Rạch Giá | Nơi nộp: Công an Phường Long Xuyên | Long Xuyên được gắn với nguồn |
| DOCUMENTS | Hồ sơ: giấy khai sinh | Thành phần hồ sơ: Hộ chiếu và giấy khai sinh | Hộ chiếu được thêm và cả cụm vẫn có nguồn |

**Nguyên nhân.** Nhánh legacy kiểm chuỗi con số tiền, kiểm số mà bỏ đơn vị, chỉ cần một từ trùng cho giấy tờ và chỉ kiểm loại cơ quan cho nơi nộp. Nhánh structured cho qua mục thiếu procedureCode, và coi PROVINCIAL là tương thích không cần xác định tỉnh. Phần thân chủ yếu loại dòng khớp mẫu nhãn. Văn xuôi sai có thể còn bên dưới dòng “chưa xác minh”. Phía Java, hồ sơ ghép nhiều chunk nhưng gắn mã chunk đầu cho cả trường. Các chunk FEE_TIME được đưa nguyên khối vào cả trường phí và thời hạn. [verifiedFactLead.ts](../../shared/verifiedFactLead.ts#L185) · [VerifiedAnswerFacts.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/VerifiedAnswerFacts.java#L98)

**Sửa.** Ưu tiên giá trị cấu trúc từ nguồn thực tế, có mã thủ tục và phạm vi áp dụng. Với payload cũ, lấy trực tiếp giá trị đã chuẩn hóa từ đúng trường trong nguồn hoặc hiển thị “chưa xác minh”. Đối chiếu số tiền hoàn chỉnh cùng điều kiện, số và đơn vị thời gian, cơ quan kèm địa bàn, từng giấy tờ bắt buộc. Không gắn một nguồn cho nội dung ghép từ nhiều nguồn. Tách vị trí nhận hồ sơ khỏi cơ quan có thẩm quyền quyết định. Chặn chính phần văn xuôi mâu thuẫn với giá trị đã xác minh. Giữ nguồn gốc và kết quả truy xuất RAG.

**Đạt khi.** Bốn probe trên đều dùng dữ kiện đúng nguồn hoặc “chưa xác minh” và phần thân/TTS/sao chép không giữ giá trị sai. Thêm test trường hợp nguồn nói “khi cần xác minh”, khoản phí khác kênh nộp, sai tỉnh, thiếu mã thủ tục, nguồn FEE_TIME có hai trường, và hai chunk hồ sơ độc lập. Kiểm lại trên Web và Mobile.

## R2-02 · Giữ citation và mã thủ tục khi bật cờ

**Bằng chứng mã.** Trong RagQueryService, cờ OFF hậu kiểm citation từ bản nháp cũ; cờ ON tạo bản nháp tất định khác rồi hậu kiểm và dùng kết quả đó để chốt resolvedProcCode. Bản nháp chọn tập hoặc thứ tự citation khác có thể đổi mã thủ tục, gợi ý và form. Chưa tái hiện sai biệt live vì cờ chưa được duyệt. [RagQueryService.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L332) · [RagPromptAndCitationHelper.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagPromptAndCitationHelper.java#L339)

**Sửa.** Chốt quyết định, mã thủ tục, citation, form và nút từ luồng nền trước khi diễn đạt. Cờ chỉ điều khiển lời mở/kết và metadata. Nếu giữ đường sinh cũ sẽ làm tăng chi phí, đo phần tăng trong môi trường đã duyệt. Mọi thay đổi để tách bỏ đường cũ mà làm đổi nguồn hoặc mã cần duyệt riêng. Cache theo chế độ cần test lại OFF→ON→OFF và không làm phát sinh thêm ghi HITL do cache bị chia ở các nhánh ngoài lớp diễn đạt.

**Đạt khi.** Có test với nhiều chunk/hai thủ tục, bản nháp cũ và mẫu nhắc mã khác nhau. Cả ON/OFF giữ đúng decision, procedureCode, source IDs, supportedFormType và quyền. Có lượt thử cô lập xác nhận số call thật và trạng thái cache trước khi nghiệm thu M3-02.

## R2-03 · Sửa hướng dẫn benchmark đang trỏ vào Redis lõi

**Mức ưu tiên ngay.** Script và JSON hướng dẫn dùng tên Redis lõi smartward-redis với FLUSHALL, dù API được mô tả là cụm thử 18094. Nếu chạy được lệnh, nó xóa dữ liệu trên toàn bộ DB của Redis mục tiêu. Lượt rà soát này không chạy lệnh đó và chưa xác minh người trước đã dùng lệnh nào. [Script timing](../../frontend/scripts/run_verify02_latency_and_blind.mjs#L246) · [Metadata timing](../testing/evidence/verify02_latency_summary.json#L6)

**Sửa và kiểm chứng.** Dùng Redis tạo riêng cho benchmark, gắn nhãn hoặc manifest định danh project/instance. Kiểm tra API ứng viên thực sự nối Redis đó. Hủy thao tác nếu mục tiêu không đúng môi trường thử. Ưu tiên dựng Redis rỗng rồi hủy đúng tài nguyên của lượt đo. Xóa hướng dẫn nguy hiểm khỏi script và metadata, không in mật khẩu. Đính kèm log môi trường, cách đưa cache về trạng thái cold và chứng minh Redis lõi không bị đụng. Nếu chỉ truy được số đo cũ, giữ số đó với ghi chú về giới hạn tái chạy.

## R2-04 · Đóng ngữ nghĩa guardrail và dữ liệu gửi ngoài

Client Gemini riêng, schema chặt và các ca lỗi mô phỏng là tiến triển. Bộ lọc vẫn chỉ bao phủ một danh sách mẫu câu. Chẳng hạn lời dẫn “Bạn được nộp hồ sơ ở bất kỳ phường nào” không có số, URL hay cụm bị chặn. Schema hợp lệ không xác minh được câu đó. Dùng mẫu đã duyệt hoặc giới hạn đầu ra model vào lựa chọn lời dẫn đã duyệt cho tư vấn pháp lý. Thử câu phủ định và khẳng định về thẩm quyền, miễn nghĩa vụ, thời hạn viết chữ và số đúng nhưng sai ngữ cảnh. [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java#L73)

Planner và đường sinh cũ vẫn có điểm chuyển câu gốc/effectiveQuery đến client model. Trước bất kỳ lượt online nào, dùng test với định danh giả để xác minh toàn bộ đường gửi. Không gửi dữ liệu thật từ log, HITL, DB hoặc history. Đường cần thay đổi ngoài phạm vi giữ riêng để duyệt, hoặc dùng môi trường thử cô lập chỉ với dữ liệu giả và cấu hình chứng minh client nào được gọi. Giữ khóa trong biến môi trường. [Planner](../../backend/src/main/java/vn/edu/uth/smartward/agent/CivicSupervisorAgent.java#L523) · [Sinh RAG cũ](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L869)

## R2-05 · Bằng chứng đánh giá, Gemini thật và nghiệm thu

- **M2-05:** giữ nguyên v1/v2 và hash. Bóc 15 ca chưa đạt sau sửa thành 5 ca CLARIFY từ RAG đóng băng và 10 ca diễn đạt/tình huống theo báo cáo. Kiểm tra lý do từng ca, sửa tổng quát phía trình bày. Nếu muốn sửa router thì giao khác. Khóa bộ v3 ít nhất 80 ca mới trước khi chạy, kiểm Web/Mobile và tách LIVE/MOCK. Mục tiêu quan sát ≥90%, báo Wilson, P0 và FALSE_OOS với mẫu số. Ghi tỷ lệ theo lượt đúng tên chỉ số. Không dùng 91/91 lượt HTTP/payload như bằng chứng 91/91 câu trả lời đúng.
- **Hồi quy 112:** CSV mới có mã chunk và căn cứ, giữ kết quả 0/112 M1→M3 cờ tắt. Metadata ghi bản M1 52aef54 và bản M3 165bc28. Bổ sung đường cơ sở develop@aafca68 cùng endpoint, payload, dữ liệu và cờ, hoặc báo giới hạn khi chưa chạy được. Giữ RAG-DIR-006, RAG-DIR-039 tách 422 của rag/ask với 200 ABSTAIN của agent/chat, và HTRAP-30. Bổ sung so kết quả truy xuất nếu có trace. Không gộp kết quả API với kết quả trên thiết bị.
- **M3-02:** phiếu 30 cặp còn placeholder phía Flag-ON. Tách phiếu nháp khỏi phiếu chấm thật. Sau duyệt chạy cùng câu, bản dữ liệu và điều kiện giữa hai chế độ. Đo riêng planner, RAG, diễn đạt và từ lúc gửi tới UI hiển thị. Trường clientTotalMs của runner HTTP hiện không phải thời gian đến UI. Ghi số lần gọi provider, lỗi, retry, timeout và số thực sự sinh lời. Chỉ thống kê giọng sau chấm mù, tách fallback. Ghi cache và giãn nhịp theo quota đã xác minh.
- **M4:** cập nhật 4 ca Testcontainers từ “bị chặn” sang “đạt khi chạy riêng trên host” tại mốc này. Sau khi có commit sửa cuối, chạy lại đầy đủ các kiểm thử liên quan. Giữ bằng chứng RBAC/rollback từ báo cáo trước và gắn hash bản đã chạy. Nghiệm thu điện thoại thật, mạng chậm, nguồn, đọc, sao chép và reset. Lịch thiết bị và điểm chấm 30 cặp vẫn cần Khánh.
- **Nội dung đã cải thiện:** giữ ca cũ về khai tử nhầm, hộ gia đình được miễn thông báo khởi công và hai ngoại lệ trợ cấp. Trong lần rà tiếp pháp lý, đối chiếu nhóm chủ đầu tư khác với ngoại lệ áp dụng từng loại công trình theo khoản 3 Điều 43. Không dùng “mọi tổ chức phải thông báo” chung cho mọi trường hợp miễn phép. Đối chiếu mã DC/XD/MT, BT-05 và mức địa phương còn thiếu trước khi khẳng định. [Văn bản hợp nhất 146/VBHN-VPQH](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/10/146-vbhn-vpqh.signed.pdf#page=26)

## Giao Agent một lần

Xử lý **R2-03 trước khi phát lại bất kỳ benchmark nào**, rồi R2-01 và R2-02. Có thể làm phần mock R2-04 và chuẩn bị bộ mới song song. Sau sửa, chạy R2-05 đến phần có thể nghiệm thu và gom một lần các quyết định còn cần Khánh về môi trường thử Gemini, lịch điện thoại và phiếu chấm. Giữ cờ mặc định tắt, không dùng holdout, không merge/push. Catalog, thay đổi ghi HITL và HTRAP-30 tiếp tục là việc riêng. Báo theo mã mục với commit, lệnh, số đạt/bỏ qua, link minh chứng, phần chưa kiểm chứng và trạng thái thật.
