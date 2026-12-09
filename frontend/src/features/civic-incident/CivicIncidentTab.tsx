import React, { useState } from 'react';
import {
  AlertCircle, AlertTriangle, Camera, Check, CheckCircle2,
  Layers, MapPin, Navigation, PhoneCall, Radio, RefreshCw, RotateCcw, Send, Shield, X
} from 'lucide-react';
import { AN_GIANG_WARDS, type WardItem } from '../../data/anGiangWards';
import type { IssueReportResponse, LiveCitizenIncident } from '../../api/client';
import { trackCitizenIncident, type IssueCluster } from '../../api/modules/incident.api';
import { IncidentLocationMap } from './IncidentLocationMap';

export interface CivicIncidentTabProps {
  currentWard: WardItem;
  manualWardCode: string;
  setManualWardCode: (v: string) => void;
  handleGetLocation: (silent?: boolean) => void;
  gpsLoading: boolean;
  handleSimulateCrossWardGps: (code: string, addr: string) => void;
  unverifiedSampleWard?: WardItem;
  locationSource: 'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT' | 'MANUAL' | 'gps' | 'manual_pin' | 'address_geocode';
  addressText: string;
  setAddressText: (v: string) => void;
  resolvedJurisdiction: any;
  manualWardSelectRef: React.RefObject<HTMLSelectElement | null>;
  setLatitude: (v: number) => void;
  setLongitude: (v: number) => void;
  category: string;
  setCategory: (v: string) => void;
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  setUrgency: (v: 'HIGH' | 'MEDIUM' | 'LOW') => void;
  description: string;
  setDescription: (v: string) => void;
  phoneInputRef: React.RefObject<HTMLInputElement | null>;
  reporterPhone: string;
  setReporterPhone: (v: string) => void;
  phoneError: string | null;
  setPhoneError: (v: string | null) => void;
  isValidPhone: (p: string) => boolean;
  handleReport: () => void;
  reportLoading: boolean;
  gpsScanBanner: string | null;
  gpsAccuracy: number | null;
  latitude: number;
  longitude: number;
  incidentMapContainerRef?: React.RefObject<HTMLDivElement | null>;
  reportResult: IssueReportResponse | null;
  myIncidents: LiveCitizenIncident[];
  userGpsLocation?: { lat: number; lon: number; accuracy: number } | null;
  onLocationChange?: (lat: number, lon: number, source: 'GPS' | 'PIN_DRAGGED', accuracyM?: number) => void;
  onRecenterToGps?: () => void;
  isAddressManuallyEdited?: boolean;
  isGeocodingAddress?: boolean;
  onResetAddressFromPin?: () => void;
  incidentErrors?: Record<string, string>;
  onClearIncidentError?: (field: string) => void;
  incidentPhotos?: Array<{ file: File; previewUrl: string }>;
  onAddIncidentPhotos?: (files: FileList | null) => void;
  onRemoveIncidentPhoto?: (index: number) => void;
  fromEmergency?: boolean;
  onOpenEmergencyHelp?: () => void;
}

