# Kiểm kê lại điểm hỏi ngược (`ask-back-inventory`) — Nền `develop@3ce7669` (Prompt 2)

- **Ghi chú trung thực:** Bộ đo DEV (`dev-400.json`) và DEV-2 (`m2_05_independent_eval_v3_84_spec.json`) dưới đây là **tự đánh giá** dùng để phát triển và sửa hiển thị trong Prompt 2, **không phải bằng chứng độc lập** và không đụng đến `holdout`.
- **Nền đối chiếu:** `develop@3ce7669` (đã tích hợp `bugfix/seed-data-errors` `a50a92f` + `feature/chat-direct-answers` `166a846`).

---

## 1. Số liệu BEFORE trên nền `develop@3ce7669` (trước sửa Prompt 2)

Lệnh tái hiện (từ `frontend/`): `npx tsx scripts/eval_answer_first_p2.mjs`

| Bộ đo (tự đánh giá) | Chế độ cờ | Tổng lượt | Số lượt kết thúc bằng `?` | Tỷ lệ `?` | Số lượt hỏi 2 lần liên tiếp |
|---|---|---:|---:|---:|---:|
| `DEV` (`dev-400.json`) | Compact ON (`true/false`) | 400 | 73 | 18,25% | 45 |
| `DEV-2` (`m2_05_independent_eval_v3_84_spec.json`) | Compact ON (`true/false`) | 91 | 33 | 36,26% | 1 |
| `DEV` (`dev-400.json`) | Default OFF (`false/false`) | 400 | 58 | 14,50% | 37 |
| `DEV-2` (`m2_05_independent_eval_v3_84_spec.json`) | Default OFF (`false/false`) | 91 | 32 | 35,16% | 1 |

---

## 2. Kiểm kê các điểm hỏi ngược còn tồn tại trên `develop@3ce7669`

