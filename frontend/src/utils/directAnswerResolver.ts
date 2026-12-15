/**
 * Shared Direct Answer Grounding & Blocking Resolver (T05) for Web & Mobile.
 * Enforces Section 4.1–4.2 rules strictly:
 *  - Preserves rawDecision, citations, safety, HITL, ABSTAIN, and scenarios.
 *  - Never treats automated T02 audit (humanApproved=false) as human-signed-off.
 *  - Rejects wrong procedure vs explicit request, missing verified=true / sourceCode /
 *    procedureCode, wrong ward, negated timely phrases ("không đúng hạn"), and numbers ending in 0.
 *  - Blocks unverified/conflicting/wrong-ward/unapproved data across ALL surfaces & ALL 4 flag modes.
 */

import {
  advanceContextOnUserInput,
  resolvePostDecisionPresentation,
} from './chatContextFrame';
import {
  isSafetyBlockedReply,
  stripVietnameseAccents,
  type BotReplyContextSignal,
  type ChatPendingQuestion,
  type ContextTurnResolution,
  type PostDecisionPresentation,
  type PostDecisionSectionId,
  type VerifiedFactFieldKey,
} from './chatContextTypes';
import {
  parseChatIntent,
  type ParsedChatIntent,
} from './chatIntentParser';
import {
  DEFAULT_DIRECT_ANSWER_FLAGS,
  type DirectAnswerFeatureFlags,
} from './directAnswerFlags';
import {
  PUBLIC_CATALOG_FACTS,
  type PublicCatalogProcedureFacts,
} from './publicCatalogFacts';
import {
  resolveVerifiedFactLead,
  VERIFIED_LEGAL_DISCLAIMER,
} from './verifiedFactLead';
import {
  analyzeFeeSafetyForDisplay,
  detectFrustrationOrWaitingQuery,
  extractOfficialVerifiedPointer,
  isNoContextOrDeicticQuery,
  isWardScopeCompatible,
  validateCatalogFieldForDisplay,
  type ClarifyCandidateInput,
} from './answerFirstDisplay';

import { hasOfficerApproval, isConflictPendingFact, isSourceInventoryProcedure, lookupOfficialFact, type VerifiedOfficialSource } from './sourceVerifiedFacts';

export type FactProvenance =
  | 'RAG_VERIFIED'
  | 'PUBLIC_CATALOG'
  | 'SOURCE_VERIFIED'
  | 'UNVERIFIED_HONEST';

export type FactBlockReason =
  | 'PENDING_HUMAN_APPROVAL'
  | 'SOURCE_CONFLICT'
  | 'MISSING_SOURCE'
  | 'WARD_MISMATCH'
  | 'EXPIRED_OR_NO_VERSION'
  | 'MULTIPLE_CANDIDATES'
  | 'EXCLUDED_SCENARIO'
  | 'NOT_APPLICABLE'
  | 'NO_CITATION_OR_CLARIFY'
  | 'FLAG_DISABLED';

export type AnswerResolutionMode =
  | 'SAFETY_BLOCKED'
  | 'EMERGENCY_SUPPORT'
  | 'FRUSTRATION_WAIT_GUIDE'
  | 'GREETING_GUIDE'
  | 'SCENARIO_GUIDANCE'
  | 'PROXY_OR_REMOTE_GUIDANCE'
  | 'HITL_OR_ABSTAIN'
  | 'OUT_OF_SCOPE_WEATHER'
  | 'NO_CONTEXT_GUIDE'
  | 'NEED_PROCEDURE_CLARIFY'
  | 'DIRECT_FACT_ANSWER'
  | 'DIRECT_UNVERIFIED_HONEST'
  | 'OVERVIEW_COMPACT'
  | 'LEGACY_PASSTHROUGH';

export interface ResolvedFieldFact {
  field: VerifiedFactFieldKey;
  provenance: FactProvenance;
  verified: boolean;
  value: string | null;
  essentialCondition: string | null;
  unverifiedNote: string | null;
  sourceRef: string | null;
  blockReason?: FactBlockReason;
  officialSource?: VerifiedOfficialSource;
  partialScope?: boolean;
  pendingKind?: 'CONFLICT' | 'UNVERIFIED_REFERENCE';
  referenceText?: string | null;
}

export interface DirectAnswerResolution {
  mode: AnswerResolutionMode;
  rawDecision: string;
  flags: DirectAnswerFeatureFlags;
  parsedIntent: ParsedChatIntent;
  resolution: ContextTurnResolution;
  postPresentation: PostDecisionPresentation;
  procedureCode: string | null;
  procedureName: string | null;
  procedureKnown: boolean;
  suppressGuessedProcedure?: boolean;
  sourceReviewedFacts?: boolean;
  hideProcedureNameQuestion: boolean;
  requestedFields: VerifiedFactFieldKey[];
  resolvedFields: ResolvedFieldFact[];
  blockedFields: VerifiedFactFieldKey[];
  blockReasons: Partial<Record<VerifiedFactFieldKey, FactBlockReason>>;
  suppressUnverifiedInDetails: boolean;
  isOfflineLocalCatalog: boolean;
  offlineCatalogDate: string | null;
  activeWardScope: string;
  activeWardName: string;
  preferredSectionId: PostDecisionSectionId;
  pendingQuestion: ChatPendingQuestion;
  suggestions: string[];
  rawAnswerText: string;
  legacyDisplayText: string;
  disclaimer: string | null;
  previousBotAskedQuestion?: boolean;
  clarifyCandidates?: ClarifyCandidateInput[];
  officialPointer?: { url: string; reviewedDate: string } | null;
  catalogForDisplay?: Record<string, PublicCatalogProcedureFacts>;
}

export interface DirectAnswerResolverOptions {
  flags?: DirectAnswerFeatureFlags;
  activeWardScope?: string | null;
  activeWardName?: string | null;
  isOffline?: boolean;
  catalogOverrideForTest?: Record<string, PublicCatalogProcedureFacts>;
}

const FIELD_NAMES_VI: Record<VerifiedFactFieldKey, string> = {
  FEE: 'lệ phí',
  TIME: 'thời hạn giải quyết',
  DOCUMENTS: 'thành phần hồ sơ',
  LOCATION: 'nơi nộp hồ sơ',
};

