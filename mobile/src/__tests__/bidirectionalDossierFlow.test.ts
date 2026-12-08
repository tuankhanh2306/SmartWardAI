import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  submitCitizenDossierSupplement,
} from '../api/client';
import {
  getAllWalletQrPasses,
  getRawMemoryWalletPassForTests,
  upsertWalletQrPass,
} from '../storage/sqliteDb';

describe('bidirectionalDossierFlow — Luồng hồ sơ hai chiều Web <-> Mobile (thuần Công dân trên Mobile)', () => {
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

  it('lưu và đọc lại danh sách giấy tờ bổ sung + biên nhận trong sqliteDb (mã hóa PII nguyên vẹn)', async () => {
    const requestedItem = 'Giấy chứng sinh bản chính / bản chụp rõ nét';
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
      requested_supplement_items_json: JSON.stringify([requestedItem]),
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
      requestedItem,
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
