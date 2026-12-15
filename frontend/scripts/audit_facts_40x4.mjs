import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AN_GIANG_40_PROCEDURES } from '../../mobile/src/core/legalKnowledgeBase.ts';
import { PROCEDURES_CATALOG } from '../src/data/proceduresCatalog.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

const SEED_DIR = path.join(repoRoot, 'backend', 'src', 'main', 'resources', 'db', 'seed', 'procedures');
const OUT_CSV = path.join(repoRoot, 'docs', 'testing', 'evidence', 'direct-answers', '20261215-direct-answers', 'facts-40x4.csv');
const SHARED_OUT_TS = path.join(repoRoot, 'shared', 'publicCatalogFacts.ts');
const WEB_OUT_TS = path.join(repoRoot, 'frontend', 'src', 'utils', 'publicCatalogFacts.ts');
const MOBILE_OUT_TS = path.join(repoRoot, 'mobile', 'src', 'core', 'publicCatalogFacts.ts');

const REVIEWED_DATE = '2026-12-15';
const CATALOG_VERSION = 'AN_GIANG_40_2026_V27_AUDITED';

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function cleanText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function isBrokenOrGenericFee(raw) {
  const s = cleanText(raw).toLowerCase();
  if (!s) return { kind: 'EMPTY' };
  if (/^\/[a-z\p{L}\s]+$/iu.test(s)) return { kind: 'TRUNCATED', reason: `Chuỗi phí trong seed bị khuyết số tiền ("${cleanText(raw)}")` };
  if (/(theo quy định của hđnd|hội đồng nhân dân|theo quy định của các tthc|tra cứu phí|chưa xác minh|theo công bố của cơ quan)/i.test(s)) {
    return { kind: 'GENERIC_LOCAL', reason: `Phụ thuộc mức thu HĐND / công bố địa phương ("${cleanText(raw)}")` };
  }
  if (/^loại có giá trị trên/i.test(s)) {
    return { kind: 'TRUNCATED', reason: `Chuỗi phí ngoài phạm vi xã bị cắt mảnh ("${cleanText(raw)}")` };
  }
  if (/^(tổ chức|cá nhân)\s*-/i.test(s) && !/\d+\s*(?:đồng|vnđ|đ)/i.test(s)) {
    return { kind: 'GENERIC_LOCAL', reason: `Thiếu biểu mức thu cụ thể trong seed ("${cleanText(raw)}")` };
  }
  return { kind: 'CONCRETE' };
}

function extractCleanTimeClause(rawTime) {
  const s = cleanText(rawTime);
  if (!s) return '';
  const m = s.match(/Thời hạn giải quyết:\s*(.+?)(?:\.\s*Mức phí\/lệ phí:|\s*Mức phí\/lệ phí:|$)/i);
  const clause = m ? m[1].trim() : s;
  return clause.slice(0, 260);
}

