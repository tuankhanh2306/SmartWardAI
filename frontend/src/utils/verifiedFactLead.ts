/**
 * Verified Facts Lead Formatter (M2-03 + FIX-01 Hardened Field-Level Grounding) for Web & Mobile:
 *   - Runs strictly post-decision on grounded ANSWER turns (never alters RAG routing, retrieval, or safety/HITL).
 *   - Enforces field-level evidence:
 *       1) Prefers structured `display.verifiedFacts[field]` when `verified === true`, `sourceCode` non-blank,
 *          `procedureCode` matches, and `wardScope` (if present) matches active ward. If `display.verifiedFacts`
 *          is present and says unverified/wrong-ward, ALWAYS renders "chưa xác minh" (never scrapes free prose!).
 *       2) For legacy/offline payloads without `display.verifiedFacts`, requires a citation of matching
 *          `procedureCode`, non-blank `chunkCode`, matching ward (if present), AND content/excerpt evidence
 *          supporting the key tokens/numbers of the extracted field. Rejects ungrounded numbers (e.g. fake 999.000đ)
 *          or UBND inference when procedure agency belongs to Công an / VNeID / VPĐKĐĐ / Bộ Ngoại giao.
 *   - Never attaches unrelated citations to free-generated prose; ungrounded values display as "chưa xác minh".
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 */

import {
  isSafetyBlockedReply,
  stripVietnameseAccents,
  type BotReplyContextSignal,
  type ChatRequestedFact,
  type ContextTurnResolution,
  type PostDecisionPresentation,
  type PostDecisionSectionId,
} from './chatContextFrame';

export type VerifiedFactFieldKey = 'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION';

const FACT_LABELS: Record<VerifiedFactFieldKey, string> = {
  FEE: 'Lệ phí',
  TIME: 'Thời hạn giải quyết',
  DOCUMENTS: 'Thành phần hồ sơ',
  LOCATION: 'Nơi tiếp nhận & giải quyết',
};

const SECTION_IDS: Record<VerifiedFactFieldKey, PostDecisionSectionId> = {
  DOCUMENTS: 2,
  FEE: 3,
  TIME: 3,
  LOCATION: 4,
};

export const VERIFIED_LEGAL_DISCLAIMER =
  '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';

const VERIFIED_OPENING_PARAGRAPHS = new Set<string>([
  'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.',
  'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.',
  'Dưới đây là các thông tin đã được đối chiếu cho nội dung bạn quan tâm.',
  'Mình gửi bạn phần thông tin tổng hợp từ nguồn đã xác minh bên dưới nhé.',
  'Mình đã kiểm tra các mục liên quan và trình bày ngắn gọn ngay sau đây.',
]);

const VERIFIED_CLOSING_PARAGRAPHS = new Set<string>([
  'Nếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ.',
  'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.',
  'Bạn có thể đối chiếu thêm các căn cứ kèm theo bên dưới nếu cần kiểm tra chi tiết hơn.',
  'Nếu còn điểm nào chưa rõ về cách tra cứu, bạn cứ hỏi tiếp để mình hỗ trợ ạ.',
  'Chúc bạn chuẩn bị thông tin thuận lợi; cần hỏi thêm mục nào bạn cứ nhắn nhé.',
]);

interface SplitVerifiedFramingBlocks {
  opening: string | null;
  factualBody: string;
  closing: string | null;
  disclaimer: string | null;
}

/**
 * Separates verified framing paragraphs (opening / closing) and the exact canonical disclaimer
 * from the factual body so fact contradiction sanitization runs ONLY on `factualBody` and never
 * strips verified framing or `LEGAL_DISCLAIMER` (e.g. closing/disclaimer containing "hồ sơ" on DOCUMENTS).
 * Does NOT fabricate missing framing or shield modified/fake closing or disclaimer lines.
 */
