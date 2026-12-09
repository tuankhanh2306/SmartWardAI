import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileSearch, Home, AlertCircle } from 'lucide-react';

const NotFoundPage: React.FC = () => {
  const { pathname } = useLocation();

  return (
    <main className="flex-1 min-h-[calc(100dvh-4rem)] flex items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
        <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#B90E23] flex items-center justify-center">
          <AlertCircle className="w-6 h-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold tracking-wider uppercase text-[#B90E23]">Lỗi 404</p>
        <h1 className="mt-1 text-xl font-bold text-[#0F172A]">Không tìm thấy trang yêu cầu</h1>
        <p className="mt-2 text-sm text-[#475569]">
          Đường dẫn <code className="px-1.5 py-0.5 rounded bg-slate-100 text-xs text-[#0F172A]">{pathname}</code> không tồn tại hoặc đã thay đổi.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-sm font-bold transition-colors gov-focus-ring"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Về trang chủ công dân</span>
          </Link>
          <Link
            to="/citizen/procedures"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-[#0F172A] border border-slate-300 text-sm font-semibold transition-colors gov-focus-ring"
          >
            <FileSearch className="w-4 h-4" aria-hidden="true" />
            <span>Tra cứu thủ tục</span>
          </Link>
        </div>
      </div>
    </main>
  );
};

export default NotFoundPage;
