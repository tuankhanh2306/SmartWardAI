/**
 * SmartWard AI Web — Pure Helpers for UBND Officer Incident Desk
 * Synchronized 1:1 with Mobile `mobile/src/core/officerIncidentUtils.ts`:
 * - Strictly validates real unmasked citizen phone numbers before enabling 1-tap Call.
 * - Detects injury/rescue keywords in citizen descriptions for prominent warning badges.
 * - Identifies urgent unclaimed incidents (TRAFFIC_ACCIDENT or injury reports in PENDING/OPEN state)
 *   for top-of-queue visibility ("Khẩn cấp chưa nhận").
 */

export interface IncidentLikeForUrgency {
  id?: string;
  clusterCode?: string;
  category?: string;
  status?: string;
  title?: string;
  description?: string;
  descriptionSummary?: string;
  reports?: Array<{ description?: string | null }>;
}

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
  'chap dien',
  'ro dien',
  'dien giat',
  'mat dien nguy hiem',
  'chay tru dien',
  'dien ro',
  'no tram bien ap',
  'tru dien nga',
];

const STORM_FLOOD_COLLAPSE_KEYWORDS = [
  'sap nha',
  'sap tuong',
  'sup lun',
  'loc xoay',
  'bao',
  'cay de',
  'ngap sau',
  'nuoc xiet',
  'sat lo',
  'vo de',
  'toc mai',
];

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

export function classifyUrgencyReason(incident: IncidentLikeForUrgency): string | null {
  if (isTrafficAccidentCategory(incident.category)) {
    return 'Tai nạn giao thông';
  }
  if (hasAnyInjuryWarning(incident)) {
    return 'Có người bị thương / cần cứu hộ';
  }
  const combined = [
    incident.title,
    incident.description,
    incident.descriptionSummary,
    ...(Array.isArray(incident.reports) ? incident.reports.map((r) => r?.description) : []),
  ]
    .filter(Boolean)
    .join(' ');
  const haystack = normalizeForUrgencyKeyword(combined);
  if (!haystack) return null;
  if (ELECTRICAL_HAZARD_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'Sự cố điện nguy hiểm';
  }
  if (STORM_FLOOD_COLLAPSE_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'Bão / ngập sâu / sập đổ';
  }
  return null;
}

export function isTrafficAccidentCategory(category?: string | null): boolean {
  const normalized = (category || '').trim().toUpperCase();
  return (
    normalized === 'TRAFFIC_ACCIDENT' ||
    normalized === 'TRAFFIC' ||
    normalized === 'ACCIDENT' ||
    normalized.includes('TAI NẠN') ||
    normalized.includes('TAI NAN')
  );
}

export function hasAnyInjuryWarning(incident: IncidentLikeForUrgency): boolean {
  if (
    hasInjuryWarningInReport(incident.title) ||
    hasInjuryWarningInReport(incident.description) ||
    hasInjuryWarningInReport(incident.descriptionSummary)
  ) {
    return true;
  }
  if (
    Array.isArray(incident.reports) &&
    incident.reports.some((r) => hasInjuryWarningInReport(r?.description))
  ) {
    return true;
  }
  return false;
}

export function isUrgentUnclaimedIncident(incident: IncidentLikeForUrgency): boolean {
  const status = (incident.status || 'PENDING').trim().toUpperCase();
  if (status !== 'OPEN' && status !== 'PENDING') {
    return false;
  }
  return classifyUrgencyReason(incident) !== null;
}
