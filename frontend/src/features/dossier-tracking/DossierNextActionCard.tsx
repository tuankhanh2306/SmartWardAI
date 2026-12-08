import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  formatSlaDeadlineVi,
  submitDossierSupplement,
  uploadVaultDocument,
  type DossierTrackingResponse,
} from '../../api/client';
import { trackDossier } from '../../api/modules/dossier.api';
import { SupplementImagePreview } from './SupplementImagePreview';
import type { WardItem } from '../../data/anGiangWards';

interface DossierNextActionCardProps {
  trackingResult: DossierTrackingResponse;
  handlingWard?: WardItem;
  trackingLast4Cccd?: string;
  onSupplementSubmitted?: (updated: DossierTrackingResponse) => void;
}

type SupplementAttachment = {
  id: number;
  file: File;
  kind: 'image' | 'pdf';
  token?: string;
  uploadError?: string;
};

const ATTACHMENT_ACCEPT = '.png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf';
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function attachmentKind(file: File): SupplementAttachment['kind'] | undefined {
  if (file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name))) return 'pdf';
  if (['image/png', 'image/jpeg'].includes(file.type) || (!file.type && /\.(png|jpe?g)$/i.test(file.name))) return 'image';
  return undefined;
}

/**
 * Top-priority "Việc cần làm" card rendered ABOVE history/metadata on DossierTrackingTab (TASK-053 & TASK-054).
 * Tells the citizen immediately what action is needed next, renders structured supplement checklist + inline
 * direct supplement submission into the same dossier, and shows SUPPLEMENTED confirmation immediately.
 */
