import { describe, expect, it } from 'vitest';
import {
  getIncidentDraft,
  patchIncidentDraft,
  type IncidentDraftMap,
} from '../core/officerIncidentDrafts';
import type { IssueClusterDto } from '../types/api.types';

const clusterA: IssueClusterDto = {
  id: '1',
  clusterCode: 'CLUST_A',
  category: 'TRAFFIC_ACCIDENT',
  centroidLatitude: 10.386,
  centroidLongitude: 105.435,
  title: 'Tai nạn tại ngã tư A',
  descriptionSummary: 'Tai nạn tại ngã tư A',
  status: 'IN_PROGRESS',
  reportCount: 1,
  createdAt: '2026-12-01T08:00:00Z',
  lastReportAt: '2026-12-01T08:00:00Z',
};

const clusterB: IssueClusterDto = {
  id: '2',
  clusterCode: 'CLUST_B',
  category: 'ROAD_DAMAGE',
  centroidLatitude: 10.388,
  centroidLongitude: 105.436,
  title: 'Ổ gà tại đường B',
  descriptionSummary: 'Ổ gà tại đường B',
  status: 'OPEN',
  reportCount: 1,
  createdAt: '2026-12-01T08:05:00Z',
  lastReportAt: '2026-12-01T08:05:00Z',
};

describe('TASK-073/074: Tách bản nháp Mobile theo mã vụ & bắt buộc chọn kết quả cuộc gọi', () => {
  it('gõ dở SĐT và ghi chú ở vụ A → mở vụ B sạch hoàn toàn → quay lại A vẫn giữ nguyên bản nháp của A', () => {
    let drafts: IncidentDraftMap = {};

    // 1. Gõ dở ở vụ A
    drafts = patchIncidentDraft(drafts, clusterA, 'Phường Long Xuyên', {
      extPhone: '02963843062',
      extPerson: 'Trực ban Minh',
      extNote: 'Đang gọi lần 1 lúc 08:12...',
      internalNote: 'Đã điều xe rào chắn',
      extOutcome: 'NO_ANSWER',
    });

    // 2. Mở vụ B -> các ô của B phải sạch hoàn toàn và kết quả cuộc gọi chưa chọn ('')
    const draftB = getIncidentDraft(drafts, clusterB, 'Phường Long Xuyên');
    expect(draftB.extPhone).toBe('');
    expect(draftB.extPerson).toBe('');
    expect(draftB.extNote).toBe('');
    expect(draftB.internalNote).toBe('');
    expect(draftB.extOutcome).toBe('');

    // 3. Quay lại vụ A -> bản nháp của A vẫn còn nguyên vẹn
    const draftA = getIncidentDraft(drafts, clusterA, 'Phường Long Xuyên');
    expect(draftA.extPhone).toBe('02963843062');
    expect(draftA.extPerson).toBe('Trực ban Minh');
    expect(draftA.extNote).toBe('Đang gọi lần 1 lúc 08:12...');
    expect(draftA.internalNote).toBe('Đã điều xe rào chắn');
    expect(draftA.extOutcome).toBe('NO_ANSWER');
  });

  it('mặc định extOutcome là rỗng để bắt buộc cán bộ tự chọn kết quả cuộc gọi', () => {
    const fresh = getIncidentDraft({}, clusterA, 'Phường Long Xuyên');
    expect(fresh.extOutcome).toBe('');
  });
});