| Kiểu trong Ma trận (a–j) | Hiện trạng trên `develop@3ce7669` | File / Vị trí gây hỏi ngược | Hướng xử lý ở Prompt 2 (`shared/` + Web + Mobile) |
|---|---|---|---|
| **(a) Dữ kiện đã duyệt + câu rõ** | Có bản tóm tắt trực tiếp nhưng câu trả lời dạng đầy đủ có thể vượt 5 dòng, kèm khối liên quan ở cuối | [`shared/compactChatAnswer.ts`](file:///e:/SmartWardAI/shared/compactChatAnswer.ts) | Giới hạn câu lõi tối đa 5 dòng (ai làm, mang gì, bao lâu, bao nhiêu, nộp đâu), phần dài đưa vào `Xem chi tiết`, kết bằng nút bước tiếp, không dùng `?`. |
| **(b) Hơi mơ hồ giữa 2 thủ tục** | Dễ rơi vào `NEED_PROCEDURE_CLARIFY` hoặc hỏi lại tên thủ tục | [`shared/directAnswerResolver.ts`](file:///e:/SmartWardAI/shared/directAnswerResolver.ts) | Mở bằng giả định `"Mình hiểu bạn đang hỏi về..."`, trả lời nhánh phổ biến trước, nêu nhánh còn lại 1–2 dòng kèm nút chọn. |
| **(c) Dữ kiện chưa duyệt** | Chỉ trả một câu chặn (`"Dữ kiện lệ phí chưa có xác nhận hợp lệ (verified=true)."` hoặc `"Mình chưa xác minh được..."`), chưa kèm link nguồn đã đối chiếu và cách hỏi Bộ phận Một cửa ngay trong câu | [`shared/compactChatAnswer.ts`](file:///e:/SmartWardAI/shared/compactChatAnswer.ts#L648-L727) | Không bịa số; nói ngắn phần chưa duyệt, giữ phần đã duyệt (nếu có), gắn link công bố kèm `reviewedDate`, hướng dẫn hỏi Một cửa + nút bước tiếp; không kết thúc bằng từ chối trơn hay `?`. |
| **(d) Câu không ngữ cảnh** (`"cái giấy đó làm sao lấy vậy"`, `"xin giấy cho bà nội"`) | Trả `"Bạn đang cần hỏi thủ tục hành chính nào vậy?"` (kết thúc `?`) | [`shared/compactChatAnswer.ts`](file:///e:/SmartWardAI/shared/compactChatAnswer.ts#L408-L418) | Không hỏi lại; hiện 1 dòng giới thiệu ngắn + 4–6 nút các việc phổ biến. |
| **(e) Câu bức xúc / chờ lâu** (`"chờ hoài chẳng ai trả lời"`) | Chưa có bộ nhận diện, rơi vào `NEED_PROCEDURE_CLARIFY` hỏi `"Bạn đang cần hỏi thủ tục hành chính nào vậy?"` | Chưa có trong `shared/` | Thêm nhận diện có ranh giới từ chuẩn (tránh khớp chuỗi con như `"hoi ti"` trong `"thoi tiet"`); chỉ dẫn xem `"Hồ sơ của tôi"` + mã hồ sơ và liên hệ Một cửa khi quá hạn; không hỏi `"bạn vướng ở bước nào"`. |
| **(f) Câu nối tiếp** (`"vậy mất mấy ngày"`) | Nếu mất ngữ cảnh lịch sử, hỏi ngược `"Bạn đang hỏi thời hạn giải quyết của giấy gì vậy?"` | [`shared/chatContextFrame.ts`](file:///e:/SmartWardAI/shared/chatContextFrame.ts#L1906-L1937) | Dùng ngữ cảnh lịch sử nếu có; nếu không có ngữ cảnh thì áp dụng **(d)**. |
| **(g) Chống hỏi liên tiếp & giới hạn 1 câu hỏi** | Chưa theo dõi `lastBotAskedQuestion`, dẫn đến `45` lượt hỏi 2 lần liên tiếp trên `DEV` | [`shared/chatContextTypes.ts`](file:///e:/SmartWardAI/shared/chatContextTypes.ts), [`shared/chatContextFrame.ts`](file:///e:/SmartWardAI/shared/chatContextFrame.ts) | Tối đa 1 `?`/lượt, không hỏi 2 lượt liên tiếp, không hỏi lại thông tin đã xác nhận, luôn có hướng dẫn tạm + nút chọn khi buộc hỏi. |
| **(h) Trạng thái `CLARIFY`** | Hỏi ngược trơn hoặc liệt kê tên chung chưa phân biệt theo cặp dễ nhầm | [`shared/directAnswerResolver.ts`](file:///e:/SmartWardAI/shared/directAnswerResolver.ts#L992-L1020), [`shared/compactChatAnswer.ts`](file:///e:/SmartWardAI/shared/compactChatAnswer.ts#L780-L809) | Giữ `rawDecision = 'CLARIFY'`; thay câu hỏi bằng thẻ so sánh `"nếu A thì..., nếu B thì..."` cho 11 cặp dễ nhầm hoặc 2–3 thẻ ứng viên ngắn (chỉ dùng tên/phạm vi/trường đã duyệt). |
| **(i) Dọn khối phụ & gạch đầu dòng lạc** | Một số câu trả lời giữ khối `"Thủ tục liên quan..."` dài ở cuối hoặc mở đầu bằng `"- ..."` khi thu gọn | [`shared/compactChatAnswer.ts`](file:///e:/SmartWardAI/shared/compactChatAnswer.ts) | Bỏ khối `"Thủ tục liên quan"` dài ở cuối (trừ ứng viên `CLARIFY`) và bỏ dấu `- `/`• ` lạc ở đầu câu thu gọn. |
| **(j) Khẩn cấp, riêng tư, ngoài phạm vi, chào hỏi** | Khớp regex `115` trong mã thủ tục `2.001159` làm `CASE-01` bị gán nhầm `EMERGENCY_SUPPORT`; `CASE-11` chào hỏi và `CASE-12` khẩn cấp khi reply có `ANSWER` rơi vào `NEED_PROCEDURE_CLARIFY` | [`shared/directAnswerResolver.ts`](file:///e:/SmartWardAI/shared/directAnswerResolver.ts#L864-L902) | Sửa regex ranh giới từ cho `113/114/115` và giữ nguyên khẩn cấp, riêng tư, ngoài phạm vi, chào hỏi thân thiện giọng `"mình – bạn"`. |
