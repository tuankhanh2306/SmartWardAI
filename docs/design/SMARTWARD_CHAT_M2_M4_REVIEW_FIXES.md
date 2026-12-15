# Phiếu rà soát và gói việc sửa SmartWard AI sau M2–M4

Ngày 14/12/2026 · Mốc kiểm tra **c69803b** · Nhánh **feature/chat-scenario-social-assistance**

**Trạng thái đề nghị: chưa nghiệm thu gói M2–M4.** Chuyển cả phiếu này cho một Agent để xử lý trong một lượt giao việc. Thứ tự ưu tiên là sửa lời đáp sai hoặc thiếu căn cứ, chuẩn hóa bằng chứng, rồi chạy các phần Gemini và thiết bị thật đã được duyệt.

## 1. Kết quả rà soát độc lập

- Xác nhận worktree ở chuỗi commit đến c69803b. Tệp giao việc cũ đang untracked, cần giữ nguyên. SHA-256 của ground-truth, hard-traps và đặc tả 84 ca khớp các giá trị trong báo cáo. CSV có **60 ca đạt, 24 ca không đạt**.
- Chạy lại Playwright M2-03 ngoại tuyến **6/6 đạt**. Probe riêng với lời đáp giả và citation đúng mã nhưng không chứa mức phí cho thấy UI vẫn đưa **999.000 đồng** lên đầu và gắn nguồn. Tái hiện cả EVAL-28 lẫn EVAL-29 vào khai tử với câu gửi giữ nguyên. Probe dùng dữ liệu giả và module cục bộ.
- Hai CSV 112 câu trong worktree trùng nhau trên các cột HTTP, quyết định, mã thủ tục, mã thủ tục từ citation và nguồn tạo lời. So sánh này chưa kiểm được mã chunk, nguồn điều khoản hay kết quả truy xuất. Chưa xác minh được JAR nguồn của từng CSV từ chính nội dung tệp.
- Số JUnit, Mobile, Live Docker, RAM và thời gian quay lui trong báo cáo là kết quả do Agent trước cung cấp. Lượt rà soát này chưa chạy lại các phần đó, chưa bật Gemini và không sửa mã sản phẩm.

## 2. Sửa trước khi chốt M2

### FIX-01 · Dữ kiện đầu câu phải có nguồn cấp trường

