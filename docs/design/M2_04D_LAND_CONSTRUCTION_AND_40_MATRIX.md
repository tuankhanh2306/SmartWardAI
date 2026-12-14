# M2-04D — Nhóm Địa chính / Đất đai / Môi trường / Xây dựng & Ma trận Kiểm kê Đủ 40 Thủ tục

**Ngày kiểm kê & xác minh nguồn:** `14/12/2026` · **Nhánh:** `feature/chat-scenario-social-assistance` · **Phạm vi:** 40/40 thủ tục trong [proceduresCatalog.ts](../../frontend/src/data/proceduresCatalog.ts) (chưa sửa file catalog gốc để giữ toàn vẹn đối chiếu M0).

## 1. Nguồn pháp lý đã đối chiếu cho nhóm M2-04D

| Mã nguồn | Văn bản pháp lý | Hiệu lực | Phạm vi áp dụng trong tình huống |
| --- | --- | --- | --- |
| `LC-LUAT-DAT-DAI-ND-151-49` | Luật Đất đai `31/2024/QH15`, Nghị định `151/2025/NĐ-CP`, Nghị định `49/2026/NĐ-CP` | NĐ `151/2025` từ `01/07/2025`; NĐ `49/2026` từ `31/01/2026` | Phân định thẩm quyền 2 cấp: **Chủ tịch UBND cấp xã** cấp GCN lần đầu (`TTHC-DC-02`, mã `3.000780`) thuộc thẩm quyền cấp xã; **VPĐKĐĐ / Chi nhánh VPĐKĐĐ** giải quyết đăng ký biến động/sang tên/đổi thông tin (`TTHC-DC-01`, mã `3.000758`) và cung cấp dữ liệu địa chính. Tranh chấp đất đai hòa giải tại UBND xã trước khi tòa án/cơ quan có thẩm quyền giải quyết. |
| `LC-BVMT-ND-05-2025` | Luật Bảo vệ môi trường `72/2020/QH14` (Điều 49) & Nghị định `05/2025/NĐ-CP` (sửa Điều 32 NĐ `08/2022/NĐ-CP`) | NĐ `05/2025` từ `06/01/2025` | Phân biệt 3 diện: Đăng ký môi trường cấp xã (`TTHC-MT-01`, mã `1.010839`) tại UBND cấp xã; miễn đăng ký theo Điều 32 sửa đổi; Giấy phép môi trường cấp tỉnh/Bộ ngoài thẩm quyền cấp xã. |
| `LC-XAY-DUNG-135-ND-140` | Luật Xây dựng `135/2025/QH15` (Điều 43, Điểm đ Khoản 1 & Khoản 3 Điều 48 VBHN `146/VBHN-VPQH`) & Nghị định `140/2025/NĐ-CP` | NĐ `140/2025` từ `01/07/2025`; Luật XD `135/2025` từ `01/07/2026` | Phân cấp cấp GPXD nhà ở riêng lẻ (`TTHC-XD-01`, mã `3.000761`) về **UBND cấp xã**. Nhà ở riêng lẻ của **hộ gia đình, cá nhân** đáp ứng đủ điều kiện miễn GPXD (Khoản 2 Điều 43: `< 07 tầng`, `< 500 m²` ngoài quy hoạch/quy chế kiến trúc, kèm đất ở hợp pháp) **được miễn cả Thông báo khởi công** theo Khoản 3 Điều 48; với **công trình miễn GPXD không thuộc nhà ở riêng lẻ hộ gia đình/cá nhân** (như dự án/tổ chức/chủ đầu tư khác), nghĩa vụ gửi **Thông báo khởi công** (`TTHC-XD-02`, mã `3.000785`) áp dụng tùy từng loại công trình theo **khoản 3 Điều 43 và Điều 48**, cần đối chiếu điểm miễn cụ thể thay vì gộp chung mọi tổ chức. |