export const DossierNextActionCard: React.FC<DossierNextActionCardProps> = ({
  trackingResult,
  handlingWard,
  trackingLast4Cccd,
  onSupplementSubmitted,
}) => {
  const [citizenNote, setCitizenNote] = useState<string>('');
  const [birthCertNumber, setBirthCertNumber] = useState<string>('');
  const [attachments, setAttachments] = useState<SupplementAttachment[]>([]);
  const [activeUploadId, setActiveUploadId] = useState<number>();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fileSelectionError, setFileSelectionError] = useState<string | null>(null);
  const nextAttachmentId = useRef(0);
  const submissionInFlight = useRef(false);
  const supplementIdempotencyKeyRef = useRef<string | null>(null);

  const status = (trackingResult.status || 'PENDING').toUpperCase();

  useEffect(() => {
    supplementIdempotencyKeyRef.current = null;
  }, [trackingResult.dossierCode, status]);
  const hasVerifiedSla = Boolean(
    trackingResult.slaDeadline && !Number.isNaN(new Date(trackingResult.slaDeadline).getTime())
  );
  const updatedStr = trackingResult.updatedAt
    ? new Date(trackingResult.updatedAt).toLocaleString('vi-VN')
    : new Date(trackingResult.createdAt).toLocaleString('vi-VN');
  const officeLabel = handlingWard
    ? `Trung tâm Phục vụ hành chính công (TTPVHCC) ${handlingWard.name} (${handlingWard.officeAddress})`
    : `Trung tâm Phục vụ hành chính công đơn vị mã ${trackingResult.wardCode}`;

  const selectAttachments = (event: React.ChangeEvent<HTMLInputElement>, replaceId?: number) => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (submissionInFlight.current || !files.length) return;

    const selected: SupplementAttachment[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const kind = attachmentKind(file);
      if (!kind) {
        errors.push(file.name + ' không phải ảnh PNG, JPEG hoặc tệp PDF.');
      } else if (!file.size || file.size > MAX_ATTACHMENT_BYTES) {
        errors.push(file.name + ' phải có dung lượng lớn hơn 0 và tối đa 5 MB.');
      } else {
        selected.push({ id: ++nextAttachmentId.current, file, kind });
      }
    }
    setFileSelectionError(errors.join(' ') || null);
    if (!selected.length) return;

    setSubmitError(null);
    setAttachments((previous) => replaceId === undefined
      ? [...previous, ...selected]
      : previous.map((attachment) => attachment.id === replaceId ? selected[0] : attachment));
  };

  const runSupplementUploadAndSubmit = async () => {
    if (submissionInFlight.current) return;

    const cleanLast4 = (trackingLast4Cccd || '').trim().slice(-4);
    if (!/^\d{4}$/.test(cleanLast4)) {
      setSubmitError('Mở lại hồ sơ bằng mã hồ sơ và 4 số cuối CCCD để gửi bổ sung.');
      return;
    }
    const cleanNote = citizenNote.trim();
    const cleanBirthCertNumber = birthCertNumber.trim();
    if (cleanNote.length < 5 && !cleanBirthCertNumber && !attachments.length) {
      setSubmitError('Nhập ít nhất 5 ký tự giải trình, cập nhật số Giấy chứng sinh hoặc thêm giấy tờ.');
      return;
    }

    submissionInFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setFileSelectionError(null);
    const additionalVaultDocIds: string[] = [];

    try {
      for (const attachment of attachments) {
        if (attachment.token) {
          additionalVaultDocIds.push(attachment.token);
          continue;
        }

        setActiveUploadId(attachment.id);
        const payload = new FormData();
        payload.append('file', attachment.file);
        payload.append('documentType', 'SUPPLEMENT_DOC');
        try {
          const uploaded = await uploadVaultDocument(payload);
          if (!uploaded.oneTimeToken) throw new Error('Máy chủ chưa xác nhận tệp.');
          const token = uploaded.oneTimeToken;
          additionalVaultDocIds.push(token);
          setAttachments((previous) => previous.map((file) =>
            file.id === attachment.id ? { ...file, token, uploadError: undefined } : file
          ));
        } catch (error: unknown) {
          const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
            || `Không tải được tệp "${attachment.file.name}". Hãy bấm "Thử lại" hoặc đổi tệp.`;
          setAttachments((previous) => previous.map((file) =>
            file.id === attachment.id ? { ...file, uploadError: message } : file
          ));
          setSubmitError(`Lỗi tải tệp "${attachment.file.name}". Hồ sơ chưa được gửi; tệp và nội dung bổ sung vẫn được giữ nguyên để bạn thử lại.`);
          return;
        } finally {
          setActiveUploadId(undefined);
        }
      }

      if (!supplementIdempotencyKeyRef.current) {
        supplementIdempotencyKeyRef.current = `WEB-SUP-${trackingResult.dossierCode}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
      }

      const updated = await submitDossierSupplement(trackingResult.dossierCode, {
        last4Cccd: cleanLast4,
        citizenNote: cleanNote || undefined,
        updatedFields: cleanBirthCertNumber ? { birthCertNumber: cleanBirthCertNumber } : undefined,
        additionalVaultDocIds: additionalVaultDocIds.length ? additionalVaultDocIds : undefined,
        idempotencyKey: supplementIdempotencyKeyRef.current,
      });
      supplementIdempotencyKeyRef.current = null;
      setCitizenNote('');
      setBirthCertNumber('');
      setAttachments([]);
      onSupplementSubmitted?.(updated);
    } catch (error: unknown) {
      const errResponse = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
      const message = errResponse?.data?.message;
      if (errResponse?.status === 409) {
        setSubmitError(
          message || 'Cán bộ vừa cập nhật trạng thái hồ sơ. Hệ thống đang tải lại trạng thái mới nhất…'
        );
        try {
          const latest = await trackDossier(trackingResult.dossierCode, cleanLast4);
          supplementIdempotencyKeyRef.current = null;
          onSupplementSubmitted?.(latest);
        } catch {
          // Keep warning banner if follow-up refresh fails offline
        }
      } else {
        setSubmitError(message || 'Chưa xác nhận được lượt gửi. Nội dung và tệp đã chọn vẫn còn để bạn thử lại.');
      }
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleSupplementSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runSupplementUploadAndSubmit();
  };

  if (status === 'SUPPLEMENT_REQUIRED') {
    const requestedItems = Array.isArray(trackingResult.requestedSupplementItems)
      ? trackingResult.requestedSupplementItems.filter(Boolean)
      : [];

    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-base font-semibold text-amber-950">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            <span>Cần bổ sung</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#991B1B]">
            Cập nhật: {updatedStr}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-white border border-[#FECACA] text-xs text-[#0F172A]">
          <span className="font-bold text-[#991B1B] block mb-1">Cán bộ yêu cầu</span>
          <p className="leading-relaxed font-medium">
            {trackingResult.officerFeedback || 'Vui lòng bổ sung giấy tờ còn thiếu theo hướng dẫn tại quầy Một cửa.'}
          </p>

          {requestedItems.length > 0 && (
            <div className="mt-2 pt-2 border-t border-[#FEE2E2]">
              <span className="text-[11px] font-bold text-[#991B1B] block mb-1">
                Giấy tờ hoặc thông tin cần bổ sung
              </span>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#334155]">
                {requestedItems.map((item, idx) => (
                  <li key={`${item}-${idx}`} className="font-medium">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSupplementSubmit}
          data-testid="dossier-supplement-form"
          className="p-3 rounded-xl bg-white border border-[#FECACA] flex flex-col gap-2.5 text-xs text-[#0F172A]"
        >
          <span className="font-bold text-[#881320] flex items-center gap-1.5">
            <FilePlus2 className="w-4 h-4 text-[#B90E23]" />
            <span>Bổ sung cho hồ sơ {trackingResult.dossierCode}</span>
          </span>

          {trackingResult.procedureCode === 'TTHC-HT-01' && (
            <div className="flex flex-col gap-1">
              <label htmlFor="supp-birth-cert-number" className="text-[11px] font-bold text-[#475569]">
                Số Giấy chứng sinh cập nhật (nếu cần sửa):
              </label>
              <input
                id="supp-birth-cert-number"
                type="text"
                value={birthCertNumber}
                onChange={(e) => setBirthCertNumber(e.target.value)}
                disabled={submitting}
                placeholder="VD: GCS-2026-0089"
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-mono"
              />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="supp-citizen-note" className="text-[11px] font-bold text-[#475569]">
              Nội dung bổ sung / giải trình gửi cán bộ:
            </label>
            <textarea
              id="supp-citizen-note"
              rows={2}
              value={citizenNote}
              onChange={(e) => setCitizenNote(e.target.value)}
              disabled={submitting}
              placeholder="VD: Đã bổ sung bản chụp Giấy chứng sinh rõ nét và cập nhật lại số hiệu..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-xs focus:outline-none focus:border-[#B90E23]"
            />
          </div>

          <fieldset className="flex min-w-0 flex-col gap-3 border-t border-slate-200 pt-3" disabled={submitting}>
            <legend className="pr-2 text-sm font-semibold text-slate-900">Giấy tờ bổ sung</legend>
            <p className="text-sm text-slate-600">PNG, JPEG hoặc PDF. Tối đa 5 MB mỗi tệp.</p>
            <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-[#B90E23]">
              <FilePlus2 aria-hidden="true" className="size-4 text-[#881320]" />
              Thêm ảnh hoặc PDF
              <input
                type="file"
                accept={ATTACHMENT_ACCEPT}
                multiple
                onChange={selectAttachments}
                className="sr-only"
              />
            </label>
            {fileSelectionError && <p role="alert" className="break-words text-sm text-red-700">{fileSelectionError}</p>}
            {attachments.length > 0 && (
              <ul aria-label="Tệp đã chọn" className="flex flex-col gap-3">
                {attachments.map((attachment) => (
                  <li key={attachment.id} className="flex min-w-0 flex-col gap-2 rounded-lg border border-slate-200 p-3">
                    <p className="break-words text-sm font-medium text-slate-900">{attachment.file.name}</p>
                    {attachment.kind === 'image' ? (
                      <SupplementImagePreview file={attachment.file} />
                    ) : (
                      <span className="flex items-center gap-2 text-sm text-slate-600"><FileText aria-hidden="true" className="size-4" />Tài liệu PDF</span>
                    )}
                    <p role="status" className={'break-words text-sm ' + (attachment.uploadError && activeUploadId !== attachment.id ? 'text-red-700' : 'text-slate-600')}>
                      {activeUploadId === attachment.id ? 'Đang tải lên…'
                        : attachment.token ? 'Đã tải lên · Chờ gửi hồ sơ'
                        : attachment.uploadError || 'Đã chọn · Chưa gửi'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {attachment.uploadError && !attachment.token && (
                        <button
                          type="button"
                          onClick={() => void runSupplementUploadAndSubmit()}
                          className="min-h-10 rounded-lg bg-[#B90E23] hover:bg-[#8F0A1B] px-3 py-2 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer gov-focus-ring"
                        >
                          <RefreshCw aria-hidden="true" className="size-3.5" />
                          Thử lại
                        </button>
                      )}
                      <label className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-[#B90E23]">
                        Đổi tệp
                        <input
                          type="file"
                          aria-label={'Đổi tệp ' + attachment.file.name}
                          accept={ATTACHMENT_ACCEPT}
                          onChange={(event) => selectAttachments(event, attachment.id)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        aria-label={'Bỏ tệp ' + attachment.file.name}
                        onClick={() => {
                          setAttachments((previous) => previous.filter((file) => file.id !== attachment.id));
                          setSubmitError(null);
                          setFileSelectionError(null);
                        }}
                        className="min-h-10 rounded-lg px-3 py-2 text-sm font-medium text-[#881320] hover:bg-rose-50 gov-focus-ring"
                      >
                        Bỏ tệp
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          {submitError && (
            <p role="alert" className="text-[11px] font-semibold text-[#DC2626] bg-[#FEF2F2] px-2.5 py-1.5 rounded-lg border border-[#FECACA]">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto self-end px-4 py-2 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{activeUploadId !== undefined ? 'Đang tải tệp…' : 'Đang gửi bổ sung…'}</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Gửi bổ sung</span>
              </>
            )}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7F1D1D]">
          <span className="inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>Nơi tiếp nhận bổ sung: <strong>{officeLabel}</strong></span>
          </span>
          {hasVerifiedSla && (
            <span className="font-mono font-bold">
              Hạn giải quyết: {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (status === 'SUPPLEMENTED') {
    const suppTime = trackingResult.supplementedAt
      ? new Date(trackingResult.supplementedAt).toLocaleString('vi-VN')
      : updatedStr;
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#EFF6FF] border-2 border-[#93C5FD] text-[#1E3A8A] flex flex-col gap-2 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#1D4ED8]">
            <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>Đã gửi bổ sung · Chờ cán bộ kiểm tra lại</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#1E40AF]">
            Bổ sung lúc: {suppTime}
          </span>
        </div>
        <p className="break-words text-sm">
          Mã hồ sơ <strong className="font-mono">{trackingResult.dossierCode}</strong>
          {typeof trackingResult.lastSupplementFileCount === 'number' && (
            <span> · {trackingResult.lastSupplementFileCount} tệp đã gửi ở lượt gần nhất</span>
          )}
        </p>
        <p className="text-xs leading-relaxed text-[#1E3A8A]">
          Nội dung và tài liệu bổ sung (lần {trackingResult.supplementCount || 1}) đã được chuyển tới{' '}
          <strong>{officeLabel}</strong> để cán bộ Một cửa xem xét lại. Lịch sử xử lý trước đó vẫn được lưu nguyên vẹn.
        </p>
        {hasVerifiedSla && (
          <div className="text-[11px] font-mono font-bold text-[#1D4ED8]">
            Hạn trả kết quả xác định: {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}
          </div>
        )}
      </div>
    );
  }

  if (status === 'OFFICIALLY_ACCEPTED') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#6EE7B7] text-[#064E3B] flex flex-col gap-2.5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#065F46]">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span>Hồ sơ đã được tiếp nhận</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#065F46]">
            Cập nhật: {updatedStr}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-white border border-[#A7F3D0] text-xs flex flex-col gap-1">
          <div>
            <strong>Cơ quan tiếp nhận:</strong> {trackingResult.receivingAgency || officeLabel}
          </div>
          {trackingResult.officialReceiptNo && (
            <div>
              <strong>Số biên nhận chính thức:</strong>{' '}
              <code className="font-mono font-bold text-[#065F46]">{trackingResult.officialReceiptNo}</code>
            </div>
          )}
        </div>
        {hasVerifiedSla && (
          <div className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#065F46]">
            <CalendarCheck2 className="w-3.5 h-3.5" />
            <span>Ngày hẹn trả dự kiến: {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}</span>
          </div>
        )}
      </div>
    );
  }

  if (status === 'TRANSFERRED_AWAITING_DECISION') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#EFF6FF] border-2 border-[#93C5FD] text-[#1E3A8A] flex flex-col gap-2 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#1D4ED8]">
            <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>Đã chuyển cơ sở – chờ quyết định tiếp nhận</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#1E40AF]">{updatedStr}</span>
        </div>
        <p className="text-xs leading-relaxed">
          {trackingResult.officerFeedback ||
            'UBND cấp xã đã gửi văn bản đề nghị chuyển hồ sơ; hiện đang chờ người đứng đầu cơ sở trợ giúp xem xét và ra quyết định tiếp nhận.'}
        </p>
      </div>
    );
  }

  if (status === 'READY_FOR_RETURN') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#34D399] text-[#064E3B] flex flex-col gap-2 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#065F46]">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span>Có kết quả – chờ trả</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#065F46]">{updatedStr}</span>
        </div>
        <p className="text-xs leading-relaxed">
          Hồ sơ đã có kết quả giải quyết. Vui lòng mang CCCD bản chính đến{' '}
          <strong>{trackingResult.receivingAgency || officeLabel}</strong> để nhận kết quả.
        </p>
      </div>
    );
  }

  if (status === 'COMPLETED') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] text-[#166534] flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span>Đã trả kết quả</span>
          </span>
          <span className="text-[11px] font-mono font-semibold">{updatedStr}</span>
        </div>
        <p className="text-xs leading-relaxed">
          Hồ sơ đã hoàn tất quy trình và đã trả kết quả cho công dân.
        </p>
      </div>
    );
  }

  if (status === 'APPROVED') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#ECFDF5] border-2 border-[#6EE7B7] text-[#064E3B] flex flex-col gap-2.5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#065F46]">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span>Việc cần làm: Mang bản chính đến TTPVHCC đối chiếu tiếp nhận</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-[#065F46]">
            Kiểm tra trước lúc: {updatedStr}
          </span>
        </div>

        {trackingResult.appointmentCode && (
          <div className="p-3 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-[#065F46] block">Mã bản nháp đã kiểm tra trước:</span>
              <span className="text-[11px] text-[#047857]">
                Xuất trình mã này kèm bản chính giấy tờ (CCCD, Giấy chứng sinh...) tại TTPVHCC để đối chiếu, tiếp nhận chính thức và cấp biên nhận.
              </span>
            </div>
            <code className="font-mono font-extrabold text-sm text-[#065F46] bg-[#ECFDF5] px-3 py-1 rounded-lg border border-[#6EE7B7] shrink-0">
              {trackingResult.appointmentCode}
            </code>
          </div>
        )}

        {trackingResult.officerFeedback && (
          <p className="text-xs text-[#065F46] bg-white/80 border border-[#A7F3D0] rounded-xl px-3 py-2">
            <strong>Hướng dẫn cán bộ:</strong> {trackingResult.officerFeedback}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#065F46]">
          <span className="inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>Nơi nhận kết quả: <strong>{officeLabel}</strong></span>
          </span>
          {hasVerifiedSla && (
            <span className="inline-flex items-center gap-1 font-mono font-bold">
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Hạn trả: {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}</span>
            </span>
          )}
        </div>
      </div>
    );
  }

  if (status === 'REJECTED') {
    return (
      <div
        data-testid="dossier-next-action-card"
        className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] text-[#7F1D1D] flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase">
            <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
            <span>Hồ sơ bị từ chối tiếp nhận — Xem lý do để nộp lại đúng quy định</span>
          </span>
          <span className="text-[11px] font-mono">{updatedStr}</span>
        </div>
        {trackingResult.officerFeedback && (
          <p className="p-2.5 rounded-xl bg-white border border-[#FECACA] text-xs font-medium text-[#0F172A]">
            <strong>Lý do từ chối:</strong> {trackingResult.officerFeedback}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="dossier-next-action-card"
      className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#78350F] flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm uppercase tracking-wide text-[#92400E]">
          <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>Đã gửi yêu cầu kiểm tra trước • Mã bản nháp SmartWard (SW_DRAFT)</span>
        </span>
        <span className="text-[11px] font-mono font-semibold text-[#92400E]">
          Cập nhật gần nhất: {updatedStr}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-[#78350F]">
        SmartWard đang hỗ trợ kiểm tra hồ sơ trước cho <strong>{officeLabel}</strong>. Trạng thái sẽ chuyển sang{' '}
        <strong>“Hồ sơ đã được tiếp nhận”</strong> sau khi cơ quan tiếp nhận xác nhận và cấp số biên nhận chính thức.
      </p>
      {hasVerifiedSla && (
        <div className="text-[11px] font-mono font-bold text-[#92400E]">
          Hạn giải quyết tham chiếu: {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}
        </div>
      )}
    </div>
  );
};
