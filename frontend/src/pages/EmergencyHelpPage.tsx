import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useWard } from '../context/WardContext';
import { useRole } from '../context/RoleContext';

interface EmergencyContactItem {
  id: string;
  number: string;
  agency: string;
  scope: string;
  badge: string;
  accentBg: string;
  accentBorder: string;
  buttonBg: string;
  verifiedSource: string;
}

const VERIFIED_EMERGENCY_NUMBERS: EmergencyContactItem[] = [
  {
    id: 'police',
    number: '113',
    agency: 'Công an (Cảnh sát phản ứng nhanh)',
    scope: 'Tai nạn giao thông, an ninh trật tự, khẩn cấp ngoài đường',
    badge: 'Đầu mối bên ngoài · Gọi trực tiếp',
    accentBg: 'bg-[#FEF2F2]',
    accentBorder: 'border-[#FCA5A5]',
    buttonBg: 'bg-[#DC2626] hover:bg-[#B91C1C]',
    verifiedSource: 'Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam (xác minh 30/11/2026)',
  },
  {
    id: 'ambulance',
    number: '115',
    agency: 'Cấp cứu y tế',
    scope: 'Có người bị thương, ngã xe cần sơ cứu & xe cấp cứu',
    badge: 'Đầu mối bên ngoài · Gọi trực tiếp',
    accentBg: 'bg-[#FFF7ED]',
    accentBorder: 'border-[#FDBA74]',
    buttonBg: 'bg-[#EA580C] hover:bg-[#C2410C]',
    verifiedSource: 'Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam (xác minh 30/11/2026)',
  },
  {
    id: 'fire',
    number: '114',
    agency: 'PCCC & Cứu nạn cứu hộ',
    scope: 'Cháy nổ, mắc kẹt, sự cố cứu nạn cứu hộ khẩn cấp',
    badge: 'Đầu mối bên ngoài · Gọi trực tiếp',
    accentBg: 'bg-[#FEFCE8]',
    accentBorder: 'border-[#FDE047]',
    buttonBg: 'bg-[#B45309] hover:bg-[#92400E]',
    verifiedSource: 'Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam (xác minh 30/11/2026)',
  },
];

/**
 * TASK-061: Lối vào 3 — Cần trợ giúp khẩn cấp.
 * - Mở trực tiếp TRƯỚC KHI đăng nhập, KHÔNG bắt chụp ảnh hay cấp quyền GPS.
 * - Bấm gọi mở trình gọi trực tiếp (tel:) trên điện thoại, hiển thị số lớn & nút Sao chép trên máy tính.
 * - Bấm gọi KHÔNG tự tạo phiếu trên hệ thống; Công an / Cấp cứu là đầu mối bên ngoài.
 * - Tách riêng thao tác "Báo ổ gà / hư hỏng hạ tầng cho UBND" sau khi đã an toàn (dùng lại vị trí nếu người dân chọn).
 */