> **Trạng thái phí / lệ phí / quy hoạch địa bàn:** Nghị quyết HĐND cấp tỉnh và quy chuẩn kiến trúc địa bàn riêng cho cả `An Giang` lẫn tỉnh/thành phố khác giữ trạng thái **`chưa xác minh`** cho tới khi đối chiếu bộ TTHC địa phương; hệ thống không suy diễn hoặc áp chung một mức phí cho mọi tỉnh.

## 2. Xử lý đa ý định, ngoài phạm vi và đối chứng (M2-04D)

| Tình huống (`LandConstructionIntent`) | Hành vi trình bày (Web & Mobile) | Câu hỏi làm rõ / Chốt chặn |
| --- | --- | --- |
| `FIRST_CERTIFICATE` | Hướng dẫn `TTHC-DC-02` (`3.000780`), nêu rõ thẩm quyền Chủ tịch UBND cấp xã theo NĐ `151/2025` & NĐ `49/2026`, lưu ý phí/hồ sơ địa bàn `chưa xác minh`. | `null` |
| `LAND_VARIATION_OR_UPDATE` | Hướng dẫn `TTHC-DC-01` (`3.000758`) tại VPĐKĐĐ / Chi nhánh VPĐKĐĐ, phân biệt không làm lại cấp lần đầu. | `null` |
| `LAND_INFO_REQUEST` | Tách yêu cầu tra cứu/trích lục bản đồ địa chính (VPĐKĐĐ) khỏi thủ tục cấp mới/biến động. | `null` |
| `LAND_DISPUTE_OR_OUT_OF_SCOPE` | Tranh chấp ai là người có quyền sử dụng đất / ranh giới: hòa giải tại UBND cấp xã là bắt buộc theo Điều 235 Luật Đất đai `31/2024/QH15`. Tranh chấp giao dịch, hợp đồng chuyển nhượng/đặt cọc/thừa kế quyền sử dụng đất: không bắt buộc hòa giải tại UBND xã trước khi khởi kiện (NQ `04/2017/NQ-HĐTP`). Nếu chưa rõ loại tranh chấp, hỏi làm rõ trước khi kết luận bắt buộc hòa giải. | `LAND_CONSTRUCTION_SCOPE` |
| `ENV_REGISTRATION` | Tách 3 diện: `TTHC-MT-01` (`1.010839`), miễn Điều 32 NĐ `05/2025`, và Giấy phép môi trường cấp tỉnh/Bộ. | `null` |
| `BUILD_EXEMPT_NOTICE` | Tách rõ chủ đầu tư: hộ gia đình/cá nhân xây nhà ở riêng lẻ đủ ĐK miễn GPXD (điều kiện đồng thời `< 07 tầng`, `< 500 m²`, ngoài khu quy hoạch/kiến trúc + đất ở hợp pháp) được miễn cả Thông báo khởi công (Điểm đ K1, K3 Điều 48 VBHN `146/VBHN-VPQH`); với chủ đầu tư tổ chức/công trình khác thuộc diện miễn GPXD, nghĩa vụ gửi `TTHC-XD-02` (`3.000785`) phụ thuộc từng loại công trình theo **khoản 3 Điều 43 và Điều 48**. Nếu thiếu chủ thể hoặc chưa rõ quy hoạch/đất ở, hỏi làm rõ. | `LAND_CONSTRUCTION_SCOPE` |
| `BUILD_PERMIT_CHECK` | Phân biệt `TTHC-XD-01` (`3.000761`) vs miễn GPXD `3.000785` + hỏi đúng 1 câu phân loại quy mô/vị trí. | `LAND_CONSTRUCTION_SCOPE` |
| `MULTI_INTENT` | Hướng dẫn xử lý tuần tự đúng cơ quan (đăng ký biến động/sổ trước, GPXD/khởi công/môi trường sau), hỏi ưu tiên bước nào trước. | `LAND_CONSTRUCTION_SCOPE` |
| `AMBIGUOUS` | Tóm tắt 3 đầu mối Đất đai – Xây dựng – Môi trường và hỏi 1 câu xác định nhu cầu cụ thể. | `LAND_CONSTRUCTION_SCOPE` |

