/**
 * Pure Mobile action-routing helper for CompactAnswerAction buttons (Prompt 2).
 * Ensures navigation actions open real tabs/modals/external links and NEVER send button labels as chat queries.
 */

import type { CompactAnswerAction } from './compactChatAnswer';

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
