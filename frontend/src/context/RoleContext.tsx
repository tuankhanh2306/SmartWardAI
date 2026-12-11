import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export type UserRole = 'citizen' | 'officer' | 'admin' | 'CITIZEN' | 'OFFICER' | 'ADMIN' | null;
export type OfficerAgencyType = 'UBND' | 'CONG_AN' | 'PROVINCE_ADMIN';

export type OfficerDeskScope = 'TTPVHCC_DOSSIER' | 'UBND_INCIDENT' | 'ALL_DESKS' | 'ADMIN_READONLY';

export interface OfficerProfile {
  name: string;
  title: string;
  badgeId: string;
  wardCode: string;
  role: 'OFFICER' | 'ADMIN';
  deskScope: OfficerDeskScope;
  agencyType: OfficerAgencyType;
  department: string;
  avatarText: string;
  mustChangePin?: boolean;
}

export interface CitizenProfile {
  name: string;
  cccd: string;
  phone: string;
}

interface RoleContextType {
  role: UserRole;
  isOfficer: boolean;
  isAdmin: boolean;
  isCitizen: boolean;
  isHydratingSession: boolean;
  officerProfile: OfficerProfile;
  citizenProfile: CitizenProfile;
  sessionSecondsLeft: number;
  sessionWarningActive: boolean;
  sessionMessage: string | null;
  lastAuthError: string | null;
  clearSessionMessage: () => void;
  clearLastAuthError: () => void;
  extendSession: () => void;
  hydrateSessionFromServer: () => Promise<UserRole>;
  enterAsCitizen: (redirectPath?: string) => void;
  loginOfficer: (badgeId?: string, pin?: string) => Promise<boolean>;
  loginAsOfficer: (badgeId?: string, pin?: string) => Promise<boolean>;
  changeOfficerPin: (
    badgeId: string,
    currentPin: string,
    newPin: string,
    confirmPin: string
  ) => Promise<{ success: boolean; message: string }>;
  logout: (reason?: string) => void;
  logoutToCitizen: () => void;
  setRole: (role: UserRole) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

export const ROLE_STORAGE_KEY = 'smartward_user_role';
export const OFFICER_TOKEN_KEY = 'smartward_officer_token';
export const OFFICER_BADGE_KEY = 'smartward_officer_badge';
export const OFFICER_PROFILE_KEY = 'smartward_officer_profile';
export const SESSION_EXPIRES_KEY = 'smartward_session_expires_at';
export const INACTIVITY_EXPIRES_KEY = 'smartward_inactivity_expires_at';

// Citizen: 30-Minute Sliding Session Limit (1800s)
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
// Officer & Admin: 15-Minute Inactivity Lockout (900s) + 8-Hour JWT TTL
export const OFFICER_INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
export const WARNING_THRESHOLD_SEC = 60;

export const getAuthEndpoint = (path: string): string => {
  const base =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL
      ? String((import.meta as any).env.VITE_API_BASE_URL).replace(/\/+$/, '')
      : '/api/v1';
  return `${base}${path.startsWith('/') ? path : '/' + path}`;
};

export const getOfficerSessionToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage?.getItem(OFFICER_TOKEN_KEY) || null;
};

export const setOfficerSessionToken = (token: string): void => {
  if (typeof window === 'undefined') return;
  window.sessionStorage?.setItem(OFFICER_TOKEN_KEY, token);
  // Remove any legacy token in localStorage so token lives strictly in sessionStorage
  window.localStorage?.removeItem(OFFICER_TOKEN_KEY);
};

export const clearOfficerSessionToken = (): void => {
  if (typeof window === 'undefined') return;
  window.sessionStorage?.removeItem(OFFICER_TOKEN_KEY);
  window.sessionStorage?.removeItem(INACTIVITY_EXPIRES_KEY);
  window.localStorage?.removeItem(OFFICER_TOKEN_KEY);
};

export const encodeUtf8Base64 = (str: string): string => {
  try {
    return btoa(
      encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
        String.fromCharCode(parseInt(p1, 16))
      )
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  } catch {
    return 'eyJzdWIiOiJPRkZJQ0VSIn0';
  }
};