function splitVerifiedFramingBlocks(text: string): SplitVerifiedFramingBlocks {
  let remaining = text.replace(/\r\n/g, '\n').trim();
  let disclaimer: string | null = null;
  let closing: string | null = null;
  let opening: string | null = null;

  if (remaining === VERIFIED_LEGAL_DISCLAIMER) {
    disclaimer = VERIFIED_LEGAL_DISCLAIMER;
    remaining = '';
  } else if (remaining.endsWith(`\n${VERIFIED_LEGAL_DISCLAIMER}`)) {
    const idx = remaining.length - VERIFIED_LEGAL_DISCLAIMER.length;
    remaining = remaining.slice(0, idx).replace(/\n+$/, '');
    disclaimer = VERIFIED_LEGAL_DISCLAIMER;
  }

  if (remaining) {
    const lastBreak = remaining.lastIndexOf('\n\n');
    const lastParagraph = (lastBreak >= 0 ? remaining.slice(lastBreak + 2) : remaining).trim();
    if (VERIFIED_CLOSING_PARAGRAPHS.has(lastParagraph)) {
      closing = lastParagraph;
      remaining = lastBreak >= 0 ? remaining.slice(0, lastBreak).trim() : '';
    }
  }

  if (remaining) {
    const firstBreak = remaining.indexOf('\n\n');
    const firstParagraph = (firstBreak >= 0 ? remaining.slice(0, firstBreak) : remaining).trim();
    if (VERIFIED_OPENING_PARAGRAPHS.has(firstParagraph)) {
      opening = firstParagraph;
      remaining = firstBreak >= 0 ? remaining.slice(firstBreak + 2).trim() : '';
    }
  }

  return {
    opening,
    factualBody: remaining,
    closing,
    disclaimer,
  };
}

export interface StructuredVerifiedFieldFact {
  value?: string | null;
  sourceCode?: string | null;
  sourceCodes?: string[] | null;
  sourceTitle?: string | null;
  verified?: boolean;
  procedureCode?: string | null;
  wardScope?: string | null;
}

export interface ExtendedCitationSignal {
  chunkCode?: string | null;
  chunkType?: string | null;
  procedureCode?: string | null;
  procedureName?: string | null;
  legalReference?: string | null;
  title?: string | null;
  content?: string | null;
  excerpt?: string | null;
  wardCode?: string | null;
}

export interface ExtendedBotReplySignal extends BotReplyContextSignal {
  answer?: string;
  activeWardCode?: string | null;
  citations?: ExtendedCitationSignal[];
  display?: BotReplyContextSignal['display'] & {
    displayText?: string;
    verifiedProcedureCode?: string | null;
    hitlRecordStatus?: string;
    fallbackUsed?: boolean;
    verifiedFacts?: Record<string, StructuredVerifiedFieldFact>;
    renderMode?: string;
  };
}

function normalizeUnverifiedValue(raw?: string | null): string {
  if (!raw) return 'chưa xác minh';
  const cleaned = raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[[A-Za-z0-9_\-]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'chưa xác minh';
  const lower = cleaned.toLowerCase();
  if (
    lower === 'n/a' ||
    lower === 'null' ||
    lower.includes('chưa xác minh') ||
    lower.includes('chưa có thông tin') ||
    lower.includes('chưa có dữ liệu') ||
    /^theo quy định(?:\s+(?:hiện hành|của pháp luật|pháp luật))?\.?$/i.test(cleaned)
  ) {
    return 'chưa xác minh';
  }
  return cleaned;
}

export function stripMixedProcedureBullets(text: string, primaryCode: string | null): string {
  if (!primaryCode) return text;
  const target = primaryCode.trim().toUpperCase();
  const lines = text.split('\n');
  const filtered = lines.filter((line) => {
    const codes = line.match(/\bTTHC-[A-Z0-9-]+\b/gi) || [];
    if (codes.length === 0) return true;
    // Keep line ONLY when EVERY procedure code mentioned on that line belongs to primaryCode.
    return codes.every((c) => c.toUpperCase() === target);
  });
  return filtered.join('\n').trim();
}

function extractFieldValueFromGroundedText(text: string, field: VerifiedFactFieldKey): string {
  const normalizedLines = text.split(/\r?\n/);

  if (field === 'FEE') {
    for (const line of normalizedLines) {
      const m = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:\s*(.+)$/i
      );
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'TIME') {
    for (const line of normalizedLines) {
      const m = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:\s*(.+)$/i
      );
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'DOCUMENTS') {
    for (const line of normalizedLines) {
      const inline = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị)(?:\*\*)?\s*:\s*(.+)$/i
      );
      if (inline && !/^2\.\s*THÀNH PHẦN HỒ SƠ/i.test(line.trim())) {
        return normalizeUnverifiedValue(inline[1]);
      }
    }
    const secStart = normalizedLines.findIndex((l) => /^2\.\s*THÀNH PHẦN HỒ SƠ/i.test(l.trim()));
    if (secStart >= 0) {
      const collected: string[] = [];
      const sameLineRest = normalizedLines[secStart].replace(/^2\.\s*THÀNH PHẦN HỒ SƠ[^:]*:\s*/i, '').trim();
      if (sameLineRest) collected.push(sameLineRest);
      for (let i = secStart + 1; i < normalizedLines.length; i++) {
        const cur = normalizedLines[i].trim();
        if (/^[3-5]\.\s+/.test(cur)) break;
        if (cur && !cur.startsWith('*Lưu ý:') && !cur.startsWith('Lưu ý:')) {
          collected.push(cur.replace(/^[•\-*]\s*/, ''));
        }
      }
      return normalizeUnverifiedValue(collected.join('; '));
    }
    return 'chưa xác minh';
  }

  // LOCATION
  for (const line of normalizedLines) {
    const inline = line.match(
      /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Địa điểm nộp)(?:\*\*)?\s*:\s*(.+)$/i
    );
    if (inline && !/^4\.\s*NƠI TIẾP NHẬN/i.test(line.trim())) {
      return normalizeUnverifiedValue(inline[1]);
    }
  }
  const locStart = normalizedLines.findIndex((l) => /^4\.\s*NƠI TIẾP NHẬN/i.test(l.trim()));
  if (locStart >= 0) {
    const collected: string[] = [];
    const sameLineRest = normalizedLines[locStart].replace(/^4\.\s*NƠI TIẾP NHẬN[^:]*:\s*/i, '').trim();
    if (sameLineRest) collected.push(sameLineRest);
    for (let i = locStart + 1; i < normalizedLines.length; i++) {
      const cur = normalizedLines[i].trim();
      if (/^5\.\s+/.test(cur)) break;
      if (cur && !cur.startsWith('*Lưu ý:') && !cur.startsWith('Lưu ý:')) {
        collected.push(cur.replace(/^[•\-*]\s*/, ''));
      }
    }
    return normalizeUnverifiedValue(collected.join('; '));
  }
  return 'chưa xác minh';
}