export const CivicIncidentTab: React.FC<CivicIncidentTabProps> = (props) => {
  const {
    currentWard, manualWardCode, setManualWardCode, handleGetLocation, gpsLoading,
    handleSimulateCrossWardGps, unverifiedSampleWard, locationSource, addressText, setAddressText,
    resolvedJurisdiction, manualWardSelectRef, setLatitude, setLongitude,
    category, setCategory, urgency, setUrgency, description, setDescription,
    phoneInputRef, reporterPhone, setReporterPhone, phoneError, setPhoneError,
    isValidPhone, handleReport, reportLoading, gpsScanBanner, gpsAccuracy,
    latitude, longitude, reportResult, myIncidents,
    userGpsLocation, onLocationChange, onRecenterToGps, isAddressManuallyEdited, isGeocodingAddress, onResetAddressFromPin,
    incidentErrors, onClearIncidentError,
    incidentPhotos = [], onAddIncidentPhotos, onRemoveIncidentPhoto,
    fromEmergency = false,
    onOpenEmergencyHelp,
  } = props;

  const [liveTrackedById, setLiveTrackedById] = useState<Record<string, IssueCluster>>({});
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [lookupCodeInput, setLookupCodeInput] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<IssueCluster | null>(null);

  const handleRefreshCitizenIncident = async (code: string) => {
    setRefreshingId(code);
    try {
      const tracked = await trackCitizenIncident(code);
      setLiveTrackedById((prev) => ({ ...prev, [code]: tracked }));
    } catch {
      // Giữ trạng thái cục bộ nếu sự cố chưa đồng bộ lên máy chủ hoặc đang ngoại tuyến
    } finally {
      setRefreshingId(null);
    }
  };

  const handleLookupByCode = async () => {
    const clean = lookupCodeInput.trim();
    if (!clean) {
      setLookupError('Vui lòng nhập mã sự cố (CLUST_...) hoặc mã phản ánh (RPT_...).');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const tracked = await trackCitizenIncident(clean);
      setLookupResult(tracked);
    } catch (error) {
      setLookupResult(null);
      const status = (error as { response?: { status?: number } })?.response?.status;
      setLookupError(status === 404
        ? 'Không tìm thấy mã phản ánh trên máy chủ đang kết nối.'
        : status === 400
          ? 'Mã phản ánh chưa đúng. Kiểm tra lại mã rồi thử lại.'
          : 'Chưa tra cứu được trên máy chủ. Kiểm tra kết nối rồi thử lại.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
        <section className="flex flex-col gap-5 animate-fadeIn">
          {fromEmergency && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#FFFBEB] border-2 border-[#F59E0B] text-[#78350F] text-xs sm:text-sm flex items-start gap-3 shadow-xs"
            >
              <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1">
                <strong className="font-extrabold text-[#92400E]">
                  Hai luồng riêng biệt: Cuộc gọi 113 / 115 là cứu hộ khẩn cấp; biểu mẫu này gửi UBND xử lý hiện trường
                </strong>
                <p className="leading-relaxed">
                  Hãy bảo đảm nạn nhân đã được gọi cấp cứu (<strong className="font-mono">115</strong>) hoặc Công an (<strong className="font-mono">113</strong>) trực tiếp. Phản ánh bên dưới chỉ chuyển về{' '}
                  <strong>UBND {resolvedJurisdiction?.ward?.name || currentWard.name}</strong> để khắc phục ổ gà / mối nguy trên đường — không tự gọi thay cơ quan khẩn cấp.
                </p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (6 Cols / 50%): Compact Citizen Incident Form */}
            <div className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col gap-5">
              {/* STEP 1: LOCATION & MANUAL OVERRIDE GUARD */}
              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-extrabold text-[#881320] flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-[#B90E23]" />
                    <span>1. Vị trí sự cố</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setManualWardCode('');
                      onClearIncidentError?.('locationSource');
                      handleGetLocation(false);
                    }}
                    disabled={gpsLoading}
                    className="px-3 py-1.5 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-60 gov-focus-ring"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{gpsLoading ? 'Đang định vị...' : 'Định vị GPS'}</span>
                  </button>
                </div>

                {/* Quick Presets from SSOT AN_GIANG_WARDS */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#475569] mr-1">
                    Thử nhanh:
                  </span>
                  {(['AG_P_CHAUDOC', 'AG_P_LONGXUYEN', 'AG_X_ANPHU'] as const).map((code) => {
                    const w = AN_GIANG_WARDS.find((item) => item.code === code);
                    if (!w) return null;
                    return (
                      <button
                        key={w.code}
                        type="button"
                        onClick={() => {
                          onClearIncidentError?.('locationSource');
                          handleSimulateCrossWardGps(w.code, w.officeAddress);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF2F2] text-[#750715] border border-[#CBD5E1] hover:border-[#FECACA] text-[11px] font-bold transition cursor-pointer gov-focus-ring"
                      >
                        {w.name}
                      </button>
                    );
                  })}
                  {unverifiedSampleWard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearIncidentError?.('locationSource');
                        handleSimulateCrossWardGps(
                          unverifiedSampleWard.code,
                          `Khu vực ${unverifiedSampleWard.name}`
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-bold transition cursor-pointer gov-focus-ring"
                      title="Thử trường hợp địa bàn có dữ liệu tọa độ 'unverified'"
                    >
                      Xã &apos;unverified&apos;
                    </button>
                  )}
                </div>

                {/* Editable Location Input Box */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#334155]">
                    <label htmlFor="p4-address-text" className="font-bold">
                      Địa chỉ sự cố:
                    </label>
                    <div className="flex items-center gap-2">
                      {isGeocodingAddress && (
                        <span className="text-[10.5px] font-bold text-blue-700 flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>Đang tìm địa chỉ...</span>
                        </span>
                      )}
                      {isAddressManuallyEdited && onResetAddressFromPin && (
                        <button
                          type="button"
                          onClick={onResetAddressFromPin}
                          className="text-[11px] text-[#B90E23] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Theo ghim</span>
                        </button>
                      )}
                      <span className={`font-semibold px-2 py-0.5 rounded text-[10px] ${
                        locationSource === 'WARD_DEFAULT'
                          ? 'bg-amber-100 text-amber-800'
                          : locationSource === 'PIN_DRAGGED' || locationSource === 'manual_pin'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {locationSource === 'WARD_DEFAULT'
                          ? 'Mặc định (Chưa chốt)'
                          : locationSource === 'PIN_DRAGGED' || locationSource === 'manual_pin'
                          ? 'Ghim kéo thả'
                          : 'Định vị GPS'}
                      </span>
                    </div>
                  </div>
                  <input
                    id="p4-address-text"
                    type="text"
                    value={addressText}
                    onChange={(e) => setAddressText(e.target.value)}
                    placeholder={isGeocodingAddress ? 'Đang tìm địa chỉ...' : 'Số nhà, tên đường hoặc để trống dùng tọa độ...'}
                    className="w-full h-10 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-xs md:text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#B90E23] shadow-2xs"
                  />
                  <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                    <Shield className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Chỉ dùng để xác định vị trí xử lý sự cố.</span>
                  </p>
                </div>

                {/* Manual Ward Selector — Mandatory when coordinate data is 'unverified' or undetermined */}
                <div
                  className={`p-3 rounded-xl border flex flex-col gap-1.5 ${
                    !resolvedJurisdiction.canAutoRoute
                      ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#92400E]'
                      : 'bg-white border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="p4-manual-ward-select" className="text-xs font-bold">
                      {!resolvedJurisdiction.canAutoRoute
                        ? 'Chọn xã/phường tiếp nhận:'
                        : 'Đơn vị tiếp nhận:'}
                    </label>
                    {manualWardCode && (
                      <button
                        type="button"
                        onClick={() => setManualWardCode('')}
                        className="text-[11px] font-bold text-[#9F0C1E] underline cursor-pointer"
                      >
                        Tự động lại
                      </button>
                    )}
                  </div>
                  <select
                    id="p4-manual-ward-select"
                    ref={manualWardSelectRef}
                    value={manualWardCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setManualWardCode(code);
                      const chosen = AN_GIANG_WARDS.find((w) => w.code === code);
                      // Only move map center to ward office if user has not confirmed GPS/Pin yet
                      if (chosen && locationSource === 'WARD_DEFAULT') {
                        setLatitude(chosen.lat);
                        setLongitude(chosen.lon);
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] gov-focus-ring"
                  >
                    <option value="">
                      {resolvedJurisdiction.canAutoRoute && resolvedJurisdiction.ward
                        ? `Tự động: ${resolvedJurisdiction.ward.name}`
                        : '-- Chọn xã/phường thủ công --'}
                    </option>
                    {AN_GIANG_WARDS.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.name}{w.coordSource === 'unverified' ? ' (chọn thủ công)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* STEP 2: CATEGORY, URGENCY & DESCRIPTION */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <span id="p4-cat-label" className="text-xs font-bold text-[#334155]">
                    2. Chọn danh mục sự cố *
                  </span>
                  <div role="group" aria-labelledby="p4-cat-label" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'ROAD_DAMAGE', label: 'Hạ Tầng Đường' },
                      { id: 'FLOODING', label: 'Ngập Nước' },
                      { id: 'LIGHTING_ELECTRICAL', label: 'Chiếu Sáng / Điện' },
                      { id: 'ENVIRONMENT', label: 'Môi Trường' },
                      { id: 'ORDER_SECURITY', label: 'Trật Tự Đô Thị' },
                      { id: 'TRAFFIC_ACCIDENT', label: 'Tai Nạn Giao Thông' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={category === cat.id}
                        onClick={() => { setCategory(cat.id); onClearIncidentError?.('category'); }}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer gov-focus-ring ${
                          category === cat.id
                            ? 'bg-[#B90E23] text-white border-[#8F0A1B] shadow-xs'
                            : 'bg-[#F8FAFC] hover:bg-[#FEF2F2] text-[#334155] border-[#CBD5E1]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {incidentErrors?.category && <p role="alert">{incidentErrors.category}</p>}

                {/* Urgency Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <span id="p4-urgency-label" className="text-xs font-bold text-[#334155] mr-1">
                    Mức độ:
                  </span>
                  <div role="group" aria-labelledby="p4-urgency-label" className="flex flex-1 items-center gap-1.5 min-w-[200px]">
                    {([
                      { id: 'HIGH', label: 'Tin Khẩn' },
                      { id: 'MEDIUM', label: 'Cần Sớm' },
                      { id: 'LOW', label: 'Thường' },
                    ] as const).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setUrgency(u.id)}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold border transition cursor-pointer gov-focus-ring ${
                          urgency === u.id
                            ? u.id === 'HIGH'
                              ? 'bg-[#DC2626] text-white border-[#DC2626] shadow-xs'
                              : 'bg-[#B90E23] text-white border-[#8F0A1B] shadow-xs'
                            : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description Content Box */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="p4-description" className="text-xs font-bold text-[#334155]">
                    Mô tả sự cố * (ít nhất 10 ký tự)
                  </label>
                  <textarea
                    id="p4-description"
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (incidentErrors?.description) onClearIncidentError?.('description');
                    }}
                    aria-invalid={Boolean(incidentErrors?.description)}
                    rows={3}
                    className={`w-full p-3 rounded-xl bg-[#F8FAFC] border text-xs md:text-sm text-[#0F172A] focus:outline-none focus:bg-white resize-none transition-all ${
                      incidentErrors?.description
                        ? 'border-red-500 ring-2 ring-red-200'
                        : 'border-[#CBD5E1] focus:border-[#B90E23]'
                    }`}
                    placeholder="Mô tả ngắn gọn hiện trạng, mức độ ảnh hưởng..."
                  />
                  {incidentErrors?.description && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {incidentErrors.description}
                    </p>
                  )}
                </div>

                {/* TASK-031: Citizen Web Field Photos (max 3, JPEG/PNG/WebP <= 5MB) */}
                {onAddIncidentPhotos && (
                  <div className="flex flex-col gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1]">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="p4-incident-photos" className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[#B90E23]" />
                        <span>Ảnh hiện trường ({incidentPhotos.length}/3 ảnh, cần ít nhất 1 ảnh)</span>
                      </label>
                      {incidentPhotos.length < 3 && (
                        <label
                          htmlFor="p4-incident-photos"
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF2F2] text-[#750715] border border-[#CBD5E1] text-[11px] font-bold cursor-pointer"
                        >
                          + Chọn ảnh
                        </label>
                      )}
                    </div>
                    <input
                      id="p4-incident-photos"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        onAddIncidentPhotos(e.target.files);
                        e.currentTarget.value = '';
                      }}
                    />
                    {incidentPhotos.length === 0 && incidentErrors?.photoCount && <p role="alert">{incidentErrors.photoCount}</p>}
                    {incidentPhotos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {incidentPhotos.map((item, idx) => (
                          <div key={item.previewUrl} className="relative aspect-square rounded-lg overflow-hidden border border-[#CBD5E1] bg-white">
                            <img src={item.previewUrl} alt={`Ảnh sự cố ${idx + 1}`} className="w-full h-full object-cover" />
                            {onRemoveIncidentPhoto && (
                              <button
                                type="button"
                                onClick={() => onRemoveIncidentPhoto(idx)}
                                aria-label={`Xóa ảnh ${idx + 1}`}
                                className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-red-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* STEP 3: OPTIONAL CONTACT PHONE NUMBER */}
              <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="p4-reporter-phone" className="text-xs sm:text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5">
                    <PhoneCall className="w-4 h-4 text-[#B90E23]" />
                    <span>3. SĐT liên hệ</span>
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-[#F7EEDF] text-[#750715] border border-[#E5D4B3] text-[10px] font-bold">
                    Không bắt buộc
                  </span>
                </div>

                <input
                  id="p4-reporter-phone"
                  ref={phoneInputRef}
                  type="tel"
                  value={reporterPhone}
                  onChange={(e) => {
                    setReporterPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                    if (incidentErrors?.reporterPhone) onClearIncidentError?.('reporterPhone');
                  }}
                  aria-invalid={Boolean(incidentErrors?.reporterPhone || phoneError)}
                  placeholder="Không bắt buộc (VD: 0918234567)"
                  className={`w-full h-10 px-3.5 rounded-xl bg-white border text-xs md:text-sm font-mono font-semibold text-[#0F172A] focus:outline-none ${
                    incidentErrors?.reporterPhone || phoneError
                      ? 'border-[#DC2626] ring-2 ring-[#FECACA]'
                      : reporterPhone.trim() && isValidPhone(reporterPhone)
                      ? 'border-[#16A34A]'
                      : 'border-[#CBD5E1] focus:border-[#B90E23]'
                  }`}
                />

                {(incidentErrors?.reporterPhone || phoneError) ? (
                  <p role="alert" className="text-xs font-bold text-[#991B1B] flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{incidentErrors?.reporterPhone || phoneError}</span>
                  </p>
                ) : reporterPhone.trim() && isValidPhone(reporterPhone) ? (
                  <p className="text-xs font-semibold text-[#065F46] flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>SĐT hợp lệ ({reporterPhone.trim()})</span>
                  </p>
                ) : null}
              </div>

              {/* Block submission if location has not been confirmed by user */}
              {(locationSource === 'WARD_DEFAULT' || incidentErrors?.locationSource) && (
                <div role="alert" className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{incidentErrors?.locationSource || 'Chạm bản đồ hoặc kéo ghim đỏ để chốt vị trí.'}</span>
                </div>
              )}

              {incidentErrors?.submit && (
                <div role="alert" className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#B90E23] shrink-0" />
                  <span>{incidentErrors.submit}</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs text-[#475569] font-medium">
                  {resolvedJurisdiction.canAutoRoute && resolvedJurisdiction.ward ? (
                    <>
                      Nơi nhận: <strong className="text-[#750715]">UBND {resolvedJurisdiction.ward.name}</strong>
                    </>
                  ) : (
                    <strong className="text-[#92400E]">Chưa xác định được xã, vui lòng chọn thủ công</strong>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleReport}
                  disabled={reportLoading || !resolvedJurisdiction.canAutoRoute || !resolvedJurisdiction.ward || locationSource === 'WARD_DEFAULT'}
                  className="w-full sm:w-auto px-6 py-3 bg-[#B90E23] hover:bg-[#8F0A1B] disabled:bg-[#94A3B8] active:scale-[0.98] text-white rounded-xl font-bold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:cursor-not-allowed gov-focus-ring"
                >
                  {reportLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Đang Gửi Báo Cáo...</span>
                    </>
                  ) : locationSource === 'WARD_DEFAULT' ? (
                    <>
                      <MapPin className="w-4 h-4 text-white" />
                      <span>Chạm Bản Đồ Để Xác Nhận Vị Trí</span>
                    </>
                  ) : resolvedJurisdiction.canAutoRoute && resolvedJurisdiction.ward ? (
                    <>
                      <Send className="w-4 h-4 text-white" />
                      <span>Gửi Báo Cáo Về UBND {resolvedJurisdiction.ward.name}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-white" />
                      <span>Chọn Xã Thủ Công Để Gửi</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* RIGHT COLUMN (6 Cols / 50%): Verified Jurisdiction Routing Card + GIS R=25m Map + Live Results */}
            <div className="lg:col-span-6 flex flex-col gap-4 lg:sticky lg:top-28">
              {/* Dynamic SSOT Jurisdiction Routing Card (No Hardcoded Names/Hotlines) */}
              <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col gap-3.5">
                {resolvedJurisdiction.canAutoRoute && resolvedJurisdiction.ward ? (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex flex-col gap-1.5 transition-all ${
                      resolvedJurisdiction.ward.code !== currentWard.code
                        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                        : 'bg-[#F7EEDF] border-[#E5D4B3] text-[#750715]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-[#B90E23] shrink-0" />
                        <span>
                          Đơn vị tiếp nhận:{' '}
                          <strong className="underline text-[#750715]">
                            UBND {resolvedJurisdiction.ward.name}
                          </strong>
                        </span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white text-[#0F172A] border border-[#CBD5E1]">
                        {resolvedJurisdiction.matchedBy === 'MANUAL_SELECT'
                          ? 'Chọn thủ công'
                          : resolvedJurisdiction.matchedBy === 'TEXT_BOX'
                          ? 'Theo địa chỉ'
                          : 'Theo GPS'}
                      </span>
                    </div>
                    <div className="text-[11px] leading-relaxed space-y-0.5">
                      <p>
                        <strong>Trực ban:</strong>{' '}
                        <span className="font-mono font-bold">{resolvedJurisdiction.ward.phoneNumber}</span>
                      </p>
                      <p className="opacity-95">
                        <strong>Trụ sở:</strong> {resolvedJurisdiction.ward.officeAddress}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border-2 border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] text-xs flex flex-col gap-1.5">
                    <div className="font-extrabold flex items-center gap-2 text-sm text-[#92400E]">
                      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span>Chưa xác định được xã, vui lòng chọn thủ công</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#78350F]">
                      {resolvedJurisdiction.statusReason} Hệ thống <strong>không chuyển tuyến tự động</strong> khi tọa độ chưa được xác minh. Vui lòng chọn trực tiếp đơn vị tiếp nhận trong mục chọn xã ở khung bên trái.
                    </p>
                  </div>
                )}

                {/* Live GPS Status & Low Accuracy Warning */}
                {gpsScanBanner && (
                  <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] text-[11px] text-[#065F46] font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#065F46] shrink-0" />
                    <span>{gpsScanBanner}</span>
                  </div>
                )}

                {gpsAccuracy && gpsAccuracy > 100 && (
                  <div className="p-2.5 rounded-xl bg-[#FEF3C7] border border-[#F59E0B] text-[11px] text-[#92400E] font-medium flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span>
                      Vị trí chưa chính xác (sai số ±{gpsAccuracy}m). Kéo ghim đỏ trên bản đồ để chỉnh lại vị trí hiện trường.
                    </span>
                  </div>
                )}

                {/* Dual-Engine Incident Location Map (Google Maps JS API + Leaflet/OSM Fallback) */}
                <IncidentLocationMap
                  latitude={latitude}
                  longitude={longitude}
                  locationSource={
                    (locationSource === 'manual_pin'
                      ? 'PIN_DRAGGED'
                      : locationSource === 'gps'
                      ? 'GPS'
                      : locationSource === 'address_geocode'
                      ? 'PIN_DRAGGED'
                      : locationSource) as 'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT'
                  }
                  userGpsLocation={userGpsLocation}
                  gpsAccuracy={gpsAccuracy}
                  gpsLoading={gpsLoading}
                  onLocationChange={onLocationChange || ((lat, lon) => { setLatitude(lat); setLongitude(lon); })}
                  onRecenterToGps={onRecenterToGps || (() => handleGetLocation(false))}
                  wardName={currentWard.name}
                />
              </div>

              {/* Live Incident Report Result Card */}
              {reportResult ? (
                <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.05)] flex flex-col gap-3.5 animate-scaleUp">
                  <div
                    className={`p-3.5 rounded-xl flex items-start gap-3 ${
                      reportResult.assignedAction === 'MERGED_INTO_EXISTING_CLUSTER'
                        ? 'bg-[#F7EEDF] border border-[#E5D4B3] text-[#750715]'
                        : 'bg-[#ECFDF5] border border-[#86EFAC] text-[#065F46]'
                    }`}
                  >
                    <Layers className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-bold text-sm">
                        {reportResult.assignedAction === 'MERGED_INTO_EXISTING_CLUSTER'
                          ? 'Đã Ghi Nhận & Gom Chung Cùng Điểm Sự Cố'
                          : `Đã Chuyển Báo Cáo Về UBND ${reportResult.targetWardName || resolvedJurisdiction.ward?.name || ''}`}
                      </h3>
                      <p className="text-xs mt-1 leading-relaxed">{reportResult.message}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                      <span className="text-[#475569]">Đơn vị tiếp nhận:</span>
                      <strong className="text-[#750715] font-extrabold">
                        UBND {reportResult.targetWardName || resolvedJurisdiction.ward?.name || ''}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">SĐT người báo:</span>
                      <strong className="font-mono text-[#0F172A] bg-white px-2 py-0.5 rounded border border-[#CBD5E1]">
                        {reportResult.reporterPhone || reporterPhone.trim() || 'Không cung cấp (Tùy chọn)'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Vị trí hiện trường:</span>
                      <span className="font-semibold text-[#0F172A] text-right max-w-[220px] truncate">
                        {reportResult.addressText || addressText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Mã phản ánh:</span>
                      <strong className="font-mono text-[#9F0C1E]">{reportResult.reportId}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Mã cụm sự cố:</span>
                      <strong className="font-mono text-[#9F0C1E]">{reportResult.clusterCode}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Số phản ánh tại điểm này:</span>
                      <span className="font-bold text-[#750715]">{reportResult.totalReportsInCluster} phản ánh</span>
                    </div>
                  </div>

                  {(reportResult.category || '').toUpperCase() === 'TRAFFIC_ACCIDENT' && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-[#FEF2F2] border-2 border-[#FCA5A5] text-[#7F1D1D] flex flex-col gap-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                        <div className="text-xs sm:text-sm leading-relaxed">
                          <p className="font-extrabold text-[#991B1B]">
                            Cảm ơn bạn đã gửi thông tin tai nạn giao thông!
                          </p>
                          <p className="mt-1 text-[#7F1D1D]">
                            Thông tin kèm vị trí và hình ảnh hiện trường đã được ghi nhận. Nếu bạn thấy tình huống khẩn cấp, hãy gọi ngay cho <strong>Cấp cứu</strong> và <strong>Công an gần nhất</strong>.
                          </p>
                        </div>
                      </div>
                      {onOpenEmergencyHelp && (
                        <button
                          type="button"
                          onClick={onOpenEmergencyHelp}
                          className="w-full py-2.5 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer gov-focus-ring"
                        >
                          <PhoneCall className="w-4 h-4 shrink-0" />
                          <span>Chuyển đến danh sách cuộc gọi khẩn cấp</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#9F0C1E] shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div className="text-xs text-[#334155] space-y-1 leading-relaxed">
                    <h3 className="font-bold text-sm text-[#0F172A]">Chuyển Tuyến An Toàn</h3>
                    <p>
                      Tự động chuyển đúng UBND theo tọa độ GPS.
                    </p>
                  </div>
                </div>
              )}

              {/* CITIZEN INCIDENT LOOKUP BY CODE (Supports tracking iPhone/Web clusterCode or reportCode) */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                  <span className="text-xs font-extrabold text-[#0F2942] flex items-center gap-1.5 uppercase tracking-wide">
                    <Radio className="w-4 h-4 text-[#00687A]" />
                    <span>Tra Cứu Tiến Độ Theo Mã Sự Cố</span>
                  </span>
                  <span className="text-[11px] text-[#475569]">Công khai kết quả xử lý</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={lookupCodeInput}
                    onChange={(e) => {
                      setLookupCodeInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupByCode();
                      }
                    }}
                    placeholder="Nhập mã CLUST_... hoặc RPT_..."
                    className="flex-1 h-9 px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono font-semibold text-[#0F172A] focus:outline-none focus:border-[#00687A]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupByCode()}
                    disabled={lookupLoading}
                    className="h-9 px-3.5 rounded-xl bg-[#0F2942] hover:bg-[#1E3A5F] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${lookupLoading ? 'animate-spin' : ''}`} />
                    <span>Tra cứu</span>
                  </button>
                </div>
                {lookupError && (
                  <p role="alert" className="text-xs font-semibold text-[#991B1B]">
                    {lookupError}
                  </p>
                )}
                {lookupResult && (
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-[#0F2942]">
                        {lookupResult.clusterCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          (lookupResult.status || '').toUpperCase() === 'RESOLVED'
                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                            : (lookupResult.status || '').toUpperCase() === 'IN_PROGRESS'
                            ? 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]'
                            : (lookupResult.status || '').toUpperCase() === 'REJECTED'
                            ? 'bg-red-50 text-red-800 border border-red-200'
                            : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                        }`}
                      >
                        {(lookupResult.status || '').toUpperCase() === 'RESOLVED'
                          ? 'UBND đã hoàn tất'
                          : (lookupResult.status || '').toUpperCase() === 'IN_PROGRESS'
                          ? 'UBND đang xử lý'
                          : (lookupResult.status || '').toUpperCase() === 'REJECTED'
                          ? 'Phản ánh bị từ chối'
                          : 'Chờ tiếp nhận'}
                      </span>
                    </div>
                    <p className="font-bold text-[#0F172A]">{lookupResult.title}</p>
                    {lookupResult.assignedUnit && (
                      <div className="text-[11px] text-[#1E40AF] font-semibold">
                        Đơn vị phụ trách: {lookupResult.assignedUnit}
                      </div>
                    )}
                    {lookupResult.resolutionNote && (
                      <div className="p-2 rounded-lg bg-white border border-[#CBD5E1] text-[11px] text-[#065F46] font-medium">
                        <strong>Kết quả / Phản hồi UBND:</strong> {lookupResult.resolutionNote}
                      </div>
                    )}
                    {lookupResult.externalContactAgency && (
                      <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E]">
                        <strong>Cán bộ UBND đã xác nhận liên hệ:</strong> {lookupResult.externalContactAgency}
                        {lookupResult.externalContactAt
                          ? ` (${new Date(lookupResult.externalContactAt).toLocaleString('vi-VN')})`
                          : ''}
                      </div>
                    )}
                    {Array.isArray(lookupResult.handlingHistory) && lookupResult.handlingHistory.length > 0 && (
                      <div className="mt-1 pt-1.5 border-t border-[#E2E8F0] flex flex-col gap-1">
                        <span className="text-[10px] font-extrabold text-[#475569] uppercase">
                          Diễn biến công bố từ UBND:
                        </span>
                        {lookupResult.handlingHistory.map((h, idx) => (
                          <div key={idx} className="text-[11px] text-[#334155] flex items-start justify-between gap-2">
                            <span>• {h.note || h.action}</span>
                            {h.timestamp && (
                              <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                                {new Date(h.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* CITIZEN INCIDENT TRACKER */}
              {myIncidents.length > 0 && (
                <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex flex-col gap-3">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <span className="text-xs font-extrabold text-[#881320] flex items-center gap-1.5 uppercase tracking-wide">
                      <Radio className="w-4 h-4 text-[#B90E23]" />
                      <span>Tiến Độ Xử Lý Sự Cố Đã Báo ({myIncidents.length})</span>
                    </span>
                    <span className="text-[11px] text-[#475569]">Đồng bộ theo dõi</span>
                  </div>
                  <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
                    {myIncidents.slice(0, 4).map((inc) => {
                      const live = liveTrackedById[inc.id];
                      const effectiveStatus = (live?.status || inc.status || 'PENDING').toUpperCase();
                      const effectiveNote = live?.resolutionNote || inc.officerNote;
                      const effectiveUnit = live?.assignedUnit;
                      return (
                        <div key={inc.id} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col gap-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0F172A] truncate">{inc.title}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                effectiveStatus === 'RESOLVED'
                                  ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                  : effectiveStatus === 'IN_PROGRESS'
                                  ? 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]'
                                  : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                              }`}
                            >
                              {effectiveStatus === 'RESOLVED'
                                ? 'UBND đã hoàn tất'
                                : effectiveStatus === 'IN_PROGRESS'
                                ? 'UBND đang xử lý'
                                : 'Chờ tiếp nhận'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#475569] truncate">
                              UBND {inc.wardName} • {inc.address}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRefreshCitizenIncident(inc.id)}
                              disabled={refreshingId === inc.id}
                              className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[10px] font-bold text-[#0F2942] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <RefreshCw className={`w-3 h-3 ${refreshingId === inc.id ? 'animate-spin' : ''}`} />
                              <span>Cập nhật từ UBND</span>
                            </button>
                          </div>
                          {effectiveUnit && (
                            <div className="text-[11px] text-[#1E40AF] font-semibold">
                              Đơn vị phụ trách: {effectiveUnit}
                            </div>
                          )}
                          {effectiveNote && (
                            <div className="mt-0.5 p-2 rounded-lg bg-white border border-[#CBD5E1] text-[11px] text-[#065F46] font-medium">
                              <strong>Kết quả / Phản hồi UBND:</strong> {effectiveNote}
                            </div>
                          )}
                          {live?.externalContactAgency && (
                            <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E]">
                              <strong>Cán bộ UBND đã xác nhận liên hệ:</strong> {live.externalContactAgency}
                              {live.externalContactAt
                                ? ` (${new Date(live.externalContactAt).toLocaleString('vi-VN')})`
                                : ''}
                            </div>
                          )}
                          {Array.isArray(live?.handlingHistory) && live.handlingHistory.length > 0 && (
                            <div className="mt-0.5 pt-1 border-t border-[#E2E8F0] flex flex-col gap-0.5">
                              {live.handlingHistory.slice(-3).map((h, idx) => (
                                <div key={idx} className="text-[11px] text-[#334155]">
                                  • {h.note || h.action}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
  );
};
