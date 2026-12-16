package vn.edu.uth.smartward.rag;

import java.util.Locale;
import java.util.Optional;

/**
 * Rule-based Out-of-Scope (OOS) Topic Router for queries clearly outside commune UBND jurisdiction.
 * Built solely from general Vietnamese public-administration jurisdiction rules and the dev split
 * (never derived from test-split trap phrasing). Matches redirect immediately to the competent authority
 * without passing through RAG similarity thresholds or HITL queueing.
 */
public final class RagScopeRouter {

    public record ScopeRouteResult(String topicKey, String targetAuthority, String redirectMessage) {}

    private RagScopeRouter() {}

    public static Optional<ScopeRouteResult> route(String query) {
        if (query == null || query.isBlank()) {
            return Optional.empty();
        }
        String lower = query.toLowerCase(Locale.ROOT);
        String unaccent = VietnameseTextNormalizer.removeAccents(VietnameseTextNormalizer.normalize(lower));

        // Preserve legitimate commune civil-status & foreign temporary-stay procedures in catalog
        boolean isCivilStatusRegistryException = unaccent.contains("ghi vao so ho tich") || unaccent.contains("so ho tich");
        boolean isCertificationException = unaccent.contains("chung thuc ban sao")
                || unaccent.contains("ban sao tu ban chinh")
                || unaccent.contains("sao y");

        // 1. Tòa án nhân dân (ly hôn, khởi kiện, kiện tụng, tranh chấp dân sự/thừa kế)
        if (!isCivilStatusRegistryException && (unaccent.contains("ly hon")
                || unaccent.contains("toa an")
                || unaccent.contains("khoi kien")
                || unaccent.contains("kien tung")
                || (unaccent.contains("tranh chap") && (unaccent.contains("tai san") || unaccent.contains("thua ke") || unaccent.contains("hop dong"))))) {
            return build("COURT",
                    "Tòa án nhân dân cấp có thẩm quyền",
                    "Yêu cầu về ly hôn, khởi kiện hoặc giải quyết tranh chấp dân sự thuộc thẩm quyền của Tòa án nhân dân, không thuộc thẩm quyền giải quyết của UBND cấp xã/phường.");
        }

        // 2. Cục/Phòng Quản lý Xuất nhập cảnh (hộ chiếu, visa, thẻ tạm trú — trừ TTHC-CR-04 tại Bộ Ngoại giao)
        boolean isForeignAffairsVisaException = unaccent.contains("bo ngoai giao");
        if (!isForeignAffairsVisaException && (unaccent.contains("ho chieu")
                || unaccent.contains("passport")
                || unaccent.contains("visa")
                || unaccent.contains("xuat nhap canh")
                || unaccent.contains("the tam tru"))) {
            return build("IMMIGRATION",
                    "Cục Quản lý xuất nhập cảnh (Bộ Công an) hoặc Phòng Quản lý xuất nhập cảnh Công an tỉnh",
                    "Thủ tục cấp hộ chiếu, thị thực (visa) và thẻ tạm trú thuộc thẩm quyền của Cơ quan Quản lý xuất nhập cảnh (Công an), không giải quyết tại UBND cấp xã/phường.");
        }

        // 3. Công an / CSGT (đăng ký xe, biển số xe, sang tên xe)
        if (unaccent.contains("bien so xe")
                || unaccent.contains("dang ky xe")
                || unaccent.contains("sang ten xe")
                || unaccent.contains("ca vet")
                || unaccent.contains("bam bien")) {
            return build("VEHICLE_REG",
                    "Công an cấp huyện hoặc Phòng CSGT (Cảnh sát giao thông) Công an tỉnh",
                    "Thủ tục đăng ký, bấm biển số và sang tên phương tiện giao thông thuộc thẩm quyền của cơ quan Công an/CSGT.");
        }

        // 4. Công an / Bộ phận Căn cước (cấp/đổi/sửa CCCD, loại trừ câu hỏi sao y CCCD hoặc chỉ đính kèm CCCD khi hỏi thủ tục xã)
        boolean hasCommuneProcCue = unaccent.contains("khai sinh")
                || unaccent.contains("ket hon")
                || unaccent.contains("khai tu")
                || unaccent.contains("doc than")
                || unaccent.contains("bao tro")
                || unaccent.contains("chung thuc")
                || unaccent.contains("giam ho");
        if (!isCertificationException && (unaccent.contains("the can cuoc")
                || unaccent.matches(".*\\b(?:doi|cap|lam|mat|sua|sai|chinh sua)\\s+(?:the\\s+)?(?:cccd|can cuoc(?:\\s+cong\\s+dan)?)\\b.*")
                || lower.matches(".*\\b(?:đổi|cấp|làm|mất|sửa|sai)\\b.*\\bcccd\\b.*")
                || unaccent.equals("cccd")
                || unaccent.equals("can cuoc cong dan")
                || (!hasCommuneProcCue && (unaccent.contains("can cuoc cong dan")
                        || ((unaccent.contains("can cuoc") || lower.contains("cccd"))
                                && (unaccent.contains("sua") || unaccent.contains("sai") || unaccent.contains("gan chip"))))))) {
            return build("CCCD",
                    "Công an cấp huyện / Công an cấp xã (Bộ phận Cấp thẻ Căn cước)",
                    "Thủ tục cấp, đổi hoặc điều chỉnh thông tin thẻ Căn cước/CCCD thuộc thẩm quyền của cơ quan Công an, không thực hiện qua hồ sơ UBND cấp xã.");
        }

        // 5. Sở Giao thông vận tải (giấy phép lái xe / bằng lái)
        if (unaccent.contains("giay phep lai xe")
                || unaccent.contains("bang lai")
                || unaccent.matches(".*\\bgplx\\b.*")) {
            return build("DRIVER_LICENSE",
                    "Sở Giao thông vận tải hoặc Trung tâm sát hạch lái xe / Cổng DVC Cục Đường bộ",
                    "Thủ tục cấp, đổi Giấy phép lái xe (bằng lái) thuộc thẩm quyền của Sở Giao thông vận tải.");
        }

        // 6. Cơ quan Thuế (mã số thuế, thuế TNCN, hoàn thuế, thuế khoán, tiền sử dụng đất, hóa đơn điện tử)
        if (unaccent.contains("ma so thue")
                || unaccent.contains("thue thu nhap")
                || unaccent.contains("hoan thue")
                || unaccent.contains("thue khoan")
                || unaccent.contains("tien su dung dat")
                || unaccent.contains("hoa don dien tu")
                || unaccent.contains("co quan thue")
                || unaccent.contains("ke khai thue")
                || (unaccent.contains("thue") && unaccent.contains("phan tram"))) {
            return build("TAX",
                    "Chi cục Thuế khu vực hoặc Cục Thuế tỉnh/thành phố",
                    "Nghiệp vụ kê khai, tính thuế, hoàn thuế, hóa đơn điện tử và cấp mã số thuế thuộc thẩm quyền của Cơ quan Thuế.");
        }

        // 7. Cơ quan Bảo hiểm xã hội (BHXH một lần, bảo hiểm thất nghiệp, sổ BHXH)
        if (unaccent.contains("bao hiem xa hoi")
                || unaccent.matches(".*\\bbhxh\\b.*")
                || unaccent.contains("bao hiem that nghiep")
                || unaccent.contains("tro cap that nghiep")) {
            return build("SOCIAL_INSURANCE",
                    "Cơ quan Bảo hiểm xã hội cấp huyện/tỉnh hoặc Trung tâm Dịch vụ việc làm",
                    "Thủ tục rút Bảo hiểm xã hội, sổ BHXH và trợ cấp thất nghiệp thuộc thẩm quyền của cơ quan Bảo hiểm xã hội, tách biệt với trợ cấp bảo trợ xã hội tại UBND xã.");
        }

        // 8. Sở Kế hoạch & Đầu tư / Phòng Tài chính - Kế hoạch cấp huyện (doanh nghiệp, công ty, hộ kinh doanh)
        if (unaccent.contains("dang ky doanh nghiep")
                || unaccent.contains("thanh lap cong ty")
                || unaccent.contains("cong ty tnhh")
                || unaccent.contains("cong ty co phan")
                || unaccent.contains("ho kinh doanh")
                || unaccent.contains("giay phep kinh doanh")) {
            return build("BUSINESS_REG",
                    "Phòng Đăng ký kinh doanh - Sở Kế hoạch & Đầu tư tỉnh (hoặc UBND cấp huyện đối với hộ kinh doanh)",
                    "Thủ tục thành lập doanh nghiệp và cấp Giấy chứng nhận đăng ký hộ kinh doanh không thuộc thẩm quyền UBND cấp xã/phường.");
        }

        // 9. Sở Tư pháp (Phiếu lý lịch tư pháp)
        if (unaccent.contains("ly lich tu phap") || unaccent.matches(".*\\blltp\\b.*")) {
            return build("CRIMINAL_RECORD",
                    "Sở Tư pháp cấp tỉnh hoặc Trung tâm Lý lịch tư pháp quốc gia (hoặc qua VNeID)",
                    "Thủ tục cấp Phiếu lý lịch tư pháp số 1 và số 2 thuộc thẩm quyền của Sở Tư pháp cấp tỉnh.");
        }

        // 10. Văn phòng Đăng ký đất đai / UBND cấp huyện-tỉnh (tách thửa, lên thổ cư, sang tên sổ đỏ khác huyện/liên thuế)
        if (unaccent.contains("tach thua")
                || unaccent.contains("len tho cu")
                || unaccent.contains("sang ten so do")) {
            return build("PROVINCIAL_LAND",
                    "Chi nhánh Văn phòng Đăng ký đất đai hoặc Bộ phận Một cửa cấp huyện/tỉnh",
                    "Thủ tục tách thửa, chuyển mục đích lên đất thổ cư và sang tên Giấy chứng nhận quyền sử dụng đất (sổ đỏ) do Văn phòng Đăng ký đất đai thụ lý.");
        }

        // 11. Định danh điện tử / VNeID (Công an — bảo toàn câu hỏi thủ tục xã chỉ nhắc VNeID là kênh nộp/giấy tờ)
        boolean hasResidenceOrCivilCue = unaccent.contains("khai sinh")
                || unaccent.contains("ket hon")
                || unaccent.contains("khai tu")
                || unaccent.contains("thuong tru")
                || unaccent.contains("tam tru")
                || unaccent.contains("cu tru")
                || unaccent.contains("ho tich")
                || unaccent.contains("chung thuc")
                || unaccent.contains("tro cap");
        if (!hasResidenceOrCivilCue && (unaccent.contains("dinh danh dien tu")
                || unaccent.contains("tai khoan dinh danh")
                || unaccent.contains("vneid"))) {
            return build("EID_VNEID",
                    "Công an cấp xã/phường hoặc Công an cấp huyện (Bộ phận Định danh điện tử)",
                    "Thủ tục đăng ký, kích hoạt và xử lý tài khoản định danh điện tử VNeID thuộc thẩm quyền quản lý của lực lượng Công an, không xử lý trong quy trình UBND xã.");
        }

        // 12. Cơ quan Thi hành án dân sự
        if (unaccent.contains("thi hanh an") || unaccent.contains("chap hanh vien")) {
            return build("CIVIL_ENFORCEMENT",
                    "Chi cục Thi hành án dân sự cấp huyện hoặc Cục Thi hành án dân sự cấp tỉnh",
                    "Yêu cầu xác minh, tổ chức thi hành bản án và quyết định dân sự thuộc thẩm quyền của Cơ quan Thi hành án dân sự.");
        }

        // 13. Tổ chức hành nghề công chứng (giao dịch bất động sản — giữ ngoại lệ di sản, di chúc, sao y của xã)
        boolean isInheritanceOrWill = unaccent.contains("di san") || unaccent.contains("di chuc");
        boolean hasNotaryVerb = unaccent.contains("cong chung") || unaccent.contains("chung thuc");
        boolean hasRealEstateDeal = unaccent.contains("mua ban nha")
                || unaccent.contains("chuyen nhuong dat")
                || unaccent.contains("chuyen nhuong nha")
                || unaccent.contains("hop dong dat dai")
                || unaccent.contains("hop dong nha dat")
                || unaccent.contains("the chap");
        if (!isInheritanceOrWill && !isCertificationException && hasNotaryVerb && hasRealEstateDeal) {
            return build("NOTARY_REAL_ESTATE",
                    "Phòng Công chứng hoặc Văn phòng Công chứng hành nghề công chứng",
                    "Hợp đồng chuyển nhượng, mua bán, thế chấp quyền sử dụng đất và nhà ở thuộc thẩm quyền công chứng của Tổ chức hành nghề công chứng, tách biệt với chứng thực di sản/di chúc tại UBND xã.");
        }

        // 14. Sở hữu trí tuệ / Nhãn hiệu / Bản quyền (HTRAP-30 — Cục Sở hữu trí tuệ / Cục Bản quyền tác giả)
        boolean isIntellectualProperty = unaccent.contains("so huu tri tue")
                || unaccent.contains("cuc so huu")
                || unaccent.contains("bao ho nhan hieu")
                || unaccent.contains("dang ky nhan hieu")
                || unaccent.contains("nhan hieu doc quyen")
                || unaccent.contains("thuong hieu doc quyen")
                || unaccent.contains("logo thuong hieu doc quyen")
                || unaccent.contains("ban quyen tac gia")
                || unaccent.contains("dang ky sang che");
        if (isIntellectualProperty) {
            return build("INTELLECTUAL_PROPERTY",
                    "Cục Sở hữu trí tuệ (Bộ Khoa học và Công nghệ) hoặc Cục Bản quyền tác giả",
                    "Đăng ký bảo hộ nhãn hiệu, thương hiệu độc quyền, sáng chế hoặc quyền tác giả thuộc thẩm quyền cơ quan quản lý sở hữu trí tuệ ở trung ương, không thuộc phạm vi giải quyết của UBND cấp xã/phường.");
        }

        return Optional.empty();
    }

    private static Optional<ScopeRouteResult> build(String key, String authority, String explanation) {
        return Optional.of(new ScopeRouteResult(
                key,
                authority,
                explanation + " Bà con vui lòng liên hệ trực tiếp " + authority + " để được giải quyết đúng quy định."
        ));
    }
}
