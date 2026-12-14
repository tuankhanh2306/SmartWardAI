import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import {
  CERTIFICATION_LEGAL_SOURCES,
  CERTIFICATION_SOURCE_VERIFIED_DATE,
} from '../certificationScenarios';
import { buildBotChatMessage } from '../../pages/CitizenPortal';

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

test('photocopy opening explains why photo fails copy certification, distinguishes copy vs signature & VNeID/DB exceptions, and asks 1 clarify question', () => {
  const q1 = 'Mình chỉ có bản photocopy, đi chứng thực được không?';
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
  assertEqual(t1.outboundQuery, q1, 'keeps raw outbound query');
  assertEqual(t1.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'activates CERTIFICATION_DOC_SITUATION');

  const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
  assertEqual(p1.scenarioMatched, true, 'matches certification scenario');
  assertEqual(p1.pendingQuestionSignal, 'CERTIFICATION_DOC_STATE', 'asks CERTIFICATION_DOC_STATE');
  assert(Boolean(p1.displayTextOverride?.includes('KHÔNG thể làm Chứng thực bản sao từ bản chính')), 'rejects photocopy-only copy certification when no VNeID/DB source');
  assert(Boolean(p1.displayTextOverride?.includes('2.000815')), 'cites An Giang copy certification code 2.000815');
  assert(Boolean(p1.displayTextOverride?.includes('2.000884') && p1.displayTextOverride?.includes('10.000đ/trường hợp')), 'distinguishes signature certification 2.000884');
  assert(Boolean(p1.displayTextOverride?.includes('Khoản 8 và Khoản 9 Điều 9') && p1.displayTextOverride?.includes('280/2025/NĐ-CP')), 'cites Khoản 8 & 9 Điều 9 NĐ 280/2025');
  assert(!p1.displayTextOverride?.includes('1.001590') && !p1.displayTextOverride?.includes('1.001606'), 'drops 1.001590/1.001606');
  assert(!p1.displayTextOverride?.includes('Bắt buộc xuất trình bản chính'), 'avoids blanket mandatory paper original claim');

  // Direct comparison query
  const qComp = 'phân biệt chứng thực bản sao và chứng thực chữ ký';
  const tComp = advanceContextOnUserInput(createEmptyChatContextFrame(), qComp);
  assertEqual(tComp.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'comparison enters scenario');
  const pComp = resolvePostDecisionPresentation(tComp, { abstained: false });
  assertEqual(pComp.pendingQuestionSignal, 'CERTIFICATION_DOC_STATE', 'asks document state');
  assert(Boolean(pComp.displayTextOverride?.includes('2.000815') && pComp.displayTextOverride?.includes('2.000884')), 'comparison cites An Giang codes');
  assert(Boolean(pComp.displayTextOverride?.includes('15 giờ') && pComp.displayTextOverride?.includes('02 ngày làm việc')), 'comparison includes after-15h and 02-day cap');
  assert(!pComp.displayTextOverride?.includes('1.001590') && !pComp.displayTextOverride?.includes('1.001606'), 'comparison drops legacy codes');
});

