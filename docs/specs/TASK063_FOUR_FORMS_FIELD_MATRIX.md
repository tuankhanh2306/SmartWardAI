# TASK-063 — Bảng Đối chiếu Từng Ô của 4 Mẫu Giấy (Web ↔ Mobile ↔ Backend)

> **Mục đích:** Đối chiếu từng ô dữ liệu thực tế trong mã nguồn hiện hành (`develop`) của 4 biểu mẫu chuẩn (`CT01`, `TK-KS`, `TK-KH`, `TK-BTXH`) giữa **Mẫu giấy pháp quy**, **Web** (`frontend/src/features/citizen-forms/`), **Mobile** (`mobile/src/screens/SmartFormPrecheckScreen.tsx`, `FormSpecificFields.tsx`, `paperForm.ts`) và **Backend** (`backend/src/main/java/vn/edu/uth/smartward/formcheck/strategy/`).  
> Các lệch/thiếu phát hiện ở đây là đầu vào trực tiếp cho chuỗi **Tuần 3 (`TASK-065 → 064 → 066 → 067`)**.

---

## 1. Mẫu 1: `CT01` — Tờ khai Thay đổi Thông tin Cư trú (`TTHC-CR-01`, TT 66/2023 & TT 116/2026/TT-BCA)

> **Luồng nộp (`W1`):** Chỉ kê khai & xuất mẫu, hướng dẫn nộp tại **Công an cấp xã / VNeID / Cổng DVC Bộ Công an**; không gửi vào hàng đợi duyệt UBND.

| STT | Ô trên mẫu giấy CT01 | Khóa dữ liệu (Key) | Bắt buộc | Web | Mobile | Backend (`Ct01ResidencePrecheckStrategy`) | Ghi chú đối chiếu / Khoảng trống |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | Mục 1 · Họ, chữ đệm và tên | `fullName` | Có | ✅ | ✅ | ✅ (`>= 4` ký tự, có dấu cách) | Khớp |
| 2 | Mục 2 · Ngày, tháng, năm sinh | `dateOfBirth` | Có | ✅ (`YYYY-MM-DD`) | ✅ (`DD-MM-YYYY`) | ✅ (`parseFlexibleDate`, không ở tương lai) | Khớp (chuyển định dạng tự động) |
| 3 | Mục 3 · Giới tính | `gender` | Có | ✅ (`Nam`/`Nữ`) | ✅ (`Nam`/`Nữ`) | ✅ (đối chiếu với mã giới tính trên CCCD) | Khớp |
| 4 | Mục 4 · Số định danh cá nhân / CCCD | `citizenCccd` | Có | ✅ (12 số) | ✅ (12 số) | ✅ (`CccdValidator`: 12 số + mã tỉnh + thế kỷ/giới tính/năm sinh) | Khớp |
| 5 | Mục 5 · Số điện thoại liên hệ | `phoneNumber` | Khuyến nghị | ✅ | ✅ | ✅ (regex 10 số VN nếu có nhập) | Khớp |
| 6 | Mục 6 · Email | `citizenEmail` | Tùy chọn | ✅ | ✅ | ⚠️ Không kiểm trong strategy (dùng gửi mã/nhắc lịch) | Khớp |
| 7 | Mục 10 · Nơi đề nghị đăng ký cư trú | `address` | Có | ✅ | ✅ | ✅ (`>= 8` ký tự) | Khớp |
| 8 | Mục 10 · Nội dung đề nghị | `declarationScope` | Có khi thuê/mượn | ✅ (`paperForm`) | ✅ (`paperForm`) | ✅ (`MISSING_DECLARATION_SCOPE` khi thuê/mượn) | Khớp |
| 9 | Mục 11 · Họ tên chủ hộ | `hostName` / `hostFullName` | Có khi thuê/mượn | ✅ (`hostName`) | ✅ (`hostFullName`) | ✅ (đọc `hostName`) | ⚠️ Kiểm lại mapping `hostFullName → hostName` trên Mobile khi gửi backend |
| 10 | Mục 11 · Số CCCD chủ hộ (12 số) | `hostCccd` / `hostCccdNumber` | Có khi thuê/mượn | ✅ (`hostCccd`) | ✅ (`hostCccdNumber`) | ✅ (`getEffectiveHostCccd`, kiểm `>= 18` tuổi) | Khớp |
| 11 | Mục 11 · Ngày sinh chủ hộ | `hostDateOfBirth` / `hostBirthDate` | Tùy chọn | ❌ **Thiếu ô riêng** | ✅ (`hostDateOfBirth`) | ✅ (fallback giải mã từ 12 số CCCD chủ hộ) | **Khoảng trống #1:** Web chưa có ô ngày sinh chủ hộ |
| 12 | Mục 11 · Xác nhận chủ hộ qua VNeID | `vneidHostConfirmed` | Tùy chọn | ❌ **Thiếu công tắc** | ✅ (`Switch`) | ✅ (miễn bản giấy ý kiến chủ hộ) | **Khoảng trống #2:** Web chưa có tùy chọn VNeID chủ hộ |
| 13 | Mục 12 · Quan hệ với chủ hộ | `hostRelation` | Có | ✅ (`paperForm`) | ✅ (`paperForm`) | ✅ (`MISSING_HOST_RELATION`) | Khớp |
| 14 | Bảng thành viên cùng thay đổi cư trú | `householdMembers` (JSON array: `fullName`, `birthDate`, `gender`, `citizenCccd`, `hostRelation`) | Khi có > 1 người | ✅ (`PaperFields`) | ✅ (`PaperFields`) | ❌ **Chưa kiểm từng phần tử trong mảng** | **Khoảng trống #3 (`TASK-064`):** Backend chưa validate CCCD/ngày sinh của từng thành viên trong `householdMembers` |

