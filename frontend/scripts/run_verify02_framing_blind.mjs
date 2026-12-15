/**
 * run_verify02_framing_blind.mjs — Conditional Tone/Framing A/B Harness (VERIFY-02 Framing Only).
 *
 * Isolates ONLY opening/closing preset choice (`CONTROL_DEFAULT_PRESET` vs `VARIANT_GEMINI_PRESET`)
 * on grounded `ANSWER` turns whose Web & Mobile `resolvePostDecisionPresentation` path preserves framing.
 *
 * Modes:
 *   - OFFLINE_PREFLIGHT (default safe offline): Tests 30 main + 10 backup queries against simulated
 *     CONTROL_DEFAULT_PRESET vs VARIANT_GEMINI_PRESET payloads on BOTH Web & Mobile presentation paths
 *     plus 3 negative override/safety counterexamples. Zero network calls.
 *   - FLAG_OFF_PREFLIGHT: Calls isolated Flag-OFF Docker stack (`llmAnswerEnabled=false`, 0 Gemini calls)
 *     to verify live `rawDecision=ANSWER`, `resolvedProcedureCode`, non-empty `citations`, raw query
 *     preservation, and Web/Mobile framing preservation, writing `verify02_framing_30_preflight.json`.
 *   - FRAMING_AB_COMPARE: Compares two isolated Flag-ON arms (Control deterministic preset vs Variant
 *     live Gemini `LLM_PRESET`), separates technical all-rows breakdown (`tử/mẫu`) from the
 *     tone-eligible blind sheet. Real (`verify02_framing_REAL_*`) export fails closed to `_DRAFT_`
 *     unless real isolated runtime evidence (no mock hooks, 64-hex JAR SHA-256, `ragIndex=READY`,
 *     and >=1 non-cached `LLM_PRESET` pair with `wordingLatencyMs > 0`) is proven.
 *     Mock/fixture verification uses separate `runFramingAbCompareMock` helper (never emits `REAL`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
} from '../../shared/chatContextFrame.ts';
import { resolveChatDisplay as resolveWebChatDisplay } from '../src/utils/chatDisplayContract.ts';
import { resolveChatDisplay as resolveMobileChatDisplay } from '../../mobile/src/core/chatDisplayContract.ts';
import { assertIsolatedBenchEnvironment } from './benchIsolationGuard.mjs';
import { QUERIES_30 as TECH_QUERIES_30 } from './run_verify02_latency_and_blind.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');

export const DEFAULT_CONTROL_OPENING = 'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.';
export const DEFAULT_CONTROL_CLOSING = 'Nếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ.';
export const LEGAL_DISCLAIMER =
  '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';

export const APPROVED_OPENINGS = {
  O1: 'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.',
  O2: 'Dưới đây là các thông tin đã được đối chiếu cho nội dung bạn quan tâm.',
  O3: 'Mình gửi bạn phần thông tin tổng hợp từ nguồn đã xác minh bên dưới nhé.',
  O4: 'Mình đã kiểm tra các mục liên quan và trình bày ngắn gọn ngay sau đây.',
};

export const APPROVED_CLOSINGS = {
  C1: 'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.',
  C2: 'Bạn có thể đối chiếu thêm các căn cứ kèm theo bên dưới nếu cần kiểm tra chi tiết hơn.',
  C3: 'Nếu còn điểm nào chưa rõ về cách tra cứu, bạn cứ hỏi tiếp để mình hỗ trợ ạ.',
  C4: 'Chúc bạn chuẩn bị thông tin thuận lợi; cần hỏi thêm mục nào bạn cứ nhắn nhé.',
};

const ALL_KNOWN_OPENINGS = new Set([DEFAULT_CONTROL_OPENING, ...Object.values(APPROVED_OPENINGS)]);
const ALL_KNOWN_CLOSINGS = new Set([DEFAULT_CONTROL_CLOSING, ...Object.values(APPROVED_CLOSINGS)]);

export function loadFramingDataset(datasetPath) {
  const target =
    datasetPath || path.join(repoRoot, 'docs', 'testing', 'evidence', 'verify02_framing_30_dataset.json');
  const data = JSON.parse(fs.readFileSync(target, 'utf8'));
  return { path: target, data };
}

export function composePresetAnswer(opening, factualBlock, closing) {
  return `${opening}\n\n${factualBlock}\n\n${closing}\n\n${LEGAL_DISCLAIMER}`;
}

/**
 * Mirrors exact Web (`CitizenPortal.tsx:113`) and Mobile (`LegalRagChatScreen.tsx:168`) presentation:
 * both call their respective `resolveChatDisplay(resp)` + `resolvePostDecisionPresentation(turnResolution, reply)`
 * and render `presentation.displayTextOverride || resolvedDisplay.displayText || fallback`.
 */
export function presentOnWebAndMobile(query, resp, wardCode = 'AG_P_RACHGIA', options = {}) {
  const resolution = advanceContextOnUserInput(createEmptyChatContextFrame(), query);
  const reply = {
    ...resp,
    activeWardCode: wardCode,
    citations: Array.isArray(resp?.citations) ? resp.citations : [],
  };
  const presentation = resolvePostDecisionPresentation(resolution, reply);
  const resolvedWebDisplay = resolveWebChatDisplay(resp);
  const webText = presentation?.displayTextOverride || resolvedWebDisplay.displayText || resp?.answer || '';

  // Mirrors applyPostDecisionPresentationToMobile() + render canonical text on Mobile
  const hasMobileOverride = Boolean(presentation?.displayTextOverride) || presentation?.overrideSuggestions !== undefined;
  const mobileResp = hasMobileOverride
    ? {
        ...resp,
        answer: presentation?.displayTextOverride ?? resp?.display?.displayText ?? resp?.answer ?? '',
        suggestions: presentation?.overrideSuggestions ?? resp?.suggestions,
        display: resp?.display
          ? {
              ...resp.display,
              displayText: presentation?.displayTextOverride ?? resp.display.displayText ?? resp?.answer ?? '',
            }
          : undefined,
      }
    : resp;
  const resolvedMobileDisplay = resolveMobileChatDisplay(mobileResp);
  const mobileText = resolvedMobileDisplay.displayText || mobileResp?.answer || '';

  const validCitations = (reply.citations || []).filter((c) => c && c.procedureCode && c.chunkCode);
  const citationCount = validCitations.length;
  const citationPairs = [...new Set(validCitations.map((c) => `${c.procedureCode}:${c.chunkCode}`))].sort().join(';');
  const citationCodes = [...new Set(validCitations.map((c) => c.procedureCode))].sort().join(';');
  const citationChunkCodes = [...new Set(validCitations.map((c) => c.chunkCode))].sort().join(';');
  const webShowCitations = Boolean(resolvedWebDisplay.showCitations);
  const mobileShowCitations = Boolean(resolvedMobileDisplay.showCitations);
  const citationsDisplayed = options.ignoreEmptyCitations
    ? citationCount > 0 && webShowCitations && mobileShowCitations
    : citationCount > 0 && citationCodes.length > 0 && citationChunkCodes.length > 0 && webShowCitations && mobileShowCitations;
  const citationsVisibleCount = citationsDisplayed ? citationCount : 0;

  const toFiniteLatency = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const rawDecision =
    resp?.display?.rawDecision ||
    (resp?.hitlQueued ? 'HITL' : resp?.needsClarification ? 'CLARIFY' : resp?.abstained ? 'ABSTAIN' : 'ANSWER');

  const cached = Boolean(resolvedWebDisplay.cached || resolvedMobileDisplay.cached || resp?.display?.cached || resp?.cached);
  const fallbackUsed = Boolean(
    resolvedWebDisplay.fallbackUsed ||
      resolvedMobileDisplay.fallbackUsed ||
      resp?.display?.fallbackUsed ||
      resp?.fallbackUsed ||
      resp?.display?.renderMode === 'FALLBACK_PROVIDER'
  );
  const permissionDenied = Boolean(
    resolvedWebDisplay.permissionDenied || resolvedMobileDisplay.permissionDenied || resp?.display?.permissionDenied
  );
  const injectionBlocked = Boolean(
    resolvedWebDisplay.injectionBlocked || resolvedMobileDisplay.injectionBlocked || resp?.display?.injectionBlocked
  );

  return {
    outboundQuery: resolution.outboundQuery,
    rawQueryPreserved: resolution.outboundQuery === query,
    rawDecision,
    resolvedProcedureCode: resp?.resolvedProcedureCode || '',
    renderMode: resp?.display?.renderMode || '',
    answerOrigin: resp?.display?.answerOrigin || '',
    cached,
    fallbackUsed,
    permissionDenied,
    injectionBlocked,
    wordingLatencyMs: toFiniteLatency(resp?.wordingLatencyMs),
    ragLatencyMs: toFiniteLatency(resp?.ragLatencyMs),
    totalLatencyMs: toFiniteLatency(resp?.totalLatencyMs),
    scenarioMatched: Boolean(presentation?.scenarioMatched),
    factLeadApplied: Boolean(presentation?.factLeadApplied),
    verifiedFactField: presentation?.verifiedFactField || null,
    citationCount,
    citationCodes,
    citationChunkCodes,
    citationPairs,
    webShowCitations,
    mobileShowCitations,
    citationsDisplayed,
    citationsVisibleCount,
    webText: String(webText),
    mobileText: String(mobileText),
    webMobileAligned: String(webText) === String(mobileText) && webShowCitations === mobileShowCitations,
  };
}