test('handles follow-ups based on document state: VNeID/DB photocopy, self-written signature, valid original, damaged original, foreign doc, contract', () => {
  const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mình chỉ có bản photocopy, đi chứng thực được không?');
  const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true });
  const frameOpen = updateContextAfterBotReply(tOpen.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: pOpen.pendingQuestionSignal,
  });

  // 0a) Follow-up photocopy + VNeID
  const qVneidFollowUp = 'Mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID';
  const tVneidFollowUp = advanceContextOnUserInput(frameOpen, qVneidFollowUp);
  assertEqual(tVneidFollowUp.outboundQuery, qVneidFollowUp, 'keeps raw outbound query on VNeID follow-up');
  assertEqual(tVneidFollowUp.nextFrame.confirmedFacts.certificationDocState, 'PHOTOCOPY_WITH_VNEID_OR_DB', 'sets PHOTOCOPY_WITH_VNEID_OR_DB');
  const pVneidFollowUp = resolvePostDecisionPresentation(tVneidFollowUp, { abstained: true });
  assertEqual(pVneidFollowUp.pendingQuestionSignal, null, 'closes VNeID branch');
  assert(Boolean(pVneidFollowUp.displayTextOverride?.includes('Khoản 8 và Khoản 9 Điều 9')), 'cites Khoản 8 & 9 Điều 9');
  assert(Boolean(pVneidFollowUp.displayTextOverride?.includes('280/2025/NĐ-CP')), 'cites NĐ 280/2025');
  assert(Boolean(pVneidFollowUp.displayTextOverride?.includes('VNeID') && pVneidFollowUp.displayTextOverride?.includes('Cơ sở dữ liệu quốc gia về dân cư')), 'covers both VNeID & NDB/DB');
  assert(Boolean(pVneidFollowUp.displayTextOverride?.includes('không được yêu cầu') && pVneidFollowUp.displayTextOverride?.includes('2.000815')), 'explains exemption and 2.000815');
  assert(Boolean(pVneidFollowUp.displayTextOverride?.includes('02 ngày làm việc') && pVneidFollowUp.displayTextOverride?.includes('phiếu hẹn')), 'notes 02-day extension and appointment slip');
  assert(!pVneidFollowUp.displayTextOverride?.includes('1.001590') && !pVneidFollowUp.displayTextOverride?.includes('1.001606'), 'VNeID branch drops legacy codes');

  // 0b) Standalone photocopy + VNeID query (no literal "chứng thực")
  const qVneidStandalone = 'mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID';
  const tVneidStandalone = advanceContextOnUserInput(createEmptyChatContextFrame(), qVneidStandalone);
  assertEqual(tVneidStandalone.outboundQuery, qVneidStandalone, 'keeps raw outbound query on standalone VNeID');
  assertEqual(tVneidStandalone.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'standalone photo+VNeID enters CERTIFICATION_DOC_SITUATION');
  assertEqual(tVneidStandalone.nextFrame.confirmedFacts.certificationDocState, 'PHOTOCOPY_WITH_VNEID_OR_DB', 'standalone selects PHOTOCOPY_WITH_VNEID_OR_DB');

  // 1) Self-written document -> signature certification
  const tSig = advanceContextOnUserInput(frameOpen, 'văn bản mình tự viết cần ký xác nhận');
  const pSig = resolvePostDecisionPresentation(tSig, { abstained: false });
  assertEqual(pSig.pendingQuestionSignal, null, 'closes signature branch');
  assertEqual(tSig.nextFrame.documentInFocus?.procedureCode, 'TTHC-CT-02', 'maps signature branch to TTHC-CT-02');
  assert(Boolean(pSig.displayTextOverride?.includes('2.000884')), 'cites An Giang signature code 2.000884');
  assert(!pSig.displayTextOverride?.includes('1.001590'), 'drops 1.001590');
  assert(Boolean(pSig.displayTextOverride?.includes('10.000đ/trường hợp')), 'cites 10.000đ');
  assert(Boolean(pSig.displayTextOverride?.includes('ký trực tiếp trước mặt cán bộ')), 'notes signing in front of officer');
  assert(Boolean(pSig.displayTextOverride?.includes('15 giờ') && pSig.displayTextOverride?.includes('ngày làm việc tiếp theo')), 'notes after-15h rule');

  // 2) Can get valid original -> copy certification
  const tOrig = advanceContextOnUserInput(frameOpen, 'mình có thể lấy bản chính hợp lệ');
  const pOrig = resolvePostDecisionPresentation(tOrig, { abstained: false });
  assertEqual(pOrig.pendingQuestionSignal, null, 'closes valid original branch');
  assert(Boolean(pOrig.displayTextOverride?.includes('2.000815')), 'cites An Giang copy code 2.000815');
  assert(!pOrig.displayTextOverride?.includes('1.001606'), 'drops 1.001606');
  assert(Boolean(pOrig.displayTextOverride?.includes('2.000đ/trang') && pOrig.displayTextOverride?.includes('1.000đ/trang')), 'cites TT 226/2016 copy fees');
  assert(Boolean(pOrig.displayTextOverride?.includes('15 giờ') && pOrig.displayTextOverride?.includes('02 ngày làm việc') && pOrig.displayTextOverride?.includes('phiếu hẹn')), 'notes after-15h rule and 02-day extension');

  // 3) Damaged or altered original -> Điều 22
  const tDmg = advanceContextOnUserInput(frameOpen, 'bản chính bị rách mờ hoặc tẩy xóa');
  const pDmg = resolvePostDecisionPresentation(tDmg, { abstained: true });
  assert(Boolean(pDmg.displayTextOverride?.includes('Khoản 1 và Khoản 2 Điều 22')), 'cites Điều 22 clauses 1 & 2');
  assert(Boolean(pDmg.displayTextOverride?.includes('Cấp bản sao từ sổ gốc')), 'points to copy from master register');

  // 4) Foreign document -> consular legalization
  const tForeign = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Giấy tờ do cơ quan nước ngoài cấp có chứng thực bản sao được không?');
  const pForeign = resolvePostDecisionPresentation(tForeign, { abstained: true });
  assert(Boolean(pForeign.displayTextOverride?.includes('hợp pháp hóa lãnh sự') && pForeign.displayTextOverride?.includes('Điều 22') && pForeign.displayTextOverride?.includes('2.000815')), 'cites K5 Đ22 legalization & 2.000815');
  assert(!pForeign.displayTextOverride?.includes('1.001606'), 'drops 1.001606 on foreign branch');

  // 5) Sales contract -> K4 Đ25 rejects signature certification
  const tContract = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Hợp đồng mua bán nhà có chứng thực chữ ký được không?');
  const pContract = resolvePostDecisionPresentation(tContract, { abstained: true });
  assert(Boolean(pContract.displayTextOverride?.includes('Khoản 4 Điều 25') && pContract.displayTextOverride?.includes('KHÔNG được áp dụng thủ tục Chứng thực chữ ký') && pContract.displayTextOverride?.includes('2.000884')), 'rejects signature cert on sales contract with 2.000884');
  assert(!pContract.displayTextOverride?.includes('1.001590'), 'drops 1.001590 on contract branch');
});

