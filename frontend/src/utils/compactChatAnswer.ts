/**
 * Shared Compact Direct Answer Builder (T06) for Web & Mobile.
 * Builds structured { summary, essentialConditions, details, sourceRefs, actions,
 * pendingQuestion, ttsShortText, ttsFullText, copyText } from DirectAnswerResolution.
 * Guarantees:
 *  - <= 220 chars & <= 2 sentences for >= 90% single-fact queries (fact first).
 *  - Blocked/unverified/conflicting/wrong-ward/unapproved facts NEVER leak into
 *    summary, details ("Xem chi tiết"), copyText, ttsShortText, or ttsFullText
 *    under ANY of the 4 flag combinations.
 *  - Never truncates mid-string with '...' when a verified fact carries an exception/condition.
 *  - No raw markdown asterisks, chunk codes, or S_max/theta internals in user speech/text.
 */

import {
  stripVietnameseAccents,
  type ChatPendingQuestion,
  type VerifiedFactFieldKey,
} from './chatContextTypes';
import {
  analyzeFeeValueSafety,
  buildBirthFeeUnverifiedMessage,
  formatVietnameseChannelTime,
  type DirectAnswerResolution,
  type FactProvenance,
  type ResolvedFieldFact,
} from './directAnswerResolver';
import {
  buildClarifyAnswerFirst,
  buildFrustrationWaitGuide,
  buildNoContextGuide,
  capCoreSummaryToFiveLines,
  enforceSingleQuestionGuard,
  isWardScopeCompatible,
  POPULAR_CITIZEN_SUGGESTIONS,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from './answerFirstDisplay';
import { PUBLIC_CATALOG_FACTS } from './publicCatalogFacts';
import { isSourceInventoryProcedure } from './sourceVerifiedFacts';

export interface CompactAnswerSourceRef {
  label: string;
  kind: FactProvenance | 'SCENARIO_LEGAL_BASIS' | 'OFFICIAL_POINTER' | 'OFFLINE_CATALOG';
}

export interface CompactAnswerAction {
  id:
    | 'open-details'
    | 'open-full-docs'
    | 'open-my-dossiers'
    | 'open-one-stop-office'
    | 'check-official-source'
    | 'switch-procedure';
  label: string;
  url?: string;
}

export interface MultiFieldSummaryLine {
  field: VerifiedFactFieldKey;
  label: string;
  text: string;
  verified: boolean;
  provenance: FactProvenance;
}

export interface CompactChatAnswer {
  isCompactMode: boolean;
  isPublicCatalogCard: boolean;
  rawDecision: string;
  mode: DirectAnswerResolution['mode'];
  procedureCode: string | null;
  procedureName: string | null;
  procedureKnown: boolean;
  suppressGuessedProcedure?: boolean;
  sourceReviewedFacts?: boolean;
  unreviewedProcedureReference?: boolean;
  hideProcedureNameQuestion: boolean;
  clarifyHeader: string | null;
  summary: string;
  essentialConditions: string[];
  multiFieldLines?: MultiFieldSummaryLine[];
  details: string | null;
  detailsButtonLabel: string | null;
  documentsTruncatedInSummary: boolean;
  sourceRefs: CompactAnswerSourceRef[];
  actions: CompactAnswerAction[];
  pendingQuestion: ChatPendingQuestion;
  suggestions: string[];
  ttsShortText: string;
  ttsFullText: string;
  copyText: string;
  blockedFields: VerifiedFactFieldKey[];
  isOfflineLocalCatalog: boolean;
  offlineCatalogDate: string | null;
  provenance: FactProvenance | 'SAFETY_OR_SCENARIO' | 'LEGACY';
}

const FIELD_DISPLAY_LABELS: Record<VerifiedFactFieldKey, string> = {
  FEE: 'Lệ phí',
  TIME: 'Thời hạn',
  DOCUMENTS: 'Giấy tờ cần mang',
  LOCATION: 'Nơi nộp',
};

export function cleanPlainCitizenText(text: string): string {
  if (!text) return '';
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\[[A-Za-z0-9_\-]+\]/g, '')
    .replace(/\b[A-Z]{2,5}-(?:[A-Z0-9]+-)*\d+(?:_V\d+_[A-Z_]+|_LEGAL_BASIS|_OVERVIEW|_CONDITIONS|_PROCESS_STEP|_TIME_FEE|_CHUNK_\d+)\b/gi, '')
    .replace(/_V\d+_[A-Z_]+\b/g, '')
    .replace(/\((?:0\.\d+\s*[≤<=]\s*)?S_max[^)]*\)/gi, '')
    .replace(/\((?:θ|theta)\s*[=<>≤≥][^)]*\)/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2')
    .replace(/[ \t]+([.,;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getShortProcedureLabel(resolution: DirectAnswerResolution): string {
  if (resolution.procedureCode === 'TTHC-HT-01') return 'đăng ký khai sinh';
  if (resolution.procedureCode === 'TTHC-HT-04') return 'cấp bản sao trích lục hộ tịch';
  if (resolution.procedureCode === 'TTHC-HT-02') return 'đăng ký kết hôn';
  if (resolution.procedureCode === 'TTHC-HT-13') return 'đăng ký khai tử';
  if (resolution.procedureName) {
    return resolution.procedureName
      .replace(/^Thủ tục\s+/i, '')
      .replace(/^\[[^\]]+\]\s*/g, '')
      .trim()
      .toLowerCase();
  }
  return 'thủ tục này';
}

function buildUnverifiedHonestLine(
  field: VerifiedFactFieldKey,
  resolution: DirectAnswerResolution,
  resolvedField?: ResolvedFieldFact
): string {
  if (resolvedField?.unverifiedNote && !/\bverified\s*=\s*true\b/i.test(resolvedField.unverifiedNote)) {
    return resolvedField.unverifiedNote;
  }
  const procLabel = getShortProcedureLabel(resolution);
  const wardLabel = resolution.activeWardName || 'phường bạn';
  if (resolution.procedureCode === 'TTHC-HT-01' && field === 'FEE') {
    return buildBirthFeeUnverifiedMessage(wardLabel);
  }
  return `Mình chưa xác minh được ${FIELD_DISPLAY_LABELS[field].toLowerCase()} của thủ tục ${procLabel} tại ${wardLabel} từ nguồn đã duyệt.`;
}

export function sanitizeDetailsAgainstBlockedFields(
  rawDetails: string,
  blockedFields: VerifiedFactFieldKey[],
  verifiedFields: ResolvedFieldFact[]
): string | null {
  if (!rawDetails || !rawDetails.trim()) return null;
  const cleaned = cleanPlainCitizenText(rawDetails);
  if (blockedFields.length === 0) return cleaned;

  const blockedSet = new Set(blockedFields);
  const verifiedSet = new Set(verifiedFields.filter((f) => f.verified).map((f) => f.field));

  const lines = cleaned.split('\n');
  const out: string[] = [];
  let skippingSectionField: VerifiedFactFieldKey | null = null;

  for (const line of lines) {
    const t = line.trim();
    const tNoAcc = stripVietnameseAccents(t);

    if (/^[1-5]\.\s+/.test(t)) {
      skippingSectionField = null;
      if (/^2\.\s*thanh phan ho so/.test(tNoAcc) && blockedSet.has('DOCUMENTS')) {
        skippingSectionField = 'DOCUMENTS';
        out.push('2. THÀNH PHẦN HỒ SƠ:\n• Mục thành phần hồ sơ chưa được xác minh từ nguồn đã duyệt nên tạm ẩn khỏi chi tiết.');
        continue;
      }
      if (/^4\.\s*noi tiep nhan/.test(tNoAcc) && blockedSet.has('LOCATION')) {
        skippingSectionField = 'LOCATION';
        out.push('4. NƠI TIẾP NHẬN:\n• Mục nơi tiếp nhận chưa được xác minh từ nguồn đã duyệt nên tạm ẩn khỏi chi tiết.');
        continue;
      }
    }

    if (skippingSectionField) {
      if (!t || /^[•\-]/.test(t) || !/^[1-5]\.\s+/.test(t)) {
        continue;
      }
    }

    if (
      blockedSet.has('FEE') &&
      !verifiedSet.has('FEE') &&
      /(?:le phi|muc thu|chi phi|\bphi\b)\s*[:\-]|mien\s*(?:le\s*)?phi|[0-9]{1,3}(?:[.,][0-9]{3})*\s*(?:dong|vnd)|[0-9]+\s*d\b/i.test(tNoAcc)
    ) {
      out.push('• Lệ phí: Chưa xác minh được từ nguồn đã duyệt.');
      continue;
    }
    if (
      blockedSet.has('TIME') &&
      !verifiedSet.has('TIME') &&
      /(?:thoi han|thoi gian)\s*(?:giai quyet)?\s*[:\-]/i.test(tNoAcc)
    ) {
      out.push('• Thời hạn giải quyết: Chưa xác minh được từ nguồn đã duyệt.');
      continue;
    }
    if (
      blockedSet.has('LOCATION') &&
      !verifiedSet.has('LOCATION') &&
      /(?:noi tiep nhan|noi nop|dia diem nop)\s*[:\-]/i.test(tNoAcc)
    ) {
      out.push('• Nơi nộp: Chưa xác minh được từ nguồn đã duyệt.');
      continue;
    }
    if (
      blockedSet.has('DOCUMENTS') &&
      !verifiedSet.has('DOCUMENTS') &&
      /(?:thanh phan ho so|giay to can)\s*[:\-]/i.test(tNoAcc)
    ) {
      out.push('• Thành phần hồ sơ: Chưa xác minh được từ nguồn đã duyệt.');
      continue;
    }

    out.push(line);
  }

  const joined = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return joined || null;
}

function hasBalancedParens(text: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function summarizeDocumentsValue(rawDocs: string): { summaryValue: string; truncated: boolean; itemCount: number } {
  const parts = rawDocs
    .split(/[;\n]+/)
    .map((p) => p.replace(/^[•\-*\d.]+\s*/, '').trim())
    .filter(Boolean);
  if (parts.length <= 2 && rawDocs.length <= 165) {
    return { summaryValue: parts.join('; '), truncated: false, itemCount: parts.length };
  }
  const suffix = ` (mở Xem đủ hồ sơ để xem đủ ${parts.length} mục).`;
  const budget = 215 - 'Giấy tờ chính: '.length - suffix.length;
  const wholeItems: string[] = [];
  let used = 0;
  for (const p of parts) {
    if (wholeItems.length >= 2) break;
    const sepLen = wholeItems.length > 0 ? 2 : 0;
    if (hasBalancedParens(p) && used + sepLen + p.length <= budget) {
      wholeItems.push(p);
      used += sepLen + p.length;
    } else {
      break;
    }
  }
  if (wholeItems.length > 0) {
    return {
      summaryValue: `${wholeItems.join('; ')}${suffix}`,
      truncated: true,
      itemCount: parts.length,
    };
  }
  return {
    summaryValue: `${parts.length} mục giấy tờ theo quy định (mở Xem đủ hồ sơ để xem danh sách đầy đủ).`,
    truncated: true,
    itemCount: parts.length,
  };
}

/**
 * Splits a long verified value (>220 chars) strictly at complete whole-clause boundaries
 * with balanced parentheses — ZERO character-budget slicing — and places legal exceptions
 * (such as "trừ diện miễn.") in `essentialConditions`.
 */
function splitLongValuePreservingExceptions(
  fullSentence: string,
  conditions: string[],
  options?: { hasDetailsPanel?: boolean }
): { shortSummary: string; updatedConditions: string[] } {
  const updatedConditions = [...conditions];
  const withDot = /[.!?]$/.test(fullSentence.trim()) ? fullSentence.trim() : `${fullSentence.trim()}.`;

  if (withDot.length <= 220) {
    return { shortSummary: withDot, updatedConditions };
  }

  // Extract explicit exception or conditional clause near the end first
  const excMatch = withDot.match(
    /(?:,\s*|\s+)(trừ\s+[^.!?]+|ngoại\s+trừ\s+[^.!?]+|trừ\s+trường\s+hợp\s+[^.!?]+|miễn\s+cho\s+[^.!?]+|nếu\s+[^.!?]+)[.!?]?$/i
  );
  if (excMatch && excMatch[1]) {
    const exceptionClause = excMatch[1].trim();
    const excWithDot = /[.!?]$/.test(exceptionClause)
      ? `Điều kiện áp dụng: ${exceptionClause}`
      : `Điều kiện áp dụng: ${exceptionClause}.`;
    if (!updatedConditions.some((c) => c.includes(exceptionClause))) {
      updatedConditions.unshift(excWithDot);
    }
  }

  // Find candidate whole-clause boundaries <= 219 chars (never slice mid-phrase or mid-parentheses)
  const candidateIndices: number[] = [];
  const parenStart = withDot.indexOf(' (');
  if (parenStart >= 30 && parenStart <= 219 && hasBalancedParens(withDot.slice(0, parenStart))) {
    candidateIndices.push(parenStart);
  }
  const sentenceRe = /[.!?]\s+(?=[A-ZĐÀ-Ỹ0-9])/g;
  let sm: RegExpExecArray | null;
  while ((sm = sentenceRe.exec(withDot)) !== null) {
    const idx = sm.index + 1;
    if (idx >= 30 && idx <= 219 && hasBalancedParens(withDot.slice(0, idx))) {
      candidateIndices.push(idx);
    }
  }
  const semiRe = /;\s+/g;
  let sem: RegExpExecArray | null;
  while ((sem = semiRe.exec(withDot)) !== null) {
    const idx = sem.index;
    if (idx >= 30 && idx <= 219 && hasBalancedParens(withDot.slice(0, idx))) {
      candidateIndices.push(idx);
    }
  }

  if (candidateIndices.length === 0) {
    // No safe whole-clause boundary <= 220 chars: keep unabridged instead of cutting mid-word
    return { shortSummary: withDot, updatedConditions };
  }

  const splitIdx = Math.max(...candidateIndices);
  let head = withDot.slice(0, splitIdx).trim();
  head = /[.!?]$/.test(head) ? head : `${head}.`;

  // When a details panel ("Xem chi tiết") is already rendered, keep descriptive non-exception tails in details
  // rather than duplicating 200+ char agency breakdowns into essentialConditions.
  const hasLegalCondition =
    Boolean(excMatch) ||
    /(?:\btrừ\b|ngoại trừ|đúng hạn|quá hạn|trong 60 ngày|sau 15 giờ|trước 01\/01\/2016)/i.test(withDot);
  if (splitIdx < withDot.length && updatedConditions.length === 0 && (!options?.hasDetailsPanel || hasLegalCondition)) {
    const remainder = withDot
      .slice(splitIdx)
      .replace(/^[\s.,;\-—]+/, '')
      .trim();
    if (remainder && remainder !== '.') {
      updatedConditions.push(/[.!?]$/.test(remainder) ? remainder : `${remainder}.`);
    }
  }

  return {
    shortSummary: head,
    updatedConditions,
  };
}

function formatSingleVerifiedSummary(
  resolution: DirectAnswerResolution,
  fieldRes: ResolvedFieldFact
): { summary: string; conditions: string[]; truncatedDocs: boolean } {
  const conditions: string[] = [];
  if (fieldRes.essentialCondition) {
    conditions.push(fieldRes.essentialCondition);
  }

  // ONLY render the free-when-timely phrasing if the fee value is genuinely an explicit free rule,
  // NEVER if it carries a non-zero monetary fee like "Đúng hạn: 123.000 đồng"!
  if (resolution.procedureCode === 'TTHC-HT-01' && fieldRes.field === 'FEE' && fieldRes.value) {
    const safety = analyzeFeeValueSafety(fieldRes.value);
    if (safety.isExplicitFree && safety.hasPositiveTimely) {
      const s =
        'Nếu bạn đăng ký khai sinh lần đầu và đúng hạn (trong 60 ngày) thì được miễn lệ phí. ' +
        (fieldRes.unverifiedNote || 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.');
      return {
        summary: s,
        conditions,
        truncatedDocs: false,
      };
    }
  }

  if (fieldRes.field === 'DOCUMENTS' && fieldRes.value) {
    const docSummary = summarizeDocumentsValue(fieldRes.value);
    const line = `Giấy tờ chính: ${docSummary.summaryValue}`;
    const split = splitLongValuePreservingExceptions(line, conditions, { hasDetailsPanel: true });
    return {
      summary: split.shortSummary,
      conditions: split.updatedConditions,
      truncatedDocs: docSummary.truncated,
    };
  }

  const label =
    fieldRes.field === 'FEE'
      ? 'Lệ phí'
      : fieldRes.field === 'TIME'
        ? 'Thời hạn giải quyết'
        : 'Nơi tiếp nhận';
  const rawVal = cleanPlainCitizenText(fieldRes.value || '');
  const base = rawVal.toLowerCase().startsWith(label.toLowerCase()) ? rawVal : `${label} là ${rawVal}`;
  const withDot = /[.!?]$/.test(base) ? base : `${base}.`;

  if (fieldRes.essentialCondition && withDot.length + 1 + fieldRes.essentialCondition.length <= 215) {
    return {
      summary: `${withDot} ${fieldRes.essentialCondition}`,
      conditions: [],
      truncatedDocs: false,
    };
  }

  const split = splitLongValuePreservingExceptions(withDot, conditions, {
    hasDetailsPanel: Boolean(resolution.rawAnswerText?.trim() || withDot.length > 220),
  });
  return {
    summary: split.shortSummary,
    conditions: split.updatedConditions,
    truncatedDocs: false,
  };
}

function buildDefaultClarifyHeader(resolution: DirectAnswerResolution): string {
  if (resolution.parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS') {
    return 'Bạn đang hỏi thủ tục nào trong các thủ tục vừa nêu vậy?';
  }
  const firstFact = resolution.requestedFields[0];
  if (firstFact === 'FEE') return 'Bạn đang hỏi phí làm giấy gì vậy?';
  if (firstFact === 'TIME') return 'Bạn đang hỏi thời hạn giải quyết của giấy gì vậy?';
  if (firstFact === 'LOCATION') return 'Bạn đang hỏi nơi nộp của thủ tục nào vậy?';
  if (firstFact === 'DOCUMENTS') return 'Bạn đang hỏi giấy tờ cần chuẩn bị cho thủ tục nào vậy?';
  return 'Bạn đang cần hỏi thủ tục hành chính nào vậy?';
}

function buildContextlessClarifyQuestion(resolution: DirectAnswerResolution): string {
  if (resolution.parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS') {
    return 'Bạn muốn hỏi thủ tục nào trong các thủ tục vừa nêu?';
  }
  const fields = resolution.requestedFields;
  if (fields.length === 1) {
    const f = fields[0];
    if (f === 'FEE') {
      return resolution.parsedIntent.qNoAccent.includes('lam giay')
        ? 'Bạn đang hỏi phí làm giấy gì vậy?'
        : 'Bạn muốn hỏi lệ phí của thủ tục nào?';
    }
    if (f === 'TIME') return 'Bạn muốn hỏi thời hạn của thủ tục nào?';
    if (f === 'DOCUMENTS') return 'Bạn muốn hỏi hồ sơ, giấy tờ của thủ tục nào?';
    if (f === 'LOCATION') return 'Bạn muốn hỏi nơi nộp của thủ tục nào?';
  }
  return 'Bạn muốn hỏi thông tin đó của thủ tục nào?';
}

function isGenericOverviewEcho(s: string): boolean {
  const trimmed = s.trim();
  return (
    /^(?:Mình hiểu bạn hỏi về|Mình gửi bạn thông tin|Dưới đây là|Hướng dẫn thực hiện thủ tục .* căn cứ quy định pháp luật hiện hành|[1-5]\.|TÓM TẮT|THÀNH PHẦN HỒ SƠ|THỜI HẠN GIẢI QUYẾT|NƠI TIẾP NHẬN|LỆ PHÍ|CĂN CỨ PHÁP LÝ|Lưu ý)/i.test(
      trimmed
    ) || trimmed.endsWith(':')
  );
}

function extractCompactOverviewSections(rawClean: string): {
  summaryLines: string[];
  docItems: string[];
  timeLines: string[];
  placeLines: string[];
  legalLines: string[];
} {
  const summaryLines: string[] = [];
  const docItems: string[] = [];
  const timeLines: string[] = [];
  const placeLines: string[] = [];
  const legalLines: string[] = [];

  let section: 'NONE' | 'SUMMARY' | 'DOCS' | 'TIME' | 'FEE' | 'PLACE' | 'LEGAL' = 'NONE';
  const lines = rawClean.split('\n');
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const noAcc = stripVietnameseAccents(trimmed);

    const headerMatch = noAcc.match(/^(?:[1-5]\.\s*)?([^:]{3,60}):\s*(.*)$/);
    if (headerMatch) {
      const head = headerMatch[1].trim();
      const tailOrig = trimmed.replace(/^[^:]{3,60}:\s*/, '').trim();
      if (/tom tat thu tuc|tom tat/.test(head)) {
        section = 'SUMMARY';
        if (tailOrig && !isGenericOverviewEcho(tailOrig)) summaryLines.push(tailOrig);
        continue;
      }
      if (/thanh phan ho so|giay to can chuan bi|ho so can/.test(head)) {
        section = 'DOCS';
        if (tailOrig) docItems.push(tailOrig.replace(/^(?:[•\-*]|\d+\.)\s*/, '').trim());
        continue;
      }
      if (/thoi han giai quyet|thoi gian giai quyet/.test(head)) {
        section = 'TIME';
        if (tailOrig) timeLines.push(tailOrig);
        continue;
      }
      if (/^(?:le phi|muc phi|phi)/.test(head) && !/thoi han/.test(head)) {
        section = 'FEE';
        continue;
      }
      if (/noi tiep nhan|co quan tiep nhan|dia diem nop|bo phan tiep nhan/.test(head)) {
        section = 'PLACE';
        if (tailOrig) placeLines.push(tailOrig);
        continue;
      }
      if (/can cu phap ly|luu y/.test(head)) {
        section = 'LEGAL';
        if (tailOrig && !/^thong tin huong dan tren/i.test(stripVietnameseAccents(tailOrig))) {
          legalLines.push(tailOrig);
        }
        continue;
      }
    }

    const cleanItem = trimmed.replace(/^(?:[•\-*]|\u2022)\s*/, '').replace(/^\d+\.\s*/, '').trim();
    if (!cleanItem) continue;
    const cleanItemNoAcc = stripVietnameseAccents(cleanItem);

    if (section === 'DOCS') {
      if (!/^(?:le phi|thoi han|can cu|luu y)\b/.test(cleanItemNoAcc)) {
        docItems.push(cleanItem);
      }
    } else if (section === 'TIME') {
      if (/^thoi han(?:\s+giai quyet)?\s*:/.test(cleanItemNoAcc)) {
        timeLines.push(cleanItem.replace(/^Thời hạn(?:\s+giai quyết)?\s*:\s*/i, '').trim());
      } else if (!/^(?:le phi|muc phi)\b/.test(cleanItemNoAcc) && /ngay|gio|lam viec/.test(cleanItemNoAcc)) {
        timeLines.push(cleanItem);
      }
    } else if (section === 'PLACE') {
      placeLines.push(cleanItem);
    } else if (section === 'SUMMARY') {
      if (!isGenericOverviewEcho(cleanItem)) summaryLines.push(cleanItem);
    } else if (section === 'LEGAL') {
      if (!/^thong tin huong dan/i.test(cleanItemNoAcc)) legalLines.push(cleanItem);
    } else {
      if (/^noi tiep nhan\s*:/i.test(cleanItemNoAcc)) {
        placeLines.push(cleanItem.replace(/^Nơi tiếp nhận\s*:\s*/i, '').trim());
      } else if (/^thoi han/i.test(cleanItemNoAcc) && !/muc phi/i.test(cleanItemNoAcc)) {
        timeLines.push(cleanItem.replace(/^Thời hạn(?:\s+giai quyết)?\s*:\s*/i, '').trim());
      } else if (!isGenericOverviewEcho(cleanItem)) {
        summaryLines.push(cleanItem);
      }
    }
  }

  return { summaryLines, docItems, timeLines, placeLines, legalLines };
}

function buildCompactOverviewSummary(resolution: DirectAnswerResolution): {
  summary: string;
  conditions: string[];
} {
  const procLabel = getShortProcedureLabel(resolution);
  const rawClean = cleanPlainCitizenText(stripTrailingRelatedProceduresBlock(resolution.rawAnswerText, false));
  const wardLabel = resolution.activeWardName || 'địa bàn';
  if (!rawClean) {
    return {
      summary: `Để làm ${procLabel}, bạn mở Xem chi tiết để xem hồ sơ cần chuẩn bị, điều kiện và nơi nộp tại ${wardLabel}.`,
      conditions: [],
    };
  }

  const isRiskyUnverifiedBirthFeeSentence = (s: string) =>
    resolution.procedureCode === 'TTHC-HT-01' &&
    /lệ phí|miễn phí|0đ/i.test(s) &&
    !/đúng hạn|60 ngày/i.test(s);

  const sections = extractCompactOverviewSections(rawClean);
  const cleanDocs = sections.docItems
    .map((d) => d.replace(/\s*\([^)]*\)/g, '').replace(/[.]+$/, '').trim())
    .filter((d) => d.length >= 6 && hasBalancedParens(d));

  // Extract concise place compatible with ward scope
  let placeLine = '';
  for (const rawPlace of sections.placeLines) {
    const candidate = rawPlace
      .replace(/\s*\((?:NĐ|Số|Đường)[^)]*\)/gi, '')
      .replace(/[.]+$/, '')
      .trim();
    if (candidate && isWardScopeCompatible(resolution.activeWardScope, null, wardLabel, candidate)) {
      const firstClause = candidate.split(/[.;]\s+/)[0]?.trim() || candidate;
      if (firstClause.length <= 125 && hasBalancedParens(firstClause)) {
        placeLine = firstClause;
        break;
      }
    }
  }

  // Extract concise formatted time (never mixing unverified birth fee)
  let timeLine = '';
  for (const rawTime of sections.timeLines) {
    if (isRiskyUnverifiedBirthFeeSentence(rawTime)) continue;
    const stripped = rawTime
      .replace(/\s*Mức phí\/lệ phí\s*:.*$/i, '')
      .replace(/^Thời hạn(?:\s+giải quyết)?\s*:\s*/i, '')
      .replace(/[.]+$/, '')
      .trim();
    if (!stripped) continue;
    const formatted = formatVietnameseChannelTime(stripped);
    if (formatted.length <= 125 && hasBalancedParens(formatted)) {
      timeLine = formatted;
      break;
    }
  }

  // Extract important grounded conditions not already stated in top line
  const conditions: string[] = [];
  const rawNoAcc = stripVietnameseAccents(rawClean);
  if (resolution.resolution.nextFrame.confirmedFacts.timely60d && !/qua han/.test(rawNoAcc)) {
    conditions.push('Trường hợp đúng hạn theo quy định; mở Xem chi tiết để đối chiếu căn cứ áp dụng.');
  } else if (resolution.resolution.nextFrame.confirmedFacts.overdue) {
    conditions.push('Trường hợp quá hạn: cần kiểm tra thêm điều kiện xác minh và mức thu áp dụng (nếu có).');
  }
  const conditionSentence = rawClean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[•\-*\d.]+\s*/, '').trim())
    .find((s) =>
      /(?:sau 15 giờ|từ 30 ngày trở lên|trong thời hạn 15 ngày|cả hai bên|nếu cần xác minh|đối chiếu bản chính)/i.test(s) &&
      s.length <= 155 &&
      hasBalancedParens(s) &&
      !isRiskyUnverifiedBirthFeeSentence(s)
    );
  if (conditionSentence && conditions.length < 2) {
    conditions.push(/[.!?]$/.test(conditionSentence) ? conditionSentence : `${conditionSentence}.`);
  }

  // Action-first summary: when documents exist, lead immediately with what citizen needs to prepare
  if (cleanDocs.length > 0) {
    const pickedDocs: string[] = [];
    for (const d of cleanDocs) {
      if (pickedDocs.length >= 2) break;
      const candidateJoined = [...pickedDocs, d].join('; ');
      if (pickedDocs.length === 0 || candidateJoined.length <= 125) {
        pickedDocs.push(d);
      }
    }
    const remaining = cleanDocs.length - pickedDocs.length;
    const leadLine = `Để làm ${procLabel}, bạn cần chuẩn bị: ${pickedDocs.join('; ')}${remaining > 0 ? ` (cùng ${remaining} giấy tờ khác trong Xem chi tiết)` : ''}.`;
    const outLines = [leadLine];
    if (placeLine) outLines.push(`• Nơi nộp: ${placeLine}.`);
    if (timeLine && outLines.length < 3) outLines.push(`• Thời hạn giải quyết: ${timeLine}.`);
    const filteredConditions = conditions.filter(
      (c) => !outLines.some((l) => l.includes(c.replace(/[.]+$/, '')))
    );
    return {
      summary: outLines.join('\n'),
      conditions: filteredConditions.slice(0, 2),
    };
  }

  const sentences = rawClean
    .replace(/^[1-5]\.\s*[^:\n]+:\s*/gm, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/)
    .map((s) => s.replace(/^[•\-*]\s*/, '').trim())
    .filter(
      (s) =>
        s.length > 14 &&
        !isGenericOverviewEcho(s) &&
        !isRiskyUnverifiedBirthFeeSentence(s) &&
        !/^(?:Cơ quan tiếp nhận|Bộ phận Tiếp nhận|Nơi tiếp nhận)\s*:/i.test(s)
    );

  const informative = sentences.find((s) => s.length <= 205 && hasBalancedParens(s));
  if (informative) {
    return {
      summary: /[.!?]$/.test(informative) ? informative : `${informative}.`,
      conditions: conditions.slice(0, 2),
    };
  }

  return {
    summary: `Để làm ${procLabel}, bạn mở Xem chi tiết để xem hồ sơ cần chuẩn bị, điều kiện và nơi nộp tại ${wardLabel}.`,
    conditions: conditions.slice(0, 2),
  };
}

