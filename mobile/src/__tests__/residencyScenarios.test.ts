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
    expect(pCt07.displayTextOverride).toContain('ngoài phạm vi đơn vị hành chính cấp xã nơi đã đăng ký thường trú');
    expect(pCt07.pendingQuestionSignal).toBeNull();

    // >=30d without location -> asks RESIDENCY_LOCATION_RELATION -> then resolves outside ward
    const t30Ask = advanceContextOnUserInput(frameAfterOpen, 'mình thuê trọ từ 30 ngày trở lên');
    const p30Ask = resolvePostDecisionPresentation(t30Ask, null);
    expect(p30Ask.pendingQuestionSignal).toBe('RESIDENCY_LOCATION_RELATION');
    const f30Asked = updateContextAfterBotReply(t30Ask.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: p30Ask.pendingQuestionSignal,
    });
    const p30 = resolvePostDecisionPresentation(advanceContextOnUserInput(f30Asked, 'Khác xã/phường nơi thường trú'), null);
    expect(p30.displayTextOverride).toContain('1.116789');
    expect(p30.displayTextOverride).toContain('15.000đ');
    expect(p30.displayTextOverride).toContain('7.000đ');
    expect(p30.displayTextOverride).toContain('58/2026/NĐ-CP');
    expect(p30.displayTextOverride).not.toContain('trong lúc hoàn tất đăng ký tạm trú');
    expect(p30.pendingQuestionSignal).toBeNull();

    // <30d without location -> asks RESIDENCY_LOCATION_RELATION -> then resolves other place
    const tUnder30Ask = advanceContextOnUserInput(frameAfterOpen, 'mình chỉ ở tạm dưới 30 ngày');
    const pUnder30Ask = resolvePostDecisionPresentation(tUnder30Ask, null);
    expect(pUnder30Ask.pendingQuestionSignal).toBe('RESIDENCY_LOCATION_RELATION');
    const fUnder30Asked = updateContextAfterBotReply(tUnder30Ask.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pUnder30Ask.pendingQuestionSignal,
    });
    const pUnder30 = resolvePostDecisionPresentation(
      advanceContextOnUserInput(fUnder30Asked, 'Khác nơi thường trú và tạm trú'),
      null
    );
    expect(pUnder30.displayTextOverride).toContain('Thông báo lưu trú');
    expect(pUnder30.displayTextOverride).toContain('2.001159');
    expect(pUnder30.displayTextOverride).toContain('23 giờ');
    expect(pUnder30.pendingQuestionSignal).toBeNull();

    const pRefuse = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameAfterOpen, 'chủ trọ không ký cho đăng ký tạm trú'),
      null
    );
    expect(pRefuse.displayTextOverride).toContain('Công an cấp xã');
    expect(pRefuse.displayTextOverride).toContain('58/2026/NĐ-CP');

    // Counterexamples: 45 days in same ward & 10 days at registered temporary residence
    const tSame45 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'thuê 45 ngày trong cùng phường nơi thường trú');
    expect(tSame45.outboundQuery).toBe('thuê 45 ngày trong cùng phường nơi thường trú');
    const pSame45 = resolvePostDecisionPresentation(tSame45, null);
    expect(pSame45.displayTextOverride).toContain('KHÔNG thuộc diện phải đăng ký tạm trú');
    expect(pSame45.pendingQuestionSignal).toBeNull();

    const tReg10 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'ở 10 ngày tại nơi đã đăng ký tạm trú');
    expect(tReg10.outboundQuery).toBe('ở 10 ngày tại nơi đã đăng ký tạm trú');
    const pReg10 = resolvePostDecisionPresentation(tReg10, null);
    expect(pReg10.displayTextOverride).toContain('KHÔNG phải làm Thông báo lưu trú');
    expect(pReg10.pendingQuestionSignal).toBeNull();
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