export const EmergencyHelpPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentWard, allWards, setWard } = useWard();
  const { role, enterAsCitizen } = useRole();

  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);
  const [savedCoords, setSavedCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locMessage, setLocMessage] = useState<string | null>(null);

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

  const handleOptionalCaptureLocation = () => {
    if (!navigator.geolocation) {
      setLocMessage('Trình duyệt không hỗ trợ GPS — bạn vẫn có thể chấm điểm trên bản đồ ở bước báo ổ gà.');
      return;
    }
    setLocating(true);
    setLocMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSavedCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocMessage(
          `Đã lưu tạm tọa độ (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}) để điền sẵn nếu bạn báo ổ gà cho UBND.`
        );
        setLocating(false);
      },
      () => {
        setLocMessage('Không lấy được GPS — bạn vẫn có thể gọi 113/115 ngay và chọn điểm thủ công nếu báo UBND.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleReportRoadDamageToUbnd = () => {
    const params = new URLSearchParams();
    params.set('category', 'ROAD_DAMAGE');
    params.set('fromEmergency', '1');
    if (savedCoords) {
      params.set('lat', savedCoords.lat.toFixed(6));
      params.set('lon', savedCoords.lon.toFixed(6));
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
      {/* Standalone top bar when accessed before login */}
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
        {/* Urgent Header + Ward Context */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white border-2 border-[#FCA5A5] shadow-xs flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-[11px] font-extrabold uppercase">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Lối vào 3 · Cần trợ giúp khẩn cấp</span>
              </span>
              <h1 className="mt-2 text-xl sm:text-2xl font-black text-[#991B1B] leading-tight">
                Gọi khẩn cấp ngay — không cần đăng nhập, chụp ảnh hay bật GPS
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
                Nếu đang chứng kiến tai nạn hoặc có người bị thương, hãy gọi trực tiếp <strong>113 (Công an)</strong> hoặc{' '}
                <strong>115 (Cấp cứu)</strong>. Công an và Cấp cứu là <strong>đầu mối bên ngoài</strong> — bấm gọi sẽ mở
                trực tiếp ứng dụng điện thoại và <strong>không tự tạo phiếu</strong> trong SmartWard.
              </p>
            </div>
          </div>

          {/* Local ward selector so citizen sees current locality clearly */}
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#B90E23] shrink-0" />
              <span className="font-semibold text-[#334155]">
                Địa phương đang chọn: <strong className="text-[#0F172A]">{currentWard.name}</strong> (Tỉnh An Giang)
              </span>
            </div>
            <select
              aria-label="Đổi xã/phường hiển thị"
              value={currentWard.code}
              onChange={(e) => {
                const found = allWards.find((w) => w.code === e.target.value);
                if (found) setWard(found);
              }}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A]"
            >
              {allWards.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* 3 Verified Direct-Call Cards */}
        <section aria-label="Số điện thoại khẩn cấp đã xác minh" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {VERIFIED_EMERGENCY_NUMBERS.map((item) => (
            <div
              key={item.id}
              className={`p-5 rounded-2xl border-2 ${item.accentBg} ${item.accentBorder} flex flex-col justify-between gap-4 shadow-2xs`}
            >
              <div className="flex flex-col gap-1.5">
                <span className="self-start px-2 py-0.5 rounded-md bg-white/90 text-[10px] font-bold text-[#7F1D1D] border border-current/15">
                  {item.badge}
                </span>
                <div className="font-mono text-4xl font-black tracking-wider text-[#0F172A] mt-1">
                  {item.number}
                </div>
                <h2 className="text-sm font-extrabold text-[#0F172A]">{item.agency}</h2>
                <p className="text-xs text-[#334155] leading-relaxed">{item.scope}</p>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href={`tel:${item.number}`}
                  data-testid={`emergency-call-${item.number}`}
                  className={`w-full py-3 px-4 rounded-xl ${item.buttonBg} text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-xs transition`}
                >
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <span>Gọi ngay {item.number}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyNumber(item.number)}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-[#CBD5E1] text-[#0F172A] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedNumber === item.number ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-emerald-800">Đã sao chép số {item.number}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-600" />
                      <span>Sao chép số {item.number} (máy tính)</span>
                    </>
                  )}
                </button>
                <span className="text-[10px] text-[#475569] leading-tight">
                  Nguồn: {item.verifiedSource}
                </span>
              </div>
            </div>
          ))}
        </section>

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
                <strong>UBND {currentWard.name}</strong> là <strong>hai việc có trạng thái riêng</strong>. Sau khi
                đã gọi hỗ trợ khẩn cấp và ở vị trí an toàn, bạn có thể gửi phiếu ổ gà để bàn UBND tiếp nhận và giao
                sửa đường.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleOptionalCaptureLocation}
              disabled={locating}
              className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-4 h-4 text-[#00687A]" />
              <span>{locating ? 'Đang lấy vị trí...' : 'Ghi tạm vị trí hiện tại (không bắt buộc)'}</span>
            </button>

            <button
              type="button"
              data-testid="emergency-report-pothole-btn"
              onClick={handleReportRoadDamageToUbnd}
              className="px-4 py-2.5 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-[#FDE047]" />
              <span>Báo ổ gà cho UBND {currentWard.name}</span>
            </button>
          </div>

          {locMessage && (
            <p className="text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl px-3 py-2">
              {locMessage}
            </p>
          )}
        </section>

        {/* Honest Phone Verification & Scope Boundary Footer */}
        <section className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#475569] leading-relaxed flex flex-col gap-1">
          <p className="font-bold text-[#0F172A]">
            Phạm vi vận hành SmartWard AI &amp; Minh bạch nguồn số điện thoại:
          </p>
          <p>
            • Dự án chỉ vận hành 2 bàn nội bộ: <strong>TTPVHCC</strong> (hồ sơ TTHC) và <strong>UBND</strong> (sự cố
            hiện trường). Công an và Cấp cứu là đầu mối bên ngoài.
          </p>
          <p>
            • Các đầu số <strong>113 · 114 · 115</strong> đã được xác minh theo quy chuẩn quốc gia Việt Nam (ngày
            30/11/2026). Số máy bàn trực ban nội bộ Công an phường chưa xác minh thực địa nên không hiển thị.
          </p>
        </section>
      </main>
    </div>
  );
};

export default EmergencyHelpPage;
