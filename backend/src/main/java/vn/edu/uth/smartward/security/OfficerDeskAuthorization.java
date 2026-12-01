package vn.edu.uth.smartward.security;

import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ErrorCode;

/**
 * TASK-062: Same-ward cross-desk authorization guard.
 * Separates TTPVHCC Administrative Dossier Desk (TTPVHCC_DOSSIER) from
 * UBND Field Incident Desk (UBND_INCIDENT) even when both officers belong to the same ward (e.g. AG_P_LONGXUYEN).
 */
public final class OfficerDeskAuthorization {

    public static final String DESK_TTPVHCC_DOSSIER = "TTPVHCC_DOSSIER";
    public static final String DESK_UBND_INCIDENT = "UBND_INCIDENT";
    public static final String DESK_ALL = "ALL_DESKS";
    public static final String DESK_ADMIN_READONLY = "ADMIN_READONLY";

    private OfficerDeskAuthorization() {}

    public static String normalizeScope(String rawScope, String role) {
        if ("ADMIN".equalsIgnoreCase(role)) {
            return DESK_ADMIN_READONLY;
        }
        if (rawScope == null || rawScope.isBlank()) {
            return DESK_ALL;
        }
        String norm = rawScope.trim().toUpperCase();
        if (DESK_TTPVHCC_DOSSIER.equals(norm)
                || DESK_UBND_INCIDENT.equals(norm)
                || DESK_ALL.equals(norm)
                || DESK_ADMIN_READONLY.equals(norm)) {
            return norm;
        }
        return DESK_ALL;
    }

    public static void requireDossierDesk(OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            return;
        }
        if ("ADMIN".equalsIgnoreCase(principal.role())) {
            throw new BusinessException(
                    ErrorCode.FORBIDDEN,
                    "Quản trị viên không có quyền truy cập hoặc xử lý trực tiếp bàn hồ sơ TTHC cấp xã."
            );
        }
        String scope = normalizeScope(principal.deskScope(), principal.role());
        if (!DESK_TTPVHCC_DOSSIER.equals(scope) && !DESK_ALL.equals(scope)) {
            throw new BusinessException(
                    ErrorCode.FORBIDDEN,
                    "TASK-062: Tài khoản " + principal.badgeId()
                            + " thuộc bàn " + scope
                            + " không có quyền thao tác trên bàn Hồ sơ TTHC (TTPVHCC_DOSSIER)."
            );
        }
    }

    public static void requireIncidentDesk(OfficerAuthService.OfficerPrincipal principal) {
        if (principal == null) {
            return;
        }
        if ("ADMIN".equalsIgnoreCase(principal.role())) {
            throw new BusinessException(
                    ErrorCode.FORBIDDEN,
                    "Quản trị viên không có quyền truy cập hoặc xử lý trực tiếp bàn sự cố địa bàn cấp xã."
            );
        }
        String scope = normalizeScope(principal.deskScope(), principal.role());
        if (!DESK_UBND_INCIDENT.equals(scope) && !DESK_ALL.equals(scope)) {
            throw new BusinessException(
                    ErrorCode.FORBIDDEN,
                    "TASK-062: Tài khoản " + principal.badgeId()
                            + " thuộc bàn " + scope
                            + " không có quyền thao tác trên bàn Sự cố Địa bàn (UBND_INCIDENT)."
            );
        }
    }

    public static boolean canAccessIncidentDesk(String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            return false;
        }
        String scope = normalizeScope(rawScope, "OFFICER");
        return DESK_UBND_INCIDENT.equals(scope) || DESK_ALL.equals(scope);
    }
}