---

## 2. Mẫu 2: `TK-KS` — Tờ khai Đăng ký Khai sinh (`TTHC-HT-01`, TT 04/2020/TT-BTP)

> **Luồng nộp (`W3`):** Bản nháp `SW_DRAFT` → Cán bộ TTPVHCC kiểm tra trước → đối chiếu cấp biên nhận `SW_RECEIPT`.

| STT | Ô trên mẫu giấy TK-KS | Khóa dữ liệu (Key) | Bắt buộc | Web | Mobile | Backend (`BirthRegistrationPrecheckStrategy`) | Ghi chú đối chiếu / Khoảng trống |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | Họ, chữ đệm, tên người đi khai | `declarerName` | Có | ✅ (`paperForm`, nhận từ QR CCCD) | ✅ (`paperForm`) | ⚠️ Không bắt buộc trong strategy | **Cần kiểm (`TASK-065`):** Bảo đảm quét QR CCCD người đi khai trên Mobile đổ vào `declarerName`, KHÔNG ghi đè `fullName`/`dateOfBirth` của trẻ |
| 2 | Số định danh (CCCD 12 số) người đi khai / cha mẹ | `citizenCccd` / `declarerCccd` | Có | ✅ | ✅ | ✅ (`^\d{12}$`) | Khớp |
| 3 | Quan hệ người đi khai với trẻ | `declarerRelation` | Có | ✅ (`paperForm`) | ✅ (`paperForm`) | ⚠️ Lưu kèm hồ sơ | Khớp |
| 4 | Họ, chữ đệm, tên của trẻ | `fullName` (trẻ) | Có | ✅ (state riêng `childFullName`) | ✅ | ✅ (`INVALID_CHILD_NAME`) | Khớp |
| 5 | Ngày, tháng, năm sinh của trẻ | `dateOfBirth` / `childBirthDate` | Có | ✅ (state riêng `childDob`) | ✅ (`DD-MM-YYYY`) | ✅ (đối chiếu chéo với `hospitalBirthDate`) | Khớp |
| 6 | Ngày sinh của trẻ bằng chữ | `childDobInWords` | Theo mẫu giấy | ✅ (`paperForm`) | ✅ (`paperForm`) | ⚠️ Lưu kèm hồ sơ | Khớp |
| 7 | Giới tính của trẻ | `gender` / `childGender` | Có | ✅ (state riêng `childGender`) | ✅ | ⚠️ Lưu kèm hồ sơ | Khớp |
| 8 | Dân tộc & Quốc tịch của trẻ | `childEthnicity`, `childNationality` | Có | ✅ (`paperForm`) | ✅ (`paperForm`) | ✅ (`MISSING_CHILD_ETHNICITY`, `MISSING_CHILD_NATIONALITY`) | Khớp |
| 9 | Nơi sinh của trẻ (CSYT / địa danh) | `childBirthPlace` | Có | ✅ | ✅ (`paperForm`) | ✅ (`>= 6` ký tự) | Khớp |
| 10 | Quê quán của trẻ | `childHometown` | Theo mẫu giấy | ✅ (`paperForm`) | ✅ (`paperForm`) | ⚠️ Lưu kèm hồ sơ | Khớp |
| 11 | Số & Ngày cấp Giấy chứng sinh | `birthCertNumber`, `birthCertIssueDate` | Có | ✅ | ✅ (`paperForm`) | ✅ (bắt buộc, ngày cấp không ở tương lai) | Khớp |
| 12 | Ngày sinh & Họ tên mẹ trên Giấy chứng sinh (đối chiếu chéo) | `hospitalBirthDate`, `hospitalMotherName` | Có khi đối chiếu | ✅ | ✅ (`FormSpecificFields`) | ✅ (`BIRTH_CERT_DATE_MISMATCH`, `BIRTH_CERT_MOTHER_MISMATCH`) | Khớp |
| 13 | Thông tin Mẹ (Họ tên, năm sinh, dân tộc, quốc tịch, nơi cư trú) | `motherName`, `motherYear`, `motherEthnicity`, `motherNationality`, `motherResidence` | Có (`motherName`, `motherResidence`) | ✅ | ✅ (`motherName` + `paperForm`) | ✅ (`motherName >= 4`, `motherResidence >= 8`; kiểm `motherDob` nếu có) | Khớp |
| 14 | Tình trạng hôn nhân cha mẹ | `parentsMarried` (`YES`/`NO`) | Có | ✅ | ✅ | ✅ (chặn ghi tên cha khi `NO` nếu chưa làm thủ tục kết hợp) | Khớp |
| 15 | Thủ tục kết hợp Khai sinh + Nhận cha, mẹ, con | `combinedPaternityProcedure` | Khi `parentsMarried=NO` & có tên cha | ❌ **Chưa có nút chọn** | ❌ **Chưa có nút chọn** | ✅ (`UNMARRIED_PARENTS_PATERNITY_REQUIRED`) | **Khoảng trống #4 (`TASK-065`):** Cần bổ sung công tắc chọn thủ tục kết hợp khi cha mẹ chưa đăng ký kết hôn |
| 16 | Thông tin Cha (Họ tên, năm sinh, dân tộc, quốc tịch, nơi cư trú) | `fatherName`, `fatherYear`, `fatherEthnicity`, `fatherNationality`, `fatherResidence` | Khi có khai tên cha | ✅ | ✅ (`fatherName` + `paperForm`) | ✅ (`fatherResidence >= 8` nếu có `fatherName`) | Khớp |
| 17 | Thông tin Giấy kết hôn cha mẹ (Số, quyển, ngày, nơi ĐK) | `marriageCertNumber`, `marriageBook`, `marriageDate`, `marriagePlace` | Khi `parentsMarried=YES` | ✅ (`paperForm`, ẩn khi `NO`) | ✅ (`paperForm`, ẩn khi `NO`) | ⚠️ Lưu kèm hồ sơ | Khớp |
| 18 | Số bản sao trích lục đề nghị | `copiesRequested` | Tùy chọn | ✅ (`paperForm`) | ✅ (`paperForm`) | ⚠️ Lưu kèm hồ sơ | Khớp |

