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
  if (isTrafficAccidentCategory(incident.category)) {
    return true;
  }
  return hasAnyInjuryWarning(incident);
}
