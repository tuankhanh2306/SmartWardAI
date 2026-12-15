import { normalizeVietnameseText, type WardItem } from './angiangWards';

/**
 * Filters administrative wards/communes (excluding provincial rollup `AG_PROVINCE`)
 * with Vietnamese diacritic-insensitive matching for confirmation modal selection.
 */
export function filterCommuneWardsForConfirm(wards: WardItem[], keyword: string): WardItem[] {
  const normKeyword = normalizeVietnameseText(keyword);
  return wards.filter((ward) => {
    if (!ward || ward.code === 'AG_PROVINCE') return false;
    if (!normKeyword) return true;
    return (
      normalizeVietnameseText(ward.name).includes(normKeyword) ||
      normalizeVietnameseText(ward.code).includes(normKeyword) ||
      normalizeVietnameseText(ward.area).includes(normKeyword) ||
      normalizeVietnameseText(ward.officeAddress).includes(normKeyword)
    );
  });
}

/**
 * Formats Haversine distance in meters into concise Vietnamese text.
 */
export function formatDistanceVi(distanceMeters: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return 'chưa rõ khoảng cách';
  }
  if (distanceMeters < 1000) {
    return `cách khoảng ${Math.round(distanceMeters)} m`;
  }
  return `cách khoảng ${(distanceMeters / 1000).toFixed(1)} km`;
}
