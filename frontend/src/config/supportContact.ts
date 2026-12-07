/**
 * Cấu hình đường dây nóng & đầu mối hỗ trợ công dân (tách khỏi logic UI).
 * Nguồn mặc định 18001096: Tổng đài hỗ trợ Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ).
 */
const metaEnv = (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env) || {};

export const SUPPORT_HOTLINE = metaEnv.VITE_SUPPORT_HOTLINE || '18001096';
export const SUPPORT_HOTLINE_SOURCE = 'Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ)';
export const SUPPORT_OFFICE_LABEL = metaEnv.VITE_SUPPORT_OFFICE_LABEL || 'Bộ phận Một cửa';