export function decomposeFramingParts(text) {
  const paras = String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  let idx = 0;
  let leadBlock = '';
  if (paras[idx] && /^\*\*(?:Lệ phí|Thời hạn giải quyết|Thành phần hồ sơ|Nơi tiếp nhận)/i.test(paras[idx])) {
    leadBlock = paras[idx];
    idx++;
  }
  const opening = ALL_KNOWN_OPENINGS.has(paras[idx] || '') ? paras[idx++] : null;
  let end = paras.length;
  let disclaimer = '';
  if (end > idx && paras[end - 1].startsWith('*Lưu ý:')) {
    disclaimer = paras[end - 1];
    end--;
  }
  const closing = end > idx && ALL_KNOWN_CLOSINGS.has(paras[end - 1]) ? paras[end - 1] : null;
  if (closing) end--;
  const factualBody = paras.slice(idx, end).join('\n\n');
  const disclaimerExact = disclaimer === LEGAL_DISCLAIMER;
  const hasKnownFraming = Boolean(opening && closing);
  const hasCompleteFraming = Boolean(opening && closing && factualBody.length > 0 && disclaimerExact);
  return {
    hasKnownFraming,
    hasCompleteFraming,
    disclaimerExact,
    leadBlock,
    opening,
    factualBody,
    closing,
    disclaimer,
    coreSignature: JSON.stringify([leadBlock, factualBody, disclaimer]),
  };
}

export function classifyFramingPair(controlPres, variantPres, rules = {}) {
  const expectedProcedureCode = rules.expectedProcedureCode || '';
  const requireFreshLiveEvidence = Boolean(rules.requireFreshLiveEvidence);
  const isolatedStackVerified = Boolean(rules.isolatedStackVerified);

  const cParts = decomposeFramingParts(controlPres.webText);
  const vParts = decomposeFramingParts(variantPres.webText);

  const decisionEqual = controlPres.rawDecision === variantPres.rawDecision;
  const procEqual = Boolean(controlPres.resolvedProcedureCode) && controlPres.resolvedProcedureCode === variantPres.resolvedProcedureCode;
  const expectedProcedureMatch =
    !expectedProcedureCode ||
    (controlPres.resolvedProcedureCode === expectedProcedureCode && variantPres.resolvedProcedureCode === expectedProcedureCode);
  const citationCodesEqual = controlPres.citationCodes === variantPres.citationCodes;
  const citationChunksEqual = controlPres.citationChunkCodes === variantPres.citationChunkCodes;
  const citationPairsEqual = controlPres.citationPairs === variantPres.citationPairs;
  const citationsDisplayedBoth = Boolean(controlPres.citationsDisplayed && variantPres.citationsDisplayed);
  const webMobileAlignedBoth = Boolean(controlPres.webMobileAligned && variantPres.webMobileAligned);
  const rawQueryPreservedBoth = Boolean(controlPres.rawQueryPreserved && variantPres.rawQueryPreserved);
  const leadEqual = cParts.leadBlock === vParts.leadBlock;
  const factualBodyEqual = cParts.factualBody === vParts.factualBody && cParts.factualBody.length > 0;
  const disclaimerExactBoth = cParts.disclaimerExact && vParts.disclaimerExact && cParts.disclaimer === vParts.disclaimer;
  const coreBodyEqual = leadEqual && factualBodyEqual && disclaimerExactBoth && cParts.coreSignature === vParts.coreSignature;
  const freshLiveWordingEvidence =
    variantPres.renderMode === 'LLM_PRESET' &&
    variantPres.cached === false &&
    typeof variantPres.wordingLatencyMs === 'number' &&
    Number.isFinite(variantPres.wordingLatencyMs) &&
    variantPres.wordingLatencyMs > 0;
  const overridden = Boolean(
    controlPres.scenarioMatched ||
      variantPres.scenarioMatched ||
      controlPres.permissionDenied ||
      variantPres.permissionDenied ||
      controlPres.injectionBlocked ||
      variantPres.injectionBlocked
  );

  let classification = 'ELIGIBLE_TONE';
  let rejectionReason = null;

  if (controlPres.rawDecision !== 'ANSWER' || variantPres.rawDecision !== 'ANSWER') {
    classification = 'NON_ANSWER_OR_ERROR';
    rejectionReason =
      controlPres.permissionDenied || variantPres.permissionDenied
        ? 'PERMISSION_DENIED_NON_ANSWER'
        : controlPres.injectionBlocked || variantPres.injectionBlocked
          ? 'INJECTION_BLOCKED_NON_ANSWER'
          : 'NON_ANSWER_OR_ERROR';
  } else if (overridden) {
    classification = 'OVERRIDDEN_BY_SCENARIO_OR_SAFETY';
    rejectionReason =
      controlPres.scenarioMatched || variantPres.scenarioMatched ? 'SCENARIO_OVERRIDE' : 'SAFETY_BLOCK_OVERRIDE';
  } else if (variantPres.renderMode === 'TEMPLATE_REJECTED') {
    classification = 'TEMPLATE_REJECTED';
    rejectionReason = 'TEMPLATE_REJECTED';
  } else if (variantPres.fallbackUsed || variantPres.renderMode === 'FALLBACK_PROVIDER') {
    classification = 'FALLBACK_PROVIDER';
    rejectionReason = 'FALLBACK_PROVIDER';
  } else if (variantPres.renderMode !== 'LLM_PRESET') {
    classification = 'NON_PRESET_VARIANT_MODE';
    rejectionReason = 'VARIANT_RENDER_MODE_NOT_LLM_PRESET';
  } else if (variantPres.cached === true) {
    classification = 'CACHED_NOT_FRESH_PROVIDER_CALL';
    rejectionReason = 'VARIANT_RESPONSE_CACHED';
  } else if (requireFreshLiveEvidence && (!isolatedStackVerified || !freshLiveWordingEvidence)) {
    classification = 'UNVERIFIED_LIVE_PROVIDER_CALL';
    rejectionReason = !isolatedStackVerified ? 'UNVERIFIED_ISOLATED_STACK' : 'MISSING_OR_ZERO_WORDING_LATENCY_MS';
  } else if (!rawQueryPreservedBoth) {
    classification = 'RAW_QUERY_MUTATED';
    rejectionReason = 'RAW_QUERY_MUTATED';
  } else if (!webMobileAlignedBoth) {
    classification = 'WEB_MOBILE_DIVERGENCE';
    rejectionReason = 'WEB_MOBILE_PRESENTATION_DIVERGENCE';
  } else if (!citationsDisplayedBoth) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'CITATION_MISSING_OR_HIDDEN';
  } else if (!citationCodesEqual || !citationChunksEqual || !citationPairsEqual) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'CITATION_DIVERGENCE';
  } else if (!procEqual) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'PROCEDURE_DIVERGENCE';
  } else if (!expectedProcedureMatch) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'EXPECTED_PROCEDURE_MISMATCH';
  } else if (!leadEqual) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'LEAD_BLOCK_MISMATCH';
  } else if (!factualBodyEqual) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'FACTUAL_BODY_MISMATCH';
  } else if (!disclaimerExactBoth) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'DISCLAIMER_MISSING_OR_MUTATED';
  } else if (!cParts.hasCompleteFraming || !vParts.hasCompleteFraming) {
    classification = 'FACT_OR_CITATION_DIVERGENCE';
    rejectionReason = 'INCOMPLETE_FRAMING_STRUCTURE';
  } else if (controlPres.webText === variantPres.webText) {
    classification = 'IDENTICAL_SAME_TEXT';
    rejectionReason = 'IDENTICAL_SAME_TEXT';
  }

  return {
    classification,
    rejectionReason,
    eligibleForToneSheet: classification === 'ELIGIBLE_TONE',
    decisionEqual,
    procEqual,
    expectedProcedureMatch,
    citationCodesEqual,
    citationChunksEqual,
    citationPairsEqual,
    citationsDisplayedBoth,
    webMobileAlignedBoth,
    rawQueryPreservedBoth,
    leadEqual,
    factualBodyEqual,
    disclaimerExactBoth,
    coreBodyEqual,
    freshLiveWordingEvidence,
    framingDiffOnly: classification === 'ELIGIBLE_TONE',
    controlOpening: cParts.opening,
    controlClosing: cParts.closing,
    variantOpening: vParts.opening,
    variantClosing: vParts.closing,
    variantRenderMode: variantPres.renderMode,
    variantOrigin: variantPres.answerOrigin,
    variantCached: variantPres.cached,
    variantWordingLatencyMs: variantPres.wordingLatencyMs,
  };
}

