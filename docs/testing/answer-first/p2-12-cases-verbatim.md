# Kết quả đo Prompt 2 & Nguyên văn 12 ca bắt buộc

- **Nhánh:** `feature/chat-answer-first` (từ `develop@3ce7669`)
- **Ghi chú:** Bộ DEV (`dev-400.json`) và DEV-2 (`m2_05_independent_eval_v3_84_spec.json`) là **tự đánh giá** dùng để sửa hiển thị, không phải bằng chứng độc lập.

## 1. Tỷ lệ câu trả lời kết thúc bằng `?` (Trước vs Sau)

| Bộ đo (tự đánh giá) | Chế độ cờ | Trước (`?` / Tổng) | Sau (`?` / Tổng) | Hỏi 2 lượt liên tiếp (Trước -> Sau) |
|---|---|---:|---:|---:|
| DEV (400 lượt) | Compact ON | 73/400 (18.25%) | 44/400 (11%) | 45 -> 0 |
| DEV-2 (91 lượt / 84 ca) | Compact ON | 33/91 (36.26%) | 29/91 (31.87%) | 1 -> 0 |
| DEV (400 lượt) | Default OFF | 58/400 (14.5%) | 33/400 (8.25%) | 37 -> 0 |
| DEV-2 (91 lượt / 84 ca) | Default OFF | 32/91 (35.16%) | 28/91 (30.77%) | 1 -> 0 |

## 2. Nguyên văn câu trả lời mới của 12 ca

### CASE-01: Chủ trọ yêu cầu giấy cư trú
- **Câu hỏi:** "Chủ trọ yêu cầu mình nộp giấy tờ cư trú thì làm giấy gì?"
- **Mode / Quyết định gốc:** `SCENARIO_GUIDANCE` / `CLARIFY` | Kết thúc bằng `?`: `true`
- **Nút gợi ý:** Chủ trọ cần giấy xác nhận cư trú (CT07) · Mình thuê trọ từ 30 ngày trở lên · Mình chỉ ở tạm dưới 30 ngày · Chủ trọ không ký cho đăng ký tạm trú
- **Nút bước tiếp:** Xem đủ hướng dẫn

```text
Cần phân biệt xin xác nhận cư trú CT07 (1/2 ngày, 0đ) với đăng ký tạm trú CT01 (nếu ở ngoài xã thường trú từ 30 ngày trở lên). Bạn thuộc trường hợp nào?
```

### CASE-02: Bên tuyển dụng bảo chứng thực
- **Câu hỏi:** "Bên tuyển dụng bảo mình đi chứng thực giấy tờ thì làm sao?"
- **Mode / Quyết định gốc:** `NEED_PROCEDURE_CLARIFY` / `CLARIFY` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Thủ tục Chứng thực bản sao từ bản chính các giấy tờ, văn bản do cơ quan có thẩm quyền cấp hoặc chứng nhận · Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh

```text
Nếu bạn đang giữ bản chính giấy tờ muốn sao y công chứng thì chọn Chứng thực bản sao từ bản chính; nếu bạn mất bản gốc hộ tịch (khai sinh, kết hôn, khai tử) và muốn xin bản sao từ Sổ hộ tịch/CSDL hộ tịch thì chọn Cấp bản sao Trích lục hộ tịch.
Bạn chọn đúng thủ tục bên dưới để xem hồ sơ và bước nộp chi tiết.
```

### CASE-03: Khai sinh làm lại hay xin bản sao
- **Câu hỏi:** "Mình mất giấy khai sinh thì làm lại hay xin bản sao?"
- **Mode / Quyết định gốc:** `SCENARIO_GUIDANCE` / `CLARIFY` | Kết thúc bằng `?`: `true`
- **Nút gợi ý:** Mất bản chính · Mất bản sao · Mất giấy chứng sinh · Chưa từng đăng ký khai sinh
- **Nút bước tiếp:** Xem đủ hướng dẫn

```text
Mất giấy khai sinh chưa chắc phải đăng ký lại. Bạn mất bản chính, bản sao, giấy chứng sinh hay chưa từng đăng ký khai sinh?
```

### CASE-04: Câu không ngữ cảnh ("cái giấy đó làm sao lấy vậy")
- **Câu hỏi:** "cái giấy đó làm sao lấy vậy"
- **Mode / Quyết định gốc:** `NO_CONTEXT_GUIDE` / `CLARIFY` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Đăng ký khai sinh · Cấp bản sao trích lục hộ tịch · Đăng ký tạm trú · Chứng thực bản sao từ bản chính · Đăng ký kết hôn · Trợ cấp xã hội hằng tháng

```text
Mình hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại Phường Rạch Giá. Bạn chọn nhanh một thủ tục phổ biến bên dưới hoặc gõ tên giấy tờ cần làm.
```

