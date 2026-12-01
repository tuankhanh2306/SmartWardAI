package vn.edu.uth.smartward.triage;

import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * TASK-080: Shared urgent-incident classification rules for emergency alerts
 * dispatched to on-duty UBND incident officers (Expo Push + live Web/Mobile banner).
 */
public final class UrgentIncidentAlertHelper {

    public static final String REASON_TRAFFIC_ACCIDENT = "Tai nạn giao thông";
    public static final String REASON_INJURY = "Có người bị thương / cần cứu hộ";
    public static final String REASON_ELECTRICAL_HAZARD = "Sự cố điện nguy hiểm";
    public static final String REASON_STORM_FLOOD_COLLAPSE = "Bão / ngập sâu / sập đổ";

    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern STORM_TILDE_WORD_PATTERN = Pattern.compile(
            "(?<![\\p{L}\\p{N}])bão(?![\\p{L}\\p{N}])",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private static final List<String> INJURY_KEYWORDS = List.of(
            "bi thuong", "nan nhan", "chay mau", "nguy kich",
            "mac ket", "bat tinh", "cap cuu", "nguoi nam"
    );

    private static final List<String> ELECTRICAL_HAZARD_KEYWORDS = List.of(
            "dut day dien", "day dien dut", "day dien roi", "day dien cham dat",
            "chap dien", "ro dien", "dien ro", "dien giat",
            "mat dien nguy hiem", "chay tru dien",
            "no tram bien ap", "tru dien nga", "cot dien nga", "cot dien do"
    );

    private static final List<String> STORM_FLOOD_COLLAPSE_KEYWORDS = List.of(
            "sap nha", "sap tuong", "sup lun", "loc xoay",
            "mua bao", "con bao", "bao lon", "gio bao", "bao lu", "sau bao", "bao so",
            "cay de", "ngap sau", "nuoc xiet",
            "sat lo", "vo de", "toc mai"
    );

    private UrgentIncidentAlertHelper() {}

    public static String normalizeForKeywordMatch(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String nfd = Normalizer.normalize(raw, Normalizer.Form.NFD);
        String stripped = COMBINING_MARKS.matcher(nfd).replaceAll("");
        return stripped.replace('\u0111', 'd').replace('\u0110', 'D').toLowerCase(Locale.ROOT);
    }

    public static String classifyUrgencyReason(String category, String title, String description, List<String> extraTexts) {
        String normCat = category == null ? "" : category.trim().toUpperCase(Locale.ROOT);
        if ("TRAFFIC_ACCIDENT".equals(normCat) || "TRAFFIC".equals(normCat) || "ACCIDENT".equals(normCat)) {
            return REASON_TRAFFIC_ACCIDENT;
        }

        StringBuilder combined = new StringBuilder();
        if (title != null) combined.append(title).append(' ');
        if (description != null) combined.append(description).append(' ');
        if (extraTexts != null) {
            for (String t : extraTexts) {
                if (t != null) combined.append(t).append(' ');
            }
        }
        String rawCombined = combined.toString();
        String haystack = normalizeForKeywordMatch(rawCombined);
        if (haystack.isBlank()) {
            return null;
        }

        if (INJURY_KEYWORDS.stream().anyMatch(haystack::contains)) {
            return REASON_INJURY;
        }
        if (ELECTRICAL_HAZARD_KEYWORDS.stream().anyMatch(haystack::contains)) {
            return REASON_ELECTRICAL_HAZARD;
        }
        String nfcLower = Normalizer.normalize(rawCombined, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        if (STORM_TILDE_WORD_PATTERN.matcher(nfcLower).find()
                || STORM_FLOOD_COLLAPSE_KEYWORDS.stream().anyMatch(haystack::contains)) {
            return REASON_STORM_FLOOD_COLLAPSE;
        }
        return null;
    }

    public static String classifyUrgencyReason(IssueClusterDto dto) {
        if (dto == null) {
            return null;
        }
        List<String> reportTexts = dto.getReports() == null
                ? List.of()
                : dto.getReports().stream()
                .map(IssueClusterDto.ClusterReportItem::getDescription)
                .toList();
        return classifyUrgencyReason(dto.getCategory(), dto.getTitle(), null, reportTexts);
    }
}