function summarizeRequiredDocs(seed) {
  const rawDocs = Array.isArray(seed.requiredDocuments) ? seed.requiredDocuments : [];
  const primary = [];
  for (const d of rawDocs) {
    const name = cleanText(d?.documentName || '');
    if (!name) continue;
    // Skip procedural commentary paragraphs when building compact doc highlights; full count retained separately
    if (/^(trường hợp|cơ quan đăng ký|người tiếp nhận|đối với|cá nhân có quyền|\+ người tiếp nhận|\+ việc xác định)/i.test(name)) {
      continue;
    }
    const stripped = name.replace(/^[-•+*]\s*/, '').replace(/^\d+\.\s*/, '').trim();
    if (stripped.length >= 6 && stripped.length <= 220) {
      primary.push(stripped);
    }
  }
  const fallback = rawDocs
    .map((d) => cleanText(d?.documentName || '').replace(/^[-•+*]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const picked = (primary.length > 0 ? primary : fallback).slice(0, 5);
  return {
    totalItems: rawDocs.length,
    highlights: picked,
  };
}

function auditProcedure(seed, webItem, mobileItem) {
  const code = seed.procedureCode;
  const portal = seed.officialPortalCode || webItem?.portalCode || mobileItem?.officialPortalCode || '';
  const catalogStatus = seed.catalogStatus || webItem?.catalogStatus || 'VERIFIED_AN_GIANG';
  const submissionMode = seed.submissionMode || webItem?.submissionMode || 'PRECHECK_ENABLED';
  const isOutOfScope = catalogStatus === 'OUT_OF_WARD_SCOPE';
  const isPending = catalogStatus === 'PENDING_VERIFICATION';
  const sourceRef = `${code} (${portal}) · ${seed.sourceUrl ? seed.sourceUrl.split(' ')[0] : 'DVCQG'}`;

  // 1. FEE audit
  const backendFee = cleanText(seed.fee);
  const mobileFee = cleanText(mobileItem?.fee);
  const webFee = cleanText(webItem?.fee);
  const feeCheck = isBrokenOrGenericFee(backendFee);
  let feeStatus = 'VERIFIED';
  let feeValue = backendFee || null;
  let feeCond = '';
  let feeUnverifiedNote = '';
  let feeNote = '';
  let feePendingSources = [];
  let timePendingSources = [];
  let locPendingSources = [];

  if (code === 'TTHC-HT-01') {
    feePendingSources = [
      'Nghị quyết 46/2026/NQ-HĐND tỉnh An Giang — Điều 3 (miễn lệ phí đăng ký khai sinh đúng hạn cho công dân Việt Nam cư trú trong nước và các nhóm miễn khác gồm trẻ em; không suy diễn cứ quá hạn là phải đóng phí; rà lại khoản 3 trước 01/03/2027) · https://angiang.gov.vn/vi/an-giang-quy-dinh-muc-thu-mien-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich',
      'Bảng công bố mức thu lệ phí hộ tịch kèm NQ 46/2026/NQ-HĐND (xã Bình An, An Giang — 8.000 đồng cho nhóm không đúng hạn hoặc đăng ký lại; xét diện miễn và kênh nộp trước khi áp dụng, không dùng cho bản sao) · https://binhan.angiang.gov.vn/trien-khai-nghi-quyet-hoi-dong-nhan-tinh-quy-dinh-muc-thu-miem-thu-nop-quan-ly-va-su-dung-le-phi-ho-tich-tren-dia-ban-tinh-an-giang-kem-theo-nghi',
      'Nghị quyết 02/2026/NQ-HĐND tỉnh An Giang (mức thu 0 đồng cho phí/lệ phí thuộc thẩm quyền HĐND tỉnh khi nộp dịch vụ công trực tuyến; tham chiếu TB niêm yết P. Vĩnh Thông tr. 3; kiểm tra phạm vi và hiệu lực theo ngày nộp) · https://angiang.gov.vn/vi/nghi-quyet-quy-dinh-muc-thu-0-dong-doi-voi-phi-le-phi-thuoc-tham-quyen-quyet-dinh-cua-hoi-dong-nhan-dan-tinh-khi-thuc-hien-dich-vu-cong-truc-tuyen-tren-dia-ban-tinh-an-giang',
    ];
    timePendingSources = [
      'Quyết định 73/QĐ-UBND tỉnh An Giang, trang 3 (quy tắc riêng cho hồ sơ nhận sau 15 giờ; kiểm tra bản thay thế mới nhất theo đúng mã 1.001193, không dùng thời hạn đăng ký lại cho đăng ký lần đầu) · https://angiang.gov.vn/sites/default/files/2026/01/tap-tin-dinh-kem/73-qd-ubndsignedsigned.pdf#page=3',
    ];
    locPendingSources = [
      'Quyết định 73/QĐ-UBND tỉnh An Giang, trang 3 (đối chiếu địa điểm tiếp nhận theo mã 1.001193 tại cấp xã An Giang) · https://angiang.gov.vn/sites/default/files/2026/01/tap-tin-dinh-kem/73-qd-ubndsignedsigned.pdf#page=3',
    ];
  }

  if (isOutOfScope) {
    feeStatus = 'NOT_APPLICABLE';
    feeValue = null;
    feeNote = 'Thủ tục ngoài thẩm quyền UBND cấp xã (OUT_OF_WARD_SCOPE).';
  } else if (isPending) {
    feeStatus = 'MISSING';
    feeValue = null;
    feeNote = `Thủ tục đang PENDING_VERIFICATION tại An Giang (${seed.verificationNote || 'chưa đối chiếu xong'}).`;
  } else if (code === 'TTHC-HT-01') {
    // Explicit documented conflict: backend omits "đúng hạn 60 ngày" & late registration fee; Mobile specifies 60-day timely condition
    feeStatus = 'CONFLICT';
    feeValue = 'Miễn lệ phí khi đăng ký khai sinh lần đầu đúng hạn';
    feeCond = 'Áp dụng khi đăng ký đúng hạn trong thời hạn 60 ngày kể từ ngày sinh con.';
    feeUnverifiedNote = 'Mức lệ phí khi đăng ký khai sinh quá hạn tại địa phương hiện chưa xác minh được.';
    feeNote = 'Seed backend ghi "Miễn phí / Không thu lệ phí" thiếu điều kiện đúng hạn và mức quá hạn; Mobile ghi miễn phí khi đúng hạn 60 ngày. Chờ người duyệt rà: NQ 46/2026/NQ-HĐND Điều 3 (đúng hạn, nhóm miễn), bảng phí kèm theo (8.000đ quá hạn/đăng ký lại), và NQ 02/2026/NQ-HĐND (0đ trực tuyến).';
  } else if (feeCheck.kind === 'TRUNCATED' || feeCheck.kind === 'EMPTY') {
    // Check if Mobile KB has a verified explicit free/amount or also unverified
    feeStatus = 'CONFLICT';
    feeValue = null;
    feeNote = `${feeCheck.reason}. Mobile KB ghi "${mobileFee || 'trống'}". Không suy diễn con số thay dữ liệu thiếu.`;
  } else if (feeCheck.kind === 'GENERIC_LOCAL') {
    feeStatus = 'MISSING';
    feeValue = null;
    feeNote = `${feeCheck.reason}; mức thu cụ thể tại HĐND An Giang chưa có số niêm yết trong seed.`;
  } else if (/miễn/i.test(backendFee)) {
    feeStatus = 'VERIFIED';
    feeValue = backendFee;
    if (/nộp trực tuyến|đúng hạn|trong nước|người có công|đồng/i.test(`${backendFee} ${mobileFee}`)) {
      feeCond = mobileFee && mobileFee !== backendFee ? `Đối chiếu thêm: ${mobileFee}` : '';
    }
    if (/bản sao|trích lục/i.test(backendFee)) {
      feeCond = 'Nếu yêu cầu cấp thêm bản sao Trích lục thì thu phí cấp bản sao theo quy định.';
    }
    feeNote = mobileFee ? `Backend: ${backendFee} | Mobile: ${mobileFee}` : `Backend: ${backendFee}`;
  } else {
    feeStatus = 'VERIFIED';
    feeValue = backendFee;
    if (mobileFee && cleanText(mobileFee).toLowerCase() !== backendFee.toLowerCase()) {
      feeStatus = 'CONFLICT';
      feeCond = `Mức cụ thể cần đối chiếu theo đối tượng/hình thức nộp (${backendFee}).`;
      feeNote = `Khác diễn đạt Backend ("${backendFee}") vs Mobile ("${mobileFee}").`;
    } else {
      feeNote = `Khớp Backend & Mobile: ${backendFee}`;
    }
  }

  // 2. TIME audit
  const backendTime = extractCleanTimeClause(seed.processingTime);
  const mobileTime = cleanText(mobileItem?.processingTime);
  let timeStatus = 'VERIFIED';
  let timeValue = backendTime || mobileTime || null;
  let timeCond = '';
  let timeNote = '';

  if (isOutOfScope) {
    timeStatus = 'NOT_APPLICABLE';
    timeValue = null;
    timeNote = 'Ngoài thẩm quyền cấp xã (OUT_OF_WARD_SCOPE).';
  } else if (isPending) {
    timeStatus = 'MISSING';
    timeValue = null;
    timeNote = 'Thủ tục PENDING_VERIFICATION tại An Giang; chưa mở kết luận thời hạn địa phương.';
  } else if (/(?:^|\b)0\s*ngày\b/i.test(backendTime)) {
    timeStatus = 'CONFLICT';
    timeValue = mobileTime || 'Giải quyết trong ngày làm việc';
    timeCond = 'Nếu tiếp nhận hồ sơ sau 15 giờ hoặc cần xác minh thì trả kết quả vào ngày làm việc tiếp theo.';
    timeNote = `Seed backend ghi "${backendTime}" (cần hiểu giải quyết trong ngày); Mobile ghi "${mobileTime}".`;
  } else if (!backendTime && !mobileTime) {
    timeStatus = 'MISSING';
    timeValue = null;
    timeNote = 'Thiếu dữ liệu thời hạn ở cả Backend và Mobile.';
  } else {
    timeValue = mobileTime || backendTime;
    if (backendTime && mobileTime && !backendTime.toLowerCase().includes('ngày') && !mobileTime.toLowerCase().includes('ngày')) {
      timeStatus = 'MISSING';
      timeNote = `Không trích được số ngày cụ thể: "${backendTime}".`;
    } else {
      // Check numeric day alignment where simple
      const bNums = (backendTime.match(/\b\d+\b/g) || []).join(',');
      const mNums = (mobileTime.match(/\b\d+\b/g) || []).join(',');
      if (bNums && mNums && bNums !== mNums) {
        timeStatus = 'CONFLICT';
        timeCond = `Cần đối chiếu điều kiện xác minh (Backend: ${backendTime.slice(0, 120)}; Mobile: ${mobileTime}).`;
        timeNote = `Lệch mốc số ngày giữa Backend [${bNums}] và Mobile [${mNums}].`;
      } else {
        timeStatus = 'VERIFIED';
        timeNote = `Backend: ${backendTime.slice(0, 100)} | Mobile: ${mobileTime}`;
      }
    }
  }

  // 3. DOCUMENTS audit
  const docSummary = summarizeRequiredDocs(seed);
  const mobileDocs = Array.isArray(mobileItem?.requiredDocs) ? mobileItem.requiredDocs : [];
  let docStatus = 'VERIFIED';
  let docValue = docSummary.highlights.length > 0 ? docSummary.highlights.join('; ') : null;
  let docCond = '';
  let docNote = '';

  if (isOutOfScope) {
    docStatus = 'NOT_APPLICABLE';
    docValue = null;
    docNote = 'Ngoài thẩm quyền cấp xã (OUT_OF_WARD_SCOPE).';
  } else if (isPending) {
    docStatus = 'MISSING';
    docValue = null;
    docNote = `Thủ tục PENDING_VERIFICATION (${docSummary.totalItems} mục thô trong seed).`;
  } else if (docSummary.totalItems === 0 && mobileDocs.length === 0) {
    docStatus = 'MISSING';
    docValue = null;
    docNote = 'Không có thành phần hồ sơ trong seed và Mobile.';
  } else {
    docStatus = 'VERIFIED';
    docCond = `Danh mục gồm ${docSummary.totalItems || mobileDocs.length} mục chi tiết (gồm giấy tờ xuất trình/khai thác CSDL và trường hợp đặc thù).`;
    docNote = `Seed có ${docSummary.totalItems} mục; Mobile có ${mobileDocs.length} mục tóm tắt.`;
    if (!docValue && mobileDocs.length > 0) {
      docValue = mobileDocs.join('; ');
    }
  }

  // 4. LOCATION audit
  const backendLoc = cleanText(seed.receivingAgency || seed.agency);
  const webLoc = cleanText(webItem?.receivingAgency);
  const mobileLoc = cleanText(mobileItem?.agency);
  let locStatus = 'VERIFIED';
  let locValue = webLoc || backendLoc || mobileLoc || null;
  let locCond = '';
  let locNote = '';

  if (isOutOfScope) {
    locStatus = 'NOT_APPLICABLE';
    locValue = webLoc || backendLoc || null;
    locNote = 'Ngoài phạm vi tiếp nhận cấp xã (OUT_OF_WARD_SCOPE).';
  } else if (isPending) {
    locStatus = 'MISSING';
    locValue = null;
    locNote = 'Thủ tục PENDING_VERIFICATION tại An Giang.';
  } else if (!locValue) {
    locStatus = 'MISSING';
    locNote = 'Thiếu cơ quan tiếp nhận.';
  } else {
    const extBack = /công an|vneid|cổng dịch vụ công/i.test(backendLoc);
    const extMob = /công an|vneid|cổng dịch vụ công/i.test(mobileLoc);
    if (extBack !== extMob) {
      locStatus = 'CONFLICT';
      locNote = `Khác cơ quan tiếp nhận giữa Backend/Web ("${webLoc || backendLoc}") và Mobile ("${mobileLoc}").`;
      locCond = 'Kiểm tra đúng cơ quan tiếp nhận theo thẩm quyền công bố (Công an cấp xã vs TTPVHCC UBND xã).';
    } else {
      locStatus = 'VERIFIED';
      locNote = `Web/Seed: ${webLoc || backendLoc} | Mobile: ${mobileLoc}`;
    }
  }

  const legalBasisArr = Array.isArray(seed.legalBasis)
    ? seed.legalBasis.map((lb) => lb.documentNumber || lb.documentTitle).filter(Boolean).slice(0, 4)
    : [];

  return {
    code,
    portal,
    name: seed.procedureName,
    category: seed.category,
    catalogStatus,
    submissionMode,
    legalBasis: legalBasisArr.join('; ') || cleanText(mobileItem?.legalBasis),
    keywords: Array.isArray(mobileItem?.keywords) ? mobileItem.keywords : [],
    requiredDocumentsTotal: docSummary.totalItems || mobileDocs.length,
    rows: [
      { field: 'FEE', mobileVal: mobileFee, webVal: webFee || `(xem seed: ${backendFee})`, backendVal: backendFee, status: feeStatus, cond: feeCond, value: feeValue, unverifiedNote: feeUnverifiedNote, note: feeNote, pendingSources: feePendingSources },
      { field: 'TIME', mobileVal: mobileTime, webVal: `(seed)`, backendVal: backendTime, status: timeStatus, cond: timeCond, value: timeValue, unverifiedNote: '', note: timeNote, pendingSources: timePendingSources },
      { field: 'DOCUMENTS', mobileVal: mobileDocs.join(' | '), webVal: `(seed ${docSummary.totalItems} items)`, backendVal: docSummary.highlights.join(' | '), status: docStatus, cond: docCond, value: docValue, unverifiedNote: '', note: docNote, pendingSources: [] },
      { field: 'LOCATION', mobileVal: mobileLoc, webVal: webLoc, backendVal: backendLoc, status: locStatus, cond: locCond, value: locValue, unverifiedNote: '', note: locNote, pendingSources: locPendingSources },
    ],
    sourceRef,
  };
}

function main() {
  const seedFiles = fs.readdirSync(SEED_DIR).filter((f) => f.endsWith('.json')).sort();
  const webMap = new Map(PROCEDURES_CATALOG.map((p) => [p.code, p]));
  const mobileMap = new Map(AN_GIANG_40_PROCEDURES.map((p) => [p.procedureCode, p]));

  const audited = [];
  const csvLines = [
    'procedureCode,officialPortalCode,procedureName,catalogStatus,field,mobileValue,webValue,backendValue,status,essentialCondition,sourceRef,pendingReviewSources,reviewedDate,scope,reviewerStatus,auditNotes',
  ];
  const counts = { VERIFIED: 0, MISSING: 0, CONFLICT: 0, NOT_APPLICABLE: 0 };

  for (const f of seedFiles) {
    const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), 'utf8'));
    const res = auditProcedure(seed, webMap.get(seed.procedureCode), mobileMap.get(seed.procedureCode));
    audited.push(res);
    for (const r of res.rows) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      csvLines.push(
        [
          res.code,
          res.portal,
          res.name,
          res.catalogStatus,
          r.field,
          r.mobileVal,
          r.webVal,
          r.backendVal,
          r.status,
          r.cond,
          res.sourceRef,
          (r.pendingSources || []).join(' || '),
          REVIEWED_DATE,
          res.catalogStatus === 'OUT_OF_WARD_SCOPE' ? 'OUT_OF_WARD_SCOPE' : 'AN_GIANG_WARD',
          'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF',
          r.note,
        ]
          .map(csvEscape)
          .join(',')
      );
    }
  }

  fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true });
  fs.writeFileSync(OUT_CSV, `${csvLines.join('\n')}\n`, 'utf8');

  // Generate shared/publicCatalogFacts.ts and sync to frontend & mobile
  const catalogObject = {};
  for (const item of audited) {
    const byField = Object.fromEntries(item.rows.map((r) => [r.field, r]));
    catalogObject[item.code] = {
      procedureCode: item.code,
      officialPortalCode: item.portal,
      procedureName: item.name,
      category: item.category,
      catalogStatus: item.catalogStatus,
      submissionMode: item.submissionMode,
      catalogVersion: CATALOG_VERSION,
      reviewedDate: REVIEWED_DATE,
      legalBasis: item.legalBasis,
      requiredDocumentsTotal: item.requiredDocumentsTotal,
      keywords: item.keywords,
      fields: {
        FEE: {
          status: byField.FEE.status,
          value: byField.FEE.value,
          essentialCondition: byField.FEE.cond || null,
          unverifiedNote: byField.FEE.unverifiedNote || null,
          sourceRef: item.sourceRef,
          pendingReviewSources: byField.FEE.pendingSources.length > 0 ? byField.FEE.pendingSources : undefined,
          scope: item.catalogStatus === 'OUT_OF_WARD_SCOPE' ? 'OUT_OF_WARD_SCOPE' : 'AN_GIANG_WARD',
          reviewerStatus: 'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF',
          humanApproved: false,
        },
        TIME: {
          status: byField.TIME.status,
          value: byField.TIME.value,
          essentialCondition: byField.TIME.cond || null,
          unverifiedNote: null,
          sourceRef: item.sourceRef,
          pendingReviewSources: byField.TIME.pendingSources.length > 0 ? byField.TIME.pendingSources : undefined,
          scope: item.catalogStatus === 'OUT_OF_WARD_SCOPE' ? 'OUT_OF_WARD_SCOPE' : 'AN_GIANG_WARD',
          reviewerStatus: 'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF',
          humanApproved: false,
        },
        DOCUMENTS: {
          status: byField.DOCUMENTS.status,
          value: byField.DOCUMENTS.value,
          essentialCondition: byField.DOCUMENTS.cond || null,
          unverifiedNote: null,
          sourceRef: item.sourceRef,
          scope: item.catalogStatus === 'OUT_OF_WARD_SCOPE' ? 'OUT_OF_WARD_SCOPE' : 'AN_GIANG_WARD',
          reviewerStatus: 'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF',
          humanApproved: false,
        },
        LOCATION: {
          status: byField.LOCATION.status,
          value: byField.LOCATION.value,
          essentialCondition: byField.LOCATION.cond || null,
          unverifiedNote: null,
          sourceRef: item.sourceRef,
          pendingReviewSources: byField.LOCATION.pendingSources.length > 0 ? byField.LOCATION.pendingSources : undefined,
          scope: item.catalogStatus === 'OUT_OF_WARD_SCOPE' ? 'OUT_OF_WARD_SCOPE' : 'AN_GIANG_WARD',
          reviewerStatus: 'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF',
          humanApproved: false,
        },
      },
    };
  }

  const tsBanner = `/**
 * AUTO-GENERATED by frontend/scripts/audit_facts_40x4.mjs (T02 Audit of 40 TTHC x 4 Fields).
 * Pure structured catalog data used ONLY by Public Catalog Card (when explicitly enabled & validated).
 * All automated entries carry reviewerStatus='AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF' and humanApproved=false
 * until a human reviewer explicitly signs them off.
 * Zero runtime dependencies; identical across shared/, frontend/src/utils/, and mobile/src/core/.
 */

export type AuditedFactStatus = 'VERIFIED' | 'MISSING' | 'CONFLICT' | 'NOT_APPLICABLE';
export type AuditedFactFieldKey = 'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION';
export type AuditedReviewerStatus = 'AUTOMATED_T02_AUDIT_PENDING_HUMAN_SIGNOFF' | 'HUMAN_APPROVED';

export interface PublicCatalogFieldFact {
  status: AuditedFactStatus;
  value: string | null;
  essentialCondition: string | null;
  unverifiedNote: string | null;
  sourceRef: string;
  pendingReviewSources?: string[];
  scope: string;
  reviewerStatus: AuditedReviewerStatus;
  humanApproved: boolean;
}

export interface PublicCatalogProcedureFacts {
  procedureCode: string;
  officialPortalCode: string;
  procedureName: string;
  category: string;
  catalogStatus: string;
  submissionMode: string;
  catalogVersion: string;
  reviewedDate: string;
  legalBasis: string;
  requiredDocumentsTotal: number;
  keywords: string[];
  fields: Record<AuditedFactFieldKey, PublicCatalogFieldFact>;
}

export const PUBLIC_CATALOG_VERSION = ${JSON.stringify(CATALOG_VERSION)};

export const PUBLIC_CATALOG_FACTS: Record<string, PublicCatalogProcedureFacts> = ${JSON.stringify(catalogObject, null, 2)};

export function getPublicCatalogProcedureFacts(procedureCode?: string | null): PublicCatalogProcedureFacts | null {
  if (!procedureCode) return null;
  return PUBLIC_CATALOG_FACTS[procedureCode.trim().toUpperCase()] || null;
}
`;

  for (const p of [SHARED_OUT_TS, WEB_OUT_TS, MOBILE_OUT_TS]) {
    fs.writeFileSync(p, tsBanner, 'utf8');
  }

  console.log(JSON.stringify({ totalProcedures: audited.length, totalCells: audited.length * 4, counts, outCsv: OUT_CSV }, null, 2));
}

main();
