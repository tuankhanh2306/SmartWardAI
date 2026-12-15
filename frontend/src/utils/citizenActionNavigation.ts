/**
 * Pure Web action-routing helper for CompactAnswerAction buttons (Prompt 2).
 * Ensures navigation actions open real routes/modals/links and NEVER send button labels as chat queries.
 */

import type { CompactAnswerAction } from './compactChatAnswer';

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