const KNOWN_LOCALITY_TOKENS: Array<{ codePrefix: string; names: string[] }> = [
  { codePrefix: 'AG_P_RACHGIA', names: ['rach gia'] },
  { codePrefix: 'AG_P_LONGXUYEN', names: ['long xuyen'] },
  { codePrefix: 'AG_P_CHAUDOC', names: ['chau doc'] },
  { codePrefix: 'AG_P_HATIEN', names: ['ha tien'] },
  { codePrefix: 'AG_P_TANCHAU', names: ['tan chau'] },
  { codePrefix: 'AG_DK_KIENHAI', names: ['kien hai'] },
  { codePrefix: 'AG_DK_PHUQUOC', names: ['phu quoc'] },
  { codePrefix: 'AG_DK_THOCHAU', names: ['tho chau'] },
  { codePrefix: 'TP_HCM', names: ['tp ho chi minh', 'thanh pho ho chi minh', 'sai gon'] },
];

function extractProvinceCode(code?: string | null): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  const prefixed = upper.match(/^([A-Z]{2,4})_(?:(?:P|X|DK)_|PROVINCE\b)/);
  if (prefixed) return prefixed[1];
  const wardPrefixed = upper.match(/^WARD-([A-Z]{2,4})-\d+/);
  if (wardPrefixed) return wardPrefixed[1];
  const provScoped = upper.match(/^PROVINCIAL:([A-Z0-9_-]+)$/);
  if (provScoped) return provScoped[1];
  if (upper.startsWith('TP_HCM') || upper.startsWith('HCM')) return 'HCM';
  return null;
}

function isWardScopeCompatible(wardScope?: string | null, activeWardCode?: string | null): boolean {
  if (!wardScope) return true;
  const scopeNorm = wardScope.trim().toUpperCase();
  if (!scopeNorm) return true;
  if (scopeNorm === 'NATIONAL' || scopeNorm === 'POLICE') {
    return true;
  }
  // Reject bare 'PROVINCIAL' without explicit province identifier
  if (scopeNorm === 'PROVINCIAL') {
    return false;
  }
  if (!activeWardCode) return true;
  const activeNorm = activeWardCode.trim().toUpperCase();
  if (scopeNorm.startsWith('PROVINCIAL:') || scopeNorm.endsWith('_PROVINCE')) {
    const scopeProv = extractProvinceCode(scopeNorm);
    const activeProv = extractProvinceCode(activeNorm);
    return Boolean(scopeProv && activeProv && scopeProv === activeProv);
  }
  return scopeNorm === activeNorm;
}