export const decodeJwtPayloadUtf8 = (token: string): Record<string, any> | null => {
  try {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const binary = atob(padded);
    const jsonStr = decodeURIComponent(
      Array.from(binary, (c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
};

/**
 * Requirement 1: Client decodes JWT (Base64URL UTF-8) strictly to read `exp`.
 */
export const readJwtExpirationEpochSec = (token: string | null): number | null => {
  if (!token) return null;
  const payload = decodeJwtPayloadUtf8(token);
  if (!payload || typeof payload.exp !== 'number') return null;
  return payload.exp;
};

export const resolveAgencyType = (badgeId: string, role: 'OFFICER' | 'ADMIN'): OfficerAgencyType => {
  if (role === 'ADMIN') return 'PROVINCE_ADMIN';
  const upper = (badgeId || '').toUpperCase();
  if (upper.startsWith('CA-') || upper.includes('CONGAN')) return 'CONG_AN';
  return 'UBND';
};

export const resolveDeskScope = (
  rawScope: string | undefined,
  badgeId: string,
  role: 'OFFICER' | 'ADMIN'
): OfficerDeskScope => {
  if (role === 'ADMIN') return 'ADMIN_READONLY';
  const norm = (rawScope || '').trim().toUpperCase();
  if (norm === 'TTPVHCC_DOSSIER' || norm === 'UBND_INCIDENT' || norm === 'ALL_DESKS' || norm === 'ADMIN_READONLY') {
    return norm;
  }
  const upperBadge = (badgeId || '').trim().toUpperCase();
  if (upperBadge === 'CC-AG-8942') return 'TTPVHCC_DOSSIER';
  if (upperBadge === 'CC-AG-1001') return 'UBND_INCIDENT';
  return 'ALL_DESKS';
};

export const buildOfficerProfileFromData = (data: {
  badgeId: string;
  fullName?: string;
  wardCode?: string;
  role?: string;
  deskScope?: string;
  mustChangePin?: boolean;
}): OfficerProfile => {
  const normalizedBadge = (data.badgeId || 'CC-AG-8942').trim().toUpperCase();
  const resolvedRole: 'OFFICER' | 'ADMIN' =
    (data.role || '').toUpperCase() === 'ADMIN' || normalizedBadge.startsWith('ADM-')
      ? 'ADMIN'
      : 'OFFICER';
  const resolvedWard =
    resolvedRole === 'ADMIN'
      ? 'AG_PROVINCE'
      : data.wardCode && data.wardCode !== 'AG_PROVINCE'
      ? data.wardCode
      : normalizedBadge.startsWith('CB-')
      ? normalizedBadge.substring(3)
      : 'AG_P_LONGXUYEN';

  const fullName =
    data.fullName ||
    (normalizedBadge === 'CC-AG-8942'
      ? 'Trần Quốc Bảo — Cán bộ Tư pháp - Hộ tịch'
      : normalizedBadge === 'CC-AG-1001'
      ? 'Nguyễn Thị Minh Khai — Cán bộ Địa chính - Đô thị'
      : normalizedBadge === 'ADM-AG-0002'
      ? 'Phạm Minh Quân — Phó Quản trị viên Kiểm soát TTHC'
      : resolvedRole === 'ADMIN'
      ? 'Lê Văn Quản Trị — Quản trị viên hệ thống SmartWard'
      : `Cán bộ Tiếp nhận Một Cửa — ${resolvedWard}`);

  const agencyType = resolveAgencyType(normalizedBadge, resolvedRole);
  const deskScope = resolveDeskScope(data.deskScope, normalizedBadge, resolvedRole);
  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(-2)
    .join('')
    .toUpperCase();

  return {
    name: fullName,
    title:
      resolvedRole === 'ADMIN'
        ? 'Quản trị viên Hệ thống Cấp Tỉnh'
        : deskScope === 'TTPVHCC_DOSSIER'
        ? 'Cán bộ TTPVHCC (Tiếp nhận & Kiểm tra hồ sơ TTHC)'
        : deskScope === 'UBND_INCIDENT'
        ? 'Cán bộ UBND (Tiếp nhận & Xử lý sự cố địa bàn)'
        : agencyType === 'CONG_AN'
        ? 'Cán bộ Công an Cấp Xã (Cư trú & ANTT)'
        : 'Chuyên viên Tiếp nhận & Trả kết quả (UBND Cấp Xã)',
    badgeId: normalizedBadge,
    wardCode: resolvedWard,
    role: resolvedRole,
    deskScope,
    agencyType,
    department:
      resolvedRole === 'ADMIN'
        ? 'Trung tâm Quản trị TTHC Tỉnh An Giang (AG_PROVINCE)'
        : agencyType === 'CONG_AN'
        ? `Công an ${resolvedWard}`
        : `UBND ${resolvedWard}`,
    avatarText: initials || (resolvedRole === 'ADMIN' ? 'QT' : 'CB'),
    mustChangePin: data.mustChangePin,
  };
};

const DEFAULT_OFFICER_PROFILE: OfficerProfile = buildOfficerProfileFromData({
  badgeId: 'CC-AG-8942',
  fullName: 'Trần Quốc Bảo — Cán bộ Tư pháp - Hộ tịch',
  wardCode: 'AG_P_LONGXUYEN',
  role: 'OFFICER',
});

const DEFAULT_CITIZEN_PROFILE: CitizenProfile = {
  name: 'Nguyễn Văn An',
  cccd: '079095012345',
  phone: '0908123456',
};

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export const RoleProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const [isHydratingSession, setIsHydratingSession] = useState<boolean>(() => {
    return Boolean(getOfficerSessionToken());
  });

  const [officerProfile, setOfficerProfile] = useState<OfficerProfile>(() => {
    try {
      const saved = localStorage.getItem(OFFICER_PROFILE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return buildOfficerProfileFromData({
          badgeId: parsed.badgeId,
          fullName: parsed.name,
          wardCode: parsed.wardCode,
          role: parsed.role,
          mustChangePin: parsed.mustChangePin,
        });
      }
    } catch {
      // ignore display cache parse error
    }
    return DEFAULT_OFFICER_PROFILE;
  });

  // Requirement 1: Never use localStorage as authorization source of truth.
  // Officer/Admin sessions require a valid token in sessionStorage and are verified via GET /api/v1/auth/officer/me.
  const [role, setRoleState] = useState<UserRole>(() => {
    try {
      const token = getOfficerSessionToken();
      if (token && !token.startsWith('pending_sync_')) {
        const expSec = readJwtExpirationEpochSec(token);
        if (expSec && expSec * 1000 <= Date.now()) {
          clearOfficerSessionToken();
          return null;
        }
        // Display cache hint only until /api/v1/auth/officer/me completes hydration
        const cachedProfileRaw = localStorage.getItem(OFFICER_PROFILE_KEY);
        if (cachedProfileRaw) {
          const parsed = JSON.parse(cachedProfileRaw);
          if (parsed?.role === 'ADMIN') return 'admin';
        }
        return 'officer';
      }

      // Default to Citizen without login so non-tech-savvy citizens can use the portal immediately
      localStorage.setItem(ROLE_STORAGE_KEY, 'citizen');
      const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
      const expiresAt = expiresAtStr ? parseInt(expiresAtStr, 10) : NaN;
      if (isNaN(expiresAt) || Date.now() >= expiresAt) {
        localStorage.setItem(SESSION_EXPIRES_KEY, String(Date.now() + SESSION_TIMEOUT_MS));
      }
      return 'citizen';
    } catch {
      return 'citizen';
    }
  });

  const [sessionSecondsLeft, setSessionSecondsLeft] = useState<number>(() => {
    try {
      const token = getOfficerSessionToken();
      if (token) {
        const inactStr = sessionStorage.getItem(INACTIVITY_EXPIRES_KEY);
        const inactAt = inactStr ? parseInt(inactStr, 10) : Date.now() + OFFICER_INACTIVITY_TIMEOUT_MS;
        return Math.max(0, Math.floor((inactAt - Date.now()) / 1000));
      }
      const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
      if (!expiresAtStr) return 0;
      const expiresAt = parseInt(expiresAtStr, 10);
      if (isNaN(expiresAt) || Date.now() >= expiresAt) return 0;
      return Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    } catch {
      return 0;
    }
  });

  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [lastAuthError, setLastAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [citizenProfile] = useState<CitizenProfile>(DEFAULT_CITIZEN_PROFILE);

  const clearSessionMessage = () => setSessionMessage(null);
  const clearLastAuthError = () => setLastAuthError(null);

  const wipeLocalSessionStorage = useCallback(() => {
    clearOfficerSessionToken();
    localStorage.removeItem(ROLE_STORAGE_KEY);
    localStorage.removeItem(OFFICER_BADGE_KEY);
    localStorage.removeItem(OFFICER_PROFILE_KEY);
    localStorage.removeItem(SESSION_EXPIRES_KEY);
  }, []);

  // Requirement 6: Logout calls POST /api/v1/auth/officer/logout (best-effort), resets role to default citizen, and opens /login for staff re-auth
  const logout = useCallback(
    (reason?: string) => {
      const token = getOfficerSessionToken();
      const wasStaff = Boolean(token);
      wipeLocalSessionStorage();
      const nextCitizenExpires = Date.now() + SESSION_TIMEOUT_MS;
      localStorage.setItem(ROLE_STORAGE_KEY, 'citizen');
      localStorage.setItem(SESSION_EXPIRES_KEY, String(nextCitizenExpires));
      setRoleState('citizen');
      setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
      if (reason) {
        setSessionMessage(reason);
      }
      if (token) {
        fetch(getAuthEndpoint('/auth/officer/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {
          // Best-effort network call; local session is already wiped
        });
      }
      navigate(wasStaff ? '/login' : '/citizen', { replace: true });
    },
    [navigate, wipeLocalSessionStorage]
  );

  const logoutToCitizen = useCallback(() => {
    const token = getOfficerSessionToken();
    wipeLocalSessionStorage();
    const nextCitizenExpires = Date.now() + SESSION_TIMEOUT_MS;
    localStorage.setItem(ROLE_STORAGE_KEY, 'citizen');
    localStorage.setItem(SESSION_EXPIRES_KEY, String(nextCitizenExpires));
    setRoleState('citizen');
    setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
    setSessionMessage(null);
    if (token) {
      fetch(getAuthEndpoint('/auth/officer/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Best-effort network call
      });
    }
    navigate('/citizen', { replace: true });
  }, [navigate, wipeLocalSessionStorage]);

  const applyOfficerSession = useCallback(
    (profile: OfficerProfile, token: string) => {
      const normalizedRole: UserRole = profile.role === 'ADMIN' ? 'admin' : 'officer';
      const inactivityExpiresAt = Date.now() + OFFICER_INACTIVITY_TIMEOUT_MS;
      const jwtExpSec = readJwtExpirationEpochSec(token);
      const jwtExpiresAtMs = jwtExpSec ? jwtExpSec * 1000 : Date.now() + 8 * 3600 * 1000;

      // Token in sessionStorage
      setOfficerSessionToken(token);
      sessionStorage.setItem(INACTIVITY_EXPIRES_KEY, String(inactivityExpiresAt));

      // Display cache only in localStorage
      localStorage.setItem(OFFICER_PROFILE_KEY, JSON.stringify(profile));
      localStorage.setItem(OFFICER_BADGE_KEY, profile.badgeId);
      localStorage.setItem(ROLE_STORAGE_KEY, normalizedRole);
      localStorage.setItem(SESSION_EXPIRES_KEY, String(jwtExpiresAtMs));

      setOfficerProfile(profile);
      setRoleState(normalizedRole);
      setSessionSecondsLeft(Math.floor(OFFICER_INACTIVITY_TIMEOUT_MS / 1000));
      setSessionMessage(null);
      setAuthModalOpen(false);
    },
    []
  );

  // Requirement 1: Restore session after F5 by calling GET /api/v1/auth/officer/me
  const hydrateSessionFromServer = useCallback(async (): Promise<UserRole> => {
    const token = getOfficerSessionToken();
    if (!token || token.startsWith('pending_sync_')) {
      setIsHydratingSession(false);
      return role;
    }

    // 1. Check JWT exp on client first
    const expSec = readJwtExpirationEpochSec(token);
    if (expSec && expSec * 1000 <= Date.now()) {
      setIsHydratingSession(false);
      logout('Phiên đăng nhập đã hết thời hạn hiệu lực (8 giờ). Vui lòng đăng nhập lại.');
      return null;
    }

    try {
      const res = await fetch(getAuthEndpoint('/auth/officer/me'), {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json?.data;
        if (data && data.badgeId) {
          const verifiedProfile = buildOfficerProfileFromData({
            badgeId: data.badgeId,
            fullName: data.fullName,
            wardCode: data.wardCode,
            role: data.role,
            deskScope: data.deskScope,
            mustChangePin: data.mustChangePin,
          });
          applyOfficerSession(verifiedProfile, token);
          setIsHydratingSession(false);
          return verifiedProfile.role === 'ADMIN' ? 'admin' : 'officer';
        }
      } else if (res.status === 401 || res.status === 403) {
        setIsHydratingSession(false);
        logout('Phiên làm việc đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
        return null;
      }
    } catch {
      setIsHydratingSession(false);
      logout('Không thể xác minh phiên làm việc với máy chủ xác thực.');
      return null;
    }

    setIsHydratingSession(false);
    return role;
  }, [applyOfficerSession, logout, role]);

  // Trigger /api/v1/auth/officer/me hydration on mount (F5 reload) and when storage is tampered
  useEffect(() => {
    const token = getOfficerSessionToken();
    if (token) {
      hydrateSessionFromServer();
    } else {
      setIsHydratingSession(false);
    }
  }, []);

  // Extend session (when user clicks "Tiếp tục?" on warning prompt or via sliding activity)
  const extendSession = useCallback(() => {
    if (!role) return;
    if (role === 'citizen' || role === 'CITIZEN') {
      const nextExpires = Date.now() + SESSION_TIMEOUT_MS;
      localStorage.setItem(SESSION_EXPIRES_KEY, String(nextExpires));
      setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
    } else if (role === 'officer' || role === 'OFFICER' || role === 'admin' || role === 'ADMIN') {
      const nextInactivity = Date.now() + OFFICER_INACTIVITY_TIMEOUT_MS;
      sessionStorage.setItem(INACTIVITY_EXPIRES_KEY, String(nextInactivity));
      setSessionSecondsLeft(Math.floor(OFFICER_INACTIVITY_TIMEOUT_MS / 1000));
    }
  }, [role]);

  // Enter as Citizen: 30-minute sliding session
  const enterAsCitizen = (redirectPath?: string) => {
    const expiresAt = Date.now() + SESSION_TIMEOUT_MS;
    wipeLocalSessionStorage();
    localStorage.setItem(ROLE_STORAGE_KEY, 'citizen');
    localStorage.setItem(SESSION_EXPIRES_KEY, String(expiresAt));

    setRoleState('citizen');
    setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
    setSessionMessage(null);
    navigate(redirectPath || '/citizen', { replace: true });
  };

  // Login as Officer or Admin (preserves exact backend lockout / PIN expiry message in lastAuthError)
  const loginOfficer = async (badgeId?: string, pin?: string): Promise<boolean> => {
    const normalizedBadge = (badgeId || '').trim().toUpperCase();
    const cleanPin = (pin || '').trim();
    setLastAuthError(null);

    if (!normalizedBadge || !cleanPin) {
      setLastAuthError('Vui lòng nhập đầy đủ mã công chức và mã PIN.');
      return false;
    }

    try {
      const endpoint = getAuthEndpoint('/auth/officer/login');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ badgeId: normalizedBadge, pin: cleanPin }),
      });

      if (res.ok) {
        const json = await res.json();
        const data = json?.data;
        if (data && data.token && !data.token.startsWith('pending_sync_')) {
          const newProfile = buildOfficerProfileFromData({
            badgeId: data.badgeId || normalizedBadge,
            fullName: data.fullName,
            wardCode: data.wardCode,
            role: data.role,
            deskScope: data.deskScope,
            mustChangePin: data.mustChangePin,
          });
          setLastAuthError(null);
          applyOfficerSession(newProfile, data.token);
          return true;
        }
      } else if (res.status === 401 || res.status === 403 || res.status === 429) {
        const errJson = await res.json().catch(() => null);
        setLastAuthError(
          errJson?.message || 'Mã thẻ hoặc mã PIN không chính xác.'
        );
        return false;
      }
    } catch (err) {
      console.warn('Backend authentication server unreachable:', err);
      setLastAuthError('Không thể kết nối máy chủ xác thực. Vui lòng thử lại.');
    }

    return false;
  };

  const loginAsOfficer = loginOfficer;

  const changeOfficerPin = async (
    badgeId: string,
    currentPin: string,
    newPin: string,
    confirmPin: string
  ): Promise<{ success: boolean; message: string }> => {
    const normalizedBadge = (badgeId || '').trim().toUpperCase();
    const cleanCurrentPin = (currentPin || '').trim();
    const cleanNewPin = (newPin || '').trim();
    const cleanConfirmPin = (confirmPin || '').trim();

    if (!normalizedBadge) {
      return { success: false, message: 'Vui lòng nhập mã công chức.' };
    }
    if (!cleanCurrentPin) {
      return { success: false, message: 'Vui lòng nhập mã PIN hiện tại.' };
    }
    if (!cleanNewPin) {
      return { success: false, message: 'Vui lòng nhập mã PIN mới.' };
    }
    if (cleanNewPin !== cleanConfirmPin) {
      return { success: false, message: 'Xác nhận mã PIN mới không khớp.' };
    }
    if (cleanNewPin.length < 6 || cleanNewPin.length > 32) {
      return { success: false, message: 'Mã PIN mới phải từ 6 đến 32 ký tự (không dùng PIN ngắn 4 số).' };
    }
    if (cleanNewPin === cleanCurrentPin) {
      return { success: false, message: 'Mã PIN mới không được trùng với mã PIN hiện tại.' };
    }

    try {
      const token = getOfficerSessionToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token && !token.startsWith('pending_sync_')) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(getAuthEndpoint('/auth/officer/change-pin'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          badgeId: normalizedBadge,
          currentPin: cleanCurrentPin,
          newPin: cleanNewPin,
          confirmPin: cleanConfirmPin,
        }),
      });

      if (res.ok) {
        if (token && token === getOfficerSessionToken() && officerProfile.badgeId === normalizedBadge) {
          const renewed = await loginOfficer(normalizedBadge, cleanNewPin);
          if (!renewed && token === getOfficerSessionToken()) {
            const message = 'Đổi mã PIN thành công. Vui lòng đăng nhập lại bằng mã PIN mới.';
            logout(message);
            return { success: true, message };
          }
        }
        return {
          success: true,
          message: 'Đổi mã PIN thành công. Vui lòng ghi nhớ mã PIN mới.',
        };
      } else if (res.status === 401 || res.status === 400 || res.status === 403) {
        const errJson = await res.json().catch(() => null);
        return {
          success: false,
          message: errJson?.message || 'Mã PIN hiện tại không chính xác hoặc không hợp lệ.',
        };
      }
    } catch (err) {
      console.warn('Backend unavailable during change-pin:', err);
    }

    return {
      success: false,
      message: 'Không thể kết nối máy chủ xác thực để đổi mã PIN.',
    };
  };

  const setRole = (newRole: UserRole) => {
    if (newRole === 'officer' || newRole === 'OFFICER' || newRole === 'admin' || newRole === 'ADMIN') {
      const token = getOfficerSessionToken();
      if (!token || token.startsWith('pending_sync_')) {
        setAuthModalOpen(true);
        return;
      }
      hydrateSessionFromServer();
    } else if (newRole === 'citizen' || newRole === 'CITIZEN') {
      enterAsCitizen();
    } else {
      logout();
    }
  };

  // Requirement 4: Sliding activity listener for Citizen (5m) and Officer/Admin (15m inactivity lock)
  useEffect(() => {
    if (!role) return;

    let lastActivityReset = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityReset < 3000) return;
      lastActivityReset = now;

      if (role === 'citizen' || role === 'CITIZEN') {
        const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
        const expiresAt = expiresAtStr ? parseInt(expiresAtStr, 10) : 0;
        const remainingSec = Math.floor((expiresAt - now) / 1000);
        // Auto-slide while above the 60s warning threshold; once inside the final 60s, ask "Tiếp tục?"
        if (remainingSec > WARNING_THRESHOLD_SEC) {
          const nextExpires = now + SESSION_TIMEOUT_MS;
          localStorage.setItem(SESSION_EXPIRES_KEY, String(nextExpires));
          setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
        }
      } else if (role === 'officer' || role === 'OFFICER' || role === 'admin' || role === 'ADMIN') {
        const inactStr = sessionStorage.getItem(INACTIVITY_EXPIRES_KEY);
        const inactAt = inactStr ? parseInt(inactStr, 10) : 0;
        const remainingSec = Math.floor((inactAt - now) / 1000);
        if (remainingSec > WARNING_THRESHOLD_SEC) {
          const nextInactivity = now + OFFICER_INACTIVITY_TIMEOUT_MS;
          sessionStorage.setItem(INACTIVITY_EXPIRES_KEY, String(nextInactivity));
          setSessionSecondsLeft(Math.floor(OFFICER_INACTIVITY_TIMEOUT_MS / 1000));
        }
      }
    };

    window.addEventListener('mousedown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true });

    return () => {
      window.removeEventListener('mousedown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity);
    };
  }, [role]);

  // Countdown tick every 1 second for both Citizen (5m sliding) and Officer/Admin (15m inactivity + 8h JWT exp)
  useEffect(() => {
    if (!role) {
      setSessionSecondsLeft(0);
      return;
    }

    const checkInterval = setInterval(() => {
      const now = Date.now();

      if (role === 'officer' || role === 'OFFICER' || role === 'admin' || role === 'ADMIN') {
        const token = getOfficerSessionToken();
        if (!token) {
          clearInterval(checkInterval);
          logout('Phiên đăng nhập không tồn tại hoặc đã kết thúc. Vui lòng đăng nhập lại.');
          return;
        }

        // 1. Check 8-hour JWT exp
        const expSec = readJwtExpirationEpochSec(token);
        if (expSec && expSec * 1000 <= now) {
          clearInterval(checkInterval);
          logout('Phiên làm việc 8 giờ (JWT) đã hết hạn. Vui lòng đăng nhập lại.');
          return;
        }

        // 2. Check 15-minute inactivity lockout
        const inactStr = sessionStorage.getItem(INACTIVITY_EXPIRES_KEY);
        const inactAt = inactStr ? parseInt(inactStr, 10) : now + OFFICER_INACTIVITY_TIMEOUT_MS;
        if (!inactStr) {
          sessionStorage.setItem(INACTIVITY_EXPIRES_KEY, String(inactAt));
        }
        const remainingSec = Math.max(0, Math.floor((inactAt - now) / 1000));
        setSessionSecondsLeft(remainingSec);

        if (remainingSec <= 0) {
          clearInterval(checkInterval);
          logout('Phiên công vụ đã tự động khóa do không hoạt động quá 15 phút để bảo vệ dữ liệu.');
        }
        return;
      }

      // Citizen 30-minute privacy refresh (clears local PII drafts without forcing login)
      const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
      if (!expiresAtStr) {
        const renewed = now + SESSION_TIMEOUT_MS;
        localStorage.setItem(SESSION_EXPIRES_KEY, String(renewed));
        setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
        return;
      }

      const expiresAt = parseInt(expiresAtStr, 10);
      const remainingSeconds = Math.max(0, Math.floor((expiresAt - now) / 1000));
      setSessionSecondsLeft(remainingSeconds);

      if (remainingSeconds <= 0) {
        try {
          Object.keys(sessionStorage).forEach((k) => {
            if (k.startsWith('smartward_draft') || k.includes('pii')) {
              sessionStorage.removeItem(k);
            }
          });
        } catch {
          // ignore storage access errors
        }
        const renewed = now + SESSION_TIMEOUT_MS;
        localStorage.setItem(SESSION_EXPIRES_KEY, String(renewed));
        setSessionSecondsLeft(Math.floor(SESSION_TIMEOUT_MS / 1000));
        setSessionMessage('Đã làm mới phiên làm việc 30 phút để bảo vệ dữ liệu cá nhân trên thiết bị.');
      }
    }, 1000);

    return () => clearInterval(checkInterval);
  }, [role, logout]);

  // Handle global 401 logout events from Axios client
  useEffect(() => {
    const handleRemoteLogout = () => {
      logout('Phiên làm việc đã bị thu hồi hoặc hết hạn (401 Unauthorized). Vui lòng đăng nhập lại.');
    };
    window.addEventListener('smartward_auth_logout', handleRemoteLogout);
    return () => window.removeEventListener('smartward_auth_logout', handleRemoteLogout);
  }, [logout]);

  const isOfficer = role === 'officer' || role === 'OFFICER';
  const isAdmin = role === 'admin' || role === 'ADMIN';
  const isCitizen = role === 'citizen' || role === 'CITIZEN';
  const sessionWarningActive =
    Boolean(role) && sessionSecondsLeft > 0 && sessionSecondsLeft <= WARNING_THRESHOLD_SEC;

  return (
    <RoleContext.Provider
      value={{
        role,
        isOfficer,
        isAdmin,
        isCitizen,
        isHydratingSession,
        officerProfile,
        citizenProfile,
        sessionSecondsLeft,
        sessionWarningActive,
        sessionMessage,
        lastAuthError,
        clearSessionMessage,
        clearLastAuthError,
        extendSession,
        hydrateSessionFromServer,
        enterAsCitizen,
        loginOfficer,
        loginAsOfficer,
        changeOfficerPin,
        logout,
        logoutToCitizen,
        setRole,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
};

export const useRole = (): RoleContextType => {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
};
