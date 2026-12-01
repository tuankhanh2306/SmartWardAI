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
  'bi thuong',
  'nan nhan',
  'chay mau',
  'nguy kich',
  'mac ket',
  'bat tinh',
  'cap cuu',
  'nguoi nam',
];

const ELECTRICAL_HAZARD_KEYWORDS = [
  'dut day dien',
  'day dien dut',
  'day dien roi',
  'day dien cham dat',
  'chap dien',
  'ro dien',
  'dien ro',
  'dien giat',
  'mat dien nguy hiem',
  'chay tru dien',
  'no tram bien ap',
  'tru dien nga',
  'cot dien nga',
  'cot dien do',
];

const STORM_FLOOD_COLLAPSE_KEYWORDS = [
  'sap nha',
  'sap tuong',
  'sup lun',
  'loc xoay',
  'mua bao',
  'con bao',
  'bao lon',
  'gio bao',
  'bao lu',
  'sau bao',
  'bao so',
  'cay de',
  'ngap sau',
  'nuoc xiet',
  'sat lo',
  'vo de',
  'toc mai',
];

export function hasStormWordWithDiacritic(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const tokens = raw
    .normalize('NFC')
    .toLowerCase()
    .split(/[^0-9a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+/);
  return tokens.includes('bão');
}

export function normalizeForUrgencyKeyword(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function hasInjuryWarningInReport(description?: string | null): boolean {
  const lower = normalizeForUrgencyKeyword(description);
  if (!lower) return false;
  return INJURY_KEYWORDS.some((kw) => lower.includes(kw));
}

export function classifyUrgencyReason(cluster: IssueClusterDto): string | null {
  const category = (cluster.category || '').toUpperCase();
  if (category === 'TRAFFIC_ACCIDENT' || category === 'TRAFFIC' || category === 'ACCIDENT') {
    return 'Tai nạn giao thông';
  }
  if (
    hasInjuryWarningInReport(cluster.title) ||
    hasInjuryWarningInReport(cluster.descriptionSummary) ||
    (Array.isArray(cluster.reports) && cluster.reports.some((r) => hasInjuryWarningInReport(r.description)))
  ) {
    return 'Có người bị thương / cần cứu hộ';
  }
  const combined = [
    cluster.title,
    cluster.descriptionSummary,
    ...(Array.isArray(cluster.reports) ? cluster.reports.map((r) => r.description) : []),
  ]
    .filter(Boolean)
    .join(' ');
  const haystack = normalizeForUrgencyKeyword(combined);
  if (!haystack) return null;
  if (ELECTRICAL_HAZARD_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'Sự cố điện nguy hiểm';
  }
  if (
    hasStormWordWithDiacritic(combined) ||
    STORM_FLOOD_COLLAPSE_KEYWORDS.some((kw) => haystack.includes(kw))
  ) {
    return 'Bão / ngập sâu / sập đổ';
  }
  return null;
}

export function isUrgentUnclaimedIncident(cluster: IssueClusterDto): boolean {
  const status = (cluster.status || 'OPEN').toUpperCase();
  if (status !== 'OPEN') return false;
  return classifyUrgencyReason(cluster) !== null;
}

export function extractUrgentAlertClusterCode(
  data: Record<string, unknown> | null | undefined
): string | null {
  if (!data || typeof data !== 'object') return null;
  const type = typeof data.type === 'string' ? data.type.trim().toUpperCase() : '';
  const clusterCode = typeof data.clusterCode === 'string' ? data.clusterCode.trim() : '';
  if (type === 'URGENT_INCIDENT_ALERT' && clusterCode) {
    return clusterCode;
  }
  return null;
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
