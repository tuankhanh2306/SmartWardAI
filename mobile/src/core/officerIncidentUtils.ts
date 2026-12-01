/**
 * SmartWard AI Mobile — Pure Helpers for UBND Officer Incident Desk (Phase 1)
 * - Strictly validates real unmasked citizen phone numbers before enabling 1-tap Call.
 * - Detects urgent unclaimed incidents (e.g., TRAFFIC_ACCIDENT, injury mentions) for top-of-queue visibility.
 * - Enforces deskScope parity with Backend OfficerDeskAuthorization.
 * - Resolves authenticated SEC-09 officer incident photo URLs against API base URL.
 */

import type { IssueClusterDto } from '../types/api.types';

export function normalizeCallablePhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('*')) return null;
  const normalized = trimmed.replace(/[\s.\-()]/g, '');
  if (!/^(0|\+84)\d{8,10}$/.test(normalized)) return null;
  return normalized;
}

const INJURY_KEYWORDS = [
  'bị thương',
  'bi thuong',
  'nạn nhân',
  'nan nhan',
  'chảy máu',
  'chay mau',
  'nguy kịch',
  'nguy kich',
  'mắc kẹt',
  'mac ket',
  'bất tỉnh',
  'bat tinh',
  'cấp cứu',
  'cap cuu',
  'người nằm',
  'nguoi nam',
];

export function hasInjuryWarningInReport(description?: string | null): boolean {
  if (!description || typeof description !== 'string') return false;
  const lower = description.toLowerCase();
  return INJURY_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isUrgentUnclaimedIncident(cluster: IssueClusterDto): boolean {
  const status = (cluster.status || 'OPEN').toUpperCase();
  if (status !== 'OPEN') return false;
  const category = (cluster.category || '').toUpperCase();
  if (category === 'TRAFFIC_ACCIDENT') return true;
  if (hasInjuryWarningInReport(cluster.title) || hasInjuryWarningInReport(cluster.descriptionSummary)) {
    return true;
  }
  if (Array.isArray(cluster.reports) && cluster.reports.some((r) => hasInjuryWarningInReport(r.description))) {
    return true;
  }
  return false;
}

export function mapIncidentCategoryLabel(category: string): string {
  switch ((category || '').toUpperCase()) {
    case 'ROAD_DAMAGE':
      return 'Đường / Hạ tầng';
    case 'FLOODING':
      return 'Ngập nước / Thủy lợi';
    case 'LIGHTING_ELECTRICAL':
      return 'Đèn đường / Điện';
    case 'ENVIRONMENT':
      return 'Môi trường / Rác thải';
    case 'ORDER_SECURITY':
      return 'Trật tự đô thị';
    case 'TRAFFIC_ACCIDENT':
    case 'TRAFFIC':
    case 'ACCIDENT':
      return 'Tai nạn giao thông';
    default:
      return category || 'Sự cố hiện trường';
  }
}

export function canOfficerAccessIncidentDesk(deskScope?: string | null): boolean {
  const scope = (deskScope || '').trim().toUpperCase();
  if (!scope || scope === 'ALL_DESKS' || scope === 'UBND_INCIDENT') {
    return true;
  }
  return false;
}

export function canOfficerAccessDossierDesk(deskScope?: string | null): boolean {
  const scope = (deskScope || '').trim().toUpperCase();
  if (!scope || scope === 'ALL_DESKS' || scope === 'TTPVHCC_DOSSIER') {
    return true;
  }
  return false;
}

export function resolveOfficerPhotoUrl(photoUrlOrKey: string, apiBaseUrl: string): string {
  const trimmed = (photoUrlOrKey || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const cleanBase = apiBaseUrl.replace(/\/+$/, '');
  const originBase = cleanBase.replace(/\/api\/v1$/i, '');
  if (trimmed.startsWith('/api/v1/')) {
    return `${originBase}${trimmed}`;
  }
  if (trimmed.startsWith('/issues/')) {
    return `${cleanBase}${trimmed}`;
  }
  return `${cleanBase}/issues/officer/photos/${encodeURIComponent(trimmed)}`;
}

export function formatIncidentTimestamp(iso?: string | null): string {
  if (!iso) return 'Vừa cập nhật';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Vừa cập nhật';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}
