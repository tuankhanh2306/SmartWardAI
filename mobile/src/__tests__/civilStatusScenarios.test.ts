import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import {
  CIVIL_STATUS_LEGAL_SOURCES,
  CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
} from '../core/civilStatusScenarios';

describe('M2-02 Civil Status Scenarios: Trích lục, Kết hôn, Khai tử (Mobile)', () => {
  it('handles CIVIL_EXTRACT multi-turn, proxy request, missing lookup, and duration control', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'xin trích lục hộ tịch');
    expect(t1.outboundQuery).toBe('xin trích lục hộ tịch');
    const p1 = resolvePostDecisionPresentation(t1, { abstained: true });
    expect(p1.pendingQuestionSignal).toBe('EXTRACT_EVENT_OR_RECORD_STATUS');
    const f1 = updateContextAfterBotReply(t1.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: p1.pendingQuestionSignal,
    });

    const pProxy = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f1, 'xin trích lục hộ mẹ được không'),
      null
    );
    expect(pProxy.displayTextOverride).toContain('Điều 63 Luật Hộ tịch 2014');
    expect(pProxy.displayTextOverride).toContain('văn bản ủy quyền');

    const pMissing = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f1, 'chưa tra được dữ liệu trên hệ thống'),
      null
    );
    expect(pMissing.displayTextOverride).toContain('chưa thể cấp ngay');
    expect(pMissing.displayTextOverride).toContain('Sổ hộ tịch giấy');

    const ctrl = advanceContextOnUserInput(createEmptyChatContextFrame(), 'cấp bản sao trích lục mất bao lâu');
    expect(ctrl.nextFrame.activeScenario).toBeNull();
    expect(ctrl.nextFrame.requestedFact).toBe('TIME');
  });

  it('handles MARRIAGE_SITUATION NĐ 07/2025, divorced, lost cert multi-turn (25d + both alive), and controls', () => {
    const pNd07 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'đăng ký kết hôn khác tỉnh có cần giấy độc thân không?'),
      null
    );
    expect(pNd07.displayTextOverride).toContain('Nghị định 07/2025/NĐ-CP');

    let f = advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất giấy chứng nhận kết hôn').nextFrame;
    f = updateContextAfterBotReply(f, { scenarioMatched: true, pendingQuestion: 'REGISTRATION_YEAR' });

    const p2020 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f, '2020 nhưng chưa tra được thông tin'),
      null
    );
    expect(p2020.displayTextOverride).toContain('ngoài điều kiện đăng ký lại kết hôn');
    expect(p2020.displayTextOverride).not.toContain('xin bản sao ngay');

    const t2010 = advanceContextOnUserInput(f, '2010');
    const p2010 = resolvePostDecisionPresentation(t2010, null);
    expect(p2010.pendingQuestionSignal).toBe('CIVIL_REGISTRY_BOOK_STATUS');
    f = updateContextAfterBotReply(t2010.nextFrame, { scenarioMatched: true, pendingQuestion: p2010.pendingQuestionSignal });

    const tLost = advanceContextOnUserInput(f, 'sổ hộ tịch cũng mất rồi');
    const pLost = resolvePostDecisionPresentation(tLost, null);
    expect(pLost.pendingQuestionSignal).toBe('MARRIAGE_BOTH_ALIVE_STATUS');
    f = updateContextAfterBotReply(tLost.nextFrame, { scenarioMatched: true, pendingQuestion: pLost.pendingQuestionSignal });

    const pAlive = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f, 'cả hai vợ chồng đều còn sống'),
      null
    );
    expect(pAlive.displayTextOverride).toContain('không quá 25 ngày');
    expect(pAlive.pendingQuestionSignal).toBeNull();

    const pDead = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f, 'một bên đã mất'),
      null
    );
    expect(pDead.displayTextOverride).toContain('không đủ điều kiện đăng ký lại kết hôn');

    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký kết hôn cần giấy tờ gì?').nextFrame.activeScenario
    ).toBeNull();
  });

  it('handles DEATH_REGISTRATION_SITUATION at-home notice, NĐ 63/2024 linked, lost extract (10 working days), and safety block', () => {
    const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), 'người nhà mới mất cần làm giấy tờ gì');
    expect(resolvePostDecisionPresentation(tOpen, null).pendingQuestionSignal).toBe('DEATH_SITUATION_KIND');

    const pHome = resolvePostDecisionPresentation(
      advanceContextOnUserInput(tOpen.nextFrame, 'mất tại nhà chưa có giấy báo tử'),
      null
    );
    expect(pHome.displayTextOverride).toContain('Điều 13 Thông tư 04/2020/TT-BTP');
    expect(pHome.displayTextOverride).toContain('1.000656');
    expect(pHome.displayTextOverride).not.toContain('1.000874');
    expect(pHome.displayTextOverride).toContain('sau 15 giờ');
    expect(pHome.displayTextOverride).not.toContain('(0đ)');

    const tLate = advanceContextOnUserInput(createEmptyChatContextFrame(), 'khai tử quá hạn có mất phí không?');
    expect(tLate.outboundQuery).toBe('khai tử quá hạn có mất phí không?');
    const pLate = resolvePostDecisionPresentation(tLate, null);
    expect(pLate.displayTextOverride).toContain('1.000656');
    expect(pLate.displayTextOverride).toContain('HĐND cấp tỉnh/thành phố');
    expect(pLate.displayTextOverride).toContain('sau 15 giờ');

    const pLinked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'làm liên thông khai tử xóa thường trú mai táng phí'),
      null
    );
    expect(pLinked.displayTextOverride).toContain('Nghị định 301/2026/NĐ-CP');
    expect(pLinked.displayTextOverride).toContain('01/09/2026');
    expect(pLinked.displayTextOverride).toContain('không bắt buộc người dân ký số');
    expect(pLinked.displayTextOverride).not.toContain('LĐTB&XH');

    let f = advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất trích lục khai tử').nextFrame;
    f = updateContextAfterBotReply(f, { scenarioMatched: true, pendingQuestion: 'REGISTRATION_YEAR' });
    const f2 = updateContextAfterBotReply(advanceContextOnUserInput(f, '2010').nextFrame, {
      scenarioMatched: true,
      pendingQuestion: 'CIVIL_REGISTRY_BOOK_STATUS',
    });
    const pDeathLost = resolvePostDecisionPresentation(
      advanceContextOnUserInput(f2, 'không biết sổ còn không'),
      null
    );
    expect(pDeathLost.displayTextOverride).toContain('không quá 10 ngày làm việc');
    expect(pDeathLost.displayTextOverride).not.toContain('25 ngày');

    const blocked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất trích lục khai tử'),
      { abstained: true, display: { permissionDenied: true, showProcedureMenu: false } }
    );
    expect(blocked.scenarioMatched).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();

    expect(CIVIL_STATUS_SOURCE_REVIEW_DEADLINE).toBe('2027-03-01');
    expect(CIVIL_STATUS_LEGAL_SOURCES.every((s) => s.reviewBefore === '2027-03-01')).toBe(true);
  });
});