function isCitationTextLocalityCompatible(text: string, activeWardCode?: string | null): boolean {
  if (!activeWardCode || !text) return true;
  const activeNorm = activeWardCode.trim().toUpperCase();
  const textNoAcc = stripVietnameseAccents(text);
  for (const loc of KNOWN_LOCALITY_TOKENS) {
    if (loc.names.some((name) => new RegExp(`\\b${name}\\b`).test(textNoAcc))) {
      // If text explicitly names a concrete ward/locality, it must match activeWardCode when activeWardCode names one
      const activeLoc = KNOWN_LOCALITY_TOKENS.find((k) => activeNorm === k.codePrefix);
      if (activeLoc && activeLoc.codePrefix !== loc.codePrefix) {
        return false;
      }
      const activeProv = extractProvinceCode(activeNorm);
      const locProv = extractProvinceCode(loc.codePrefix);
      if (activeProv && locProv && activeProv !== locProv) {
        return false;
      }
    }
  }
  return true;
}

function formatCitationLabel(c: ExtendedCitationSignal): string {
  const code = (c.chunkCode || '').trim();
  const labelPart = (c.title || c.legalReference || c.procedureName || '').trim();
  if (code && labelPart) return `${labelPart} [${code}]`;
  return code || labelPart;
}

function extractFeeClauseFromCitation(rawContent: string): string | null {
  const lines = rawContent
    .split(/\r?\n|(?<=[.;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const feeParts: string[] = [];
  for (const line of lines) {
    const noAcc = stripVietnameseAccents(line);
    const hasFee = /(le phi|\bphi\b|mien le phi|mien phi|dong\b|vnd\b|\b0d\b)/.test(noAcc);
    const isPureTime =
      /(thoi han|thoi gian giai quyet|ngay lam viec|\b\d+\s*(?:ngay|thang|nam|gio)\b)/.test(noAcc) && !hasFee;
    if (hasFee && !isPureTime) {
      const cleaned = line
        .replace(/^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:\s*/i, '')
        .trim();
      const val = normalizeUnverifiedValue(cleaned);
      if (val !== 'chưa xác minh') feeParts.push(val);
    }
  }
  return feeParts.length > 0 ? Array.from(new Set(feeParts)).join('; ') : null;
}

function extractTimeClauseFromCitation(rawContent: string): string | null {
  const lines = rawContent
    .split(/\r?\n|(?<=[.;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const timeParts: string[] = [];
  for (const line of lines) {
    const noAcc = stripVietnameseAccents(line);
    const hasTime =
      /(thoi han|thoi gian giai quyet|ngay lam viec|trong ngay|\b\d+\s*(?:ngay|thang|nam|gio|tuan)\b|khi can xac minh)/.test(
        noAcc
      );
    const isPureFee = /(le phi|mien le phi|dong\b|vnd\b|\b0d\b)/.test(noAcc) && !hasTime;
    if (hasTime && !isPureFee) {
      const cleaned = line
        .replace(
          /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:\s*/i,
          ''
        )
        .trim();
      const val = normalizeUnverifiedValue(cleaned);
      if (val !== 'chưa xác minh') timeParts.push(val);
    }
  }
  return timeParts.length > 0 ? Array.from(new Set(timeParts)).join('; ') : null;
}

function extractLocationClauseFromCitation(rawContent: string): string | null {
  const noAccAll = stripVietnameseAccents(rawContent);
  const hasReceivingCue =
    /(noi nop|noi tiep nhan|dia diem nop|bo phan mot cua|ttpvhcc|trung tam phuc vu hanh chinh cong|cong dvc|thuc hien tai|co quan tiep nhan|co quan thuc hien)/.test(
      noAccAll
    );
  const isAuthorityOnly =
    /(tham quyen quyet dinh|co quan quyet dinh|chu tich ubnd.*quyet dinh|giam doc.*quyet dinh)/.test(noAccAll) &&
    !hasReceivingCue;
  if (isAuthorityOnly) return null;

  const lines = rawContent
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const locParts: string[] = [];
  for (const line of lines) {
    const noAcc = stripVietnameseAccents(line);
    if (
      /(noi nop|noi tiep nhan|co quan thuc hien|co quan tiep nhan|dia diem nop|thuc hien tai|ubnd|uy ban|cong an|mot cua|ttpvhcc|vpdkdd|bo ngoai giao|cong dvc)/.test(
        noAcc
      )
    ) {
      const cleaned = line
        .replace(
          /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Cơ quan thực hiện|Cơ quan tiếp nhận|Địa điểm nộp|Thực hiện tại)(?:\*\*)?\s*:\s*/i,
          ''
        )
        .trim();
      const val = normalizeUnverifiedValue(cleaned);
      if (val !== 'chưa xác minh') locParts.push(val);
    }
  }
  return locParts.length > 0 ? Array.from(new Set(locParts)).join('; ') : null;
}

function extractDocumentsClauseFromCitation(c: ExtendedCitationSignal): string | null {
  const rawContent = (c.content || c.excerpt || '').trim();
  if (!rawContent) return null;
  const chunkType = (c.chunkType || '').toUpperCase();
  const contentNoAcc = stripVietnameseAccents(rawContent);
  const isExplicitDocChunk = ['REQUIRED_DOCUMENTS', 'DOCUMENTS', 'COMPONENTS', 'CONDITIONS'].includes(chunkType);
  const hasDocCue =
    isExplicitDocChunk || /(thanh phan ho so|ho so|giay to|to khai|chung sinh|cccd|vneid|ban sao|ban chinh|giay xac nhan)/.test(contentNoAcc);
  if (!hasDocCue) return null;

  const lines = rawContent
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const docParts: string[] = [];
  for (const line of lines) {
    const noAcc = stripVietnameseAccents(line);
    const isPureOtherField =
      /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:le phi|thoi han|thoi gian|noi nop|noi tiep nhan|co quan thuc hien)\s*:/i.test(
        noAcc
      );
    if (isPureOtherField) continue;
    if (
      isExplicitDocChunk ||
      /(thanh phan ho so|ho so|giay to|to khai|chung sinh|cccd|vneid|ban sao|ban chinh|giay xac nhan)/.test(noAcc)
    ) {
      const cleaned = line
        .replace(
          /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị|Hồ sơ)(?:\*\*)?\s*:\s*/i,
          ''
        )
        .replace(/^[-•*]\s*/, '')
        .trim();
      const val = normalizeUnverifiedValue(cleaned);
      if (val !== 'chưa xác minh') docParts.push(val);
    }
  }
  return docParts.length > 0 ? docParts.join('; ') : null;
}

function isExternalAgencyText(text: string): boolean {
  const noAcc = stripVietnameseAccents(text);
  const hasExternal = /(cong an|bo ngoai giao|van phong dang ky dat dai|vpdkdd|so tu phap)/.test(noAcc);
  const mentionsUbnd = /(ubnd|uy ban nhan dan|trung tam phuc vu hanh chinh cong|bo phan mot cua)/.test(noAcc);
  return hasExternal && !mentionsUbnd;
}

function extractExactNumericTokens(text: string): string[] {
  const withoutCodes = text.replace(/\bTTHC-[A-Z0-9-]+\b/gi, ' ').replace(/\b\d{1,4}\/\d{4}\/[A-ZĐ-]+\b/gi, ' ');
  return (withoutCodes.match(/(?<!\d)\d+(?:[.,]\d+)?(?!\d)/g) || []).map((n) => n.replace(/[.,]/g, ''));
}

function extractTimePairs(text: string): Array<{ num: string; unit: string }> {
  const noAcc = stripVietnameseAccents(text);
  const pairs: Array<{ num: string; unit: string }> = [];
  const re = /(?<!\d)(\d+)\s*(ngay lam viec|ngay|thang|nam|gio|tuan)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(noAcc)) !== null) {
    pairs.push({ num: String(Number(m[1])), unit: m[2] });
  }
  if (/trong ngay/.test(noAcc)) {
    pairs.push({ num: '0', unit: 'trong ngay' });
  }
  return pairs;
}

function extractDocEntityTokens(text: string): string[] {
  const noAcc = stripVietnameseAccents(text);
  const stopWords = new Set([
    'thanh', 'phan', 'ho', 'so', 'giay', 'to', 'can', 'chuan', 'bi', 'nop', 'kem', 'theo', 'ban', 'chinh',
    'sao', 'va', 'hoac', 'cua', 'nguoi', 'yeu', 'cau', 'trong', 'truong', 'hop', 'quy', 'dinh', 'hien', 'hanh',
  ]);
  const phrases: string[] = [];
  const knownDocs = [
    'giay khai sinh', 'giay chung sinh', 'to khai', 'ho chieu', 'cccd', 'can cuoc cong dan', 'the can cuoc',
    'vneid', 'so ho khau', 'giay xac nhan', 'giay chung nhan ket hon', 'trich luc', 'hop dong', 'giay uy quyen',
    'so do', 'giay chung nhan quyen su dung dat',
  ];
  for (const kd of knownDocs) {
    if (noAcc.includes(kd)) phrases.push(kd);
  }
  if (phrases.length > 0) return phrases;
  return noAcc
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
}

function isEligibleFactField(fact: ChatRequestedFact): fact is VerifiedFactFieldKey {
  return fact === 'FEE' || fact === 'TIME' || fact === 'DOCUMENTS' || fact === 'LOCATION';
}

function lineContradictsVerifiedFact(
  line: string,
  field: VerifiedFactFieldKey,
  finalValue: string
): boolean {
  const noAccLine = stripVietnameseAccents(line);
  if (!noAccLine) return false;
  // Never strip section headers alone or statutory legal basis references without field claims
  if (/^\d+\.\s+[A-ZĐ\s&]+:$/i.test(line.trim())) return false;

  const isUnverified = finalValue === 'chưa xác minh';
  const finalNoAcc = stripVietnameseAccents(finalValue);

  if (field === 'FEE') {
    const hasFeeCue = /(le phi|muc thu|\bphi\b|mien le phi|mien phi|\b\d+(?:[.,]\d+)?\s*(?:dong|d|vnd)\b)/.test(noAccLine);
    if (!hasFeeCue) return false;
    if (isUnverified) return true;
    const lineNums = extractExactNumericTokens(line);
    const verifiedNums = extractExactNumericTokens(finalValue);
    if (lineNums.some((n) => !verifiedNums.includes(n))) return true;
    if (/(mien le phi|mien phi)/.test(noAccLine) && !/(mien le phi|mien phi|\b0d\b|\b0 dong\b)/.test(finalNoAcc)) return true;
    if (lineNums.length === 0 && verifiedNums.length > 0 && /le phi|muc thu/.test(noAccLine)) return true;
    return false;
  }

  if (field === 'TIME') {
    const hasTimeCue = /(thoi han|thoi gian|tra ket qua|giai quyet.*\b\d+\s*(?:ngay|thang|nam|gio)|trong ngay)/.test(noAccLine);
    if (!hasTimeCue) return false;
    if (isUnverified) return true;
    const linePairs = extractTimePairs(line);
    const verifiedPairs = extractTimePairs(finalValue);
    if (linePairs.length > 0) {
      return linePairs.some(
        (lp) => !verifiedPairs.some((vp) => vp.num === lp.num && (vp.unit === lp.unit || vp.unit.startsWith(lp.unit) || lp.unit.startsWith(vp.unit)))
      );
    }
    return false;
  }

  if (field === 'LOCATION') {
    const hasLocCue = /(noi tiep nhan|noi nop|dia diem nop|nop tai|thuc hien tai|bo phan mot cua|ttpvhcc|ubnd|cong an|vpdkdd)/.test(noAccLine);
    if (!hasLocCue) return false;
    if (isUnverified) return true;
    if (isExternalAgencyText(finalValue) && !isExternalAgencyText(line) && /(ubnd|uy ban)/.test(noAccLine)) {
      return true;
    }
    for (const loc of KNOWN_LOCALITY_TOKENS) {
      const lineHasLoc = loc.names.some((name) => new RegExp(`\\b${name}\\b`).test(noAccLine));
      const verifiedHasLoc = loc.names.some((name) => new RegExp(`\\b${name}\\b`).test(finalNoAcc));
      if (lineHasLoc && !verifiedHasLoc) {
        return true;
      }
    }
    return false;
  }

  // DOCUMENTS
  const hasDocCue = /(thanh phan ho so|ho so|giay to|can nop|mang theo|giay khai sinh|ho chieu|cccd|to khai|chung sinh|so ho khau)/.test(noAccLine);
  if (!hasDocCue) return false;
  if (isUnverified) return true;
  const lineDocs = extractDocEntityTokens(line);
  const verifiedDocs = extractDocEntityTokens(finalValue);
  if (lineDocs.some((d) => !verifiedDocs.some((vd) => vd.includes(d) || d.includes(vd)) && !finalNoAcc.includes(d))) {
    return true;
  }
  return false;
}

function sanitizeBodyAgainstVerifiedFact(
  body: string,
  field: VerifiedFactFieldKey,
  finalValue: string
): string {
  const headerRe: Record<VerifiedFactFieldKey, RegExp> = {
    DOCUMENTS: /^2\.\s*THÀNH PHẦN HỒ SƠ/i,
    FEE: /^3\.\s*THỜI HẠN GIẢI QUYẾT\s*&\s*LỆ PHÍ/i,
    TIME: /^3\.\s*THỜI HẠN GIẢI QUYẾT\s*&\s*LỆ PHÍ/i,
    LOCATION: /^4\.\s*NƠI TIẾP NHẬN/i,
  };
  const labelRe: Record<VerifiedFactFieldKey, RegExp> = {
    FEE: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:)\s*.+$/i,
    TIME: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:)\s*.+$/i,
    DOCUMENTS: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị|Hồ sơ)(?:\*\*)?\s*:)\s*.+$/i,
    LOCATION: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Địa điểm nộp)(?:\*\*)?\s*:)\s*.+$/i,
  };

  const lines = body.split(/\r?\n/);
  const result: string[] = [];
  let inMatchedSectionBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^[1-5]\.\s+/.test(trimmed)) {
      inMatchedSectionBlock = headerRe[field].test(trimmed);
      if (labelRe[field].test(line)) {
        if (finalValue === 'chưa xác minh') {
          const m = line.match(labelRe[field]);
          if (m) {
            result.push(`${m[1]} chưa xác minh (chưa có căn cứ trực tiếp trong nguồn đối chiếu)`);
          }
        }
        continue;
      }
      result.push(line);
      continue;
    }

    if (labelRe[field].test(line) || lineContradictsVerifiedFact(line, field, finalValue) || (inMatchedSectionBlock && field === 'LOCATION' && finalValue === 'chưa xác minh')) {
      if (finalValue === 'chưa xác minh') {
        const m = line.match(labelRe[field]);
        if (m) {
          result.push(`${m[1]} chưa xác minh (chưa có căn cứ trực tiếp trong nguồn đối chiếu)`);
        }
      }
      continue;
    }

    result.push(line);
  }

  return result.join('\n').trim();
}