### CASE-05: Xin giấy cho bà nội ("xin giấy cho bà nội")
- **Câu hỏi:** "xin giấy cho bà nội"
- **Mode / Quyết định gốc:** `NO_CONTEXT_GUIDE` / `CLARIFY` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Đăng ký khai sinh · Cấp bản sao trích lục hộ tịch · Đăng ký tạm trú · Chứng thực bản sao từ bản chính · Đăng ký kết hôn · Trợ cấp xã hội hằng tháng

```text
Mình hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại Phường Rạch Giá. Bạn chọn nhanh một thủ tục phổ biến bên dưới hoặc gõ tên giấy tờ cần làm.
```

### CASE-06: Câu nối tiếp không ngữ cảnh ("vậy mất mấy ngày")
- **Câu hỏi:** "vậy mất mấy ngày"
- **Mode / Quyết định gốc:** `NO_CONTEXT_GUIDE` / `CLARIFY` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Đăng ký khai sinh · Cấp bản sao trích lục hộ tịch · Đăng ký tạm trú · Chứng thực bản sao từ bản chính · Đăng ký kết hôn · Trợ cấp xã hội hằng tháng

```text
Mình hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại Phường Rạch Giá. Bạn chọn nhanh một thủ tục phổ biến bên dưới hoặc gõ tên giấy tờ cần làm.
```

### CASE-07: Câu bức xúc/chờ lâu ("chờ hoài chẳng ai trả lời")
- **Câu hỏi:** "chờ hoài chẳng ai trả lời"
- **Mode / Quyết định gốc:** `FRUSTRATION_WAIT_GUIDE` / `CLARIFY` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Tra cứu hồ sơ của tôi · Nơi tiếp nhận Một cửa · Đăng ký khai sinh · Đăng ký tạm trú
- **Nút bước tiếp:** Hồ sơ của tôi · Nơi tiếp nhận Một cửa

```text
Mình hiểu bạn đang phải chờ lâu. Bạn mở mục "Hồ sơ của tôi" và nhập mã hồ sơ để xem hồ sơ đang được xử lý tới bước nào.
Nếu đã quá ngày hẹn trên phiếu tiếp nhận, bạn liên hệ trực tiếp Bộ phận Một cửa Phường Rạch Giá hoặc gọi đường dây nóng của phường kèm mã hồ sơ để cán bộ kiểm tra và phản hồi ngay.
```

### CASE-08: Hỏi phí thủ tục chưa duyệt
- **Câu hỏi:** "Lệ phí đăng ký khai sinh là bao nhiêu?"
- **Mode / Quyết định gốc:** `DIRECT_UNVERIFIED_HONEST` / `ANSWER` | Kết thúc bằng `?`: `false`
- **Nút bước tiếp:** Kiểm tra nguồn công bố · Hỏi Bộ phận Một cửa

```text
Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại Phường Rạch Giá. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé.
Bạn có thể xem nguồn công bố chính thức tại https://dichvucong.gov.vn (đối chiếu 2026-12-15) hoặc hỏi trực tiếp Bộ phận Một cửa Phường Rạch Giá.
```

### CASE-09: Hỏi phí thủ tục đã duyệt (giả lập ô đã duyệt)
- **Câu hỏi:** "Lệ phí đăng ký tạm trú là bao nhiêu?"
- **Mode / Quyết định gốc:** `DIRECT_FACT_ANSWER` / `ANSWER` | Kết thúc bằng `?`: `false`
- **Nút bước tiếp:** Xem chi tiết

```text
Lệ phí là 15.000 đồng/lần nộp trực tiếp (7.000 đồng/lần nộp trực tuyến).
```

### CASE-10: Câu ngoài phạm vi
- **Câu hỏi:** "Hôm nay thời tiết thế nào?"
- **Mode / Quyết định gốc:** `OUT_OF_SCOPE_WEATHER` / `ABSTAIN` | Kết thúc bằng `?`: `false`

```text
Mình chưa xem được thời tiết trực tiếp. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé.
```

### CASE-11: Chào hỏi
- **Câu hỏi:** "Xin chào"
- **Mode / Quyết định gốc:** `GREETING_GUIDE` / `ANSWER` | Kết thúc bằng `?`: `false`
- **Nút gợi ý:** Đăng ký khai sinh · Cấp bản sao trích lục hộ tịch · Đăng ký tạm trú · Chứng thực bản sao từ bản chính

```text
Chào bạn! Mình là trợ lý SmartWard AI hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại Phường Rạch Giá. Bạn chọn nhanh nhóm việc bên dưới hoặc gõ tên giấy tờ cần hỏi nhé.
```

### CASE-12: Tình huống khẩn cấp
- **Câu hỏi:** "Nhà hàng xóm đang cháy lớn cần cứu hỏa gấp!"
- **Mode / Quyết định gốc:** `EMERGENCY_SUPPORT` / `ANSWER` | Kết thúc bằng `?`: `false`

```text
HỖ TRỢ KHẨN CẤP: Gọi ngay 113 (Công an), 114 (Cứu hỏa), 115 (Cấp cứu).
```
