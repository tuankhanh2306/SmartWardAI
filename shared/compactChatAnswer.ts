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
  POPULAR_CITIZEN_SUGGESTIONS,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from './answerFirstDisplay';
import { PUBLIC_CATALOG_FACTS } from './publicCatalogFacts';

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

function buildCompactOverviewSummary(resolution: DirectAnswerResolution): string {
  const procLabel = getShortProcedureLabel(resolution);
  const rawClean = cleanPlainCitizenText(resolution.rawAnswerText);
  if (!rawClean) {
    return `Thủ tục ${procLabel}: bạn mở Xem chi tiết để xem hồ sơ, lệ phí, thời hạn và nơi nộp.`;
  }

  const isGenericEcho = (s: string) =>
    /^(?:Mình hiểu bạn hỏi về|Mình gửi bạn thông tin|Dưới đây là|Hướng dẫn thực hiện thủ tục .* căn cứ quy định pháp luật hiện hành|[1-5]\.|TÓM TẮT|THÀNH PHẦN HỒ SƠ|THỜI HẠN GIẢI QUYẾT|NƠI TIẾP NHẬN|CĂN CỨ PHÁP LÝ|Lưu ý)/i.test(
      s.trim()
    ) || s.trim().endsWith(':');
  const isRiskyUnverifiedBirthFeeSentence = (s: string) =>
    resolution.procedureCode === 'TTHC-HT-01' &&
    /lệ phí|miễn phí|0đ/i.test(s) &&
    !/đúng hạn|60 ngày/i.test(s);

  const sentences = rawClean
    .replace(/^[1-5]\.\s*[^:\n]+:\s*/gm, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZĐÀ-Ỹ0-9])/)
    .map((s) => s.replace(/^[•\-*]\s*/, '').trim())
    .filter((s) => s.length > 14 && !isGenericEcho(s) && !isRiskyUnverifiedBirthFeeSentence(s));

  const informative = sentences.find((s) => s.length <= 205);
  if (informative) {
    return /[.!?]$/.test(informative) ? informative : `${informative}.`;
  }

  // Synthesize a concise grounded overview from structured lines if no single short sentence fits
  const lines = rawClean.split('\n').map((l) => l.replace(/^[•\-*]\s*/, '').trim());
  const agencyLine = lines.find((l) => /^(?:Cơ quan tiếp nhận|Bộ phận Tiếp nhận|Nơi tiếp nhận)/i.test(l));
  const timeLine = lines.find((l) => /^Thời hạn giải quyết/i.test(l) && !/Mức phí/i.test(l));
  const snippetParts: string[] = [];
  if (timeLine && timeLine.length <= 120) snippetParts.push(timeLine.replace(/[.]+$/, ''));
  if (agencyLine && agencyLine.length <= 120) snippetParts.push(agencyLine.replace(/[.]+$/, ''));
  const combined = snippetParts.join('; ');
  if (combined && combined.length <= 205) {
    return `${combined}.`;
  }

  return `Thủ tục ${procLabel}: mở Xem chi tiết để xem đủ hồ sơ, thời hạn, lệ phí và nơi nộp tại ${resolution.activeWardName || 'địa bàn'}.`;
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

  // Safe fallback: preserve complete unabridged scenario text rather than risking a truncated fragment
  return { summary: cleanText, compacted: false };
}

export function buildCompactChatAnswer(resolution: DirectAnswerResolution): CompactChatAnswer {
  const { flags, rawDecision, mode, blockedFields, resolvedFields } = resolution;

  // Guard 1: Safety / Emergency / HITL / ABSTAIN (always full verbatim) & SCENARIO_GUIDANCE (compact complete question/lead + full details when compact flag is ON)
  if (
    mode === 'SAFETY_BLOCKED' ||
    mode === 'EMERGENCY_SUPPORT' ||
    mode === 'HITL_OR_ABSTAIN' ||
    mode === 'SCENARIO_GUIDANCE'
  ) {
    const rawClean = cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText);
    const cleanText =
      mode === 'SCENARIO_GUIDANCE'
        ? stripTrailingRelatedProceduresBlock(rawClean, false)
        : rawClean;
    const shouldCompactScenario =
      mode === 'SCENARIO_GUIDANCE' && flags.compactDirectAnswerEnabled && cleanText.length > 220;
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
      isCompactMode: flags.compactDirectAnswerEnabled,
      isPublicCatalogCard: false,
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

  // A known procedure can still receive CLARIFY from RAG. Offer the published guide
  // for the explicit procedure, without presenting the tentative reply as verified.
  if (
    (mode === 'OVERVIEW_COMPACT' || mode === 'LEGACY_PASSTHROUGH') &&
    rawDecision === 'CLARIFY' &&
    resolution.procedureKnown &&
    resolution.procedureCode &&
    (resolution.parsedIntent.explicitProcedure.primary?.procedureCode === resolution.procedureCode ||
      resolution.parsedIntent.isHowToIntent)
  ) {
    const procedure = getShortProcedureLabel(resolution);
    const summary = `Bạn có thể mở hướng dẫn ${procedure} để xem giấy tờ cần chuẩn bị và cách nộp hồ sơ.`;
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

  // Guard 4: Default-OFF compatibility mode (when no requested field was blocked!)
  if (!flags.compactDirectAnswerEnabled) {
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
      const safeFullText = [cleanLegacy, ...Array.from(new Set(essentialConditions))].filter(Boolean).join('\n\n');
      return {
        isCompactMode: false,
        isPublicCatalogCard: false,
        rawDecision,
        mode,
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
        summary: cleanLegacy,
        essentialConditions: Array.from(new Set(essentialConditions)),
        details: null,
        detailsButtonLabel: null,
        documentsTruncatedInSummary: false,
        sourceRefs: [],
        actions: [],
        pendingQuestion: resolution.pendingQuestion,
        suggestions: resolution.suggestions,
        ttsShortText: cleanLegacy,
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
    const rawOverview = stripStrayLeadingBullet(
      stripTrailingRelatedProceduresBlock(buildCompactOverviewSummary(resolution), false)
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
    const actions: CompactAnswerAction[] = details
      ? [{ id: 'open-details', label: 'Xem chi tiết' }]
      : [];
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
      details,
      detailsButtonLabel: details ? 'Xem chi tiết' : null,
      documentsTruncatedInSummary: true,
      sourceRefs: [],
      actions,
      pendingQuestion: null,
      suggestions: [],
      ttsShortText: summary,
      ttsFullText: details ? `${summary}\n\n${details}` : summary,
      copyText: details ? `${summary}\n\n${details}` : summary,
      blockedFields,
      isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
      offlineCatalogDate: resolution.offlineCatalogDate,
      provenance: 'RAG_VERIFIED',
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
  const ttsShortText = cleanPlainCitizenText([summary, ...dedupedConditions].join(' '));
  const ttsFullParts = [ttsShortText];
  if (details) {
    ttsFullParts.push(cleanPlainCitizenText(details));
  }
  const ttsFullText = ttsFullParts.filter(Boolean).join('\n\n');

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
  const copyText = cleanPlainCitizenText(copyParts.join('\n\n'));

  return {
    isCompactMode: flags.compactDirectAnswerEnabled,
    isPublicCatalogCard: anyPublicCatalog,
    rawDecision,
    mode,
    procedureCode: resolution.procedureCode,
    procedureName: resolution.procedureName,
    procedureKnown: true,
    hideProcedureNameQuestion: true,
    clarifyHeader: null,
    summary,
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
