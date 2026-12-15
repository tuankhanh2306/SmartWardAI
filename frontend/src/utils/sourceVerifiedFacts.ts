import type { VerifiedFactFieldKey } from './chatContextTypes';
import { PUBLIC_CATALOG_FACTS, type PublicCatalogFieldFact } from './publicCatalogFacts';

export type FactReviewStatus = 'PENDING' | 'SOURCE_VERIFIED' | 'OFFICER_APPROVED';
export type PendingFactKind = 'CONFLICT' | 'UNVERIFIED_REFERENCE';

export interface VerifiedOfficialSource {
  url: string;
  reference: string;
  accessedOn: string;
  excerpt: string;
  condition: string;
  jurisdiction: 'AN_GIANG' | 'VIET_NAM';
  effective_from: string;
  effective_to: string | null;
  timeLimited: boolean;
  reviewedByRole: 'nhóm phát triển';
}

interface SourceFact {
  value: string;
  source: VerifiedOfficialSource;
  vneidOnly?: true;
}

type InventoryRow = Partial<Record<VerifiedFactFieldKey, SourceFact>>;

const assistanceDecision = 'https://candang.angiang.gov.vn/sites/default/files/2026/10/van-ban/4595-qd-ubndsignedsigned.pdf#page=4';
const assistanceProcedure = 'https://candang.angiang.gov.vn/sites/default/files/2026/11/van-ban/4937-qd-ubndsignedsigned.pdf#page=4';
const civilDecision = 'https://angiang.gov.vn/sites/default/files/2026/01/tap-tin-dinh-kem/408-qd-ubndsignedsigned.pdf#page=11';
const anhGiangCivilFees = 'https://angiang.gov.vn/vi/an-giang-quy-dinh-muc-thu-mien-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich';
const civilLaw = 'https://vanban.chinhphu.vn/default.aspx?docid=178129&pageid=27160';
const reviewedOn = '2026-12-15';
const residenceLaw = 'https://vanban.chinhphu.vn/default.aspx?docid=202609&pageid=27160';
const provincialResidence = 'https://congan.angiang.gov.vn/thu-tuc-hanh-chinh/';
const residenceFeePolicy = 'https://vanban.chinhphu.vn/?classid=1&docid=217366&pageid=27160';

function officialFact(
  value: string, excerpt: string, condition: string, url: string, reference: string,
  effectiveFrom: string, jurisdiction: VerifiedOfficialSource['jurisdiction'], effectiveTo: string | null = null
): SourceFact {
  return {
    value,
    source: {
      url, reference, accessedOn: reviewedOn, excerpt, condition, jurisdiction,
      effective_from: effectiveFrom, effective_to: effectiveTo, timeLimited: effectiveTo !== null,
      reviewedByRole: 'nhóm phát triển',
    },
  };
}

const vneidRegistrationFee = {
  ...officialFact(
    'Được miễn lệ phí khi đăng ký qua ứng dụng VNeID',
    'Điểm c liệt kê lệ phí đăng ký cư trú trong nhóm được miễn khi thực hiện trên VNeID.',
    'Chỉ áp dụng khi thực hiện trên ứng dụng VNeID đến hết ngày 31/12/2026.',
    residenceFeePolicy, 'Thông tư 29/2026/TT-BTC, điểm c khoản 1 Điều 2 và khoản 1 Điều 3',
    '2026-04-01', 'VIET_NAM', '2026-12-31'
  ),
  vneidOnly: true,
} as const;

// 14/26 ô PENDING có mâu thuẫn số liệu, mã thủ tục hoặc địa bàn cần cán bộ chốt; không hiển thị giá trị RAG cho nhóm này.
// 12/26 ô còn lại thuộc nhóm PENDING tham khảo (chỉ thiếu trích đoạn đối chiếu đầy đủ hoặc giờ làm việc cụ thể).
const CONFLICT_PENDING_CELLS: ReadonlySet<string> = new Set([
  'TTHC-BT-03:FEE',
  'TTHC-BT-03:TIME',
  'TTHC-CR-07:TIME',
  'TTHC-CT-01:DOCUMENTS',
  'TTHC-CT-01:FEE',
  'TTHC-CT-01:LOCATION',
  'TTHC-CT-01:TIME',
  'TTHC-HT-01:FEE',
  'TTHC-HT-01:TIME',
  'TTHC-HT-02:TIME',
  'TTHC-HT-04:FEE',
  'TTHC-HT-04:TIME',
  'TTHC-HT-13:FEE',
  'TTHC-HT-13:TIME',
]);

export function isConflictPendingFact(procedure: string, field: VerifiedFactFieldKey): boolean {
  return CONFLICT_PENDING_CELLS.has(`${procedure}:${field}`);
}