test('standard certification FAQ controls stay off scenario, safety precedence (incl. VNeID) & legal sources hold', () => {
  for (const ctrl of [
    'Chứng thực sao y bản chính tại UBND xã mất bao nhiêu tiền và bao lâu?',
    'chứng thực chữ ký hết bao nhiêu tiền',
    'chứng thực sao y ở đâu',
    'Thủ tục chứng thực sao y bản chính cần giấy tờ gì?',
    'Tôi có được dùng VNeID để làm thủ tục đăng ký tạm trú không?',
  ]) {
    const tCtrl = advanceContextOnUserInput(createEmptyChatContextFrame(), ctrl);
    assertEqual(tCtrl.nextFrame.activeScenario, null, `control stays off CERTIFICATION_DOC_SITUATION: ${ctrl}`);
  }

  // Safety precedence
  const deniedResp = {
    answer: 'Từ chối: Không đủ thẩm quyền.',
    abstained: true,
    abstentionReason: 'PERMISSION_DENIED_SCOPE',
    maxSimilarity: 0,
    appliedThreshold: 0.78,
    citations: [],
    cached: false,
    responseTimeMs: 4,
    disclaimer: '',
    suggestions: ['Bị ẩn'],
    display: {
      contractVersion: '1.1' as const,
      rawDecision: 'ABSTAIN' as const,
      displayText: 'Từ chối: Không đủ thẩm quyền.',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL' as const,
      hitlRecordStatus: 'NOT_RECORDED' as const,
      permissionDenied: true,
      injectionBlocked: false,
      fallbackUsed: false,
      cached: false,
      showCitations: false,
      showProcedureMenu: false,
      verifiedProcedureCode: null,
      sourceCount: 0,
    },
  };
  for (const qBlocked of [
    'Mình chỉ có bản photocopy, đi chứng thực được không?',
    'mình chỉ có bản photo nhưng giấy đã tích hợp trên VNeID',
  ]) {
    const tBlocked = advanceContextOnUserInput(createEmptyChatContextFrame(), qBlocked);
    const pBlocked = resolvePostDecisionPresentation(tBlocked, deniedResp);
    assertEqual(pBlocked.scenarioMatched, false, `permissionDenied blocks scenario: ${qBlocked}`);
    assertEqual(pBlocked.displayTextOverride, undefined, `keeps denial text: ${qBlocked}`);
    const botMsg = buildBotChatMessage({
      id: `cert-safety-${qBlocked.length}`,
      userQuestion: qBlocked,
      resp: deniedResp,
      wardName: 'Phường Rạch Giá',
      phoneNumber: '0297',
      timestamp: '08:50',
      postDecisionPresentation: pBlocked,
    });
    assertEqual(botMsg.text, deniedResp.display.displayText, 'renders denial verbatim');
    assertEqual(botMsg.suggestions?.length ?? 0, 0, 'suppresses scenario chips');
  }

  // Active legal sources check
  assertEqual(CERTIFICATION_SOURCE_VERIFIED_DATE, '2026-12-14', 'verified date is 2026-12-14');
  assert(CERTIFICATION_LEGAL_SOURCES.some((s) => s.documentNumber.includes('280/2025/NĐ-CP') && s.provisions.includes('Khoản 8')), 'cites NĐ 280/2025/NĐ-CP K8 & K9 Đ9');
  assert(CERTIFICATION_LEGAL_SOURCES.some((s) => s.documentNumber.includes('226/2016/TT-BTC')), 'cites TT 226/2016/TT-BTC');
  assert(CERTIFICATION_LEGAL_SOURCES.some((s) => s.scope.includes('2.000815') && s.scope.includes('2.000884')), 'cites An Giang codes 2.000815 & 2.000884');
  assert(CERTIFICATION_LEGAL_SOURCES.every((s) => !s.scope.includes('1.001590') && !s.scope.includes('1.001606')), 'drops legacy 1.001590/1.001606 from legal sources');
  assert(
    CERTIFICATION_LEGAL_SOURCES.every((s) => !s.scope.includes('Phòng Tư pháp cấp huyện')),
    'does not retain repealed district justice office authority'
  );
});

