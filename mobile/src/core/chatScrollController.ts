/**
 * Single Chat Scroll & Request-Ordering Controller (T09) for Mobile (`LegalRagChatScreen`).
 * Guarantees:
 *  - Anchors viewport to the TOP of the newly submitted turn when the user sends a message.
 *  - NEVER auto-scrolls away from what the user is reading when an async response arrives,
 *    when the keyboard opens/closes, when "Xem chi tiết" toggles, or when scrolled up.
 *  - Deduplicates rapid double-taps on the same turn & rejects stale / out-of-order replies.
 */

export type ScrollAction = 'ANCHOR_NEW_TURN' | 'NONE';

export interface ChatScrollState {
  isUserScrolledUp: boolean;
  viewportOffsetY: number;
  contentHeight: number;
  layoutHeight: number;
  activeSessionEpoch: number;
  latestRequestId: number;
  inFlightNormalizedQuery: string | null;
  lastSendTimestampMs: number;
  turnTopOffsets: Record<string, number>;
  anchoredTurnId: string | null;
}

export function createChatScrollState(initialEpoch = 0): ChatScrollState {
  return {
    isUserScrolledUp: false,
    viewportOffsetY: 0,
    contentHeight: 0,
    layoutHeight: 0,
    activeSessionEpoch: initialEpoch,
    latestRequestId: 0,
    inFlightNormalizedQuery: null,
    lastSendTimestampMs: 0,
    turnTopOffsets: {},
    anchoredTurnId: null,
  };
}

export function beginSendRequest(
  state: ChatScrollState,
  turnId: string,
  normalizedQuery: string,
  nowMs: number,
  debounceMs = 450
): {
  accepted: boolean;
  requestId: number;
  scrollAction: ScrollAction;
  nextState: ChatScrollState;
} {
  if (
    state.inFlightNormalizedQuery === normalizedQuery &&
    nowMs - state.lastSendTimestampMs < debounceMs
  ) {
    return {
      accepted: false,
      requestId: state.latestRequestId,
      scrollAction: 'NONE',
      nextState: state,
    };
  }

  const nextReqId = state.latestRequestId + 1;
  return {
    accepted: true,
    requestId: nextReqId,
    scrollAction: 'ANCHOR_NEW_TURN',
    nextState: {
      ...state,
      latestRequestId: nextReqId,
      inFlightNormalizedQuery: normalizedQuery,
      lastSendTimestampMs: nowMs,
      anchoredTurnId: turnId,
      // When user explicitly sends a new message, return focus to the new turn header
      isUserScrolledUp: false,
    },
  };
}

export function updateScrollMetrics(
  state: ChatScrollState,
  metrics: { offsetY: number; contentHeight: number; layoutHeight: number }
): ChatScrollState {
  const distanceFromBottom =
    metrics.contentHeight - (metrics.offsetY + metrics.layoutHeight);
  const scrolledUp = distanceFromBottom > 48;
  return {
    ...state,
    viewportOffsetY: metrics.offsetY,
    contentHeight: metrics.contentHeight,
    layoutHeight: metrics.layoutHeight,
    isUserScrolledUp: scrolledUp,
    anchoredTurnId: scrolledUp ? null : state.anchoredTurnId,
  };
}

export function onUserScrollDragStart(state: ChatScrollState): ChatScrollState {
  if (!state.anchoredTurnId) {
    return state;
  }
  return {
    ...state,
    anchoredTurnId: null,
  };
}

export function registerTurnTopOffset(
  state: ChatScrollState,
  turnId: string,
  topY: number
): { targetScrollY: number | null; nextState: ChatScrollState } {
  const nextOffsets = {
    ...state.turnTopOffsets,
    [turnId]: Math.max(0, topY),
  };
  const shouldAnchor = state.anchoredTurnId === turnId && !state.isUserScrolledUp;
  return {
    targetScrollY: shouldAnchor ? Math.max(0, topY) : null,
    nextState: {
      ...state,
      turnTopOffsets: nextOffsets,
      anchoredTurnId: shouldAnchor ? null : state.anchoredTurnId,
    },
  };
}

export function onAsyncReplySettled(
  state: ChatScrollState,
  requestEpoch: number,
  requestId: number
): {
  acceptReply: boolean;
  scrollAction: ScrollAction;
  nextState: ChatScrollState;
} {
  if (requestEpoch !== state.activeSessionEpoch) {
    return {
      acceptReply: false,
      scrollAction: 'NONE',
      nextState: state,
    };
  }
  if (requestId !== state.latestRequestId) {
    return {
      acceptReply: false,
      scrollAction: 'NONE',
      nextState: state,
    };
  }
  return {
    acceptReply: true,
    // Never jump viewport when the response lands or when user is reading earlier turns
    scrollAction: 'NONE',
    nextState: {
      ...state,
      anchoredTurnId: null,
      inFlightNormalizedQuery: null,
    },
  };
}

export function onKeyboardOrExpandToggle(state: ChatScrollState): ScrollAction {
  void state;
  // Never yank viewport position when keyboard opens/closes or "Xem chi tiết" toggles
  return 'NONE';
}

export function resetChatScrollSession(state: ChatScrollState): ChatScrollState {
  return {
    ...createChatScrollState(state.activeSessionEpoch + 1),
  };
}
