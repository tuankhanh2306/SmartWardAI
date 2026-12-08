import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  submitCitizenDossierSupplement,
} from '../api/client';
import {
  splitOfficerDossierAttachments,
  submitOfficerDossierDecision,
  SUPPLEMENT_PRESET_CHIPS,
} from '../core/officerAuditService';
import {
  getAllWalletQrPasses,
  getRawMemoryWalletPassForTests,
  upsertWalletQrPass,
} from '../storage/sqliteDb';
import type { OfficerDossierDto } from '../types/api.types';

describe('bidirectionalDossierFlow — Luồng hồ sơ hai chiều Web <-> Mobile', () => {
  it('gửi bổ sung qua submitCitizenDossierSupplement đúng endpoint kèm idempotencyKey và tệp Vault', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          dossierCode: 'HS-20261208-LONGXUYEN-0001',
          procedureCode: 'TTHC-HT-01',
          procedureName: 'Đăng ký khai sinh',
          wardCode: 'AG_P_LONGXUYEN',
          status: 'SUPPLEMENTED',
          supplementCount: 1,
          lastSupplementFileCount: 2,
          createdAt: '2026-12-08T01:00:00Z',
          updatedAt: '2026-12-08T02:00:00Z',
        },
      },
    } as never);

    const res = await submitCitizenDossierSupplement('HS-20261208-LONGXUYEN-0001', {
      last4Cccd: '3490',
      citizenNote: 'Đã chụp lại Giấy chứng sinh rõ nét.',
      additionalVaultDocIds: ['OTT_SUPP_01', 'OTT_SUPP_02'],
      idempotencyKey: 'MOB-SUP-HS-20261208-LONGXUYEN-0001-001',
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/dossiers/HS-20261208-LONGXUYEN-0001/supplement',
      {
        last4Cccd: '3490',
        citizenNote: 'Đã chụp lại Giấy chứng sinh rõ nét.',
        updatedFields: undefined,
        additionalVaultDocIds: ['OTT_SUPP_01', 'OTT_SUPP_02'],
        idempotencyKey: 'MOB-SUP-HS-20261208-LONGXUYEN-0001-001',
      }
    );
    expect(res.status).toBe('SUPPLEMENTED');
    expect(res.supplementCount).toBe(1);
    postSpy.mockRestore();
  });

  it('tách rõ Tệp ban đầu và Tệp bổ sung bằng splitOfficerDossierAttachments không trùng lặp', () => {
    const dossier: OfficerDossierDto = {
      id: 101,
      dossierCode: 'HS-20261208-LONGXUYEN-0002',
      procedureCode: 'TTHC-HT-01',
      procedureName: 'Đăng ký khai sinh',
      wardCode: 'AG_P_LONGXUYEN',
      citizenCccd: '********3490',
      citizenName: 'NGUYỄN VĂN AN',
      status: 'SUPPLEMENTED',
      vaultDocIds: ['OTT_INIT_1', 'OTT_INIT_2', 'OTT_SUPP_1', 'OTT_SUPP_LEGACY'],
      formData: {
        attachedDocuments: [
          {
            documentCode: 'DOC_INIT_1',
            oneTimeToken: 'OTT_INIT_1',
            docRole: 'CCCD',
            docLabel: 'CCCD người khai sinh',
            pageIndex: 1,
            verified: true,
          },
          {
            documentCode: 'DOC_INIT_2',
            oneTimeToken: 'OTT_INIT_2',
            docRole: 'BIRTH_CERT',
            docLabel: 'Giấy chứng sinh ban đầu',
            pageIndex: 1,
            verified: false,
          },
          {
            documentCode: 'DOC_SUPP_1',
            oneTimeToken: 'OTT_SUPP_1',
            docRole: 'SUPPLEMENT_DOC',
            docLabel: 'Giấy chứng sinh bổ sung rõ nét',
            pageIndex: 1,
            verified: true,
          },
        ],
        supplementHistory: [
          {
            at: '2026-12-08T02:15:00Z',
            citizenNote: 'Bổ sung ảnh giấy chứng sinh và mặt sau CCCD',
            additionalVaultDocIds: ['OTT_SUPP_1', 'OTT_SUPP_LEGACY'],
          },
        ],
      },
      createdAt: '2026-12-08T01:00:00Z',
      updatedAt: '2026-12-08T02:15:00Z',
    };

    const split = splitOfficerDossierAttachments(dossier);
    expect(split.initialFiles.map((f) => f.token)).toEqual(['OTT_INIT_1', 'OTT_INIT_2']);
    expect(split.supplementFiles.map((f) => f.token)).toEqual(['OTT_SUPP_1', 'OTT_SUPP_LEGACY']);
    expect(split.supplementFiles[0].label).toContain('Giấy chứng sinh bổ sung');
    expect(split.supplementFiles[1].label).toContain('Tệp bổ sung');
  });

  it('cán bộ gửi yêu cầu bổ sung kèm requestedItems chuẩn hóa giống Web', async () => {
    const sampleDossier: OfficerDossierDto = {
      id: 102,
      dossierCode: 'HS-20261208-LONGXUYEN-0003',
      procedureCode: 'TTHC-HT-01',
      procedureName: 'Đăng ký khai sinh',
      wardCode: 'AG_P_LONGXUYEN',
      citizenCccd: '********9988',
      citizenName: 'LÊ THỊ BÌNH',
      status: 'PENDING',
      formData: {},
      createdAt: '2026-12-08T01:00:00Z',
      updatedAt: '2026-12-08T01:00:00Z',
    };

    const reviewMock = vi.fn(async (_code: string, payload) => ({
      ...sampleDossier,
      status: payload.status,
      officerFeedback: payload.officerFeedback,
      requestedSupplementItems: payload.requestedItems,
    }));

    const selectedItems = [SUPPLEMENT_PRESET_CHIPS[0], SUPPLEMENT_PRESET_CHIPS[1]];
    const updated = await submitOfficerDossierDecision(
      sampleDossier,
      'SUPPLEMENT_REQUIRED',
      'Cần bổ sung bản chụp rõ nét 2 giấy tờ bên dưới.',
      reviewMock,
      { requestedItems: selectedItems }
    );

    expect(reviewMock).toHaveBeenCalledTimes(1);
    const [, sentPayload] = reviewMock.mock.calls[0];
    expect(sentPayload.status).toBe('SUPPLEMENT_REQUIRED');
    expect(sentPayload.requestedItems).toEqual(selectedItems);
    expect(updated.requestedSupplementItems).toEqual(selectedItems);
  });

  it('lưu và đọc lại danh sách giấy tờ bổ sung + biên nhận trong sqliteDb (mã hóa PII nguyên vẹn)', async () => {
    await upsertWalletQrPass({
      dossier_code: 'HS-BIDIR-SQLITE-01',
      appointment_code: null,
      procedure_code: 'TTHC-HT-01',
      procedure_name: 'Đăng ký khai sinh',
      ward_code: 'AG_P_LONGXUYEN',
      ward_name: 'Phường Long Xuyên',
      citizen_name: 'PHẠM MINH TÂM',
      citizen_cccd_mask: '********7766',
      citizen_last4: '7766',
      citizen_email: 'tam@example.com',
      status: 'SUPPLEMENT_REQUIRED',
      officer_feedback: 'Vui lòng bổ sung giấy chứng sinh rõ nét.',
      sla_deadline: '2026-12-12',
      qr_payload: 'SW_DRAFT|HS-BIDIR-SQLITE-01|AG_P_LONGXUYEN',
      synced_at: Date.now(),
      requested_supplement_items_json: JSON.stringify([SUPPLEMENT_PRESET_CHIPS[0]]),
      supplement_count: 1,
      supplemented_at: '2026-12-08T03:00:00Z',
      official_receipt_no: 'BN-2026-8899',
      receiving_agency: 'TTPVHCC Phường Long Xuyên',
      receipt_verified: 1,
    });

    const rawRow = getRawMemoryWalletPassForTests('HS-BIDIR-SQLITE-01');
    expect(rawRow?.citizen_name).toContain('enc:v1:gcm:');

    const allPasses = await getAllWalletQrPasses();
    const restored = allPasses.find((p) => p.dossier_code === 'HS-BIDIR-SQLITE-01');
    expect(restored).toBeDefined();
    expect(restored?.citizen_name).toBe('PHẠM MINH TÂM');
    expect(restored?.supplement_count).toBe(1);
    expect(restored?.official_receipt_no).toBe('BN-2026-8899');
    expect(restored?.receipt_verified).toBe(1);
    expect(JSON.parse(restored?.requested_supplement_items_json || '[]')).toEqual([
      SUPPLEMENT_PRESET_CHIPS[0],
    ]);
  });

  it('DossierAndQrPassScreen tuyệt đối không gọi window.print hoặc Print.printAsync', () => {
    const src = readFileSync(
      resolve(__dirname, '../screens/DossierAndQrPassScreen.tsx'),
      'utf8'
    );
    expect(src).not.toContain('window.print(');
    expect(src).not.toContain('Print.printAsync(');
    expect(src).toContain('Cần bổ sung');
    expect(src).toContain('Đã gửi bổ sung');
  });
});