**Bằng chứng.** [verifiedFactLead.ts, hàm resolveVerifiedFactLead](../../shared/verifiedFactLead.ts#L152) lấy giá trị từ answer hoặc displayText rồi gắn nguồn chỉ dựa vào mã thủ tục. Citation đúng thủ tục vẫn có thể nói về một trường khác. Thiếu citation vẫn có thể đưa số tiền lên đầu. Hàm lọc theo dòng cũng giữ dòng có cả mã đúng lẫn mã sai và trả lại toàn bộ text khi lọc rỗng. Backend M3 [VerifiedAnswerFacts.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/VerifiedAnswerFacts.java#L22) còn lấy giấy tờ chỉ từ chunk được trích dẫn hoặc theo từ khóa tiêu đề, và suy nơi tiếp nhận từ wardCode/địa chỉ phường. Phường hợp lệ chưa chứng minh đó là cơ quan nhận thủ tục.

**Việc sửa.** Chỉ đánh dấu đã xác minh khi giá trị có bằng chứng cấp trường từ dữ liệu đã được pipeline cho phép, đúng mã thủ tục, hiệu lực, ACL, phiên bản, địa bàn và hình thức nộp khi có khác biệt. Mang giá trị và mã nguồn kèm theo qua hợp đồng tương thích ngược hoặc dùng dữ kiện cấu trúc cục bộ đã kiểm chứng. Không bổ sung truy xuất. Với hồ sơ, rà toàn bộ tập đã lọc sẵn của thủ tục, không chỉ chọn các chunk được nhắc trong bản nháp. Nếu không có dữ kiện hoặc loại chunk phù hợp, ghi “chưa xác minh”. Ưu tiên dữ kiện hỏi ở đầu kể cả DOCUMENTS khi bật cờ. Citation và quyết định gốc được giữ nguyên.

**Nghiệm thu.** Kiểm thử Website/Mobile cho 8 câu đã thống nhất, ca 999.000 đồng giả với citation tổng quan, ca thiếu mã nguồn, mixed chunk, nguồn sai địa bàn, thiếu giấy tờ và thủ tục nộp tại Công an khi UI đang chọn UBND. Hiển thị, đọc và sao chép nhất quán. Không gắn nguồn cho dữ kiện lấy từ văn bản sinh tự do.

### FIX-02 · Tách khai tử khỏi mất giấy và chứng thực

**Bằng chứng.** [chatContextFrame.ts](../../shared/chatContextFrame.ts#L1339) dùng mẫu rộng như ong.*mat, ba.*mat; sau bỏ dấu, “mặt” và “mất” có thể trùng. EVAL-28 “bản gốc giấy phép lái xe mất ở quê” và EVAL-29 “ký trước mặt cán bộ” đều kích hoạt khai tử trước khi xét Chứng thực.

**Việc sửa.** Chỉ mở khai tử khi có tín hiệu tử vong/hộ tịch rõ ràng. Tách hành động mất tài liệu, cụm “mặt cán bộ”, và trường hợp người thân qua đời. Nếu hai ý thực sự cùng tồn tại, hỏi một câu làm rõ. Rà nhóm câu sai theo nguyên nhân, dùng đối chứng tổng quát thay cho quy tắc khớp nguyên câu.

**Nghiệm thu.** EVAL-28/29 đúng Chứng thực, các ca “ông mình vừa qua đời”, “mất trích lục khai tử”, “ký trước mặt cán bộ” và “mất giấy tờ của người đã mất” đi đúng hướng. Chạy lại 24 ca báo sai. Các ca chỉ khác nhãn/câu chữ phải được chấm theo tiêu chí đã công bố, ghi điểm nội dung riêng nếu cần, giữ nguyên kết quả cũ. Sau sửa, bộ 84 đã dùng để phát triển, chuẩn bị bộ độc lập mới ít nhất 80 ca khóa kỳ vọng trước khi chạy để đánh giá mục tiêu 90%.

### FIX-03 · Sửa nghĩa vụ khởi công và kiểm chứng các nhánh đất đai

**Bằng chứng.** [landConstructionScenarios.ts](../../shared/landConstructionScenarios.ts#L213) nói mọi nhà ở riêng lẻ được miễn giấy phép đều “vẫn phải gửi Thông báo khởi công”. Khoản 3 Điều 43 và Điều 48 có ngoại lệ đối với nhà ở riêng lẻ của hộ gia đình, cá nhân. Bộ hiện tại báo Địa chính/Xây dựng 12/12 nhưng vẫn chấp nhận câu này. [Văn bản hợp nhất 146/VBHN-VPQH](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/10/146-vbhn-vpqh.signed.pdf#page=26)

**Việc sửa.** Tách đối tượng chủ đầu tư, điều kiện miễn giấy phép, nghĩa vụ thông báo và đất ở hợp pháp. Nếu thiếu chủ thể hoặc quy hoạch thì hỏi làm rõ. Hạn chế kết luận theo ngưỡng 7 tầng và 500 m² khi chưa đối chiếu đủ quy hoạch và quy định địa phương. Rà lại năm hiệu lực, thẩm quyền và mã DVCQG sau phân cấp. Xác minh việc hòa giải cấp xã theo loại tranh chấp trước khi nói “bắt buộc” cho mọi tình huống. Mã DC/XD/MT chưa có công bố phù hợp thì ghi “chưa xác minh”. Giữ catalog trong task riêng nếu cần sửa.

**Nghiệm thu.** Thử nhà ở riêng lẻ hộ gia đình/cá nhân, công trình miễn giấy phép của chủ đầu tư khác, chưa rõ quy hoạch, đất chưa xác minh mục đích, và tranh chấp ranh giới so với tranh chấp hợp đồng. Bảng nguồn ghi đúng khoản, ngày hiệu lực, phạm vi và đường dẫn. Đối soát đủ 40 mã, tách mục đã xác minh với mục đã có kịch bản hoặc đang chờ.

### FIX-04 · Bảo trợ xã hội và phí địa phương

Commit 03d873a đã thêm ngoại lệ lương hưu dưới chuẩn và diện người phụng dưỡng đang hưởng trợ cấp. Giữ các ca đó. Rà nhánh đủ điều kiện, dưới/bằng/trên 540.000 đồng, cách nói **mức chuẩn trung ương** so với **mức thực nhận theo địa phương**, đối tượng chưa có xác nhận khuyết tật và trường hợp đổi người được hỏi. Khi chưa có dữ liệu địa phương, không khẳng định mức áp dụng cụ thể hoặc suy hỗ trợ địa phương thành ngưỡng đủ điều kiện. Đối chiếu Mẫu số 01, mốc bắt đầu hưởng và điều kiện riêng của từng thủ tục. Những nhóm còn thiếu nguồn trong ma trận, gồm mã BT-05 nếu chưa xác minh, ghi rõ trạng thái. [Văn bản hợp nhất về trợ cấp hưu trí xã hội](https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-dinh-quy-dinh-ve-tro-cap-huu-tri-xa-hoi-119260908165726071.htm) · [Nghị định 335/2026/NĐ-CP](https://chinhphu.vn/?docid=219249&pageid=27160&typegroupid=4)

## 3. Sửa trước khi bật Gemini thật

### FIX-05 · Đường gọi thực tế, dữ liệu cá nhân và cache theo chế độ

- [RagQueryService.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/RagQueryService.java#L311) sinh bản nháp cũ trước rồi mới gọi lớp diễn đạt. [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java#L115) có hàm xã giao nhưng chưa có nơi gọi trong luồng sản phẩm. Sidecar là bean @Primary và lớp diễn đạt chủ động loại Sidecar. Chỉ bật cờ trên cấu hình cũ có thể toàn fallback. Chọn client diễn đạt tách khỏi embedding và planner, chứng minh cả hai chế độ bằng test tích hợp, giữ câu chào/cảm ơn hiện có. Ghi số lần gọi thật và chi phí của lời gọi nối tiếp. Đặt giới hạn theo ngân sách còn lại, không đổi cấu hình timeout chung trước khi đo.
- Đường planner ở CivicSupervisorAgent.java:490 và đường sinh RAG cũ ở RagQueryService.java:792 còn chuyển nội dung tới client model. Kiểm kê guard hiện tại, prompt, dữ kiện, lỗi log, cache và history. Dùng định danh giả để chụp payload tại điểm gửi. Đường gửi ngoài chưa xác minh giữ ở trạng thái chờ duyệt riêng hoặc dùng môi trường thử có planner/legacy generation cục bộ nếu được phép và đối chứng cùng điều kiện. Không đổi raw query hay rewriter dưới danh nghĩa sửa lớp diễn đạt. Không ghi ex.getMessage() thô khi nguồn lỗi có thể chứa dữ liệu.
- Cache RAG trả ngay trước lớp diễn đạt và lưu response đã render trên cùng key. Phải tách cache trình bày theo chế độ, hoặc chỉ cache kết quả trước trình bày rồi gắn lời đáp ở cuối. Kiểm thử OFF→ON và ON→OFF bằng cùng query với cache còn dữ liệu. Khi tắt cờ, không hồi lại render LLM đã lưu. Giữ hành vi cache quyết định và HITL.

### FIX-06 · Giới hạn nội dung, schema và nhãn fallback

- [ChatAnswerLayer.java](../../backend/src/main/java/vn/edu/uth/smartward/rag/ChatAnswerLayer.java#L53) chủ yếu kiểm token số. Nó không ràng buộc các khẳng định không có số như “không cần nộp giấy”, và có thể chấp nhận số xuất hiện ở trường khác rồi dùng sai nghĩa. validate đúng tên, số lượng, kiểu chuỗi của trường JSON và reject extra/trailing content. Câu mở/kết nên giới hạn vào lời dẫn đã kiểm duyệt hoặc kiểm tra bằng chính sách có thể kiểm chứng. Test nội dung không số, trường JSON bổ sung, số đúng nhưng sai ý nghĩa, URL lạ, trường không phải string, dữ kiện tiếng Việt viết bằng chữ. Mẫu an toàn dùng khi vi phạm.
- FALLBACK và TEMPLATE đều được map thành TEMPLATE_VERIFIED ở RagQueryService. Phải có mode hoặc metadata phân biệt nguồn mẫu, lỗi nhà cung cấp, và bị bộ kiểm tra chặn. Bảo toàn metadata qua RagAskResponse, LegalKnowledgeTool, Agent và cache. Test thiếu khóa, 429/503, timeout, mạng lỗi, schema lỗi và cả lượt có kết quả LLM hợp lệ. Khi lỗi phát sinh trong đường dựng dữ kiện, trả lời dự phòng hợp lệ thay vì làm lỗi toàn bộ yêu cầu.
- **Chốt M3-01** sau test hợp đồng có cờ tắt/bật, cache, PII, ưu tiên từ chối và ca mô phỏng. **Chốt M3-02** sau lượt online cô lập có xác nhận của Khánh và đủ bằng chứng mode thực tế.

## 4. Bổ sung bằng chứng và nghiệm thu cuối

### VERIFY-01 · 112 câu và bộ 84

- Script hiện gọi **/api/v1/agent/chat**; báo cáo cũ có RAG-DIR-039 trả **422**, CSV mới trả **200 ABSTAIN**. Ghi endpoint, payload, tài khoản, profile, embedding, DB, Flyway, cache và JAR cho từng bên. Nếu trước/sau khác endpoint, ghi là hai phép đo khác. Chạy develop aafca68 và ứng viên trên cùng giao thức; cần thêm đối chiếu M1 JAR → M3 JAR cờ tắt. Giữ RAG-DIR-006/039 và HTRAP-30 trong bảng. Dùng cache cô lập, báo nội bộ hit. Đối chiếu HTTP, quyết định, mã thủ tục, mã chunk và nguồn riêng. Hiện citationCodes chỉ ghi procedureCode, không dùng cột này làm bằng chứng nguồn không đổi.
- Runner 84 gọi module shared, trộn reply giả và API thật, rồi chấm chủ yếu lượt cuối. Không đi qua màn hình Web/Mobile và không truyền history như ứng dụng. Giữ bộ cũ làm fixture, tách MOCK/LIVE, ghi từng lượt kể cả lỗi trung gian, xác minh ca reset và chuỗi có history trên cả hai ứng dụng. Với tỷ lệ FALSE_OOS, chốt định nghĩa và mẫu hợp lệ rồi đo cùng đối chứng develop. Với P0, tách kiểm thử mô phỏng tín hiệu từ chối khỏi quyền thật của API. Kết quả 60/84 phải ghi **chưa đạt 90%**, kể cả khi đã hoàn thành việc chạy.
- Ghi lỗi timeout reset là lỗi từng xuất hiện, có kết quả sau sửa. Chạy lặp bộ chứng thực ổn định và ghi số lượt.

### VERIFY-02 · Timing và chấm mù

- CSV hiện đo HTTP và tổng latency bước, chưa có planner/RAG/diễn đạt/UI riêng. Bổ sung các trường này, số retry, quota, fallback, cache và mode. Đo ít nhất 30 câu trước/sau cùng máy/mức tải. Tách lượt giãn nhịp khỏi chịu tải. Có số liệu cold/warm và lệnh tái tạo điều kiện cold. Không chọn lại timeout khi mẫu chưa đủ.
- File 30 cặp hiện cắt bản cờ tắt ở 400 ký tự và phía bật cờ là placeholder. Giữ làm bản nháp. Sau khi duyệt môi trường, xuất nguyên lời đáp hai bên và giữ các lượt hội thoại liên quan. Tách khóa nhãn khỏi file gửi chấm. Ghi lượt thực tế do Gemini sinh, lượt bị chặn trên số đã kiểm và fallback trên tổng. Chỉ tổng kết giọng sau chấm.

### VERIFY-03 · M4 trên bản đóng gói

- Chạy lại hai lớp Testcontainers bị loại trên host có Docker và ghi số ca thực chạy/bỏ qua. Không cộng hoặc gọi “full pass” khi có lớp bị loại.
- Nghiệm thu quyền với cán bộ hợp lệ, sai bàn, sai địa bàn và phiên hết hạn, bên cạnh các probe token thiếu/sai. Kiểm tra công dân không nhận số liệu nội bộ. Hành vi ghi HITL báo riêng. Giữ thử nghiệm cô lập.
- M4-01 đã có bằng chứng quay lui JAR ở môi trường thử. Cần ghi thêm hash ảnh/JAR được đóng gói, tổng giới hạn và RAM thực của sáu container, health và smoke test P0 của bản chốt. M4-02 dùng Web và điện thoại thật cùng build, kiểm tra nguồn, TTS/sao chép, reset, offline và ca an toàn. Khánh duyệt phiếu mù. Trong lúc chờ, chuẩn bị script, ảnh và bản thử đã xác định phiên bản.

## 5. Chỉ thị giao một lần

Giao Agent sửa **FIX-01 → FIX-04** và chuẩn bị **VERIFY-01**, đồng thời chạy phần mock ở **FIX-05/06**. Chạy các bước còn lại trong cùng gói khi đủ điều kiện. Giữ cờ mặc định tắt, không đọc/chạy holdout, không sửa RAG trước quyết định, catalog, HITL, quyền hay HTRAP-30 trong bản vá. Không merge/push main. Khi cần xác nhận, gom yêu cầu về môi trường bật Gemini, nguồn pháp lý chưa có và lịch thiết bị/chấm mù trong một thông báo. Bàn giao commit, lệnh chạy, diff, kết quả trước/sau, phần chưa xác minh và quyết định cần Khánh ở một báo cáo. Mỗi mục ghi **Đạt / Lỗi / Bị chặn / Chưa kiểm chứng** theo bằng chứng.
