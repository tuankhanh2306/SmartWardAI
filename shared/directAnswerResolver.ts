/**
 * Shared Direct Answer Grounding & Blocking Resolver (T05) for Web & Mobile.
 * Enforces Section 4.1–4.2 rules strictly:
 *  - Preserves rawDecision, citations, safety, HITL, ABSTAIN, and scenarios.
 *  - Never treats automated T02 audit (humanApproved=false) as human-signed-off.
 *  - Blocks missing, conflicting, wrong-ward, expired, or unapproved data across
 *    summary, details ("Xem chi tiết"), AND TTS/Copy.
 *  - Never re-asks the procedure name when the user already stated it (e.g. TTHC-HT-01 fee).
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

export type FactProvenance =
  | 'RAG_VERIFIED'
  | 'PUBLIC_CATALOG'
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
  | 'SCENARIO_GUIDANCE'
  | 'HITL_OR_ABSTAIN'
  | 'OUT_OF_SCOPE_WEATHER'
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
  const scopeNorm = stripVietnameseAccents(activeWardScope).toUpperCase();
  if (candidateWardCode) {
    const candNorm = stripVietnameseAccents(candidateWardCode).toUpperCase();
    if (candNorm === 'PROVINCIAL' || candNorm === 'OUT_OF_WARD_SCOPE') return false;
    const strippedCand = candNorm.replace(/^(?:PHUONG|XA|THITRAN|THI_TRAN)_+/, '');
    const strippedScope = scopeNorm.replace(/^(?:PHUONG|XA|THITRAN|THI_TRAN)_+/, '');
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

function resolveRagVerifiedField(
  field: VerifiedFactFieldKey,
  targetCode: string,
  resolution: ContextTurnResolution,
  reply: BotReplyContextSignal,
  activeWardScope: string,
  activeWardName: string,
  parsedIntent: ParsedChatIntent
): ResolvedFieldFact {
  const structured = reply.display?.verifiedFacts?.[field];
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

  // Ward compatibility check across citations & structured fact
  if (structured) {
    if (structured.procedureCode && structured.procedureCode.trim().toUpperCase() !== targetCode) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: `Dữ kiện ${FIELD_NAMES_VI[field]} thuộc thủ tục khác.`,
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

  // Run verifiedFactLead ground-truth check for this single field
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

  const structuredVal = structured?.verified !== false ? structured?.value?.trim() || null : null;
  let value: string | null = null;
  let sourceRef: string | null = null;
  let essentialCondition: string | null = null;
  let unverifiedNote: string | null = null;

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
  } else if (structuredVal && structuredVal !== 'chưa xác minh') {
    value = structuredVal;
    sourceRef =
      structured?.sourceCodes?.filter(Boolean).join(', ') ||
      structured?.sourceCode ||
      structured?.sourceTitle ||
      citations.map((c) => c.chunkCode).filter(Boolean).join(', ') ||
      null;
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

  // Check TTHC-HT-01 fee condition integrity (Section 2 & 7.1):
  // Never assert unconditional free when missing "đúng hạn / 60 ngày" while query asks overdue or citation omits it.
  if (targetCode === 'TTHC-HT-01' && field === 'FEE') {
    const valNoAcc = stripVietnameseAccents(value);
    const citAllNoAcc = stripVietnameseAccents(citations.map((c) => c.content || c.excerpt || '').join(' '));
    const looksFree = /(mien phi|mien le phi|0\s*d|khong thu le phi)/.test(valNoAcc);
    const mentionsTimely = /(dung han|60 ngay|lan dau)/.test(valNoAcc) || /(dung han|60 ngay)/.test(citAllNoAcc);

    if (parsedIntent.conditions.overdue) {
      // User explicitly asked overdue fee -> RAG local tier is unverified
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote: 'Mức lệ phí khi đăng ký khai sinh quá hạn tại địa phương bạn hiện chưa xác minh được từ nguồn đã duyệt.',
        sourceRef: null,
        blockReason: 'SOURCE_CONFLICT',
      };
    }
    if (looksFree && !mentionsTimely) {
      return {
        field,
        provenance: 'UNVERIFIED_HONEST',
        verified: false,
        value: null,
        essentialCondition: null,
        unverifiedNote:
          'Nguồn hiện tại thiếu điều kiện áp dụng (đúng hạn 60 ngày) nên chưa xác minh đủ toàn bộ mức lệ phí khai sinh.',
        sourceRef: null,
        blockReason: 'SOURCE_CONFLICT',
      };
    }
    if (looksFree && mentionsTimely) {
      value = 'Miễn lệ phí khi đăng ký khai sinh lần đầu đúng hạn';
      essentialCondition = 'Áp dụng khi đăng ký đúng hạn trong thời hạn 60 ngày kể từ ngày sinh.';
      unverifiedNote = 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.';
    }
  }

  // Check TTHC-HT-04 per-copy vs whole dossier ambiguity if asked specifically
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

  // Section 4.2 exclusions: lost doc, re-register, copy extract, foreign element, multi-proc, negation/conflict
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

  // Server CLARIFY candidate check: never guess from multiple candidates or substring button matching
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

  const cell = proc.fields?.[field];
  if (!cell) {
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

  if (!isWardCompatible(activeWardScope, cell.scope)) {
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

  if (cell.status === 'NOT_APPLICABLE') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: null,
      blockReason: 'NOT_APPLICABLE',
    };
  }

  // Strict T02 sign-off gate: automated T02 audit MUST NOT be treated as human-approved!
  if (!cell.humanApproved || cell.reviewerStatus !== 'HUMAN_APPROVED') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: cell.unverifiedNote,
      sourceRef: cell.sourceRef || null,
      blockReason: 'PENDING_HUMAN_APPROVAL',
    };
  }

  if (cell.status === 'CONFLICT') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: cell.essentialCondition,
      unverifiedNote: cell.unverifiedNote,
      sourceRef: cell.sourceRef || null,
      blockReason: 'SOURCE_CONFLICT',
    };
  }

  if (cell.status === 'MISSING' || !cell.value) {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: cell.sourceRef || null,
      blockReason: 'MISSING_SOURCE',
    };
  }

  if (parsedIntent.conditions.overdue && targetCode === 'TTHC-HT-01' && field === 'FEE') {
    return {
      field,
      provenance: 'UNVERIFIED_HONEST',
      verified: false,
      value: null,
      essentialCondition: null,
      unverifiedNote: cell.unverifiedNote || 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.',
      sourceRef: cell.sourceRef || null,
      blockReason: 'SOURCE_CONFLICT',
    };
  }

  return {
    field,
    provenance: 'PUBLIC_CATALOG',
    verified: true,
    value: cell.value,
    essentialCondition: cell.essentialCondition,
    unverifiedNote: cell.unverifiedNote,
    sourceRef: `${cell.sourceRef} · ${proc.catalogVersion} (${proc.reviewedDate})`,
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

  const candidateProcCode =
    reply?.display?.verifiedProcedureCode ||
    reply?.resolvedProcedureCode ||
    reply?.citations?.find((c) => c.procedureCode)?.procedureCode ||
    resolution.nextFrame.documentInFocus?.procedureCode ||
    parsedIntent.explicitProcedure.primary?.procedureCode ||
    null;
  const normalizedCode = candidateProcCode ? candidateProcCode.trim().toUpperCase() : null;
  const catalogProc = normalizedCode ? catalog[normalizedCode] || null : null;
  const procedureName =
    resolution.nextFrame.documentInFocus?.procedureName ||
    parsedIntent.explicitProcedure.primary?.procedureName ||
    catalogProc?.procedureName ||
    null;

  // Determine if the user ALREADY made the procedure clear (even if backend returned CLARIFY)
  const procedureKnown = Boolean(
    normalizedCode &&
      !parsedIntent.isMultiProcedureQuery &&
      parsedIntent.explicitProcedure.matchKind !== 'AMBIGUOUS'
  );

  // Requested fields in order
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

  // 1. Safety & RBAC/Injection precedence (NEVER override)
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

  // 2. Emergency 113/114/115 precedence
  if (postPresentation.displayTextOverride && /(HỖ TRỢ KHẨN CẤP|113|114|115)/.test(postPresentation.displayTextOverride)) {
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
    };
  }

  // 3. Weather / out-of-scope redirect
  const isWeatherQuery =
    /(thoi tiet|du bao thoi tiet|nhiet do|troi hom nay|mua hay nang|nang hay mua|mua khong|nang khong)/.test(
      parsedIntent.qNoAccent
    );
  const isScopeRedirect =
    Boolean(reply?.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')) ||
    resolution.contextResetReason === 'OUT_OF_SCOPE' ||
    resolution.contextResetReason === 'SMALL_TALK';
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
    };
  }

  // 4. Dedicated multi-turn scenarios (lost birth cert, marriage, death, residency, certification, social, land/build)
  if (postPresentation.scenarioMatched) {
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
    };
  }

  // 5. HITL or ABSTAIN (preserve server message/record status honestly)
  if (rawDecision === 'HITL' || reply?.hitlQueued || (rawDecision === 'ABSTAIN' && !procedureKnown)) {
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
    };
  }

  // 6. Need procedure clarify (unknown procedure or ambiguous multi-procedure query)
  if (!procedureKnown || parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS') {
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
      pendingQuestion: 'WHICH_PROCEDURE',
      suggestions: postPresentation.overrideSuggestions ?? reply?.suggestions ?? [],
      rawAnswerText,
      legacyDisplayText,
      disclaimer: null,
    };
  }

  // 7. Procedure IS known (`normalizedCode`). Resolve requested fields cleanly or overview.
  const isServerAnswer =
    Boolean(reply) &&
    !reply?.abstained &&
    !reply?.needsClarification &&
    rawDecision === 'ANSWER';

  if (requestedFields.length === 0) {
    // Overview query (e.g. "Đăng ký khai sinh", "không, mình xin bản sao")
    return {
      mode: flags.compactDirectAnswerEnabled ? 'OVERVIEW_COMPACT' : 'LEGACY_PASSTHROUGH',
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
        resolution,
        reply,
        activeWardScope,
        activeWardName,
        parsedIntent
      );
      // Fallback to verified, human-approved Public Catalog ONLY if server ANSWER lacked that specific field AND flag enabled
      if (!fieldRes.verified && flags.publicCatalogCardEnabled) {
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
    suggestions: anyVerified ? [] : (reply?.suggestions?.length === 1 ? [] : []),
    rawAnswerText,
    legacyDisplayText,
    disclaimer,
  };
}