// Phạm vi duy nhất là danh sách 11 thủ tục tại officer-fact-approval-handover.csv (1f15b41).
// Trường chưa có chứng cứ sử dụng được giữ trống và luôn được đánh giá là PENDING.
const inventory: Readonly<Record<string, InventoryRow>> = {
  'TTHC-BT-01': {
    FEE: officialFact(
      'Không thu phí, lệ phí', 'Bảng thủ tục cấp xã ghi không thu phí, lệ phí.',
      'Áp dụng cho thủ tục trợ cấp xã hội hằng tháng mã 1.116909 tại An Giang.',
      assistanceDecision, 'Quyết định 4595/QĐ-UBND An Giang, Phụ lục mục II.1', '2026-10-07', 'AN_GIANG'
    ),
    TIME: officialFact(
      '07 ngày làm việc', 'Mục thời hạn ghi 07 ngày làm việc.',
      'Áp dụng cho hồ sơ hợp lệ của thủ tục trợ cấp xã hội hằng tháng mã 1.116909.',
      assistanceDecision, 'Quyết định 4595/QĐ-UBND An Giang, Phụ lục mục II.1', '2026-10-07', 'AN_GIANG'
    ),
    LOCATION: officialFact(
      'Trung tâm Phục vụ hành chính công cấp xã hoặc cấp tỉnh. Có thể nộp qua Cổng DVCQG hoặc bưu chính',
      'Mục Cách thức thực hiện nêu trực tuyến, bưu chính và nộp trực tiếp.',
      'Áp dụng cho thủ tục 1.116909 tại An Giang.',
      assistanceDecision, 'Quyết định 4595/QĐ-UBND An Giang, Phụ lục mục II.1', '2026-10-07', 'AN_GIANG'
    ),
  },
  'TTHC-BT-03': {
    DOCUMENTS: officialFact(
      'Tờ khai đề nghị chăm sóc, nuôi dưỡng tại cơ sở trợ giúp xã hội theo Mẫu số 04',
      'Quy trình ghi Mẫu số 04 kèm Nghị định 335/2026/NĐ-CP.',
      'Áp dụng cho thủ tục tiếp nhận đối tượng có hoàn cảnh đặc biệt khó khăn vào cơ sở trợ giúp xã hội.',
      assistanceProcedure, 'Quyết định 4937/QĐ-UBND An Giang, Quy trình phần B mục I.1',
      '2026-11-02', 'AN_GIANG'
    ),
  },
  'TTHC-CR-01': {
    FEE: vneidRegistrationFee,
    TIME: officialFact(
      '07 ngày làm việc', 'Cơ quan đăng ký cư trú giải quyết trong 07 ngày làm việc.',
      'Kể từ khi nhận đủ hồ sơ hợp lệ. Việc xác nhận chỗ ở tại UBND cấp xã có thể được tính riêng.',
      residenceLaw, 'Luật Cư trú 68/2020/QH14, khoản 3 Điều 22', '2021-07-01', 'VIET_NAM'
    ),
    LOCATION: officialFact(
      'Công an cấp xã nơi đăng ký thường trú. Có thể nộp qua Cổng DVCQG hoặc ứng dụng VNeID',
      'Công an cấp xã tiếp nhận hồ sơ trực tiếp. Trang công bố hai kênh trực tuyến.',
      'Áp dụng cho thủ tục đăng ký thường trú tại An Giang.',
      provincialResidence + 'dang-ky-thuong-tru',
      'Công an tỉnh An Giang, mục Cách thức thực hiện và Cơ quan thực hiện', '2026-07-01', 'AN_GIANG'
    ),
  },
  'TTHC-CR-03': {
    FEE: vneidRegistrationFee,
    TIME: officialFact(
      '03 ngày làm việc', 'Cơ quan đăng ký cư trú xử lý hồ sơ tạm trú trong 03 ngày làm việc.',
      'Kể từ khi nhận hồ sơ đầy đủ và hợp lệ.',
      residenceLaw, 'Luật Cư trú 68/2020/QH14, khoản 2 Điều 28', '2021-07-01', 'VIET_NAM'
    ),
    LOCATION: officialFact(
      'Công an cấp xã nơi đăng ký tạm trú. Có thể nộp qua Cổng DVCQG hoặc ứng dụng VNeID',
      'Công an cấp xã là cơ quan thực hiện. Có hình thức nộp trực tiếp và trực tuyến.',
      'Áp dụng cho đăng ký tạm trú tại An Giang.',
      provincialResidence + 'dang-ky-tam-tru',
      'Công an tỉnh An Giang, mục Cách thức thực hiện và Cơ quan thực hiện', '2026-07-01', 'AN_GIANG'
    ),
  },
  'TTHC-CR-06': {
    FEE: officialFact(
      'Không thu lệ phí', 'Mục Lệ phí của thủ tục ghi không thu.',
      'Áp dụng cho thông báo lưu trú tại An Giang.',
      provincialResidence + 'thong-bao-luu-tru', 'Công an tỉnh An Giang, mục Lệ phí', '2026-07-01', 'AN_GIANG'
    ),
    LOCATION: officialFact(
      'Thông báo cho Công an cấp xã nơi lưu trú',
      'Thông tin lưu trú được thông báo cho cơ quan đăng ký cư trú nơi lưu trú.',
      'Áp dụng cho người có trách nhiệm thông báo lưu trú tại An Giang.',
      provincialResidence + 'thong-bao-luu-tru',
      'Công an tỉnh An Giang, mục Cách thức thực hiện', '2026-07-01', 'AN_GIANG'
    ),
  },
  'TTHC-CR-07': {
    FEE: officialFact(
      'Không thu lệ phí', 'Mục Lệ phí của thủ tục ghi không thu.',
      'Áp dụng cho khai báo tạm vắng tại An Giang.',
      provincialResidence + 'khai-bao-tam-vang', 'Công an tỉnh An Giang, mục Lệ phí', '2026-07-01', 'AN_GIANG'
    ),
    LOCATION: officialFact(
      'Công an cấp xã. Có thể khai qua Cổng DVCQG hoặc ứng dụng VNeID tùy diện khai báo',
      'Cơ quan thực hiện là Công an cấp xã. Hình thức thông báo phụ thuộc diện khai báo.',
      'Áp dụng cho các trường hợp thuộc khoản 1 Điều 31 Luật Cư trú tại An Giang.',
      provincialResidence + 'khai-bao-tam-vang',
      'Công an tỉnh An Giang, mục Cách thức thực hiện và Cơ quan thực hiện', '2026-07-01', 'AN_GIANG'
    ),
  },
  'TTHC-CT-01': {},
  'TTHC-HT-01': {
    DOCUMENTS: officialFact(
      'Chuẩn bị tờ khai và giấy chứng sinh. Thiếu giấy chứng sinh thì dùng văn bản người làm chứng hoặc giấy cam đoan về việc sinh',
      'Khoản 1 liệt kê tờ khai, giấy chứng sinh và giấy tờ thay thế khi thiếu.',
      'Áp dụng cho đăng ký khai sinh lần đầu trong nước. Các tình huống đặc biệt có thể cần giấy tờ bổ sung.',
      civilLaw, 'Luật Hộ tịch 60/2014/QH13, khoản 1 Điều 16', '2016-01-01', 'VIET_NAM', '2027-02-28'
    ),
  },
  'TTHC-HT-02': {
    LOCATION: officialFact(
      'Trung tâm Phục vụ hành chính công cấp xã có thẩm quyền',
      'Phụ lục công bố nơi nộp trực tiếp là Trung tâm Phục vụ hành chính công cấp xã.',
      'Áp dụng cho đăng ký kết hôn trong nước tại xã có thẩm quyền.',
      civilDecision, 'Quyết định 408/QĐ-UBND An Giang, Phụ lục dòng 11',
      '2026-01-29', 'AN_GIANG', '2027-02-28'
    ),
    FEE: officialFact(
      'Miễn lệ phí đăng ký kết hôn trong nước',
      'Cột lệ phí mục đăng ký kết hôn ghi miễn. Phí bản sao trích lục được tính riêng nếu có yêu cầu.',
      'Áp dụng cho đăng ký kết hôn trong nước. Bản sao trích lục kết hôn là khoản riêng.',
      anhGiangCivilFees, 'Nghị quyết 46/2026/NQ-HĐND An Giang, khoản 1 Điều 3',
      '2026-09-09', 'AN_GIANG', '2027-02-28'
    ),
  },
  'TTHC-HT-04': {},
  'TTHC-HT-13': {
    LOCATION: officialFact(
      'UBND cấp xã nơi cư trú cuối cùng của người chết',
      'Điều 32 giao thẩm quyền cho UBND cấp xã nơi cư trú cuối cùng của người chết.',
      'Áp dụng cho đăng ký khai tử trong nước. Nếu không xác định được nơi cư trú cuối cùng, liên hệ UBND cấp xã nơi người đó chết hoặc nơi phát hiện thi thể.',
      civilLaw, 'Luật Hộ tịch 60/2014/QH13, Điều 32', '2016-01-01', 'VIET_NAM', '2027-02-28'
    ),
  },
};

