/**
 * Pure Mobile action-routing helper for CompactAnswerAction buttons (Prompt 2).
 * Ensures navigation actions open real tabs/modals/external links and NEVER send button labels as chat queries.
 */

import type { CompactAnswerAction, CompactChatAnswer } from './compactChatAnswer';

/**
 * Quyết định hiển thị thẻ gọn Answer-First / dữ kiện bị chặn trung thực
 * ngay cả khi 2 cờ compact mặc định đang OFF/OFF.
 */
export function shouldRenderCompactTurnCard(compact?: CompactChatAnswer | null): boolean {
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

export type MobileActionTarget =
  | { kind: 'tab'; tab: 'MyDossiersTab' }
  | { kind: 'one-stop-modal' }
  | { kind: 'external-url'; url: string }
  | { kind: 'catalog-subtab' }
  | { kind: 'details-toggle' };

export function resolveMobileCompactActionTarget(action: CompactAnswerAction): MobileActionTarget {
  switch (action.id) {
    case 'open-my-dossiers':
      return { kind: 'tab', tab: 'MyDossiersTab' };
    case 'open-one-stop-office':
      return { kind: 'one-stop-modal' };
    case 'check-official-source':
      if (action.url && /^https:\/\//i.test(action.url)) {
        return { kind: 'external-url', url: action.url };
      }
      return { kind: 'catalog-subtab' };
    case 'open-details':
    case 'open-full-docs':
    default:
      return { kind: 'details-toggle' };
  }
}
