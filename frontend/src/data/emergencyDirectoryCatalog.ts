// AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.
// Source of Truth: shared/emergencyDirectory.json (built from backend/src/main/resources/geo/wards.geo.json)
// Policy: VERIFIED_ONLY_NEVER_FABRICATE | Verified: 30/11/2026 | Total Wards: 102
// Run: node scripts/sync-shared-catalogs.mjs

export type EmergencyVerificationStatus = 'VERIFIED' | 'PENDING_VERIFICATION';

export interface NationalEmergencyHotline {
  id: string;
  category: 'POLICE' | 'MEDICAL' | 'RESCUE';
  number: string;
  displayNumber: string;
  title: string;
  agency: string;
  description: string;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyMedicalFacility {
  id: string;
  name: string;
  level: 'HOSPITAL' | 'REGIONAL_CENTER';
  phone: string;
  displayPhone: string;
  secondaryPhone?: string;
  secondaryDisplayPhone?: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyPoliceHub {
  id: string;
  name: string;
  phone: string;
  displayPhone: string;
  secondaryPhone?: string;
  secondaryDisplayPhone?: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyRescueHub {
  id: string;
  name: string;
  phone: string;
  displayPhone: string;
  primaryShortCode: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface CommuneLocalEmergencyUnit {
  unitName: string;
  phone: string | null;
  displayPhone: string | null;
  verificationStatus: EmergencyVerificationStatus;
  source: string | null;
  verifiedDate: string | null;
}

export interface WardEmergencyEntry {
  wardCode: string;
  wardName: string;
  wardType: string;
  area: string;
  lat: number;
  lon: number;
  primaryMedicalId: string;
  primaryMedicalDistanceKm: number;
  fallbackPoliceHubId: string;
  fallbackRescueHubId: string;
  communePolice: CommuneLocalEmergencyUnit;
  communeHealthStation: CommuneLocalEmergencyUnit;
}

export const EMERGENCY_DIRECTORY_VERSION = "2026.11.30";
export const EMERGENCY_DIRECTORY_VERIFIED_DATE = "30/11/2026";

export const NATIONAL_EMERGENCY_HOTLINES: NationalEmergencyHotline[] = [
  {
    "id": "NAT_113",
    "category": "POLICE",
    "number": "113",
    "displayNumber": "113",
    "title": "Cảnh sát phản ứng nhanh",
    "agency": "Công an — Tổng đài khẩn cấp quốc gia 24/7",
    "description": "Tai nạn giao thông, gây rối, mất an ninh trật tự. Miễn phí, tự định tuyến về lực lượng khu vực gần nhất.",
    "verificationStatus": "VERIFIED",
    "source": "Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "NAT_115",
    "category": "MEDICAL",
    "number": "115",
    "displayNumber": "115",
    "title": "Cấp cứu y tế khẩn cấp",
    "agency": "Hệ thống Cấp cứu 115 — Trực 24/7",
    "description": "Người bị ngã xe, chấn thương, bất tỉnh, cần xe cứu thương khẩn cấp.",
    "verificationStatus": "VERIFIED",
    "source": "Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam / angiang.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "NAT_114",
    "category": "RESCUE",
    "number": "114",
    "displayNumber": "114",
    "title": "Cứu hộ & Phòng cháy chữa cháy",
    "agency": "Cảnh sát PCCC & CNCH — Trực 24/7",
    "description": "Cháy nổ, điện giật, cây đổ đè người, mắc kẹt hoặc sự cố cần cứu nạn cứu hộ.",
    "verificationStatus": "VERIFIED",
    "source": "Quy chuẩn đầu số khẩn cấp quốc gia Việt Nam / congan.angiang.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "NAT_112",
    "category": "RESCUE",
    "number": "112",
    "displayNumber": "112",
    "title": "Tìm kiếm, cứu nạn",
    "agency": "Tổng đài 112",
    "description": "Liên hệ khi cần tìm kiếm, cứu nạn.",
    "verificationStatus": "VERIFIED",
    "source": "https://congbao.chinhphu.vn/tai-ve-van-ban-so-04-vbhn-btttt-36965-40179#page=28",
    "verifiedDate": "01/12/2026"
  }
];

export const VERIFIED_MEDICAL_FACILITIES: EmergencyMedicalFacility[] = [
  {
    "id": "MED_BVAG_LONGXUYEN",
    "name": "Khoa Cấp cứu – BVĐK Trung tâm An Giang",
    "level": "HOSPITAL",
    "phone": "02963910115",
    "displayPhone": "02963.910.115",
    "secondaryPhone": "02963852862",
    "secondaryDisplayPhone": "02963.852.862",
    "address": "60 Ung Văn Khiêm, Phường Long Xuyên, Tỉnh An Giang",
    "wardCode": "AG_P_LONGXUYEN",
    "lat": 10.3788,
    "lon": 105.4368,
    "verificationStatus": "VERIFIED",
    "source": "bvag.com.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_LONGXUYEN",
    "name": "Trung tâm Y tế Long Xuyên",
    "level": "REGIONAL_CENTER",
    "phone": "02963840223",
    "displayPhone": "02963.840.223",
    "address": "09 Hải Thượng Lãn Ông, Phường Long Xuyên, Tỉnh An Giang",
    "wardCode": "AG_P_LONGXUYEN",
    "lat": 10.3821,
    "lon": 105.4335,
    "verificationStatus": "VERIFIED",
    "source": "trungtamytelongxuyen.com",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_BV_CHAUDOC",
    "name": "Bệnh viện Đa khoa khu vực Châu Đốc",
    "level": "HOSPITAL",
    "phone": "1900585816",
    "displayPhone": "1900 585 816",
    "address": "917 Tôn Đức Thắng, Phường Châu Đốc, Tỉnh An Giang",
    "wardCode": "AG_P_CHAUDOC",
    "lat": 10.7012,
    "lon": 105.1255,
    "verificationStatus": "VERIFIED",
    "source": "bvkvcd.com.vn / emed.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_CHAUDOC",
    "name": "Trung tâm Y tế Châu Đốc",
    "level": "REGIONAL_CENTER",
    "phone": "02963866252",
    "displayPhone": "02963.866.252",
    "address": "Khu dân cư khóm 8, Phường Châu Đốc, Tỉnh An Giang",
    "wardCode": "AG_P_CHAUDOC",
    "lat": 10.706842,
    "lon": 105.118526,
    "verificationStatus": "VERIFIED",
    "source": "moh.gov.vn / dulieuphapluat.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_BV_TANCHAU",
    "name": "Bệnh viện Đa khoa khu vực Tân Châu (Cấp cứu 24/7)",
    "level": "HOSPITAL",
    "phone": "02963822391",
    "displayPhone": "02963.822.391",
    "secondaryPhone": "02963532736",
    "secondaryDisplayPhone": "02963.532.736",
    "address": "485 Nguyễn Tri Phương, Phường Tân Châu, Tỉnh An Giang",
    "wardCode": "AG_P_TANCHAU",
    "lat": 10.798461,
    "lon": 105.232748,
    "verificationStatus": "VERIFIED",
    "source": "bvdktanchau.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_TINHBIEN",
    "name": "Trung tâm Y tế Tịnh Biên",
    "level": "REGIONAL_CENTER",
    "phone": "02963875700",
    "displayPhone": "02963.875.700",
    "secondaryPhone": "0967881919",
    "secondaryDisplayPhone": "0967.88.19.19",
    "address": "Đường Hải Thượng Lãn Ông, khóm Sơn Đông, Phường Thới Sơn, Tỉnh An Giang",
    "wardCode": "AG_P_THOISON",
    "lat": 10.61685,
    "lon": 105.000796,
    "verificationStatus": "VERIFIED",
    "source": "ttyttinhbien.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_ANPHU",
    "name": "Trung tâm Y tế An Phú (Trực cấp cứu)",
    "level": "REGIONAL_CENTER",
    "phone": "0916089207",
    "displayPhone": "0916.089.207",
    "secondaryPhone": "02963826718",
    "secondaryDisplayPhone": "02963.826.718",
    "address": "48 Tôn Thất Tùng, ấp An Hưng, Xã An Phú, Tỉnh An Giang",
    "wardCode": "AG_X_ANPHU",
    "lat": 10.815686,
    "lon": 105.090647,
    "verificationStatus": "VERIFIED",
    "source": "trungtamyteanphu.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_PHUTAN",
    "name": "Trung tâm Y tế Phú Tân",
    "level": "REGIONAL_CENTER",
    "phone": "02963585522",
    "displayPhone": "02963.585.522",
    "address": "123 Hải Thượng Lãn Ông, ấp Thượng 2, Xã Phú Tân, Tỉnh An Giang",
    "wardCode": "AG_X_PHUTAN",
    "lat": 10.581267,
    "lon": 105.358533,
    "verificationStatus": "VERIFIED",
    "source": "emed.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_CHAUPHU",
    "name": "Trung tâm Y tế Châu Phú",
    "level": "REGIONAL_CENTER",
    "phone": "0824261577",
    "displayPhone": "0824.261.577",
    "address": "Quốc lộ 91, Xã Vĩnh Thạnh Trung, Tỉnh An Giang",
    "wardCode": "AG_X_VINHTHANHTRUNG",
    "lat": 10.613,
    "lon": 105.212,
    "verificationStatus": "VERIFIED",
    "source": "ttytchauphuangiang.com.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_TRITON",
    "name": "Trung tâm Y tế Tri Tôn (Trực cấp cứu 24/24)",
    "level": "REGIONAL_CENTER",
    "phone": "02963874254",
    "displayPhone": "02963.874.254",
    "secondaryPhone": "0967871919",
    "secondaryDisplayPhone": "0967.87.19.19",
    "address": "72 Nguyễn Trãi, Xã Tri Tôn, Tỉnh An Giang",
    "wardCode": "AG_X_TRITON",
    "lat": 10.421095,
    "lon": 105.00016,
    "verificationStatus": "VERIFIED",
    "source": "ttyttriton.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_CHAUTHANH_AG",
    "name": "Trung tâm Y tế Châu Thành (Khu vực Bình Hòa)",
    "level": "REGIONAL_CENTER",
    "phone": "0967931919",
    "displayPhone": "0967.931.919",
    "address": "Ấp Phú An 1, Xã Bình Hòa, Tỉnh An Giang",
    "wardCode": "AG_X_BINHHOA",
    "lat": 10.464357,
    "lon": 105.34067,
    "verificationStatus": "VERIFIED",
    "source": "ttytchauthanhag.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_CHOMOI",
    "name": "Trung tâm Y tế Chợ Mới",
    "level": "REGIONAL_CENTER",
    "phone": "02963888218",
    "displayPhone": "02963.888.218",
    "address": "Đường Nguyễn Văn Hưởng, ấp Thị II, Xã Chợ Mới, Tỉnh An Giang",
    "wardCode": "AG_X_CHOMOI",
    "lat": 10.551309,
    "lon": 105.404061,
    "verificationStatus": "VERIFIED",
    "source": "emed.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_THOAISON",
    "name": "Trung tâm Y tế Thoại Sơn",
    "level": "REGIONAL_CENTER",
    "phone": "02963879387",
    "displayPhone": "02963.879.387",
    "address": "Ấp Trung Bình, Xã Thoại Sơn, Tỉnh An Giang",
    "wardCode": "AG_X_THOAISON",
    "lat": 10.264361,
    "lon": 105.266793,
    "verificationStatus": "VERIFIED",
    "source": "emed.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_BV_KIENGIANG",
    "name": "Khoa Cấp cứu – Bệnh viện Đa khoa Kiên Giang (Rạch Giá)",
    "level": "HOSPITAL",
    "phone": "02973863079",
    "displayPhone": "02973.863.079",
    "secondaryPhone": "02973860191",
    "secondaryDisplayPhone": "02973.860.191",
    "address": "13 Nam Kỳ Khởi Nghĩa, Phường Rạch Giá, Tỉnh An Giang",
    "wardCode": "AG_P_RACHGIA",
    "lat": 10.009074,
    "lon": 105.083079,
    "verificationStatus": "VERIFIED",
    "source": "bvdkkiengiang.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_RACHGIA",
    "name": "Trung tâm Y tế Rạch Giá",
    "level": "REGIONAL_CENTER",
    "phone": "02973943340",
    "displayPhone": "02973.943.340",
    "secondaryPhone": "02973876234",
    "secondaryDisplayPhone": "02973.876.234",
    "address": "02 Âu Cơ, Phường Rạch Giá, Tỉnh An Giang",
    "wardCode": "AG_P_RACHGIA",
    "lat": 10.0028,
    "lon": 105.0912,
    "verificationStatus": "VERIFIED",
    "source": "ttytrg.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_PHUQUOC",
    "name": "Trung tâm Y tế Phú Quốc",
    "level": "REGIONAL_CENTER",
    "phone": "02973846972",
    "displayPhone": "02973.846.972",
    "address": "128 Đường 30 Tháng 4, Dương Đông, Đặc khu Phú Quốc, Tỉnh An Giang",
    "wardCode": "AG_DK_PHUQUOC",
    "lat": 10.217512,
    "lon": 103.960985,
    "verificationStatus": "VERIFIED",
    "source": "ttyttpphuquoc.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_HATIEN",
    "name": "Trung tâm Y tế Hà Tiên",
    "level": "REGIONAL_CENTER",
    "phone": "02973852871",
    "displayPhone": "02973.852.871",
    "address": "65 Cách Mạng Tháng 8, Phường Tô Châu, Tỉnh An Giang",
    "wardCode": "AG_P_HATIEN",
    "lat": 10.382615,
    "lon": 104.486512,
    "verificationStatus": "VERIFIED",
    "source": "ttyttphatien.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_KIENHAI",
    "name": "Trung tâm Y tế Kiên Hải",
    "level": "REGIONAL_CENTER",
    "phone": "02973830001",
    "displayPhone": "02973.830.001",
    "secondaryPhone": "02973830030",
    "secondaryDisplayPhone": "02973.830.030",
    "address": "Ấp 2, Đảo Hòn Tre, Đặc khu Kiên Hải, Tỉnh An Giang",
    "wardCode": "AG_DK_KIENHAI",
    "lat": 9.967815,
    "lon": 104.841524,
    "verificationStatus": "VERIFIED",
    "source": "ttytkienhai.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_KIENLUONG",
    "name": "Trung tâm Y tế Kiên Lương",
    "level": "REGIONAL_CENTER",
    "phone": "02973856599",
    "displayPhone": "02973.856.599",
    "address": "Khu phố Kiên Tân, Xã Kiên Lương, Tỉnh An Giang",
    "wardCode": "AG_X_KIENLUONG",
    "lat": 10.243633,
    "lon": 104.590816,
    "verificationStatus": "VERIFIED",
    "source": "ttytkienluong.com.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_GIANGTHANH",
    "name": "Trung tâm Y tế Giang Thành",
    "level": "REGIONAL_CENTER",
    "phone": "02973768015",
    "displayPhone": "02973.768.015",
    "address": "Quốc lộ N1, ấp Giồng Kè, Xã Giang Thành, Tỉnh An Giang",
    "wardCode": "AG_X_GIANGTHANH",
    "lat": 10.515327,
    "lon": 104.633263,
    "verificationStatus": "VERIFIED",
    "source": "moh.gov.vn / sotongdai.com",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_HONDAT",
    "name": "Trung tâm Y tế Hòn Đất",
    "level": "REGIONAL_CENTER",
    "phone": "02973841006",
    "displayPhone": "02973.841.006",
    "address": "Quốc lộ 80, khu phố Chòm Sao, Xã Hòn Đất, Tỉnh An Giang",
    "wardCode": "AG_X_HONDAT",
    "lat": 10.185208,
    "lon": 104.929774,
    "verificationStatus": "VERIFIED",
    "source": "dulieuphapluat.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_TANHIEP",
    "name": "Trung tâm Y tế Tân Hiệp",
    "level": "REGIONAL_CENTER",
    "phone": "02973834141",
    "displayPhone": "02973.834.141",
    "address": "Khu phố B, Xã Tân Hiệp, Tỉnh An Giang",
    "wardCode": "AG_X_TANHIEP",
    "lat": 10.115157,
    "lon": 105.284987,
    "verificationStatus": "VERIFIED",
    "source": "trungtamytetanhiep.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_CHAUTHANH_KG",
    "name": "Trung tâm Y tế Châu Thành (Khu vực Minh Lương)",
    "level": "REGIONAL_CENTER",
    "phone": "02973800666",
    "displayPhone": "02973.800.666",
    "address": "769 Quốc lộ 61, khu phố Minh An, Xã Châu Thành, Tỉnh An Giang",
    "wardCode": "AG_X_CHAUTHANH",
    "lat": 9.904144,
    "lon": 105.159376,
    "verificationStatus": "VERIFIED",
    "source": "dulieuphapluat.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_GIONGRIENG",
    "name": "Trung tâm Y tế Giồng Riềng",
    "level": "REGIONAL_CENTER",
    "phone": "02978663368",
    "displayPhone": "02978.663.368",
    "secondaryPhone": "02973822122",
    "secondaryDisplayPhone": "02973.822.122",
    "address": "Khu phố 8, Xã Giồng Riềng, Tỉnh An Giang",
    "wardCode": "AG_X_GIONGRIENG",
    "lat": 9.90963,
    "lon": 105.312652,
    "verificationStatus": "VERIFIED",
    "source": "ttytgiongrieng.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_GOQUAO",
    "name": "Trung tâm Y tế Gò Quao",
    "level": "REGIONAL_CENTER",
    "phone": "02973509407",
    "displayPhone": "02973.509.407",
    "address": "Ấp Phước Hưng 1, Xã Gò Quao, Tỉnh An Giang",
    "wardCode": "AG_X_GOQUAO",
    "lat": 9.728064,
    "lon": 105.276639,
    "verificationStatus": "VERIFIED",
    "source": "ttytgoquao.com",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_ANBIEN",
    "name": "Trung tâm Y tế An Biên",
    "level": "REGIONAL_CENTER",
    "phone": "02973510129",
    "displayPhone": "02973.510.129",
    "address": "Ấp 3, Xã An Biên, Tỉnh An Giang",
    "wardCode": "AG_X_ANBIEN",
    "lat": 9.814954,
    "lon": 105.062143,
    "verificationStatus": "VERIFIED",
    "source": "ttytanbienkg.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_ANMINH",
    "name": "Trung tâm Y tế An Minh",
    "level": "REGIONAL_CENTER",
    "phone": "02973884077",
    "displayPhone": "02973.884.077",
    "secondaryPhone": "02973884527",
    "secondaryDisplayPhone": "02973.884.527",
    "address": "Quốc lộ 63, khu phố 2, Xã An Minh, Tỉnh An Giang",
    "wardCode": "AG_X_ANMINH",
    "lat": 9.635403,
    "lon": 104.940122,
    "verificationStatus": "VERIFIED",
    "source": "ttythuyenanminh.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_VINHTHUAN",
    "name": "Trung tâm Y tế Vĩnh Thuận",
    "level": "REGIONAL_CENTER",
    "phone": "02973560311",
    "displayPhone": "02973.560.311",
    "address": "Ấp Vĩnh Phước, Xã Vĩnh Thuận, Tỉnh An Giang",
    "wardCode": "AG_X_VINHTHUAN",
    "lat": 9.516426,
    "lon": 105.250377,
    "verificationStatus": "VERIFIED",
    "source": "ttytvinhthuan.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "MED_TTYT_UMINHTHUONG",
    "name": "Trung tâm Y tế U Minh Thượng",
    "level": "REGIONAL_CENTER",
    "phone": "02973522119",
    "displayPhone": "02973.522.119",
    "secondaryPhone": "02973522130",
    "secondaryDisplayPhone": "02973.522.130",
    "address": "Ấp Công Sự, Xã U Minh Thượng, Tỉnh An Giang",
    "wardCode": "AG_X_UMINHTHUONG",
    "lat": 9.674136,
    "lon": 105.122613,
    "verificationStatus": "VERIFIED",
    "source": "ttytuminhthuong.gov.vn",
    "verifiedDate": "30/11/2026"
  }
];

export const VERIFIED_POLICE_HUBS: EmergencyPoliceHub[] = [
  {
    "id": "POL_PROVINCE_LX",
    "name": "Trực ban Công an tỉnh An Giang (Cơ sở Long Xuyên)",
    "phone": "02963843062",
    "displayPhone": "02963.843.062",
    "secondaryPhone": "0693640122",
    "secondaryDisplayPhone": "0693.640.122",
    "address": "1333 Trần Hưng Đạo, Phường Long Xuyên, Tỉnh An Giang",
    "wardCode": "AG_P_LONGXUYEN",
    "lat": 10.383965,
    "lon": 105.426716,
    "verificationStatus": "VERIFIED",
    "source": "congan.angiang.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "POL_REGION_RG",
    "name": "Trực ban Công an khu vực Rạch Giá",
    "phone": "02973862040",
    "displayPhone": "02973.862.040",
    "secondaryPhone": "02973820252",
    "secondaryDisplayPhone": "02973.820.252",
    "address": "02 Lý Thường Kiệt, Phường Rạch Giá, Tỉnh An Giang",
    "wardCode": "AG_P_RACHGIA",
    "lat": 10.009074,
    "lon": 105.083079,
    "verificationStatus": "VERIFIED",
    "source": "angiang.gov.vn / danhba.org",
    "verifiedDate": "30/11/2026"
  }
];

export const VERIFIED_RESCUE_HUBS: EmergencyRescueHub[] = [
  {
    "id": "RES_PC07_LX",
    "name": "Phòng Cảnh sát PCCC & CNCH (Cơ sở Long Xuyên)",
    "phone": "02963843062",
    "displayPhone": "02963.843.062",
    "primaryShortCode": "114",
    "address": "206/2 Trần Quang Diệu, Phường Long Xuyên, Tỉnh An Giang",
    "wardCode": "AG_P_LONGXUYEN",
    "lat": 10.383965,
    "lon": 105.426716,
    "verificationStatus": "VERIFIED",
    "source": "congan.angiang.gov.vn",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "RES_PC07_TC",
    "name": "Đội Cảnh sát PCCC & CNCH khu vực Tân Châu",
    "phone": "02963536243",
    "displayPhone": "02963.536.243",
    "primaryShortCode": "114",
    "address": "Phường Tân Châu, Tỉnh An Giang",
    "wardCode": "AG_P_TANCHAU",
    "lat": 10.798461,
    "lon": 105.232748,
    "verificationStatus": "VERIFIED",
    "source": "thongtinthuebao.com",
    "verifiedDate": "30/11/2026"
  },
  {
    "id": "RES_PC07_RG",
    "name": "Phòng Cảnh sát PCCC & CNCH (Cơ sở Rạch Giá)",
    "phone": "02973815008",
    "displayPhone": "02973.815.008",
    "primaryShortCode": "114",
    "address": "836 Nguyễn Trung Trực, Phường Rạch Giá, Tỉnh An Giang",
    "wardCode": "AG_P_RACHGIA",
    "lat": 10.009074,
    "lon": 105.083079,
    "verificationStatus": "VERIFIED",
    "source": "thegioithietbipccc.com",
    "verifiedDate": "30/11/2026"
  }
];

export const WARD_EMERGENCY_DIRECTORY: WardEmergencyEntry[] = [
  {
    "wardCode": "AG_DK_PHUQUOC",
    "wardName": "Đặc khu Phú Quốc",
    "wardType": "Đặc khu",
    "area": "Đặc khu Hải đảo Phú Quốc",
    "lat": 10.217512,
    "lon": 103.960985,
    "primaryMedicalId": "MED_TTYT_PHUQUOC",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Đặc khu Phú Quốc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Đặc khu Phú Quốc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_DK_KIENHAI",
    "wardName": "Đặc khu Kiên Hải",
    "wardType": "Đặc khu",
    "area": "Đặc khu Quần đảo Kiên Hải",
    "lat": 9.967815,
    "lon": 104.841524,
    "primaryMedicalId": "MED_TTYT_KIENHAI",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Đặc khu Kiên Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Đặc khu Kiên Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_DK_THOCHAU",
    "wardName": "Đặc khu Thổ Châu",
    "wardType": "Đặc khu",
    "area": "Đặc khu Quần đảo Thổ Châu",
    "lat": 9.304518,
    "lon": 103.488512,
    "primaryMedicalId": "MED_TTYT_PHUQUOC",
    "primaryMedicalDistanceKm": 114,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Đặc khu Thổ Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Đặc khu Thổ Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_LONGXUYEN",
    "wardName": "Phường Long Xuyên",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Long Xuyên",
    "lat": 10.383965,
    "lon": 105.426716,
    "primaryMedicalId": "MED_TTYT_LONGXUYEN",
    "primaryMedicalDistanceKm": 0.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Phường Long Xuyên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Long Xuyên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_BINHDUC",
    "wardName": "Phường Bình Đức",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Long Xuyên",
    "lat": 10.392393,
    "lon": 105.420637,
    "primaryMedicalId": "MED_TTYT_LONGXUYEN",
    "primaryMedicalDistanceKm": 1.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Phường Bình Đức",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Bình Đức",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_MYTHOI",
    "wardName": "Phường Mỹ Thới",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Long Xuyên",
    "lat": 10.345866,
    "lon": 105.458181,
    "primaryMedicalId": "MED_BVAG_LONGXUYEN",
    "primaryMedicalDistanceKm": 4.3,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Phường Mỹ Thới",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Mỹ Thới",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_CHAUDOC",
    "wardName": "Phường Châu Đốc",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Châu Đốc",
    "lat": 10.706842,
    "lon": 105.118526,
    "primaryMedicalId": "MED_TTYT_CHAUDOC",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Châu Đốc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Châu Đốc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_VINHTE",
    "wardName": "Phường Vĩnh Tế",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Châu Đốc",
    "lat": 10.681492,
    "lon": 105.081847,
    "primaryMedicalId": "MED_TTYT_CHAUDOC",
    "primaryMedicalDistanceKm": 4.9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Vĩnh Tế",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Vĩnh Tế",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_TANCHAU",
    "wardName": "Phường Tân Châu",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Tân Châu",
    "lat": 10.798461,
    "lon": 105.232748,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Tân Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Tân Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_LONGPHU",
    "wardName": "Phường Long Phú",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Tân Châu",
    "lat": 10.79612,
    "lon": 105.23075,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 0.3,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Long Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Long Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_TINHBIEN",
    "wardName": "Phường Tịnh Biên",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Tịnh Biên",
    "lat": 10.599164,
    "lon": 104.950574,
    "primaryMedicalId": "MED_TTYT_TINHBIEN",
    "primaryMedicalDistanceKm": 5.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Tịnh Biên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Tịnh Biên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_THOISON",
    "wardName": "Phường Thới Sơn",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Tịnh Biên",
    "lat": 10.61685,
    "lon": 105.000796,
    "primaryMedicalId": "MED_TTYT_TINHBIEN",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Thới Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Thới Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_CHILANG",
    "wardName": "Phường Chi Lăng",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Tịnh Biên",
    "lat": 10.529159,
    "lon": 105.024796,
    "primaryMedicalId": "MED_TTYT_TINHBIEN",
    "primaryMedicalDistanceKm": 10.1,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Phường Chi Lăng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Chi Lăng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_VINHTHONG",
    "wardName": "Phường Vĩnh Thông",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Rạch Giá",
    "lat": 10.0192,
    "lon": 105.093257,
    "primaryMedicalId": "MED_BV_KIENGIANG",
    "primaryMedicalDistanceKm": 1.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Phường Vĩnh Thông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Vĩnh Thông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_RACHGIA",
    "wardName": "Phường Rạch Giá",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Rạch Giá",
    "lat": 10.009074,
    "lon": 105.083079,
    "primaryMedicalId": "MED_BV_KIENGIANG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Phường Rạch Giá",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Rạch Giá",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_HATIEN",
    "wardName": "Phường Hà Tiên",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Hà Tiên",
    "lat": 10.382615,
    "lon": 104.486512,
    "primaryMedicalId": "MED_TTYT_HATIEN",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Phường Hà Tiên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Hà Tiên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_P_TOCHAU",
    "wardName": "Phường Tô Châu",
    "wardType": "Phường",
    "area": "Khu vực Đô thị Hà Tiên",
    "lat": 10.377655,
    "lon": 104.490538,
    "primaryMedicalId": "MED_TTYT_HATIEN",
    "primaryMedicalDistanceKm": 0.7,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Phường Tô Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Phường Tô Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_ANPHU",
    "wardName": "Xã An Phú",
    "wardType": "Xã",
    "area": "Khu vực An Phú",
    "lat": 10.815686,
    "lon": 105.090647,
    "primaryMedicalId": "MED_TTYT_ANPHU",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã An Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã An Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHHAU",
    "wardName": "Xã Vĩnh Hậu",
    "wardType": "Xã",
    "area": "Khu vực An Phú",
    "lat": 10.769172,
    "lon": 105.110386,
    "primaryMedicalId": "MED_TTYT_ANPHU",
    "primaryMedicalDistanceKm": 5.6,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Hậu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Hậu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_NHONHOI",
    "wardName": "Xã Nhơn Hội",
    "wardType": "Xã",
    "area": "Khu vực An Phú",
    "lat": 10.876165,
    "lon": 105.048308,
    "primaryMedicalId": "MED_TTYT_ANPHU",
    "primaryMedicalDistanceKm": 8.2,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Nhơn Hội",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Nhơn Hội",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_KHANHBINH",
    "wardName": "Xã Khánh Bình",
    "wardType": "Xã",
    "area": "Khu vực An Phú",
    "lat": 10.938392,
    "lon": 105.081602,
    "primaryMedicalId": "MED_TTYT_ANPHU",
    "primaryMedicalDistanceKm": 13.7,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Khánh Bình",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Khánh Bình",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_PHUHUU",
    "wardName": "Xã Phú Hữu",
    "wardType": "Xã",
    "area": "Khu vực An Phú",
    "lat": 10.876395,
    "lon": 105.089448,
    "primaryMedicalId": "MED_TTYT_ANPHU",
    "primaryMedicalDistanceKm": 6.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Phú Hữu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Phú Hữu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TANAN",
    "wardName": "Xã Tân An",
    "wardType": "Xã",
    "area": "Khu vực Tân Châu",
    "lat": 10.804436,
    "lon": 105.198161,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 3.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Tân An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tân An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CHAUPHONG",
    "wardName": "Xã Châu Phong",
    "wardType": "Xã",
    "area": "Khu vực Tân Châu",
    "lat": 10.718575,
    "lon": 105.136076,
    "primaryMedicalId": "MED_BV_CHAUDOC",
    "primaryMedicalDistanceKm": 2.3,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Châu Phong",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Châu Phong",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHXUONG",
    "wardName": "Xã Vĩnh Xương",
    "wardType": "Xã",
    "area": "Khu vực Tân Châu",
    "lat": 10.873657,
    "lon": 105.177875,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 10.3,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Xương",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Xương",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_PHUTAN",
    "wardName": "Xã Phú Tân",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.581267,
    "lon": 105.358533,
    "primaryMedicalId": "MED_TTYT_PHUTAN",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Phú Tân",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Phú Tân",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_PHUAN",
    "wardName": "Xã Phú An",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.657101,
    "lon": 105.287188,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 9.6,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Phú An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Phú An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHTHANHDONG",
    "wardName": "Xã Bình Thạnh Đông",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.595639,
    "lon": 105.255978,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 5.2,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Bình Thạnh Đông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình Thạnh Đông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CHOVAM",
    "wardName": "Xã Chợ Vàm",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.728282,
    "lon": 105.345689,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 14.6,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Chợ Vàm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Chợ Vàm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HOALAC",
    "wardName": "Xã Hòa Lạc",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.683898,
    "lon": 105.202855,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 7.9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Hòa Lạc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòa Lạc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_PHULAM",
    "wardName": "Xã Phú Lâm",
    "wardType": "Xã",
    "area": "Khu vực Phú Tân",
    "lat": 10.740924,
    "lon": 105.24516,
    "primaryMedicalId": "MED_BV_TANCHAU",
    "primaryMedicalDistanceKm": 6.5,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Phú Lâm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Phú Lâm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CHAUPHU",
    "wardName": "Xã Châu Phú",
    "wardType": "Xã",
    "area": "Khu vực Châu Phú",
    "lat": 10.582862,
    "lon": 105.230851,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 3.9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Châu Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Châu Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_MYDUC",
    "wardName": "Xã Mỹ Đức",
    "wardType": "Xã",
    "area": "Khu vực Châu Phú",
    "lat": 10.661838,
    "lon": 105.186163,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 6.1,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Mỹ Đức",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Mỹ Đức",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHTHANHTRUNG",
    "wardName": "Xã Vĩnh Thạnh Trung",
    "wardType": "Xã",
    "area": "Khu vực Châu Phú",
    "lat": 10.613,
    "lon": 105.212,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Thạnh Trung",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Thạnh Trung",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHMY",
    "wardName": "Xã Bình Mỹ",
    "wardType": "Xã",
    "area": "Khu vực Châu Phú",
    "lat": 10.54411,
    "lon": 105.297825,
    "primaryMedicalId": "MED_TTYT_PHUTAN",
    "primaryMedicalDistanceKm": 7.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Bình Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_THANHMYTAY",
    "wardName": "Xã Thạnh Mỹ Tây",
    "wardType": "Xã",
    "area": "Khu vực Châu Phú",
    "lat": 10.53269,
    "lon": 105.13698,
    "primaryMedicalId": "MED_TTYT_CHAUPHU",
    "primaryMedicalDistanceKm": 12.1,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Thạnh Mỹ Tây",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Thạnh Mỹ Tây",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_ANCU",
    "wardName": "Xã An Cư",
    "wardType": "Xã",
    "area": "Khu vực Tịnh Biên",
    "lat": 10.547783,
    "lon": 105.000199,
    "primaryMedicalId": "MED_TTYT_TINHBIEN",
    "primaryMedicalDistanceKm": 7.7,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã An Cư",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã An Cư",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_NUICAM",
    "wardName": "Xã Núi Cấm",
    "wardType": "Xã",
    "area": "Khu vực Tịnh Biên",
    "lat": 10.489747,
    "lon": 105.022941,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Núi Cấm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Núi Cấm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BACHUC",
    "wardName": "Xã Ba Chúc",
    "wardType": "Xã",
    "area": "Khu vực Tri Tôn",
    "lat": 10.494332,
    "lon": 104.908983,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 12.9,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Ba Chúc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Ba Chúc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TRITON",
    "wardName": "Xã Tri Tôn",
    "wardType": "Xã",
    "area": "Khu vực Tri Tôn",
    "lat": 10.421095,
    "lon": 105.00016,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tri Tôn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tri Tôn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_OLAM",
    "wardName": "Xã Ô Lâm",
    "wardType": "Xã",
    "area": "Khu vực Tri Tôn",
    "lat": 10.420269,
    "lon": 104.938119,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 6.8,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Ô Lâm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Ô Lâm",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_COTO",
    "wardName": "Xã Cô Tô",
    "wardType": "Xã",
    "area": "Khu vực Tri Tôn",
    "lat": 10.363137,
    "lon": 105.017413,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 6.7,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Cô Tô",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Cô Tô",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHGIA",
    "wardName": "Xã Vĩnh Gia",
    "wardType": "Xã",
    "area": "Khu vực Tri Tôn",
    "lat": 10.505949,
    "lon": 104.799143,
    "primaryMedicalId": "MED_TTYT_GIANGTHANH",
    "primaryMedicalDistanceKm": 18.2,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Gia",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Gia",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_ANCHAU",
    "wardName": "Xã An Châu",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.444118,
    "lon": 105.387152,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_AG",
    "primaryMedicalDistanceKm": 5.6,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã An Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã An Châu",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHHOA",
    "wardName": "Xã Bình Hòa",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.464357,
    "lon": 105.34067,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_AG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Bình Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CANDANG",
    "wardName": "Xã Cần Đăng",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.459287,
    "lon": 105.297528,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_AG",
    "primaryMedicalDistanceKm": 4.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Cần Đăng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Cần Đăng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHHANH",
    "wardName": "Xã Vĩnh Hanh",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.431263,
    "lon": 105.22874,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_AG",
    "primaryMedicalDistanceKm": 12.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Hanh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Hanh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHAN",
    "wardName": "Xã Vĩnh An",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.427843,
    "lon": 105.167699,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 18.3,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CHOMOI",
    "wardName": "Xã Chợ Mới",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.551309,
    "lon": 105.404061,
    "primaryMedicalId": "MED_TTYT_CHOMOI",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Chợ Mới",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Chợ Mới",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CULAOGIENG",
    "wardName": "Xã Cù Lao Giêng",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.498342,
    "lon": 105.529846,
    "primaryMedicalId": "MED_TTYT_CHOMOI",
    "primaryMedicalDistanceKm": 15,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Cù Lao Giêng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Cù Lao Giêng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HOIAN",
    "wardName": "Xã Hội An",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.431198,
    "lon": 105.549814,
    "primaryMedicalId": "MED_BVAG_LONGXUYEN",
    "primaryMedicalDistanceKm": 13.7,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Hội An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hội An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_LONGDIEN",
    "wardName": "Xã Long Điền",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.508439,
    "lon": 105.461333,
    "primaryMedicalId": "MED_TTYT_CHOMOI",
    "primaryMedicalDistanceKm": 7.9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Long Điền",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Long Điền",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_NHONMY",
    "wardName": "Xã Nhơn Mỹ",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.452405,
    "lon": 105.401773,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_AG",
    "primaryMedicalDistanceKm": 6.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Nhơn Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Nhơn Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_LONGKIEN",
    "wardName": "Xã Long Kiến",
    "wardType": "Xã",
    "area": "Khu vực Chợ Mới",
    "lat": 10.461823,
    "lon": 105.449683,
    "primaryMedicalId": "MED_TTYT_LONGXUYEN",
    "primaryMedicalDistanceKm": 9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Long Kiến",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Long Kiến",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_THOAISON",
    "wardName": "Xã Thoại Sơn",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.264361,
    "lon": 105.266793,
    "primaryMedicalId": "MED_TTYT_THOAISON",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Thoại Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Thoại Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_OCEO",
    "wardName": "Xã Óc Eo",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.256986,
    "lon": 105.152743,
    "primaryMedicalId": "MED_TTYT_THOAISON",
    "primaryMedicalDistanceKm": 12.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Óc Eo",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Óc Eo",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_DINHMY",
    "wardName": "Xã Định Mỹ",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.32198,
    "lon": 105.261387,
    "primaryMedicalId": "MED_TTYT_THOAISON",
    "primaryMedicalDistanceKm": 6.4,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Định Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Định Mỹ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_PHUHOA",
    "wardName": "Xã Phú Hòa",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.35796,
    "lon": 105.37459,
    "primaryMedicalId": "MED_TTYT_LONGXUYEN",
    "primaryMedicalDistanceKm": 7,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Phú Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Phú Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHTRACH",
    "wardName": "Xã Vĩnh Trạch",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.351315,
    "lon": 105.316839,
    "primaryMedicalId": "MED_TTYT_THOAISON",
    "primaryMedicalDistanceKm": 11.1,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Trạch",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Trạch",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TAYPHU",
    "wardName": "Xã Tây Phú",
    "wardType": "Xã",
    "area": "Khu vực Thoại Sơn",
    "lat": 10.32668,
    "lon": 105.180243,
    "primaryMedicalId": "MED_TTYT_THOAISON",
    "primaryMedicalDistanceKm": 11.7,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Tây Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tây Phú",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHBINH",
    "wardName": "Xã Vĩnh Bình",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.4414,
    "lon": 105.170732,
    "primaryMedicalId": "MED_TTYT_TRITON",
    "primaryMedicalDistanceKm": 18.8,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Bình",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Bình",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHTHUAN",
    "wardName": "Xã Vĩnh Thuận",
    "wardType": "Xã",
    "area": "Khu vực Vĩnh Thuận",
    "lat": 9.516426,
    "lon": 105.250377,
    "primaryMedicalId": "MED_TTYT_VINHTHUAN",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHPHONG",
    "wardName": "Xã Vĩnh Phong",
    "wardType": "Xã",
    "area": "Khu vực Vĩnh Thuận",
    "lat": 9.508826,
    "lon": 105.256754,
    "primaryMedicalId": "MED_TTYT_VINHTHUAN",
    "primaryMedicalDistanceKm": 1.1,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Phong",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Phong",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHHOA",
    "wardName": "Xã Vĩnh Hòa",
    "wardType": "Xã",
    "area": "Khu vực Vĩnh Thuận",
    "lat": 9.7003,
    "lon": 105.178692,
    "primaryMedicalId": "MED_TTYT_UMINHTHUONG",
    "primaryMedicalDistanceKm": 6.8,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_UMINHTHUONG",
    "wardName": "Xã U Minh Thượng",
    "wardType": "Xã",
    "area": "Khu vực U Minh Thượng",
    "lat": 9.674136,
    "lon": 105.122613,
    "primaryMedicalId": "MED_TTYT_UMINHTHUONG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã U Minh Thượng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã U Minh Thượng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_DONGHOA",
    "wardName": "Xã Đông Hòa",
    "wardType": "Xã",
    "area": "Khu vực An Minh",
    "lat": 9.729499,
    "lon": 104.972659,
    "primaryMedicalId": "MED_TTYT_ANMINH",
    "primaryMedicalDistanceKm": 11.1,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Đông Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Đông Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TANTHANH",
    "wardName": "Xã Tân Thạnh",
    "wardType": "Xã",
    "area": "Khu vực An Minh",
    "lat": 9.64883,
    "lon": 105.146922,
    "primaryMedicalId": "MED_TTYT_UMINHTHUONG",
    "primaryMedicalDistanceKm": 3.9,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tân Thạnh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tân Thạnh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_DONGHUNG",
    "wardName": "Xã Đông Hưng",
    "wardType": "Xã",
    "area": "Khu vực An Minh",
    "lat": 9.658374,
    "lon": 104.947616,
    "primaryMedicalId": "MED_TTYT_ANMINH",
    "primaryMedicalDistanceKm": 2.7,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Đông Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Đông Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_ANMINH",
    "wardName": "Xã An Minh",
    "wardType": "Xã",
    "area": "Khu vực An Minh",
    "lat": 9.635403,
    "lon": 104.940122,
    "primaryMedicalId": "MED_TTYT_ANMINH",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã An Minh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã An Minh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VANKHANH",
    "wardName": "Xã Vân Khánh",
    "wardType": "Xã",
    "area": "Khu vực An Minh",
    "lat": 9.575195,
    "lon": 104.859629,
    "primaryMedicalId": "MED_TTYT_ANMINH",
    "primaryMedicalDistanceKm": 11.1,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vân Khánh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vân Khánh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TAYYEN",
    "wardName": "Xã Tây Yên",
    "wardType": "Xã",
    "area": "Khu vực An Biên",
    "lat": 9.893126,
    "lon": 105.052998,
    "primaryMedicalId": "MED_TTYT_ANBIEN",
    "primaryMedicalDistanceKm": 8.7,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tây Yên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tây Yên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_DONGTHAI",
    "wardName": "Xã Đông Thái",
    "wardType": "Xã",
    "area": "Khu vực An Biên",
    "lat": 9.758139,
    "lon": 105.010511,
    "primaryMedicalId": "MED_TTYT_ANBIEN",
    "primaryMedicalDistanceKm": 8.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Đông Thái",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Đông Thái",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_ANBIEN",
    "wardName": "Xã An Biên",
    "wardType": "Xã",
    "area": "Khu vực An Biên",
    "lat": 9.814954,
    "lon": 105.062143,
    "primaryMedicalId": "MED_TTYT_ANBIEN",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã An Biên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã An Biên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_DINHHOA",
    "wardName": "Xã Định Hòa",
    "wardType": "Xã",
    "area": "Khu vực Gò Quao",
    "lat": 9.785955,
    "lon": 105.215197,
    "primaryMedicalId": "MED_TTYT_GOQUAO",
    "primaryMedicalDistanceKm": 9.3,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Định Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Định Hòa",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_GOQUAO",
    "wardName": "Xã Gò Quao",
    "wardType": "Xã",
    "area": "Khu vực Gò Quao",
    "lat": 9.728064,
    "lon": 105.276639,
    "primaryMedicalId": "MED_TTYT_GOQUAO",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Gò Quao",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Gò Quao",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHHOAHUNG",
    "wardName": "Xã Vĩnh Hòa Hưng",
    "wardType": "Xã",
    "area": "Khu vực Gò Quao",
    "lat": 9.764573,
    "lon": 105.372249,
    "primaryMedicalId": "MED_TTYT_GOQUAO",
    "primaryMedicalDistanceKm": 11.2,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHTUY",
    "wardName": "Xã Vĩnh Tuy",
    "wardType": "Xã",
    "area": "Khu vực Gò Quao",
    "lat": 9.657843,
    "lon": 105.341177,
    "primaryMedicalId": "MED_TTYT_GOQUAO",
    "primaryMedicalDistanceKm": 10.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Tuy",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Tuy",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_GIONGRIENG",
    "wardName": "Xã Giồng Riềng",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 9.90963,
    "lon": 105.312652,
    "primaryMedicalId": "MED_TTYT_GIONGRIENG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Giồng Riềng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Giồng Riềng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_THANHHUNG",
    "wardName": "Xã Thạnh Hưng",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 10.034283,
    "lon": 105.126295,
    "primaryMedicalId": "MED_TTYT_RACHGIA",
    "primaryMedicalDistanceKm": 5.2,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Thạnh Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Thạnh Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_LONGTHANH",
    "wardName": "Xã Long Thạnh",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 9.833043,
    "lon": 105.283244,
    "primaryMedicalId": "MED_TTYT_GIONGRIENG",
    "primaryMedicalDistanceKm": 9.1,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Long Thạnh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Long Thạnh",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HOAHUNG",
    "wardName": "Xã Hòa Hưng",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 9.888773,
    "lon": 105.478325,
    "primaryMedicalId": "MED_TTYT_GIONGRIENG",
    "primaryMedicalDistanceKm": 18.3,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_NGOCCHUC",
    "wardName": "Xã Ngọc Chúc",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 9.927226,
    "lon": 105.388896,
    "primaryMedicalId": "MED_TTYT_GIONGRIENG",
    "primaryMedicalDistanceKm": 8.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Ngọc Chúc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Ngọc Chúc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HOATHUAN",
    "wardName": "Xã Hòa Thuận",
    "wardType": "Xã",
    "area": "Khu vực Giồng Riềng",
    "lat": 9.929272,
    "lon": 105.138867,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_KG",
    "primaryMedicalDistanceKm": 3.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Hòa Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòa Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TANHOI",
    "wardName": "Xã Tân Hội",
    "wardType": "Xã",
    "area": "Khu vực Tân Hiệp",
    "lat": 10.146088,
    "lon": 105.185763,
    "primaryMedicalId": "MED_TTYT_TANHIEP",
    "primaryMedicalDistanceKm": 11.4,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tân Hội",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tân Hội",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TANHIEP",
    "wardName": "Xã Tân Hiệp",
    "wardType": "Xã",
    "area": "Khu vực Tân Hiệp",
    "lat": 10.115157,
    "lon": 105.284987,
    "primaryMedicalId": "MED_TTYT_TANHIEP",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tân Hiệp",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tân Hiệp",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_THANHDONG",
    "wardName": "Xã Thạnh Đông",
    "wardType": "Xã",
    "area": "Khu vực Tân Hiệp",
    "lat": 10.070818,
    "lon": 105.349223,
    "primaryMedicalId": "MED_TTYT_TANHIEP",
    "primaryMedicalDistanceKm": 8.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Thạnh Đông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Thạnh Đông",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_THANHLOC",
    "wardName": "Xã Thạnh Lộc",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 10.013119,
    "lon": 105.314796,
    "primaryMedicalId": "MED_TTYT_GIONGRIENG",
    "primaryMedicalDistanceKm": 11.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Thạnh Lộc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Thạnh Lộc",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_CHAUTHANH",
    "wardName": "Xã Châu Thành",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 9.904144,
    "lon": 105.159376,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_KG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Châu Thành",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Châu Thành",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHAN",
    "wardName": "Xã Bình An",
    "wardType": "Xã",
    "area": "Khu vực Châu Thành",
    "lat": 9.8746,
    "lon": 105.1328,
    "primaryMedicalId": "MED_TTYT_CHAUTHANH_KG",
    "primaryMedicalDistanceKm": 4.4,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Bình An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình An",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HONDAT",
    "wardName": "Xã Hòn Đất",
    "wardType": "Xã",
    "area": "Khu vực Hòn Đất",
    "lat": 10.185208,
    "lon": 104.929774,
    "primaryMedicalId": "MED_TTYT_HONDAT",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Hòn Đất",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòn Đất",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_SONKIEN",
    "wardName": "Xã Sơn Kiên",
    "wardType": "Xã",
    "area": "Khu vực Hòn Đất",
    "lat": 10.147879,
    "lon": 104.987586,
    "primaryMedicalId": "MED_TTYT_HONDAT",
    "primaryMedicalDistanceKm": 7.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Sơn Kiên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Sơn Kiên",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_MYTHUAN",
    "wardName": "Xã Mỹ Thuận",
    "wardType": "Xã",
    "area": "Khu vực Hòn Đất",
    "lat": 10.180666,
    "lon": 105.065635,
    "primaryMedicalId": "MED_TTYT_HONDAT",
    "primaryMedicalDistanceKm": 14.9,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Mỹ Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Mỹ Thuận",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HOADIEN",
    "wardName": "Xã Hòa Điền",
    "wardType": "Xã",
    "area": "Khu vực Kiên Lương",
    "lat": 10.332109,
    "lon": 104.667149,
    "primaryMedicalId": "MED_TTYT_KIENLUONG",
    "primaryMedicalDistanceKm": 12.9,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Hòa Điền",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòa Điền",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_KIENLUONG",
    "wardName": "Xã Kiên Lương",
    "wardType": "Xã",
    "area": "Khu vực Kiên Lương",
    "lat": 10.243633,
    "lon": 104.590816,
    "primaryMedicalId": "MED_TTYT_KIENLUONG",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Kiên Lương",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Kiên Lương",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_GIANGTHANH",
    "wardName": "Xã Giang Thành",
    "wardType": "Xã",
    "area": "Khu vực Giang Thành",
    "lat": 10.515327,
    "lon": 104.633263,
    "primaryMedicalId": "MED_TTYT_GIANGTHANH",
    "primaryMedicalDistanceKm": 0,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_TC",
    "communePolice": {
      "unitName": "Công an Xã Giang Thành",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Giang Thành",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_VINHDIEU",
    "wardName": "Xã Vĩnh Điều",
    "wardType": "Xã",
    "area": "Khu vực Giang Thành",
    "lat": 10.460946,
    "lon": 104.733836,
    "primaryMedicalId": "MED_TTYT_GIANGTHANH",
    "primaryMedicalDistanceKm": 12.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Vĩnh Điều",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Vĩnh Điều",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_MYHOAHUNG",
    "wardName": "Xã Mỹ Hòa Hưng",
    "wardType": "Xã",
    "area": "Khu vực Long Xuyên (Cù lao Ông Hổ)",
    "lat": 10.407788,
    "lon": 105.437261,
    "primaryMedicalId": "MED_TTYT_LONGXUYEN",
    "primaryMedicalDistanceKm": 2.9,
    "fallbackPoliceHubId": "POL_PROVINCE_LX",
    "fallbackRescueHubId": "RES_PC07_LX",
    "communePolice": {
      "unitName": "Công an Xã Mỹ Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Mỹ Hòa Hưng",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHGIANG",
    "wardName": "Xã Bình Giang",
    "wardType": "Xã",
    "area": "Khu vực Hòn Đất",
    "lat": 10.282295,
    "lon": 104.778678,
    "primaryMedicalId": "MED_TTYT_HONDAT",
    "primaryMedicalDistanceKm": 19.7,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Bình Giang",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình Giang",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_BINHSON",
    "wardName": "Xã Bình Sơn",
    "wardType": "Xã",
    "area": "Khu vực Hòn Đất",
    "lat": 10.260387,
    "lon": 104.814149,
    "primaryMedicalId": "MED_TTYT_HONDAT",
    "primaryMedicalDistanceKm": 15.2,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Bình Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Bình Sơn",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_HONNGHE",
    "wardName": "Xã Hòn Nghệ",
    "wardType": "Xã",
    "area": "Khu vực Hải đảo Kiên Lương",
    "lat": 10.026898,
    "lon": 104.553031,
    "primaryMedicalId": "MED_TTYT_KIENLUONG",
    "primaryMedicalDistanceKm": 24.5,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Hòn Nghệ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Hòn Nghệ",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_SONHAI",
    "wardName": "Xã Sơn Hải",
    "wardType": "Xã",
    "area": "Khu vực Hải đảo Kiên Lương (Quần đảo Bà Lụa)",
    "lat": 10.177499,
    "lon": 104.531379,
    "primaryMedicalId": "MED_TTYT_KIENLUONG",
    "primaryMedicalDistanceKm": 9.8,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Sơn Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Sơn Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  },
  {
    "wardCode": "AG_X_TIENHAI",
    "wardName": "Xã Tiên Hải",
    "wardType": "Xã",
    "area": "Khu vực Hải đảo Hà Tiên (Quần đảo Hải Tặc)",
    "lat": 10.317412,
    "lon": 104.329768,
    "primaryMedicalId": "MED_TTYT_HATIEN",
    "primaryMedicalDistanceKm": 18.6,
    "fallbackPoliceHubId": "POL_REGION_RG",
    "fallbackRescueHubId": "RES_PC07_RG",
    "communePolice": {
      "unitName": "Công an Xã Tiên Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    },
    "communeHealthStation": {
      "unitName": "Trạm Y tế Xã Tiên Hải",
      "phone": null,
      "displayPhone": null,
      "verificationStatus": "PENDING_VERIFICATION",
      "source": null,
      "verifiedDate": null
    }
  }
];

export function calculateEmergencyDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export interface ResolvedNearestEmergencyResult {
  locationSource: 'GPS' | 'WARD_FALLBACK';
  referenceCoords: { lat: number; lon: number };
  detectedWard: WardEmergencyEntry;
  detectedWardDistanceKm: number;
  nearestMedical: Array<EmergencyMedicalFacility & { distanceKm: number }>;
  verifiedCommunePolice: CommuneLocalEmergencyUnit | null;
  nearestPoliceHub: EmergencyPoliceHub & { distanceKm: number };
  nearestRescueHub: EmergencyRescueHub & { distanceKm: number };
  communePolicePendingNote: string | null;
  communeHealthPendingNote: string | null;
}

/**
 * Resolves the geographically nearest VERIFIED medical, police, and rescue emergency contacts
 * from live GPS coordinates (preferred) or a selected ward from the 102-ward An Giang directory.
 * SAFETY INVARIANT: Never returns any dialable phone number with verificationStatus !== 'VERIFIED'.
 */
export function resolveNearestEmergencyContacts(params: {
  gpsCoords?: { lat: number; lon: number } | null;
  wardCode?: string | null;
}): ResolvedNearestEmergencyResult {
  const fallbackWard =
    WARD_EMERGENCY_DIRECTORY.find(
      (w) => params.wardCode && w.wardCode.toUpperCase() === params.wardCode.trim().toUpperCase()
    ) ||
    WARD_EMERGENCY_DIRECTORY.find((w) => w.wardCode === 'AG_P_LONGXUYEN') ||
    WARD_EMERGENCY_DIRECTORY[0];

  const hasValidGps =
    Boolean(params.gpsCoords) &&
    Number.isFinite(params.gpsCoords?.lat) &&
    Number.isFinite(params.gpsCoords?.lon);

  const refLat = hasValidGps ? params.gpsCoords!.lat : fallbackWard.lat;
  const refLon = hasValidGps ? params.gpsCoords!.lon : fallbackWard.lon;

  let detectedWard = fallbackWard;
  let detectedWardDistanceKm = 0;

  if (hasValidGps) {
    let bestDist = Infinity;
    for (const w of WARD_EMERGENCY_DIRECTORY) {
      const dist = calculateEmergencyDistanceKm(refLat, refLon, w.lat, w.lon);
      if (dist < bestDist) {
        bestDist = dist;
        detectedWard = w;
      }
    }
    detectedWardDistanceKm = bestDist;
  }

  const nearestMedical = VERIFIED_MEDICAL_FACILITIES
    .filter((m) => m.verificationStatus === 'VERIFIED' && Boolean(m.phone))
    .map((m) => ({
      ...m,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, m.lat, m.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 2);

  const nearestPoliceHub = VERIFIED_POLICE_HUBS
    .filter((p) => p.verificationStatus === 'VERIFIED' && Boolean(p.phone))
    .map((p) => ({
      ...p,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, p.lat, p.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];

  const nearestRescueHub = VERIFIED_RESCUE_HUBS
    .filter((r) => r.verificationStatus === 'VERIFIED' && Boolean(r.phone))
    .map((r) => ({
      ...r,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, r.lat, r.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];

  const verifiedCommunePolice =
    detectedWard.communePolice.verificationStatus === 'VERIFIED' && detectedWard.communePolice.phone
      ? detectedWard.communePolice
      : null;

  const communePolicePendingNote = verifiedCommunePolice
    ? null
    : `Số máy bàn trực ban riêng của ${detectedWard.communePolice.unitName} chưa công khai chuẩn hóa trên cổng tỉnh. Hãy gọi 113 hoặc trực ban Công an khu vực gần nhất bên dưới.`;

  const communeHealthPendingNote =
    detectedWard.communeHealthStation.verificationStatus === 'VERIFIED' && detectedWard.communeHealthStation.phone
      ? null
      : `Cấp cứu 24/7 tại ${detectedWard.wardName} ưu tiên gọi 115 hoặc Bệnh viện / Trung tâm Y tế khu vực gần nhất bên dưới.`;

  return {
    locationSource: hasValidGps ? 'GPS' : 'WARD_FALLBACK',
    referenceCoords: { lat: refLat, lon: refLon },
    detectedWard,
    detectedWardDistanceKm,
    nearestMedical,
    verifiedCommunePolice,
    nearestPoliceHub,
    nearestRescueHub,
    communePolicePendingNote,
    communeHealthPendingNote,
  };
}