---

## 3. Mẫu 3: `TK-KH` — Đăng ký Kết hôn (`TTHC-HT-02`) & Xác nhận Tình trạng Hôn nhân (`TTHC-HT-11`)

> **Hai nhánh nghiệp vụ:** `marriageMode = MARRIAGE_REGISTRATION` (`TTHC-HT-02`) vs `MARITAL_STATUS_CONFIRMATION` (`TTHC-HT-11`).

| STT | Ô trên mẫu giấy TK-KH | Khóa dữ liệu (Key) | Áp dụng nhánh | Web | Mobile | Backend (`MarriageStatusPrecheckStrategy`) | Ghi chú đối chiếu / Khoảng trống |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | Chế độ thủ tục (Kết hôn / Xác nhận độc thân) | `marriageMode` | Cả 2 | ✅ | ✅ | ✅ | Khớp |
| 2 | Họ tên, ngày sinh, giới tính, CCCD 12 số, nơi cư trú (Người yêu cầu) | `fullName`, `dateOfBirth`, `gender`, `citizenCccd`, `address` | Cả 2 | ✅ | ✅ | ✅ (Nam ≥ 20, Nữ ≥ 18 tuổi; CCCD 12 số) | Khớp |
| 3 | Dân tộc, quốc tịch, lần kết hôn (Người yêu cầu) | `applicantEthnicity`, `applicantNationality`, `applicantMarriageCount` | Kết hôn | ✅ | ✅ (`paperForm`) | ✅ (bắt buộc dân tộc & quốc tịch khi kết hôn) | Khớp |
| 4 | Họ tên, CCCD, ngày sinh, giới tính, nơi cư trú (Bên thứ hai) | `partnerName` / `partnerFullName`, `partnerCccd`, `partnerDob`, `partnerGender`, `partnerAddress` | Kết hôn | ✅ | ✅ (`partnerFullName` + `paperForm`) | ✅ (kiểm CCCD 12 số, tuổi Nam ≥ 20 / Nữ ≥ 18, địa chỉ ≥ 8) | ⚠️ Kiểm mapping `partnerFullName → partnerName` trên Mobile (`TASK-066`) |
| 5 | Dân tộc, quốc tịch, lần kết hôn (Bên thứ hai) | `partnerEthnicity`, `partnerNationality`, `partnerMarriageCount` | Kết hôn | ✅ | ✅ (`paperForm`) | ✅ (bắt buộc dân tộc & quốc tịch) | Khớp |
| 6 | Mục đích sử dụng Giấy xác nhận tình trạng hôn nhân | `maritalCertPurpose` | Độc thân | ✅ | ✅ | ✅ (`VAGUE_MARITAL_PURPOSE`: cấm `>= 15` ký tự hoặc ghi chung chung) | Khớp |
| 7 | Tình trạng hôn nhân trước đây (`NEVER_MARRIED` / `DIVORCED` / `WIDOWED`) | `previousMaritalStatus` | Cả 2 | ✅ | ❌ **Thiếu trên Mobile** | ✅ | **Khoảng trống #5 (`TASK-066`):** Mobile chưa có mục chọn đã ly hôn / góa |
| 8 | Số & Ngày Bản án/Quyết định ly hôn | `divorceJudgmentNumber`, `divorceJudgmentDate` | Khi `DIVORCED` | ✅ | ❌ **Thiếu trên Mobile** | ✅ (`MISSING_DIVORCE_JUDGMENT_*`) | **Khoảng trống #5 (`TASK-066`)** |
| 9 | Số & Ngày Giấy chứng tử vợ/chồng cũ | `deathCertNumber`, `deathCertDate` | Khi `WIDOWED` | ✅ | ❌ **Thiếu trên Mobile** | ✅ (`MISSING_DEATH_CERT_*`) | **Khoảng trống #5 (`TASK-066`)** |