export function resolveVerifiedFactLead(
  resolution: ContextTurnResolution,
  reply?: ExtendedBotReplySignal | null
): (PostDecisionPresentation & { factVerified: boolean }) | null {
  if (!reply || isSafetyBlockedReply(reply)) {
    return null;
  }

  const rawDecision = reply.display?.rawDecision;
  if (
    reply.abstained ||
    reply.needsClarification ||
    rawDecision === 'ABSTAIN' ||
    rawDecision === 'CLARIFY' ||
    rawDecision === 'HITL' ||
    reply.display?.fallbackUsed
  ) {
    return null;
  }

  const fact = resolution.nextFrame.requestedFact;
  if (!isEligibleFactField(fact)) {
    return null;
  }

  const sourceText = (reply.display?.displayText || reply.answer || '').trim();
  if (!sourceText) {
    return null;
  }

  const primaryCode =
    reply.display?.verifiedProcedureCode ||
    reply.resolvedProcedureCode ||
    resolution.nextFrame.documentInFocus?.procedureCode ||
    reply.citations?.[0]?.procedureCode ||
    null;

  const cleanSourceText = stripMixedProcedureBullets(sourceText, primaryCode);
  const framing = splitVerifiedFramingBlocks(cleanSourceText);
  const factualSourceText = framing.factualBody;
  const label = FACT_LABELS[fact];
  const procTag = primaryCode ? ` (${primaryCode})` : '';

  let finalValue = 'chưa xác minh';
  let sourceSummary = 'chưa xác minh';

  const structuredMap = reply.display?.verifiedFacts;
  if (structuredMap && typeof structuredMap === 'object' && fact in structuredMap) {
    // Path 1: Structured backend VerifiedAnswerFacts contract — require non-blank procedureCode + compatible wardScope.
    const entry = structuredMap[fact];
    const hasEntryProcCode = Boolean(entry?.procedureCode && entry.procedureCode.trim().length > 0);
    const codeMatches =
      hasEntryProcCode &&
      (!primaryCode || entry!.procedureCode!.trim().toUpperCase() === primaryCode.trim().toUpperCase());
    const wardMatches = isWardScopeCompatible(entry?.wardScope, reply.activeWardCode);
    const sourceCodeList = Array.isArray(entry?.sourceCodes)
      ? entry!.sourceCodes.map((s) => (s || '').trim()).filter(Boolean)
      : entry?.sourceCode
        ? entry.sourceCode
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const hasSourceCode = sourceCodeList.length > 0;
    const normalizedVal = normalizeUnverifiedValue(entry?.value);
    if (entry?.verified === true && codeMatches && wardMatches && hasSourceCode && normalizedVal !== 'chưa xác minh') {
      finalValue = normalizedVal;
      const srcTitle = (entry.sourceTitle || '').trim();
      const formattedCodes = Array.from(new Set(sourceCodeList)).map((c) => `[${c}]`).join('; ');
      sourceSummary = srcTitle ? `${srcTitle} ${formattedCodes}` : formattedCodes;
    }
  } else {
    // Path 2: Legacy/Offline citation grounding — extract canonical value directly from citation content.
    const matchingCitations = (reply.citations || []).filter((c) => {
      if (!c || !c.chunkCode || !c.chunkCode.trim()) return false;
      if (!c.procedureCode || !c.procedureCode.trim()) return false;
      if (primaryCode && c.procedureCode.trim().toUpperCase() !== primaryCode.trim().toUpperCase()) {
        return false;
      }
      if (!isWardScopeCompatible(c.wardCode, reply.activeWardCode)) {
        return false;
      }
      const citText = `${c.title || ''} ${c.content || ''} ${c.excerpt || ''}`;
      if (!isCitationTextLocalityCompatible(citText, reply.activeWardCode)) {
        return false;
      }
      return true;
    });

    const candidateBodyVal = extractFieldValueFromGroundedText(factualSourceText, fact);
    if (candidateBodyVal !== 'chưa xác minh') {
      if (fact === 'DOCUMENTS') {
        const docEntries: Array<{ value: string; citation: ExtendedCitationSignal }> = [];
        for (const c of matchingCitations) {
          const extracted = extractDocumentsClauseFromCitation(c);
          if (extracted) {
            docEntries.push({ value: extracted, citation: c });
          }
        }
        if (docEntries.length > 0) {
          finalValue = Array.from(new Set(docEntries.map((e) => e.value))).join('; ');
          const sourceList = docEntries
            .map((e) => formatCitationLabel(e.citation))
            .filter(Boolean)
            .filter((v, i, arr) => arr.indexOf(v) === i);
          sourceSummary = sourceList.length > 0 ? sourceList.join('; ') : 'chưa xác minh';
        }
      } else {
        for (const c of matchingCitations) {
          const rawCit = (c.content || c.excerpt || '').trim();
          if (!rawCit) continue;
          let extractedFromCit: string | null = null;
          if (fact === 'FEE') extractedFromCit = extractFeeClauseFromCitation(rawCit);
          else if (fact === 'TIME') extractedFromCit = extractTimeClauseFromCitation(rawCit);
          else if (fact === 'LOCATION') extractedFromCit = extractLocationClauseFromCitation(rawCit);

          if (extractedFromCit) {
            // Reject location only when answer asserts UBND against external Police/VPĐKĐĐ authority
            if (
              fact === 'LOCATION' &&
              isExternalAgencyText(extractedFromCit) &&
              !isExternalAgencyText(candidateBodyVal)
            ) {
              finalValue = 'chưa xác minh';
              sourceSummary = 'chưa xác minh';
              break;
            }
            finalValue = extractedFromCit;
            sourceSummary = formatCitationLabel(c) || 'chưa xác minh';
            break;
          }
        }
      }
    }
  }

  const strippedLead = factualSourceText
    .replace(new RegExp(`^(?:\\*\\*)?${label}(?:\\s*\\([^)]*\\))?(?:\\*\\*)?\\s*:\\s*[^\\n]+\\n*`, 'i'), '')
    .trim();

  const sanitizedFactualBody = sanitizeBodyAgainstVerifiedFact(strippedLead, fact, finalValue);
  const reassembledBody = [framing.opening, sanitizedFactualBody, framing.closing, framing.disclaimer]
    .filter((block): block is string => Boolean(block && block.length > 0))
    .join('\n\n');

  const leadBlock =
    `**${label}${procTag}:** ${finalValue}\n` +
    `• **Nguồn đối chiếu:** ${sourceSummary}`;

  const canonicalText = reassembledBody ? `${leadBlock}\n\n${reassembledBody}` : leadBlock;

  return {
    displayTextOverride: canonicalText,
    preferredSectionId: SECTION_IDS[fact],
    scenarioMatched: false,
    factLeadApplied: true,
    verifiedFactField: fact,
    factVerified: finalValue !== 'chưa xác minh',
  };
}
