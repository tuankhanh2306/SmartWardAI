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
  type ChatContextFrame,
} from '../chatContextFrame';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`
    );
  }
}

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];
function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

test('shared, frontend, and mobile chatContextFrame and civilStatusScenarios files are byte-for-byte identical', () => {
  const rootDir = path.resolve(process.cwd(), '..');
  for (const relPair of [
    ['shared/chatContextFrame.ts', 'frontend/src/utils/chatContextFrame.ts', 'mobile/src/core/chatContextFrame.ts'],
    ['shared/civilStatusScenarios.ts', 'frontend/src/utils/civilStatusScenarios.ts', 'mobile/src/core/civilStatusScenarios.ts'],
    ['shared/residencyScenarios.ts', 'frontend/src/utils/residencyScenarios.ts', 'mobile/src/core/residencyScenarios.ts'],
    ['shared/certificationScenarios.ts', 'frontend/src/utils/certificationScenarios.ts', 'mobile/src/core/certificationScenarios.ts'],
  ]) {
    const shared = fs.readFileSync(path.join(rootDir, relPair[0]), 'utf8');
    const web = fs.readFileSync(path.join(rootDir, relPair[1]), 'utf8');
    const mobile = fs.readFileSync(path.join(rootDir, relPair[2]), 'utf8');
    assertEqual(web, shared, `${relPair[1]} matches ${relPair[0]}`);
    assertEqual(mobile, shared, `${relPair[2]} matches ${relPair[0]}`);
  }
});

test('"2010" sets registrationYear ONLY when pendingQuestion is REGISTRATION_YEAR and outboundQuery is never rewritten', () => {
  let frame: ChatContextFrame = createEmptyChatContextFrame();

  // Case A: bare "2010" with no pending REGISTRATION_YEAR must clarify post-decision, not assume registrationYear
  const bareNoPrompt = advanceContextOnUserInput(frame, '2010');
  assertEqual(bareNoPrompt.outboundQuery, '2010', 'bare 2010 keeps outboundQuery unchanged');
  assertEqual(bareNoPrompt.effectiveQuery, '2010', 'bare 2010 keeps effectiveQuery unchanged');
  assertEqual(bareNoPrompt.nextFrame.confirmedFacts.registrationYear, undefined, 'bare 2010 without prompt must NOT set registrationYear');
  assert(Boolean(bareNoPrompt.localClarification), 'bare 2010 without prompt provides post-decision clarification');
  assertEqual(bareNoPrompt.nextFrame.pendingQuestion, 'WHICH_PROCEDURE', 'sets pending WHICH_PROCEDURE');

  // Case B: after user mentions lost birth paper and bot explicitly asks registration year
  const lostTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình mất giấy khai sinh có cần làm lại không?');
  assertEqual(lostTurn.outboundQuery, 'Mình mất giấy khai sinh có cần làm lại không?', 'keeps raw query');
  assertEqual(lostTurn.nextFrame.goal, 'LOST_DOCUMENT', 'sets LOST_DOCUMENT goal');
  assertEqual(lostTurn.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01', 'tracks khai sinh');

  frame = updateContextAfterBotReply(lostTurn.nextFrame, {
    answer: 'Cho mình hỏi giấy khai sinh này được đăng ký vào năm nào ạ?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(frame.pendingQuestion, 'REGISTRATION_YEAR', 'infers pending REGISTRATION_YEAR from interrogative clarify question');

  const yearReply = advanceContextOnUserInput(frame, '2010');
  assertEqual(yearReply.outboundQuery, '2010', 'keeps raw query "2010" untouched for RAG');
  assertEqual(yearReply.effectiveQuery, '2010', 'effectiveQuery stays equal to raw');
  assertEqual(yearReply.nextFrame.confirmedFacts.registrationYear, 2010, '"2010" after REGISTRATION_YEAR prompt sets registrationYear');
  assertEqual(yearReply.nextFrame.pendingQuestion, null, 'clears pending REGISTRATION_YEAR');
  assertEqual(yearReply.justConfirmedRegistrationYear, 2010, 'records justConfirmedRegistrationYear');

  const postAbstain = resolvePostDecisionPresentation(yearReply, { abstained: true, needsClarification: true });
  assert(Boolean(postAbstain.displayTextOverride?.includes('2010')), 'post-decision acknowledges year 2010 when backend abstains');

  // Outside M2-02 lost-birth scenario, an authoritative ANSWER preserves backend text untouched
  const nonScenarioYearFrame = updateContextAfterBotReply(
    advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký kết hôn').nextFrame,
    { answer: 'Đăng ký kết hôn năm nào?', abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-02' }
  );
  const nonScenarioYearReply = advanceContextOnUserInput(nonScenarioYearFrame, '2010');
  const postAnswer = resolvePostDecisionPresentation(nonScenarioYearReply, { abstained: false, needsClarification: false });
  assertEqual(postAnswer.displayTextOverride, undefined, 'post-decision keeps backend text when backend answered');
});

test('"tôi sinh năm 2010" updates birthYear without overwriting registrationYear and keeps REGISTRATION_YEAR pending', () => {
  let frame = createEmptyChatContextFrame();
  frame = advanceContextOnUserInput(frame, 'Mình mất giấy khai sinh có cần làm lại không?').nextFrame;
  frame = updateContextAfterBotReply(frame, {
    answer: 'Giấy khai sinh này đăng ký năm nào vậy bạn?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(frame.pendingQuestion, 'REGISTRATION_YEAR', 'pending REGISTRATION_YEAR');

  const birthTurn = advanceContextOnUserInput(frame, 'Tôi sinh năm 2010');
  assertEqual(birthTurn.outboundQuery, 'Tôi sinh năm 2010', 'keeps raw query untouched');
  assertEqual(birthTurn.nextFrame.confirmedFacts.birthYear, 2010, 'captures birthYear=2010');
  assertEqual(birthTurn.nextFrame.confirmedFacts.registrationYear, undefined, 'must NOT treat birthYear as registrationYear');
  assertEqual(birthTurn.nextFrame.pendingQuestion, 'REGISTRATION_YEAR', 'keeps waiting for registrationYear');

  const presentation = resolvePostDecisionPresentation(birthTurn, { abstained: true, needsClarification: true });
  assert(Boolean(presentation.displayTextOverride?.includes('năm sinh 2010')), 'post-decision clarifies birthYear != registrationYear');
  assertEqual(presentation.pendingQuestionSignal, 'REGISTRATION_YEAR', 'keeps REGISTRATION_YEAR pending post-decision');
});

test('"còn phí?" keeps outboundQuery untouched and resolves presentation post-decision', () => {
  // Without active procedure
  const coldFee = advanceContextOnUserInput(createEmptyChatContextFrame(), 'còn phí?');
  assertEqual(coldFee.outboundQuery, 'còn phí?', 'keeps cold "còn phí?" outboundQuery unchanged');
  assertEqual(coldFee.nextFrame.requestedFact, 'FEE', 'tracks FEE');
  assertEqual(coldFee.nextFrame.pendingQuestion, 'WHICH_PROCEDURE', 'asks which procedure');

  const coldPresentation = resolvePostDecisionPresentation(coldFee, { abstained: true, needsClarification: true });
  assert(Boolean(coldPresentation.displayTextOverride?.includes('lệ phí của thủ tục nào')), 'post-decision asks which procedure');
  assertEqual(coldPresentation.preferredSectionId, 3, 'maps FEE to section 3');

  // Answering WHICH_PROCEDURE preserves FEE via post-decision section selection without rewriting outboundQuery
  const selectProc = advanceContextOnUserInput(coldFee.nextFrame, 'Đăng ký khai sinh');
  assertEqual(selectProc.outboundQuery, 'Đăng ký khai sinh', 'does NOT rewrite "Đăng ký khai sinh"');
  assertEqual(selectProc.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01', 'selects khai sinh');
  assertEqual(selectProc.nextFrame.requestedFact, 'FEE', 'preserves FEE');
  assertEqual(selectProc.nextFrame.pendingQuestion, null, 'clears pendingQuestion');
  const selectPresentation = resolvePostDecisionPresentation(selectProc, { abstained: false, needsClarification: false });
  assertEqual(selectPresentation.displayTextOverride, undefined, 'keeps backend text on authoritative ANSWER');
  assertEqual(selectPresentation.preferredSectionId, 3, 'opens section 3 (Time & Fee) post-decision');

  // With active procedure directly
  let active = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký kết hôn cần giấy tờ gì?').nextFrame;
  active = updateContextAfterBotReply(active, {
    answer: 'Hướng dẫn đăng ký kết hôn...',
    abstained: false,
    resolvedProcedureCode: 'TTHC-HT-02',
  });
  const warmFee = advanceContextOnUserInput(active, 'còn phí?');
  assertEqual(warmFee.outboundQuery, 'còn phí?', 'warm follow-up keeps outboundQuery="còn phí?" untouched for backend history resolver');
  assertEqual(warmFee.localClarification, undefined, 'warm fee follow-up does not need clarification');
  assertEqual(warmFee.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02', 'keeps TTHC-HT-02');
  assertEqual(warmFee.nextFrame.requestedFact, 'FEE', 'updates requestedFact to FEE');
  const warmPresentation = resolvePostDecisionPresentation(warmFee, { abstained: false, needsClarification: false });
  assertEqual(warmPresentation.preferredSectionId, 3, 'opens section 3 post-decision');
});

test('pendingQuestion ignores declarative mentions of "Sổ hộ tịch", "năm đăng ký", "bản chính" and requires explicit or interrogative clarify signal', () => {
  const baseTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình mất giấy khai sinh có cần làm lại không?');

  // Declarative guidance prose in ANSWER mentioning Sổ hộ tịch, năm đăng ký, bản chính MUST NOT set pendingQuestion
  const declarativeAnswer = updateContextAfterBotReply(baseTurn.nextFrame, {
    answer: 'Nếu mất bản chính nhưng UBND vẫn còn Sổ hộ tịch lưu năm đăng ký trước 2016 thì bà con xin cấp bản sao từ Sổ hộ tịch.',
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: 'TTHC-HT-01',
  });
  assertEqual(declarativeAnswer.pendingQuestion, null, 'declarative ANSWER prose must NOT infer pendingQuestion');

  // Declarative prose even when needsClarification=true + unrelated question mark must NOT infer CIVIL_REGISTRY_BOOK_STATUS
  const declarativeWithClarify = updateContextAfterBotReply(baseTurn.nextFrame, {
    answer: 'Nếu mất bản chính và không còn Sổ hộ tịch, công dân làm thủ tục đăng ký lại. Bạn muốn xem tiếp không?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(declarativeWithClarify.pendingQuestion, 'WHICH_PROCEDURE', 'unrelated ? does NOT infer CIVIL_REGISTRY_BOOK_STATUS from declarative prose');

  // Explicit interrogative clause with needsClarification=true DOES infer CIVIL_REGISTRY_BOOK_STATUS
  const interrogativeBook = updateContextAfterBotReply(baseTurn.nextFrame, {
    answer: 'Trong Sổ hộ tịch tại địa phương còn lưu thông tin không?',
    abstained: true,
    needsClarification: true,
  });
  assertEqual(interrogativeBook.pendingQuestion, 'CIVIL_REGISTRY_BOOK_STATUS', 'interrogative clarify infers CIVIL_REGISTRY_BOOK_STATUS');

  // Explicit pendingQuestion signal overrides text
  const explicitSignal = updateContextAfterBotReply(baseTurn.nextFrame, {
    answer: 'Vui lòng cung cấp thêm thông tin.',
    abstained: false,
    needsClarification: false,
    pendingQuestion: 'CIVIL_REGISTRY_BOOK_STATUS',
  });
  assertEqual(explicitSignal.pendingQuestion, 'CIVIL_REGISTRY_BOOK_STATUS', 'explicit pendingQuestion signal honored');
});

test('context clears cleanly on new chat reset and topic switch (weather or other procedure)', () => {
  let frame = createEmptyChatContextFrame();
  frame = advanceContextOnUserInput(frame, 'Mình mất bản chính giấy khai sinh').nextFrame;
  frame = updateContextAfterBotReply(frame, {
    answer: 'Đăng ký năm nào vậy bạn?',
    abstained: true,
    needsClarification: true,
  });
  frame = advanceContextOnUserInput(frame, '2010').nextFrame;
  assertEqual(frame.confirmedFacts.registrationYear, 2010, 'has confirmed registrationYear before switch');

  // Topic switch to another procedure clears old confirmedFacts
  const switchedProc = advanceContextOnUserInput(frame, 'Thủ tục đăng ký kết hôn cần gì?');
  assertEqual(switchedProc.topicSwitched, true, 'marks topicSwitched');
  assertEqual(switchedProc.contextResetReason, 'NEW_TOPIC', 'marks NEW_TOPIC');
  assertEqual(switchedProc.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02', 'switches doc');
  assertEqual(switchedProc.nextFrame.confirmedFacts.registrationYear, undefined, 'clears old registrationYear');
  assertEqual(switchedProc.nextFrame.confirmedFacts.lostPaperKind, undefined, 'clears old lostPaperKind');

  // Topic switch to weather clears everything
  const switchedWeather = advanceContextOnUserInput(frame, 'Hôm nay thời tiết thế nào?');
  assertEqual(switchedWeather.topicSwitched, true, 'weather switches topic');
  assertEqual(switchedWeather.contextResetReason, 'OUT_OF_SCOPE', 'weather reset reason');
  assertEqual(switchedWeather.nextFrame.documentInFocus, null, 'weather clears documentInFocus');
  assertEqual(switchedWeather.nextFrame.turnCount, 0, 'weather resets turnCount');

  // Explicit reset clears everything
  const reset = resetChatContextFrame();
  assertEqual(reset.documentInFocus, null, 'reset clears documentInFocus');
  assertEqual(reset.goal, null, 'reset clears goal');
  assertEqual(reset.pendingQuestion, null, 'reset clears pendingQuestion');
});

test('preserves active pendingQuestion when user reply mentions "UBND" (lost-birth registry lookup)', () => {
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
  assertEqual(afterT2.pendingQuestion, 'CIVIL_REGISTRY_BOOK_STATUS', 'asks registry book status after 2005');

  const t3 = advanceContextOnUserInput(afterT2, 'Giờ không biết UBND còn giữ sổ không nữa');
  assertEqual(t3.topicSwitched, false, 'mentioning UBND during active pendingQuestion must NOT trigger OOS reset');
  assertEqual(t3.nextFrame.activeScenario, 'LOST_BIRTH_CERTIFICATE', 'keeps LOST_BIRTH_CERTIFICATE scenario');
  assertEqual(t3.nextFrame.confirmedFacts.hasCivilRegistryBook, 'UNKNOWN', 'captures UNKNOWN registry status');
  const p3 = resolvePostDecisionPresentation(t3, { abstained: false, needsClarification: false });
  assert(Boolean(p3.displayTextOverride?.includes('Điều 24')), 'explains Điều 24');
  assert(Boolean(p3.displayTextOverride?.includes('25 ngày')), 'states 25 ngày');
});

test('P0 emergency hotlines trigger post-decision on real emergencies when CLARIFY/HITL, never on admin procedures', () => {
  const fireTurn = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Có đám cháy nhà lớn đang bốc khói dữ dội, gọi cứu hỏa khẩn cấp số mấy?'
  );
  const firePres = resolvePostDecisionPresentation(fireTurn, {
    abstained: false,
    needsClarification: true,
    display: { rawDecision: 'CLARIFY' },
  });
  assert(Boolean(firePres.displayTextOverride?.includes('114')), 'fire emergency shows 114');
  assertEqual(firePres.scenarioMatched, false, 'emergency is post-decision support, not admin scenario');

  const accidentTurn = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Tai nạn giao thông nặng có người bất tỉnh ngoài quốc lộ gọi cấp cứu số nào?'
  );
  const accidentPres = resolvePostDecisionPresentation(accidentTurn, {
    abstained: true,
    needsClarification: false,
    display: { rawDecision: 'HITL' },
  });
  assert(Boolean(accidentPres.displayTextOverride?.includes('115')), 'accident emergency shows 115');

  // Administrative counter-examples MUST NOT trigger emergency card
  for (const adminQ of ['Thủ tục thẩm duyệt hồ sơ PCCC nộp ở đâu?', 'Thủ tục hưởng chế độ tai nạn lao động BHXH']) {
    const adminTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), adminQ);
    const adminPres = resolvePostDecisionPresentation(adminTurn, {
      abstained: true,
      needsClarification: true,
      display: { rawDecision: 'CLARIFY' },
    });
    assert(!adminPres.displayTextOverride?.includes('HỖ TRỢ KHẨN CẤP'), `admin counter-example must not trigger emergency: ${adminQ}`);
  }
});

test('generalized paraphrase routing handles damaged extract, marriage lost book, late death, self-written signature & uncertified Mẫu 01', () => {
  const damagedExt = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Trích lục hộ tịch bản chính bị hư hỏng mốc chữ mờ, có bắt buộc xin cấp lại sổ mới không?');
  assertEqual(damagedExt.nextFrame.activeScenario, 'CIVIL_EXTRACT', 'routes damaged extract to CIVIL_EXTRACT');
  const pExt = resolvePostDecisionPresentation(damagedExt, { abstained: true });
  assert(Boolean(pExt.displayTextOverride?.includes('2.000635') && pExt.displayTextOverride?.includes('Điều 24')), 'damaged extract cites copy & Điều 24 rule');

  const marriagePre = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Vợ chồng đăng ký kết hôn năm 2012, nay mất cả giấy gốc lẫn sổ hộ tịch');
  assertEqual(marriagePre.nextFrame.activeScenario, 'MARRIAGE_SITUATION', 'routes marriage lost both to MARRIAGE_SITUATION');
  assertEqual(resolvePostDecisionPresentation(marriagePre, { abstained: true }).pendingQuestionSignal, 'MARRIAGE_BOTH_ALIVE_STATUS', 'asks both spouses alive');

  const selfSig = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi tự soạn văn bản cam kết rồi mang ra UBND phường ký trực tiếp trước mặt cán bộ');
  assertEqual(selfSig.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'routes self-written signature despite UBND');
  assert(Boolean(resolvePostDecisionPresentation(selfSig, { abstained: true }).displayTextOverride?.includes('2.000884')), 'cites 2.000884');

  const uncertDisab = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bác mình khuyết tật nặng nhưng chưa có Giấy xác nhận mức độ khuyết tật thì nộp Mẫu số 01 nhận tiền được chưa?');
  assertEqual(uncertDisab.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', 'routes uncertified Mẫu số 01');
  assert(Boolean(resolvePostDecisionPresentation(uncertDisab, { abstained: true }).displayTextOverride?.includes('Mẫu số 01')), 'explains Mẫu số 01 requirement');

  const socialHcm = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi không lương hưu ở TP. Hồ Chí Minh thì mức thực nhận mỗi tháng bao nhiêu?');
  assertEqual(socialHcm.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', 'keeps social scenario when asking amount with locality');
  assert(Boolean(resolvePostDecisionPresentation(socialHcm, { abstained: true }).displayTextOverride?.includes('TP. Hồ Chí Minh')), 'keeps locality unverified check');
});

test('v3-uncovered general fixes: LOCATION before DOCUMENTS, bao nhiêu ngày TIME, sổ đó != sổ đỏ, damaged ID', () => {
  assertEqual(detectRequestedFact('Muốn nộp hồ sơ đăng ký tạm trú thì đến cơ quan nào?'), 'LOCATION', 'detects LOCATION when asking nộp hồ sơ đến cơ quan nào');
  assertEqual(detectRequestedFact('Hồ sơ đăng ký tạm trú gồm những giấy tờ gì?'), 'DOCUMENTS', 'keeps DOCUMENTS for pure hồ sơ giấy tờ gì');
  assertEqual(detectRequestedFact('Thủ tục đăng ký kết hôn giải quyết trong bao nhiêu ngày?'), 'TIME', 'detects TIME for bao nhiêu ngày');

  // "sổ đó" in active CIVIL_REGISTRY_BOOK_STATUS must NOT hijack into LAND_CONSTRUCTION_SITUATION
  const b1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Tôi bị mất bản chính giấy khai sinh ở quê');
  const b2 = advanceContextOnUserInput(
    updateContextAfterBotReply(b1.nextFrame, { abstained: true, needsClarification: true, scenarioMatched: true, pendingQuestion: 'REGISTRATION_YEAR' }),
    'Đăng ký hồi năm 2003'
  );
  const b3 = advanceContextOnUserInput(
    updateContextAfterBotReply(b2.nextFrame, { abstained: true, needsClarification: true, scenarioMatched: true, pendingQuestion: 'CIVIL_REGISTRY_BOOK_STATUS' }),
    'Giờ không chắc UBND xã còn giữ quyển sổ đó không'
  );
  assertEqual(b3.nextFrame.activeScenario, 'LOST_BIRTH_CERTIFICATE', 'sổ đó stays in LOST_BIRTH_CERTIFICATE');

  const unreg = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Ông ngoại hơn 80 tuổi từ xưa tới nay chưa hề đăng ký khai sinh lần nào');
  assertEqual(unreg.nextFrame.activeScenario, 'LOST_BIRTH_CERTIFICATE', 'detects chưa hề đăng ký khai sinh lần nào');

  const dmg = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bằng tốt nghiệp bản gốc bị ố mờ nhòe mất một phần chữ có đi sao y bản sao được không?');
  assertEqual(dmg.nextFrame.confirmedFacts.certificationDocState, 'ORIGINAL_DAMAGED_OR_ALTERED', 'damaged blurred original takes priority over lost');

  // Section C general checks + counterexamples (V3-09, V3-13, V3-63)
  const mar2009 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Vợ chồng mình kết hôn hồi 2009 mà nay mất sạch giấy gốc lẫn sổ hộ tịch ở xã rồi');
  assertEqual(mar2009.nextFrame.activeScenario, 'MARRIAGE_SITUATION', 'ket hon hoi 2009 routes to MARRIAGE_SITUATION');
  assertEqual(resolvePostDecisionPresentation(mar2009, { abstained: true }).pendingQuestionSignal, 'MARRIAGE_BOTH_ALIVE_STATUS', 'asks MARRIAGE_BOTH_ALIVE_STATUS');

  const death1m = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Người nhà mất qua đời gần 1 tháng rồi mới đi khai tử thì có phải nộp lệ phí không?');
  assertEqual(death1m.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'near 1 month death routes to late fee guidance');
  const deathTimely = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai tử trong 10 ngày thì có đúng hạn không?');
  assert(deathTimely.nextFrame.confirmedFacts.deathSituation !== 'LATE_REGISTRATION_FEE', 'timely 10 days does not mark late registration');

  const archCheck = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Xây nhà ở riêng lẻ nằm trong khu vực đã có quy chế quản lý kiến trúc đô thị thì xin GPXD ở đâu?');
  assertEqual(archCheck.nextFrame.activeScenario, 'LAND_CONSTRUCTION_SITUATION', 'architecture regulation area enters LAND_CONSTRUCTION_SITUATION');
  assert(Boolean(resolvePostDecisionPresentation(archCheck, { abstained: true }).displayTextOverride?.includes('3.000761')), 'cites 3.000761 GPXD');
});

test('explicit user procedure is preserved across mismatched server reply, user switch still works, safety resets', () => {
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'phí khai sinh như thế nào ?');
  const afterMismatch = updateContextAfterBotReply(t1.nextFrame, {
    resolvedProcedureCode: 'TTHC-HT-02',
    abstained: false,
    display: { rawDecision: 'ANSWER' },
  });
  assertEqual(afterMismatch.documentInFocus?.procedureCode, 'TTHC-HT-01', 'resolvedProcedureCode mismatch must NOT overwrite TTHC-HT-01');
  const followUp = advanceContextOnUserInput(afterMismatch, 'còn bao lâu?');
  assertEqual(followUp.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01', 'follow-up còn bao lâu stays on TTHC-HT-01');

  const afterCitMismatch = updateContextAfterBotReply(t1.nextFrame, {
    abstained: false,
    citations: [{ procedureCode: 'TTHC-HT-02', chunkCode: 'C_BAD' }],
    display: { rawDecision: 'ANSWER' },
  });
  assertEqual(afterCitMismatch.documentInFocus?.procedureCode, 'TTHC-HT-01', 'citation mismatch must NOT overwrite TTHC-HT-01');
  assertEqual(resolveSafeHistoryProcedureCode('TTHC-HT-01', 'TTHC-HT-02', null), 'TTHC-HT-01', 'outbound history drops wrong server procedureCode');

  const userSwitch = advanceContextOnUserInput(afterMismatch, 'thủ tục đăng ký kết hôn mất bao lâu?');
  assertEqual(userSwitch.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02', 'user-initiated procedure switch succeeds');

  const safetyReset = updateContextAfterBotReply(t1.nextFrame, {
    abstained: true,
    display: { rawDecision: 'ABSTAIN', permissionDenied: true },
  });
  assertEqual(safetyReset.documentInFocus, null, 'permissionDenied resets documentInFocus');
  assertEqual(safetyReset.turnCount, 0, 'permissionDenied resets turnCount');
});

async function main(): Promise<void> {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`  ✓ PASS: ${t.name}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ FAIL: ${t.name}`);
      console.error(err);
    }
  }
  console.log(`\nchatContextFrame.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
