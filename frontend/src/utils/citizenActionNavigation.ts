/**
 * Pure Web action-routing helper for CompactAnswerAction buttons (Prompt 2).
 * Ensures navigation actions open real routes/modals/links and NEVER send button labels as chat queries.
 */

import type { CompactAnswerAction, CompactChatAnswer } from './compactChatAnswer';

/**
 * Quyết định hiển thị thẻ gọn Answer-First / dữ kiện bị chặn trung thực
 * ngay cả khi 2 cờ compact mặc định đang OFF/OFF.
 */
export function shouldRenderCompactAnswerCard(compact?: CompactChatAnswer | null): boolean {
  if (!compact) return false;
  return Boolean(
    compact.isCompactMode ||
      compact.isPublicCatalogCard ||
      compact.mode === 'OVERVIEW_COMPACT' ||
      compact.suppressGuessedProcedure ||
      (compact.mode === 'SCENARIO_GUIDANCE' && Boolean(compact.details)) ||
      compact.mode === 'FRUSTRATION_WAIT_GUIDE' ||
      compact.mode === 'NO_CONTEXT_GUIDE' ||
      compact.mode === 'GREETING_GUIDE' ||
      compact.mode === 'PROXY_OR_REMOTE_GUIDANCE' ||
      compact.mode === 'DIRECT_UNVERIFIED_HONEST' ||
      compact.blockedFields.length > 0 ||
      (compact.mode === 'NEED_PROCEDURE_CLARIFY' && compact.hideProcedureNameQuestion)
  );
}

export type WebActionTarget =
  | { kind: 'route'; to: string }
  | { kind: 'one-stop-modal' }
  | { kind: 'external-url'; href: string }
  | { kind: 'details-toggle' };

export function resolveWebCompactActionTarget(action: CompactAnswerAction): WebActionTarget {
  switch (action.id) {
    case 'open-my-dossiers':
      return { kind: 'route', to: '/citizen/form#tracking' };
    case 'open-one-stop-office':
      return { kind: 'one-stop-modal' };
    case 'check-official-source':
      if (action.url && /^https:\/\//i.test(action.url)) {
        return { kind: 'external-url', href: action.url };
      }
      return { kind: 'route', to: '/citizen/procedures' };
    case 'open-details':
    case 'open-full-docs':
    default:
      return { kind: 'details-toggle' };
  }
}