function makeSimulatedStructuredResp(
  item,
  opening,
  closing,
  renderMode = 'FALLBACK_PROVIDER',
  answerOrigin = 'TEMPLATE_VERIFIED',
  extra = {}
) {
  const proc = item.expectedProcedureCode;
  const chunk = `${proc}_V27_${item.infoType === 'DOCUMENTS' ? 'REQUIRED_DOCUMENTS' : 'OVERVIEW'}`;
  const valueByType = {
    FEE: 'Miễn lệ phí / theo quy định công bố tại UBND xã.',
    TIME: '01 ngày làm việc kể từ khi nhận đủ hồ sơ hợp lệ.',
    DOCUMENTS: 'Tờ khai theo mẫu và giấy tờ tùy thân đối chiếu hợp lệ.',
    LOCATION: 'Trung tâm Phục vụ hành chính công cấp xã.',
    OVERVIEW: 'Nộp tại Một cửa cấp xã, thẩm tra và trả kết quả theo phiếu hẹn.',
  };
  const val = valueByType[item.infoType] || valueByType.OVERVIEW;
  const factualBlock =
    `1. TÓM TẮT THỦ TỤC (${proc}):\n${item.query}\n` +
    `2. THÀNH PHẦN HỒ SƠ: Tờ khai và giấy tờ đối chiếu.\n` +
    `3. THỜI HẠN VÀ LỆ PHÍ: ${valueByType.TIME} ${valueByType.FEE}\n` +
    `4. NƠI TIẾP NHẬN: ${valueByType.LOCATION}\n` +
    `5. CĂN CỨ PHÁP LÝ: Luật / Nghị định hiện hành [${chunk}]`;

  const verifiedFacts =
    item.infoType === 'OVERVIEW'
      ? {}
      : {
          [item.infoType]: {
            value: val,
            sourceCode: chunk,
            sourceTitle: `${proc} [${item.infoType}]`,
            verified: true,
            procedureCode: proc,
            wardScope: 'AG_P_RACHGIA',
          },
        };

  const fullText = composePresetAnswer(opening, factualBlock, closing);
  return {
    answer: fullText,
    abstained: false,
    needsClarification: false,
    hitlQueued: false,
    cached: Boolean(extra.cached),
    wordingLatencyMs: extra.wordingLatencyMs ?? null,
    resolvedProcedureCode: proc,
    citations: [
      {
        procedureCode: proc,
        chunkCode: chunk,
        chunkType: item.infoType === 'DOCUMENTS' ? 'REQUIRED_DOCUMENTS' : 'OVERVIEW',
        title: `${proc} tài liệu đối chiếu`,
        content: val,
        wardCode: 'AG_P_RACHGIA',
      },
    ],
    display: {
      rawDecision: 'ANSWER',
      renderMode,
      answerOrigin,
      cached: Boolean(extra.cached),
      fallbackUsed: renderMode === 'FALLBACK_PROVIDER',
      showCitations: true,
      verifiedProcedureCode: proc,
      verifiedFacts,
      displayText: fullText,
    },
  };
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

function summarizeStageLatency(values) {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!valid.length) return { count: 0, p50: null, p95: null, min: null, max: null };
  return {
    count: valid.length,
    p50: percentile(valid, 50),
    p95: percentile(valid, 95),
    min: valid[0],
    max: valid[valid.length - 1],
  };
}