---

## 3. Ma trận kiểm kê đủ 40/40 thủ tục trong Catalog

| # | Mã nội bộ | Mã Cổng DVCQG | Danh mục | Tên thủ tục trong catalog | Trạng thái catalog | Cơ quan tiếp nhận / thẩm quyền | Gói M2 / Trạng thái kiểm chứng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `TTHC-BT-01` | `1.116909` | Bảo trợ xã hội | Thực hiện trợ cấp xã hội và nhận chăm sóc, nuôi dưỡng, hỗ trợ kinh phí nhận chăm sóc, nuôi dưỡng hằng tháng | `VERIFIED_AN_GIANG` | TTPVHCC bất kỳ An Giang / Chủ tịch UBND cấp xã | **M2-04C** — Đã đối chiếu NĐ `20/2021`, `76/2024`, `335/2026` (Điểm a K5 Đ5) |
| 2 | `TTHC-BT-02` | `1.116910` | Bảo trợ xã hội | Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04C** — Đã kiểm kê nguồn (cùng luồng liên thông khai tử tách biệt) |
| 3 | `TTHC-BT-03` | `1.116907` | Bảo trợ xã hội | Tiếp nhận đối tượng bảo trợ xã hội có hoàn cảnh đặc biệt khó khăn vào cơ sở trợ giúp xã hội | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / UBND xã ký đề nghị → Cơ sở TGXH | **M2-04C** — Đã kiểm kê mã & đầu mối trong tài liệu nguồn |
| 4 | `TTHC-BT-04` | `1.014028` | Bảo trợ xã hội | Hỗ trợ chi phí mai táng đối với đối tượng hưởng trợ cấp hưu trí xã hội | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04C** — Đã đối chiếu Luật BHXH `41/2024/QH15` & NĐ `176/2025` (`1.014027` cho hưởng hằng tháng) |
| 5 | `TTHC-BT-05` | `3.000731` | Bảo trợ xã hội | `[Chờ xác minh An Giang]` Hỗ trợ chi phí mai táng / Trợ cấp xã hội đột xuất (đang đối chiếu QĐ 4937/QĐ-UBND) | `PENDING_VERIFICATION` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04C** — **Cần xác minh địa bàn An Giang**, không khẳng định mức địa phương khi chưa đối chiếu |
| 6 | `TTHC-CR-01` | `1.116788` | Cư trú | Đăng ký thường trú | `VERIFIED_AN_GIANG` | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | **M2-02 / Cư trú** — Luật Cư trú (`06/VBHN-VPQH` 2026) |
| 7 | `TTHC-CR-02` | `2.002913` | Cư trú | Liên thông điện tử: Đăng ký khai tử, xóa đăng ký thường trú, giải quyết mai táng phí, tử tuất | `VERIFIED_AN_GIANG` | Cổng DVCQG / VNeID (NĐ `63/2024` sửa bởi NĐ `301/2026`) | **M2-02 / Hộ tịch** — Đã đối chiếu NĐ `301/2026/NĐ-CP` |
| 8 | `TTHC-CR-03` | `1.116789` | Cư trú | Đăng ký tạm trú | `VERIFIED_AN_GIANG` | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | **M2-02 / Cư trú** — Đã kiểm thử ngưỡng >= 30 ngày ngoài cấp xã thường trú (Đ27) |
| 9 | `TTHC-CR-04` | `1.000039` | Cư trú | Thủ tục gia hạn tạm trú, cấp thị thực mới cho người nước ngoài đang tạm trú ở Việt Nam (Bộ Ngoại giao) | `OUT_OF_WARD_SCOPE` | Cơ quan có thẩm quyền của Bộ Ngoại giao | **Ngoài thẩm quyền cấp xã** — Giữ ranh giới từ chối/chuyển hướng |
| 10 | `TTHC-CR-06` | `2.001159` | Cư trú | Thông báo lưu trú | `VERIFIED_AN_GIANG` | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | **M2-02 / Cư trú** — Đã kiểm thử điều kiện khác nơi thường/tạm trú (<30 ngày) |
| 11 | `TTHC-CR-07` | `1.003677` | Cư trú | Khai báo tạm vắng | `VERIFIED_AN_GIANG` | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | **M2-03** — Tra cứu dữ kiện + Citation catalog |
| 12 | `TTHC-CR-08` | `1.010041` | Cư trú | Xác nhận thông tin về cư trú | `VERIFIED_AN_GIANG` | Công an cấp xã / VNeID / Cổng DVC Bộ Công an | **M2-02 / Cư trú** — Phân biệt CT07 với ĐK tạm trú CT01 |
| 13 | `TTHC-CR-09` | `1.117007` | Cư trú | Xác nhận của UBND cấp xã nơi hộ gia đình cư trú về việc hộ gia đình đang gặp khó khăn về kinh tế | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Tra cứu dữ kiện + Citation catalog |
| 14 | `TTHC-CR-10` | `2.002516` | Hộ tịch | Thủ tục xác nhận thông tin hộ tịch | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Tra cứu dữ kiện + Citation catalog |
| 15 | `TTHC-CT-01` | `1.001606` *(An Giang dùng `2.000815`)* | Chứng thực | Chứng thực bản sao từ bản chính các giấy tờ, văn bản | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch UBND xã (hoặc Lãnh đạo TTPVHCC ủy quyền) | **M2-02 / Chứng thực** — **Lệch mã catalog** (`1.001606` vs `2.000815`), lớp kịch bản hiển thị `2.000815`; NĐ `280/2025` VNeID |
| 16 | `TTHC-CT-02` | `1.001590` *(An Giang dùng `2.000884`)* | Chứng thực | Chứng thực chữ ký trong các giấy tờ, văn bản | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch UBND xã (hoặc Lãnh đạo TTPVHCC ủy quyền) | **M2-02 / Chứng thực** — **Lệch mã catalog** (`1.001590` thuộc Bộ Ngoại giao vs `2.000884` cấp xã), lớp kịch bản hiển thị `2.000884` |
| 17 | `TTHC-CT-04` | `2.001406` | Chứng thực | Chứng thực văn bản phân chia di sản (động sản, QSDĐ, nhà ở) | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Chứng thực** — Phân biệt chứng thực chữ ký vs văn bản giao dịch |
| 18 | `TTHC-CT-05` | `2.000554` | Hộ tịch | Ghi vào Sổ hộ tịch việc ly hôn, hủy kết hôn đã giải quyết ở nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 19 | `TTHC-CT-06` | `2.000547` | Hộ tịch | Ghi vào Sổ hộ tịch việc hộ tịch khác đã giải quyết ở nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 20 | `TTHC-CT-07` | `2.001016` | Chứng thực | Chứng thực văn bản từ chối nhận di sản | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Chứng thực** — Phân biệt giao dịch/hợp đồng |
| 21 | `TTHC-CT-08` | `2.001019` | Chứng thực | Chứng thực di chúc | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Chứng thực** — Phân biệt chứng thực văn bản/di chúc |
| 22 | `TTHC-DC-01` | `3.000758` | Địa chính | Đăng ký biến động quyền sử dụng đất, quyền sở hữu tài sản gắn liền với đất | `PENDING_VERIFICATION` | TTPVHCC (phi địa giới trong tỉnh) / Chi nhánh VPĐKĐĐ | **M2-04D** — Đã tích hợp kịch bản sang tên/biến động; phí/thời hạn tỉnh **`chưa xác minh`** |
| 23 | `TTHC-DC-02` | `3.000780` | Địa chính | Đăng ký đất đai, tài sản gắn liền với đất, cấp GCN lần đầu (hộ gia đình, cá nhân, cộng đồng) | `PENDING_VERIFICATION` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04D** — Đã đối chiếu NĐ `151/2025` & NĐ `49/2026`; phí/thời hạn tỉnh **`chưa xác minh`** |
| 24 | `TTHC-HT-01` | `1.001193` | Hộ tịch | Thủ tục đăng ký khai sinh | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Đã kiểm thử tình huống mất giấy & Điều 24 (`1.004884`), mốc `01/03/2027` Luật `03/2026/QH16` |
| 25 | `TTHC-HT-02` | `1.000894` | Hộ tịch | Thủ tục đăng ký kết hôn | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Đã kiểm thử nhánh đăng ký lại / mất giấy |
| 26 | `TTHC-HT-03` | `1.004827` | Hộ tịch | Thủ tục đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Phân biệt yếu tố biên giới với khai tử trong nước |
| 27 | `TTHC-HT-04` | `2.000635` | Hộ tịch | Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Đã kiểm thử tra cứu sổ & xin cho người thân |
| 28 | `TTHC-HT-05` | `2.000779` | Hộ tịch | Thủ tục đăng ký nhận cha, mẹ, con có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 29 | `TTHC-HT-06` | `1.004837` | Hộ tịch | Thủ tục đăng ký giám hộ | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 30 | `TTHC-HT-07` | `2.000756` | Hộ tịch | Thủ tục đăng ký chấm dứt giám hộ có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 31 | `TTHC-HT-08` | `2.000522` | Hộ tịch | Thủ tục đăng ký lại khai sinh có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Đối chiếu điều kiện trước `01/01/2016` |
| 32 | `TTHC-HT-09` | `2.000513` | Hộ tịch | Thủ tục đăng ký lại kết hôn có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Đã kiểm thử `MARRIAGE_BOTH_ALIVE_STATUS` |
| 33 | `TTHC-HT-10` | `2.000497` | Hộ tịch | Thủ tục đăng ký lại khai tử có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Liên kết trong nhóm khai tử |
| 34 | `TTHC-HT-11` | `1.004873` | Hộ tịch | Thủ tục cấp Giấy xác nhận tình trạng hôn nhân | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — Tách khỏi đăng ký kết hôn mới |
| 35 | `TTHC-HT-12` | `2.000748` | Hộ tịch | Thay đổi, cải chính, bổ sung thông tin hộ tịch, xác định lại dân tộc có yếu tố nước ngoài | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-03** — Kiểm kê dữ kiện + `401/VBHN-BTP` |
| 36 | `TTHC-HT-13` | `1.000874` *(DVCQG cấp xã: `1.000656`)* | Hộ tịch | Thủ tục Đăng ký khai tử (trong nước) | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-02 / Hộ tịch** — **Lệch mã catalog** (`1.000874` vs `1.000656`), lớp kịch bản hiển thị `1.000656` & lệ phí địa phương khi quá hạn |
| 37 | `TTHC-MT-01` | `1.010839` | Đất đai và Môi trường | Thủ tục Đăng ký môi trường cấp xã | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04D** — Đã đối chiếu Điều 49 Luật BVMT & NĐ `05/2025/NĐ-CP` |
| 38 | `TTHC-NCC-01` | `1.009472` | Bảo trợ xã hội và Người có công | Tiếp nhận hồ sơ giải quyết chế độ ưu đãi đối với Người có công với cách mạng | `VERIFIED_AN_GIANG` | TTPVHCC cấp xã / UBND xã xác nhận → Cấp tỉnh quyết định | **M2-04C** — Đã ghi chú phân định nguồn Người có công |
| 39 | `TTHC-XD-01` | `3.000761` | Xây dựng | Cấp giấy phép xây dựng mới đối với nhà ở riêng lẻ | `PENDING_VERIFICATION` | TTPVHCC cấp xã / Chủ tịch, Phó Chủ tịch UBND xã | **M2-04D** — Đã đối chiếu NĐ `140/2025` & Luật XD `135/2025`; phí/quy chế kiến trúc địa bàn **`chưa xác minh`** |
| 40 | `TTHC-XD-02` | `3.000785` | Xây dựng | Thông báo khởi công xây dựng công trình nhà ở riêng lẻ (diện miễn GPXD) | `PENDING_VERIFICATION` | UBND cấp xã (áp dụng theo đối chiếu K3 Đ43 & Đ48 ngoài nhà ở riêng lẻ hộ gia đình/cá nhân) | **M2-04D** — Đã đối chiếu Điều 43, Điểm đ K1 & K3 Điều 48 VBHN `146/VBHN-VPQH`: nhà ở riêng lẻ hộ gia đình/cá nhân đủ ĐK miễn GPXD + đất ở hợp pháp **không phải gửi thông báo khởi công**; công trình miễn GPXD khác đối chiếu nghĩa vụ `3.000785` theo từng loại công trình tại khoản 3 Điều 43 & Điều 48 |

