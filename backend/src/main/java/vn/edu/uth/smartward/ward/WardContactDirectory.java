package vn.edu.uth.smartward.ward;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.security.OfficerAuthService;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class WardContactDirectory {
    private static final Set<String> CATEGORIES = Set.of("MEDICAL", "POLICE", "RESCUE");

    @Value("${smartward.ward-contact.pilot-wards:AG_P_RACHGIA}")
    private List<String> pilotWards = List.of("AG_P_RACHGIA");

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public record Contact(String unit, String phone, String address, String source, String sourceUrl, LocalDate verifiedOn) {}
    public record Entry(String category, Contact contact, String updatedBy, Instant updatedAt) {}
    public record Draft(String category, Contact contact, long revision, boolean published) {}
    public record Save(Contact contact, long revision) {}

    public boolean isPilot(String ward) {
        return ward != null && pilotWards.stream().anyMatch(ward::equalsIgnoreCase);
    }

    private String normalizeWard(String ward) {
        return ward == null ? "" : ward.toUpperCase(Locale.ROOT);
    }

    public List<Entry> published(String ward) {
        if (!isPilot(ward)) return List.of();
        return jdbc.query("""
                SELECT c.category, c.published, c.published_at, w.name
                FROM ward_contact_directory c JOIN ward_registry w USING (ward_code)
                WHERE c.ward_code = ? AND w.active = true AND c.published IS NOT NULL
                ORDER BY c.category
                """, (rs, row) -> new Entry(rs.getString("category"), read(rs.getString("published")),
                "UBND " + rs.getString("name"), rs.getTimestamp("published_at").toInstant()), normalizeWard(ward));
    }

    public Optional<String> answerContactQuestion(String ward, String question) {
        if (!isPilot(ward)) return Optional.empty();
        String clean = Normalizer.normalize(question.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").replace('đ', 'd').replaceAll("\\s+", " ").trim();
        if (!clean.matches(".*\\b(so dien thoai|so lien he|hotline)\\b.*")
                || clean.matches(".*\\b(ho so|thu tuc|dang ky|can cuoc|bao cao|thong ke)\\b.*")) {
            return Optional.empty();
        }
        List<String> categories = new java.util.ArrayList<>();
        if (clean.matches(".*\\b(tram y te|trung tam y te|y te|cap cuu)\\b.*")) categories.add("MEDICAL");
        if (clean.matches(".*\\b(cong an)\\b.*")) categories.add("POLICE");
        if (clean.matches(".*\\b(pccc|phong chay|chua chay|cuu ho|cuu nan)\\b.*")) categories.add("RESCUE");
        if (categories.isEmpty()) return Optional.empty();
        List<Entry> matches = published(ward).stream().filter(entry -> categories.contains(entry.category())).toList();
        return Optional.of(matches.isEmpty()
                ? "Chưa có số liên hệ địa phương đã công bố. Bạn có thể mở mục Khẩn cấp để xem đầu số toàn quốc."
                : matches.stream().map(entry -> entry.contact().unit() + " — " + entry.contact().phone()
                    + "\nNguồn " + entry.contact().source() + " (" + entry.contact().sourceUrl() + ")"
                    + "\nCập nhật bởi " + entry.updatedBy() + " · "
                    + entry.updatedAt().atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate())
                    .collect(java.util.stream.Collectors.joining("\n\n")));
    }

    public List<Draft> drafts(OfficerAuthService.OfficerPrincipal officer) {
        String ward = authorize(officer);
        return jdbc.query("""
                SELECT category, draft, revision, published IS NOT NULL AS is_published
                FROM ward_contact_directory WHERE ward_code = ? ORDER BY category
                """, (rs, row) -> new Draft(rs.getString("category"), read(rs.getString("draft")),
                rs.getLong("revision"), rs.getBoolean("is_published")), ward);
    }

    @Transactional
    public void save(String category, Save input, OfficerAuthService.OfficerPrincipal officer) {
        String ward = authorize(officer);
        requireCategory(category);
        Contact contact = validate(input.contact());
        String payload = write(contact);
        int changed;
        if (input.revision() == 0) {
            changed = jdbc.update("""
                    INSERT INTO ward_contact_directory (ward_code, category, draft, revision)
                    VALUES (?, ?, CAST(? AS JSONB), 1) ON CONFLICT DO NOTHING
                    """, ward, category, payload);
        } else {
            changed = jdbc.update("""
                    UPDATE ward_contact_directory SET draft = CAST(? AS JSONB), revision = revision + 1
                    WHERE ward_code = ? AND category = ? AND revision = ?
                    """, payload, ward, category, input.revision());
        }
        record(changed, ward, category, input.revision(), "SAVE", officer.badgeId());
    }

    @Transactional
    public void publish(String category, long revision, boolean visible, OfficerAuthService.OfficerPrincipal officer) {
        String ward = authorize(officer);
        requireCategory(category);
        int changed = jdbc.update("""
                UPDATE ward_contact_directory
                SET published = CASE WHEN ? THEN draft ELSE NULL END,
                    published_at = CASE WHEN ? THEN now() ELSE NULL END,
                    revision = revision + 1
                WHERE ward_code = ? AND category = ? AND revision = ?
                """, visible, visible, ward, category, revision);
        record(changed, ward, category, revision, visible ? "PUBLISH" : "WITHDRAW", officer.badgeId());
    }

    private void record(int changed, String ward, String category, long revision, String action, String actor) {
        if (changed != 1) {
            throw new BusinessException(ErrorCode.CONFLICT, "Danh bạ đã thay đổi. Hãy tải lại trước khi tiếp tục.");
        }
        jdbc.update("""
                INSERT INTO ward_contact_revisions (ward_code, category, revision, officer_badge_id, action, snapshot)
                SELECT ward_code, category, revision, ?, ?, draft FROM ward_contact_directory
                WHERE ward_code = ? AND category = ? AND revision = ?
                """, actor, action, ward, category, revision + 1);
    }

    private String authorize(OfficerAuthService.OfficerPrincipal officer) {
        if (officer == null) throw new BusinessException(ErrorCode.UNAUTHORIZED, "Vui lòng đăng nhập cán bộ.");
        String ward = normalizeWard(officer.wardCode());
        if (!"OFFICER".equals(officer.role()) || !isPilot(ward)
                || !Set.of(OfficerDeskAuthorization.DESK_UBND_INCIDENT, OfficerDeskAuthorization.DESK_ALL)
                    .contains(officer.deskScope() == null ? "" : officer.deskScope())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Bạn không được phân công quản lý danh bạ tại địa bàn này.");
        }
        return ward;
    }

    private void requireCategory(String category) {
        if (category == null || !CATEGORIES.contains(category)) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Nhóm liên hệ không hợp lệ.");
        }
    }

    private Contact validate(Contact contact) {
        if (contact == null) throw new BusinessException(ErrorCode.INVALID_REQUEST, "Thiếu thông tin liên hệ.");
        String unit = checked(contact.unit(), 160);
        String phone = checked(contact.phone(), 20).replaceAll("[ .()-]", "");
        String source = checked(contact.source(), 240);
        String url = checked(contact.sourceUrl(), 1000);
        String address = contact.address() == null ? "" : contact.address().trim();
        boolean official;
        try {
            URI uri = URI.create(url);
            String host = uri.getHost();
            official = "https".equalsIgnoreCase(uri.getScheme()) && host != null
                    && host.toLowerCase(Locale.ROOT).endsWith(".gov.vn") && uri.getUserInfo() == null;
        } catch (IllegalArgumentException ex) {
            official = false;
        }
        if (!official || !phone.matches("[+]?[0-9]{8,15}") || address.length() > 240
                || contact.verifiedOn() == null || contact.verifiedOn().isAfter(LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Kiểm tra lại số liên hệ, nguồn nhà nước và ngày đối chiếu.");
        }
        return new Contact(unit, phone, address, source, url, contact.verifiedOn());
    }

    private String checked(String raw, int max) {
        if (raw == null || raw.isBlank() || raw.strip().length() > max) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Thiếu thông tin hoặc nội dung vượt giới hạn.");
        }
        return raw.strip();
    }

    private String write(Contact contact) {
        try {
            return json.writeValueAsString(contact);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize ward contact", e);
        }
    }

    private Contact read(String payload) {
        try {
            return json.readValue(payload, Contact.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot read ward contact", e);
        }
    }
}
