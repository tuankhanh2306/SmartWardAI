import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import {
  RESIDENCY_LEGAL_SOURCES,
  RESIDENCY_SOURCE_VERIFIED_DATE,
} from '../core/residencyScenarios';

describe('M2-02 Residency Scenarios (Mobile)', () => {
  it('handles landlord residency docs opening clarify + all 4 purpose branches', () => {
    const qOpen = 'chủ trọ yêu cầu giấy tờ cư trú';
    const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), qOpen);
    expect(tOpen.outboundQuery).toBe(qOpen);
    expect(tOpen.nextFrame.activeScenario).toBe('LANDLORD_RESIDENCY_DOCS');

    const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true, needsClarification: true });
    expect(pOpen.pendingQuestionSignal).toBe('RESIDENCY_DOC_PURPOSE');
    expect(pOpen.displayTextOverride).toContain('CT07');
    expect(pOpen.displayTextOverride).toContain('1.010041');
    expect(pOpen.displayTextOverride).toContain('Đăng ký tạm trú');
    expect(pOpen.displayTextOverride).toContain('116/2026/TT-BCA');

    const frameAfterOpen = updateContextAfterBotReply(tOpen.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pOpen.pendingQuestionSignal,
    });

    const pCt07 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameAfterOpen, 'chủ trọ cần giấy xác nhận cư trú (CT07)'),
      null
    );
    expect(pCt07.displayTextOverride).toContain('1.010041');
    expect(pCt07.displayTextOverride).toContain('01 năm');
    expect(pCt07.displayTextOverride).toContain('không thay thế nghĩa vụ đăng ký tạm trú');
    expect(pCt07.pendingQuestionSignal).toBeNull();

    const p30 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameAfterOpen, 'mình thuê trọ từ 30 ngày trở lên'),
      null
    );
    expect(p30.displayTextOverride).toContain('1.116789');
    expect(p30.displayTextOverride).toContain('15.000đ');
    expect(p30.displayTextOverride).toContain('7.000đ');
    expect(p30.displayTextOverride).toContain('58/2026/NĐ-CP');

    const pUnder30 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameAfterOpen, 'mình chỉ ở tạm dưới 30 ngày'),
      null
    );
    expect(pUnder30.displayTextOverride).toContain('Thông báo lưu trú');
    expect(pUnder30.displayTextOverride).toContain('2.001159');
    expect(pUnder30.displayTextOverride).toContain('23 giờ');

    const pRefuse = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameAfterOpen, 'chủ trọ không ký cho đăng ký tạm trú'),
      null
    );
    expect(pRefuse.displayTextOverride).toContain('Công an cấp xã');
    expect(pRefuse.displayTextOverride).toContain('58/2026/NĐ-CP');
  });

  it('keeps standard CT01/CT07 controls off scenario, enforces safety block, and validates active sources', () => {
    expect(
      advanceContextOnUserInput(
        createEmptyChatContextFrame(),
        'Thủ tục đăng ký thường trú mẫu CT01 cần những giấy tờ gì?'
      ).nextFrame.activeScenario
    ).toBeNull();
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'đăng ký tạm trú mất bao lâu').nextFrame.activeScenario
    ).toBeNull();
    expect(advanceContextOnUserInput(createEmptyChatContextFrame(), 'xin CT07 ở đâu').nextFrame.activeScenario).toBeNull();

    const blocked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'chủ trọ yêu cầu giấy tờ cư trú'),
      { abstained: true, display: { permissionDenied: true, showProcedureMenu: false } }
    );
    expect(blocked.scenarioMatched).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();

    expect(RESIDENCY_SOURCE_VERIFIED_DATE).toBe('2026-12-14');
    expect(RESIDENCY_LEGAL_SOURCES.some((s) => s.documentNumber.includes('116/2026/TT-BCA'))).toBe(true);
    expect(
      RESIDENCY_LEGAL_SOURCES.every((s) => !/^Thông tư (55\/2021|66\/2023)/.test(s.documentNumber))
    ).toBe(true);
  });
});
