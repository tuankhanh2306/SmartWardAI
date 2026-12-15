/**
 * Shared Answer-First Display & Matrix (a–j) Helpers (Prompt 2) for Web & Mobile.
 * Operates strictly on the display layer AFTER RAG decisions without changing
 * ANSWER/CLARIFY/HITL/ABSTAIN, thresholds, router, aliases, or backend behavior.
 * Imports ONLY leaf modules (`./chatContextTypes`, `./publicCatalogFacts`) — zero cycles.
 */

import {
  stripVietnameseAccents,
  type VerifiedFactFieldKey,
} from './chatContextTypes';
import type {
  PublicCatalogFieldFact,
  PublicCatalogProcedureFacts,
} from './publicCatalogFacts';

/**
 * Exact 11 confusable procedure pairs aligned verbatim with `application.yml`
 * and verified against `PUBLIC_CATALOG_FACTS`.
 */
export const CONFUSABLE_PROCEDURE_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'TTHC-BT-01',
    'TTHC-BT-02',
    'Nếu cần đề nghị hưởng trợ cấp xã hội hằng tháng hoặc hỗ trợ nhận chăm sóc, nuôi dưỡng thì chọn Thực hiện trợ cấp xã hội và nhận chăm sóc, nuôi dưỡng hằng tháng; nếu làm thủ tục hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội đã qua đời thì chọn Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội.',
  ],
  [
    'TTHC-BT-02',
    'TTHC-BT-04',
    'Nếu người mất là đối tượng đang hưởng bảo trợ xã hội theo NĐ 335/2026/NĐ-CP thì chọn Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội; nếu người mất thuộc diện đang hưởng trợ cấp hưu trí xã hội theo NĐ 176/2025/NĐ-CP thì chọn Hỗ trợ chi phí mai táng đối với đối tượng hưởng trợ cấp hưu trí xã hội.',
  ],
  [
    'TTHC-BT-01',
    'TTHC-BT-04',
    'Nếu người dân làm hồ sơ đề nghị hưởng trợ cấp xã hội hoặc hỗ trợ nhận chăm sóc, nuôi dưỡng hằng tháng thì chọn Thực hiện trợ cấp xã hội hằng tháng; nếu làm thủ tục hỗ trợ chi phí mai táng cho người hưởng trợ cấp hưu trí xã hội đã qua đời thì chọn Hỗ trợ chi phí mai táng đối với đối tượng hưởng trợ cấp hưu trí xã hội.',
  ],
  [
    'TTHC-CT-01',
    'TTHC-CT-02',
    'Nếu bạn đã có bản chính giấy tờ và cần chứng thực bản sao từ bản chính thì chọn Chứng thực bản sao từ bản chính; nếu bạn tự lập văn bản, giấy tờ cá nhân và cần chứng thực chữ ký của người ký thì chọn Chứng thực chữ ký trong các giấy tờ, văn bản.',
  ],
  [
    'TTHC-CT-01',
    'TTHC-HT-04',
    'Nếu bạn đang giữ bản chính giấy tờ muốn chứng thực bản sao từ bản chính thì chọn Chứng thực bản sao từ bản chính; nếu bạn cần xin bản sao từ Sổ hộ tịch hoặc Cơ sở dữ liệu hộ tịch điện tử (như khai sinh, kết hôn, khai tử) thì chọn Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh.',
  ],
  [
    'TTHC-HT-03',
    'TTHC-HT-13',
    'Nếu việc đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới thì chọn Đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới; nếu khai tử thông thường trong nước tại UBND cấp xã thì chọn Đăng ký khai tử (trong nước).',
  ],
  [
    'TTHC-HT-05',
    'TTHC-HT-07',
    'Nếu làm thủ tục xác lập quan hệ cha, mẹ, con có yếu tố nước ngoài thì chọn Thủ tục đăng ký nhận cha, mẹ, con có yếu tố nước ngoài; nếu làm thủ tục chấm dứt việc giám hộ có yếu tố nước ngoài đã đăng ký trước đó thì chọn Thủ tục đăng ký chấm dứt giám hộ có yếu tố nước ngoài.',
  ],
  [
    'TTHC-CR-03',
    'TTHC-CR-06',
    'Nếu công dân đến sinh sống tại chỗ ở hợp pháp ngoài phạm vi cấp xã nơi thường trú từ 30 ngày trở lên thì chọn Đăng ký tạm trú; nếu chỉ lưu trú dưới 30 ngày tại địa điểm khác nơi thường trú hoặc nơi tạm trú của mình thì chọn Thông báo lưu trú.',
  ],
  [
    'TTHC-CR-01',
    'TTHC-CR-06',
    'Nếu bạn chuyển đến sinh sống ổn định tại chỗ ở hợp pháp để nhập cư trú lâu dài thì chọn Đăng ký thường trú; nếu chỉ ở lại ngắn ngày dưới 30 ngày tại nơi khác nơi thường trú hoặc nơi tạm trú thì chọn Thông báo lưu trú.',
  ],
  [
    'TTHC-HT-11',
    'TTHC-HT-13',
    'Nếu cần xác nhận tình trạng hôn nhân (độc thân, chưa kết hôn hoặc đã ly hôn) thì chọn Cấp Giấy xác nhận tình trạng hôn nhân; nếu làm thủ tục ghi nhận người mất trong nước thì chọn Đăng ký khai tử (trong nước).',
  ],
  [
    'TTHC-HT-11',
    'TTHC-HT-03',
    'Nếu cần xác nhận tình trạng hôn nhân thì chọn Cấp Giấy xác nhận tình trạng hôn nhân; nếu làm thủ tục khai tử có yếu tố nước ngoài tại khu vực biên giới thì chọn Đăng ký khai tử có yếu tố nước ngoài tại khu vực biên giới.',
  ],
];

