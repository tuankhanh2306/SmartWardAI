import React, { useEffect, useMemo, useState } from 'react';
import { loadWardContacts, type WardContactEntry } from '../api/modules/wardContacts.api';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Flame,
  HeartPulse,
  MapPin,
  Navigation,
  PhoneCall,
  Shield,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useWard } from '../context/WardContext';
import { useRole } from '../context/RoleContext';
import {
  EMERGENCY_DIRECTORY_VERIFIED_DATE,
  NATIONAL_EMERGENCY_HOTLINES,
  resolveNearestEmergencyContacts,
} from '../data/emergencyDirectoryCatalog';

const HOTLINE_STYLES: Record<string, { accentBg: string; accentBorder: string; buttonBg: string }> = {
  POLICE: {
    accentBg: 'bg-[#FEF2F2]',
    accentBorder: 'border-[#FCA5A5]',
    buttonBg: 'bg-[#DC2626] hover:bg-[#B91C1C]',
  },
  MEDICAL: {
    accentBg: 'bg-[#FFF7ED]',
    accentBorder: 'border-[#FDBA74]',
    buttonBg: 'bg-[#EA580C] hover:bg-[#C2410C]',
  },
  RESCUE: {
    accentBg: 'bg-[#FEFCE8]',
    accentBorder: 'border-[#FDE047]',
    buttonBg: 'bg-[#B45309] hover:bg-[#92400E]',
  },
};

/**
 * TASK-061 + GPS Nearest Emergency Directory (102 Wards of An Giang):
 * - Mở trực tiếp TRƯỚC KHI đăng nhập, KHÔNG bắt chụp ảnh hay bắt buộc bật GPS mới gọi được 112/113/114/115.
 * - Khi người dân bật GPS (hoặc chọn 1 trong 102 xã/phường/đặc khu), tự tính khoảng cách Haversine
 *   để hiển thị ngay Y tế cấp cứu, Công an và PCCC & Cứu hộ gần nhất có số đã xác minh nguồn chính thức.
 * - Tuyệt đối KHÔNG hiển thị số chưa xác minh cho cấp xã; bấm gọi KHÔNG tự tạo phiếu SmartWard.
 */