const fields: VerifiedFactFieldKey[] = ['FEE', 'TIME', 'DOCUMENTS', 'LOCATION'];

export function isSourceInventoryProcedure(code: string | null): code is string {
  return Boolean(code && Object.prototype.hasOwnProperty.call(inventory, code));
}

function isoDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

export function hasOfficerApproval(cell?: PublicCatalogFieldFact, today = civilDay(new Date())): boolean {
  const evidence = cell?.officerEvidence;
  return Boolean(cell?.humanApproved && cell.reviewerStatus === 'HUMAN_APPROVED' &&
    evidence?.name.trim() && isoDay(evidence.approvedOn) && evidence.approvedOn <= today);
}

function officialUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === 'https:' && !url.username && !url.password &&
      url.pathname + url.search !== '/' &&
      (host === 'vanban.chinhphu.vn' || host === 'dichvucong.gov.vn' ||
       host.endsWith('.dichvucong.gov.vn') || host === 'angiang.gov.vn' || host.endsWith('.angiang.gov.vn'));
  } catch {
    return false;
  }
}

export function isOfficialSourceEffective(source: VerifiedOfficialSource, today: string): boolean {
  return officialUrl(source.url) && isoDay(today) && isoDay(source.accessedOn) &&
    isoDay(source.effective_from) && source.effective_from <= today &&
    (!source.timeLimited || source.effective_to !== null) &&
    (source.effective_to === null ||
      (isoDay(source.effective_to) && source.effective_to >= source.effective_from && today <= source.effective_to)) &&
    [source.reference, source.excerpt, source.condition].every((part) => Boolean(part.trim())) &&
    source.reviewedByRole === 'nhóm phát triển';
}