/**
 * Supplementary residency comparisons (outside the 11 backend pairs) when TTHC-CR-08 (CT07)
 * is paired with TTHC-CR-03 or TTHC-CR-01 so CT07 vs CT01 vs Thông báo lưu trú never mix.
 */
const SUPPLEMENTARY_COMPARISON_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'TTHC-CR-03',
    'TTHC-CR-08',
    'Nếu bạn chuyển đến ở ngoài xã/phường thường trú từ 30 ngày trở lên thì chọn Đăng ký tạm trú (Mẫu CT01); nếu cần giấy xác nhận nơi thường trú, tạm trú hoặc lịch sử cư trú hiện có thì chọn Xác nhận thông tin về cư trú (Mẫu CT07).',
  ],
  [
    'TTHC-CR-01',
    'TTHC-CR-08',
    'Nếu bạn nhập hộ khẩu thường trú mới tại chỗ ở hợp pháp thì chọn Đăng ký thường trú; nếu chỉ cần giấy xác nhận thông tin cư trú hiện có thì chọn Xác nhận thông tin về cư trú (Mẫu CT07).',
  ],
];

export const POPULAR_CITIZEN_SUGGESTIONS: string[] = [
  'Đăng ký khai sinh',
  'Cấp bản sao trích lục hộ tịch',
  'Đăng ký tạm trú',
  'Chứng thực bản sao từ bản chính',
  'Đăng ký kết hôn',
  'Trợ cấp xã hội hằng tháng',
];

const FRUSTRATION_WORD_BOUNDARY_PHRASES = [
  'cho hoai',
  'doi hoai',
  'cho mai',
  'doi mai',
  'cho lau qua',
  'doi lau qua',
  'cho qua lau',
  'doi qua lau',
  'chang ai tra loi',
  'khong ai tra loi',
  'khong thay tra loi',
  'chua ai tra loi',
  'khong thay phan hoi',
  'chua thay phan hoi',
  'nop lau roi ma chua',
  'gui ho so lau',
  'nop ho so lau',
  'ho so bi ngam',
  'ngam ho so',
  'qua han chua thay',
  'qua han roi ma chua',
  'sao lau qua khong',
  'lam an kieu gi',
  'buc xuc qua',
];

