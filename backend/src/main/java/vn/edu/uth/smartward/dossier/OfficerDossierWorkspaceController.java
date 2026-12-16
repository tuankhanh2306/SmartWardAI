package vn.edu.uth.smartward.dossier;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.smartward.audit.AuditService;
import vn.edu.uth.smartward.common.ApiResponse;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.security.OfficerAuthService;
import vn.edu.uth.smartward.vault.VaultController;
import vn.edu.uth.smartward.vault.ZeroTrustVaultService;

import java.time.Instant;

@RestController
@RequestMapping("/api/v1/dossiers/officer/{dossierCode}")
@RequiredArgsConstructor
public class OfficerDossierWorkspaceController {
    private final CitizenDossierService dossiers;
    private final ZeroTrustVaultService vault;
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public record Draft(String note, Integer attachmentIndex, long revision, Instant savedAt) {}
    public record SaveDraft(String note, Integer attachmentIndex, long revision, Instant dossierUpdatedAt) {}
    public record AttachmentRequest(String reference) {}

    @PostMapping("/attachment-preview")
    public ResponseEntity<byte[]> readAttachment(@PathVariable String dossierCode, @RequestBody AttachmentRequest input,
                                                 HttpServletRequest request) {
        var officer = principal(request);
        var dossier = dossiers.requireOfficerWorkspaceDossier(dossierCode, officer);
        if (!dossiers.containsAttachment(dossier, input.reference())) {
            throw new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "Tài liệu không nằm trong danh sách của hồ sơ.");
        }
        byte[] content = vault.readDossierAttachment(dossier.getDossierCode(), input.reference(), officer);
        audit.logAction(officer.badgeId(), officer.wardCode(), "DOSSIER_ATTACHMENT_VIEW", "DOSSIER",
                dossier.getDossierCode(), request.getRemoteAddr(), null);
        return VaultController.inlineDocument(content);
    }

    @GetMapping("/draft")
    public ResponseEntity<ApiResponse<Draft>> getDraft(@PathVariable String dossierCode, HttpServletRequest request) {
        var officer = principal(request);
        var dossier = dossiers.requireOfficerWorkspaceDossier(dossierCode, officer);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(readDraft(dossier, officer)));
    }

    @PutMapping("/draft")
    public ResponseEntity<ApiResponse<Draft>> saveDraft(@PathVariable String dossierCode, @RequestBody SaveDraft input,
                                                        HttpServletRequest request) {
        var officer = principal(request);
        var dossier = dossiers.requireOfficerWorkspaceDossier(dossierCode, officer);
        if (!java.util.Objects.equals(dossier.getUpdatedAt(), input.dossierUpdatedAt())) {
            throw new BusinessException(ErrorCode.CONFLICT, "Hồ sơ đã thay đổi. Vui lòng tải lại hồ sơ.");
        }
        String note = input.note() == null ? "" : input.note().trim();
        if (note.length() > 2000 || input.revision() < 0
                || (input.attachmentIndex() != null && (input.attachmentIndex() < 0 || input.attachmentIndex() > 1000))) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Nội dung nháp hoặc trang tài liệu không hợp lệ.");
        }
        int rows = jdbc.update("""
                INSERT INTO officer_dossier_review_drafts AS draft
                  (dossier_id, officer_badge_id, dossier_version, revision, note, attachment_index)
                SELECT id, ?, version, 1, ?, ? FROM citizen_dossiers
                WHERE id = ? AND version = ? AND (? = 0 OR EXISTS (
                    SELECT 1 FROM officer_dossier_review_drafts
                    WHERE dossier_id = citizen_dossiers.id AND officer_badge_id = ?
                )) FOR UPDATE
                ON CONFLICT (dossier_id, officer_badge_id) DO UPDATE
                SET dossier_version = excluded.dossier_version,
                    revision = CASE WHEN draft.dossier_version = excluded.dossier_version THEN draft.revision + 1 ELSE 1 END,
                    note = excluded.note, attachment_index = excluded.attachment_index, saved_at = now()
                WHERE (draft.dossier_version < excluded.dossier_version AND ? = 0)
                   OR (draft.dossier_version = excluded.dossier_version AND draft.revision = ?)
                """, officer.badgeId(), note, input.attachmentIndex(), dossier.getId(), dossier.getVersion(),
                input.revision(), officer.badgeId(),
                input.revision(), input.revision());
        if (rows != 1) {
            throw new BusinessException(ErrorCode.CONFLICT, "Bản nháp đã thay đổi. Vui lòng mở lại hồ sơ.");
        }
        return getDraft(dossierCode, request);
    }

    private Draft readDraft(CitizenDossier dossier, OfficerAuthService.OfficerPrincipal officer) {
        return jdbc.query("""
                SELECT note, attachment_index, revision, saved_at FROM officer_dossier_review_drafts
                WHERE dossier_id = ? AND officer_badge_id = ? AND dossier_version = ?
                """, (rs, row) -> new Draft(rs.getString("note"), rs.getObject("attachment_index", Integer.class),
                        rs.getLong("revision"), rs.getTimestamp("saved_at").toInstant()),
                dossier.getId(), officer.badgeId(), dossier.getVersion()).stream().findFirst()
                .orElseGet(() -> new Draft("", null, 0, null));
    }

    private OfficerAuthService.OfficerPrincipal principal(HttpServletRequest request) {
        return (OfficerAuthService.OfficerPrincipal) request.getAttribute("officerPrincipal");
    }
}