// Summarize an existing scenario only after its conditions and safety checks have run.
// Keep the complete explanation and the original legal references together in details.
function scenarioLead(r: DirectAnswerResolution): string | undefined {
  const facts = r.resolution.nextFrame.confirmedFacts;
  switch (r.pendingQuestion) {
    case 'LOST_PAPER_KIND':
      return 'Mất giấy khai sinh chưa chắc phải đăng ký lại. Bạn mất bản chính, bản sao, giấy chứng sinh hay chưa từng đăng ký khai sinh?';
    case 'CERTIFICATION_DOC_STATE':
      if (facts.certificationDocState === 'PHOTOCOPY_OR_PHOTO_ONLY') {
        return 'Chỉ có bản photo thì chưa đủ nếu cơ quan không có nguồn hợp lệ để đối chiếu. Bạn có bản chính hoặc giấy tờ đã tích hợp trên VNeID không?';
      }
      break;
    case 'RESIDENCY_LOCATION_RELATION':
      if (facts.residencyPurpose === 'REGISTER_TEMP_RESIDENCE_30D_PLUS') {
        return 'Bạn cần đăng ký tạm trú khi ở chỗ ở hợp pháp từ 30 ngày trở lên ngoài xã/phường thường trú. Chỗ trọ có cùng xã/phường với nơi bạn thường trú không?';
      }
      break;
    case 'RESIDENCY_DOC_PURPOSE':
      return 'Cần phân biệt xác nhận thông tin cư trú (Mẫu CT07), đăng ký tạm trú (CT01, ở ngoài xã từ 30 ngày) và thông báo lưu trú (dưới 30 ngày). Bạn thuộc trường hợp nào?';
    case 'EXTRACT_EVENT_OR_RECORD_STATUS':
      if (!facts.extractEventKind) {
        return 'Để cấp bản sao, cơ quan hộ tịch cần tra được thông tin trong sổ hoặc cơ sở dữ liệu. Bạn cần bản sao khai sinh, kết hôn hay khai tử?';
      }
      break;
  }
}

