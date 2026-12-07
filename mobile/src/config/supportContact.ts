/**
 * Cấu hình thông tin liên hệ hỗ trợ công dân trên ứng dụng di động.
 * Nguồn mặc định 18001096: Tổng đài hỗ trợ Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ).
 */
export const SUPPORT_HOTLINE =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_SUPPORT_HOTLINE) || '18001096';
export const SUPPORT_HOTLINE_SOURCE =
  'Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ)';
export const SUPPORT_OFFICE_LABEL =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_SUPPORT_OFFICE_LABEL) ||
  'Bộ phận Một cửa';
