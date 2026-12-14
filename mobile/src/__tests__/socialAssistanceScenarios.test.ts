import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import {
  SOCIAL_ASSISTANCE_LEGAL_SOURCES,
  SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
} from '../core/socialAssistanceScenarios';

function expectNoPayoutFigures(text?: string) {
  expect(text).toBeTruthy();
  for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ', '1.620.000đ']) {
    expect(text).not.toContain(num);
  }
}

describe('M2-02 Social Assistance Scenarios (Mobile)', () => {
  it('opens by distinguishing social retirement (1.014027) vs monthly social assistance (1.116909), asks 1 deciding question, and omits payout numbers until verified', () => {
    const q1 = 'Bà mình có được hưởng trợ cấp hằng tháng không?';
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
    expect(t1.outboundQuery).toBe(q1);
    expect(t1.nextFrame.activeScenario).toBe('SOCIAL_ASSISTANCE_ELIGIBILITY');

    const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
    expect(p1.pendingQuestionSignal).toBe('SOCIAL_ASSISTANCE_PROFILE');
    expect(p1.displayTextOverride).toContain('1.014027');
    expect(p1.displayTextOverride).toContain('1.116909');
    expect(p1.displayTextOverride).toContain('335/2026/NĐ-CP');
    expectNoPayoutFigures(p1.displayTextOverride);

    const f1 = updateContextAfterBotReply(t1.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: p1.pendingQuestionSignal,
    });
    const t2 = advanceContextOnUserInput(f1, 'Bà 76 tuổi');
    const p2 = resolvePostDecisionPresentation(t2, { abstained: true });
    expect(p2.pendingQuestionSignal).toBe('SOCIAL_ASSISTANCE_PROFILE');
    expectNoPayoutFigures(p2.displayTextOverride);

    const f2 = updateContextAfterBotReply(t2.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: p2.pendingQuestionSignal,
    });
    const t3 = advanceContextOnUserInput(f2, 'Bà không có lương hưu, ở An Giang');
    const p3 = resolvePostDecisionPresentation(t3, { abstained: true });
    expect(p3.pendingQuestionSignal).toBeNull();
    expect(p3.displayTextOverride).toContain('1.014027');
    expect(p3.displayTextOverride).toContain('540.000đ/tháng');
    expect(p3.displayTextOverride).toContain('An Giang');
    expect(p3.displayTextOverride).toContain('07 ngày làm việc');
  });

  it('handles 72 near-poor, 72 normal counterexample, pension denial, poor no-caregiver, and disability tiers', () => {
    const pNearPoor = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 72 tuổi, hộ cận nghèo, không có lương hưu'),
      null
    );
    expect(pNearPoor.displayTextOverride).toContain('1.014027');
    expect(pNearPoor.displayTextOverride).toContain('540.000đ/tháng');
    expect(pNearPoor.displayTextOverride).toContain('HĐND cấp tỉnh');

    const pNormal72 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 72 tuổi, hộ bình thường, không có lương hưu, không khuyết tật'),
      null
    );
    expect(pNormal72.displayTextOverride).toContain('CHƯA đủ điều kiện hưởng');
    expectNoPayoutFigures(pNormal72.displayTextOverride);

    const pPension = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 78 tuổi đang hưởng lương hưu'),
      null
    );
    expect(pPension.displayTextOverride).toContain('không thuộc diện hưởng Trợ cấp hưu trí xã hội');

    const pPoor68 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng'),
      null
    );
    expect(pPoor68.displayTextOverride).toContain('1.116909');
    expect(pPoor68.displayTextOverride).toContain('810.000đ/tháng');

    const pSev70 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng'),
      null
    );
    expect(pSev70.displayTextOverride).toContain('1.116909');
    expect(pSev70.displayTextOverride).toContain('1.080.000đ/tháng');

    const pExt70 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 70 tuổi, có giấy xác nhận khuyết tật đặc biệt nặng'),
      null
    );
    expect(pExt70.displayTextOverride).toContain('1.350.000đ/tháng');
  });

  it('keeps FAQ/out-of-scope controls isolated, enforces safety block, and validates active sources', () => {
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?').nextFrame
        .activeScenario
    ).toBeNull();
    expect(
      advanceContextOnUserInput(
        createEmptyChatContextFrame(),
        'Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội cần giấy tờ gì?'
      ).nextFrame.activeScenario
    ).toBeNull();
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'rút bảo hiểm xã hội một lần ở đâu?').contextResetReason
    ).toBe('OUT_OF_SCOPE');

    const blocked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà mình có được hưởng trợ cấp hằng tháng không?'),
      { abstained: true, display: { permissionDenied: true, showProcedureMenu: false } }
    );
    expect(blocked.scenarioMatched).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();

    expect(SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE).toBe('2026-12-14');
    expect(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.documentNumber.includes('335/2026/NĐ-CP'))).toBe(true);
    expect(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.documentNumber.includes('4595/QĐ-UBND'))).toBe(true);
  });
});