function summarizeScenarioTextCompact(cleanText: string, resolution: DirectAnswerResolution): { summary: string; compacted: boolean } {
  const lead = scenarioLead(resolution);
  if (lead) return { summary: lead, compacted: true };
  const paragraphs = cleanText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const lastQuestionRaw =
    [...paragraphs].reverse().find((p) => /\?\s*$/.test(p)) || '';
  let questionSentence = '';
  if (lastQuestionRaw) {
    const qNorm = lastQuestionRaw.replace(/\s+/g, ' ').trim();
    // Only consider full question sentences (uppercase start after true sentence break), never cut mid-word
    const qSentences = qNorm.split(/(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/);
    const trailingQ = qSentences[qSentences.length - 1]?.trim() || qNorm;
    const strippedLead = trailingQ
      .replace(
        /^(?:Cho mình hỏi(?: một thông tin)?|Để (?:mình )?hướng dẫn đúng(?: bước tiếp theo| hơn)?|Bạn cho mình biết(?: thêm)?|Vui lòng cho biết)\s*[:,-]?\s*/i,
        ''
      )
      .trim();
    const candidateQ = strippedLead
      ? strippedLead.charAt(0).toUpperCase() + strippedLead.slice(1)
      : trailingQ;
    if (candidateQ && candidateQ.endsWith('?') && hasBalancedParens(candidateQ)) {
      questionSentence = candidateQ;
    } else if (hasBalancedParens(qNorm)) {
      questionSentence = qNorm;
    }
  }

  // Extract ONLY a whole complete lead sentence (zero character slicing, skip list headers ending in ':')
  const bodyParagraphs = paragraphs.filter((p) => p !== lastQuestionRaw);
  const firstParagraphLines = (bodyParagraphs[0] || '')
    .split('\n')
    .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);
  const cleanedIntro = (firstParagraphLines[0] || '')
    .replace(/\s*\([^)]*(?:TTHC-|DVCQG|\d+\.\d{5,})[^)]*\)/gi, '')
    .replace(/\b[A-Z]{2,5}-(?:[A-Z0-9]+-)*\d+\b/g, '')
    .replace(/`+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let leadSentence = '';
  if (cleanedIntro) {
    const sentences = cleanedIntro.split(/(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/);
    const firstWhole = sentences[0]?.trim() || '';
    if (
      firstWhole.length >= 20 &&
      hasBalancedParens(firstWhole) &&
      /[.!?]$/.test(firstWhole) &&
      !/^Để\s+/i.test(firstWhole)
    ) {
      leadSentence = firstWhole;
    }
  }

  if (leadSentence && questionSentence && leadSentence.length + 1 + questionSentence.length <= 220) {
    return { summary: `${leadSentence} ${questionSentence}`, compacted: true };
  }
  if (questionSentence && questionSentence.length <= 220) {
    return { summary: questionSentence, compacted: true };
  }
  if (!questionSentence && leadSentence && leadSentence.length <= 220) {
    return { summary: leadSentence, compacted: true };
  }

  // For declarative HOW_TO scenarios (pendingQuestion === null), compact into 1-2 complete sentences/bullets
  // keeping full conditions & legal references in details ("Xem đủ hướng dẫn").
  if (!resolution.pendingQuestion) {
    const cleanPara = (p: string) =>
      p
        .replace(/\s*\([^)]*(?:TTHC-|DVCQG|mã công bố|hiệu lực|\d+\.\d{5,}|Điều\s+\d+)[^)]*\)/gi, '')
        .replace(/\b[A-Z]{2,5}-(?:[A-Z0-9]+-)*\d+\b/g, '')
        .replace(/`+/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const firstClean = cleanPara(firstParagraphLines[0] || '');
    const firstSentence = firstClean.split(/(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/)[0]?.trim() || '';
    const actionBullet = paragraphs
      .slice(1)
      .flatMap((p) => p.split('\n'))
      .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
      .find((l) =>
        /^(?:Điều kiện & hồ sơ|Hồ sơ|Cần chuẩn bị|Cách thực hiện|Cơ chế xử lý|Bước\s*\d+|1\.\s*Nộp hồ sơ)/i.test(l)
      );
    const cleanActionBullet = actionBullet ? cleanPara(actionBullet) : '';
    const firstActionSentence = cleanActionBullet.split(/(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/)[0]?.trim() || '';

    if (firstSentence && hasBalancedParens(firstSentence) && /[.!?]$/.test(firstSentence) && firstSentence.length <= 290) {
      if (
        firstActionSentence &&
        hasBalancedParens(firstActionSentence) &&
        /[.!?]$/.test(firstActionSentence) &&
        firstSentence.length + firstActionSentence.length + 3 <= 390
      ) {
        return { summary: `${firstSentence}\n• ${firstActionSentence}`, compacted: true };
      }
      return { summary: firstSentence, compacted: true };
    }
    if (firstActionSentence && hasBalancedParens(firstActionSentence) && /[.!?]$/.test(firstActionSentence) && firstActionSentence.length <= 260) {
      return { summary: firstActionSentence, compacted: true };
    }
  }

  // Safe fallback: preserve complete unabridged scenario text rather than risking a truncated fragment
  return { summary: cleanText, compacted: false };
}

export const UNVERIFIED_SYSTEM_REFERENCE_LABEL =
  'Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức.';

function appendUnreviewedReferenceLabel(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return `(${UNVERIFIED_SYSTEM_REFERENCE_LABEL})`;
  if (trimmed.includes(UNVERIFIED_SYSTEM_REFERENCE_LABEL)) return trimmed;
  return `${trimmed}\n\n(${UNVERIFIED_SYSTEM_REFERENCE_LABEL})`;
}

function isUnreviewedProcedureAnswer(resolution: DirectAnswerResolution): boolean {
  return Boolean(
    resolution.procedureCode &&
      !isSourceInventoryProcedure(resolution.procedureCode) &&
      resolution.rawDecision === 'ANSWER' &&
      !resolution.sourceReviewedFacts
  );
}

export function buildCompactChatAnswer(resolution: DirectAnswerResolution): CompactChatAnswer {
  const { flags, rawDecision, mode, blockedFields, resolvedFields } = resolution;

  if (resolution.sourceReviewedFacts) {
    const PENDING_REF_LABEL = UNVERIFIED_SYSTEM_REFERENCE_LABEL;
    const extraRefDetails: string[] = [];
    const lines = resolvedFields.map((fact) => {
      const source = fact.officialSource;
      let text: string;
      if (source) {
        text = `${fact.value}. ${source.condition} Theo ${source.reference}, chưa có cán bộ xác nhận, bạn nên hỏi lại bộ phận Một cửa.`;
      } else if (fact.verified) {
        text = `${fact.value}. Theo ${fact.sourceRef}.`;
      } else if (fact.pendingKind === 'UNVERIFIED_REFERENCE' && fact.referenceText) {
        const cleanRef = cleanPlainCitizenText(fact.referenceText);
        if (fact.field === 'DOCUMENTS' && cleanRef.length > 260 && (flags.compactDirectAnswerEnabled || mode === 'OVERVIEW_COMPACT')) {
          const docSummary = summarizeDocumentsValue(cleanRef);
          text = `${docSummary.summaryValue} (${PENDING_REF_LABEL})`;
          extraRefDetails.push(`${FIELD_DISPLAY_LABELS[fact.field]}:\n${cleanRef}\n(${PENDING_REF_LABEL})`);
        } else if (flags.compactDirectAnswerEnabled && cleanRef.length + PENDING_REF_LABEL.length + 3 > 220) {
          const split = splitLongValuePreservingExceptions(cleanRef, [], { hasDetailsPanel: true });
          const shortHead =
            split.shortSummary.length + PENDING_REF_LABEL.length + 3 <= 220
              ? split.shortSummary
              : (cleanRef.split(' (')[0]?.trim().replace(/[.]+$/, '') || split.shortSummary) + '.';
          text = `${shortHead} (${PENDING_REF_LABEL})`;
          extraRefDetails.push(`${FIELD_DISPLAY_LABELS[fact.field]}:\n${cleanRef}\n(${PENDING_REF_LABEL})`);
        } else {
          text = `${cleanRef} (${PENDING_REF_LABEL})`;
          if (cleanRef.length > 260) {
            extraRefDetails.push(`${FIELD_DISPLAY_LABELS[fact.field]}:\n${cleanRef}\n(${PENDING_REF_LABEL})`);
          }
        }
      } else {
        text = buildUnverifiedHonestLine(fact.field, resolution, fact);
      }
      return {
        field: fact.field, label: FIELD_DISPLAY_LABELS[fact.field], text,
        verified: fact.verified, provenance: fact.provenance,
        hasRef: fact.pendingKind === 'UNVERIFIED_REFERENCE' && Boolean(fact.referenceText),
      };
    });
    const isGuide = mode === 'OVERVIEW_COMPACT' || mode === 'PROXY_OR_REMOTE_GUIDANCE';
    const legacyGuide = isGuide && !lines.some((line) => line.verified || line.hasRef);
    const summary = legacyGuide
      ? `Bạn có thể xem hướng dẫn ${getShortProcedureLabel(resolution)} để kiểm tra giấy tờ cần chuẩn bị và cách nộp.`
      : lines.map((line) => lines.length === 1 ? line.text : `${line.label}: ${line.text}`).join('\n');
    const actions: CompactAnswerAction[] = [];
    const sources = resolvedFields.flatMap((fact) => fact.officialSource ? [fact.officialSource] : []);
    const urls = Array.from(new Set(sources.map((source) => source.url)));
    for (const url of urls) {
      actions.push({ id: 'check-official-source', label: 'Kiểm tra nguồn công bố', url });
    }
    if (urls.length === 0 && resolution.officialPointer) {
      urls.push(resolution.officialPointer.url);
      actions.push({ id: 'check-official-source', label: 'Kiểm tra nguồn công bố', url: resolution.officialPointer.url });
    }
    actions.push({ id: 'open-one-stop-office', label: 'Nơi tiếp nhận Một cửa' });
    const safeSummary = isGuide && !legacyGuide
      ? `Để làm ${getShortProcedureLabel(resolution)}, bạn có thể chuẩn bị hồ sơ theo hướng dẫn dưới đây.\n${summary}`
      : summary;
    const sourceDetailBlock = isGuide && sources.length > 0
      ? sources.map((source) => `${source.reference}: ${source.excerpt} ${source.condition}`).join('\n')
      : '';
    const combinedDetails = [sourceDetailBlock, ...extraRefDetails].filter(Boolean).join('\n\n') || null;
    const copySources = urls.map((url) => {
      const date = sources.find((source) => source.url === url)?.accessedOn ?? resolution.officialPointer?.reviewedDate;
      return date ? `Nguồn đối chiếu (${date}): ${url}` : url;
    });
    return {
      isCompactMode: true, isPublicCatalogCard: resolvedFields.some((fact) => fact.provenance === 'PUBLIC_CATALOG'), rawDecision, mode,
      sourceReviewedFacts: true,
      procedureCode: resolution.procedureCode, procedureName: resolution.procedureName,
      procedureKnown: true, hideProcedureNameQuestion: true, clarifyHeader: null,
      summary: safeSummary, essentialConditions: [],
      details: combinedDetails, detailsButtonLabel: combinedDetails ? 'Xem chi tiết' : null, documentsTruncatedInSummary: false,
      sourceRefs: sources.map((source) => ({ label: source.reference, kind: 'SOURCE_VERIFIED' })),
      actions, pendingQuestion: null, suggestions: [],
      ttsShortText: safeSummary, ttsFullText: combinedDetails ? safeSummary + '\n' + combinedDetails : safeSummary,
      copyText: [safeSummary, combinedDetails, ...copySources].filter(Boolean).join('\n'),
      blockedFields, isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: sources.length > 0 ? 'SOURCE_VERIFIED' : 'UNVERIFIED_HONEST',
    };
  }

  // Guard 1: Safety / Emergency / HITL / ABSTAIN (always full verbatim) & SCENARIO_GUIDANCE (compact complete question/lead + full details when compact flag is ON)
  if (
    mode === 'SAFETY_BLOCKED' ||
    mode === 'EMERGENCY_SUPPORT' ||
    mode === 'HITL_OR_ABSTAIN' ||
    mode === 'SCENARIO_GUIDANCE'
  ) {
    const rawClean = cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText);
    const scopedScenario = mode === 'SCENARIO_GUIDANCE' && (
      isSourceInventoryProcedure(resolution.procedureCode) ||
      resolution.resolution.nextFrame.activeScenario === 'LANDLORD_RESIDENCY_DOCS' ||
      resolution.resolution.nextFrame.activeScenario === 'CERTIFICATION_DOC_SITUATION'
    );
    const scenarioText = scopedScenario ? rawClean
      .replace(/(?:\d{1,3}(?:[.,]\d{3})+|\d+)[ \t]*(?:đồng|vnd|đ)(?![\p{L}\d])/giu, 'mức thu cần đối chiếu')
      .replace(/\b2\.(?:000815|000843)\b/g, 'mã cần đối chiếu')
      .replace(/(?:thời hạn giải quyết|giải quyết|xử lý hồ sơ|xác minh)[^\n.;]{0,38}\b\d+\s*(?:ngày|giờ)(?: làm việc)?/giu,
        'Thời hạn xử lý cần đối chiếu theo hồ sơ')
      : rawClean;
    const cleanText =
      mode === 'SCENARIO_GUIDANCE'
        ? stripTrailingRelatedProceduresBlock(scenarioText, false)
        : scenarioText;
    const shouldCompactScenario =
      mode === 'SCENARIO_GUIDANCE' &&
      ((flags.compactDirectAnswerEnabled && cleanText.length > 220) ||
        (!resolution.pendingQuestion && resolution.parsedIntent.isHowToIntent && cleanText.length > 260));
    const scenarioCompact = shouldCompactScenario
      ? summarizeScenarioTextCompact(cleanText, resolution)
      : { summary: cleanText, compacted: false };
    let summaryText = scenarioCompact.compacted
      ? stripStrayLeadingBullet(scenarioCompact.summary)
      : scenarioCompact.summary;
    if (mode === 'SCENARIO_GUIDANCE') {
      summaryText = enforceSingleQuestionGuard(
        summaryText,
        resolution.previousBotAskedQuestion,
        false
      );
    }
    const detailsText = scenarioCompact.compacted ? cleanText : null;

    return {
      isCompactMode: flags.compactDirectAnswerEnabled || scopedScenario,
      isPublicCatalogCard: false,
      sourceReviewedFacts: scopedScenario,
      rawDecision,
      mode,
      procedureCode: resolution.procedureCode,
      procedureName: resolution.procedureName,
      procedureKnown: resolution.procedureKnown,
      hideProcedureNameQuestion: resolution.hideProcedureNameQuestion,
      clarifyHeader: null,
      summary: summaryText,
      essentialConditions: [],
      details: detailsText,
      detailsButtonLabel: detailsText ? 'Xem đủ hướng dẫn' : null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: detailsText ? [{ id: 'open-details', label: 'Xem đủ hướng dẫn' }] : [],
      pendingQuestion: resolution.pendingQuestion,
      suggestions: resolution.suggestions,
      ttsShortText: summaryText,
      ttsFullText: cleanText,
      copyText: cleanText,
      blockedFields,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      provenance: 'SAFETY_OR_SCENARIO',
    };
  }

  // Guard 1b-extra: Short situation guide for "làm thay / ủy quyền" & "ở xa / nộp online"
  if (mode === 'PROXY_OR_REMOTE_GUIDANCE') {
    const procLabel = getShortProcedureLabel(resolution);
    const code = resolution.procedureCode;
    const { isProxyRequest, isRemoteRequest } = resolution.parsedIntent;
    const isProxyOnly = isProxyRequest && !isRemoteRequest;
    let summary = '';
    if (code === 'TTHC-HT-02' && isProxyOnly) {
      summary = `Thủ tục ${procLabel} yêu cầu cả hai bên nam, nữ cùng có mặt trực tiếp để ký nhận vào Sổ và Giấy chứng nhận kết hôn nên không ủy quyền làm thay toàn bộ được.`;
    } else if (code === 'TTHC-HT-13' && isProxyOnly) {
      summary =
        `Với ${procLabel}, vợ/chồng, con, cha/mẹ hoặc người thân thích có thể trực tiếp đi khai tử cho người đã mất mà không cần giấy ủy quyền.\n` +
        `Nếu nhờ người ngoài không phải người thân thích đi nộp thay thì cần văn bản ủy quyền hợp pháp và giấy tờ tùy thân của người đi nộp.`;
    } else if (code === 'TTHC-HT-04' && isRemoteRequest) {
      summary =
        `Bạn có thể yêu cầu ${procLabel} không phụ thuộc nơi cư trú bằng cách nộp trực tuyến qua Cổng DVCQG hoặc gửi bưu chính (gửi kèm bản sao chứng thực giấy tờ tùy thân).\n` +
        `Nếu dữ liệu hộ tịch chưa tra cứu được trên hệ thống, bạn cần liên hệ nơi đã đăng ký trước đây để kiểm tra sổ hộ tịch giấy.`;
    } else if ((code === 'TTHC-CR-03' || code === 'TTHC-CR-06' || code === 'TTHC-CR-07') && isRemoteRequest) {
      summary =
        `Với ${procLabel}, bạn có thể nộp hồ sơ trực tuyến qua Cổng DVC Bộ Công an, Cổng DVCQG hoặc VNeID bằng tài khoản định danh điện tử nếu có đủ giấy tờ chứng minh chỗ ở hợp pháp.\n` +
        `Trường hợp cần chủ hộ xác nhận hoặc kiểm tra giấy tờ gốc, Công an ${resolution.activeWardName || 'địa bàn'} sẽ hướng dẫn qua bước tiếp nhận trực tiếp.`;
    } else if (isProxyOnly) {
      summary =
        `Với ${procLabel}, bạn có thể ủy quyền cho người thân hoặc người khác đi nộp thay nếu thủ tục không bắt buộc tự ký trước mặt cán bộ.\n` +
        `Người đi thay cần mang văn bản ủy quyền hợp pháp theo quy định, CCCD của mình và đầy đủ hồ sơ của người ủy quyền.`;
    } else {
      summary =
        `Nếu đang ở xa với ${procLabel}, bạn ưu tiên nộp trực tuyến qua Cổng DVCQG / VNeID hoặc bưu chính nếu thủ tục có hỗ trợ.\n` +
        `Nếu hồ sơ yêu cầu xuất trình bản chính hoặc ký trực tiếp, bạn mở hướng dẫn thủ tục bên dưới hoặc hỏi Bộ phận Một cửa để kiểm tra trường hợp ủy quyền.`;
    }
    const source = resolution.officialPointer;
    const actions: CompactAnswerAction[] = [
      {
        id: 'check-official-source',
        label: 'Xem hướng dẫn thủ tục',
        ...(source ? { url: source.url } : {}),
      },
      { id: 'open-one-stop-office', label: 'Nơi tiếp nhận Một cửa' },
    ];
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: resolution.procedureCode,
      procedureName: resolution.procedureName,
      procedureKnown: true,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions,
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: cleanPlainCitizenText(summary),
      ttsFullText: cleanPlainCitizenText(summary),
      copyText: source ? `${summary}\n\nNguồn đối chiếu (${source.reviewedDate}): ${source.url}` : summary,
      blockedFields,
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: 'UNVERIFIED_HONEST',
    };
  }

  // Guard 1b: Matrix (e) Frustration / long-wait guide — uses real navigation actions, never sends button labels as chat
  if (mode === 'FRUSTRATION_WAIT_GUIDE') {
    const guide = buildFrustrationWaitGuide(resolution.activeWardName);
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: guide.summary,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [
        { id: 'open-my-dossiers', label: 'Tra cứu hồ sơ của tôi' },
        { id: 'open-one-stop-office', label: 'Nơi tiếp nhận Một cửa' },
      ],
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: guide.summary,
      ttsFullText: guide.summary,
      copyText: guide.summary,
      blockedFields: [],
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: null,
      provenance: 'SAFETY_OR_SCENARIO',
    };
  }

  // Guard 1c: Matrix (j) Greeting / small-talk (warm "mình - bạn", no blunt ask-back)
  if (mode === 'GREETING_GUIDE') {
    const rawClean = stripTrailingRelatedProceduresBlock(
      cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText),
      false
    );
    const hasScheduleInfo = /(làm việc|giờ|mở cửa|tạm nghỉ|thứ\s*[2-7]|cảm ơn|tạm biệt)/i.test(rawClean);
    const greetingText = hasScheduleInfo
      ? enforceSingleQuestionGuard(rawClean, true, false)
      : `Chào bạn! Mình là trợ lý SmartWard AI hỗ trợ tra cứu 40 thủ tục cấp xã/phường tại ${resolution.activeWardName || 'địa bàn'}. Bạn chọn nhanh nhóm việc bên dưới hoặc gõ tên giấy tờ cần hỏi nhé.`;
    const sugs =
      resolution.suggestions.length > 0 ? resolution.suggestions.slice(0, 4) : POPULAR_CITIZEN_SUGGESTIONS.slice(0, 4);
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: greetingText,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: null,
      suggestions: sugs,
      ttsShortText: greetingText,
      ttsFullText: greetingText,
      copyText: greetingText,
      blockedFields: [],
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: null,
      provenance: 'SAFETY_OR_SCENARIO',
    };
  }

  // Guard 1d: Matrix (d) & (f) No-context or follow-up without history
  if (mode === 'NO_CONTEXT_GUIDE') {
    const guide = buildNoContextGuide(resolution.activeWardName);
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: guide.summary,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: null,
      suggestions: guide.suggestions,
      ttsShortText: guide.summary,
      ttsFullText: guide.summary,
      copyText: guide.summary,
      blockedFields: [],
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: null,
      provenance: 'UNVERIFIED_HONEST',
    };
  }

  // Guard 2: Out-of-scope / weather
  if (mode === 'OUT_OF_SCOPE_WEATHER') {
    const isWeather = /(thoi tiet|du bao thoi tiet|nhiet do|troi hom nay|mua hay nang|nang hay mua|mua khong|nang khong)/.test(
      resolution.parsedIntent.qNoAccent
    );
    const weatherText = isWeather
      ? 'Mình chưa xem được thời tiết trực tiếp. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé.'
      : cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText) ||
        'Nội dung này nằm ngoài danh mục 40 thủ tục hành chính cấp xã/phường mà mình hỗ trợ.';
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: weatherText,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: weatherText,
      ttsFullText: weatherText,
      copyText: weatherText,
      blockedFields: [],
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      provenance: 'SAFETY_OR_SCENARIO',
    };
  }

  // Guard 2b: Contextless fact follow-ups ("vậy mất mấy ngày?", "cần giấy tờ gì?", "còn phí?", "nộp ở đâu?")
  // ALWAYS ask once for the procedure name in BOTH OFF/OFF and ON/ON without adopting a backend guess.
  if (mode === 'NEED_PROCEDURE_CLARIFY' && resolution.suppressGuessedProcedure) {
    const clarifyQuestion = buildContextlessClarifyQuestion(resolution);
    const sugs = (resolution.suggestions.length > 0 ? resolution.suggestions : POPULAR_CITIZEN_SUGGESTIONS).slice(0, 6);
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode: 'NEED_PROCEDURE_CLARIFY',
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      suppressGuessedProcedure: true,
      hideProcedureNameQuestion: false,
      clarifyHeader: clarifyQuestion,
      summary: clarifyQuestion,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: 'WHICH_PROCEDURE',
      suggestions: sugs,
      ttsShortText: clarifyQuestion,
      ttsFullText: clarifyQuestion,
      copyText: clarifyQuestion,
      blockedFields: [],
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      provenance: 'UNVERIFIED_HONEST',
    };
  }

  // Guard 3: HARD BLOCK across ALL 4 flag modes when ANY requested field is blocked.
  // Build ALL 5 surfaces strictly from allowed verified fields + honest unverified lines, NEVER leaking raw text.
  if (blockedFields.length > 0 && resolvedFields.length > 0) {
    const allowedLines: string[] = [];
    const essentialConditions: string[] = [];
    const sourceRefs: CompactAnswerSourceRef[] = [];
    const seenSrc = new Set<string>();
    const multiFieldLines: MultiFieldSummaryLine[] = [];

    for (const rf of resolvedFields) {
      const label = FIELD_DISPLAY_LABELS[rf.field];
      if (rf.verified) {
        const formatted = formatSingleVerifiedSummary(resolution, rf);
        allowedLines.push(resolvedFields.length === 1 ? formatted.summary : `${label}: ${formatted.summary}`);
        essentialConditions.push(...formatted.conditions);
        multiFieldLines.push({
          field: rf.field,
          label,
          text: formatted.summary,
          verified: true,
          provenance: rf.provenance,
        });
        if (rf.sourceRef && !seenSrc.has(rf.sourceRef)) {
          seenSrc.add(rf.sourceRef);
          sourceRefs.push({
            label: rf.sourceRef,
            kind: resolution.isOfflineLocalCatalog ? 'OFFLINE_CATALOG' : rf.provenance,
          });
        }
      } else {
        const honest = buildUnverifiedHonestLine(rf.field, resolution, rf);
        allowedLines.push(resolvedFields.length === 1 ? honest : `${label}: ${honest}`);
        multiFieldLines.push({
          field: rf.field,
          label,
          text: honest,
          verified: false,
          provenance: 'UNVERIFIED_HONEST',
        });
      }
    }

    const alreadyMentionsOneStop = allowedLines.some((l) => /bộ phận một cửa/i.test(l));
    const oneStopNote = alreadyMentionsOneStop
      ? []
      : [`Bạn có thể hỏi Bộ phận Một cửa ${resolution.activeWardName || 'phường bạn'} để xác nhận trước khi nộp hồ sơ.`];
    const summaryText = [...allowedLines, ...oneStopNote].join('\n');
    const anyVerified = resolvedFields.some((r) => r.verified);
    const verifiedDetailLines = resolvedFields
      .filter((r) => r.verified && r.value)
      .map((r) => `• ${FIELD_DISPLAY_LABELS[r.field]}: ${cleanPlainCitizenText(r.value!)}`);
    const detailsText =
      verifiedDetailLines.length > 0 ? verifiedDetailLines.join('\n') : null;

    const fullParts = [summaryText, ...essentialConditions, detailsText].filter(Boolean) as string[];
    const fullText = cleanPlainCitizenText(fullParts.join('\n\n'));
    const nextStepActions: CompactAnswerAction[] = [
      {
        id: 'check-official-source',
        label: 'Kiểm tra nguồn công bố',
        ...(resolution.officialPointer?.url ? { url: resolution.officialPointer.url } : {}),
      },
      { id: 'open-one-stop-office', label: 'Nơi tiếp nhận Một cửa' },
    ];

    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: resolvedFields.some((r) => r.provenance === 'PUBLIC_CATALOG' && r.verified),
      rawDecision,
      mode: anyVerified ? 'DIRECT_FACT_ANSWER' : 'DIRECT_UNVERIFIED_HONEST',
      procedureCode: resolution.procedureCode,
      procedureName: resolution.procedureName,
      procedureKnown: true,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: summaryText,
      essentialConditions,
      ...(multiFieldLines.length > 1 ? { multiFieldLines } : {}),
      details: detailsText,
      detailsButtonLabel: detailsText ? 'Xem chi tiết' : null,
      documentsTruncatedInSummary: false,
      sourceRefs,
      actions: nextStepActions,
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: cleanPlainCitizenText(summaryText),
      ttsFullText: fullText,
      copyText: resolution.officialPointer
        ? `${fullText}\n\nNguồn đối chiếu (${resolution.officialPointer.reviewedDate}): ${resolution.officialPointer.url}`
        : fullText,
      blockedFields,
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: anyVerified ? 'RAG_VERIFIED' : 'UNVERIFIED_HONEST',
    };
  }

  // A known procedure can still receive CLARIFY from RAG. Offer an action-first guide
  // naming what to check and what facts are still missing/unapproved, without guessing values.
  if (
    (mode === 'OVERVIEW_COMPACT' || mode === 'LEGACY_PASSTHROUGH') &&
    rawDecision === 'CLARIFY' &&
    resolution.procedureKnown &&
    resolution.procedureCode &&
    (resolution.parsedIntent.explicitProcedure.primary?.procedureCode === resolution.procedureCode ||
      resolution.parsedIntent.isHowToIntent)
  ) {
    const procedure = getShortProcedureLabel(resolution);
    const confirmed = resolution.resolution.nextFrame.confirmedFacts;
    const condTag = confirmed.timely60d
      ? ' (trường hợp đúng hạn)'
      : confirmed.overdue
        ? ' (trường hợp quá hạn)'
        : '';
    const wardLabel = resolution.activeWardName || 'phường bạn';
    const summary =
      `Để làm ${procedure}${condTag}, bạn mở hướng dẫn ${procedure} bên dưới để kiểm tra hồ sơ cần chuẩn bị và cách nộp tại cơ quan tiếp nhận địa phương (${wardLabel}) hoặc trực tuyến.\n` +
      `Hiện mình chưa có đủ dữ kiện đã duyệt về giấy tờ, thời hạn và lệ phí cho lượt này; bạn có thể hỏi cụ thể từng mục hoặc bấm Xem hướng dẫn thủ tục.`;
    const source = resolution.officialPointer;
    return {
      isCompactMode: true,
      isPublicCatalogCard: false,
      rawDecision,
      mode: 'OVERVIEW_COMPACT',
      procedureCode: resolution.procedureCode,
      procedureName: resolution.procedureName,
      procedureKnown: true,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [
        {
          id: 'check-official-source',
          label: 'Xem hướng dẫn thủ tục',
          ...(source ? { url: source.url } : {}),
        },
        { id: 'open-one-stop-office', label: 'Nơi tiếp nhận Một cửa' },
      ],
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: summary,
      ttsFullText: summary,
      copyText: source ? `${summary}\n\nNguồn đối chiếu (${source.reviewedDate}): ${source.url}` : summary,
      blockedFields,
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: 'UNVERIFIED_HONEST',
    };
  }

  // Guard 4: Default-OFF compatibility mode (when no requested field was blocked, and NOT a compact HOW_TO overview!)
  if (
    !flags.compactDirectAnswerEnabled &&
    !(mode === 'OVERVIEW_COMPACT' && resolution.parsedIntent.isHowToIntent)
  ) {
    const hasApprovedPublicHit =
      flags.publicCatalogCardEnabled && resolvedFields.some((r) => r.provenance === 'PUBLIC_CATALOG' && r.verified);
    if (!hasApprovedPublicHit) {
      const essentialConditions: string[] = [];
      for (const rf of resolvedFields) {
        if (rf.verified && rf.value) {
          const split = splitLongValuePreservingExceptions(cleanPlainCitizenText(rf.value), []);
          essentialConditions.push(...split.updatedConditions);
          if (rf.essentialCondition) essentialConditions.push(rf.essentialCondition);
        }
      }
      const isClarifyWithCands =
        mode === 'NEED_PROCEDURE_CLARIFY' && Boolean(resolution.clarifyCandidates && resolution.clarifyCandidates.length >= 2);
      if (isClarifyWithCands) {
        const clarifyResult = buildClarifyAnswerFirst(
          resolution.clarifyCandidates!,
          resolution.catalogForDisplay ?? PUBLIC_CATALOG_FACTS,
          resolution.activeWardName,
          resolution.suggestions,
          {
            activeWardScope: resolution.activeWardScope,
            overdue: Boolean(resolution.parsedIntent.conditions.overdue),
          }
        );
        return {
          isCompactMode: false,
          isPublicCatalogCard: false,
          rawDecision,
          mode,
          procedureCode: null,
          procedureName: null,
          procedureKnown: false,
          hideProcedureNameQuestion: true,
          clarifyHeader: null,
          summary: clarifyResult.summary,
          essentialConditions: [],
          details: null,
          detailsButtonLabel: null,
          documentsTruncatedInSummary: false,
          sourceRefs: [],
          actions: [],
          pendingQuestion: null,
          suggestions: clarifyResult.suggestions,
          ttsShortText: clarifyResult.summary,
          ttsFullText: clarifyResult.summary,
          copyText: clarifyResult.summary,
          blockedFields,
          isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
          offlineCatalogDate: resolution.offlineCatalogDate,
          provenance: 'UNVERIFIED_HONEST',
        };
      }
      const cleanedLegacyRaw = stripTrailingRelatedProceduresBlock(
        cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText),
        false
      );
      const cleanLegacy = enforceSingleQuestionGuard(
        cleanedLegacyRaw,
        resolution.previousBotAskedQuestion,
        false
      );
      const safeFullTextBase = [cleanLegacy, ...Array.from(new Set(essentialConditions))].filter(Boolean).join('\n\n');
      const unreviewedRef = isUnreviewedProcedureAnswer(resolution);
      const legacySummaryOut = unreviewedRef ? appendUnreviewedReferenceLabel(cleanLegacy) : cleanLegacy;
      const safeFullText = unreviewedRef ? appendUnreviewedReferenceLabel(safeFullTextBase) : safeFullTextBase;
      return {
        isCompactMode: false,
        isPublicCatalogCard: false,
        rawDecision,
        mode,
        unreviewedProcedureReference: unreviewedRef,
        procedureCode: resolution.procedureCode,
        procedureName: resolution.procedureName,
        procedureKnown: resolution.procedureKnown,
        hideProcedureNameQuestion: resolution.hideProcedureNameQuestion,
        clarifyHeader:
          mode === 'NEED_PROCEDURE_CLARIFY'
            ? cleanLegacy
            : resolution.hideProcedureNameQuestion
              ? null
              : 'Bạn đang cần làm thủ tục nào?',
        summary: legacySummaryOut,
        essentialConditions: Array.from(new Set(essentialConditions)),
        details: null,
        detailsButtonLabel: null,
        documentsTruncatedInSummary: false,
        sourceRefs: [],
        actions: [],
        pendingQuestion: resolution.pendingQuestion,
        suggestions: resolution.suggestions,
        ttsShortText: legacySummaryOut,
        ttsFullText: safeFullText,
        copyText: safeFullText,
        blockedFields,
        isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
        offlineCatalogDate: resolution.offlineCatalogDate,
        provenance: 'LEGACY',
      };
    }
  }

  // Mode: NEED_PROCEDURE_CLARIFY
  if (mode === 'NEED_PROCEDURE_CLARIFY') {
    if (resolution.clarifyCandidates && resolution.clarifyCandidates.length >= 2) {
      const clarifyResult = buildClarifyAnswerFirst(
        resolution.clarifyCandidates,
        resolution.catalogForDisplay ?? PUBLIC_CATALOG_FACTS,
        resolution.activeWardName,
        resolution.suggestions,
        {
          activeWardScope: resolution.activeWardScope,
          overdue: Boolean(resolution.parsedIntent.conditions.overdue),
        }
      );
      return {
        isCompactMode: flags.compactDirectAnswerEnabled,
        isPublicCatalogCard: false,
        rawDecision,
        mode,
        procedureCode: null,
        procedureName: null,
        procedureKnown: false,
        hideProcedureNameQuestion: true,
        clarifyHeader: null,
        summary: clarifyResult.summary,
        essentialConditions: [],
        details: null,
        detailsButtonLabel: null,
        documentsTruncatedInSummary: false,
        sourceRefs: [],
        actions: [],
        pendingQuestion: null,
        suggestions: clarifyResult.suggestions,
        ttsShortText: clarifyResult.summary,
        ttsFullText: clarifyResult.summary,
        copyText: clarifyResult.summary,
        blockedFields: [],
        isOfflineLocalCatalog: false,
        offlineCatalogDate: null,
        provenance: 'UNVERIFIED_HONEST',
      };
    }
    const header = enforceSingleQuestionGuard(
      buildDefaultClarifyHeader(resolution),
      resolution.previousBotAskedQuestion,
      false
    );
    return {
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: false,
      clarifyHeader: header,
      summary: header,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: header.endsWith('?') ? 'WHICH_PROCEDURE' : null,
      suggestions: resolution.suggestions.slice(0, 4),
      ttsShortText: header,
      ttsFullText: header,
      copyText: header,
      blockedFields: [],
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      provenance: 'UNVERIFIED_HONEST',
    };
  }

  // Mode: OVERVIEW_COMPACT
  if (mode === 'OVERVIEW_COMPACT' || mode === 'LEGACY_PASSTHROUGH') {
    const builtOverview = buildCompactOverviewSummary(resolution);
    const rawOverview = stripStrayLeadingBullet(
      stripTrailingRelatedProceduresBlock(builtOverview.summary, false)
    );
    const cappedOverview = capCoreSummaryToFiveLines(rawOverview);
    const summary = enforceSingleQuestionGuard(
      cappedOverview.core,
      resolution.previousBotAskedQuestion,
      false
    );
    const sanitizedBody = sanitizeDetailsAgainstBlockedFields(
      stripTrailingRelatedProceduresBlock(resolution.rawAnswerText || resolution.legacyDisplayText, false),
      blockedFields,
      resolvedFields
    );
    const details = sanitizedBody || cappedOverview.overflow || null;
    const sourceRefs: CompactAnswerSourceRef[] = [];
    if (resolution.isOfflineLocalCatalog && resolution.offlineCatalogDate) {
      sourceRefs.push({
        label: `Dữ liệu trên máy (${resolution.offlineCatalogDate})`,
        kind: 'OFFLINE_CATALOG',
      });
    } else if (rawDecision === 'ANSWER' && resolution.resolution.nextFrame.documentInFocus?.procedureCode) {
      const code = resolution.resolution.nextFrame.documentInFocus.procedureCode;
      const ptr = resolution.officialPointer;
      if (ptr) {
        sourceRefs.push({
          label: `Cổng DVCQG (${ptr.reviewedDate})`,
          kind: 'OFFICIAL_POINTER',
        });
      } else {
        sourceRefs.push({
          label: `Dữ kiện trả lời ${code}`,
          kind: 'RAG_VERIFIED',
        });
      }
    }
    const actions: CompactAnswerAction[] = [];
    if (details) {
      actions.push({ id: 'open-details', label: 'Xem chi tiết' });
    }
    if (resolution.officialPointer) {
      actions.push({
        id: 'check-official-source',
        label: 'Xem hướng dẫn thủ tục',
        url: resolution.officialPointer.url,
      });
    }
    const unreviewedOverviewRef = isUnreviewedProcedureAnswer(resolution);
    const overviewSummaryOut = unreviewedOverviewRef ? appendUnreviewedReferenceLabel(summary) : summary;
    const ttsFullTextBase = details ? `${summary}\n\n${details}` : summary;
    const ttsFullText = unreviewedOverviewRef ? appendUnreviewedReferenceLabel(ttsFullTextBase) : ttsFullTextBase;
    const copyBase = details ? `${summary}\n\n${details}` : summary;
    const copyBaseLabeled = unreviewedOverviewRef ? appendUnreviewedReferenceLabel(copyBase) : copyBase;
    const copyText = resolution.officialPointer
      ? `${copyBaseLabeled}\n\nNguồn đối chiếu (${resolution.officialPointer.reviewedDate}): ${resolution.officialPointer.url}`
      : copyBaseLabeled;
    return {
      isCompactMode: flags.compactDirectAnswerEnabled || Boolean(resolution.parsedIntent.isHowToIntent),
      isPublicCatalogCard: false,
      rawDecision,
      mode,
      unreviewedProcedureReference: unreviewedOverviewRef,
      procedureCode: resolution.procedureCode,
      procedureName: resolution.procedureName,
      procedureKnown: true,
      hideProcedureNameQuestion: true,
      clarifyHeader: null,
      summary: overviewSummaryOut,
      essentialConditions: builtOverview.conditions,
      details,
      detailsButtonLabel: details ? 'Xem chi tiết' : null,
      documentsTruncatedInSummary: true,
      sourceRefs,
      actions,
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: overviewSummaryOut,
      ttsFullText,
      copyText,
      blockedFields,
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: resolution.isOfflineLocalCatalog ? 'RAG_VERIFIED' : rawDecision === 'ANSWER' ? 'RAG_VERIFIED' : 'UNVERIFIED_HONEST',
    };
  }

  // Mode: DIRECT_FACT_ANSWER (all requested fields verified here since blockedFields.length === 0)
  const sourceRefs: CompactAnswerSourceRef[] = [];
  const seenSrc = new Set<string>();
  for (const rf of resolvedFields) {
    if (rf.verified && rf.sourceRef && !seenSrc.has(rf.sourceRef)) {
      seenSrc.add(rf.sourceRef);
      sourceRefs.push({
        label: rf.sourceRef,
        kind: resolution.isOfflineLocalCatalog ? 'OFFLINE_CATALOG' : rf.provenance,
      });
    }
  }
  if (resolution.isOfflineLocalCatalog && resolution.offlineCatalogDate) {
    sourceRefs.push({
      label: `Dữ liệu trên máy (${resolution.offlineCatalogDate})`,
      kind: 'OFFLINE_CATALOG',
    });
  }

  let summary = '';
  let essentialConditions: string[] = [];
  let multiFieldLines: MultiFieldSummaryLine[] | undefined;
  let truncatedDocs = false;

  if (resolvedFields.length === 1) {
    const rf = resolvedFields[0];
    const formatted = formatSingleVerifiedSummary(resolution, rf);
    summary = formatted.summary;
    essentialConditions = formatted.conditions;
    truncatedDocs = formatted.truncatedDocs;
  } else {
    multiFieldLines = resolvedFields.map((rf) => {
      const label = FIELD_DISPLAY_LABELS[rf.field];
      const formatted = formatSingleVerifiedSummary(resolution, rf);
      essentialConditions.push(...formatted.conditions);
      if (formatted.truncatedDocs) truncatedDocs = true;
      return {
        field: rf.field,
        label,
        text: formatted.summary,
        verified: rf.verified,
        provenance: rf.provenance,
      };
    });
    summary = multiFieldLines.map((l) => `${l.label}: ${l.text}`).join('\n');
  }

  const rawBodyForDetails =
    rawDecision === 'ANSWER' && resolution.rawAnswerText
      ? stripTrailingRelatedProceduresBlock(resolution.rawAnswerText, false)
      : '';
  const cleanedSummaryBase = enforceSingleQuestionGuard(
    stripStrayLeadingBullet(stripTrailingRelatedProceduresBlock(summary, false)),
    resolution.previousBotAskedQuestion,
    false
  );
  const capped = capCoreSummaryToFiveLines(cleanedSummaryBase);
  summary = capped.core;
  const sanitizedDetails =
    rawBodyForDetails && rawDecision === 'ANSWER'
      ? sanitizeDetailsAgainstBlockedFields(rawBodyForDetails, blockedFields, resolvedFields)
      : null;

  // Ensure any verified field that is not already shown verbatim in summary/details is always preserved inside details
  const cleanSummaryText = cleanPlainCitizenText(summary);
  const unembeddedVerifiedLines = resolvedFields
    .filter((rf) => {
      if (!rf.verified || !rf.value) return false;
      const cleanVal = cleanPlainCitizenText(rf.value);
      return (
        !cleanSummaryText.includes(cleanVal) &&
        (!sanitizedDetails || !sanitizedDetails.includes(cleanVal))
      );
    })
    .map((rf) => `• ${FIELD_DISPLAY_LABELS[rf.field]}: ${cleanPlainCitizenText(rf.value!)}`);
  const fullVerifiedProse = resolvedFields
    .filter((rf) => rf.verified && rf.value)
    .map((rf) => `• ${FIELD_DISPLAY_LABELS[rf.field]}: ${cleanPlainCitizenText(rf.value!)}`)
    .join('\n');
  const details = sanitizedDetails
    ? unembeddedVerifiedLines.length > 0
      ? `${unembeddedVerifiedLines.join('\n')}\n\n${sanitizedDetails}`
      : sanitizedDetails
    : (essentialConditions.length > 0 || unembeddedVerifiedLines.length > 0) && fullVerifiedProse
      ? fullVerifiedProse
      : null;

  const detailsButtonLabel = truncatedDocs
    ? 'Xem đủ hồ sơ'
    : details
      ? 'Xem chi tiết'
      : null;

  const actions: CompactAnswerAction[] = [];
  if (detailsButtonLabel) {
    actions.push({
      id: truncatedDocs ? 'open-full-docs' : 'open-details',
      label: detailsButtonLabel,
    });
  }

  const anyPublicCatalog = resolvedFields.some((rf) => rf.provenance === 'PUBLIC_CATALOG' && rf.verified);
  const overallProvenance: CompactChatAnswer['provenance'] = anyPublicCatalog
    ? 'PUBLIC_CATALOG'
    : 'RAG_VERIFIED';

  const dedupedConditions = Array.from(new Set(essentialConditions));
  const unreviewedDirectRef = isUnreviewedProcedureAnswer(resolution);
  const directSummaryOut = unreviewedDirectRef ? appendUnreviewedReferenceLabel(summary) : summary;
  const ttsShortBase = cleanPlainCitizenText([summary, ...dedupedConditions].join(' '));
  const ttsShortText = unreviewedDirectRef ? appendUnreviewedReferenceLabel(ttsShortBase) : ttsShortBase;
  const ttsFullParts = [ttsShortBase];
  if (details) {
    ttsFullParts.push(cleanPlainCitizenText(details));
  }
  const ttsFullBase = ttsFullParts.filter(Boolean).join('\n\n');
  const ttsFullText = unreviewedDirectRef ? appendUnreviewedReferenceLabel(ttsFullBase) : ttsFullBase;

  const copyParts = [summary];
  if (dedupedConditions.length > 0) {
    copyParts.push(`Điều kiện áp dụng: ${dedupedConditions.join('; ')}`);
  }
  if (sourceRefs.length > 0) {
    copyParts.push(`Nguồn: ${sourceRefs.map((s) => s.label).join('; ')}`);
  }
  if (details) {
    copyParts.push(details);
  }
  const copyBase = cleanPlainCitizenText(copyParts.join('\n\n'));
  const copyText = unreviewedDirectRef ? appendUnreviewedReferenceLabel(copyBase) : copyBase;

  return {
    isCompactMode: flags.compactDirectAnswerEnabled,
    isPublicCatalogCard: anyPublicCatalog,
    rawDecision,
    mode,
    unreviewedProcedureReference: unreviewedDirectRef,
    procedureCode: resolution.procedureCode,
    procedureName: resolution.procedureName,
    procedureKnown: true,
    hideProcedureNameQuestion: true,
    clarifyHeader: null,
    summary: directSummaryOut,
    essentialConditions: dedupedConditions,
    multiFieldLines,
    details,
    detailsButtonLabel,
    documentsTruncatedInSummary: truncatedDocs,
    sourceRefs,
    actions: actions.slice(0, 2),
    pendingQuestion: null,
    suggestions: [],
    ttsShortText,
    ttsFullText,
    copyText,
    blockedFields,
    isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
    offlineCatalogDate: resolution.offlineCatalogDate,
    provenance: overallProvenance,
  };
}
