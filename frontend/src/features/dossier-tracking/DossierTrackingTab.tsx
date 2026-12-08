import React, { useEffect, useRef } from 'react';
import {
  AlertCircle, AlertTriangle, Calendar, Clock, FileCheck2, RefreshCw, Search
} from 'lucide-react';
import type { WardItem } from '../../data/anGiangWards';
import { useWard } from '../../context/WardContext';
import {
  formatSlaDeadlineVi,
  getDossierStatusLabelVi,
  type DossierTrackingResponse,
  type LiveFormDossier,
} from '../../api/client';
import { DossierNextActionCard } from './DossierNextActionCard';

export interface DossierTrackingTabProps {
  currentWard: WardItem;
  handleTrackDossier: (e?: React.FormEvent) => void;
  trackingDossierCode: string;
  setTrackingDossierCode: (v: string) => void;
  trackingLast4Cccd: string;
  setTrackingLast4Cccd: (v: string) => void;
  trackingError: string | null;
  trackingLoading: boolean;
  myDossiers: LiveFormDossier[];
  trackingResult: DossierTrackingResponse | null;
  verifiedLast4Cccd: string;
  onOpenRecentDossier: (dossier: LiveFormDossier) => void;
  onSupplementSubmitted?: (updated: DossierTrackingResponse) => void;
  trackingFieldErrors?: Record<string, string>;
  onClearTrackingError?: (field: string) => void;
}

