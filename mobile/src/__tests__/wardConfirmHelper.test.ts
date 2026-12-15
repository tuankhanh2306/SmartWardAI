import { describe, expect, it } from 'vitest';
import { AN_GIANG_WARDS, findNearestWardByGps } from '../core/angiangWards';
import {
  filterCommuneWardsForConfirm,
  formatDistanceVi,
} from '../core/wardConfirmHelper';

describe('Mobile wardConfirmHelper', () => {
  it('filters An Giang communes accent-insensitively and excludes AG_PROVINCE', () => {
    const matched = filterCommuneWardsForConfirm(AN_GIANG_WARDS, 'binh an');
    expect(matched.some((w) => w.name === 'Xã Bình An')).toBe(true);
    expect(matched.some((w) => w.code === 'AG_PROVINCE')).toBe(false);
  });

  it('formats distance labels in meters and kilometers', () => {
    expect(formatDistanceVi(350)).toBe('cách khoảng 350 m');
    expect(formatDistanceVi(1840)).toBe('cách khoảng 1.8 km');
    expect(formatDistanceVi(Number.NaN)).toBe('chưa rõ khoảng cách');
  });

  it('finds Xã Bình An as nearest ward when GPS points to its coordinates', () => {
    const binhAn = AN_GIANG_WARDS.find((w) => w.name === 'Xã Bình An');
    expect(binhAn).toBeDefined();
    const nearest = findNearestWardByGps(binhAn!.lat, binhAn!.lon);
    expect(nearest.ward.code).toBe(binhAn!.code);
    expect(nearest.distanceMeters).toBeGreaterThanOrEqual(0);
  });
});
