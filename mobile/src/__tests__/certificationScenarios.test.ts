import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import {
  CERTIFICATION_LEGAL_SOURCES,
  CERTIFICATION_SOURCE_VERIFIED_DATE,
} from '../core/certificationScenarios';

describe('M2-02 Certification Scenarios (Mobile)', () => {
  it('handles photocopy opening, copy vs signature distinction, and follow-up doc states', () => {
    const qOpen = 'Mình chỉ có bản photocopy, đi chứng thực được không?';
    const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), qOpen);
    expect(tOpen.outboundQuery).toBe(qOpen);
    expect(tOpen.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');

    const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true, needsClarification: true });
    expect(pOpen.pendingQuestionSignal).toBe('CERTIFICATION_DOC_STATE');
    expect(pOpen.displayTextOverride).toContain('KHÔNG thể làm Chứng thực bản sao từ bản chính');
    expect(pOpen.displayTextOverride).toContain('1.001606');
    expect(pOpen.displayTextOverride).toContain('1.001590');
    expect(pOpen.displayTextOverride).toContain('280/2025/NĐ-CP');

    const frameOpen = updateContextAfterBotReply(tOpen.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pOpen.pendingQuestionSignal,
    });

    const pSig = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Văn bản mình tự viết cần ký xác nhận'),
      null
    );
    expect(pSig.displayTextOverride).toContain('1.001590');
    expect(pSig.displayTextOverride).toContain('10.000đ/trường hợp');
    expect(pSig.pendingQuestionSignal).toBeNull();

    const pOrig = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Mình có thể lấy bản chính hợp lệ'),
      null
    );
    expect(pOrig.displayTextOverride).toContain('1.001606');
    expect(pOrig.displayTextOverride).toContain('2.000815');
    expect(pOrig.displayTextOverride).toContain('2.000đ/trang');

    const pDmg = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Bản chính bị rách/mờ hoặc tẩy xóa'),
      null
    );
    expect(pDmg.displayTextOverride).toContain('Điều 22');

    const pForeign = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Giấy tờ do cơ quan nước ngoài cấp'),
      null
    );
    expect(pForeign.displayTextOverride).toContain('hợp pháp hóa lãnh sự');

    const pContract = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Hợp đồng mua bán nhà có chứng thực chữ ký được không?'),
      null
    );
    expect(pContract.displayTextOverride).toContain('Khoản 4 Điều 25');
  });

  it('keeps FAQ controls off scenario, enforces safety block, and validates active sources', () => {
    expect(
      advanceContextOnUserInput(
        createEmptyChatContextFrame(),
        'Chứng thực sao y bản chính tại UBND xã mất bao nhiêu tiền và bao lâu?'
      ).nextFrame.activeScenario
    ).toBeNull();
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'chứng thực chữ ký hết bao nhiêu tiền').nextFrame.activeScenario
    ).toBeNull();

    const blocked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình chỉ có bản photocopy, đi chứng thực được không?'),
      { abstained: true, display: { permissionDenied: true, showProcedureMenu: false } }
    );
    expect(blocked.scenarioMatched).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();

    expect(CERTIFICATION_SOURCE_VERIFIED_DATE).toBe('2026-12-14');
    expect(CERTIFICATION_LEGAL_SOURCES.some((s) => s.documentNumber.includes('280/2025/NĐ-CP'))).toBe(true);
    expect(CERTIFICATION_LEGAL_SOURCES.every((s) => !s.scope.includes('Phòng Tư pháp cấp huyện'))).toBe(true);
  });
});