const CHANNEL_LABELS_VI: Record<string, string> = {
  DIRECT: 'trực tiếp',
  ONLINE: 'trực tuyến',
  POSTAL: 'bưu chính',
};

const CHANNEL_ORDER = ['DIRECT', 'ONLINE', 'POSTAL'];

function formatJoinVietnameseList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} và ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`;
}

export function formatVietnameseChannelTime(raw: string): string {
  const cleaned = raw.trim().replace(/[.]+$/, '');
  if (!/\b(?:ONLINE|POSTAL|DIRECT)\s*:/i.test(cleaned)) {
    return cleaned;
  }

  // Split optional trailing conditions separated after channel block
  const parts = cleaned.split(/\s*\|\s*/);
  const channelMap = new Map<string, string>();
  const extraNotes: string[] = [];

  for (const part of parts) {
    const m = part.trim().match(/^(ONLINE|POSTAL|DIRECT)\s*:\s*(.+)$/i);
    if (!m) {
      if (part.trim()) extraNotes.push(part.trim());
      continue;
    }
    const key = m[1].toUpperCase();
    let val = m[2].trim();
    const dotSplit = val.match(/^([^.;]+?)(?:\.\s+(.+))$/);
    if (dotSplit && key === parts[parts.length - 1]?.trim().split(':')[0]?.trim().toUpperCase()) {
      val = dotSplit[1].trim();
      if (dotSplit[2]?.trim()) extraNotes.push(dotSplit[2].trim());
    }
    channelMap.set(key, val);
  }

  if (channelMap.size === 0) return cleaned;

  const grouped = new Map<string, string[]>();
  for (const ch of CHANNEL_ORDER) {
    const dur = channelMap.get(ch);
    if (!dur) continue;
    const normDur = dur.replace(/\s+/g, ' ').trim();
    const existing = grouped.get(normDur) || [];
    existing.push(CHANNEL_LABELS_VI[ch]);
    grouped.set(normDur, existing);
  }

  let formatted = '';
  if (grouped.size === 1) {
    const [[onlyDur, chLabels]] = Array.from(grouped.entries());
    formatted = `${onlyDur} (áp dụng cho nộp ${formatJoinVietnameseList(chLabels)})`;
  } else {
    formatted = Array.from(grouped.entries())
      .map(([dur, chLabels]) => `nộp ${formatJoinVietnameseList(chLabels)}: ${dur}`)
      .join('; ');
  }

  if (extraNotes.length > 0) {
    formatted = `${formatted}. ${extraNotes.join('. ')}`;
  }
  return formatted.trim();
}

export function buildBirthFeeUnverifiedMessage(wardName?: string | null): string {
  const wardLabel = (wardName || '').trim() || 'phường bạn';
  return `Mình chưa xác minh được mức lệ phí đăng ký khai sinh tại ${wardLabel}. Bạn có thể hỏi Bộ phận Một cửa để biết mức áp dụng nhé.`;
}

export interface FeeSafetyAnalysis {
  hasPositiveAmount: boolean;
  isExplicitFree: boolean;
  hasNegatedTimely: boolean;
  hasPositiveTimely: boolean;
}

export function analyzeFeeValueSafety(text: string): FeeSafetyAnalysis {
  return analyzeFeeSafetyForDisplay(text);
}

function normalizeRawDecision(reply?: BotReplyContextSignal | null): string {
  if (!reply) return 'UNKNOWN';
  if (reply.display?.rawDecision) return reply.display.rawDecision.trim().toUpperCase();
  if (reply.hitlQueued) return 'HITL';
  if (reply.needsClarification) return 'CLARIFY';
  if (reply.abstained) return 'ABSTAIN';
  return 'ANSWER';
}

function isWardCompatible(
  activeWardScope: string,
  candidateWardCode?: string | null,
  activeWardName?: string | null,
  rawText?: string | null
): boolean {
  return isWardScopeCompatible(activeWardScope, candidateWardCode, activeWardName, rawText);
}

const CONTEXTLESS_GENERIC_TOKENS = new Set([
  'vay', 'the', 'thi', 'con', 'a', 'nhi', 'nha', 'nhe', 'oi', 'cho', 'minh', 'toi',
  'em', 'anh', 'chi', 'hoi', 'biet', 'xem', 'giup', 'voi', 'lai', 'nua', 'them',
  'mat', 'ton', 'bao', 'lau', 'nhieu', 'may', 'ngay', 'gio', 'tieng', 'phut',
  'tuan', 'thang', 'thoi', 'han', 'gian', 'giai', 'quyet', 'tra', 'ket', 'qua',
  'le', 'phi', 'tien', 'gia', 'het', 'co', 'khong', 'duoc', 'phai', 'sao', 'gi',
  'can', 'mang', 'theo', 'chuan', 'bi', 'gom', 'nhung', 'thanh', 'phan', 'lam',
  'nop', 'tiep', 'nhan', 'o', 'dau', 'cho', 'nao', 'dia', 'chi', 'thu', 'tuc',
  'cai', 'do', 'nay', 'kia', 'cua', 'tat', 'ca', 'tong', 'cong', 'khoang', 'tam',
  'chung', 'di', 'ra', 'vao', 'nhanh', 'cham', 'hon', 'nhat', 'tu', 'van',
]);

/**
 * Returns true ONLY when the citizen asks for FEE/TIME/DOCUMENTS/LOCATION without
 * naming a procedure (or subject noun outside generic question words) and there is
 * NO active valid documentInFocus — regardless of whether backend RAG guessed a procedure.
 * Safety blocks (`permissionDenied`/`injectionBlocked`) and explicit scope redirects
 * always take precedence outside this helper.
 */
function isContextlessFactFollowUp(
  parsedIntent: ParsedChatIntent,
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): boolean {
  if (!resolution.localClarification || resolution.localClarification.pendingQuestion !== 'WHICH_PROCEDURE') {
    return false;
  }
  if (resolution.nextFrame.documentInFocus || parsedIntent.explicitProcedure.matchKind !== 'NONE') {
    return false;
  }
  if (isSafetyBlockedReply(reply)) {
    return false;
  }
  if (reply?.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')) {
    return false;
  }
  if (parsedIntent.isInternalStatsQuery || parsedIntent.isLostDocumentQuery) {
    return false;
  }
  if (parsedIntent.requestedFacts.length === 0) {
    return false;
  }

  const normalized = parsedIntent.qNoAccent
    .replace(/\b(?:ho\s+so|giay\s+to|thu\s+tuc)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return false;
  const remaining = normalized
    .split(' ')
    .filter((tok) => tok && !CONTEXTLESS_GENERIC_TOKENS.has(tok));
  return remaining.length === 0;
}

function resolveRagVerifiedField(
  field: VerifiedFactFieldKey,
  targetCode: string,
  explicitRequestedCode: string | null,
  resolution: ContextTurnResolution,
  reply: BotReplyContextSignal,
  activeWardScope: string,
  activeWardName: string,
  parsedIntent: ParsedChatIntent
): ResolvedFieldFact {
  // Block immediately if reply target procedure contradicts user's explicit request
  const replyProcCode =
    (reply.display?.verifiedProcedureCode || reply.resolvedProcedureCode || '').trim().toUpperCase() || null;
  if (explicitRequestedCode && replyProcCode && explicitRequestedCode !== replyProcCode) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: `Phản hồi trả về thuộc thủ tục khác (${replyProcCode}), không khớp thủ tục bạn hỏi (${explicitRequestedCode}).`,
      sourceRef: null,
      blockReason: 'SOURCE_CONFLICT',
    };
  }

  const hasStructuredMap = Boolean(
    reply.display?.verifiedFacts &&
      Object.prototype.hasOwnProperty.call(reply.display.verifiedFacts, field)
  );
  const structured = hasStructuredMap ? reply.display?.verifiedFacts?.[field] : undefined;

  // Strict structured fact validation: if structured metadata is provided for the field,
  // EVERY required provenance attribute MUST pass (no silent scrape fallback when metadata is invalid!)
  if (hasStructuredMap) {
    if (!structured || structured.verified !== true) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Dữ kiện ${FIELD_NAMES_VI[field]} chưa có xác nhận hợp lệ (verified=true).`,
        sourceRef: null,
        blockReason: 'MISSING_SOURCE',
      };
    }

    const structuredSource =
      structured.sourceCodes?.filter((s) => Boolean(s && s.trim())).join(', ') ||
      structured.sourceCode?.trim() ||
      structured.sourceTitle?.trim() ||
      '';
    if (!structuredSource) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Dữ kiện ${FIELD_NAMES_VI[field]} thiếu mã nguồn đối chiếu.`,
        sourceRef: null,
        blockReason: 'MISSING_SOURCE',
      };
    }

    const structuredProc = structured.procedureCode?.trim().toUpperCase() || '';
    if (!structuredProc || structuredProc !== targetCode || (explicitRequestedCode && structuredProc !== explicitRequestedCode)) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Dữ kiện ${FIELD_NAMES_VI[field]} thiếu mã thủ tục hoặc không khớp thủ tục đang hỏi.`,
        sourceRef: null,
        blockReason: 'SOURCE_CONFLICT',
      };
    }

    if (!isWardCompatible(activeWardScope, structured.wardScope, activeWardName, structured.value)) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Chưa xác minh được ${FIELD_NAMES_VI[field]} cho đúng địa bàn ${activeWardName}.`,
        sourceRef: null,
        blockReason: 'WARD_MISMATCH',
      };
    }
  }

  const citations = (reply.citations || []).filter(
    (c) =>
      c.chunkCode?.trim() &&
      (!c.procedureCode || c.procedureCode.trim().toUpperCase() === targetCode)
  );

  if (citations.length === 0 && !structured) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: `Chưa có nguồn trích dẫn xác minh cho ${FIELD_NAMES_VI[field]}.`,
      sourceRef: null,
      blockReason: 'MISSING_SOURCE',
    };
  }

  for (const c of citations) {
    const citText = c.content || c.excerpt || '';
    if (!isWardCompatible(activeWardScope, c.wardCode, activeWardName, citText)) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Nguồn dẫn thuộc địa bàn khác với ${activeWardName}.`,
        sourceRef: null,
        blockReason: 'WARD_MISMATCH',
      };
    }
  }

  let value: string | null = null;
  let sourceRef: string | null = null;
  let essentialCondition: string | null = null;
  let unverifiedNote: string | null = null;

  if (structured && structured.verified === true) {
    const structuredVal = structured.value?.trim() || '';
    if (structuredVal && structuredVal !== 'chưa xác minh') {
      value = structuredVal;
      sourceRef =
        structured.sourceCodes?.filter(Boolean).join(', ') ||
        structured.sourceCode?.trim() ||
        structured.sourceTitle?.trim() ||
        null;
    }
  } else {
    const singleFieldResolution: ContextTurnResolution = {
      ...resolution,
      nextFrame: {
        ...resolution.nextFrame,
        documentInFocus: resolution.nextFrame.documentInFocus || {
          procedureCode: targetCode,
          procedureName: targetCode,
          documentType: null,
        },
        requestedFact: field,
        requestedFacts: [field],
      },
    };
    const factLead = resolveVerifiedFactLead(singleFieldResolution, reply);
    if (factLead?.factVerified && factLead.displayTextOverride) {
      const firstLine = factLead.displayTextOverride.split('\n')[0] || '';
      const extracted = firstLine.replace(/^\*\*[^:]+:\*\*\s*/, '').trim();
      if (extracted && extracted !== 'chưa xác minh') {
        value = extracted;
      }
      const srcLine = factLead.displayTextOverride
        .split('\n')
        .find((l) => l.includes('Nguồn đối chiếu:'));
      sourceRef = srcLine ? srcLine.replace(/^.*Nguồn đối chiếu:\*\*\s*/, '').trim() : null;
    }
  }

  // If a combined TIME metadata blob includes procedure preamble or an embedded unrequested fee clause,
  // extract only the clean processing-time clause and convert technical channel codes to Vietnamese.
  if (field === 'TIME' && value) {
    const timeClauseMatch = value.match(/Thời hạn giải quyết\s*:\s*([\s\S]+?)(?=(?:\.\s*|\s+)(?:Mức\s*phí|Lệ\s*phí)\s*(?:\/\s*lệ\s*phí)?\s*:|$)/i);
    if (timeClauseMatch && timeClauseMatch[1]?.trim()) {
      value = timeClauseMatch[1].trim().replace(/[.]+$/, '');
    } else {
      const strippedFeeTail = value
        .replace(/(?:[.;]\s*|\s+)(?:Mức\s*phí|Lệ\s*phí)(?:\s*\/\s*lệ\s*phí)?\s*:[\s\S]*$/i, '')
        .trim();
      if (strippedFeeTail) {
        value = strippedFeeTail.replace(/[.]+$/, '');
      }
    }
    value = formatVietnameseChannelTime(value);
  }

  if (!value || !sourceRef || sourceRef === 'chưa xác minh') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: `Chưa xác minh được ${FIELD_NAMES_VI[field]} từ nguồn trích dẫn hợp lệ.`,
      sourceRef: null,
      blockReason: 'MISSING_SOURCE',
    };
  }

  // Birth registration fee integrity: never treat positive amounts ending in 0 or "lần đầu" as free;
  // never treat "không đúng hạn" as timely exemption; block free claims lacking "đúng hạn" / "60 ngày".
  if (targetCode === 'TTHC-HT-01' && field === 'FEE') {
    const citTextAll = citations.map((c) => c.content || c.excerpt || '').join(' ');
    const feeCheck = analyzeFeeValueSafety(value);
    const citCheck = analyzeFeeValueSafety(citTextAll);

    if (parsedIntent.conditions.overdue && feeCheck.isExplicitFree) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote:
          'Mức lệ phí khi đăng ký khai sinh quá hạn tại địa phương bạn hiện chưa xác minh được từ nguồn đã duyệt.',
        sourceRef: null,
        blockReason: 'SOURCE_CONFLICT',
      };
    }

    if (feeCheck.isExplicitFree) {
      const timelyConfirmed = feeCheck.hasPositiveTimely || (!feeCheck.hasNegatedTimely && citCheck.hasPositiveTimely);
      if (!timelyConfirmed) {
        return {
          field,
          provenance: 'UNVERIFIED_HONEST',
          verified: false,
          value: null,
          essentialCondition: null,
          unverifiedNote: buildBirthFeeUnverifiedMessage(activeWardName),
          sourceRef: null,
          blockReason: 'SOURCE_CONFLICT',
        };
      }
      value = 'Miễn lệ phí khi đăng ký khai sinh lần đầu đúng hạn';
      essentialCondition = 'Áp dụng khi đăng ký đúng hạn trong thời hạn 60 ngày kể từ ngày sinh.';
      unverifiedNote = 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.';
    }
  }

  // TTHC-HT-04 per-copy vs whole dossier ambiguity
  if (targetCode === 'TTHC-HT-04' && field === 'FEE' && parsedIntent.conditions.perCopyVsWholeDossier) {
    const valNoAcc = stripVietnameseAccents(value);
    if (!/(ban sao|moi ban|trang)/.test(valNoAcc)) {
      essentialCondition = 'Cần đối chiếu cách thu theo từng bản sao hay theo lượt hồ sơ tại địa phương.';
    }
  }

  return {
    field,
    provenance: 'RAG_VERIFIED',
    verified: true,
    value,
    essentialCondition,
    unverifiedNote,
    sourceRef,
  };
}