## 3.1 Tổng hợp trạng thái kiểm kê 40 mã Catalog

| Nhóm trạng thái | Số lượng | Danh sách mã | Ghi chú áp dụng |
| --- | --- | --- | --- |
| Đã đối chiếu kịch bản chi tiết (`M2-02`) | 22 | `TTHC-HT-01..04`, `TTHC-HT-08..11`, `TTHC-HT-13`, `TTHC-CR-01..03`, `TTHC-CR-06`, `TTHC-CT-01..08`, `TTHC-BT-01..02`, `TTHC-BT-04`, `TTHC-NCC-01`, `TTHC-MT-01` | Có kịch bản nhiều lượt/đối chứng & nguồn hiệu lực cụ thể; ngoại lệ địa bàn chưa niêm yết giữ `chưa xác minh`. |
| Tra cứu dữ kiện & citation catalog | 12 | `TTHC-HT-05..07`, `TTHC-HT-12`, `TTHC-CR-07`, `TTHC-BT-03`, và các mã trong 40 thủ tục không thuộc `PENDING`/`OUT_OF_WARD_SCOPE` | Trả dữ kiện đã kiểm chứng theo chunk DB/catalog. |
| Đang chờ xác minh địa bàn (`PENDING_VERIFICATION`) | 5 | `TTHC-BT-05` (`3.000731`), `TTHC-DC-01` (`3.000758`), `TTHC-DC-02` (`3.000780`), `TTHC-XD-01` (`3.000761`), `TTHC-XD-02` (`3.000785`) | Có kịch bản tình huống, nhưng mức phí/thời hạn riêng địa bàn luôn xuất `chưa xác minh`. |
| Ngoài thẩm quyền cấp xã (`OUT_OF_WARD_SCOPE`) | 1 | `TTHC-CR-04` (`1.000039` — Bộ Ngoại giao) | Giữ ranh giới từ chối / chuyển hướng đúng cơ quan. |

## 4. Điểm lệch catalog đã phát hiện (Chờ task đồng bộ catalog riêng)

1. `TTHC-CT-01` trong catalog ghi `1.001606`, nguồn TTPVHCC Phú Quốc / An Giang niêm yết `2.000815` (cả bản giấy và điện tử).
2. `TTHC-CT-02` trong catalog ghi `1.001590` (thuộc Bộ Ngoại giao), nguồn cấp xã An Giang niêm yết `2.000884`.
3. `TTHC-HT-13` trong catalog ghi `1.000874`, Cổng DVCQG niêm yết `1.000656`.
4. `TTHC-BT-05`, `TTHC-DC-01`, `TTHC-DC-02`, `TTHC-XD-01`, `TTHC-XD-02` đang có trạng thái `PENDING_VERIFICATION` — giữ nguyên ghi nhận `chưa xác minh` cho mức phí/thời hạn địa bàn riêng.
5. Theo mốc Luật Hộ tịch mới `03/2026/QH16` hiệu lực `01/03/2027`, toàn bộ nhóm Hộ tịch (16 thủ tục) cần rà soát cập nhật trước thời điểm có hiệu lực.
