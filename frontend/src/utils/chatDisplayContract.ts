import type {
  ChatAnswerOrigin,
  ChatDecision,
  HitlRecordStatus,
  RagResponse,
} from '../api/modules/ragTypes';

export const NEUTRAL_HITL_DISPLAY_TEXT =
  'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Bạn có thể chọn thủ tục gợi ý bên dưới hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã/phường để được hướng dẫn chính xác.';

export interface ResolvedChatDisplay {
  rawDecision: ChatDecision;
  hitlRecordStatus: HitlRecordStatus;
  answerOrigin: ChatAnswerOrigin;
  displayText: string;
  permissionDenied: boolean;
  injectionBlocked: boolean;
  fallbackUsed: boolean;
  cached: boolean;
  showCitations: boolean;
  showProcedureMenu: boolean;
  isConfirmedHitlRecorded: boolean;
  verifiedProcedureCode: string | null;
  sourceCount: number;
}

/**
 * Resolves the canonical ChatDisplayContract v1.1 presentation state for Web UI, TTS, and Copy,
 * with strict backward-compatible fallback for legacy payloads lacking `display`.
 */
export function resolveChatDisplay(resp?: RagResponse | null): ResolvedChatDisplay {
  if (!resp) {
    return {
      rawDecision: 'ABSTAIN',
      hitlRecordStatus: 'NOT_RECORDED',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      displayText: '',
      permissionDenied: false,
      injectionBlocked: false,
      fallbackUsed: false,
      cached: false,
      showCitations: false,
      showProcedureMenu: false,
      isConfirmedHitlRecorded: false,
      verifiedProcedureCode: null,
      sourceCount: 0,
    };
  }

  const display = resp.display;

  const rawDecision: ChatDecision =
    display?.rawDecision ??
    (resp.hitlQueued
      ? 'HITL'
      : resp.needsClarification
        ? 'CLARIFY'
        : resp.abstained
          ? 'ABSTAIN'
          : 'ANSWER');

  // Never infer 'RECORDED' without explicit display.hitlRecordStatus === 'RECORDED'
  const hitlRecordStatus: HitlRecordStatus =
    display?.hitlRecordStatus ??
    (!resp.hitlQueued
      ? 'NOT_RECORDED'
      : resp.cached === true
        ? 'CACHED_PREVIOUSLY'
        : 'UNCONFIRMED');

  const answerOrigin: ChatAnswerOrigin =
    display?.answerOrigin ??
    (rawDecision === 'ANSWER' ? 'UNKNOWN' : 'DETERMINISTIC_GUARDRAIL');

  const rawDisplayText = display?.displayText;
  const isNonAssertiveDisplayText =
    typeof rawDisplayText === 'string' &&
    rawDisplayText.trim().length > 0 &&
    !rawDisplayText.toLowerCase().includes('đã được ghi nhận');

  const displayText =
    hitlRecordStatus === 'CACHED_PREVIOUSLY' || hitlRecordStatus === 'UNCONFIRMED'
      ? isNonAssertiveDisplayText
        ? rawDisplayText
        : NEUTRAL_HITL_DISPLAY_TEXT
      : (display?.displayText ?? resp.answer ?? '');

  const permissionDenied = Boolean(display?.permissionDenied);
  const injectionBlocked = Boolean(display?.injectionBlocked);
  const fallbackUsed = Boolean(display?.fallbackUsed);
  const cached = Boolean(display?.cached ?? resp.cached);

  const citationsCount = Array.isArray(resp.citations) ? resp.citations.length : 0;
  const showCitations =
    typeof display?.showCitations === 'boolean'
      ? display.showCitations
      : citationsCount > 0;

  const showProcedureMenu =
    typeof display?.showProcedureMenu === 'boolean'
      ? display.showProcedureMenu
      : permissionDenied ||
          injectionBlocked ||
          answerOrigin === 'FALLBACK_OVERLOAD' ||
          fallbackUsed ||
          Boolean(resp.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:'))
        ? false
        : Array.isArray(resp.suggestions) && resp.suggestions.length > 0;

  return {
    rawDecision,
    hitlRecordStatus,
    answerOrigin,
    displayText,
    permissionDenied,
    injectionBlocked,
    fallbackUsed,
    cached,
    showCitations,
    showProcedureMenu,
    isConfirmedHitlRecorded: hitlRecordStatus === 'RECORDED',
    verifiedProcedureCode:
      display?.verifiedProcedureCode !== undefined
        ? display.verifiedProcedureCode
        : (resp.resolvedProcedureCode ?? null),
    sourceCount:
      typeof display?.sourceCount === 'number' ? display.sourceCount : citationsCount,
  };
}
