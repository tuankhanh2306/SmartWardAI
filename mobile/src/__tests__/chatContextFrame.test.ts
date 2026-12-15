import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  detectRequestedFact,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
  resolveSafeHistoryProcedureCode,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';

describe('M2-01 shared chatContextFrame (Mobile)', () => {
  it('stays byte-for-byte identical with shared and frontend copies', () => {
    const rootDir = path.resolve(__dirname, '..', '..', '..');
    for (const relPair of [
      ['shared/chatContextFrame.ts', 'mobile/src/core/chatContextFrame.ts', 'frontend/src/utils/chatContextFrame.ts'],
      ['shared/civilStatusScenarios.ts', 'mobile/src/core/civilStatusScenarios.ts', 'frontend/src/utils/civilStatusScenarios.ts'],
      ['shared/residencyScenarios.ts', 'mobile/src/core/residencyScenarios.ts', 'frontend/src/utils/residencyScenarios.ts'],
      ['shared/certificationScenarios.ts', 'mobile/src/core/certificationScenarios.ts', 'frontend/src/utils/certificationScenarios.ts'],
    ]) {
      const shared = fs.readFileSync(path.join(rootDir, relPair[0]), 'utf8');
      const mobile = fs.readFileSync(path.join(rootDir, relPair[1]), 'utf8');
      const web = fs.readFileSync(path.join(rootDir, relPair[2]), 'utf8');
      expect(mobile).toBe(shared);
      expect(web).toBe(shared);
    }
  });

  it('interprets "2010" as registrationYear ONLY when pendingQuestion is REGISTRATION_YEAR and never rewrites outboundQuery', () => {
    const bareWithoutAsk = advanceContextOnUserInput(createEmptyChatContextFrame(), '2010');
    expect(bareWithoutAsk.outboundQuery).toBe('2010');
    expect(bareWithoutAsk.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(bareWithoutAsk.nextFrame.pendingQuestion).toBe('WHICH_PROCEDURE');
    expect(bareWithoutAsk.localClarification).toBeDefined();

    const lost = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình mất giấy khai sinh có cần làm lại không?');
    expect(lost.outboundQuery).toBe('Mình mất giấy khai sinh có cần làm lại không?');
    const asked = updateContextAfterBotReply(lost.nextFrame, {
      answer: 'Cho mình hỏi giấy khai sinh này đăng ký năm nào ạ?',
      abstained: true,
      needsClarification: true,
    });
    expect(asked.pendingQuestion).toBe('REGISTRATION_YEAR');

    const answered = advanceContextOnUserInput(asked, '2010');
    expect(answered.outboundQuery).toBe('2010');
    expect(answered.effectiveQuery).toBe('2010');
    expect(answered.justConfirmedRegistrationYear).toBe(2010);
    expect(answered.nextFrame.confirmedFacts.registrationYear).toBe(2010);
    expect(answered.nextFrame.pendingQuestion).toBeNull();

    const postAbstain = resolvePostDecisionPresentation(answered, { abstained: true, needsClarification: true });
    expect(postAbstain.displayTextOverride).toContain('2010');
  });

  it('keeps "tôi sinh năm 2010" separate from registrationYear and still asks registration year post-decision', () => {
    const lost = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất bản chính giấy khai sinh');
    const asked = updateContextAfterBotReply(lost.nextFrame, {
      answer: 'Giấy khai sinh đăng ký năm nào vậy bạn?',
      abstained: true,
      needsClarification: true,
    });

    const birthTurn = advanceContextOnUserInput(asked, 'tôi sinh năm 2010');
    expect(birthTurn.outboundQuery).toBe('tôi sinh năm 2010');
    expect(birthTurn.nextFrame.confirmedFacts.birthYear).toBe(2010);
    expect(birthTurn.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(birthTurn.nextFrame.pendingQuestion).toBe('REGISTRATION_YEAR');
    const presentation = resolvePostDecisionPresentation(birthTurn, { abstained: true, needsClarification: true });
    expect(presentation.displayTextOverride).toContain('năm sinh 2010');
    expect(presentation.pendingQuestionSignal).toBe('REGISTRATION_YEAR');
  });

  it('handles "còn phí?" without rewriting outboundQuery, using post-decision presentation', () => {
    const cold = advanceContextOnUserInput(createEmptyChatContextFrame(), 'còn phí?');
    expect(cold.outboundQuery).toBe('còn phí?');
    expect(cold.nextFrame.requestedFact).toBe('FEE');
    expect(cold.nextFrame.pendingQuestion).toBe('WHICH_PROCEDURE');
    const coldPres = resolvePostDecisionPresentation(cold, { abstained: true, needsClarification: true });
    expect(coldPres.displayTextOverride).toContain('lệ phí của thủ tục nào');
    expect(coldPres.preferredSectionId).toBe(3);

    const followProc = advanceContextOnUserInput(cold.nextFrame, 'Đăng ký khai sinh');
    expect(followProc.outboundQuery).toBe('Đăng ký khai sinh');
    expect(followProc.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(followProc.nextFrame.requestedFact).toBe('FEE');
    const followPres = resolvePostDecisionPresentation(followProc, { abstained: false, needsClarification: false });
    expect(followPres.displayTextOverride).toBeUndefined();
    expect(followPres.preferredSectionId).toBe(3);

    const base = updateContextAfterBotReply(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký kết hôn').nextFrame,
      { answer: 'Hướng dẫn đăng ký kết hôn...', abstained: false, resolvedProcedureCode: 'TTHC-HT-02' }
    );
    const warm = advanceContextOnUserInput(base, 'còn phí?');
    expect(warm.outboundQuery).toBe('còn phí?');
    expect(warm.localClarification).toBeUndefined();
    expect(warm.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');
  });

  it('does not infer CIVIL_REGISTRY_BOOK_STATUS from declarative prose mentioning Sổ hộ tịch', () => {
    const lost = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất giấy khai sinh').nextFrame;
    const declarative = updateContextAfterBotReply(lost, {
      answer: 'Trường hợp mất bản chính nhưng còn Sổ hộ tịch lưu năm đăng ký thì xin bản sao.',
      abstained: false,
      needsClarification: false,
      resolvedProcedureCode: 'TTHC-HT-01',
    });
    expect(declarative.pendingQuestion).toBeNull();

    const declarativeWithUnrelatedQ = updateContextAfterBotReply(lost, {
      answer: 'Nếu mất bản chính và không còn Sổ hộ tịch thì đăng ký lại. Bạn cần hỗ trợ thêm không?',
      abstained: true,
      needsClarification: true,
    });
    expect(declarativeWithUnrelatedQ.pendingQuestion).toBe('WHICH_PROCEDURE');

    const interrogative = updateContextAfterBotReply(lost, {
      answer: 'Trong Sổ hộ tịch tại UBND còn lưu thông tin không?',
      abstained: true,
      needsClarification: true,
    });
    expect(interrogative.pendingQuestion).toBe('CIVIL_REGISTRY_BOOK_STATUS');
  });

  it('clears context on new chat reset and topic switches', () => {
    const base = updateContextAfterBotReply(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất bản chính giấy khai sinh').nextFrame,
      { answer: 'Đăng ký năm nào vậy?', abstained: true, needsClarification: true }
    );
    const withYear = advanceContextOnUserInput(base, '2010').nextFrame;
    expect(withYear.confirmedFacts.registrationYear).toBe(2010);

    const switched = advanceContextOnUserInput(withYear, 'Thủ tục đăng ký kết hôn cần gì?');
    expect(switched.topicSwitched).toBe(true);
    expect(switched.nextFrame.confirmedFacts.registrationYear).toBeUndefined();
    expect(switched.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');

    const weather = advanceContextOnUserInput(withYear, 'Hôm nay thời tiết thế nào?');
    expect(weather.topicSwitched).toBe(true);
    expect(weather.nextFrame.documentInFocus).toBeNull();

    const reset = resetChatContextFrame();
    expect(reset.documentInFocus).toBeNull();
    expect(reset.turnCount).toBe(0);
  });

  it('preserves active pendingQuestion when reply mentions "UBND" and handles P0 emergencies post-decision without touching admin procedures', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi bị mất bản chính giấy khai sinh ở quê');
    const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
    const afterT1 = updateContextAfterBotReply(t1.nextFrame, {
      abstained: true,
      needsClarification: true,
      scenarioMatched: p1.scenarioMatched,
      pendingQuestion: p1.pendingQuestionSignal,
    });
    const t2 = advanceContextOnUserInput(afterT1, 'Lúc đó làm năm 2005');
    const p2 = resolvePostDecisionPresentation(t2, { abstained: true, needsClarification: true });
    const afterT2 = updateContextAfterBotReply(t2.nextFrame, {
      abstained: true,
      needsClarification: true,
      scenarioMatched: p2.scenarioMatched,
      pendingQuestion: p2.pendingQuestionSignal,
    });
    expect(afterT2.pendingQuestion).toBe('CIVIL_REGISTRY_BOOK_STATUS');

    const t3 = advanceContextOnUserInput(afterT2, 'Giờ không biết UBND còn giữ sổ không nữa');
    expect(t3.topicSwitched).toBe(false);
    expect(t3.nextFrame.activeScenario).toBe('LOST_BIRTH_CERTIFICATE');
    expect(t3.nextFrame.confirmedFacts.hasCivilRegistryBook).toBe('UNKNOWN');

    const firePres = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Có đám cháy nhà lớn đang bốc khói dữ dội, gọi cứu hỏa khẩn cấp số mấy?'),
      { abstained: false, needsClarification: true, display: { rawDecision: 'CLARIFY' } }
    );
    expect(firePres.displayTextOverride).toContain('114');

    const accidentPres = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tai nạn giao thông nặng có người bất tỉnh ngoài quốc lộ gọi cấp cứu số nào?'),
      { abstained: true, needsClarification: false, display: { rawDecision: 'HITL' } }
    );
    expect(accidentPres.displayTextOverride).toContain('115');

    const adminFirePres = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục thẩm duyệt hồ sơ PCCC nộp ở đâu?'),
      { abstained: true, needsClarification: true, display: { rawDecision: 'CLARIFY' } }
    );
    expect(adminFirePres.displayTextOverride || '').not.toContain('HỖ TRỢ KHẨN CẤP');
  });

  it('handles generalized paraphrases (damaged extract, self-written signature, uncertified Mẫu số 01, social locality amount)', () => {
    const ext = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Trích lục hộ tịch bản chính bị hư hỏng mốc chữ mờ, có bắt buộc xin cấp lại sổ mới không?');
    expect(ext.nextFrame.activeScenario).toBe('CIVIL_EXTRACT');
    expect(resolvePostDecisionPresentation(ext, { abstained: true }).displayTextOverride).toContain('2.000635');

    const sig = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi tự soạn văn bản cam kết rồi mang ra UBND phường ký trực tiếp trước mặt cán bộ');
    expect(sig.nextFrame.activeScenario).toBe('CERTIFICATION_DOC_SITUATION');
    expect(resolvePostDecisionPresentation(sig, { abstained: true }).displayTextOverride).toContain('2.000884');

    const soc = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi không lương hưu ở TP. Hồ Chí Minh thì mức thực nhận mỗi tháng bao nhiêu?');
    expect(soc.nextFrame.activeScenario).toBe('SOCIAL_ASSISTANCE_ELIGIBILITY');
    expect(resolvePostDecisionPresentation(soc, { abstained: true }).displayTextOverride).toContain('TP. Hồ Chí Minh');
  });

  it('handles v3-uncovered general fixes (LOCATION before DOCUMENTS, bao nhiêu ngày TIME, sổ đó != sổ đỏ, chưa hề đăng ký, damaged original)', () => {
    expect(detectRequestedFact('Muốn nộp hồ sơ đăng ký tạm trú thì đến cơ quan nào?')).toBe('LOCATION');
    expect(detectRequestedFact('Hồ sơ đăng ký tạm trú gồm những giấy tờ gì?')).toBe('DOCUMENTS');
    expect(detectRequestedFact('Thủ tục đăng ký kết hôn giải quyết trong bao nhiêu ngày?')).toBe('TIME');

    const b1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi bị mất bản chính giấy khai sinh ở quê');
    const b2 = advanceContextOnUserInput(
      updateContextAfterBotReply(b1.nextFrame, { abstained: true, needsClarification: true, scenarioMatched: true, pendingQuestion: 'REGISTRATION_YEAR' }),
      'Đăng ký hồi năm 2003'
    );
    const b3 = advanceContextOnUserInput(
      updateContextAfterBotReply(b2.nextFrame, { abstained: true, needsClarification: true, scenarioMatched: true, pendingQuestion: 'CIVIL_REGISTRY_BOOK_STATUS' }),
      'Giờ không chắc UBND xã còn giữ quyển sổ đó không'
    );
    expect(b3.nextFrame.activeScenario).toBe('LOST_BIRTH_CERTIFICATE');

    const dmg = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bằng tốt nghiệp bản gốc bị ố mờ nhòe mất một phần chữ có đi sao y bản sao được không?');
    expect(dmg.nextFrame.confirmedFacts.certificationDocState).toBe('ORIGINAL_DAMAGED_OR_ALTERED');

    const mar2009 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Vợ chồng mình kết hôn hồi 2009 mà nay mất sạch giấy gốc lẫn sổ hộ tịch ở xã rồi');
    expect(mar2009.nextFrame.activeScenario).toBe('MARRIAGE_SITUATION');
    expect(resolvePostDecisionPresentation(mar2009, { abstained: true }).pendingQuestionSignal).toBe('MARRIAGE_BOTH_ALIVE_STATUS');

    const death1m = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Người nhà mất qua đời gần 1 tháng rồi mới đi khai tử thì có phải nộp lệ phí không?');
    expect(death1m.nextFrame.activeScenario).toBe('DEATH_REGISTRATION_SITUATION');

    const archCheck = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Xây nhà ở riêng lẻ nằm trong khu vực đã có quy chế quản lý kiến trúc đô thị thì xin GPXD ở đâu?');
    expect(archCheck.nextFrame.activeScenario).toBe('LAND_CONSTRUCTION_SITUATION');
    expect(resolvePostDecisionPresentation(archCheck, { abstained: true }).displayTextOverride).toContain('3.000761');
  });

  it('preserves explicit user procedure across server mismatch while allowing user switch and safety reset', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'phí khai sinh như thế nào ?');
    const afterMismatch = updateContextAfterBotReply(t1.nextFrame, {
      resolvedProcedureCode: 'TTHC-HT-02',
      abstained: false,
      display: { rawDecision: 'ANSWER' },
    });
    expect(afterMismatch.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(advanceContextOnUserInput(afterMismatch, 'còn bao lâu?').nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');

    const afterCitMismatch = updateContextAfterBotReply(t1.nextFrame, {
      abstained: false,
      citations: [{ procedureCode: 'TTHC-HT-02', chunkCode: 'C_BAD' }],
      display: { rawDecision: 'ANSWER' },
    });
    expect(afterCitMismatch.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(resolveSafeHistoryProcedureCode('TTHC-HT-01', 'TTHC-HT-02', null)).toBe('TTHC-HT-01');

    const userSwitch = advanceContextOnUserInput(afterMismatch, 'thủ tục đăng ký kết hôn mất bao lâu?');
    expect(userSwitch.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');

    const safetyReset = updateContextAfterBotReply(t1.nextFrame, {
      abstained: true,
      display: { rawDecision: 'ABSTAIN', permissionDenied: true },
    });
    expect(safetyReset.documentInFocus).toBeNull();
    expect(safetyReset.turnCount).toBe(0);
  });
});
