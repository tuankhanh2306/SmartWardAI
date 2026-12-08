import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRole } from '../context/RoleContext';
import { useWard } from '../context/WardContext';
import { ShieldCheck, Lock, KeyRound, X, Check, ArrowRight, UserCheck } from 'lucide-react';

interface OfficerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const OfficerAuthModal: React.FC<OfficerAuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { officerProfile, loginAsOfficer, lastAuthError, clearLastAuthError } = useRole();
  const { currentWard } = useWard();
  const navigate = useNavigate();
  const location = useLocation();

  const [badgeId, setBadgeId] = useState(officerProfile.badgeId);
  const [pin, setPin] = useState(import.meta.env.DEV ? '8942' : '');
  const [error, setError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigateToOfficerDeskIfNeeded = () => {
    if (!location.pathname.startsWith('/officer/ward/')) {
      navigate(`/officer/ward/${currentWard.code}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!badgeId.trim()) {
      setError('Vui lòng nhập Mã số thẻ công chức.');
      return;
    }
    setError(null);
    clearLastAuthError();
    setIsSubmitting(true);
    try {
      const success = await loginAsOfficer(badgeId, pin);
      if (success) {
        if (onSuccess) onSuccess();
        onClose();
        navigateToOfficerDeskIfNeeded();
      } else {
        setError('Mã thẻ hoặc mã PIN không hợp lệ (hoặc máy chủ không phản hồi).');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async () => {
    setError(null);
    clearLastAuthError();
    setIsSubmitting(true);
    try {
      const success = await loginAsOfficer('CC-AG-8942', '8942');
      if (success) {
        if (onSuccess) onSuccess();
        onClose();
        navigateToOfficerDeskIfNeeded();
      } else {
        setError('Không thể đăng nhập tài khoản mẫu. Vui lòng kiểm tra kết nối máy chủ.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed top-0 left-0 w-screen h-screen z-[9999] overflow-y-auto flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn"
      style={{ margin: 0 }}
    >
      <div className="relative w-full max-w-md my-auto rounded-2xl bg-white border border-[#CBD5E1] shadow-2xl p-5 sm:p-6 overflow-hidden">
        {/* Top Header Badge */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F2942] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">Xác Thực Thẩm Quyền Cán Bộ</h2>
              <p className="text-xs text-[#64748B]">Hệ thống hành chính số • {currentWard.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-4">
          <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-start gap-2.5 text-xs text-[#166534]">
            <UserCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Chế độ phân quyền công vụ:</span>
              <p className="text-[11px] text-[#15803D] mt-0.5">
                Chỉ công chức được phân công nhiệm vụ Một cửa tại {currentWard.name} mới có quyền duyệt hồ sơ, xem bản đồ GIS và điều hành địa bàn.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#0F2942]" />
              <span>Mã Số Thẻ Công Chức / Cán Bộ:</span>
            </label>
            <input
              type="text"
              value={badgeId}
              onChange={(e) => setBadgeId(e.target.value)}
              placeholder="Ví dụ: CB-AG_P_LONGXUYEN"
              className="w-full h-10 px-3.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] font-mono font-bold text-xs text-[#0F2942] focus:outline-none focus:border-[#0F2942] focus:bg-white"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#0F2942]" />
              <span>Mã PIN Xác Thực Nhanh (hoặc VNeID cấp 2):</span>
            </label>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••••"
              maxLength={32}
              className="w-full h-10 px-3.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] font-mono font-bold text-xs text-[#0F2942] focus:outline-none focus:border-[#0F2942] focus:bg-white tracking-widest"
            />
          </div>

          {(lastAuthError || error) && (
            <p role="alert" className="text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] p-2.5 rounded-xl border border-[#FCA5A5]">
              {lastAuthError || error}
            </p>
          )}

          {/* Quick Demo Login Option (DEV only) */}
          {import.meta.env.DEV && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleQuickDemoLogin}
              className="w-full py-2.5 px-3 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F2942] text-xs font-bold border border-[#CBD5E1] flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-[#0F766E]" />
              <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng Nhập Nhanh: Thẻ Cán Bộ Mẫu (Trần Quốc Bảo - CC-AG-8942)'}</span>
            </button>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#64748B] hover:bg-[#F1F5F9] transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#1E3A5F] text-white text-xs font-bold shadow-sm flex items-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Đang xác thực...' : 'Vào Bàn Cán Bộ'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

export default OfficerAuthModal;