function civilDay(now: Date): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export type OfficialLookupResult =
  | { status: 'PENDING'; checkPolicy: boolean; isConflict: boolean }
  | { status: 'SOURCE_VERIFIED'; fact: SourceFact; partialScope: boolean };

export function lookupOfficialFact(
  procedure: string, field: VerifiedFactFieldKey, normalizedQuery: string, wardScope: string,
  now: Date = new Date()
): OfficialLookupResult {
  const fact = inventory[procedure]?.[field];
  const conflict = isConflictPendingFact(procedure, field);
  if (!fact) {
    return { status: 'PENDING', checkPolicy: false, isConflict: conflict };
  }
  if (fact.source.jurisdiction === 'AN_GIANG' && !/^AG_[PX]_/.test(wardScope)) {
    return { status: 'PENDING', checkPolicy: false, isConflict: true };
  }
  const today = civilDay(now);
  if (!isOfficialSourceEffective(fact.source, today)) {
    return { status: 'PENDING', checkPolicy: Boolean(fact.vneidOnly), isConflict: Boolean(fact.vneidOnly) || conflict };
  }
  if (fact.vneidOnly) {
    const viaVneid = /\bvneid\b|ung dung dinh danh quoc gia/.test(normalizedQuery);
    const twoBranchFact: SourceFact = viaVneid
      ? fact
      : {
          ...fact,
          value: 'Nộp qua ứng dụng VNeID được miễn lệ phí đến hết 31/12/2026; với các kênh nộp khác, mình chưa xác minh mức thu',
        };
    return { status: 'SOURCE_VERIFIED', fact: twoBranchFact, partialScope: true };
  }
  return { status: 'SOURCE_VERIFIED', fact, partialScope: false };
}

export function officialFactInventoryRows(now: Date = new Date()) {
  return Object.keys(inventory).flatMap((procedure) => fields.map((field) => {
    const fact = inventory[procedure][field];
    const today = civilDay(now);
    const cell = PUBLIC_CATALOG_FACTS[procedure]?.fields[field];
    const policyNeedsReview = Boolean(fact?.vneidOnly && !isOfficialSourceEffective(fact.source, today));
    const isOfficerApproved = !policyNeedsReview && hasOfficerApproval(cell, today) &&
      cell?.status === 'VERIFIED' && Boolean(cell.value && cell.sourceRef) &&
      (!cell.expiresAt || (isoDay(cell.expiresAt) && today <= cell.expiresAt));
    const status: FactReviewStatus = isOfficerApproved ? 'OFFICER_APPROVED'
      : fact && isOfficialSourceEffective(fact.source, today) ? 'SOURCE_VERIFIED' : 'PENDING';
    const partialScope = status === 'SOURCE_VERIFIED' && Boolean(fact?.vneidOnly);
    const pendingKind: PendingFactKind | null = status === 'PENDING'
      ? (isConflictPendingFact(procedure, field) || policyNeedsReview ? 'CONFLICT' : 'UNVERIFIED_REFERENCE')
      : null;
    return { procedure, field, status, partialScope, pendingKind };
  }));
}