function normalizeForWordBoundary(qNoAccent: string): string {
  return ` ${qNoAccent
    .replace(/[!?.,;:~@#$%^&*()_+={}\[\]|\\<>\/"'“”‘’\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

export interface FeeSafetyResult {
  hasPositiveAmount: boolean;
  isExplicitFree: boolean;
  hasNegatedTimely: boolean;
  hasPositiveTimely: boolean;
}

export function analyzeFeeSafetyForDisplay(text: string): FeeSafetyResult {
  const valNoAcc = stripVietnameseAccents(text || '');
  const hasPositiveAmount =
    /\b[1-9]\d*(?:[.,]\d{3})*(?:\s*(?:dong|vnd|nghin|ngan|trieu|\bd\b))/.test(valNoAcc) ||
    /\b[1-9]\d{1,2}[.,]\d{3}\b/.test(valNoAcc);
  const isExplicitZero = /(?:^|[^0-9.,])0\s*(?:dong|vnd|d)(?:$|[^a-z0-9])/.test(valNoAcc);
  const isExplicitFreeWord = /\b(?:mien\s*(?:le\s*)?phi|khong\s*(?:thu|mat)\s*(?:le\s*)?phi)\b/.test(valNoAcc);
  const isExplicitFree = !hasPositiveAmount && (isExplicitZero || isExplicitFreeWord);

  const hasNegatedTimely = /\b(?:khong\s+dung\s+han|chua\s+dung\s+han|qua\s+han|tre\s+han|cham\s+han)\b/.test(
    valNoAcc
  );
  const hasPositiveTimely =
    !hasNegatedTimely && /\b(?:dung\s+han|trong\s*(?:thoi\s*han\s*)?60\s*ngay)\b/.test(valNoAcc);

  return {
    hasPositiveAmount,
    isExplicitFree,
    hasNegatedTimely,
    hasPositiveTimely,
  };
}

/**
 * Shared ward scope compatibility validator used identically by both `resolveDirectAnswer`
 * and `buildClarifyAnswerFirst` cards.
 */
export function isWardScopeCompatible(
  activeWardScope: string,
  candidateWardCode?: string | null,
  activeWardName?: string | null,
  rawText?: string | null
): boolean {
  const scopeNorm = stripVietnameseAccents(activeWardScope || 'AN_GIANG_WARD').toUpperCase();
  if (candidateWardCode) {
    const candNorm = stripVietnameseAccents(candidateWardCode).toUpperCase();
    if (candNorm === 'PROVINCIAL' || candNorm === 'OUT_OF_WARD_SCOPE') return false;
    const strippedCand = candNorm.replace(/^(?:AG_P_|AG_X_|PHUONG_|XA_|THITRAN_|THI_TRAN_)+/, '');
    const strippedScope = scopeNorm.replace(/^(?:AG_P_|AG_X_|PHUONG_|XA_|THITRAN_|THI_TRAN_)+/, '');
    if (
      candNorm !== 'AN_GIANG_WARD' &&
      scopeNorm !== 'AN_GIANG_WARD' &&
      candNorm !== scopeNorm &&
      strippedCand !== strippedScope
    ) {
      return false;
    }
  }
  if (activeWardName && rawText) {
    const activeNoAcc = stripVietnameseAccents(activeWardName);
    const bodyNoAcc = stripVietnameseAccents(rawText);
    const mentionedAnGiangWards = [
      'phuong rach gia',
      'phuong long xuyen',
      'phuong chau doc',
      'xa binh an',
      'phuong vinh thong',
    ];
    for (const otherWard of mentionedAnGiangWards) {
      if (bodyNoAcc.includes(otherWard) && !activeNoAcc.includes(otherWard.replace(/^(phuong|xa)\s+/, ''))) {
        return false;
      }
    }
  }
  return true;
}

export function isValidIsoDateNotExpired(isoDate?: string | null, expiresAt?: string | null): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) {
    return false;
  }
  const parsedReviewed = Date.parse(`${isoDate.trim()}T00:00:00Z`);
  if (Number.isNaN(parsedReviewed)) {
    return false;
  }
  if (expiresAt && expiresAt.trim()) {
    const expStr = /^\d{4}-\d{2}-\d{2}$/.test(expiresAt.trim())
      ? `${expiresAt.trim()}T23:59:59Z`
      : expiresAt.trim();
    const parsedExp = Date.parse(expStr);
    if (Number.isNaN(parsedExp) || parsedExp < Date.now()) {
      return false;
    }
  }
  return true;
}

export interface ValidatedCatalogFactOutput {
  valid: boolean;
  blockReason?:
    | 'PENDING_HUMAN_APPROVAL'
    | 'SOURCE_CONFLICT'
    | 'MISSING_SOURCE'
    | 'WARD_MISMATCH'
    | 'EXPIRED_OR_NO_VERSION'
    | 'NOT_APPLICABLE';
  value: string | null;
  essentialCondition: string | null;
  unverifiedNote: string | null;
  sourceRef: string | null;
}

/**
 * Shared 7-condition gate for catalog fields across `resolveDirectAnswer` AND `CLARIFY` cards:
 * catalogVersion/reviewedDate present & not expired, HUMAN_APPROVED, VERIFIED + non-empty value,
 * non-empty sourceRef, ward scope match, and condition safety.
 */
export function validateCatalogFieldForDisplay(
  proc: PublicCatalogProcedureFacts | null | undefined,
  field: VerifiedFactFieldKey,
  options: {
    activeWardScope: string;
    activeWardName?: string;
    overdue?: boolean;
  }
): ValidatedCatalogFactOutput {
  if (!proc || !proc.catalogVersion || proc.catalogStatus === 'PENDING_VERIFICATION') {
    return {
      valid: false,
      blockReason: 'EXPIRED_OR_NO_VERSION',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
    };
  }
  if (proc.catalogStatus === 'OUT_OF_WARD_SCOPE') {
    return {
      valid: false,
      blockReason: 'WARD_MISMATCH',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
    };
  }
  const cell: PublicCatalogFieldFact | undefined = proc.fields?.[field];
  if (!cell) {
    return {
      valid: false,
      blockReason: 'MISSING_SOURCE',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
    };
  }
  if (!isValidIsoDateNotExpired(proc.reviewedDate, cell.expiresAt ?? null)) {
    return {
      valid: false,
      blockReason: 'EXPIRED_OR_NO_VERSION',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: cell.sourceRef || null,
    };
  }
  if (!isWardScopeCompatible(options.activeWardScope, cell.scope, options.activeWardName, cell.value)) {
    return {
      valid: false,
      blockReason: 'WARD_MISMATCH',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
    };
  }
  if (cell.status === 'NOT_APPLICABLE') {
    return {
      valid: false,
      blockReason: 'NOT_APPLICABLE',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
    };
  }
  if (!cell.humanApproved || cell.reviewerStatus !== 'HUMAN_APPROVED') {
    return {
      valid: false,
      blockReason: 'PENDING_HUMAN_APPROVAL',
      value: null,
      essentialCondition: null,
      unverifiedNote: cell.unverifiedNote || null,
      sourceRef: cell.sourceRef || null,
    };
  }
  if (cell.status === 'CONFLICT') {
    return {
      valid: false,
      blockReason: 'SOURCE_CONFLICT',
      value: null,
      essentialCondition: cell.essentialCondition || null,
      unverifiedNote: cell.unverifiedNote || null,
      sourceRef: cell.sourceRef || null,
    };
  }
  if (cell.status === 'MISSING' || !cell.value || !cell.value.trim() || !cell.sourceRef || !cell.sourceRef.trim()) {
    return {
      valid: false,
      blockReason: 'MISSING_SOURCE',
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: cell.sourceRef || null,
    };
  }
  if (options.overdue && proc.procedureCode === 'TTHC-HT-01' && field === 'FEE') {
    return {
      valid: false,
      blockReason: 'SOURCE_CONFLICT',
      value: null,
      essentialCondition: null,
      unverifiedNote: cell.unverifiedNote || 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.',
      sourceRef: cell.sourceRef,
    };
  }

  return {
    valid: true,
    value: cell.value.trim(),
    essentialCondition: cell.essentialCondition || null,
    unverifiedNote: cell.unverifiedNote || null,
    sourceRef: `${cell.sourceRef} · ${proc.catalogVersion} (${proc.reviewedDate})`,
  };
}

/**
 * Matrix (e): Word-boundary detector for citizen frustration / long waiting queries.
 * Strict padded phrase boundaries prevent substring bugs (e.g., "hoi ti" inside "thoi tiet").
 */
export function detectFrustrationOrWaitingQuery(qNoAccent: string): boolean {
  if (!qNoAccent || !qNoAccent.trim()) return false;
  const padded = normalizeForWordBoundary(qNoAccent);
  return FRUSTRATION_WORD_BOUNDARY_PHRASES.some((phrase) => padded.includes(` ${phrase} `));
}

export function buildFrustrationWaitGuide(wardName: string): {
  summary: string;
  suggestions: string[];
} {
  const ward = wardName || 'phường bạn';
  return {
    summary:
      `Mình hiểu bạn đang phải chờ lâu. Bạn mở mục "Hồ sơ của tôi" bằng nút bên dưới và nhập mã hồ sơ để xem hồ sơ đang ở bước nào.\n` +
      `Nếu đã quá ngày hẹn trên phiếu tiếp nhận, bạn liên hệ trực tiếp Bộ phận Một cửa ${ward} hoặc gọi đường dây nóng của phường kèm mã hồ sơ để cán bộ kiểm tra và phản hồi ngay.`,
    suggestions: [],
  };
}

/**
 * Matrix (d) & (f): Detects no-context / deictic queries or missing-context follow-ups
 * where showing a friendly 1-line intro + popular actions is better than asking back.
 */
export function isNoContextOrDeicticQuery(
  qNoAccent: string,
  procedureKnown: boolean,
  requestedFacts: VerifiedFactFieldKey[]
): boolean {
  if (procedureKnown) return false;
  const padded = normalizeForWordBoundary(qNoAccent);

  if (
    /(?:\bcai giay do\b|\bgiay do\b|\bcai do\b|\bthu tuc do\b|\bvay mat\b|\bvay phi\b|\bvay het\b|\bvay nop\b|\bthe mat\b|\bthe bao lau\b|\bvay bao lau\b|\bvay thi sao\b|\blam sao lay vay\b)/.test(
      padded
    )
  ) {
    return true;
  }

  if (/(?:\bxin giay cho\b|\blam giay cho\b|\bgiay cho ba\b|\bgiay cho ong\b)/.test(padded)) {
    return true;
  }

  if (requestedFacts.length === 0) {
    return true;
  }

  return false;
}

export function buildNoContextGuide(wardName: string): {
  summary: string;
  suggestions: string[];
} {
  const ward = wardName || 'địa bàn';
  return {
    summary: `Mình hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại ${ward}. Bạn chọn nhanh một thủ tục phổ biến bên dưới hoặc gõ tên giấy tờ cần làm.`,
    suggestions: [...POPULAR_CITIZEN_SUGGESTIONS],
  };
}

export interface ClarifyCandidateInput {
  procedureCode: string;
  procedureName: string;
  content?: string | null;
}

function collectValidClarifyCardFacts(
  proc: PublicCatalogProcedureFacts | undefined,
  options: { activeWardScope: string; activeWardName: string; overdue?: boolean }
): string[] {
  if (!proc) return [];
  const parts: string[] = [];
  for (const f of ['TIME', 'FEE', 'LOCATION'] as VerifiedFactFieldKey[]) {
    const v = validateCatalogFieldForDisplay(proc, f, options);
    if (!v.valid || !v.value) continue;
    let snippet = v.value;
    if (f === 'FEE') {
      const safety = analyzeFeeSafetyForDisplay(snippet);
      if (safety.hasPositiveTimely && safety.hasPositiveAmount) {
        continue;
      }
    }
    if (v.essentialCondition && !snippet.includes(v.essentialCondition)) {
      snippet = `${snippet} (${v.essentialCondition})`;
    }
    parts.push(snippet);
  }
  return parts;
}

/**
 * Matrix (h): Builds short comparison card for the 11 confusable pairs (plus CT07 vs CT01/CR01),
 * or 2-3 short candidate cards. Enforces the exact same 7 catalog validation gates as
 * `resolveDirectAnswer`: never shows unapproved, expired, missing-source, or wrong-ward facts.
 */
export function buildClarifyAnswerFirst(
  candidates: ClarifyCandidateInput[],
  catalog: Record<string, PublicCatalogProcedureFacts>,
  wardName: string,
  fallbackSuggestions: string[] = [],
  validationOpts?: {
    activeWardScope?: string;
    overdue?: boolean;
  }
): {
  clarifyHeader: string | null;
  summary: string;
  suggestions: string[];
} {
  const activeWardScope = validationOpts?.activeWardScope || 'AN_GIANG_WARD';
  const gateOpts = {
    activeWardScope,
    activeWardName: wardName,
    overdue: validationOpts?.overdue,
  };

  const unique: ClarifyCandidateInput[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const code = c.procedureCode?.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    unique.push({ ...c, procedureCode: code });
    if (unique.length >= 3) break;
  }

  if (unique.length >= 2) {
    const aCode = unique[0].procedureCode;
    const bCode = unique[1].procedureCode;
    const pairMatch =
      CONFUSABLE_PROCEDURE_PAIRS.find(
        ([x, y]) => (x === aCode && y === bCode) || (x === bCode && y === aCode)
      ) ||
      SUPPLEMENTARY_COMPARISON_PAIRS.find(
        ([x, y]) => (x === aCode && y === bCode) || (x === bCode && y === aCode)
      );
    if (pairMatch) {
      const extraApprovedLines: string[] = [];
      for (const code of [aCode, bCode]) {
        const proc = catalog[code];
        if (!proc) continue;
        const validParts = collectValidClarifyCardFacts(proc, gateOpts);
        if (validParts.length > 0) {
          extraApprovedLines.push(`- ${proc.procedureName}: ${validParts.slice(0, 2).join('; ')}.`);
        }
      }
      const lines = [
        pairMatch[2],
        ...extraApprovedLines,
        'Bạn chọn đúng thủ tục bên dưới để xem hồ sơ và bước nộp chi tiết.',
      ];
      return {
        clarifyHeader: null,
        summary: lines.slice(0, 5).join('\n'),
        suggestions: unique.slice(0, 3).map((u) => catalog[u.procedureCode]?.procedureName || u.procedureName),
      };
    }
  }

  if (unique.length >= 2) {
    const cards = unique.slice(0, 3).map((c) => {
      const proc = catalog[c.procedureCode];
      const name = proc?.procedureName || c.procedureName || c.procedureCode;
      const validParts = collectValidClarifyCardFacts(proc, gateOpts);
      const safeDetail =
        validParts.length > 0
          ? validParts.slice(0, 2).join(' · ')
          : proc?.category
            ? `Nhóm ${proc.category}${proc.officialPortalCode ? ` (mã ${proc.officialPortalCode})` : ''} tại ${wardName || 'địa bàn'}`
            : `Thủ tục tại ${wardName || 'địa bàn'}`;
      return `- ${name}: ${safeDetail}.`;
    });
    return {
      clarifyHeader: null,
      summary: [
        'Mình tìm thấy các thủ tục gần nhất với nhu cầu của bạn:',
        ...cards.slice(0, 3),
        'Bạn chọn một thủ tục bên dưới để xem hướng dẫn chi tiết.',
      ].join('\n'),
      suggestions: unique.slice(0, 3).map((u) => catalog[u.procedureCode]?.procedureName || u.procedureName),
    };
  }

  return {
    ...buildNoContextGuide(wardName),
    clarifyHeader: null,
    suggestions: fallbackSuggestions.length > 0 ? fallbackSuggestions.slice(0, 4) : [...POPULAR_CITIZEN_SUGGESTIONS],
  };
}

/**
 * Matrix (c): Extracts a safe clickable https:// official URL + reviewedDate from catalog entry.
 */
export function extractOfficialVerifiedPointer(
  proc: PublicCatalogProcedureFacts | null | undefined,
  field?: VerifiedFactFieldKey
): { url: string; reviewedDate: string } | null {
  if (!proc || !isValidIsoDateNotExpired(proc.reviewedDate, null)) return null;
  const sourceText =
    (field ? proc.fields?.[field]?.sourceRef : '') ||
    Object.values(proc.fields || {})
      .map((f) => f?.sourceRef || '')
      .find((s) => /https:\/\//i.test(s)) ||
    '';
  const urlMatch = sourceText.match(/https:\/\/[^\s)>,;]+/i);
  if (urlMatch && urlMatch[0]) {
    const rawUrl = urlMatch[0];
    if (/^https:\/\/dichvucong\.gov\.vn\/?$/i.test(rawUrl) && proc.officialPortalCode) {
      return {
        url: `https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=${encodeURIComponent(proc.officialPortalCode)}`,
        reviewedDate: proc.reviewedDate,
      };
    }
    return { url: rawUrl, reviewedDate: proc.reviewedDate };
  }
  if (proc.officialPortalCode) {
    return {
      url: `https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=${encodeURIComponent(proc.officialPortalCode)}`,
      reviewedDate: proc.reviewedDate,
    };
  }
  return null;
}

/**
 * Matrix (i): Removes trailing "Thủ tục liên quan..." list block unless CLARIFY candidate list.
 */
export function stripTrailingRelatedProceduresBlock(text: string, isClarifyCandidates = false): string {
  if (!text || isClarifyCandidates) return text;
  return text
    .replace(/\n{1,3}(?:Các\s+)?[Tt]hủ\s*tục\s*liên\s*quan\s*:[\s\S]*$/m, '')
    .trim();
}

/**
 * Matrix (i): Strips a stray leading bullet ("- ", "• ", "* ") on collapsed direct-answer paragraphs
 * without touching multi-item structured lists that start on line 2+.
 */
export function stripStrayLeadingBullet(text: string): string {
  if (!text) return '';
  return text.replace(/^(?:[•\-*]|\u2022)\s+/, '').trim();
}

/**
 * Matrix (a): Keeps compact core answer to at most 5 non-empty lines, returning overflow for details.
 */
export function capCoreSummaryToFiveLines(text: string): { core: string; overflow: string | null } {
  if (!text) return { core: '', overflow: null };
  const lines = text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 5) {
    return { core: lines.join('\n'), overflow: null };
  }
  return {
    core: lines.slice(0, 5).join('\n'),
    overflow: lines.slice(5).join('\n'),
  };
}

function isInterrogativeSentence(sentence: string): boolean {
  const s = sentence.trim();
  if (!s) return false;
  if (/[?？]["'”’)\]]*\s*$/.test(s)) return true;
  const noAcc = stripVietnameseAccents(s);
  return /^(?:ban dang|ban can|ban muon|ban mat|ban co|ban thuoc|cho minh hoi|co phai|giay to nao|thu tuc nao)/.test(
    noAcc
  );
}

/**
 * Matrix (g): Enforces <= 1 question mark per turn and forbids asking questions on two consecutive turns.
 * Removes interrogative sentences and replaces them with helpful declarative next-step guidance
 * instead of merely swapping '?' to '.'.
 */
export function enforceSingleQuestionGuard(
  text: string,
  previousBotAskedQuestion?: boolean,
  isSafetyOrEmergency = false,
  hasConfirmedContextSlot = false
): string {
  if (!text || isSafetyOrEmergency) return text;

  const trimmed = text.trim();
  const qMarks = trimmed.match(/[?？]/g) || [];
  const mustSuppressQuestion = Boolean(previousBotAskedQuestion) || hasConfirmedContextSlot;

  const fallbackHelpfulAction =
    'Bạn có thể chọn trực tiếp trường hợp tương ứng ở các nút bên dưới hoặc mở Xem chi tiết để đối chiếu giấy tờ và điều kiện áp dụng.';

  if (mustSuppressQuestion && qMarks.length > 0) {
    const blocks = trimmed.split(/\n+/);
    const keptLines: string[] = [];
    for (const block of blocks) {
      const sentences = block
        .split(/(?<=[.!?？])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const declarative = sentences.filter((s) => !isInterrogativeSentence(s));
      if (declarative.length > 0) {
        keptLines.push(declarative.join(' '));
      }
    }
    const base = keptLines.join('\n').trim();
    if (!base) return fallbackHelpfulAction;
    if (base.length < 40 || !base.includes('bên dưới')) {
      return `${base}\n${fallbackHelpfulAction}`.trim();
    }
    return base;
  }

  if (qMarks.length <= 1) {
    return trimmed;
  }

  const blocks = trimmed.split(/\n+/);
  let lastQuestion = '';
  const keptDeclarative: string[] = [];
  for (const block of blocks) {
    const sentences = block
      .split(/(?<=[.!?？])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const lineKept: string[] = [];
    for (const s of sentences) {
      if (isInterrogativeSentence(s)) {
        lastQuestion = s;
      } else {
        lineKept.push(s);
      }
    }
    if (lineKept.length > 0) {
      keptDeclarative.push(lineKept.join(' '));
    }
  }

  const combined = [...keptDeclarative, lastQuestion].filter(Boolean).join(' ').trim();
  return combined || trimmed;
}
