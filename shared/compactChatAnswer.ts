/**
 * Shared Compact Direct Answer Builder (T06) for Web & Mobile.
 * Builds structured { summary, essentialConditions, details, sourceRefs, actions,
 * pendingQuestion, ttsShortText, ttsFullText, copyText } from DirectAnswerResolution.
 * Guarantees:
 *  - <= 220 chars & <= 2 sentences for >= 90% single-fact queries (fact first).
 *  - Blocked/unverified/conflicting/wrong-ward/unapproved facts NEVER leak into
 *    summary, details ("Xem chi tiết"), ttsShortText, ttsFullText, or copyText.
 *  - No raw markdown asterisks, chunk codes, or S_max/theta internals in user speech/text.
 */

import {
  stripVietnameseAccents,
  type ChatPendingQuestion,
  type VerifiedFactFieldKey,
} from './chatContextTypes';
import type {
  DirectAnswerResolution,
  FactProvenance,
  ResolvedFieldFact,
} from './directAnswerResolver';

export interface CompactAnswerSourceRef {
  label: string;
  kind: FactProvenance | 'OFFICIAL_POINTER' | 'OFFLINE_CATALOG';
}

export interface CompactAnswerAction {
  id: 'open-details' | 'open-full-docs' | 'check-official-source' | 'switch-procedure';
  label: string;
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
  if (resolvedField?.unverifiedNote) {
    return resolvedField.unverifiedNote;
  }
  const procLabel = getShortProcedureLabel(resolution);
  const wardLabel = resolution.activeWardName || 'phường bạn';
  if (resolution.procedureCode === 'TTHC-HT-01' && field === 'FEE') {
    return `Mình chưa xác minh được mức phí đăng ký khai sinh ở ${wardLabel} từ nguồn đã được duyệt.`;
  }
  return `Mình chưa xác minh được ${FIELD_DISPLAY_LABELS[field].toLowerCase()} của thủ tục ${procLabel} ở ${wardLabel} từ nguồn đã được duyệt.`;
}

