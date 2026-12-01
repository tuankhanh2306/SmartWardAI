/**
 * SmartWard AI Mobile — Kiểm định & Gửi Báo Cáo Sự Cố Hiện Trường GPS 25m (MOB-4.8 -> MOB-4.10)
 * - 6 danh mục chuẩn Backend (TriageController.java): ROAD_DAMAGE, FLOODING, LIGHTING_ELECTRICAL, ENVIRONMENT, ORDER_SECURITY, TRAFFIC_ACCIDENT
 * - Bắt buộc SĐT liên hệ khẩn cấp (10 chữ số VN) & mô tả >= 10 ký tự
 * - Tự động định tuyến liên xã/phường qua resolveWardFromLocationBox(addressText, lat, lon, fallbackWardCode)
 * - Khi mất mạng -> lưu ngay vào offline_incident_queue (expo-sqlite) để đồng bộ khi có sóng 4G
 */

import { submitCivicIncidentReport, uploadIncidentPhoto } from '../api/client';
import { BBOX_AN_GIANG, resolveWardFromLocationBox } from './angiangWards';
import { classifyIncidentSyncError } from './incidentSyncHistory';
import {
  enqueueOfflineIncident,
  persistOfflineIncidentPhotos,
  upsertIncidentSyncHistory,
} from '../storage/sqliteDb';
import { DOMAIN_THRESHOLDS } from '../theme/tokens';
import type {
  CivicReportRequest,
  CivicReportResponse,
  IncidentCategory,
} from '../types/api.types';

export interface IncidentCategoryOption {
  key: IncidentCategory;
  label: string;
  defaultTitle: string;
}

export const INCIDENT_CATEGORY_OPTIONS: IncidentCategoryOption[] = [
  {
    key: 'ROAD_DAMAGE',
    label: 'Đường / Ổ gà',
    defaultTitle: 'Hư hỏng mặt đường / Ổ gà nguy hiểm',
  },
  {
    key: 'FLOODING',
    label: 'Ngập nước',
    defaultTitle: 'Ngập úng / Nghẹt cống thoát nước',
  },
  {
    key: 'LIGHTING_ELECTRICAL',
    label: 'Đèn đường / Điện',
    defaultTitle: 'Hỏng đèn đường / Sự cố lưới điện',
  },
  {
    key: 'ENVIRONMENT',
    label: 'Rác / Môi trường',
    defaultTitle: 'Rác thải tồn đọng / Ô nhiễm môi trường',
  },
  {
    key: 'ORDER_SECURITY',
    label: 'Trật tự đô thị',
    defaultTitle: 'Lấn chiếm lòng lề đường / Trật tự đô thị',
  },
  {
    key: 'TRAFFIC_ACCIDENT',
    label: 'Tai nạn giao thông',
    defaultTitle: 'Tai nạn giao thông tại hiện trường',
  },
];

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9|2)\d{8,9}$/;

export interface IncidentDraftInput {
  category: IncidentCategory;
  title?: string;
  description: string;
  addressText: string;
  reporterPhone: string;
  latitude: number;
  longitude: number;
  fallbackWardCode: string;
  locationSource?: 'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT';
  locationAccuracyM?: number;
  localPhotoUris?: string[];
  idempotencyKey?: string;
}