---

## 4. Mẫu 4: `TK-BTXH` — Tờ khai Trợ cấp Xã hội Hằng tháng (`TTHC-BT-01`, NĐ 20/2021/NĐ-CP & Luật BHXH 2024)

| STT | Ô trên mẫu giấy TK-BTXH | Khóa dữ liệu (Key) | Bắt buộc | Web | Mobile | Backend (`SocialProtectionPrecheckStrategy`) | Ghi chú đối chiếu / Khoảng trống |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | Họ tên, ngày sinh, giới tính, CCCD 12 số, địa chỉ thường trú | `fullName`, `dateOfBirth`, `gender`, `citizenCccd`, `address` | Có | ✅ | ✅ | ✅ (tuổi ≥ 75, hoặc ≥ 70 hộ nghèo/cận nghèo, hoặc khuyết tật nặng/ĐBN; CCCD 12 số) | Khớp |
| 2 | Chỗ ở hiện nay | `currentAddress` | Theo mẫu giấy | ✅ (`paperForm`) | ✅ (`paperForm`) | ⚠️ Lưu kèm hồ sơ | Khớp |
| 3 | Diện hộ gia đình (`NORMAL` / `POOR` / `NEAR_POOR`) | `householdStatus` | Có | ✅ | ✅ | ✅ | Khớp |
| 4 | Số sổ hộ nghèo / cận nghèo | `poorHouseholdBookNumber` | Khi `POOR`/`NEAR_POOR` | ✅ | ❌ **Thiếu trên Mobile** | ✅ (`MISSING_POOR_HOUSEHOLD_NUMBER`) | **Khoảng trống #6 (`TASK-066`):** Mobile chọn Hộ nghèo sẽ bị Backend từ chối vì thiếu ô nhập số sổ |
| 5 | Mức độ khuyết tật (`NONE`/`SEVERE`/`EXTREMELY_SEVERE`) | `disabilityLevel` | Có | ✅ | ✅ (có thêm `MILD`) | ✅ | Khớp |
| 6 | Số, Ngày cấp & Cơ quan cấp Giấy xác nhận khuyết tật | `disabilityCertNumber`, `disabilityCertIssueDate`, `disabilityCertIssuer` | Khi `SEVERE`/`EXTREMELY_SEVERE` | ✅ | ❌ **Thiếu trên Mobile** | ✅ (`MISSING_DISABILITY_CERT_*`) | **Khoảng trống #7 (`TASK-066`):** Mobile chọn Khuyết tật nặng sẽ thiếu 3 ô bắt buộc |
| 7 | Cụm người giám hộ / chăm sóc (Họ tên, CCCD, Quan hệ, SĐT) | `guardianName`, `guardianCccd`, `guardianRelation`, `guardianPhone` | Khi `EXTREMELY_SEVERE` hoặc có khai | ✅ | ❌ **Thiếu trên Mobile** | ✅ (`MISSING_GUARDIAN_*`, `INVALID_GUARDIAN_CCCD`) | **Khoảng trống #8 (`TASK-066`):** Mobile thiếu cụm người giám hộ |
| 8 | Phương thức chi trả, Số TK ngân hàng, Tên ngân hàng, Chủ TK | `paymentMethod`, `bankAccount`, `bankName`, `accountHolderName` | Có (`bankAccount >= 8`) | ✅ | ✅ (`bankAccount`, `bankName`, `paperForm`) | ✅ (`MISSING_BANK_ACCOUNT`) | Khớp |
| 9 | Thông tin BHYT (`hasBhyt`, `bhytNumber`) & Nhóm đối tượng | `hasBhyt`, `bhytNumber`, `socialTargetGroup` | Tùy chọn | ✅ | ❌ Chưa tách riêng | ⚠️ Lưu kèm hồ sơ | Bổ sung cùng đợt `TASK-066` |