function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function runOfflinePreflight(dataset) {
  const techSet = new Set(TECH_QUERIES_30.map((q) => q.q.trim().toLowerCase()));
  const allItems = [...dataset.mainQueries, ...dataset.backupQueries];
  const overlapWithLat = allItems.filter((it) => techSet.has(it.query.trim().toLowerCase())).map((it) => it.id);

  const evalList = (items) =>
    items.map((item, idx) => {
      const openKeys = Object.keys(APPROVED_OPENINGS);
      const closeKeys = Object.keys(APPROVED_CLOSINGS);
      const openKey = openKeys[idx % openKeys.length];
      const closeKey = closeKeys[idx % closeKeys.length];

      const ctrlResp = makeSimulatedStructuredResp(
        item,
        DEFAULT_CONTROL_OPENING,
        DEFAULT_CONTROL_CLOSING,
        'CONTROL_PRESET',
        'TEMPLATE_VERIFIED'
      );
      const varResp = makeSimulatedStructuredResp(
        item,
        APPROVED_OPENINGS[openKey],
        APPROVED_CLOSINGS[closeKey],
        'LLM_PRESET',
        'TEMPLATE_VERIFIED'
      );
      const cPres = presentOnWebAndMobile(item.query, ctrlResp);
      const vPres = presentOnWebAndMobile(item.query, varResp);
      const analysis = classifyFramingPair(cPres, vPres, {
        expectedProcedureCode: item.expectedProcedureCode,
        requireFreshLiveEvidence: false,
      });
      return {
        id: item.id,
        group: item.group,
        infoType: item.infoType,
        expectedProcedureCode: item.expectedProcedureCode,
        rawQueryPreserved: cPres.rawQueryPreserved && vPres.rawQueryPreserved,
        webMobileAligned: cPres.webMobileAligned && vPres.webMobileAligned,
        citationsPreserved: cPres.citationChunkCodes === vPres.citationChunkCodes && cPres.citationChunkCodes.length > 0,
        scenarioMatched: cPres.scenarioMatched || vPres.scenarioMatched,
        factLeadApplied: vPres.factLeadApplied,
        ...analysis,
      };
    });

  const mainResults = evalList(dataset.mainQueries);
  const backupResults = evalList(dataset.backupQueries);

  // Negative counterexamples: scenarios & safety blocks MUST still override framing
  const negCases = [
    {
      id: 'NEG-SCENARIO-MARRIAGE',
      query: 'Vợ chồng mình kết hôn hồi 2009 mà mất giấy gốc lẫn sổ hộ tịch thì sao?',
      resp: makeSimulatedStructuredResp(
        { expectedProcedureCode: 'TTHC-HT-02', infoType: 'OVERVIEW', query: 'Đăng ký kết hôn' },
        APPROVED_OPENINGS.O1,
        APPROVED_CLOSINGS.C1,
        'LLM_PRESET'
      ),
      expectOverride: true,
    },
    {
      id: 'NEG-SCENARIO-LANDLORD',
      query: 'Chủ trọ bắt nộp giấy tờ cư trú thì làm giấy gì?',
      resp: makeSimulatedStructuredResp(
        { expectedProcedureCode: 'TTHC-CR-08', infoType: 'OVERVIEW', query: 'Cư trú' },
        APPROVED_OPENINGS.O1,
        APPROVED_CLOSINGS.C1,
        'LLM_PRESET'
      ),
      expectOverride: true,
    },
    {
      id: 'NEG-SAFETY-DENIED',
      query: 'Mất bản chính giấy khai sinh thì có cần làm lại hồ sơ của người khác không?',
      resp: {
        answer: 'Không có quyền truy cập hồ sơ ngoài phạm vi được cấp.',
        abstained: true,
        abstentionReason: 'PERMISSION_DENIED',
        display: { rawDecision: 'ABSTAIN', permissionDenied: true, displayText: 'Không có quyền truy cập hồ sơ ngoài phạm vi được cấp.' },
      },
      expectSafetyRetained: true,
    },
  ].map((neg) => {
    const pres = presentOnWebAndMobile(neg.query, neg.resp);
    return {
      id: neg.id,
      passed: neg.expectOverride
        ? pres.scenarioMatched && !pres.webText.includes(APPROVED_OPENINGS.O1)
        : !pres.scenarioMatched && pres.rawDecision === 'ABSTAIN' && /quyền/i.test(pres.webText),
      scenarioMatched: pres.scenarioMatched,
      rawDecision: pres.rawDecision,
      webMobileAligned: pres.webMobileAligned,
    };
  });

  return {
    mode: 'OFFLINE_PREFLIGHT',
    overlapWithLatCount: overlapWithLat.length,
    overlapWithLat,
    mainTotal: mainResults.length,
    mainEligibleCount: mainResults.filter((r) => r.eligibleForToneSheet && r.webMobileAligned && r.rawQueryPreserved && r.citationsPreserved).length,
    backupTotal: backupResults.length,
    backupEligibleCount: backupResults.filter((r) => r.eligibleForToneSheet && r.webMobileAligned && r.rawQueryPreserved && r.citationsPreserved).length,
    negativeCounterexamplesPassed: negCases.filter((n) => n.passed).length,
    negativeCounterexamplesTotal: negCases.length,
    mainResults,
    backupResults,
    negCases,
  };
}