function resolvePublicCatalogField(
  field: VerifiedFactFieldKey,
  targetCode: string,
  parsedIntent: ParsedChatIntent,
  reply: BotReplyContextSignal | null | undefined,
  activeWardScope: string,
  flags: DirectAnswerFeatureFlags,
  catalog: Record<string, PublicCatalogProcedureFacts>
): ResolvedFieldFact {
  if (!flags.publicCatalogCardEnabled) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'FLAG_DISABLED',
    };
  }

  if (
    parsedIntent.isLostDocumentQuery ||
    parsedIntent.action === 'RE_REGISTER' ||
    parsedIntent.action === 'COPY_EXTRACT' ||
    parsedIntent.conditions.hasForeignElement ||
    parsedIntent.isMultiProcedureQuery ||
    parsedIntent.hasNegationOrConflict
  ) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'EXCLUDED_SCENARIO',
    };
  }

  const proc = catalog[targetCode];
  if (!proc) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'MISSING_SOURCE',
    };
  }

  const serverSuggestions = (reply?.suggestions || []).map((s) => stripVietnameseAccents(s)).filter(Boolean);
  if (serverSuggestions.length > 1) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'MULTIPLE_CANDIDATES',
    };
  }
  if (serverSuggestions.length === 1) {
    const canon = stripVietnameseAccents(proc.procedureName).replace(/^thu tuc\s+/, '').trim();
    const sug = serverSuggestions[0].replace(/^thu tuc\s+/, '').trim();
    if (sug !== canon && !canon.includes(sug)) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: null,
        sourceRef: null,
        blockReason: 'MULTIPLE_CANDIDATES',
      };
    }
  }

  if (!proc.catalogVersion || !proc.reviewedDate || proc.catalogStatus === 'PENDING_VERIFICATION') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'EXPIRED_OR_NO_VERSION',
    };
  }

  if (proc.catalogStatus === 'OUT_OF_WARD_SCOPE') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'WARD_MISMATCH',
    };
  }

  const validated = validateCatalogFieldForDisplay(proc, field, {
    activeWardScope,
    overdue: Boolean(parsedIntent.conditions.overdue),
  });
  if (!validated.valid) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: validated.essentialCondition,
      unverifiedNote: validated.unverifiedNote,
      sourceRef: validated.sourceRef,
      blockReason: validated.blockReason,
    };
  }

  return {
    field,
    provenance: 'PUBLIC_CATALOG',
    verified: true,
    value: validated.value,
    essentialCondition: validated.essentialCondition,
    unverifiedNote: validated.unverifiedNote,
    sourceRef: validated.sourceRef,
  };
}