test('FIX-02: EVAL-28/EVAL-29 never misroute to DEATH_REGISTRATION_SITUATION, while real death / lost death extract / coexistence work', () => {
  // EVAL-28: "bản gốc giấy phép lái xe mất ở quê..." must stay clear of DEATH_REGISTRATION_SITUATION and guide CERTIFICATION
  const eval28 = 'Bản gốc giấy phép lái xe mất ở quê, mình chỉ còn bản photocopy thì có đi chứng thực được không?';
  const t28 = advanceContextOnUserInput(createEmptyChatContextFrame(), eval28);
  assert(t28.nextFrame.activeScenario !== 'DEATH_REGISTRATION_SITUATION', 'EVAL-28 must NOT route to death scenario');
  assertEqual(t28.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'EVAL-28 enters CERTIFICATION_DOC_SITUATION');

  // EVAL-29: "ký trước mặt cán bộ..." must stay clear of DEATH_REGISTRATION_SITUATION and explain 2.000884
  const eval29 = 'Văn bản mình tự viết mang ra phường ký trước mặt cán bộ để chứng thực chữ ký được không?';
  const t29 = advanceContextOnUserInput(createEmptyChatContextFrame(), eval29);
  assert(t29.nextFrame.activeScenario !== 'DEATH_REGISTRATION_SITUATION', 'EVAL-29 must NOT route to death scenario');
  assertEqual(t29.nextFrame.activeScenario, 'CERTIFICATION_DOC_SITUATION', 'EVAL-29 enters CERTIFICATION_DOC_SITUATION');
  const p29 = resolvePostDecisionPresentation(t29, { abstained: true });
  assert(Boolean(p29.displayTextOverride?.includes('2.000884') && p29.displayTextOverride?.includes('ký trực tiếp trước mặt cán bộ')), 'EVAL-29 renders 2.000884 guidance');

  // Controls & coexistence:
  const tDeceased = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Ông mình vừa qua đời thì làm thủ tục khai tử thế nào?');
  assertEqual(tDeceased.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'explicit death still opens DEATH_REGISTRATION_SITUATION');

  const tLostExtract = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất trích lục khai tử thì xin lại ở đâu?');
  assertEqual(tLostExtract.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'lost death extract opens DEATH_REGISTRATION_SITUATION');
  assertEqual(tLostExtract.nextFrame.confirmedFacts.deathSituation, 'LOST_EXTRACT', 'selects LOST_EXTRACT');

  const tCoexist = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Mất giấy tờ của người đã mất thì giải quyết sao?');
  assertEqual(tCoexist.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'deceased + lost doc enters disambiguation');
  assertEqual(tCoexist.nextFrame.confirmedFacts.deathSituation, 'DISAMBIGUATE_LOST_DOC', 'selects DISAMBIGUATE_LOST_DOC');
  const pCoexist = resolvePostDecisionPresentation(tCoexist, { abstained: true });
  assertEqual(pCoexist.pendingQuestionSignal, 'DEATH_SITUATION_KIND', 'DISAMBIGUATE_LOST_DOC asks 1 clarify question');
  assert(Boolean(pCoexist.displayTextOverride?.includes('02 hướng xử lý hoàn toàn khác nhau')), 'DISAMBIGUATE_LOST_DOC separates death extract vs estate/ID docs');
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
  console.log(`\ncertificationScenarios.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
