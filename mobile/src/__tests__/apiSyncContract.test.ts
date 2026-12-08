import { describe, expect, it, vi } from 'vitest';
import { executeDossierSubmissionPipeline } from '../core/dossierSubmitter';
import { evaluateDocumentVisionGate } from '../core/visionQualityGate';
import {
  buildSmartWardPassPayload,
  getAllWalletQrPasses,
  upsertWalletQrPass,
} from '../storage/sqliteDb';

describe('apiSyncContract — Đồng bộ hồ sơ công dân Web <-> Mobile & Ví QR Offline', () => {
  it('E2E Chiều 1 (Mobile nộp hồ sơ -> Cán bộ duyệt trên Web -> đồng bộ trạng thái & mã hẹn về Ví Offline)', async () => {
    const dossierCode = 'HS-20261118-9001';
    const submitRes = await executeDossierSubmissionPipeline(
      {
        wardCode: 'AG_P_LONGXUYEN',
        wardName: 'Phường Long Xuyên',
        visionGate: evaluateDocumentVisionGate({
          expectedFormType: 'TK-KS',
          fileName: 'tkks_verified.jpg',
          mimeType: 'image/jpeg',
          rawText: 'Tờ khai đăng ký khai sinh TK-KS',
          sharpnessScore: 96,
          brightnessScore: 198,
        }),
        attachment: null,
        validationInput: {
          formType: 'TK-KS',
          fullName: 'NGUYỄN MINH AN',
          citizenCccd: '089205023490',
          dateOfBirth: '2026-10-25',
          address: 'Số 18 Trần Hưng Đạo, Phường Long Xuyên',
          citizenEmail: 'congdan@gmail.com',
          qrVerified: true,
          referenceDate: new Date('2026-11-18T00:00:00Z'),
          extra: {
            motherName: 'TRẦN THỊ BÌNH',
            hospitalMotherName: 'TRẦN THỊ BÌNH',
            hospitalBirthDate: '2026-10-25',
            parentsMarried: 'YES',
          },
        },
      },
      {
        precheckApi: vi.fn().mockResolvedValue({
          submissionId: 'SUB-E2E',
          procedureCode: 'TTHC-HT-01',
          overallValid: true,
          fieldValidations: [],
          warnings: [],
          processedAt: '2026-11-18T09:00:00Z',
          processingTimeMs: 10,
        }),
        submitDossierApi: vi.fn().mockResolvedValue({
          dossierCode,
          procedureCode: 'TTHC-HT-01',
          wardCode: 'AG_P_LONGXUYEN',
          status: 'PENDING',
          slaDeadline: '2026-11-25',
          createdAt: '2026-11-18T09:00:00Z',
        }),
      }
    );

    expect(submitRes.success).toBe(true);
    expect(submitRes.walletRow?.status).toBe('PENDING');

    // Simulate Web Officer approving & issuing LH-20261118-9001 -> synced back to SQLite Wallet
    const approvedPass = {
      ...submitRes.walletRow!,
      status: 'APPROVED',
      appointment_code: 'LH-20261118-9001',
      officer_feedback: 'Hồ sơ đã duyệt trên Web Dashboard.',
      qr_payload: buildSmartWardPassPayload(dossierCode, 'LH-20261118-9001', 'AG_P_LONGXUYEN'),
      synced_at: Date.now(),
    };
    await upsertWalletQrPass(approvedPass);

    const wallet = await getAllWalletQrPasses();
    const synced = wallet.find((w) => w.dossier_code === dossierCode);
    expect(synced?.status).toBe('APPROVED');
    expect(synced?.appointment_code).toBe('LH-20261118-9001');
  });

  it('E2E Chiều 2 (Web nộp hồ sơ -> Mobile lưu Ví Offline và đọc lại không cần 4G)', async () => {
    const webQrPayload = 'SW_DRAFT|HS-WEB-2026-7788|LH-20261118-7788|AG_P_LONGXUYEN';

    await upsertWalletQrPass({
      dossier_code: 'HS-WEB-2026-7788',
      appointment_code: 'LH-20261118-7788',
      procedure_code: 'TTHC-HT-02',
      procedure_name: 'Đăng ký kết hôn',
      ward_code: 'AG_P_LONGXUYEN',
      ward_name: 'Phường Long Xuyên',
      citizen_name: 'LÊ VĂN AN',
      citizen_cccd_mask: '********4455',
      citizen_last4: '4455',
      citizen_email: 'an@gmail.com',
      status: 'APPROVED',
      officer_feedback: 'Mời 2 bên đến ký Sổ hộ tịch.',
      sla_deadline: '2026-11-20',
      qr_payload: webQrPayload,
      synced_at: Date.now(),
    });

    const wallet = await getAllWalletQrPasses();
    const restored = wallet.find((w) => w.dossier_code === 'HS-WEB-2026-7788');
    expect(restored?.dossier_code).toBe('HS-WEB-2026-7788');
    expect(restored?.citizen_cccd_mask).toBe('********4455');
    expect(restored?.qr_payload).toBe(webQrPayload);
  });
});
