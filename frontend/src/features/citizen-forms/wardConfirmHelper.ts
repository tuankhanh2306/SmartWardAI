import type { WardItem } from '../../data/anGiangWards';
import { findNearestWardByCoords } from '../../utils/geoUtils';

export function normalizeWardSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function filterCommuneWards(wards: WardItem[], keyword: string): WardItem[] {
  const normalizedKeyword = normalizeWardSearchText(keyword);
  return wards.filter((ward) => {
    if (!ward || ward.code === 'AG_PROVINCE') return false;
    if (!normalizedKeyword) return true;
    const haystack = normalizeWardSearchText(
      `${ward.name} ${ward.code} ${ward.area || ''} ${ward.officeAddress || ''}`
    );
    return haystack.includes(normalizedKeyword);
  });
}

export function formatDistanceVi(distanceMeters: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return 'chưa rõ khoảng cách';
  }
  if (distanceMeters < 1000) {
    return `cách khoảng ${Math.round(distanceMeters)} m`;
  }
  return `cách khoảng ${(distanceMeters / 1000).toFixed(1)} km`;
}

export function resolveNearestCommuneWard(
  lat: number,
  lon: number,
  allWards: WardItem[]
): { ward: WardItem; distanceMeters: number } {
  const nearest = findNearestWardByCoords(lat, lon);
  const matched = allWards.find((w) => w.code === nearest.ward.code) || nearest.ward;
  return {
    ward: matched,
    distanceMeters: nearest.distanceMeters,
  };
}
