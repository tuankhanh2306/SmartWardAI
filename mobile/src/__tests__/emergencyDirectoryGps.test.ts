import { describe, expect, it } from 'vitest';
import {
  NATIONAL_EMERGENCY_HOTLINES,
  resolveNearestEmergencyContacts,
  VERIFIED_MEDICAL_FACILITIES,
  VERIFIED_POLICE_HUBS,
  VERIFIED_RESCUE_HUBS,
  WARD_EMERGENCY_DIRECTORY,
} from '../core/emergencyDirectoryCatalog';

describe('GPS Nearest Emergency Directory (102 Wards of An Giang)', () => {
  it('phủ đủ 102/102 xã, phường, đặc khu và mọi cơ sở hiển thị số gọi đều có trạng thái VERIFIED + nguồn đối chiếu', () => {
    expect(WARD_EMERGENCY_DIRECTORY.length).toBe(102);
    expect(NATIONAL_EMERGENCY_HOTLINES.map((h) => h.number)).toEqual(['113', '115', '114', '112']);
    expect(VERIFIED_MEDICAL_FACILITIES.length).toBeGreaterThanOrEqual(26);

    for (const m of VERIFIED_MEDICAL_FACILITIES) {
      expect(m.verificationStatus).toBe('VERIFIED');
      expect(m.phone.length).toBeGreaterThanOrEqual(10);
      expect(m.source.trim().length).toBeGreaterThan(3);
    }
    for (const p of VERIFIED_POLICE_HUBS) {
      expect(p.verificationStatus).toBe('VERIFIED');
      expect(p.phone.length).toBeGreaterThanOrEqual(10);
      expect(p.source.trim().length).toBeGreaterThan(3);
    }
    for (const r of VERIFIED_RESCUE_HUBS) {
      expect(r.verificationStatus).toBe('VERIFIED');
      expect(r.phone.length).toBeGreaterThanOrEqual(10);
      expect(r.source.trim().length).toBeGreaterThan(3);
    }

    // Safety invariant across ALL 102 wards: never return an unverified commune phone
    for (const w of WARD_EMERGENCY_DIRECTORY) {
      const res = resolveNearestEmergencyContacts({ wardCode: w.wardCode });
      expect(res.nearestMedical.length).toBe(2);
      expect(res.nearestMedical[0].verificationStatus).toBe('VERIFIED');
      expect(res.nearestPoliceHub.verificationStatus).toBe('VERIFIED');
      expect(res.nearestRescueHub.verificationStatus).toBe('VERIFIED');
      if (res.verifiedCommunePolice) {
        expect(res.verifiedCommunePolice.verificationStatus).toBe('VERIFIED');
        expect(res.verifiedCommunePolice.phone).toBeTruthy();
      }
    }
  });

  it('tự động định vị GPS tìm đúng Y tế, Công an, PCCC gần nhất tại Long Xuyên, Rạch Giá và Phú Quốc', () => {
    // 1. Long Xuyên
    const lx = resolveNearestEmergencyContacts({
      gpsCoords: { lat: 10.383965, lon: 105.426716 },
    });
    expect(lx.locationSource).toBe('GPS');
    expect(lx.detectedWard.wardCode).toBe('AG_P_LONGXUYEN');
    expect(lx.nearestMedical.map((m) => m.phone)).toContain('02963910115');
    expect(lx.nearestMedical.map((m) => m.phone)).toContain('02963840223');
    expect(lx.nearestPoliceHub.phone).toBe('02963843062');
    expect(lx.nearestRescueHub.id).toBe('RES_PC07_LX');

    // 2. Rạch Giá
    const rg = resolveNearestEmergencyContacts({
      gpsCoords: { lat: 10.009074, lon: 105.083079 },
    });
    expect(rg.detectedWard.wardCode).toBe('AG_P_RACHGIA');
    expect(rg.nearestMedical[0].phone).toBe('02973863079');
    expect(rg.nearestPoliceHub.phone).toBe('02973862040');
    expect(rg.nearestRescueHub.phone).toBe('02973815008');

    // 3. Đặc khu Phú Quốc (mã vùng 0297, tuyệt đối không dùng số 0296 giả lập)
    const pq = resolveNearestEmergencyContacts({
      gpsCoords: { lat: 10.217512, lon: 103.960985 },
    });
    expect(pq.detectedWard.wardCode).toBe('AG_DK_PHUQUOC');
    expect(pq.nearestMedical[0].phone).toBe('02973846972');
    expect(pq.nearestMedical[0].phone.startsWith('0297')).toBe(true);
  });

  it('phân biệt chính xác 2 vùng Châu Thành (Bình Hòa - An Giang cũ vs Minh Lương - Kiên Giang cũ)', () => {
    const binhHoa = resolveNearestEmergencyContacts({ wardCode: 'AG_X_BINHHOA' });
    expect(binhHoa.nearestMedical[0].id).toBe('MED_TTYT_CHAUTHANH_AG');
    expect(binhHoa.nearestMedical[0].phone).toBe('0967931919');

    const chauThanhKg = resolveNearestEmergencyContacts({ wardCode: 'AG_X_CHAUTHANH' });
    expect(chauThanhKg.nearestMedical[0].id).toBe('MED_TTYT_CHAUTHANH_KG');
    expect(chauThanhKg.nearestMedical[0].phone).toBe('02973800666');
  });
});
