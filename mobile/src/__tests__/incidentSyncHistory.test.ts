import { describe, expect, it, vi } from 'vitest';
import { flushOfflineIncidentQueue } from '../api/offlineSyncManager';
import {
  classifyIncidentSyncError,
  fetchLiveCitizenIncidentStatuses,
  getIncidentSyncStatusMeta,
  getLiveIncidentStatusMeta,
} from '../core/incidentSyncHistory';
import { executeIncidentSubmission } from '../core/incidentSubmitter';
import {
  deleteIncidentSyncHistory,
  enqueueOfflineIncident,
  getIncidentSyncHistory,
  getOfflineIncidentQueue,
  removeOfflineIncident,
} from '../storage/sqliteDb';

describe('TASK-055: Mobile Incident Sync History & Ordered Flush', () => {
  it('hiển thị đúng đủ 5 nhãn trạng thái đồng bộ phản ánh hiện trường', () => {
    expect(getIncidentSyncStatusMeta('WAITING_NETWORK').label).toBe('Chờ mạng');
    expect(getIncidentSyncStatusMeta('SENDING').label).toBe('Đang gửi');
    expect(getIncidentSyncStatusMeta('RETRY_NEEDED').label).toBe('Cần thử lại');
    expect(getIncidentSyncStatusMeta('EDIT_REQUIRED').label).toBe('Cần chỉnh sửa');
    expect(getIncidentSyncStatusMeta('ACCEPTED').label).toBe('Đã tiếp nhận');
  });

  it('phân tách lỗi mạng (RETRY_NEEDED) và lỗi vị trí / kiểm định dữ liệu HTTP 422 (EDIT_REQUIRED)', () => {
    const netErr = classifyIncidentSyncError(new Error('Network request failed'));
    expect(netErr.syncStatus).toBe('RETRY_NEEDED');
    expect(netErr.category).toBe('NETWORK');

    const locErr = classifyIncidentSyncError({
      response: { status: 422, data: { message: 'Tọa độ nằm ngoài địa bàn Tỉnh An Giang' } },
    });
    expect(locErr.syncStatus).toBe('EDIT_REQUIRED');
    expect(locErr.category).toBe('LOCATION_OR_VALIDATION');
  });

  it('lưu biên nhận report_code + target_ward_name TRƯỚC KHI xóa ảnh tạm khi flush thành công', async () => {
    const queuedRow = await enqueueOfflineIncident(
      {
        category: 'ROAD_DAMAGE',
        title: 'Hư hỏng mặt đường / Ổ gà nguy hiểm',
        description: 'Mặt đường sụt lún nguy hiểm cần xử lý gấp tại Long Xuyên.',
        addressText: 'Đường Trần Hưng Đạo, Phường Long Xuyên',
        reporterPhone: '0918234567',
        latitude: 10.383965,
        longitude: 105.426716,
        wardCode: 'AG_P_LONGXUYEN',
        wardName: 'Phường Long Xuyên',
        locationSource: 'GPS',
      },
      ['file:///docs/offline_incident_photos/test_inc_photo.jpg']
    );

    const callOrder: string[] = [];
    const uploadPhotoApi = vi.fn().mockResolvedValue({
      photoKey: 'AG_P_LONGXUYEN__20261126_test.jpg',
      viewUrl: '/api/v1/issues/officer/photos/test.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 50000,
      exifStripped: true,
    });
    const submitApi = vi.fn().mockResolvedValue({
      reportCode: 'RPT-20261126-LX01',
      clusterCode: 'CLU-LX-2026-01',
      category: 'ROAD_DAMAGE',
      clusterReportCount: 1,
      targetWardCode: 'AG_P_LONGXUYEN',
      targetWardName: 'Phường Long Xuyên',
    });

    const spyHistory: any[] = [];
    const upsertHistory = vi.fn(async (row) => {
      callOrder.push('upsertHistory');
      spyHistory.push(row);
    });
    const cleanupPhotos = vi.fn(async () => {
      callOrder.push('cleanupPhotos');
    });

    try {
      const res = await flushOfflineIncidentQueue({
        localId: queuedRow.local_id,
        uploadPhotoApi,
        submitApi,
        cleanupPhotos,
        upsertHistory,
      });

      expect(res.syncedCount).toBe(1);
      expect(callOrder).toEqual(['upsertHistory', 'cleanupPhotos']);
      expect(spyHistory[0].sync_status).toBe('ACCEPTED');
      expect(spyHistory[0].report_code).toBe('RPT-20261126-LX01');
      expect(spyHistory[0].target_ward_name).toBe('Phường Long Xuyên');
      expect((await getOfflineIncidentQueue()).some((r) => r.local_id === queuedRow.local_id)).toBe(false);
    } finally {
      await removeOfflineIncident(queuedRow.local_id);
      await deleteIncidentSyncHistory(queuedRow.local_id);
    }
  });

  it('giữ nguyên lịch sử mã phản ánh và UBND thụ lý khi mở lại ứng dụng sau khi hàng đợi đã trống', async () => {
    const queuedRow = await enqueueOfflineIncident({
      category: 'ENVIRONMENT',
      title: 'Rác thải tồn đọng / Ô nhiễm môi trường',
      description: 'Tồn đọng rác thải sinh hoạt chưa thu gom gây mùi hôi.',
      addressText: 'Phường Bình Đức, Tỉnh An Giang',
      reporterPhone: '0918234567',
      latitude: 10.405,
      longitude: 105.412,
      wardCode: 'AG_P_BINHDUC',
      wardName: 'Phường Bình Đức',
      locationSource: 'GPS',
    });

    try {
      const submitApi = vi.fn().mockResolvedValue({
        reportCode: 'RPT-BD-2026-08',
        clusterCode: 'CLU-BD-08',
        category: 'ENVIRONMENT',
        clusterReportCount: 1,
        targetWardCode: 'AG_P_BINHDUC',
        targetWardName: 'Phường Bình Đức',
      });

      await flushOfflineIncidentQueue({ localId: queuedRow.local_id, submitApi });

      expect((await getOfflineIncidentQueue()).some((r) => r.local_id === queuedRow.local_id)).toBe(false);

      const history = await getIncidentSyncHistory();
      const saved = history.find((h) => h.local_id === queuedRow.local_id);
      expect(saved).toBeDefined();
      expect(saved?.sync_status).toBe('ACCEPTED');
      expect(saved?.report_code).toBe('RPT-BD-2026-08');
      expect(saved?.target_ward_name).toBe('Phường Bình Đức');
    } finally {
      await removeOfflineIncident(queuedRow.local_id);
      await deleteIncidentSyncHistory(queuedRow.local_id);
    }
  });

  it('lỗi 422 từ máy chủ khi gửi phản ánh gắn trạng thái EDIT_REQUIRED (Cần chỉnh sửa) thay vì RETRY_NEEDED', async () => {
    const submitApi = vi.fn().mockRejectedValue({
      response: { status: 422, data: { message: 'Vị trí tọa độ không hợp lệ trên địa bàn' } },
    });

    const outcome = await executeIncidentSubmission(
      {
        localPhotoUris: ["file:///road.jpg"],
        category: 'FLOODING',
        description: 'Đoạn đường ngập nước cục bộ sau mưa lớn kéo dài.',
        addressText: 'Phường Long Xuyên, Tỉnh An Giang',
        reporterPhone: '0918234567',
        latitude: 10.383965,
        longitude: 105.426716,
        fallbackWardCode: 'AG_P_LONGXUYEN',
        locationSource: 'GPS',
      },
      { submitApi, uploadPhotoApi: vi.fn().mockResolvedValue({ photoKey: 'uploaded.jpg' }) }
    );

    expect(outcome.success).toBe(false);
    expect(outcome.mode).toBe('VALIDATION_FAILED');
    const history = await getIncidentSyncHistory();
    const editItem = history.find((h) => h.sync_status === 'EDIT_REQUIRED');
    expect(editItem).toBeDefined();
    expect(editItem?.error_category).toBe('LOCATION_OR_VALIDATION');
    if (editItem) {
      await deleteIncidentSyncHistory(editItem.local_id);
    }
  });

  it('khi mất mạng phải báo rõ "Đã lưu trên máy · UBND Phường Long Xuyên chưa nhận được" và đồng bộ lại chỉ tạo đúng 1 phiếu', async () => {
    const failingSubmit = vi.fn().mockRejectedValue(new Error('Network request failed'));
    const offlineOutcome = await executeIncidentSubmission(
      {
        localPhotoUris: ["file:///road.jpg"],
        category: 'ROAD_DAMAGE',
        description: 'Ổ gà sâu trước số 45 Trần Hưng Đạo, vừa có người ngã xe máy.',
        addressText: '45 Trần Hưng Đạo, Phường Long Xuyên',
        reporterPhone: '0918234567',
        latitude: 10.383965,
        longitude: 105.426716,
        fallbackWardCode: 'AG_P_LONGXUYEN',
        locationSource: 'GPS',
      },
      { submitApi: failingSubmit, uploadPhotoApi: vi.fn().mockResolvedValue({ photoKey: 'uploaded.jpg' }) }
    );

    expect(offlineOutcome.success).toBe(true);
    expect(offlineOutcome.mode).toBe('QUEUED_OFFLINE');
    expect(offlineOutcome.message).toContain('Đã lưu trên máy');
    expect(offlineOutcome.message).toContain('UBND Phường Long Xuyên chưa nhận được');
    expect(offlineOutcome.offlineLocalId).toBeDefined();

    const localId = offlineOutcome.offlineLocalId!;
    try {
      const onlineSubmit = vi.fn().mockResolvedValue({
        reportCode: 'RPT-LX-POTHOLE-01',
        clusterCode: 'CLU-LX-POTHOLE-01',
        category: 'ROAD_DAMAGE',
        clusterReportCount: 1,
        targetWardCode: 'AG_P_LONGXUYEN',
        targetWardName: 'Phường Long Xuyên',
      });

      // Flush once when online, then flush again -> must only submit ONCE (no duplicate ticket)
      const firstFlush = await flushOfflineIncidentQueue({ localId, submitApi: onlineSubmit });
      const secondFlush = await flushOfflineIncidentQueue({ localId, submitApi: onlineSubmit });

      expect(firstFlush.syncedCount).toBe(1);
      expect(secondFlush.syncedCount).toBe(0);
      expect(onlineSubmit).toHaveBeenCalledTimes(1);
    } finally {
      await removeOfflineIncident(localId);
      await deleteIncidentSyncHistory(localId);
    }
  });

  it('TASK-075: tạo 1 Idempotency-Key trước lần gửi đầu tiên, lưu cùng phiếu và dùng lại nguyên khóa qua mọi lần thử sau khi rớt mạng', async () => {
    const receivedKeys: string[] = [];
    const serverStoreByKey = new Map<string, { reportCode: string; clusterCode: string }>();

    // Simulate server saving the report on attempt #1, then network drops BEFORE iPhone receives response!
    const submitDropsAfterSave = vi.fn().mockImplementation(async (_payload, opts) => {
      const key = opts?.idempotencyKey;
      expect(typeof key).toBe('string');
      expect(key.length).toBeGreaterThan(8);
      receivedKeys.push(key);
      if (!serverStoreByKey.has(key)) {
        serverStoreByKey.set(key, {
          reportCode: 'RPT-RG-075-SINGLE',
          clusterCode: 'CLU-RG-075-SINGLE',
        });
      }
      throw new Error('Network connection lost after server commit');
    });

    const uploadMock = vi.fn().mockResolvedValue({ photoKey: 'AG_P_RACHGIA__photo075.jpg' });

    const firstAttempt = await executeIncidentSubmission(
      {
        localPhotoUris: ['file:///accident-rg.jpg'],
        category: 'TRAFFIC_ACCIDENT',
        description: 'Va chạm xe máy đường Nguyễn Trung Trực, Rạch Giá, cần hỗ trợ.',
        addressText: 'Nguyễn Trung Trực, Phường Rạch Giá',
        reporterPhone: '0918234567',
        latitude: 10.01245,
        longitude: 105.0809,
        fallbackWardCode: 'AG_P_RACHGIA',
        locationSource: 'GPS',
      },
      { submitApi: submitDropsAfterSave, uploadPhotoApi: uploadMock }
    );

    expect(firstAttempt.success).toBe(true);
    expect(firstAttempt.mode).toBe('QUEUED_OFFLINE');
    const persistedKey = firstAttempt.offlineLocalId!;
    expect(receivedKeys).toHaveLength(1);
    expect(persistedKey).toBe(receivedKeys[0]);

    try {
      // Attempt #2 fails again (still offline) -> MUST reuse exact same Idempotency-Key
      const secondAttemptFails = vi.fn().mockImplementation(async (_payload, opts) => {
        receivedKeys.push(opts?.idempotencyKey);
        throw new Error('Request timed out');
      });
      const failedRetry = await flushOfflineIncidentQueue({
        localId: persistedKey,
        submitApi: secondAttemptFails,
        uploadPhotoApi: uploadMock,
      });
      expect(failedRetry.failedCount).toBe(1);
      expect(receivedKeys[1]).toBe(persistedKey);

      // Attempt #3 succeeds when network returns -> MUST reuse exact same Idempotency-Key & return same server ticket (1 ticket total!)
      const thirdAttemptSucceeds = vi.fn().mockImplementation(async (payload, opts) => {
        const key = opts?.idempotencyKey;
        receivedKeys.push(key);
        expect(payload.photoKeys).toEqual(['AG_P_RACHGIA__photo075.jpg']);
        const existing = serverStoreByKey.get(key);
        expect(existing).toBeDefined();
        return {
          reportCode: existing!.reportCode,
          clusterCode: existing!.clusterCode,
          category: 'TRAFFIC_ACCIDENT',
          clusterReportCount: 1,
          targetWardCode: 'AG_P_RACHGIA',
          targetWardName: 'Phường Rạch Giá',
        };
      });

      const okFlush = await flushOfflineIncidentQueue({
        localId: persistedKey,
        submitApi: thirdAttemptSucceeds,
        uploadPhotoApi: uploadMock,
      });

      expect(okFlush.syncedCount).toBe(1);
      // Photo was uploaded ONCE on attempt #1 and NOT re-uploaded on retries
      expect(uploadMock).toHaveBeenCalledTimes(1);
      // All 3 attempts sent the EXACT SAME Idempotency-Key -> only 1 report created on server
      expect(receivedKeys).toEqual([persistedKey, persistedKey, persistedKey]);
      expect(serverStoreByKey.size).toBe(1);

      const history = await getIncidentSyncHistory();
      const row = history.find((h) => h.local_id === persistedKey);
      expect(row?.sync_status).toBe('ACCEPTED');
      expect(row?.report_code).toBe('RPT-RG-075-SINGLE');
      expect(row?.cluster_code).toBe('CLU-RG-075-SINGLE');
    } finally {
      await removeOfflineIncident(persistedKey);
      await deleteIncidentSyncHistory(persistedKey);
    }
  });

  it('Option A: tải tiến độ xử lý UBND từ /issues/track, gộp gọi trùng cụm, ẩn ghi chú INTERNAL và không lỗi khi rớt mạng', async () => {
    expect(getLiveIncidentStatusMeta('OPEN').label).toBe('Chờ tiếp nhận');
    expect(getLiveIncidentStatusMeta('REJECTED').label).toBe('Phản ánh bị từ chối');
    expect(getLiveIncidentStatusMeta('IN_PROGRESS').label).toBe('UBND đang xử lý');
    expect(getLiveIncidentStatusMeta('RESOLVED').label).toBe('UBND đã hoàn tất');

    const trackMock = vi.fn().mockImplementation(async (code: string) => {
      if (code === 'CLUST_RG_01') {
        return {
          clusterCode: 'CLUST_RG_01',
          status: 'RESOLVED',
          assignedUnit: 'Tổ Duy tu Hạ tầng – Đô thị',
          resolutionNote: 'Đã vá ổ gà và dọn sạch mặt đường.',
          externalContactAgency: 'Điện lực Rạch Giá',
          handlingHistory: [
            { visibility: 'INTERNAL', note: 'Ghi chú nội bộ không được lộ' },
            { visibility: 'PUBLIC', note: 'UBND đã tiếp nhận xử lý' },
            { visibility: 'PUBLIC', note: 'Đã hoàn tất khắc phục tại hiện trường' },
          ],
        };
      }
      throw new Error('Network offline');
    });

    const map = await fetchLiveCitizenIncidentStatuses(
      [
        { local_id: 'loc_1', sync_status: 'ACCEPTED', report_code: 'RPT_1', cluster_code: 'CLUST_RG_01' },
        { local_id: 'loc_2', sync_status: 'ACCEPTED', report_code: 'RPT_2', cluster_code: 'CLUST_RG_01' },
        { local_id: 'loc_3', sync_status: 'ACCEPTED', report_code: 'RPT_3', cluster_code: 'CLUST_OFFLINE' },
        { local_id: 'loc_4', sync_status: 'WAITING_NETWORK', report_code: null, cluster_code: null },
      ],
      trackMock
    );

    // Deduplicated CLUST_RG_01 (1 call) + CLUST_OFFLINE (1 call), skipped WAITING_NETWORK
    expect(trackMock).toHaveBeenCalledTimes(2);
    expect(map.loc_1.status).toBe('RESOLVED');
    expect(map.loc_1.assignedUnit).toBe('Tổ Duy tu Hạ tầng – Đô thị');
    expect(map.loc_1.resolutionNote).toContain('vá ổ gà');
    expect(map.loc_1.externalContactAgency).toBe('Điện lực Rạch Giá');
    expect(map.loc_1.publicHistory.map((h) => h.note)).toEqual([
      'Đã hoàn tất khắc phục tại hiện trường',
      'UBND đã tiếp nhận xử lý',
    ]);
    // Same cluster mapped to both local reports
    expect(map.loc_2.status).toBe('RESOLVED');
    // Offline item failed gracefully without throwing
    expect(map.loc_3).toBeUndefined();
    expect(map.loc_4).toBeUndefined();
  });
});
