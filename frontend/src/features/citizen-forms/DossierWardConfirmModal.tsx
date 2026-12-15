import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Check, Crosshair, Info, MapPin, RefreshCw, Search, Send, X } from 'lucide-react';
import type { WardItem } from '../../data/anGiangWards';
import {
  filterCommuneWards,
  formatDistanceVi,
  resolveNearestCommuneWard,
} from './wardConfirmHelper';

export interface DossierWardConfirmModalProps {
  open: boolean;
  currentWard: WardItem;
  allWards: WardItem[];
  procedureCode: string;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (targetWard: WardItem) => void;
}

export const DossierWardConfirmModal: React.FC<DossierWardConfirmModalProps> = ({
  open,
  currentWard,
  allWards,
  procedureCode,
  submitting,
  onCancel,
  onConfirm,
}) => {
  const [selectedWard, setSelectedWard] = useState<WardItem>(currentWard);
  const [searchTerm, setSearchTerm] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedWard(currentWard);
    setSearchTerm('');
    setDetectingGps(false);
    setGpsNotice(null);
  }, [open, currentWard]);

  const filteredWards = useMemo(
    () => filterCommuneWards(allWards, searchTerm),
    [allWards, searchTerm]
  );

  if (!open) return null;

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice({
        kind: 'error',
        text: 'Trình duyệt hiện không hỗ trợ định vị GPS. Vui lòng chọn Xã/Phường thủ công bên dưới.',
      });
      return;
    }

    setDetectingGps(true);
    setGpsNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = resolveNearestCommuneWard(
          pos.coords.latitude,
          pos.coords.longitude,
          allWards
        );
        setSelectedWard(nearest.ward);
        setDetectingGps(false);
        setGpsNotice({
          kind: 'ok',
          text: `Đã xác định cơ quan gần nhất theo vị trí hiện tại: ${nearest.ward.name} (${formatDistanceVi(nearest.distanceMeters)}).`,
        });
      },
      (err) => {
        setDetectingGps(false);
        if (err?.code === 1) {
          setGpsNotice({
            kind: 'error',
            text: 'Bạn chưa cấp quyền truy cập vị trí GPS. Vui lòng chọn Xã/Phường thủ công trong danh sách.',
          });
        } else if (err?.code === 3) {
          setGpsNotice({
            kind: 'error',
            text: 'Hết thời gian chờ tín hiệu GPS. Vui lòng thử lại hoặc chọn Xã/Phường thủ công.',
          });
        } else {
          setGpsNotice({
            kind: 'error',
            text: 'Không thể lấy vị trí hiện tại. Vui lòng kiểm tra GPS hoặc chọn Xã/Phường thủ công.',
          });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-ward-confirm-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="dossier-ward-confirm-title" className="text-sm sm:text-base font-extrabold text-[#0F2942]">
                Xác nhận xã/phường tiếp nhận hồ sơ
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Thủ tục <span className="font-mono font-bold text-[#750715]">{procedureCode}</span> • Vui lòng kiểm tra đúng địa bàn trước khi gửi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Đóng hộp thoại xác nhận xã/phường"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3.5 overflow-y-auto">
          <div
            data-testid="selected-ward-confirm-card"
            className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] flex flex-col gap-1"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
              Cơ quan tiếp nhận đang chọn
            </span>
            <p className="text-sm font-extrabold text-[#0F2942]">
              UBND / TTPVHCC {selectedWard.name}
            </p>
            <p className="text-xs text-slate-700 flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
              <span>{selectedWard.officeAddress}</span>
            </p>
            {selectedWard.phoneNumber && (
              <p className="text-[11px] text-slate-600">
                Điện thoại Một cửa: <strong>{selectedWard.phoneNumber}</strong>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={detectingGps || submitting}
            className="w-full py-2.5 px-3.5 rounded-xl bg-[#0F2942] hover:bg-[#1E3A5F] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition gov-focus-ring"
          >
            {detectingGps ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang xác định vị trí GPS…</span>
              </>
            ) : (
              <>
                <Crosshair className="w-4 h-4" />
                <span>Dùng vị trí hiện tại (gửi cơ quan gần nhất)</span>
              </>
            )}
          </button>

          {gpsNotice && (
            <div
              role="status"
              className={`p-3 rounded-xl text-xs border ${
                gpsNotice.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {gpsNotice.text}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor="confirm-ward-search-input" className="text-xs font-bold text-slate-700">
              Hoặc tìm &amp; đổi sang xã/phường khác nếu chưa đúng:
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="confirm-ward-search-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Nhập tên xã/phường/đặc khu (vd: Bình An, Long Xuyên...)"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              />
            </div>

            <div
              role="listbox"
              aria-label="Danh sách xã, phường, đặc khu tỉnh An Giang"
              className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white"
            >
              {filteredWards.length === 0 ? (
                <div className="p-3 text-xs text-slate-500 text-center">
                  Không tìm thấy đơn vị phù hợp với từ khóa &ldquo;{searchTerm}&rdquo;.
                </div>
              ) : (
                filteredWards.map((ward) => {
                  const isSelected = ward.code === selectedWard.code;
                  return (
                    <button
                      key={ward.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => setSelectedWard(ward)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#ECFDF5] text-[#065F46] font-bold'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{ward.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{ward.area}</div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#059669] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Mỗi công dân (theo số CCCD) được gửi tối đa <strong>5 hồ sơ/ngày</strong> trên toàn hệ thống.
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-50 gov-focus-ring"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedWard)}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:bg-slate-400 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs gov-focus-ring"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang gửi…</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Xác nhận gửi tới {selectedWard.name}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
