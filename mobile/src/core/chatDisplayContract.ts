import type {
  ChatAnswerOrigin,
  ChatDecision,
  HitlRecordStatus,
  RagAskResponse,
} from '../types/api.types';

export const NEUTRAL_HITL_DISPLAY_TEXT =
  'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Bạn có thể chọn thủ tục gợi ý bên dưới hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã/phường để được hướng dẫn chính xác.';

export interface ResolvedChatDisplay {
  contractVersion: string;
  rawDecision: ChatDecision;
  displayText: string;
  answerOrigin: ChatAnswerOrigin;
  hitlRecordStatus: HitlRecordStatus;
  permissionDenied: boolean;
  injectionBlocked: boolean;
  fallbackUsed: boolean;
  cached: boolean;
  showCitations: boolean;
  showProcedureMenu: boolean;
  verifiedProcedureCode: string | null;
  sourceCount: number;
  isConfirmedHitlRecorded: boolean;
}

/**
 * Resolves the canonical v1.1 ChatDisplayContract from any RagAskResponse
 * with backward-compatible fallback for legacy or offline payloads.
 */
export function resolveChatDisplay(resp?: RagAskResponse | null): ResolvedChatDisplay {
  if (!resp) {
    return {
      contractVersion: '1.1',
      rawDecision: 'ABSTAIN',
      displayText: '',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      hitlRecordStatus: 'NOT_RECORDED',
      permissionDenied: false,
      injectionBlocked: false,
      fallbackUsed: false,
      cached: false,
      showCitations: false,
      showProcedureMenu: false,
      verifiedProcedureCode: null,
      sourceCount: 0,
      isConfirmedHitlRecorded: false,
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

  // Never infer 'RECORDED' unless display.hitlRecordStatus explicitly states 'RECORDED'.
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

  let displayText: string;
  if (hitlRecordStatus === 'CACHED_PREVIOUSLY' || hitlRecordStatus === 'UNCONFIRMED') {
    const candidate = display?.displayText;
    if (
      typeof candidate === 'string' &&
      candidate.trim().length > 0 &&
      !candidate.toLowerCase().includes('đã được ghi nhận')
    ) {
      displayText = candidate;
    } else {
      displayText = NEUTRAL_HITL_DISPLAY_TEXT;
    }
  } else {
    displayText = display?.displayText ?? resp.answer ?? '';
  }

  const permissionDenied = Boolean(display?.permissionDenied);
  const injectionBlocked = Boolean(display?.injectionBlocked);
  const fallbackUsed = Boolean(display?.fallbackUsed);
  const cached =
    typeof display?.cached === 'boolean' ? display.cached : Boolean(resp.cached);
  const showCitations =
    typeof display?.showCitations === 'boolean'
      ? display.showCitations
      : Boolean(resp.citations && resp.citations.length > 0);

  const showProcedureMenu =
    typeof display?.showProcedureMenu === 'boolean'
      ? display.showProcedureMenu
      : permissionDenied ||
        injectionBlocked ||
        fallbackUsed ||
        answerOrigin === 'FALLBACK_OVERLOAD' ||
        Boolean(resp.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:'))
      ? false
      : Array.isArray(resp.suggestions) && resp.suggestions.length > 0;

  const verifiedProcedureCode =
    display?.verifiedProcedureCode !== undefined
      ? display.verifiedProcedureCode
      : resp.resolvedProcedureCode ?? null;

  const sourceCount =
    typeof display?.sourceCount === 'number'
      ? display.sourceCount
      : Array.isArray(resp.citations)
      ? resp.citations.length
      : 0;

  return {
    contractVersion: display?.contractVersion || '1.1',
    rawDecision,
    displayText,
    answerOrigin,
    hitlRecordStatus,
    permissionDenied,
    injectionBlocked,
    fallbackUsed,
    cached,
    showCitations,
    showProcedureMenu,
    verifiedProcedureCode,
    sourceCount,
    isConfirmedHitlRecorded: hitlRecordStatus === 'RECORDED',
  };
}

/**
 * Selects a non-assertive, role-aware abstention header title.
 * Never claims a question was recorded unless `isConfirmedHitlRecorded === true`.
 */
export function resolveAbstentionHeaderTitle(
  resolved: ResolvedChatDisplay,
  responseSource?: 'online' | 'offline' | 'cache'
): string {
  if (resolved.permissionDenied) {
    return 'Chức năng chỉ dành cho Cán bộ xã';
  }
  if (resolved.injectionBlocked) {
    return 'Yêu cầu bị từ chối vì lý do an toàn';
  }
  if (resolved.fallbackUsed || resolved.answerOrigin === 'FALLBACK_OVERLOAD') {
    return 'Hệ thống trợ lý đang tạm quá tải';
  }
  if (resolved.rawDecision === 'HITL') {
    if (resolved.isConfirmedHitlRecorded) {
      return 'Câu hỏi đã được ghi nhận để cán bộ rà soát';
    }
    return responseSource === 'offline'
      ? 'Chưa tìm thấy trong dữ liệu ngoại tuyến'
      : 'Chưa đủ thông tin để trả lời ngay';
  }
  if (responseSource === 'offline') {
    return 'Chưa tìm thấy trong dữ liệu ngoại tuyến';
  }
  return 'Ngoài phạm vi 40 thủ tục cấp xã';
}