export const DossierTrackingTab: React.FC<DossierTrackingTabProps> = (props) => {
  const {
    currentWard, handleTrackDossier, trackingDossierCode, setTrackingDossierCode,
    trackingLast4Cccd, setTrackingLast4Cccd, trackingError, trackingLoading,
    myDossiers, trackingResult, verifiedLast4Cccd, onOpenRecentDossier, onSupplementSubmitted, trackingFieldErrors, onClearTrackingError,
  } = props;
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const resultCode = trackingResult?.dossierCode;
  useEffect(() => {
    if (resultCode) resultHeading.current?.focus();
  }, [resultCode]);
  const { allWards } = useWard();
  const handlingWard = trackingResult?.wardCode
    ? allWards.find((w) => w.code.toUpperCase() === trackingResult.wardCode.trim().toUpperCase())
    : undefined;
  const DEFAULT_HOURS = 'Sáng: 07:00 – 11:00 | Chiều: 13:00 – 17:00 (Thứ 2 – Thứ 6)';

  const lookup = (
    <div className="lg:col-span-6 lg:col-start-1 lg:row-start-1 p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-slate-900">Tra cứu &amp; Bổ sung bằng mã hồ sơ</h2>
        <p className="text-xs text-slate-600">
          Nhập trực tiếp mã hồ sơ và 4 số cuối CCCD để theo dõi hoặc bổ sung giấy tờ từ bất kỳ thiết bị nào (không cần đăng nhập).
        </p>
      </div>
      <form onSubmit={handleTrackDossier} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="tracking-dossier-code" className="text-xs font-bold text-[#334155] flex items-center justify-between">
            <span>Mã hồ sơ:</span>
            <span className="text-[10px] text-[#991B1B] font-semibold">* Bắt buộc</span>
          </label>
          <input
            id="tracking-dossier-code"
            type="text"
            value={trackingDossierCode}
            onChange={(e) => {
              setTrackingDossierCode(e.target.value);
              if (trackingFieldErrors?.dossierCode) onClearTrackingError?.('dossierCode');
            }}
            aria-invalid={Boolean(trackingFieldErrors?.dossierCode)}
            placeholder="VD: HS-2026...-0001"
            className={`w-full h-11 px-3.5 rounded-xl border font-mono text-xs md:text-sm text-[#0F172A] focus:outline-none focus:bg-white transition-all bg-[#F8FAFC] ${
              trackingFieldErrors?.dossierCode
                ? 'border-red-500 ring-2 ring-red-200'
                : 'border-[#CBD5E1] focus:border-[#B90E23]'
            }`}
          />
          {trackingFieldErrors?.dossierCode && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {trackingFieldErrors.dossierCode}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="tracking-last4-cccd" className="text-xs font-bold text-[#334155] flex items-center justify-between">
            <span>4 số cuối CCCD:</span>
            <span className="text-[10px] text-[#991B1B] font-semibold">* Bảo mật</span>
          </label>
          <input
            id="tracking-last4-cccd"
            type="text"
            inputMode="numeric"
            maxLength={12}
            value={trackingLast4Cccd}
            onChange={(e) => {
              setTrackingLast4Cccd(e.target.value);
              if (trackingFieldErrors?.last4Cccd) onClearTrackingError?.('last4Cccd');
            }}
            aria-invalid={Boolean(trackingFieldErrors?.last4Cccd)}
            placeholder="Ví dụ: 1234"
            className={`w-full h-11 px-3.5 rounded-xl border font-mono text-xs md:text-sm text-[#0F172A] focus:outline-none focus:bg-white transition-all bg-[#F8FAFC] ${
              trackingFieldErrors?.last4Cccd
                ? 'border-red-500 ring-2 ring-red-200'
                : 'border-[#CBD5E1] focus:border-[#B90E23]'
            }`}
          />
          {trackingFieldErrors?.last4Cccd && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {trackingFieldErrors.last4Cccd}
            </p>
          )}
          <span className="text-[11px] text-slate-600">
            Dùng 4 số cuối CCCD của người đã gửi hồ sơ.
          </span>
        </div>

        {trackingError && (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-xs text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{trackingError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={trackingLoading}
          className="w-full h-11 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-bold transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 shadow-xs disabled:opacity-60 gov-focus-ring"
        >
          {trackingLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Đang tra cứu…</span>
            </>
          ) : (
            <>
              <Search className="w-4 h-4" />
              <span>Tra cứu ngay</span>
            </>
          )}
        </button>
      </form>

      {myDossiers.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-700">Mở nhanh hồ sơ gần đây trên thiết bị này</h3>
          {myDossiers.slice(0, 3).map((dossier) => (
            <button
              key={dossier.id}
              type="button"
              disabled={trackingLoading}
              onClick={() => onOpenRecentDossier(dossier)}
              className="flex min-h-11 flex-wrap items-center justify-between gap-1 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 gov-focus-ring"
            >
              <span className="font-medium">{dossier.formType}</span>
              <span className="font-mono text-xs text-[#9F0C1E]">{dossier.id}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const result = (
    <div className="flex flex-col gap-4 lg:col-span-6 lg:col-start-7 lg:row-start-1">
      {trackingResult ? (
        <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#B90E23]" />
              <h2 ref={resultHeading} tabIndex={-1} className="rounded text-base font-semibold text-slate-900 gov-focus-ring">
                Chi tiết hồ sơ
              </h2>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide border ${
                ['OFFICIALLY_ACCEPTED', 'APPROVED', 'CENTER_SIGNED', 'READY_FOR_RETURN', 'COMPLETED'].includes(
                  (trackingResult.status || '').toUpperCase()
                )
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                  : ['SUPPLEMENTED', 'UNDER_APPRAISAL', 'PENDING_UBND_SIGNATURE', 'TRANSFERRED_AWAITING_DECISION'].includes(
                      (trackingResult.status || '').toUpperCase()
                    )
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]'
                  : trackingResult.status === 'SUPPLEMENT_REQUIRED'
                  ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                  : trackingResult.status === 'REJECTED'
                  ? 'bg-[#FEE2E2] text-[#7F1D1D] border-[#FCA5A5]'
                  : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              {getDossierStatusLabelVi(trackingResult.status, Boolean(trackingResult.receiptVerified))}
            </span>
          </div>

          <div className="flex flex-col gap-3 text-xs">
            {/* TASK-053 & TASK-054: Top-priority Next-Action & Inline Supplement Card placed ABOVE metadata & history */}
            <DossierNextActionCard
              key={trackingResult.dossierCode}
              trackingResult={trackingResult}
              handlingWard={handlingWard}
              trackingLast4Cccd={verifiedLast4Cccd}
              onSupplementSubmitted={onSupplementSubmitted}
            />

            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">
                  {trackingResult.receiptVerified ? 'Mã hồ sơ chính thức:' : 'Mã bản nháp SmartWard:'}
                </span>
                <div className="flex items-center gap-1.5">
                  <code className="font-mono font-bold text-sm text-[#0F2942] bg-[#E2E8F0] px-2 py-0.5 rounded">
                    {trackingResult.dossierCode}
                  </code>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-white border border-slate-300 text-slate-700">
                    {trackingResult.qrKind || (trackingResult.receiptVerified ? 'SW_RECEIPT' : 'SW_DRAFT')}
                  </span>
                </div>
              </div>
              {trackingResult.officialReceiptNo && (
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Số biên nhận tiếp nhận:</span>
                  <code className="font-mono font-bold text-[#065F46] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#A7F3D0]">
                    {trackingResult.officialReceiptNo}
                  </code>
                </div>
              )}
              {trackingResult.receivingAgency && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B] shrink-0">Cơ quan tiếp nhận:</span>
                  <span className="font-semibold text-[#0F172A] text-right">
                    {trackingResult.receivingAgency}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Thủ tục hành chính:</span>
                <span className="font-bold text-[#0F172A] text-right max-w-xs">{trackingResult.procedureName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Số định danh công dân:</span>
                <code className="font-mono font-bold text-[#9F0C1E]">{trackingResult.citizenCccd}</code>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[#64748B] shrink-0">Đơn vị thụ lý:</span>
                <div className="text-right">
                  <span className="font-semibold text-[#0F172A] block">
                    {handlingWard
                      ? `UBND ${handlingWard.name}`
                      : trackingResult.wardCode
                      ? `Đơn vị mã ${trackingResult.wardCode}`
                      : `UBND ${currentWard.name}`}
                  </span>
                  {handlingWard && (
                    <>
                      <span className="text-[11px] text-[#475569] block mt-0.5">
                        {handlingWard.officeAddress}
                      </span>
                      <span className="text-[10px] text-[#64748B] block">
                        {handlingWard.workingHours || DEFAULT_HOURS}
                        {(!handlingWard.workingHours ||
                          handlingWard.workingHours.trim() === DEFAULT_HOURS) &&
                          ' (giờ mặc định)'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* SLA Deadline Box — ONLY rendered when Backend has verified slaDeadline (TASK-053) */}
            {Boolean(
              trackingResult.slaDeadline &&
                !Number.isNaN(new Date(trackingResult.slaDeadline).getTime())
            ) && (
              <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-between text-xs text-[#1E40AF]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <div>
                    <span className="font-bold block">Hạn trả kết quả xác định:</span>
                    <span className="text-[11px] text-[#3B82F6]">
                      Theo quy định chuẩn dịch vụ Một cửa cấp xã
                    </span>
                  </div>
                </div>
                <span className="font-mono font-extrabold text-sm text-[#1D4ED8]">
                  {formatSlaDeadlineVi(trackingResult.slaDeadline, false)}
                </span>
              </div>
            )}

            {/* Officer Feedback */}
            {trackingResult.officerFeedback && (
              <div className="p-3.5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-col gap-1 text-xs text-[#92400E]">
                <span className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Ý kiến cán bộ tiếp nhận:</span>
                </span>
                <p className="text-xs leading-relaxed text-[#78350F] pl-5">{trackingResult.officerFeedback}</p>
              </div>
            )}

            {/* Appointment Code */}
            {trackingResult.appointmentCode && (
              <div className="p-3.5 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-between text-xs text-[#166534]">
                <div>
                  <span className="font-bold block">Mã số lịch hẹn nhận kết quả:</span>
                  <span className="text-[11px] text-[#15803D]">
                    Vui lòng mang theo bản chính giấy tờ để đối chiếu
                  </span>
                </div>
                <code className="font-mono font-extrabold text-sm text-[#15803D] bg-white px-2.5 py-1 rounded-lg border border-[#86EFAC]">
                  {trackingResult.appointmentCode}
                </code>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1">
              <span>Thời điểm nộp: {new Date(trackingResult.createdAt).toLocaleString('vi-VN')}</span>
              <span>Cập nhật: {new Date(trackingResult.updatedAt).toLocaleString('vi-VN')}</span>
            </div>

            {/* P3: Timeline lấy từ dossier_events (7.4) */}
            {trackingResult.timeline && trackingResult.timeline.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex flex-col gap-2">
                <span className="font-bold text-xs text-[#0F172A] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#B90E23]" />
                  <span>Lịch sử xử lý hồ sơ (Tiến trình Một cửa):</span>
                </span>
                <div className="space-y-2">
                  {trackingResult.timeline.map((evt, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <div className="w-2 h-2 rounded-full bg-[#B90E23] mt-1.5 shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800">{evt.toStatus}</span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {new Date(evt.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        {evt.reason && (
                          <p className="text-slate-600 text-[11px] mt-0.5">{evt.reason}</p>
                        )}
                        <span className="text-[10px] text-slate-400">Cán bộ phụ trách: {evt.who}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col items-center justify-center text-center text-slate-600 gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#9F0C1E]">
            <Clock className="w-7 h-7" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-[#0F172A]">Chưa mở hồ sơ</h3>
            <p className="text-xs text-[#64748B] mt-1 max-w-xs leading-relaxed">
              Chọn hồ sơ đã lưu hoặc nhập mã để xem tiến độ và yêu cầu bổ sung.
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {trackingResult && result}
      {lookup}
      {!trackingResult && result}
    </section>
  );
};