export function resolveDirectAnswer(
  inputResolutionOrQuestion: ContextTurnResolution | string,
  reply?: BotReplyContextSignal | null,
  options: DirectAnswerResolverOptions = {}
): DirectAnswerResolution {
  const flags = options.flags ?? DEFAULT_DIRECT_ANSWER_FLAGS;
  const activeWardScope = options.activeWardScope || reply?.activeWardCode || 'AN_GIANG_WARD';
  const activeWardName = options.activeWardName || 'phường của bạn';
  const catalog = options.catalogOverrideForTest ?? PUBLIC_CATALOG_FACTS;

  const resolution =
    typeof inputResolutionOrQuestion === 'string'
      ? advanceContextOnUserInput(
          {
            goal: null,
            activeScenario: null,
            documentInFocus: null,
            requestedFact: null,
            confirmedFacts: {},
            pendingQuestion: null,
            turnCount: 0,
            wardScope: activeWardScope,
          },
          inputResolutionOrQuestion,
          activeWardScope
        )
      : inputResolutionOrQuestion;

  const parsedIntent = parseChatIntent(resolution.outboundQuery || '');
  const rawDecision = normalizeRawDecision(reply);
  const postPresentation = resolvePostDecisionPresentation(resolution, reply);
  const rawAnswerText = (reply?.display?.displayText || reply?.answer || '').trim();
  const legacyDisplayText = postPresentation.displayTextOverride || rawAnswerText;

  const hasDisclaimer =
    rawAnswerText.includes(VERIFIED_LEGAL_DISCLAIMER) ||
    legacyDisplayText.includes(VERIFIED_LEGAL_DISCLAIMER);
  const disclaimer = hasDisclaimer ? VERIFIED_LEGAL_DISCLAIMER : null;

  const explicitRequestedCode =
    parsedIntent.explicitProcedure.primary?.procedureCode?.trim().toUpperCase() ||
    resolution.nextFrame.documentInFocus?.procedureCode?.trim().toUpperCase() ||
    null;

  const replyProcCode =
    reply?.display?.verifiedProcedureCode?.trim().toUpperCase() ||
    reply?.resolvedProcedureCode?.trim().toUpperCase() ||
    reply?.citations?.find((c) => c.procedureCode)?.procedureCode?.trim().toUpperCase() ||
    null;

  // Always prefer user's explicit procedure if present so mismatches are detected & blocked cleanly
  const normalizedCode = explicitRequestedCode || replyProcCode || null;
  const catalogProc = normalizedCode ? catalog[normalizedCode] || null : null;
  const procedureName =
    resolution.nextFrame.documentInFocus?.procedureName ||
    parsedIntent.explicitProcedure.primary?.procedureName ||
    catalogProc?.procedureName ||
    null;

  const distinctReplyCodes = Array.from(
    new Set(
      (reply?.citations || [])
        .map((c) => c.procedureCode?.trim().toUpperCase())
        .filter((c): c is string => Boolean(c))
    )
  );
  const hasUnambiguousExactProcedure = Boolean(
    parsedIntent.explicitProcedure.matchKind === 'EXACT_NAME' &&
      parsedIntent.explicitProcedure.matchedCodes.length === 1 &&
      !parsedIntent.isMultiProcedureQuery
  );
  const isMultiCandidateClarify =
    rawDecision === 'CLARIFY' &&
    !hasUnambiguousExactProcedure &&
    (reply?.abstentionReason === 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR' || distinctReplyCodes.length >= 2);

  const procedureKnown = Boolean(
    normalizedCode &&
      !parsedIntent.isMultiProcedureQuery &&
      parsedIntent.explicitProcedure.matchKind !== 'AMBIGUOUS' &&
      !isMultiCandidateClarify
  );

  const requestedFields: VerifiedFactFieldKey[] =
    parsedIntent.requestedFacts.length > 0
      ? parsedIntent.requestedFacts
      : resolution.nextFrame.requestedFacts && resolution.nextFrame.requestedFacts.length > 0
        ? resolution.nextFrame.requestedFacts
        : resolution.nextFrame.requestedFact === 'FEE' ||
            resolution.nextFrame.requestedFact === 'TIME' ||
            resolution.nextFrame.requestedFact === 'DOCUMENTS' ||
            resolution.nextFrame.requestedFact === 'LOCATION'
          ? [resolution.nextFrame.requestedFact]
          : [];

  if (requestedFields.length === 0 && isSourceInventoryProcedure(explicitRequestedCode) && !postPresentation.scenarioMatched &&
      /\b(mien|khong thu|ton tien|mat tien)\b/.test(parsedIntent.qNoAccent)) {
    requestedFields.push('FEE');
  }

  if (isSafetyBlockedReply(reply)) {
    return {
      mode: 'SAFETY_BLOCKED',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: requestedFields,
      blockReasons: {},
      suppressUnverifiedInDetails: true,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
    };
  }

  const isEmergencyFromOverride = Boolean(
    !postPresentation.scenarioMatched &&
      postPresentation.displayTextOverride &&
      /HỖ TRỢ KHẨN CẤP|\b(?:113|114|115)\b/.test(postPresentation.displayTextOverride)
  );
  const isEmergencyFromReply = Boolean(
    !postPresentation.scenarioMatched &&
      !procedureKnown &&
      /HỖ TRỢ KHẨN CẤP|\b(?:113|114|115)\b/.test(rawAnswerText || legacyDisplayText)
  );
  if (isEmergencyFromOverride || isEmergencyFromReply) {
    return {
      mode: 'EMERGENCY_SUPPORT',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  if (detectFrustrationOrWaitingQuery(parsedIntent.qNoAccent)) {
    return {
      mode: 'FRUSTRATION_WAIT_GUIDE',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: Boolean(options.isOffline),
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  if (resolution.contextResetReason === 'SMALL_TALK' && !procedureKnown) {
    return {
      mode: 'GREETING_GUIDE',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: Boolean(options.isOffline),
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: reply?.suggestions ?? [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  const isWeatherQuery =
    /(thoi tiet|du bao thoi tiet|nhiet do|troi hom nay|mua hay nang|nang hay mua|mua khong|nang khong)/.test(
      parsedIntent.qNoAccent
    );
  const isScopeRedirect =
    Boolean(reply?.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')) ||
    parsedIntent.isInternalStatsQuery ||
    resolution.contextResetReason === 'OUT_OF_SCOPE';
  if ((isWeatherQuery || isScopeRedirect) && (!reply || reply.abstained || rawDecision === 'ABSTAIN' || rawDecision === 'CLARIFY')) {
    return {
      mode: 'OUT_OF_SCOPE_WEATHER',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  const inSourceInventory = procedureKnown && isSourceInventoryProcedure(normalizedCode);
  const sourceReviewedFacts = inSourceInventory &&
    (requestedFields.length > 0 || (!postPresentation.scenarioMatched && !parsedIntent.isProxyRequest && !parsedIntent.isRemoteRequest));

  const opensScenario = resolution.nextFrame.pendingQuestion === null &&
    postPresentation.pendingQuestionSignal != null &&
    parsedIntent.explicitProcedure.matchKind !== 'EXACT_NAME' &&
    !requestedFields.includes('FEE') && !requestedFields.includes('TIME');

  if (postPresentation.scenarioMatched && (!(sourceReviewedFacts && requestedFields.length > 0) || opensScenario)) {
    return {
      mode: 'SCENARIO_GUIDANCE',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: normalizedCode,
      procedureName,
      procedureKnown,
      hideProcedureNameQuestion: true,
      requestedFields,
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: postPresentation.preferredSectionId,
      pendingQuestion: postPresentation.pendingQuestionSignal ?? resolution.nextFrame.pendingQuestion,
      suggestions: postPresentation.overrideSuggestions ?? reply?.suggestions ?? [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  if (isContextlessFactFollowUp(parsedIntent, resolution, reply)) {
    return {
      mode: 'NEED_PROCEDURE_CLARIFY',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      suppressGuessedProcedure: true,
      hideProcedureNameQuestion: false,
      requestedFields,
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: postPresentation.preferredSectionId,
      pendingQuestion: 'WHICH_PROCEDURE',
      suggestions:
        resolution.localClarification?.suggestions ??
        (postPresentation.overrideSuggestions && postPresentation.overrideSuggestions.length > 0
          ? postPresentation.overrideSuggestions
          : []),
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
      catalogForDisplay: catalog,
    };
  }

  const rawNoAcc = stripVietnameseAccents(rawAnswerText);
  const isGenericNoContextOfflineAbstain =
    rawDecision === 'ABSTAIN' &&
    !reply?.hitlQueued &&
    !procedureKnown &&
    isNoContextOrDeicticQuery(parsedIntent.qNoAccent, false, requestedFields) &&
    !/(chua du can cu|khong du can cu|ngoai pham vi|chuyen can bo|khong co quyen)/i.test(rawNoAcc);

  if (
    rawDecision === 'HITL' ||
    reply?.hitlQueued ||
    (rawDecision === 'ABSTAIN' && !procedureKnown && !isGenericNoContextOfflineAbstain)
  ) {
    return {
      mode: 'HITL_OR_ABSTAIN',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: null,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    };
  }

  if (!procedureKnown || parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS') {
    const clarifyCandidates: ClarifyCandidateInput[] = [];
    const seenCand = new Set<string>();
    for (const cit of reply?.citations || []) {
      const code = cit.procedureCode?.trim().toUpperCase();
      if (!code || seenCand.has(code)) continue;
      seenCand.add(code);
      clarifyCandidates.push({
        procedureCode: code,
        procedureName: cit.procedureName || catalog[code]?.procedureName || code,
        content: cit.content || null,
      });
    }
    for (const mc of parsedIntent.explicitProcedure.matchedCodes || []) {
      const code = mc.trim().toUpperCase();
      if (!code || seenCand.has(code)) continue;
      seenCand.add(code);
      clarifyCandidates.push({
        procedureCode: code,
        procedureName: catalog[code]?.procedureName || code,
      });
    }
    if (
      reply?.abstentionReason === 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR' &&
      clarifyCandidates.length < 2 &&
      Array.isArray(reply.suggestions)
    ) {
      for (const sug of reply.suggestions) {
        const cleanSug = stripVietnameseAccents(sug.replace(/^[^\p{L}\p{N}]+\s*/u, '').trim());
        const matchedProc = Object.values(catalog).find(
          (p) => stripVietnameseAccents(p.procedureName) === cleanSug
        );
        if (matchedProc && !seenCand.has(matchedProc.procedureCode)) {
          seenCand.add(matchedProc.procedureCode);
          clarifyCandidates.push({
            procedureCode: matchedProc.procedureCode,
            procedureName: matchedProc.procedureName,
          });
        }
      }
    }

    const noContextFallback =
      clarifyCandidates.length < 2 &&
      parsedIntent.explicitProcedure.matchKind !== 'AMBIGUOUS' &&
      isNoContextOrDeicticQuery(parsedIntent.qNoAccent, false, requestedFields);

    if (noContextFallback) {
      return {
        mode: 'NO_CONTEXT_GUIDE',
        rawDecision,
        flags,
        parsedIntent,
        resolution,
        postPresentation,
        procedureCode: null,
        procedureName: null,
        procedureKnown: false,
        hideProcedureNameQuestion: true,
        requestedFields,
        resolvedFields: [],
        blockedFields: [],
        blockReasons: {},
        suppressUnverifiedInDetails: false,
        isOfflineLocalCatalog: Boolean(options.isOffline),
        offlineCatalogDate: null,
        activeWardScope,
        activeWardName,
        preferredSectionId: postPresentation.preferredSectionId,
        pendingQuestion: null,
        suggestions: postPresentation.overrideSuggestions ?? reply?.suggestions ?? [],
        rawAnswerText,
        legacyDisplayText,
        disclaimer: null,
        previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
      };
    }

    return {
      mode: 'NEED_PROCEDURE_CLARIFY',
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: null,
      procedureName: null,
      procedureKnown: false,
      hideProcedureNameQuestion: false,
      requestedFields,
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: false,
      isOfflineLocalCatalog: false,
      offlineCatalogDate: null,
      activeWardScope,
      activeWardName,
      preferredSectionId: postPresentation.preferredSectionId,
      pendingQuestion: clarifyCandidates.length >= 2 ? null : 'WHICH_PROCEDURE',
      suggestions: postPresentation.overrideSuggestions ?? reply?.suggestions ?? [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
      clarifyCandidates,
      catalogForDisplay: catalog,
    };
  }

  const isServerAnswer =
    Boolean(reply) &&
    !reply?.abstained &&
    !reply?.needsClarification &&
    rawDecision === 'ANSWER';

function stripSectionMarkupForRef(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2')
    .replace(/\[[A-Za-z0-9_\-]+\]/g, '')
    .replace(/\b[A-Z]{2,5}-(?:[A-Z0-9]+-)*\d+(?:_V\d+_[A-Z_]+|_LEGAL_BASIS|_OVERVIEW|_CONDITIONS|_PROCESS_STEP|_TIME_FEE|_CHUNK_\d+)\b/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractPendingRagReferenceText(
  field: VerifiedFactFieldKey,
  targetCode: string,
  reply: BotReplyContextSignal | null | undefined,
  activeWardScope: string,
  activeWardName: string,
  isOffline?: boolean
): string | null {
  if (!reply || reply.abstained || reply.needsClarification) return null;
  const rawDecision = normalizeRawDecision(reply);
  const fp = (
    reply as {
      fiveParts?: {
        requiredDocuments?: string[];
        receivingOffice?: string;
        processingTime?: string;
        feeInfo?: string;
      };
    }
  ).fiveParts;
  if (rawDecision !== 'ANSWER' && !(isOffline && fp)) return null;

  const replyProcCode =
    (reply.display?.verifiedProcedureCode || reply.resolvedProcedureCode || '').trim().toUpperCase() || null;
  if (replyProcCode && replyProcCode !== targetCode) return null;

  const cits = reply.citations || [];
  if (
    cits.length > 0 &&
    cits.some((c) => c.procedureCode && c.procedureCode.trim().toUpperCase() !== targetCode) &&
    !cits.some((c) => c.procedureCode && c.procedureCode.trim().toUpperCase() === targetCode)
  ) {
    return null;
  }
  for (const c of cits) {
    const citText = c.content || c.excerpt || '';
    if (!isWardCompatible(activeWardScope, c.wardCode, activeWardName, citText)) {
      return null;
    }
  }

  const structuredVal = reply.display?.verifiedFacts?.[field]?.value?.trim();
  if (structuredVal && structuredVal !== 'chưa xác minh') {
    if (!isWardCompatible(activeWardScope, reply.display?.verifiedFacts?.[field]?.wardScope, activeWardName, structuredVal)) {
      return null;
    }
    return stripSectionMarkupForRef(structuredVal);
  }

  if (fp) {
    if (field === 'DOCUMENTS' && Array.isArray(fp.requiredDocuments) && fp.requiredDocuments.length > 0) {
      return stripSectionMarkupForRef(fp.requiredDocuments.map((d: string) => `• ${d}`).join('\n'));
    }
    if (field === 'LOCATION' && fp.receivingOffice?.trim()) {
      return stripSectionMarkupForRef(fp.receivingOffice);
    }
    if (field === 'TIME' && fp.processingTime?.trim()) {
      return stripSectionMarkupForRef(fp.processingTime);
    }
    if (field === 'FEE' && fp.feeInfo?.trim()) {
      return stripSectionMarkupForRef(fp.feeInfo);
    }
  }

  const rawText = (reply.display?.displayText || reply.answer || '').trim();
  if (!rawText) return null;

  const extractSection = (headerRe: RegExp): string | null => {
    const m = rawText.match(headerRe);
    if (!m || !m[1]) return null;
    const cleaned = stripSectionMarkupForRef(m[1]);
    return cleaned || null;
  };

  if (field === 'DOCUMENTS') {
    const sec = extractSection(
      /(?:^|\n)\s*(?:[1-5]\.\s*)?THÀNH PHẦN HỒ SƠ\s*:?\s*\n?([\s\S]*?)(?=\n\s*[1-5]\.\s*[A-ZĐÀ-Ỹ]|$)/i
    );
    if (sec) return sec;
  } else if (field === 'LOCATION') {
    const sec = extractSection(
      /(?:^|\n)\s*(?:[1-5]\.\s*)?NƠI TIẾP NHẬN(?:\s*&\s*XỬ LÝ)?\s*:?\s*\n?([\s\S]*?)(?=\n\s*[1-5]\.\s*[A-ZĐÀ-Ỹ]|$)/i
    );
    if (sec) return sec;
  } else if (field === 'TIME') {
    const sec = extractSection(
      /(?:^|\n)\s*(?:[1-5]\.\s*)?THỜI HẠN GIẢI QUYẾT(?:\s*&\s*LỆ PHÍ)?\s*:?\s*\n?([\s\S]*?)(?=\n\s*[1-5]\.\s*[A-ZĐÀ-Ỹ]|$)/i
    );
    if (sec) return sec;
  } else if (field === 'FEE') {
    const sec =
      extractSection(/(?:^|\n)\s*[•\-*]?\s*(?:Lệ phí|Mức phí)\s*:\s*([^\n]+)/i) ||
      extractSection(
        /(?:^|\n)\s*(?:[1-5]\.\s*)?LỆ PHÍ(?:\s*&\s*ĐỐI TƯỢNG MIỄN GIẢM)?\s*:?\s*\n?([\s\S]*?)(?=\n\s*[1-5]\.\s*[A-ZĐÀ-Ỹ]|$)/i
      );
    if (sec) return sec;
  }

  const cleanedAll = stripSectionMarkupForRef(rawText);
  return cleanedAll || null;
}

  if (sourceReviewedFacts && normalizedCode) {
    const fields: VerifiedFactFieldKey[] = requestedFields.length ? requestedFields : ['DOCUMENTS', 'LOCATION'];
    const resolvedFields: ResolvedFieldFact[] = fields.map((field) => {
      const reviewed = explicitRequestedCode
        ? lookupOfficialFact(normalizedCode, field, parsedIntent.qNoAccent, activeWardScope)
        : { status: 'PENDING', checkPolicy: false, isConflict: isConflictPendingFact(normalizedCode, field) } as const;
      if (explicitRequestedCode && hasOfficerApproval(catalogProc?.fields[field]) &&
          !(reviewed.status === 'PENDING' && reviewed.checkPolicy)) {
        const approved = resolvePublicCatalogField(
          field, normalizedCode, parsedIntent, reply, activeWardScope, flags, catalog
        );
        if (approved.verified) return approved;
      }
      if (reviewed.status === 'SOURCE_VERIFIED') {
        const { value, source } = reviewed.fact;
        return {
          field,
          provenance: 'SOURCE_VERIFIED',
          verified: true,
          value,
          essentialCondition: source.condition,
          unverifiedNote: null,
          sourceRef: source.reference,
          officialSource: source,
          partialScope: reviewed.partialScope,
        };
      }
      const pendingKind: 'CONFLICT' | 'UNVERIFIED_REFERENCE' =
        reviewed.isConflict || reviewed.checkPolicy ? 'CONFLICT' : 'UNVERIFIED_REFERENCE';
      const referenceText =
        pendingKind === 'UNVERIFIED_REFERENCE'
          ? extractPendingRagReferenceText(
              field,
              normalizedCode,
              reply,
              activeWardScope,
              activeWardName,
              options.isOffline
            )
          : null;
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: reviewed.checkPolicy
          ? 'Chính sách lệ phí qua VNeID theo Thông tư 29/2026/TT-BTC đã hết thời hạn áp dụng hoặc chưa rõ hiệu lực; bạn nên kiểm tra chính sách hiện hành về lệ phí và hỏi bộ phận Một cửa.'
          : null,
        sourceRef: null,
        blockReason: 'PENDING_HUMAN_APPROVAL',
        pendingKind,
        referenceText,
      };
    });
    const source = resolvedFields.find((field) => field.officialSource)?.officialSource;
    const hasVerifiedOrRef = resolvedFields.some((field) => field.verified || Boolean(field.referenceText));
    return {
      mode: requestedFields.length === 0
        ? parsedIntent.isProxyRequest || parsedIntent.isRemoteRequest ? 'PROXY_OR_REMOTE_GUIDANCE' : 'OVERVIEW_COMPACT'
        : hasVerifiedOrRef ? 'DIRECT_FACT_ANSWER' : 'DIRECT_UNVERIFIED_HONEST',
      rawDecision, flags, parsedIntent, resolution, postPresentation,
      procedureCode: normalizedCode, procedureName, procedureKnown,
      sourceReviewedFacts: true,
      hideProcedureNameQuestion: true,
      requestedFields, resolvedFields,
      blockedFields: resolvedFields.filter((field) => !field.verified).map((field) => field.field),
      blockReasons: Object.fromEntries(resolvedFields.flatMap((field) => field.blockReason ? [[field.field, field.blockReason]] : [])),
      suppressUnverifiedInDetails: resolvedFields.some((field) => !field.verified && field.pendingKind === 'CONFLICT'),
      isOfflineLocalCatalog: Boolean(options.isOffline),
      offlineCatalogDate: source?.accessedOn ?? null,
      activeWardScope, activeWardName,
      preferredSectionId: postPresentation.preferredSectionId,
      pendingQuestion: null, suggestions: [],
      rawAnswerText, legacyDisplayText, disclaimer,
      officialPointer: source ? { url: source.url, reviewedDate: source.accessedOn }
        : extractOfficialVerifiedPointer(catalogProc),
    };
  }

  if (requestedFields.length === 0) {
    const isHowToOverview = Boolean(parsedIntent.isHowToIntent);
    const mode: AnswerResolutionMode =
      parsedIntent.isProxyRequest || parsedIntent.isRemoteRequest
        ? 'PROXY_OR_REMOTE_GUIDANCE'
        : flags.compactDirectAnswerEnabled || isHowToOverview
          ? 'OVERVIEW_COMPACT'
          : 'LEGACY_PASSTHROUGH';
    return {
      mode,
      rawDecision,
      flags,
      parsedIntent,
      resolution,
      postPresentation,
      procedureCode: normalizedCode,
      procedureName,
      procedureKnown: true,
      hideProcedureNameQuestion: true,
      requestedFields: [],
      resolvedFields: [],
      blockedFields: [],
      blockReasons: {},
      suppressUnverifiedInDetails: Boolean(options.isOffline),
      isOfflineLocalCatalog: Boolean(options.isOffline && !isServerAnswer),
      offlineCatalogDate: catalogProc?.reviewedDate || null,
      activeWardScope,
      activeWardName,
      preferredSectionId: postPresentation.preferredSectionId,
      pendingQuestion: null,
      suggestions: [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer,
      previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
      officialPointer: extractOfficialVerifiedPointer(catalogProc),
    };
  }

  const resolvedFields: ResolvedFieldFact[] = [];
  const blockedFields: VerifiedFactFieldKey[] = [];
  const blockReasons: Partial<Record<VerifiedFactFieldKey, FactBlockReason>> = {};

  for (const field of requestedFields) {
    let fieldRes: ResolvedFieldFact;
    if (isServerAnswer && reply) {
      fieldRes = resolveRagVerifiedField(
        field,
        normalizedCode!,
        explicitRequestedCode,
        resolution,
        reply,
        activeWardScope,
        activeWardName,
        parsedIntent
      );
      if (!fieldRes.verified && flags.publicCatalogCardEnabled && fieldRes.blockReason !== 'WARD_MISMATCH' && fieldRes.blockReason !== 'SOURCE_CONFLICT') {
        const catTry = resolvePublicCatalogField(
          field,
          normalizedCode!,
          parsedIntent,
          reply,
          activeWardScope,
          flags,
          catalog
        );
        if (catTry.verified) {
          fieldRes = catTry;
        }
      }
    } else if (rawDecision === 'CLARIFY' || options.isOffline || rawDecision === 'ABSTAIN') {
      fieldRes = resolvePublicCatalogField(
        field,
        normalizedCode!,
        parsedIntent,
        reply,
        activeWardScope,
        flags,
        catalog
      );
    } else {
      fieldRes = {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: null,
        sourceRef: null,
        blockReason: 'NO_CITATION_OR_CLARIFY',
      };
    }

    resolvedFields.push(fieldRes);
    if (!fieldRes.verified) {
      blockedFields.push(field);
      if (fieldRes.blockReason) {
        blockReasons[field] = fieldRes.blockReason;
      }
    }
  }

  const anyVerified = resolvedFields.some((r) => r.verified);
  return {
    mode: anyVerified ? 'DIRECT_FACT_ANSWER' : 'DIRECT_UNVERIFIED_HONEST',
    rawDecision,
    flags,
    parsedIntent,
    resolution,
    postPresentation,
    procedureCode: normalizedCode,
    procedureName,
    procedureKnown: true,
    hideProcedureNameQuestion: true,
    requestedFields,
    resolvedFields,
    blockedFields,
    blockReasons,
    suppressUnverifiedInDetails: blockedFields.length > 0,
    isOfflineLocalCatalog: Boolean(
      options.isOffline || (!isServerAnswer && resolvedFields.some((r) => r.provenance === 'PUBLIC_CATALOG'))
    ),
    offlineCatalogDate: catalogProc?.reviewedDate || null,
    activeWardScope,
    activeWardName,
    preferredSectionId: postPresentation.preferredSectionId,
    pendingQuestion: null,
    suggestions: [],
    rawAnswerText,
    legacyDisplayText,
    disclaimer,
    previousBotAskedQuestion: Boolean(resolution.previousBotAskedQuestion),
    officialPointer: extractOfficialVerifiedPointer(catalogProc, requestedFields[0]),
  };
}