export const EmergencyHelpPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentWard, allWards, setWard } = useWard();
  const { role, enterAsCitizen } = useRole();

  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locMessage, setLocMessage] = useState<string | null>(null);

  useEffect(() => {
    const latParam = searchParams.get('lat');
    const lonParam = searchParams.get('lon');
    const wardParam = searchParams.get('ward')?.trim().toUpperCase();
    const fromTrafficReport = searchParams.get('fromTrafficReport') === '1';

    const parsedLat = latParam ? Number(latParam) : NaN;
    const parsedLon = lonParam ? Number(lonParam) : NaN;
    if (Number.isFinite(parsedLat) && Number.isFinite(parsedLon)) {
      setGpsCoords({ lat: parsedLat, lon: parsedLon });
      const resolved = resolveNearestEmergencyContacts({
        gpsCoords: { lat: parsedLat, lon: parsedLon },
        wardCode: wardParam || currentWard.code,
      });
      const matchedWard = allWards.find((w) => w.code === resolved.detectedWard.wardCode);
      if (matchedWard && matchedWard.code !== currentWard.code) {
        setWard(matchedWard);
      }
      if (fromTrafficReport) {
        setLocMessage(
          `Đã lấy tự động vị trí từ báo cáo tai nạn gần ${resolved.detectedWard.wardName} — hiển thị Cấp cứu & Công an gần nhất.`
        );
      }
    } else if (wardParam) {
      const matchedWard = allWards.find((w) => w.code.toUpperCase() === wardParam);
      if (matchedWard && matchedWard.code !== currentWard.code) {
        setWard(matchedWard);
      }
    }
  }, [searchParams]);

  const nearest = useMemo(
    () =>
      resolveNearestEmergencyContacts({
        gpsCoords,
        wardCode: currentWard.code,
      }),
    [gpsCoords, currentWard.code]
  );

  const activeWardName = nearest.detectedWard.wardName || currentWard.name;
  const contactWard = nearest.detectedWard.wardCode;
  const [wardContacts, setWardContacts] = useState<{ ward: string; entries: WardContactEntry[] } | null>(null);
  useEffect(() => {
    if (contactWard !== 'AG_P_RACHGIA') return;
    const request = new AbortController();
    loadWardContacts(contactWard, request.signal).then((entries) => {
      if (!request.signal.aborted) setWardContacts({ ward: contactWard, entries });
    }).catch(() => {
      if (!request.signal.aborted) setWardContacts(null);
    });
    return () => { request.abort(); setWardContacts(null); };
  }, [contactWard]);

  const handleCopyNumber = async (num: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(num);
      }
      setCopiedNumber(num);
      window.setTimeout(() => {
        setCopiedNumber((prev) => (prev === num ? null : prev));
      }, 2500);
    } catch {
      setCopiedNumber(num);
    }
  };

  const handleLocateNearestByGps = () => {
    if (!navigator.geolocation) {
      setLocMessage('Trình duyệt không hỗ trợ GPS — bạn có thể chọn trực tiếp 1 trong 102 xã/phường bên dưới.');
      return;
    }
    setLocating(true);
    setLocMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setGpsCoords(coords);
        const resolved = resolveNearestEmergencyContacts({ gpsCoords: coords, wardCode: currentWard.code });
        const matchedWard = allWards.find((w) => w.code === resolved.detectedWard.wardCode);
        if (matchedWard && matchedWard.code !== currentWard.code) {
          setWard(matchedWard);
        }
        setLocMessage(
          `Đã định vị GPS gần ${resolved.detectedWard.wardName} (${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}) và cập nhật cơ sở Y tế · Công an · Cứu hộ gần nhất.`
        );
        setLocating(false);
      },
      () => {
        setLocMessage('Không lấy được GPS — đang hiển thị cơ sở gần nhất theo xã/phường bạn chọn. Bạn vẫn có thể gọi 112/113/114/115 ngay.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleReportRoadDamageToUbnd = () => {
    const params = new URLSearchParams();
    params.set('category', 'ROAD_DAMAGE');
    params.set('fromEmergency', '1');
    params.set('ward', nearest.detectedWard.wardCode);
    if (gpsCoords) {
      params.set('lat', gpsCoords.lat.toFixed(6));
      params.set('lon', gpsCoords.lon.toFixed(6));
    }
    const targetUrl = `/citizen/form?${params.toString()}#incident`;
    if (!role) {
      enterAsCitizen(targetUrl);
      return;
    }
    navigate(targetUrl);
  };

  return (
    <div className="min-h-screen bg-[#FFFBFB] text-[#0F172A] flex flex-col">
      {!role && (
        <div className="bg-[#9F0C1E] text-white px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shadow-xs">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về cổng chính</span>
          </button>
          <span className="text-xs sm:text-sm font-extrabold tracking-tight flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-[#FDE047]" />
            <span>Trợ giúp khẩn cấp · Không cần đăng nhập</span>
          </span>
        </div>
      )}

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-5">
        {/* Urgent Header + GPS / 102-Ward Selector */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white border-2 border-[#FCA5A5] shadow-xs flex flex-col gap-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-[11px] font-extrabold uppercase">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Lối vào 3 · Cần trợ giúp khẩn cấp theo vị trí GPS</span>
            </span>
            <h1 className="mt-2 text-xl sm:text-2xl font-black text-[#991B1B] leading-tight">
              Gọi khẩn cấp ngay — không cần đăng nhập hay chụp ảnh
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Ưu tiên gọi trực tiếp <strong>113 (Công an)</strong>, <strong>115 (Cấp cứu)</strong>,{' '}
              <strong>114 (PCCC &amp; Cứu hộ)</strong> hoặc gọi cơ sở khu vực gần bạn nhất bên dưới. Đây là{' '}
              <strong>đầu mối bên ngoài</strong> — bấm gọi mở thẳng điện thoại và <strong>không tự tạo phiếu</strong>{' '}
              trong SmartWard.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#B90E23] shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold text-[#334155]">
                  Khu vực định vị:{' '}
                  <strong className="text-[#0F172A]">{activeWardName}</strong> (Tỉnh An Giang)
                </span>
                <span className="text-[11px] text-[#475569]">
                  {nearest.locationSource === 'GPS'
                    ? `Đang dùng GPS trực tiếp (cách tâm ${activeWardName} ~${nearest.detectedWardDistanceKm} km)`
                    : 'Đang dùng vị trí xã/phường đã chọn · Bấm nút GPS để tự tìm theo vị trí thực tế'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLocateNearestByGps}
                disabled={locating}
                data-testid="emergency-gps-btn"
                className="h-9 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{locating ? 'Đang định vị GPS...' : 'Định vị GPS gần nhất'}</span>
              </button>

              <select
                aria-label="Chọn 1 trong 102 xã, phường, đặc khu"
                value={nearest.detectedWard.wardCode}
                onChange={(e) => {
                  setGpsCoords(null);
                  const found = allWards.find((w) => w.code === e.target.value);
                  if (found) setWard(found);
                }}
                className="h-9 px-2.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A]"
              >
                {allWards.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {locMessage && (
            <p className="text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl px-3 py-2">
              {locMessage}
            </p>
          )}
        </section>

        {/* TIER 1: 3 National Verified Direct-Call Cards (113 · 115 · 114) */}
        <section aria-label="Đầu số khẩn cấp quốc gia 24/7" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {NATIONAL_EMERGENCY_HOTLINES.map((item) => {
            const st = HOTLINE_STYLES[item.category] || HOTLINE_STYLES.POLICE;
            return (
              <div
                key={item.id}
                className={`p-5 rounded-2xl border-2 ${st.accentBg} ${st.accentBorder} flex flex-col justify-between gap-4 shadow-2xs`}
              >
                <div className="flex flex-col gap-1.5">
                  <span className="self-start px-2 py-0.5 rounded-md bg-white/90 text-[10px] font-bold text-[#7F1D1D] border border-current/15">
                    Ưu tiên gọi ngay · 24/7
                  </span>
                  <div className="font-mono text-4xl font-black tracking-wider text-[#0F172A] mt-1">
                    {item.displayNumber}
                  </div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">{item.title}</h2>
                  <p className="text-xs text-[#334155] leading-relaxed">{item.description}</p>
                </div>

                <div className="flex flex-col gap-2">
                  <a
                    href={`tel:${item.number}`}
                    data-testid={`emergency-call-${item.number}`}
                    className={`w-full py-3 px-4 rounded-xl ${st.buttonBg} text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-xs transition`}
                  >
                    <PhoneCall className="w-4 h-4 shrink-0" />
                    <span>Gọi ngay {item.displayNumber}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyNumber(item.number)}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-[#CBD5E1] text-[#0F172A] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedNumber === item.number ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-800">Đã sao chép {item.displayNumber}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-600" />
                        <span>Sao chép số {item.displayNumber}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </section>

        {contactWard === 'AG_P_RACHGIA' ? (
          <section className="rounded-xl border bg-white p-4">
            <h2 className="mb-2 font-bold">Liên hệ tại {activeWardName}</h2>
            {wardContacts?.ward === contactWard && wardContacts.entries.length > 0 ? (
              <ul className="grid gap-3 md:grid-cols-3">
                {wardContacts.entries.map(({ category, contact, updatedBy, updatedAt }) => (
                  <li key={category} className="rounded-lg border p-3 text-sm">
                    <p className="font-semibold">{contact.unit}</p>
                    {contact.address && <p>{contact.address}</p>}
                    <a className="font-bold underline" href={`tel:${contact.phone}`}>{contact.phone}</a>
                    <p className="mt-2 text-xs">Nguồn <a className="underline" href={contact.sourceUrl}>{contact.source}</a></p>
                    <p className="text-xs">Cập nhật bởi {updatedBy} · {new Date(updatedAt).toLocaleDateString('vi-VN')}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm">Chưa có danh bạ địa phương khả dụng. Dùng đầu số toàn quốc ở trên khi cần.</p>}
          </section>
        ) : (
        <section
          aria-label="Cơ quan Y tế, Công an và Cứu hộ gần khu vực nhất"
          className="p-5 sm:p-6 rounded-2xl bg-white border border-[#CBD5E1] shadow-xs flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#B90E23]" />
                <span>Cơ quan Y tế · Công an · Cứu hộ gần {activeWardName} nhất</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Chỉ hiển thị các số điện thoại đã đối chiếu nguồn chính thức (ngày {EMERGENCY_DIRECTORY_VERIFIED_DATE}).
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
              102/102 xã, phường được phủ vùng GPS
            </span>
          </div>

          {/* 1. Nearest Medical Facilities (Top 2 Verified Hospitals / TTYT) */}
          <div className="flex flex-col gap-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#C2410C] flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4" />
              <span>Y tế cấp cứu gần nhất (Bệnh viện / Trung tâm Y tế 24/7)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {nearest.nearestMedical.map((med, idx) => (
                <div
                  key={med.id}
                  className="p-4 rounded-xl bg-[#FFF7ED]/60 border border-[#FDBA74] flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-white text-[10px] font-extrabold text-[#9A3412] border border-[#FED7AA]">
                        {idx === 0 ? 'Gần nhất' : 'Dự phòng gần nhất'} · ~{med.distanceKm} km
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B] truncate">
                        Nguồn: {med.source}
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-[#0F172A] mt-0.5">{med.name}</div>
                    <div className="text-xs text-[#475569]">{med.address}</div>
                    <div className="font-mono text-lg font-black text-[#9A3412] mt-1">
                      {med.displayPhone}
                      {med.secondaryDisplayPhone ? (
                        <span className="text-xs font-bold text-[#64748B] ml-2">
                          (Phụ: {med.secondaryDisplayPhone})
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${med.phone}`}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Gọi {med.displayPhone}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyNumber(med.phone)}
                      className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedNumber === med.phone ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-emerald-800">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-600" />
                          <span>Chép</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Nearest Police & Rescue Hubs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {/* Police Card */}
            <div className="p-4 rounded-xl bg-[#FEF2F2]/60 border border-[#FCA5A5] flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase text-[#991B1B] flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    <span>Công an gần nhất</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white text-[10px] font-bold text-[#991B1B] border border-[#FECACA]">
                    ~{nearest.nearestPoliceHub.distanceKm} km
                  </span>
                </div>
                <div className="text-sm font-extrabold text-[#0F172A] mt-0.5">
                  {nearest.verifiedCommunePolice
                    ? nearest.verifiedCommunePolice.unitName
                    : nearest.nearestPoliceHub.name}
                </div>
                <div className="text-xs text-[#475569]">{nearest.nearestPoliceHub.address}</div>
                <div className="font-mono text-lg font-black text-[#991B1B] mt-1">
                  {nearest.verifiedCommunePolice?.displayPhone || nearest.nearestPoliceHub.displayPhone}
                  {!nearest.verifiedCommunePolice && nearest.nearestPoliceHub.secondaryDisplayPhone ? (
                    <span className="text-xs font-bold text-[#64748B] ml-2">
                      (Phụ: {nearest.nearestPoliceHub.secondaryDisplayPhone})
                    </span>
                  ) : null}
                </div>
                {nearest.communePolicePendingNote && (
                  <p className="text-[11px] text-[#7F1D1D] bg-white/80 border border-[#FECACA] rounded-lg px-2.5 py-1.5 mt-1 leading-relaxed">
                    {nearest.communePolicePendingNote}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${nearest.verifiedCommunePolice?.phone || nearest.nearestPoliceHub.phone}`}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>
                    Gọi {nearest.verifiedCommunePolice?.displayPhone || nearest.nearestPoliceHub.displayPhone}
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyNumber(
                      nearest.verifiedCommunePolice?.phone || nearest.nearestPoliceHub.phone
                    )
                  }
                  className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedNumber === (nearest.verifiedCommunePolice?.phone || nearest.nearestPoliceHub.phone) ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-emerald-800">Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" />
                      <span>Chép</span>
                    </>
                  )}
                </button>
              </div>
              <span className="text-[10px] text-[#64748B]">
                Nguồn: {nearest.verifiedCommunePolice?.source || nearest.nearestPoliceHub.source}
              </span>
            </div>

            {/* Rescue / PCCC Card */}
            <div className="p-4 rounded-xl bg-[#FEFCE8]/70 border border-[#FDE047] flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase text-[#92400E] flex items-center gap-1.5">
                    <Flame className="w-4 h-4" />
                    <span>PCCC &amp; Cứu hộ gần nhất</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white text-[10px] font-bold text-[#92400E] border border-[#FDE68A]">
                    ~{nearest.nearestRescueHub.distanceKm} km
                  </span>
                </div>
                <div className="text-sm font-extrabold text-[#0F172A] mt-0.5">
                  {nearest.nearestRescueHub.name}
                </div>
                <div className="text-xs text-[#475569]">{nearest.nearestRescueHub.address}</div>
                <div className="font-mono text-lg font-black text-[#92400E] mt-1">
                  114{' '}
                  <span className="text-sm font-bold text-[#475569]">
                    · Trực ban: {nearest.nearestRescueHub.displayPhone}
                  </span>
                </div>
                <p className="text-[11px] text-[#78350F] bg-white/80 border border-[#FDE68A] rounded-lg px-2.5 py-1.5 mt-1 leading-relaxed">
                  Lực lượng PCCC &amp; CNCH tiếp nhận khẩn cấp 24/7 qua <strong>114</strong> và điều động đội khu vực gần hiện trường nhất.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`tel:${nearest.nearestRescueHub.phone}`}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Gọi {nearest.nearestRescueHub.displayPhone}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyNumber(nearest.nearestRescueHub.phone)}
                  className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedNumber === nearest.nearestRescueHub.phone ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-emerald-800">Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" />
                      <span>Chép</span>
                    </>
                  )}
                </button>
              </div>
              <span className="text-[10px] text-[#64748B]">
                Nguồn: {nearest.nearestRescueHub.source}
              </span>
            </div>
          </div>
        </section>

        )}
        {/* Secondary Separate Track: Accident caused by pothole / infrastructure */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white border border-[#CBD5E1] shadow-xs flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                Tai nạn do ổ gà hoặc hư hỏng đường? Báo sửa đường cho UBND sau khi đã an toàn
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#475569] leading-relaxed">
                Cuộc gọi <strong>113/115</strong> và phiếu báo sửa ổ gà cho{' '}
                <strong>UBND {activeWardName}</strong> là <strong>hai việc có trạng thái riêng</strong>. Sau khi đã gọi
                hỗ trợ khẩn cấp và ở vị trí an toàn, bạn có thể gửi phiếu ổ gà để bàn UBND tiếp nhận và giao sửa đường.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="emergency-report-pothole-btn"
              onClick={handleReportRoadDamageToUbnd}
              className="px-4 py-2.5 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-[#FDE047]" />
              <span>Báo ổ gà cho UBND {activeWardName}</span>
            </button>
          </div>
        </section>

        {/* Honest Phone Verification & Scope Boundary Footer */}
        <section className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#475569] leading-relaxed flex flex-col gap-1">
          <p className="font-bold text-[#0F172A]">
            Phạm vi vận hành SmartWard AI &amp; Nguyên tắc minh bạch số khẩn cấp:
          </p>
          <p>
            • Dự án chỉ vận hành 2 bàn nội bộ: <strong>TTPVHCC</strong> (hồ sơ TTHC) và <strong>UBND</strong> (sự cố
            hiện trường). Công an, Cấp cứu và PCCC là đầu mối bên ngoài.
          </p>
          <p>
            • Hệ thống chỉ hiển thị số đã đối chiếu từ nguồn chính thức (29 Bệnh viện/TTYT khu vực, trực ban Công an
            tỉnh/khu vực, Phòng/Đội PCCC &amp; CNCH và đầu số quốc gia <strong>112 · 113 · 114 · 115</strong>, xác minh ngày{' '}
            {EMERGENCY_DIRECTORY_VERIFIED_DATE}). Các số máy bàn cấp xã chưa công khai chuẩn hóa được giữ trạng thái chờ
            xác minh — tuyệt đối không tự tạo số.
          </p>
        </section>
      </main>
    </div>
  );
};

export default EmergencyHelpPage;
