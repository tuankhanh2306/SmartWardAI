import { describe, expect, it } from 'vitest';
import {
  canOfficerAccessDossierDesk,
  canOfficerAccessIncidentDesk,
  hasInjuryWarningInReport,
  isUrgentUnclaimedIncident,
  mapIncidentCategoryLabel,
  normalizeCallablePhone,
  resolveOfficerPhotoUrl,
} from '../core/officerIncidentUtils';
import type { IssueClusterDto } from '../types/api.types';

describe('Đợt 1: Bàn Sự cố UBND Mobile — Chi tiết báo cáo, SĐT thực & Phân quyền', () => {
  it('chỉ cho phép bấm gọi SĐT thực và chặn tuyệt đối số bị che dấu sao (*) để tránh gọi nhầm', () => {
    expect(normalizeCallablePhone('0918111222')).toBe('0918111222');
    expect(normalizeCallablePhone('0918 111 222')).toBe('0918111222');
    expect(normalizeCallablePhone('+84939888777')).toBe('+84939888777');

    // Chặn tuyệt đối các số bị che sao như lỗi cũ trên Web
    expect(normalizeCallablePhone('0988.***.012')).toBeNull();
    expect(normalizeCallablePhone('0912.***.***')).toBeNull();
    expect(normalizeCallablePhone('')).toBeNull();
    expect(normalizeCallablePhone(undefined)).toBeNull();
  });

  it('nhận diện đúng tin Khẩn cấp chưa nhận (Tai nạn giao thông & báo cáo có người bị thương)', () => {
    const trafficOpen: IssueClusterDto = {
      id: '1',
      clusterCode: 'CLUST_TA_01',
      category: 'TRAFFIC_ACCIDENT',
      centroidLatitude: 10.386,
      centroidLongitude: 105.435,
      title: 'Va chạm hai xe máy tại ngã tư',
      descriptionSummary: 'Va chạm hai xe máy tại ngã tư',
      status: 'OPEN',
      reportCount: 2,
      createdAt: '2026-11-30T08:10:00Z',
      lastReportAt: '2026-11-30T08:14:00Z',
      reports: [
        {
          reportCode: 'RPT_A',
          description: 'Hai xe va chạm lúc 08:10',
          reporterPhone: '0918111222',
          photoUrls: ['/api/v1/issues/officer/photos/a1.jpg', '/api/v1/issues/officer/photos/a2.jpg'],
        },
        {
          reportCode: 'RPT_B',
          description: 'Cập nhật lúc 08:14: có một người bị thương ở chân',
          reporterPhone: '0939888777',
          photoUrls: ['/api/v1/issues/officer/photos/b1.jpg'],
        },
      ],
    };

    expect(isUrgentUnclaimedIncident(trafficOpen)).toBe(true);
    expect(hasInjuryWarningInReport(trafficOpen.reports![0].description)).toBe(false);
    expect(hasInjuryWarningInReport(trafficOpen.reports![1].description)).toBe(true);
    expect(mapIncidentCategoryLabel('TRAFFIC_ACCIDENT')).toBe('Tai nạn giao thông');

    // Khi đã nhận xử lý (IN_PROGRESS), không còn nằm trong mục "Khẩn cấp chưa nhận"
    expect(isUrgentUnclaimedIncident({ ...trafficOpen, status: 'IN_PROGRESS' })).toBe(false);
  });

  it('đồng bộ phân quyền bàn xử lý (TTPVHCC_DOSSIER không mở được bàn Sự cố UBND)', () => {
    expect(canOfficerAccessIncidentDesk('UBND_INCIDENT')).toBe(true);
    expect(canOfficerAccessIncidentDesk('ALL_DESKS')).toBe(true);
    expect(canOfficerAccessIncidentDesk('TTPVHCC_DOSSIER')).toBe(false);

    expect(canOfficerAccessDossierDesk('TTPVHCC_DOSSIER')).toBe(true);
    expect(canOfficerAccessDossierDesk('ALL_DESKS')).toBe(true);
    expect(canOfficerAccessDossierDesk('UBND_INCIDENT')).toBe(false);
  });

  it('ghép chính xác URL ảnh SEC-09 của cán bộ theo API base URL LAN', () => {
    const base = 'http://192.168.3.67:3000/api/v1';
    expect(resolveOfficerPhotoUrl('/api/v1/issues/officer/photos/abc.jpg', base)).toBe(
      'http://192.168.3.67:3000/api/v1/issues/officer/photos/abc.jpg'
    );
    expect(resolveOfficerPhotoUrl('/issues/officer/photos/abc.jpg', base)).toBe(
      'http://192.168.3.67:3000/api/v1/issues/officer/photos/abc.jpg'
    );
    expect(resolveOfficerPhotoUrl('abc.jpg', base)).toBe(
      'http://192.168.3.67:3000/api/v1/issues/officer/photos/abc.jpg'
    );
  });
});
