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

describe('M2-02 / M2-04C Social Assistance Scenarios (Mobile)', () => {
  it('opens by distinguishing 1.014027 vs 1.116909 (incl. pension-below & caregiver-receiving-allowance), asks 1 question, and omits payout numbers until verified', () => {
    const q1 = 'Bà mình có được hưởng trợ cấp hằng tháng không?';
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
    expect(t1.outboundQuery).toBe(q1);
    expect(t1.nextFrame.activeScenario).toBe('SOCIAL_ASSISTANCE_ELIGIBILITY');

    const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
    expect(p1.pendingQuestionSignal).toBe('SOCIAL_ASSISTANCE_PROFILE');
    expect(p1.displayTextOverride).toContain('thấp hơn mức trợ cấp hưu trí xã hội quy định');
    expect(p1.displayTextOverride).toContain('đang hưởng trợ cấp xã hội hằng tháng');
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
    expect(p3.displayTextOverride).toContain('chưa xác minh');
  });

  it('asks pension amount when unstated, separates below/equal/above threshold, handles caregiver on allowance, boundary ages, and mid-chat subject switch', () => {
    // 1) Pension without amount -> ask amount
    const tAsk = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi đang hưởng lương hưu');
    const pAsk = resolvePostDecisionPresentation(tAsk, null);
    expect(pAsk.pendingQuestionSignal).toBe('SOCIAL_ASSISTANCE_PROFILE');
    expect(pAsk.displayTextOverride).toContain('bao nhiêu đồng/tháng');

    const fAsk = updateContextAfterBotReply(tAsk.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pAsk.pendingQuestionSignal,
    });

    // Below threshold (400k < 540k) -> eligible
    const pBelow = resolvePostDecisionPresentation(
      advanceContextOnUserInput(fAsk, 'Lương hưu 400.000đ/tháng'),
      null
    );
    expect(pBelow.displayTextOverride).toContain('VẪN THUỘC DIỆN xét hưởng Trợ cấp hưu trí xã hội');
    expect(pBelow.displayTextOverride).toContain('1.014027');

    // Equal threshold (540k === 540k)
    const pEqual = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi đang hưởng lương hưu 540.000đ/tháng'),
      null
    );
    expect(pEqual.displayTextOverride).toContain('THẤP HƠN');
    expect(pEqual.displayTextOverride).toContain('không thuộc diện xét Trợ cấp hưu trí xã hội');

    // Above threshold (3 triệu)
    const pAbove = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 78 tuổi đang hưởng lương hưu 3 triệu/tháng'),
      null
    );
    expect(pAbove.displayTextOverride).toContain('KHÔNG thuộc diện hưởng Trợ cấp hưu trí xã hội');

    // Caregiver receiving social assistance (Điểm a K5 Đ5)
    const pCaregiver = resolvePostDecisionPresentation(
      advanceContextOnUserInput(
        createEmptyChatContextFrame(),
        'Bà 68 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng'
      ),
      null
    );
    expect(pCaregiver.displayTextOverride).toContain('1.116909');
    expect(pCaregiver.displayTextOverride).toContain('810.000đ/tháng');

    // Boundary ages & locality comparison + subject switch
    const p74 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 74 tuổi, hộ bình thường, không có lương hưu, không khuyết tật'),
      null
    );
    expect(p74.displayTextOverride).toContain('CHƯA đủ điều kiện hưởng');
    expectNoPayoutFigures(p74.displayTextOverride);

    const tBa = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi, không có lương hưu');
    const tOng = advanceContextOnUserInput(tBa.nextFrame, 'Thế còn ông 74 tuổi, hộ bình thường, không có lương hưu');
    expect(tOng.nextFrame.confirmedFacts.socialSubjectRole).toBe('ONG');
    expect(tOng.nextFrame.confirmedFacts.socialAge).toBe(74);
  });

  it('keeps FAQ/out-of-scope controls isolated, enforces safety block, and validates active sources', () => {
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?').nextFrame
        .activeScenario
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
    expect(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.sourceUrl?.includes('176nd.signed.pdf'))).toBe(true);
    expect(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.sourceUrl?.includes('470340-1787910774'))).toBe(true);
  });

  it('FIX-04: requires disability certificate (Mẫu số 01), distinguishes central vs local rates, and states start-month rule', () => {
    const tUncert = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Em mình bị khuyết tật nhưng chưa có Giấy xác nhận mức độ khuyết tật thì có được nhận trợ cấp ngay không?'
    );
    expect(tUncert.nextFrame.confirmedFacts.socialDisabilityPendingCertificate).toBe(true);
    const pUncert = resolvePostDecisionPresentation(tUncert, null);
    expect(pUncert.displayTextOverride).toContain('Mẫu số 01');
    expect(pUncert.displayTextOverride).toContain('Giấy xác nhận mức độ khuyết tật');
    expectNoPayoutFigures(pUncert.displayTextOverride);

    const pElig = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi, không có lương hưu, ở An Giang'),
      null
    );
    expect(pElig.displayTextOverride).toContain('mức chuẩn trung ương');
    expect(pElig.displayTextOverride).toContain('mức thực nhận');
    expect(pElig.displayTextOverride).toContain('tháng Chủ tịch UBND cấp xã ký quyết định');
  });
});