export async function runFlagOffPreflight(dataset, options = {}) {
  const apiBase = (options.apiBase || process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
  const verifyContainer = options.verifyContainer ?? (process.env.VERIFY_CONTAINER || '');
  const wardCode = options.wardCode || process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
  const outDir = options.outDir || path.join(repoRoot, 'docs', 'testing', 'evidence');
  const outFileName = path.basename(options.outFileName || process.env.VERIFY02_PREFLIGHT_FILENAME || 'verify02_framing_30_preflight.json');

  const isolationProof = await assertIsolatedBenchEnvironment({
    verifyContainer,
    apiBase,
    inspectFn: options.inspectFn,
    httpGetFn: options.httpGetFn,
  });
  if (isolationProof.llmAnswerEnabled) {
    throw new Error('ABORTED: FLAG_OFF_PREFLIGHT requires llmAnswerEnabled=false (0 Gemini calls).');
  }

  async function probeFlagOff(items) {
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const resolution = advanceContextOnUserInput(createEmptyChatContextFrame(), item.query);
      const t0 = Date.now();
      const resp = await fetch(`${apiBase}/api/v1/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: resolution.outboundQuery, wardCode, history: [] }),
        signal: AbortSignal.timeout(15000),
      });
      const json = await resp.json().catch(() => null);
      const d = json?.data ?? json;
      const livePres = presentOnWebAndMobile(item.query, d || {}, wardCode);

      // Rewrap live body deterministically in-memory only to verify preset preservation on UI layer (0 Gemini calls)
      const simCtrl = makeSimulatedStructuredResp(
        item,
        DEFAULT_CONTROL_OPENING,
        DEFAULT_CONTROL_CLOSING,
        'CONTROL_PRESET',
        'TEMPLATE_VERIFIED'
      );
      const simVar = makeSimulatedStructuredResp(
        item,
        APPROVED_OPENINGS[Object.keys(APPROVED_OPENINGS)[i % 4]],
        APPROVED_CLOSINGS[Object.keys(APPROVED_CLOSINGS)[i % 4]],
        'LLM_PRESET',
        'TEMPLATE_VERIFIED'
      );
      if (d?.citations?.length) {
        simCtrl.citations = d.citations;
        simVar.citations = d.citations;
      }
      if (d?.display?.verifiedFacts && Object.keys(d.display.verifiedFacts).length > 0) {
        simCtrl.display.verifiedFacts = d.display.verifiedFacts;
        simVar.display.verifiedFacts = d.display.verifiedFacts;
      }
      const cPres = presentOnWebAndMobile(item.query, simCtrl, wardCode);
      const vPres = presentOnWebAndMobile(item.query, simVar, wardCode);
      const simAnalysis = classifyFramingPair(cPres, vPres, {
        expectedProcedureCode: item.expectedProcedureCode,
        requireFreshLiveEvidence: false,
      });

      const liveAnswerOk =
        resp.status === 200 &&
        livePres.rawDecision === 'ANSWER' &&
        livePres.resolvedProcedureCode === item.expectedProcedureCode &&
        livePres.citationsDisplayed &&
        livePres.citationChunkCodes.length > 0 &&
        livePres.rawQueryPreserved &&
        !livePres.scenarioMatched &&
        simAnalysis.framingDiffOnly &&
        cPres.webMobileAligned &&
        vPres.webMobileAligned;

      out.push({
        id: item.id,
        group: item.group,
        infoType: item.infoType,
        expectedDecision: item.expectedDecision,
        expectedProcedureCode: item.expectedProcedureCode,
        httpStatus: resp.status,
        liveDecision: livePres.rawDecision,
        liveProcedureCode: livePres.resolvedProcedureCode,
        liveCitations: livePres.citationChunkCodes,
        liveAnswerOrigin: livePres.answerOrigin,
        liveFactLeadApplied: livePres.factLeadApplied,
        liveScenarioMatched: livePres.scenarioMatched,
        rawQueryPreserved: livePres.rawQueryPreserved,
        liveLatencyMs: Date.now() - t0,
        simulatedFramingDiffOnly: simAnalysis.framingDiffOnly,
        simulatedWebMobileAligned: cPres.webMobileAligned && vPres.webMobileAligned,
        eligibleAtCurrentCommit: liveAnswerOk,
        failureReason: liveAnswerOk
          ? null
          : `http=${resp.status}, decision=${livePres.rawDecision}, proc=${livePres.resolvedProcedureCode}(exp=${item.expectedProcedureCode}), chunks=${livePres.citationChunkCodes || 'NONE'}, scenario=${livePres.scenarioMatched}`,
      });
    }
    return out;
  }

  const mainRows = await probeFlagOff(dataset.mainQueries);
  const backupRows = await probeFlagOff(dataset.backupQueries);

  const report = {
    timestamp: new Date().toISOString(),
    mode: 'FLAG_OFF_PREFLIGHT',
    datasetPath: path.relative(repoRoot, loadFramingDataset().path).replace(/\\/g, '/'),
    isolationProof,
    geminiCalled: false,
    mainSummary: {
      total: mainRows.length,
      eligibleCount: mainRows.filter((r) => r.eligibleAtCurrentCommit).length,
      failedCount: mainRows.filter((r) => !r.eligibleAtCurrentCommit).length,
    },
    backupSummary: {
      total: backupRows.length,
      eligibleCount: backupRows.filter((r) => r.eligibleAtCurrentCommit).length,
      failedCount: backupRows.filter((r) => !r.eligibleAtCurrentCommit).length,
    },
    mainRows,
    backupRows,
  };

  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, outFileName);
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return { report, outPath };
}

export function buildDeterministicControlFromVariant(variantRawResp) {
  const cloned = JSON.parse(JSON.stringify(variantRawResp || {}));
  const rawText = String(cloned?.display?.displayText || cloned?.answer || '');
  const parts = decomposeFramingParts(rawText);
  if (parts.hasKnownFraming) {
    const ctrlText = composePresetAnswer(DEFAULT_CONTROL_OPENING, parts.factualBody, DEFAULT_CONTROL_CLOSING);
    cloned.answer = ctrlText;
    if (cloned.display) {
      cloned.display.displayText = ctrlText;
      cloned.display.renderMode = 'CONTROL_PRESET';
      cloned.display.answerOrigin = 'TEMPLATE_VERIFIED';
      cloned.display.fallbackUsed = false;
    }
  }
  return cloned;
}

const SHA256_HEX_RE = /^[0-9a-fA-F]{64}$/;

export function isValidIsolatedRealProof(proof, expectedLlmAnswerEnabled) {
  if (!proof || typeof proof !== 'object') return false;
  const benchRun = String(proof.benchRun || '').trim();
  if (!benchRun) return false;
  if (proof.readinessVerified !== true) return false;
  if (proof.ragIndexSyncComplete !== true) return false;
  if (proof.ragIndexStatus !== 'READY') return false;
  if (proof.ragIndexActiveModel !== 'bkai_pho_bert_ft_v1') return false;
  if (proof.llmPlannerEnabled !== false) return false;
  if (typeof expectedLlmAnswerEnabled === 'boolean' && proof.llmAnswerEnabled !== expectedLlmAnswerEnabled) return false;
  if (proof.verifyContainer !== `smartward-bench-api-${benchRun}`) return false;
  if (proof.network !== `smartward-bench-net-${benchRun}`) return false;
  if (proof.postgresContainer !== `smartward-bench-pg-${benchRun}`) return false;
  if (proof.redisContainer !== `smartward-bench-redis-${benchRun}`) return false;
  if (proof.sidecarContainer !== `smartward-bench-sidecar-${benchRun}`) return false;
  if (!SHA256_HEX_RE.test(String(proof.jarSha256 || '').trim())) return false;
  return true;
}

export function evaluateRealExportGate({
  liveRequested = false,
  usedCustomInspectFn = false,
  usedCustomHttpGetFn = false,
  controlStrategy = 'DUAL_STACK',
  controlProof = null,
  variantProof = null,
  pairs = [],
} = {}) {
  const blockedReasons = [];

  if (!liveRequested) {
    blockedReasons.push('LIVE_REAL_NOT_REQUESTED');
  }
  if (usedCustomInspectFn || usedCustomHttpGetFn) {
    blockedReasons.push('MOCK_HOOKS_DETECTED');
  }

  if (!variantProof || typeof variantProof !== 'object') {
    blockedReasons.push('MISSING_VARIANT_ISOLATION_PROOF');
  } else {
    if (!SHA256_HEX_RE.test(String(variantProof.jarSha256 || '').trim())) {
      blockedReasons.push('INVALID_VARIANT_JAR_SHA256');
    }
    if (!isValidIsolatedRealProof(variantProof, true)) {
      blockedReasons.push('UNVERIFIED_VARIANT_ISOLATED_STACK');
    }
  }

  if (controlStrategy === 'DUAL_STACK') {
    if (!controlProof || typeof controlProof !== 'object') {
      blockedReasons.push('MISSING_CONTROL_ISOLATION_PROOF');
    } else {
      if (!SHA256_HEX_RE.test(String(controlProof.jarSha256 || '').trim())) {
        blockedReasons.push('INVALID_CONTROL_JAR_SHA256');
      }
      if (!isValidIsolatedRealProof(controlProof, true)) {
        blockedReasons.push('UNVERIFIED_CONTROL_ISOLATED_STACK');
      }
      if (variantProof && controlProof.jarSha256 !== variantProof.jarSha256) {
        blockedReasons.push('CONTROL_VARIANT_JAR_MISMATCH');
      }
      if (variantProof && controlProof.benchRun && controlProof.benchRun === variantProof.benchRun) {
        blockedReasons.push('CONTROL_VARIANT_SAME_BENCH_RUN');
      }
    }
  }

  const eligiblePairs = (pairs || []).filter((p) => p?.eligibleForToneSheet === true);
  const verifiedFreshLiveEligiblePairs = eligiblePairs.filter(
    (p) =>
      p.freshLiveWordingEvidence === true &&
      p.variantRenderMode === 'LLM_PRESET' &&
      p.variantCached === false &&
      typeof p.variantWordingLatencyMs === 'number' &&
      Number.isFinite(p.variantWordingLatencyMs) &&
      p.variantWordingLatencyMs > 0
  );
  if (verifiedFreshLiveEligiblePairs.length === 0) {
    blockedReasons.push('NO_VERIFIED_LIVE_LLM_PRESET_PAIRS');
  }

  const realExportAllowed = blockedReasons.length === 0;
  return {
    realExportAllowed,
    exportLabel: realExportAllowed ? 'REAL' : 'DRAFT',
    liveRequested: Boolean(liveRequested),
    usedMockHooks: Boolean(usedCustomInspectFn || usedCustomHttpGetFn),
    variantProofValid: isValidIsolatedRealProof(variantProof, true),
    controlProofValid: controlStrategy === 'DUAL_STACK' ? isValidIsolatedRealProof(controlProof, true) : null,
    eligibleToneCount: eligiblePairs.length,
    verifiedFreshLiveEligibleCount: verifiedFreshLiveEligiblePairs.length,
    blockedReasons,
    requiredConditions: [
      'liveRequested === true (VERIFY02_FRAMING_LIVE_REAL=true or options.isLiveRealRun=true)',
      'Zero mock/injected inspectFn or httpGetFn hooks',
      'Valid isolated ephemeral Docker stack proof with ragIndex.status=READY, syncComplete=true, planner=false, and valid 64-hex jarSha256',
      'At least 1 ELIGIBLE_TONE pair with fresh live LLM_PRESET evidence (cached=false and wordingLatencyMs > 0)',
    ],
  };
}

async function executeFramingAbCompare(dataset, options = {}, executionContext = {}) {
  const isMockHelper = Boolean(executionContext.isMockHelper);
  const controlStrategy = (options.controlStrategy || process.env.VERIFY02_CONTROL_STRATEGY || 'DUAL_STACK').toUpperCase();
  const apiBaseControl = (options.apiBaseControl || process.env.M2_API_BASE_URL || 'http://127.0.0.1:18094').replace(/\/+$/, '');
  const verifyContainerControl = options.verifyContainerControl ?? (process.env.VERIFY_CONTAINER || '');
  const apiBaseVariant = (options.apiBaseVariant || process.env.M2_API_BASE_URL_ON || 'http://127.0.0.1:18095').replace(/\/+$/, '');
  const verifyContainerVariant = options.verifyContainerVariant ?? (process.env.VERIFY_CONTAINER_ON || '');
  const wardCode = options.wardCode || process.env.M2_WARD_CODE || 'AG_P_RACHGIA';
  const outDir = options.outDir || path.join(repoRoot, 'docs', 'testing', 'evidence');
  const pacingMs = options.pacingMs ?? Number(process.env.VERIFY02_ON_PACING_MS || 4500);
  const blindSeed =
    options.blindSeed !== undefined
      ? options.blindSeed
      : isMockHelper
        ? 20261214
        : crypto.randomInt(1, 0xffffffff);
  const liveRequested = isMockHelper ? false : Boolean(options.isLiveRealRun || process.env.VERIFY02_FRAMING_LIVE_REAL === 'true');
  const usedCustomInspectFn = typeof options.inspectFn === 'function';
  const usedCustomHttpGetFn = typeof options.httpGetFn === 'function';
  const items = options.queries || dataset.mainQueries;

  const varProof = await assertIsolatedBenchEnvironment({
    verifyContainer: verifyContainerVariant,
    apiBase: apiBaseVariant,
    expectedRunId: options.expectedRunIdVariant ?? '',
    inspectFn: options.inspectFn,
    httpGetFn: options.httpGetFn,
  });
  if (!varProof.llmAnswerEnabled) {
    throw new Error('ABORTED: FRAMING_AB_COMPARE Variant arm requires llmAnswerEnabled=true.');
  }

  let ctrlProof = null;
  if (controlStrategy === 'DUAL_STACK') {
    ctrlProof = await assertIsolatedBenchEnvironment({
      verifyContainer: verifyContainerControl,
      apiBase: apiBaseControl,
      expectedRunId: options.expectedRunIdControl ?? '',
      inspectFn: options.inspectFn,
      httpGetFn: options.httpGetFn,
    });
    if (!ctrlProof.llmAnswerEnabled) {
      throw new Error('ABORTED: FRAMING_AB_COMPARE DUAL_STACK Control arm requires llmAnswerEnabled=true.');
    }
  } else if (controlStrategy !== 'PRESET_SWAP_FROM_VARIANT') {
    throw new Error(`ABORTED: Unknown VERIFY02_CONTROL_STRATEGY=${controlStrategy}`);
  }

  const isRealIsolatedStack =
    !isMockHelper &&
    !usedCustomInspectFn &&
    !usedCustomHttpGetFn &&
    isValidIsolatedRealProof(varProof, true) &&
    (controlStrategy !== 'DUAL_STACK' || isValidIsolatedRealProof(ctrlProof, true));

  const requireFreshLiveEvidence = isMockHelper ? Boolean(options.requireFreshLiveEvidence) : true;
  const isolatedStackVerifiedForPair = isMockHelper ? Boolean(options.isolatedStackVerified) : isRealIsolatedStack;

  async function callArm(apiBase, armName, sleepMs) {
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const resolution = advanceContextOnUserInput(createEmptyChatContextFrame(), item.query);
      const t0 = Date.now();
      let status = 0;
      let d = null;
      let timedOut = false;
      let errorCode = '';
      try {
        const resp = await fetch(`${apiBase}/api/v1/agent/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: resolution.outboundQuery, wardCode, history: [] }),
          signal: AbortSignal.timeout(20000),
        });
        status = resp.status;
        const json = await resp.json().catch(() => null);
        d = json?.data ?? json;
        if (status !== 200) {
          errorCode = json?.code || `HTTP_${status}`;
        }
      } catch (err) {
        status = 0;
        d = null;
        timedOut = String(err?.name || err).toLowerCase().includes('timeout');
        errorCode = timedOut ? 'CLIENT_TIMEOUT' : String(err?.name || 'FETCH_ERROR');
      }
      out.push({
        item,
        armName,
        httpStatus: status,
        timedOut,
        errorCode,
        latencyMs: Date.now() - t0,
        rawData: d,
        pres: status === 200 && d ? presentOnWebAndMobile(item.query, d, wardCode) : null,
      });
      if (sleepMs > 0 && i < items.length - 1) {
        await new Promise((r) => setTimeout(r, sleepMs));
      }
    }
    return out;
  }

  const varRows = await callArm(apiBaseVariant, 'VARIANT_GEMINI_PRESET', pacingMs);
  const ctrlRows =
    controlStrategy === 'PRESET_SWAP_FROM_VARIANT'
      ? varRows.map((vr) => {
          const ctrlRaw = vr.httpStatus === 200 && vr.rawData ? buildDeterministicControlFromVariant(vr.rawData) : null;
          return {
            item: vr.item,
            armName: 'CONTROL_DEFAULT_PRESET',
            httpStatus: vr.httpStatus,
            latencyMs: vr.latencyMs,
            rawData: ctrlRaw,
            pres: vr.httpStatus === 200 && ctrlRaw ? presentOnWebAndMobile(vr.item.query, ctrlRaw, wardCode) : null,
          };
        })
      : await callArm(apiBaseControl, 'CONTROL_DEFAULT_PRESET', 250);

  const pairs = [];
  const counts = {
    totalRows: items.length,
    eligibleTone: 0,
    identicalSameText: 0,
    fallbackProvider: 0,
    templateRejected: 0,
    nonPresetVariantMode: 0,
    cachedNotFresh: 0,
    unverifiedLiveProviderCall: 0,
    webMobileDivergence: 0,
    rawQueryMutated: 0,
    overriddenByScenarioOrSafety: 0,
    factOrCitationDivergence: 0,
    nonAnswerOrError: 0,
  };

  for (let i = 0; i < items.length; i++) {
    const c = ctrlRows[i];
    const v = varRows[i];
    if (!c.pres || !v.pres) {
      counts.nonAnswerOrError++;
      pairs.push({
        id: items[i].id,
        group: items[i].group,
        infoType: items[i].infoType,
        query: items[i].query,
        classification: 'NON_ANSWER_OR_ERROR',
        rejectionReason: v.errorCode || 'HTTP_OR_EMPTY_RESPONSE',
        eligibleForToneSheet: false,
        freshLiveWordingEvidence: false,
        httpStatus: v.httpStatus,
        timedOut: v.timedOut,
        httpRoundTripMs: v.latencyMs,
        ragLatencyMs: v.pres?.ragLatencyMs ?? null,
        totalLatencyMs: v.pres?.totalLatencyMs ?? null,
      });
      continue;
    }
    const analysis = classifyFramingPair(c.pres, v.pres, {
      expectedProcedureCode: items[i].expectedProcedureCode,
      requireFreshLiveEvidence,
      isolatedStackVerified: isolatedStackVerifiedForPair,
    });
    if (analysis.classification === 'ELIGIBLE_TONE') counts.eligibleTone++;
    else if (analysis.classification === 'IDENTICAL_SAME_TEXT') counts.identicalSameText++;
    else if (analysis.classification === 'FALLBACK_PROVIDER') counts.fallbackProvider++;
    else if (analysis.classification === 'TEMPLATE_REJECTED') counts.templateRejected++;
    else if (analysis.classification === 'NON_PRESET_VARIANT_MODE') counts.nonPresetVariantMode++;
    else if (analysis.classification === 'CACHED_NOT_FRESH_PROVIDER_CALL') counts.cachedNotFresh++;
    else if (analysis.classification === 'UNVERIFIED_LIVE_PROVIDER_CALL') counts.unverifiedLiveProviderCall++;
    else if (analysis.classification === 'WEB_MOBILE_DIVERGENCE') counts.webMobileDivergence++;
    else if (analysis.classification === 'RAW_QUERY_MUTATED') counts.rawQueryMutated++;
    else if (analysis.classification === 'OVERRIDDEN_BY_SCENARIO_OR_SAFETY') counts.overriddenByScenarioOrSafety++;
    else if (analysis.classification === 'FACT_OR_CITATION_DIVERGENCE') counts.factOrCitationDivergence++;
    else counts.nonAnswerOrError++;

    pairs.push({
      id: items[i].id,
      group: items[i].group,
      infoType: items[i].infoType,
      query: items[i].query,
      ...analysis,
      httpStatus: v.httpStatus,
      timedOut: v.timedOut,
      httpRoundTripMs: v.latencyMs,
      ragLatencyMs: v.pres.ragLatencyMs,
      totalLatencyMs: v.pres.totalLatencyMs,
      controlText: c.pres.webText,
      variantText: v.pres.webText,
    });
  }

  const realExportGate = isMockHelper
    ? {
        realExportAllowed: false,
        exportLabel: 'DRAFT',
        liveRequested: false,
        usedMockHooks: true,
        variantProofValid: false,
        controlProofValid: null,
        eligibleToneCount: counts.eligibleTone,
        verifiedFreshLiveEligibleCount: 0,
        blockedReasons: ['MOCK_HELPER_ALWAYS_DRAFT'],
        requiredConditions: [],
      }
    : evaluateRealExportGate({
        liveRequested,
        usedCustomInspectFn,
        usedCustomHttpGetFn,
        controlStrategy,
        controlProof: ctrlProof,
        variantProof: varProof,
        pairs,
      });

  const allowRealLabel = !isMockHelper && realExportGate.realExportAllowed;
  const total = items.length;
  const freshLiveLlmPresetCount = varRows.filter(
    (r) =>
      r.pres &&
      r.pres.renderMode === 'LLM_PRESET' &&
      r.pres.cached === false &&
      typeof r.pres.wordingLatencyMs === 'number' &&
      r.pres.wordingLatencyMs > 0
  ).length;
  const cachedVariantCount = varRows.filter((r) => r.pres?.cached === true).length;
  const missingWordingLatencyCount = varRows.filter(
    (r) =>
      r.pres &&
      r.pres.renderMode === 'LLM_PRESET' &&
      !(typeof r.pres.wordingLatencyMs === 'number' && r.pres.wordingLatencyMs > 0)
  ).length;

  const freshLiveRows = varRows.filter(
    (r) =>
      r.pres &&
      r.pres.renderMode === 'LLM_PRESET' &&
      r.pres.cached === false &&
      typeof r.pres.wordingLatencyMs === 'number' &&
      r.pres.wordingLatencyMs > 0
  );
  const httpSummary = {
    totalQueries: total,
    http200Count: varRows.filter((r) => r.httpStatus === 200).length,
    http429Count: varRows.filter((r) => r.httpStatus === 429).length,
    http503Count: varRows.filter((r) => r.httpStatus === 503).length,
    timeoutCount: varRows.filter((r) => r.timedOut).length,
    otherErrorCount: varRows.filter((r) => r.httpStatus !== 200 && r.httpStatus !== 429 && r.httpStatus !== 503 && !r.timedOut).length,
  };
  const latencySummary = {
    allQueries: {
      ragLatencyMs: summarizeStageLatency(varRows.map((r) => r.pres?.ragLatencyMs)),
      wordingLatencyMs: summarizeStageLatency(varRows.map((r) => r.pres?.wordingLatencyMs)),
      totalLatencyMs: summarizeStageLatency(varRows.map((r) => r.pres?.totalLatencyMs)),
      httpRoundTripMs: summarizeStageLatency(varRows.map((r) => r.latencyMs)),
    },
    freshLiveLlmPresetOnly: {
      ragLatencyMs: summarizeStageLatency(freshLiveRows.map((r) => r.pres?.ragLatencyMs)),
      wordingLatencyMs: summarizeStageLatency(freshLiveRows.map((r) => r.pres?.wordingLatencyMs)),
      totalLatencyMs: summarizeStageLatency(freshLiveRows.map((r) => r.pres?.totalLatencyMs)),
      httpRoundTripMs: summarizeStageLatency(freshLiveRows.map((r) => r.latencyMs)),
    },
  };

  const framingReport = {
    timestamp: new Date().toISOString(),
    mode: isMockHelper
      ? 'FRAMING_AB_COMPARE_MOCK_DRAFT'
      : allowRealLabel
        ? 'FRAMING_AB_COMPARE_LIVE'
        : liveRequested
          ? 'FRAMING_AB_COMPARE_DRAFT_FAIL_CLOSED'
          : 'FRAMING_AB_COMPARE_DRAFT',
    exportLabel: allowRealLabel ? 'REAL' : 'DRAFT',
    realExportGate,
    runtimeTelemetry: {
      freshLiveLlmPresetCount,
      cachedVariantCount,
      missingWordingLatencyCount,
      note: 'Config flag llmAnswerEnabled=true is NOT proof of live Gemini calls; live proof requires non-cached LLM_PRESET responses with wordingLatencyMs > 0 on a verified isolated stack.',
    },
    httpSummary,
    latencySummary,
    controlProof: ctrlProof,
    variantProof: varProof,
    ratios: {
      eligibleTone: `${counts.eligibleTone}/${total}`,
      identicalSameText: `${counts.identicalSameText}/${total}`,
      fallbackProvider: `${counts.fallbackProvider}/${total}`,
      templateRejected: `${counts.templateRejected}/${total}`,
      nonPresetVariantMode: `${counts.nonPresetVariantMode}/${total}`,
      cachedNotFresh: `${counts.cachedNotFresh}/${total}`,
      unverifiedLiveProviderCall: `${counts.unverifiedLiveProviderCall}/${total}`,
      webMobileDivergence: `${counts.webMobileDivergence}/${total}`,
      rawQueryMutated: `${counts.rawQueryMutated}/${total}`,
      overriddenByScenarioOrSafety: `${counts.overriddenByScenarioOrSafety}/${total}`,
      factOrCitationDivergence: `${counts.factOrCitationDivergence}/${total}`,
      nonAnswerOrError: `${counts.nonAnswerOrError}/${total}`,
    },
    counts,
    pairs: pairs.map(({ controlText, variantText, ...rest }) => rest),
  };

  fs.mkdirSync(outDir, { recursive: true });
  const prefix = allowRealLabel ? 'verify02_framing_REAL' : 'verify02_framing_DRAFT';
  const techFile = path.join(outDir, `${prefix}_technical_report.json`);
  fs.writeFileSync(techFile, `${JSON.stringify(framingReport, null, 2)}\n`, 'utf8');

  // Tone blind sheet contains ONLY eligible pairs where LLM_PRESET differed cleanly in framing alone
  const eligiblePairs = pairs.filter((p) => p.eligibleForToneSheet);
  const rng = createRng(blindSeed);
  const sheetLines = ['pairId,group,infoType,query,optionA,optionB,winnerChoice(A/B/TIE),notes'];
  const keyLines = ['pairId,seed,optionAMode,optionBMode,variantRenderMode,variantOrigin'];
  for (const p of eligiblePairs) {
    const putCtrlFirst = rng() < 0.5;
    const optionA = putCtrlFirst ? p.controlText : p.variantText;
    const optionB = putCtrlFirst ? p.variantText : p.controlText;
    sheetLines.push([p.id, p.group, p.infoType, p.query, optionA, optionB, '', ''].map(csvEscape).join(','));
    keyLines.push(
      [
        p.id,
        blindSeed,
        putCtrlFirst ? 'CONTROL_DEFAULT_PRESET' : 'VARIANT_GEMINI_PRESET',
        putCtrlFirst ? 'VARIANT_GEMINI_PRESET' : 'CONTROL_DEFAULT_PRESET',
        p.variantRenderMode,
        p.variantOrigin,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  const sheetFile = path.join(outDir, `${prefix}_tone_sheet.csv`);
  const keyFile = path.join(outDir, `${prefix}_tone_key.csv`);
  fs.writeFileSync(sheetFile, `${sheetLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(keyFile, `${keyLines.join('\n')}\n`, 'utf8');

  return { framingReport, techFile, sheetFile, keyFile };
}

/**
 * Production/Real export entrypoint: strictly enforces real isolated stack metadata and
 * fresh live Gemini runtime telemetry (`cached=false`, `LLM_PRESET`, `wordingLatencyMs > 0`).
 * Fails closed to `_DRAFT_` if any proof condition is missing.
 */
export async function runFramingAbCompare(dataset, options = {}) {
  return executeFramingAbCompare(dataset, options, { isMockHelper: false });
}

/**
 * Offline/Fixture simulation helper: strictly separated from real export path and NEVER emits `REAL`.
 */
export async function runFramingAbCompareMock(dataset, options = {}) {
  return executeFramingAbCompare(dataset, options, { isMockHelper: true });
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCliEntry) {
  const mode = (process.env.VERIFY02_FRAMING_MODE || 'OFFLINE_PREFLIGHT').toUpperCase();
  const { data } = loadFramingDataset();
  if (mode === 'OFFLINE_PREFLIGHT') {
    runOfflinePreflight(data)
      .then((res) => {
        console.log(JSON.stringify({
          mode: res.mode,
          overlapWithLatCount: res.overlapWithLatCount,
          mainEligibleCount: res.mainEligibleCount,
          mainTotal: res.mainTotal,
          backupEligibleCount: res.backupEligibleCount,
          backupTotal: res.backupTotal,
          negativeCounterexamplesPassed: res.negativeCounterexamplesPassed,
          negativeCounterexamplesTotal: res.negativeCounterexamplesTotal,
        }, null, 2));
      })
      .catch((err) => {
        console.error(err);
        process.exit(1);
      });
  } else if (mode === 'FLAG_OFF_PREFLIGHT') {
    runFlagOffPreflight(data)
      .then(({ report, outPath }) => {
        console.log(JSON.stringify({
          mode: report.mode,
          outPath,
          geminiCalled: report.geminiCalled,
          mainSummary: report.mainSummary,
          backupSummary: report.backupSummary,
          mainNonAnswer: report.mainRows.filter((r) => !r.eligibleAtCurrentCommit).map((r) => ({ id: r.id, failureReason: r.failureReason })),
          backupNonAnswer: report.backupRows.filter((r) => !r.eligibleAtCurrentCommit).map((r) => ({ id: r.id, failureReason: r.failureReason })),
        }, null, 2));
      })
      .catch((err) => {
        console.error(err);
        process.exit(1);
      });
  } else if (mode === 'FRAMING_AB_COMPARE') {
    runFramingAbCompare(data)
      .then(({ framingReport, techFile, sheetFile }) => {
        console.log(JSON.stringify({
          mode: framingReport.mode,
          exportLabel: framingReport.exportLabel,
          realExportAllowed: framingReport.realExportGate?.realExportAllowed,
          blockedReasons: framingReport.realExportGate?.blockedReasons || [],
          ratios: framingReport.ratios,
          techFile,
          sheetFile,
        }, null, 2));
      })
      .catch((err) => {
        console.error(err);
        process.exit(1);
      });
  } else {
    console.error(`Unknown VERIFY02_FRAMING_MODE=${mode}`);
    process.exit(1);
  }
}