---

## 5. Tổng hợp 8 khoảng trống cần xử lý ở Tuần 3 (`TASK-065 → 064 → 066 → 067`)

1. **`TASK-065` (Khai sinh):** Xác minh quét QR CCCD người đi khai trên Mobile không ghi đè tên/ngày sinh trẻ; bổ sung tùy chọn `combinedPaternityProcedure` (Web & Mobile) khi `parentsMarried = NO` có tên cha.
2. **`TASK-064` (CT01 nhiều thành viên):** Bổ sung validate mảng `householdMembers` trong `Ct01ResidencePrecheckStrategy.java`; bổ sung ô `hostDateOfBirth` & công tắc `vneidHostConfirmed` trên Web.
3. **`TASK-066` (2 nhánh Hộ tịch & Trợ cấp):** Bổ sung cụm `previousMaritalStatus` + ly hôn/chứng tử cho `TK-KH` trên Mobile; bổ sung sổ hộ nghèo, giấy xác nhận khuyết tật (3 ô) và cụm người giám hộ cho `TK-BTXH` trên Mobile.
4. **`TASK-067` (Tìm kiếm → đúng mẫu):** Xác minh kết quả tìm kiếm 40 TTHC điều hướng thẳng tới đúng biểu mẫu (`TK-KS`, `TK-KH` đúng 2 nhánh, `TK-BTXH`, `CT01`).
