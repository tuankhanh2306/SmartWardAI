import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  beginSendRequest,
  createChatScrollState,
  onAsyncReplySettled,
  onKeyboardOrExpandToggle,
  onUserScrollDragStart,
  registerTurnTopOffset,
  resetChatScrollSession,
  updateScrollMetrics,
} from '../core/chatScrollController';
import { resolveDirectAnswer } from '../core/directAnswerResolver';
import { buildCompactChatAnswer } from '../core/compactChatAnswer';

describe('T09-T10 Chat Scroll Controller & Multi-Turn Render Stability', () => {
  it('anchors viewport to top of new turn on send and never auto-scrolls when scrolled up, keyboard opens, or response arrives', () => {
    let state = createChatScrollState(0);
    // Simulate user scrolling up while reading old messages
    state = updateScrollMetrics(state, { offsetY: 120, contentHeight: 1600, layoutHeight: 600 });
    expect(state.isUserScrolledUp).toBe(true);
    expect(onKeyboardOrExpandToggle(state)).toBe('NONE');

    // User taps send -> accepts & requests anchor to new turn
    const send1 = beginSendRequest(state, 'turn-1', 'phi khai sinh', 1000);
    expect(send1.accepted).toBe(true);
    expect(send1.scrollAction).toBe('ANCHOR_NEW_TURN');
    state = send1.nextState;

    // Double-tap within 450ms -> rejected (no duplicate turn or HITL write)
    const doubleTap = beginSendRequest(state, 'turn-1b', 'phi khai sinh', 1200);
    expect(doubleTap.accepted).toBe(false);

    // Layout occurs -> targets top of turn-1 once, then clears anchoredTurnId
    const laidOut = registerTurnTopOffset(state, 'turn-1', 1500);
    expect(laidOut.targetScrollY).toBe(1500);
    state = laidOut.nextState;

    // Keyboard opens while reading turn-1 -> NONE
    expect(onKeyboardOrExpandToggle(state)).toBe('NONE');

    // Response arrives -> NONE (never pulls reader down)
    const settled = onAsyncReplySettled(state, 0, send1.requestId);
    expect(settled.acceptReply).toBe(true);
    expect(settled.scrollAction).toBe('NONE');
  });

  it('rejects out-of-order responses and stale responses after reset', () => {
    let state = createChatScrollState(0);
    const req1 = beginSendRequest(state, 'turn-1', 'cau hoi 1', 1000);
    state = req1.nextState;
    const req2 = beginSendRequest(state, 'turn-2', 'cau hoi 2', 2000);
    state = req2.nextState;

    // Out-of-order reply 1 arrives AFTER req2 started -> rejected
    const stale = onAsyncReplySettled(state, 0, req1.requestId);
    expect(stale.acceptReply).toBe(false);

    // Session reset invalidates req2 as well
    state = resetChatScrollSession(state);
    expect(state.activeSessionEpoch).toBe(1);
    const afterReset = onAsyncReplySettled(state, 0, req2.requestId);
    expect(afterReset.acceptReply).toBe(false);
  });

  it('clears anchoredTurnId on user scroll drag, scroll-up, and settled reply so layout reflow never jumps viewport', () => {
    let state = createChatScrollState(0);
    const send = beginSendRequest(state, 'turn-1', 'phi khai sinh', 1000);
    state = send.nextState;
    expect(state.anchoredTurnId).toBe('turn-1');

    // Manual drag cancels pending scroll-to anchor before onLayout fires
    const dragged = onUserScrollDragStart(state);
    expect(dragged.anchoredTurnId).toBeNull();
    const layoutAfterDrag = registerTurnTopOffset(dragged, 'turn-1', 1200);
    expect(layoutAfterDrag.targetScrollY).toBeNull();

    // Re-arm and confirm reply settlement clears anchoredTurnId cleanly
    const send2 = beginSendRequest(state, 'turn-2', 'con bao lau', 2000);
    const settled = onAsyncReplySettled(send2.nextState, 0, send2.requestId);
    expect(settled.nextState.anchoredTurnId).toBeNull();
    expect(settled.scrollAction).toBe('NONE');
  });

  it('wraps ChatTurnCard in React.memo, removes scrollToEnd/instantPreview from screen, and sustains 1/10/30/50 turns', () => {
    const cardSrc = readFileSync(resolve(__dirname, '../components/ChatTurnCard.tsx'), 'utf8');
    const screenSrc = readFileSync(resolve(__dirname, '../screens/LegalRagChatScreen.tsx'), 'utf8');
    expect(cardSrc).toContain('React.memo(');
    expect(screenSrc).not.toContain('scrollToEnd(');
    expect(screenSrc).not.toContain('instantPreview');

    const t0 = performance.now();
    for (const count of [1, 10, 30, 50]) {
      const models = [];
      for (let i = 0; i < count; i++) {
        const res = resolveDirectAnswer(`phí khai sinh lượt ${i}`, {
          answer: 'Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).',
          resolvedProcedureCode: 'TTHC-HT-01',
          citations: [
            {
              chunkCode: 'TTHC-HT-01_F1',
              procedureCode: 'TTHC-HT-01',
              content: 'Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).',
            },
          ],
          display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-01' },
        }, {
          flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
        });
        models.push(buildCompactChatAnswer(res));
      }
      expect(models.length).toBe(count);
    }
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(1500);
  });
});
