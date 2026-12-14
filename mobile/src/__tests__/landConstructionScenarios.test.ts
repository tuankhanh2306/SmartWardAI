import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import {
  LAND_CONSTRUCTION_LEGAL_SOURCES,
  LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
} from '../core/landConstructionScenarios';

describe('M2-04D Land, Environment & Construction Scenarios (Mobile)', () => {
  it('separates first certificate (3.000780) vs variation/transfer (3.000758) and marks locality fees chưa xác minh', () => {
    const tFirst = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Đất chưa từng có sổ thì làm thủ tục cấp sổ đỏ lần đầu ở đâu?'
    );
    expect(tFirst.nextFrame.activeScenario).toBe('LAND_CONSTRUCTION_SITUATION');
    expect(tFirst.nextFrame.confirmedFacts.landConstructionIntent).toBe('FIRST_CERTIFICATE');

    const pFirst = resolvePostDecisionPresentation(tFirst, { abstained: true });
    expect(pFirst.scenarioMatched).toBe(true);
    expect(pFirst.displayTextOverride).toContain('3.000780');
    expect(pFirst.displayTextOverride).toContain('Chủ tịch UBND cấp xã');
    expect(pFirst.displayTextOverride).toContain('chưa xác minh');

    const tVar = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Nhà đã có sổ đỏ rồi, giờ sang tên cho con thì nộp thủ tục gì?'
    );
    expect(tVar.nextFrame.confirmedFacts.landConstructionIntent).toBe('LAND_VARIATION_OR_UPDATE');
    const pVar = resolvePostDecisionPresentation(tVar, null);
    expect(pVar.displayTextOverride).toContain('3.000758');
    expect(pVar.displayTextOverride).toContain('Văn phòng Đăng ký đất đai');
  });

  it('handles construction exemption (FIX-03 Đ48 VBHN 146/VBHN-VPQH household vs org 3.000785), GPXD (3.000761), env reg (1.010839), disputes & safety', () => {
    const tHousehold = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Hộ gia đình xây nhà dưới 7 tầng ở nông thôn, dưới 500 m², ngoài khu quy hoạch trên đất ở hợp pháp có cần giấy phép hay thông báo khởi công không?'
    );
    const pHousehold = resolvePostDecisionPresentation(tHousehold, null);
    expect(pHousehold.displayTextOverride).toContain('146/VBHN-VPQH');
    expect(pHousehold.displayTextOverride).toContain('ĐƯỢC MIỄN gửi Thông báo khởi công');

    const tOrg = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Công trình dự án của doanh nghiệp được miễn giấy phép xây dựng thì có phải gửi thông báo khởi công không?'
    );
    const pOrg = resolvePostDecisionPresentation(tOrg, null);
    expect(pOrg.displayTextOverride).toContain('3.000785');
    expect(pOrg.displayTextOverride).toContain('Thông báo khởi công');

    const tContractDispute = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Tranh chấp hợp đồng đặt cọc chuyển nhượng quyền sử dụng đất có bắt buộc hòa giải tại UBND xã không?'
    );
    expect(tContractDispute.nextFrame.confirmedFacts.landConstructionIntent).toBe('LAND_CONTRACT_DISPUTE');
    const pContractDispute = resolvePostDecisionPresentation(tContractDispute, null);
    expect(pContractDispute.displayTextOverride).toContain('04/2017/NQ-HĐTP');
    expect(pContractDispute.displayTextOverride?.toLowerCase()).toContain('không bắt buộc');

    const tPermit = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Xây nhà ở riêng lẻ có cần xin giấy phép không?');
    const pPermit = resolvePostDecisionPresentation(tPermit, null);
    expect(pPermit.pendingQuestionSignal).toBe('LAND_CONSTRUCTION_SCOPE');
    const fPermit = updateContextAfterBotReply(tPermit.nextFrame, {
      abstained: true,
      scenarioMatched: true,
      pendingQuestion: pPermit.pendingQuestionSignal,
    });
    const tAnGiang = advanceContextOnUserInput(fPermit, 'Xây ở An Giang thì nộp ở đâu?');
    const pAnGiang = resolvePostDecisionPresentation(tAnGiang, null);
    expect(pAnGiang.displayTextOverride).toContain('An Giang');
    expect(pAnGiang.displayTextOverride).toContain('chưa xác minh');

    const tEnv = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Cơ sở nhỏ phát sinh chất thải thì đăng ký môi trường cấp xã ra sao?'
    );
    expect(resolvePostDecisionPresentation(tEnv, null).displayTextOverride).toContain('1.010839');

    const tMulti = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Vừa muốn sang tên sổ đỏ vừa xin giấy phép xây dựng luôn thì làm sao?'
    );
    expect(tMulti.nextFrame.confirmedFacts.landConstructionIntent).toBe('MULTI_INTENT');
    expect(resolvePostDecisionPresentation(tMulti, null).displayTextOverride).toContain('tuần tự đúng cơ quan thẩm quyền');

    const tDispute = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Đất đang tranh chấp ranh giới thì làm sổ được không?'
    );
    expect(tDispute.nextFrame.confirmedFacts.landConstructionIntent).toBe('LAND_DISPUTE_OR_OUT_OF_SCOPE');

    const pBlocked = resolvePostDecisionPresentation(tEnv, {
      answer: 'Bị chặn an toàn',
      abstained: true,
      display: { injectionBlocked: true },
    });
    expect(pBlocked.scenarioMatched).toBe(false);

    expect(LAND_CONSTRUCTION_LEGAL_SOURCES.length).toBe(3);
    expect(LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE).toBe('2026-12-14');
  });
});
