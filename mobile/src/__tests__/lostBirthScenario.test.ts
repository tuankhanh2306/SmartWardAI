import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import { LOST_BIRTH_LEGAL_SOURCES } from '../core/civilStatusScenarios';

describe('M2-02 Lost Birth Certificate Scenario (Mobile)', () => {
  it('runs full chain "mất giấy khai sinh" -> "mất bản chính" -> "2010" -> "không biết sổ còn không" with explicit pendingQuestion', () => {
    let frame = createEmptyChatContextFrame();

    const t1 = advanceContextOnUserInput(frame, 'mất giấy khai sinh');
    expect(t1.outboundQuery).toBe('mất giấy khai sinh');
    const p1 = resolvePostDecisionPresentation(t1, { abstained: true });
    expect(p1.scenarioMatched).toBe(true);
    expect(p1.pendingQuestionSignal).toBe('LOST_PAPER_KIND');
    expect(p1.displayTextOverride).toContain('TTHC-HT-04');
    expect(p1.displayTextOverride).toContain('Thông tư 22/2025/TT-BYT');
    expect(p1.displayTextOverride).not.toContain('27/2019');
    frame = updateContextAfterBotReply(t1.nextFrame, {
      abstained: true,
      scenarioMatched: p1.scenarioMatched,
      pendingQuestion: p1.pendingQuestionSignal,
    });
    expect(frame.pendingQuestion).toBe('LOST_PAPER_KIND');

    const t2 = advanceContextOnUserInput(frame, 'mất bản chính');
    const p2 = resolvePostDecisionPresentation(t2, { abstained: true });
    expect(p2.pendingQuestionSignal).toBe('REGISTRATION_YEAR');
    frame = updateContextAfterBotReply(t2.nextFrame, {
      abstained: true,
      scenarioMatched: p2.scenarioMatched,
      pendingQuestion: p2.pendingQuestionSignal,
    });

    const tBirth = advanceContextOnUserInput(frame, 'tôi sinh năm 2010');
    expect(tBirth.nextFrame.confirmedFacts.birthYear).toBe(2010);
    expect(tBirth.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    const pBirth = resolvePostDecisionPresentation(tBirth, { abstained: true });
    expect(pBirth.pendingQuestionSignal).toBe('REGISTRATION_YEAR');
    frame = updateContextAfterBotReply(tBirth.nextFrame, {
      abstained: true,
      scenarioMatched: pBirth.scenarioMatched,
      pendingQuestion: pBirth.pendingQuestionSignal,
    });

    const t3 = advanceContextOnUserInput(frame, '2010');
    expect(t3.nextFrame.confirmedFacts.registrationYear).toBe(2010);
    const p3 = resolvePostDecisionPresentation(t3, { abstained: true });
    expect(p3.pendingQuestionSignal).toBe('CIVIL_REGISTRY_BOOK_STATUS');
    frame = updateContextAfterBotReply(t3.nextFrame, {
      abstained: true,
      scenarioMatched: p3.scenarioMatched,
      pendingQuestion: p3.pendingQuestionSignal,
    });

    const t4 = advanceContextOnUserInput(frame, 'không biết sổ còn không');
    expect(t4.nextFrame.confirmedFacts.hasCivilRegistryBook).toBe('UNKNOWN');
    const p4 = resolvePostDecisionPresentation(t4, { abstained: true });
    expect(p4.pendingQuestionSignal).toBeNull();
    expect(p4.displayTextOverride).toContain('TTHC-HT-04');
    expect(p4.displayTextOverride).toContain('Đăng ký lại khai sinh');
  });

  it('distinguishes mất bản sao, mất giấy chứng sinh, chưa từng đăng ký, and controls "làm khai sinh mất bao lâu"', () => {
    const pCopy = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất bản sao giấy khai sinh'),
      null
    );
    expect(pCopy.displayTextOverride).toContain('8.000đ/bản sao');
    expect(pCopy.pendingQuestionSignal).toBeNull();

    const pBirthCert = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất giấy chứng sinh'),
      null
    );
    expect(pBirthCert.displayTextOverride).toContain('Thông tư 22/2025/TT-BYT');
    expect(pBirthCert.displayTextOverride).toContain('Khoản 1 Điều 16 Luật Hộ tịch 2014');

    const pNever = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'chưa từng đăng ký khai sinh'),
      null
    );
    expect(pNever.displayTextOverride).toContain('TTHC-HT-01');

    const ctrl = advanceContextOnUserInput(createEmptyChatContextFrame(), 'làm khai sinh mất bao lâu');
    expect(ctrl.nextFrame.activeScenario).toBeNull();
    expect(ctrl.nextFrame.goal).toBe('FEE_TIME_CHECK');
    expect(ctrl.nextFrame.requestedFact).toBe('TIME');
    const pCtrl = resolvePostDecisionPresentation(ctrl, { abstained: false });
    expect(pCtrl.displayTextOverride).toBeUndefined();
    expect(pCtrl.preferredSectionId).toBe(3);

    expect(LOST_BIRTH_LEGAL_SOURCES.length).toBeGreaterThanOrEqual(5);
  });
});