/**
 * Strips any lines/sections in `details` that mention a blocked field
 * so unverified, conflicting, wrong-ward, or unapproved data NEVER leaks into
 * "Xem chi tiết", TTS, or Copy.
 */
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

    // Filter individual lines mentioning blocked FEE/TIME/LOCATION/DOCUMENTS
    if (
      blockedSet.has('FEE') &&
      !verifiedSet.has('FEE') &&
      /(?:le phi|muc thu|chi phi|\bphi\b)\s*[:\-]|mien\s*(?:le\s*)?phi|0\s*d\b|000\s*(?:dong|vnd)/i.test(tNoAcc)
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

function summarizeDocumentsValue(rawDocs: string): { summaryValue: string; truncated: boolean; itemCount: number } {
  const parts = rawDocs
    .split(/[;\n]+/)
    .map((p) => p.replace(/^[•\-*\d.]+\s*/, '').trim())
    .filter(Boolean);
  if (parts.length <= 2 && rawDocs.length <= 165) {
    return { summaryValue: parts.join('; '), truncated: false, itemCount: parts.length };
  }
  const core: string[] = [];
  for (const p of parts) {
    if (core.length >= 2) break;
    core.push(p.length > 72 ? `${p.slice(0, 69).trimEnd()}...` : p);
  }
  const summaryValue = `${core.join('; ')} (nhóm giấy tờ chính; bấm Xem đủ hồ sơ để xem chi tiết).`;
  return {
    summaryValue: summaryValue.length <= 220 ? summaryValue : `${summaryValue.slice(0, 217).trimEnd()}...`,
    truncated: true,
    itemCount: parts.length,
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

  if (resolution.procedureCode === 'TTHC-HT-01' && fieldRes.field === 'FEE') {
    if (fieldRes.value && /đúng hạn/i.test(fieldRes.value)) {
      const s =
        'Nếu bạn đăng ký khai sinh lần đầu và đúng hạn (trong 60 ngày) thì được miễn lệ phí. ' +
        (fieldRes.unverifiedNote || 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.');
      return {
        summary: s.length <= 220 ? s : 'Nếu bạn đăng ký khai sinh lần đầu và đúng hạn thì được miễn lệ phí. Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.',
        conditions,
        truncatedDocs: false,
      };
    }
  }

  if (fieldRes.field === 'DOCUMENTS' && fieldRes.value) {
    const docSummary = summarizeDocumentsValue(fieldRes.value);
    const line = `Giấy tờ chính: ${docSummary.summaryValue}`;
    return {
      summary: line.length <= 220 ? line : `${line.slice(0, 217).trimEnd()}...`,
      conditions,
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
  return {
    summary: withDot.length <= 220 ? withDot : `${withDot.slice(0, 217).trimEnd()}...`,
    conditions,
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
    return `Thủ tục ${procLabel}: bạn mở Xem chi tiết để kiểm tra thành phần hồ sơ, lệ phí, thời hạn và nơi nộp.`;
  }
  const firstSentence = rawClean
    .split(/(?<=[.!?])\s+|\n+/)
    .find((s) => s.trim().length > 12 && !/^[1-5]\./.test(s.trim()) && !s.startsWith('Lưu ý'));
  if (firstSentence && firstSentence.length <= 210) {
    return firstSentence.trim();
  }
  const base = `Thủ tục ${procLabel}: bấm Xem chi tiết để xem các mục hồ sơ, lệ phí, thời hạn và nơi nộp.`;
  return base.length <= 220 ? base : base.slice(0, 220);
}

export function buildCompactChatAnswer(resolution: DirectAnswerResolution): CompactChatAnswer {
  const { flags, rawDecision, mode, blockedFields, resolvedFields } = resolution;

  // Guard 1: Safety / Emergency / HITL / ABSTAIN / Scenarios -> always keep exact authoritative text
  if (
    mode === 'SAFETY_BLOCKED' ||
    mode === 'EMERGENCY_SUPPORT' ||
    mode === 'HITL_OR_ABSTAIN' ||
    mode === 'SCENARIO_GUIDANCE'
  ) {
    const cleanText = cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText);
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
      summary: cleanText,
      essentialConditions: [],
      details: null,
      detailsButtonLabel: null,
      documentsTruncatedInSummary: false,
      sourceRefs: [],
      actions: [],
      pendingQuestion: resolution.pendingQuestion,
      suggestions: resolution.suggestions,
      ttsShortText: cleanText,
      ttsFullText: cleanText,
      copyText: cleanText,
      blockedFields,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      provenance: 'SAFETY_OR_SCENARIO',
    };
  }

  // Guard 2: Out-of-scope / weather -> short friendly message, zero procedure chips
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

  // Guard 3: Default-OFF compatibility mode (preserve legacy output while enforcing blocked-field guard)
  if (!flags.compactDirectAnswerEnabled) {
    const hasApprovedPublicHit =
      flags.publicCatalogCardEnabled && resolvedFields.some((r) => r.provenance === 'PUBLIC_CATALOG' && r.verified);
    if (!hasApprovedPublicHit) {
      const safeLegacy =
        blockedFields.length > 0
          ? sanitizeDetailsAgainstBlockedFields(
              resolution.legacyDisplayText || resolution.rawAnswerText,
              blockedFields,
              resolvedFields
            ) || buildUnverifiedHonestLine(blockedFields[0], resolution, resolvedFields[0])
          : cleanPlainCitizenText(resolution.legacyDisplayText || resolution.rawAnswerText);
      const unverifiedOverride =
        blockedFields.length > 0 && (rawDecision === 'CLARIFY' || resolution.rawDecision === 'ABSTAIN')
          ? blockedFields
              .map((f) => buildUnverifiedHonestLine(f, resolution, resolvedFields.find((r) => r.field === f)))
              .join('\n')
          : null;
      const finalLegacy = unverifiedOverride || safeLegacy;
      return {
        isCompactMode: false,
        isPublicCatalogCard: false,
        rawDecision,
        mode: blockedFields.length > 0 ? 'DIRECT_UNVERIFIED_HONEST' : mode,
        procedureCode: resolution.procedureCode,
        procedureName: resolution.procedureName,
        procedureKnown: resolution.procedureKnown,
        hideProcedureNameQuestion: resolution.hideProcedureNameQuestion,
        clarifyHeader:
          mode === 'NEED_PROCEDURE_CLARIFY'
            ? resolution.legacyDisplayText
            : resolution.hideProcedureNameQuestion
              ? null
              : 'Bạn đang cần làm thủ tục nào?',
        summary: finalLegacy,
        essentialConditions: [],
        details: null,
        detailsButtonLabel: null,
        documentsTruncatedInSummary: false,
        sourceRefs: [],
        actions: [],
        pendingQuestion: resolution.pendingQuestion,
        suggestions: resolution.suggestions,
        ttsShortText: finalLegacy,
        ttsFullText: finalLegacy,
        copyText: finalLegacy,
        blockedFields,
        isOfflineLocalCatalog: resolution.isOfflineLocalCatalog,
        offlineCatalogDate: resolution.offlineCatalogDate,
        provenance: blockedFields.length > 0 ? 'UNVERIFIED_HONEST' : 'LEGACY',
      };
    }
  }

  // Compact Direct Answer Mode (`compactDirectAnswerEnabled === true` OR approved Public Catalog card)
  if (mode === 'NEED_PROCEDURE_CLARIFY') {
    const header = buildDefaultClarifyHeader(resolution);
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
      pendingQuestion: 'WHICH_PROCEDURE',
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

  if (mode === 'OVERVIEW_COMPACT' || mode === 'LEGACY_PASSTHROUGH') {
    const summary = buildCompactOverviewSummary(resolution);
    const details = sanitizeDetailsAgainstBlockedFields(
      resolution.rawAnswerText || resolution.legacyDisplayText,
      blockedFields,
      resolvedFields
    );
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

  // DIRECT_FACT_ANSWER or DIRECT_UNVERIFIED_HONEST (single or multi-field)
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
    if (rf.verified) {
      const formatted = formatSingleVerifiedSummary(resolution, rf);
      summary = formatted.summary;
      essentialConditions = formatted.conditions;
      truncatedDocs = formatted.truncatedDocs;
    } else {
      summary = buildUnverifiedHonestLine(rf.field, resolution, rf);
    }
  } else {
    multiFieldLines = resolvedFields.map((rf) => {
      const label = FIELD_DISPLAY_LABELS[rf.field];
      const text = rf.verified
        ? rf.field === 'DOCUMENTS' && rf.value
          ? summarizeDocumentsValue(rf.value).summaryValue
          : cleanPlainCitizenText(rf.value || '')
        : buildUnverifiedHonestLine(rf.field, resolution, rf);
      return {
        field: rf.field,
        label,
        text,
        verified: rf.verified,
        provenance: rf.provenance,
      };
    });
    summary = multiFieldLines.map((l) => `${l.label}: ${l.text}`).join('\n');
    truncatedDocs = resolvedFields.some(
      (rf) => rf.field === 'DOCUMENTS' && rf.verified && rf.value && summarizeDocumentsValue(rf.value).truncated
    );
    essentialConditions = resolvedFields
      .map((rf) => rf.essentialCondition)
      .filter((c): c is string => Boolean(c));
  }

  // Strictly block unverified/conflicting/wrong-ward/unapproved facts from details & TTS
  const rawBodyForDetails =
    rawDecision === 'ANSWER' && resolution.rawAnswerText
      ? resolution.rawAnswerText
      : '';
  const sanitizedDetails =
    rawBodyForDetails && rawDecision === 'ANSWER'
      ? sanitizeDetailsAgainstBlockedFields(rawBodyForDetails, blockedFields, resolvedFields)
      : null;

  // Never show unapproved/conflicting details when all requested fields are blocked on CLARIFY
  const details =
    resolvedFields.every((rf) => !rf.verified) && rawDecision !== 'ANSWER'
      ? null
      : sanitizedDetails;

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
  if (resolvedFields.some((rf) => !rf.verified) && actions.length < 2) {
    actions.push({
      id: 'check-official-source',
      label: 'Kiểm tra nguồn công bố',
    });
  }

  const anyPublicCatalog = resolvedFields.some((rf) => rf.provenance === 'PUBLIC_CATALOG' && rf.verified);
  const anyRagVerified = resolvedFields.some((rf) => rf.provenance === 'RAG_VERIFIED' && rf.verified);
  const overallProvenance: CompactChatAnswer['provenance'] = anyRagVerified
    ? 'RAG_VERIFIED'
    : anyPublicCatalog
      ? 'PUBLIC_CATALOG'
      : 'UNVERIFIED_HONEST';

  const ttsShortText = cleanPlainCitizenText(summary);
  const ttsFullParts = [ttsShortText];
  if (essentialConditions.length > 0) {
    ttsFullParts.push(essentialConditions.join(' '));
  }
  if (details) {
    ttsFullParts.push(cleanPlainCitizenText(details));
  }
  const ttsFullText = ttsFullParts.filter(Boolean).join('\n\n');

  const copyParts = [summary];
  if (essentialConditions.length > 0) {
    copyParts.push(`Điều kiện áp dụng: ${essentialConditions.join('; ')}`);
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
    essentialConditions,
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