export function generateIncidentIdempotencyKey(): string {
  return `INC_${Date.now()}_${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
}

export interface IncidentValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateIncidentDraft(input: IncidentDraftInput): IncidentValidationResult {
  const errors: string[] = [];

  if (input.locationSource === 'WARD_DEFAULT') {
    errors.push('Vị trí sự cố chưa được xác nhận. Vui lòng bấm lấy GPS hoặc kéo ghim đỏ trên bản đồ để xác nhận vị trí.');
  }

  if (!INCIDENT_CATEGORY_OPTIONS.some((c) => c.key === input.category)) {
    errors.push('Vui lòng chọn loại sự cố hợp lệ.');
  }

  const cleanDesc = (input.description || '').trim();
  if (cleanDesc.length < 10) {
    errors.push('Mô tả sự cố cần tối thiểu 10 ký tự để cán bộ dễ xác minh.');
  }

  const cleanPhone = (input.reporterPhone || '').trim();
  if (!VN_PHONE_REGEX.test(cleanPhone)) {
    errors.push('Bắt buộc nhập đúng Số điện thoại liên hệ xác minh khẩn cấp (10 chữ số).');
  }

  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    errors.push('Tọa độ GPS chưa hợp lệ. Vui lòng bấm Định vị GPS.');
  } else if (input.latitude > 90 || (input.latitude > 50 && input.longitude < 20)) {
    errors.push('Tọa độ kinh độ và vĩ độ bị đảo ngược hoặc không thuộc hệ WGS84.');
  } else if (
    input.latitude < BBOX_AN_GIANG.minLat ||
    input.latitude > BBOX_AN_GIANG.maxLat ||
    input.longitude < BBOX_AN_GIANG.minLng ||
    input.longitude > BBOX_AN_GIANG.maxLng
  ) {
    errors.push('Tọa độ nằm ngoài phạm vi địa bàn Tỉnh An Giang và các Đặc khu hải đảo.');
  }

  if (!input.localPhotoUris?.some((uri) => uri.trim())) {
    errors.push('Vui lòng thêm ít nhất một ảnh hiện trường.');
  }
  return { valid: errors.length === 0, errors };
}

export interface IncidentSubmissionOutcome {
  success: boolean;
  mode: 'VALIDATION_FAILED' | 'SUBMITTED_ONLINE' | 'QUEUED_OFFLINE';
  submittedCategory?: IncidentCategory;
  errors?: string[];
  targetWardCode?: string;
  targetWardName?: string;
  matchedBy?: 'TEXT_BOX' | 'GPS_COORDS' | 'FALLBACK';
  response?: CivicReportResponse;
  offlineLocalId?: string;
  message: string;
}

export interface IncidentSubmissionDeps {
  submitApi?: typeof submitCivicIncidentReport;
  uploadPhotoApi?: typeof uploadIncidentPhoto;
  enqueueOffline?: typeof enqueueOfflineIncident;
  persistPhotos?: typeof persistOfflineIncidentPhotos;
  upsertHistory?: typeof upsertIncidentSyncHistory;
}

/**
 * Validates, resolves target receiving UBND (Cross-Ward Jurisdiction Routing),
 * uploads up to 3 incident photos, submits to POST /api/v1/issues/report,
 * or persists photos & queues into SQLite offline_incident_queue when offline.
 */
export async function executeIncidentSubmission(
  input: IncidentDraftInput,
  deps: IncidentSubmissionDeps = {}
): Promise<IncidentSubmissionOutcome> {
  const check = validateIncidentDraft(input);
  if (!check.valid) {
    return {
      success: false,
      mode: 'VALIDATION_FAILED',
      errors: check.errors,
      message: check.errors[0] || 'Thông tin phản ánh chưa hợp lệ.',
    };
  }

  const submitApi = deps.submitApi ?? submitCivicIncidentReport;
  const uploadPhotoApi = deps.uploadPhotoApi ?? uploadIncidentPhoto;
  const enqueueOffline = deps.enqueueOffline ?? enqueueOfflineIncident;
  const persistPhotos = deps.persistPhotos ?? persistOfflineIncidentPhotos;
  const upsertHistory = deps.upsertHistory ?? upsertIncidentSyncHistory;

  const routed = resolveWardFromLocationBox(
    input.addressText,
    input.latitude,
    input.longitude,
    input.fallbackWardCode
  );

  const catOption =
    INCIDENT_CATEGORY_OPTIONS.find((c) => c.key === input.category) ||
    INCIDENT_CATEGORY_OPTIONS[0];

  const pendingUris = (input.localPhotoUris ?? []).filter(Boolean).slice(0, 3);
  const uploadedPhotoKeys: string[] = [];
  let remainingUris = [...pendingUris];

  // TASK-075: Generate a single Idempotency-Key BEFORE the first send attempt,
  // persist it alongside the queued incident if network drops, and reuse it on EVERY retry.
  const idempotencyKey = input.idempotencyKey?.trim() || generateIncidentIdempotencyKey();

  const payload: CivicReportRequest = {
    category: input.category,
    title: (input.title || '').trim() || catOption.defaultTitle,
    description: input.description.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    addressText: input.addressText.trim() || routed.ward.officeAddress,
    reporterPhone: input.reporterPhone.trim(),
    wardCode: routed.ward.code,
    wardName: routed.ward.name,
    locationSource: input.locationSource || 'GPS',
    locationAccuracyM: input.locationAccuracyM,
  };

  try {
    for (let i = 0; i < pendingUris.length; i += 1) {
      const uploaded = await uploadPhotoApi(pendingUris[i], routed.ward.code);
      uploadedPhotoKeys.push(uploaded.photoKey);
      remainingUris = pendingUris.slice(i + 1);
    }
    if (uploadedPhotoKeys.length > 0) {
      payload.photoKeys = uploadedPhotoKeys;
    }

    const resp = await submitApi(payload, { idempotencyKey });
    const merged =
      resp.mergedIntoExistingCluster ||
      resp.assignedAction === 'MERGED_INTO_EXISTING_CLUSTER';
    const clusterCode = resp.clusterCode || 'CLU-NEW';
    const count = resp.reportCountInCluster ?? resp.totalReportsInCluster ?? 1;
    const radius = resp.spatialRadiusMeters ?? resp.appliedRadiusMeters ?? DOMAIN_THRESHOLDS.gpsClusterRadiusMeters;
    const now = Date.now();
    const targetWardCode = resp.targetWardCode || routed.ward.code;
    const targetWardName = resp.targetWardName || routed.ward.name;

    await upsertHistory({
      local_id: idempotencyKey,
      category: payload.category,
      title: payload.title,
      description: payload.description,
      address_text: payload.addressText,
      reporter_phone: payload.reporterPhone,
      latitude: payload.latitude,
      longitude: payload.longitude,
      location_source: payload.locationSource || 'GPS',
      target_ward_code: targetWardCode,
      target_ward_name: targetWardName,
      sync_status: 'ACCEPTED',
      report_code: resp.reportCode || null,
      cluster_code: clusterCode,
      error_category: null,
      last_error: null,
      retry_count: 0,
      created_at: now,
      updated_at: now,
    });

    return {
      success: true,
      mode: 'SUBMITTED_ONLINE',
      submittedCategory: payload.category,
      targetWardCode,
      targetWardName,
      matchedBy: routed.matchedBy,
      response: resp,
      message: merged
        ? `Đã gộp vào cụm ${clusterCode} (${count} phản ánh trong bán kính ${radius}m) tại UBND ${targetWardName}.`
        : `Đã tạo cụm sự cố mới ${clusterCode} và chuyển tới UBND ${targetWardName}.`,
    };
  } catch (err) {
    const classified = classifyIncidentSyncError(err);
    const now = Date.now();

    if (classified.category === 'LOCATION_OR_VALIDATION') {
      await upsertHistory({
        local_id: `EDIT_INC_${now}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        category: payload.category,
        title: payload.title,
        description: payload.description,
        address_text: payload.addressText,
        reporter_phone: payload.reporterPhone,
        latitude: payload.latitude,
        longitude: payload.longitude,
        location_source: payload.locationSource || 'GPS',
        target_ward_code: routed.ward.code,
        target_ward_name: routed.ward.name,
        sync_status: 'EDIT_REQUIRED',
        report_code: null,
        cluster_code: null,
        error_category: 'LOCATION_OR_VALIDATION',
        last_error: classified.userMessage,
        retry_count: 0,
        created_at: now,
        updated_at: now,
      });

      return {
        success: false,
        mode: 'VALIDATION_FAILED',
        errors: [classified.userMessage],
        targetWardCode: routed.ward.code,
        targetWardName: routed.ward.name,
        matchedBy: routed.matchedBy,
        message: classified.userMessage,
      };
    }

    if (uploadedPhotoKeys.length > 0) {
      payload.photoKeys = uploadedPhotoKeys;
    }
    const persistedUris = await persistPhotos(remainingUris);
    const queued = await enqueueOffline(payload, persistedUris, idempotencyKey);
    await upsertHistory({
      local_id: queued.local_id,
      category: payload.category,
      title: payload.title,
      description: payload.description,
      address_text: payload.addressText,
      reporter_phone: payload.reporterPhone,
      latitude: payload.latitude,
      longitude: payload.longitude,
      location_source: payload.locationSource || 'GPS',
      target_ward_code: routed.ward.code,
      target_ward_name: routed.ward.name,
      sync_status: 'WAITING_NETWORK',
      report_code: null,
      cluster_code: null,
      error_category: 'NETWORK',
      last_error: classified.userMessage,
      retry_count: 0,
      created_at: queued.created_at,
      updated_at: now,
    });

    return {
      success: true,
      mode: 'QUEUED_OFFLINE',
      submittedCategory: payload.category,
      offlineLocalId: queued.local_id,
      targetWardCode: routed.ward.code,
      targetWardName: routed.ward.name,
      matchedBy: routed.matchedBy,
      message:
        persistedUris.length > 0
          ? `Đã lưu trên máy kèm ${persistedUris.length} ảnh · UBND ${routed.ward.name} chưa nhận được (sẽ tự gửi 1 phiếu khi có mạng).`
          : `Đã lưu trên máy · UBND ${routed.ward.name} chưa nhận được (sẽ tự gửi 1 phiếu khi có mạng).`,
    };
  }
}
