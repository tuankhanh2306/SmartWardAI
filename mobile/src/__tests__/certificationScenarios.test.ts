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
  it('handles photocopy opening, copy vs signature distinction, and follow-up doc states with An Giang codes 2.000815 & 2.000884', () => {
    const qOpen = 'Mình chỉ có bản photocopy, đi chứng thực được không?';
    const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), qOpen);
    expect(tOpen.outboundQuery).toBe(qOpen);
    expect(tOpen.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');

    const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true, needsClarification: true });
    expect(pOpen.pendingQuestionSignal).toBe('CERTIFICATION_DOC_STATE');
    expect(pOpen.displayTextOverride).toContain('KHÔNG thể làm Chứng thực bản sao từ bản chính');
    expect(pOpen.displayTextOverride).toContain('2.000815');
    expect(pOpen.displayTextOverride).toContain('2.000884');
    expect(pOpen.displayTextOverride).toContain('Khoản 8 và Khoản 9 Điều 9');
    expect(pOpen.displayTextOverride).toContain('280/2025/NĐ-CP');
    expect(pOpen.displayTextOverride).not.toContain('1.001590');
    expect(pOpen.displayTextOverride).not.toContain('1.001606');
    expect(pOpen.displayTextOverride).not.toContain('Bắt buộc xuất trình bản chính');

    const frameOpen = updateContextAfterBotReply(tOpen.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pOpen.pendingQuestionSignal,
    });

    const pSig = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Văn bản mình tự viết cần ký xác nhận'),
      null
    );
    expect(pSig.displayTextOverride).toContain('2.000884');
    expect(pSig.displayTextOverride).not.toContain('1.001590');
    expect(pSig.displayTextOverride).toContain('10.000đ/trường hợp');
    expect(pSig.displayTextOverride).toContain('15 giờ');
    expect(pSig.pendingQuestionSignal).toBeNull();

    const pOrig = resolvePostDecisionPresentation(
      advanceContextOnUserInput(frameOpen, 'Mình có thể lấy bản chính hợp lệ'),
      null
    );
    expect(pOrig.displayTextOverride).toContain('2.000815');
    expect(pOrig.displayTextOverride).not.toContain('1.001606');
    expect(pOrig.displayTextOverride).toContain('2.000đ/trang');
    expect(pOrig.displayTextOverride).toContain('02 ngày làm việc');
    expect(pOrig.displayTextOverride).toContain('phiếu hẹn');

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
    expect(pForeign.displayTextOverride).toContain('2.000815');
    expect(pForeign.displayTextOverride).not.toContain('1.001606');

    const pContract = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Hợp đồng mua bán nhà có chứng thực chữ ký được không?'),
      null
    );
    expect(pContract.displayTextOverride).toContain('Khoản 4 Điều 25');
    expect(pContract.displayTextOverride).toContain('2.000884');
    expect(pContract.displayTextOverride).not.toContain('1.001590');
  });

  it('handles photocopy integrated on VNeID / DB retrieval (Khoản 8 & 9 Điều 9 NĐ 280/2025/NĐ-CP) standalone and follow-up', () => {
    const qVneid = 'mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID';
    const tVneid = advanceContextOnUserInput(createEmptyChatContextFrame(), qVneid);
    expect(tVneid.outboundQuery).toBe(qVneid);
    expect(tVneid.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');
    expect(tVneid.nextFrame.confirmedFacts.certificationDocState).toBe('PHOTOCOPY_WITH_VNEID_OR_DB');

    const pVneid = resolvePostDecisionPresentation(tVneid, { abstained: true });
    expect(pVneid.scenarioMatched).toBe(true);
    expect(pVneid.pendingQuestionSignal).toBeNull();
    expect(pVneid.displayTextOverride).toContain('Khoản 8 và Khoản 9 Điều 9');
    expect(pVneid.displayTextOverride).toContain('280/2025/NĐ-CP');
    expect(pVneid.displayTextOverride).toContain('VNeID');
    expect(pVneid.displayTextOverride).toContain('Cơ sở dữ liệu quốc gia về dân cư');
    expect(pVneid.displayTextOverride).toContain('2.000815');
    expect(pVneid.displayTextOverride).toContain('15 giờ');
    expect(pVneid.displayTextOverride).toContain('02 ngày làm việc');
    expect(pVneid.displayTextOverride).not.toContain('1.001590');
    expect(pVneid.displayTextOverride).not.toContain('1.001606');

    const blockedVneid = resolvePostDecisionPresentation(tVneid, {
      abstained: true,
      display: { permissionDenied: true, showProcedureMenu: false },
    });
    expect(blockedVneid.scenarioMatched).toBe(false);
    expect(blockedVneid.displayTextOverride).toBeUndefined();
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
    expect(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi có được dùng VNeID để làm thủ tục đăng ký tạm trú không?').nextFrame.activeScenario
    ).toBeNull();

    const blocked = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình chỉ có bản photocopy, đi chứng thực được không?'),
      { abstained: true, display: { permissionDenied: true, showProcedureMenu: false } }
    );
    expect(blocked.scenarioMatched).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();

    expect(CERTIFICATION_SOURCE_VERIFIED_DATE).toBe('2026-12-14');
    expect(CERTIFICATION_LEGAL_SOURCES.some((s) => s.documentNumber.includes('280/2025/NĐ-CP'))).toBe(true);
    expect(CERTIFICATION_LEGAL_SOURCES.some((s) => s.scope.includes('2.000815') && s.scope.includes('2.000884'))).toBe(true);
    expect(CERTIFICATION_LEGAL_SOURCES.every((s) => !s.scope.includes('1.001590') && !s.scope.includes('1.001606'))).toBe(true);
    expect(CERTIFICATION_LEGAL_SOURCES.every((s) => !s.scope.includes('Phòng Tư pháp cấp huyện'))).toBe(true);
  });

  it('FIX-02: isolates EVAL-28/29 from death scenario while handling real death & deceased+lost-doc disambiguation', () => {
    const t28 = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Bản gốc giấy phép lái xe mất ở quê, mình chỉ còn bản photocopy thì có đi chứng thực được không?'
    );
    expect(t28.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');

    const t29 = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Văn bản mình tự viết mang ra phường ký trước mặt cán bộ để chứng thực chữ ký được không?'
    );
    expect(t29.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');
    expect(resolvePostDecisionPresentation(t29, null).displayTextOverride).toContain('2.000884');

    const tDeath = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Ông mình vừa qua đời thì làm thủ tục gì?');
    expect(tDeath.nextFrame.activeScenario).toBe('DEATH_REGISTRATION_SITUATION');

    const tLostExtract = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất trích lục khai tử thì xin lại ở đâu?');
    expect(tLostExtract.nextFrame.activeScenario).toBe('DEATH_REGISTRATION_SITUATION');
    expect(tLostExtract.nextFrame.confirmedFacts.deathSituation).toBe('LOST_EXTRACT');

    const tCoexist = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất giấy tờ của người đã mất thì giải quyết sao?');
    expect(tCoexist.nextFrame.activeScenario).toBe('DEATH_REGISTRATION_SITUATION');
    expect(tCoexist.nextFrame.confirmedFacts.deathSituation).toBe('DISAMBIGUATE_LOST_DOC');
  });
});
