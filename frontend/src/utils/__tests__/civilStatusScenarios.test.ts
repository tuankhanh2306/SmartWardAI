import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
  type ChatContextFrame,
} from '../chatContextFrame';
import {
  CIVIL_STATUS_LEGAL_SOURCES,
  CIVIL_STATUS_SOURCE_REVIEW_DEADLINE,
} from '../civilStatusScenarios';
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

test('CIVIL_EXTRACT: clarifies event/status, handles proxy authorization and missing lookup conservatively', () => {
  let frame: ChatContextFrame = createEmptyChatContextFrame();

  // Turn 1: "xin trích lục hộ tịch"
  const t1 = advanceContextOnUserInput(frame, 'xin trích lục hộ tịch');
  assertEqual(t1.outboundQuery, 'xin trích lục hộ tịch', 'extract T1 outboundQuery untouched');
  assertEqual(t1.nextFrame.activeScenario, 'CIVIL_EXTRACT', 'activates CIVIL_EXTRACT');
  const p1 = resolvePostDecisionPresentation(t1, { abstained: true });
  assertEqual(p1.pendingQuestionSignal, 'EXTRACT_EVENT_OR_RECORD_STATUS', 'sets explicit EXTRACT_EVENT_OR_RECORD_STATUS');
  assert(Boolean(p1.displayTextOverride?.includes('TTHC-HT-04')), 'mentions TTHC-HT-04');
  assert(Boolean(p1.displayTextOverride?.includes('TTHC-CT-01')), 'distinguishes TTHC-CT-01');
  frame = updateContextAfterBotReply(t1.nextFrame, {
    abstained: true,
    scenarioMatched: p1.scenarioMatched,
    pendingQuestion: p1.pendingQuestionSignal,
  });

  // Turn 2a: "xin trích lục hộ mẹ được không"
  const tProxy = advanceContextOnUserInput(frame, 'xin trích lục hộ mẹ được không');
  assertEqual(tProxy.outboundQuery, 'xin trích lục hộ mẹ được không', 'proxy outboundQuery untouched');
  const pProxy = resolvePostDecisionPresentation(tProxy, { abstained: false });
  assert(Boolean(pProxy.displayTextOverride?.includes('Điều 63 Luật Hộ tịch 2014')), 'cites Điều 63');
  assert(Boolean(pProxy.displayTextOverride?.includes('văn bản ủy quyền')), 'requires lawful authorization');
  assertEqual(pProxy.pendingQuestionSignal, null, 'closes proxy answer');

  // Turn 2b: "chưa tra được dữ liệu trên hệ thống"
  const tMissing = advanceContextOnUserInput(frame, 'chưa tra được dữ liệu trên hệ thống');
  const pMissing = resolvePostDecisionPresentation(tMissing, { abstained: true });
  assert(Boolean(pMissing.displayTextOverride?.includes('chưa thể cấp ngay')), 'does not promise immediate copy');
  assert(Boolean(pMissing.displayTextOverride?.includes('Sổ hộ tịch giấy')), 'directs to verify paper Civil Registry Book');

  // Control: "cấp bản sao trích lục mất bao lâu"
  const ctrl = advanceContextOnUserInput(createEmptyChatContextFrame(), 'cấp bản sao trích lục mất bao lâu');
  assertEqual(ctrl.nextFrame.activeScenario, null, 'duration control does not trigger CIVIL_EXTRACT');
  assertEqual(ctrl.nextFrame.requestedFact, 'TIME', 'sets TIME');
  const pCtrl = resolvePostDecisionPresentation(ctrl, { abstained: false });
  assertEqual(pCtrl.displayTextOverride, undefined, 'preserves standard answer');
  assertEqual(pCtrl.preferredSectionId, 3, 'opens Section 3');
});

test('MARRIAGE_SITUATION: NĐ 07/2025, divorced, lost cert multi-turn chain (25d cap & both alive), and 2020 lookup missing', () => {
  // NĐ 07/2025 cross-province single paper abolition
  const tNd07 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'đăng ký kết hôn khác tỉnh có cần giấy độc thân không?');
  assertEqual(tNd07.nextFrame.activeScenario, 'MARRIAGE_SITUATION', 'activates MARRIAGE_SITUATION');
  const pNd07 = resolvePostDecisionPresentation(tNd07, { abstained: false });
  assert(Boolean(pNd07.displayTextOverride?.includes('Nghị định 07/2025/NĐ-CP')), 'cites NĐ 07/2025/NĐ-CP');
  assert(Boolean(pNd07.displayTextOverride?.includes('tra cứu thông tin tình trạng hôn nhân')), 'mentions electronic lookup');

  // Divorced
  const tDiv = advanceContextOnUserInput(createEmptyChatContextFrame(), 'từng ly hôn giờ muốn kết hôn lại');
  const pDiv = resolvePostDecisionPresentation(tDiv, { abstained: false });
  assert(Boolean(pDiv.displayTextOverride?.includes('Quyết định ly hôn')), 'reminds divorce judgment backup');

  // Multi-turn lost marriage certificate chain
  let frame = advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất giấy chứng nhận kết hôn').nextFrame;
  const pLost1 = resolvePostDecisionPresentation({ nextFrame: frame, outboundQuery: 'mất giấy chứng nhận kết hôn', effectiveQuery: 'mất giấy chứng nhận kết hôn', topicSwitched: false }, { abstained: true });
  assertEqual(pLost1.pendingQuestionSignal, 'REGISTRATION_YEAR', 'asks marriage registration year');
  frame = updateContextAfterBotReply(frame, { abstained: true, scenarioMatched: true, pendingQuestion: pLost1.pendingQuestionSignal });

  // Control: "2020 nhưng chưa tra được thông tin"
  const t2020 = advanceContextOnUserInput(frame, '2020 nhưng chưa tra được thông tin');
  const p2020 = resolvePostDecisionPresentation(t2020, { abstained: true });
  assert(Boolean(p2020.displayTextOverride?.includes('ngoài điều kiện đăng ký lại kết hôn')), '2020 outside Điều 24');
  assert(!p2020.displayTextOverride?.includes('xin bản sao ngay'), 'does not promise immediate copy');

  // Pre-2016: "2010" -> "sổ hộ tịch cũng mất rồi" -> "cả hai vợ chồng đều còn sống" vs "một bên đã mất"
  const t2010 = advanceContextOnUserInput(frame, '2010');
  const p2010 = resolvePostDecisionPresentation(t2010, { abstained: true });
  assertEqual(p2010.pendingQuestionSignal, 'CIVIL_REGISTRY_BOOK_STATUS', 'asks book status');
  frame = updateContextAfterBotReply(t2010.nextFrame, { abstained: true, scenarioMatched: true, pendingQuestion: p2010.pendingQuestionSignal });

  const tBookLost = advanceContextOnUserInput(frame, 'sổ hộ tịch cũng mất rồi');
  const pBookLost = resolvePostDecisionPresentation(tBookLost, { abstained: true });
  assertEqual(pBookLost.pendingQuestionSignal, 'MARRIAGE_BOTH_ALIVE_STATUS', 'asks whether both spouses alive');
  frame = updateContextAfterBotReply(tBookLost.nextFrame, { abstained: true, scenarioMatched: true, pendingQuestion: pBookLost.pendingQuestionSignal });

  const tBothAlive = advanceContextOnUserInput(frame, 'cả hai vợ chồng đều còn sống');
  const pBothAlive = resolvePostDecisionPresentation(tBothAlive, { abstained: true });
  assert(Boolean(pBothAlive.displayTextOverride?.includes('không quá 25 ngày')), 'marriage re-registration states 25-day cap');
  assert(
    Boolean(pBothAlive.displayTextOverride?.includes('TTHC-HT-09') && pBothAlive.displayTextOverride?.includes('yếu tố nước ngoài')),
    'distinguishes domestic re-registration vs TTHC-HT-09 foreign'
  );
  assertEqual(pBothAlive.pendingQuestionSignal, null, 'closes chain');

  const tOneDead = advanceContextOnUserInput(frame, 'một bên đã mất');
  const pOneDead = resolvePostDecisionPresentation(tOneDead, { abstained: true });
  assert(Boolean(pOneDead.displayTextOverride?.includes('không đủ điều kiện đăng ký lại kết hôn')), 'one deceased disqualifies re-register (K3 Đ24)');

  // Controls: normal marriage FAQ & duration must NOT activate scenario
  const ctrlBasic = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký kết hôn cần giấy tờ gì?');
  assertEqual(ctrlBasic.nextFrame.activeScenario, null, 'standard marriage docs query stays off scenario');
  const ctrlTime = advanceContextOnUserInput(createEmptyChatContextFrame(), 'đăng ký kết hôn mất bao lâu');
  assertEqual(ctrlTime.nextFrame.activeScenario, null, 'marriage duration stays off scenario');
});

test('DEATH_REGISTRATION_SITUATION: at home without notice, NĐ 63/2024 linked, lost extract (10-working-day cap), and controls', () => {
  // Initial situational query
  const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), 'người nhà mới mất cần làm giấy tờ gì');
  assertEqual(tOpen.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'activates DEATH_REGISTRATION_SITUATION');
  const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true });
  assertEqual(pOpen.pendingQuestionSignal, 'DEATH_SITUATION_KIND', 'sets DEATH_SITUATION_KIND');
  let frame = updateContextAfterBotReply(tOpen.nextFrame, { abstained: true, scenarioMatched: true, pendingQuestion: pOpen.pendingQuestionSignal });

  // At home without notice
  const tHome = advanceContextOnUserInput(frame, 'mất tại nhà chưa có giấy báo tử');
  const pHome = resolvePostDecisionPresentation(tHome, { abstained: true });
  assert(Boolean(pHome.displayTextOverride?.includes('UBND cấp xã nơi người đó chết có trách nhiệm cấp Giấy báo tử')), 'cites Đ4 NĐ 123/2015');
  assert(Boolean(pHome.displayTextOverride?.includes('Điều 13 Thông tư 04/2020/TT-BTP')), 'cites Đ13 TT 04/2020');
  assert(Boolean(pHome.displayTextOverride?.includes('1.000656')), 'shows official portal code 1.000656');
  assert(!pHome.displayTextOverride?.includes('1.000874'), 'does not show legacy code 1.000874');
  assert(Boolean(pHome.displayTextOverride?.includes('sau 15 giờ') && pHome.displayTextOverride?.includes('ngày làm việc tiếp theo')), 'states after-15h next working day rule');
  assert(!pHome.displayTextOverride?.includes('(0đ)'), 'does not assert blanket 0đ fee');

  // With hospital notice
  const tNotice = advanceContextOnUserInput(tOpen.nextFrame, 'có giấy báo tử bệnh viện');
  const pNotice = resolvePostDecisionPresentation(tNotice, { abstained: true });
  assert(Boolean(pNotice.displayTextOverride?.includes('1.000656')), 'WITH_NOTICE shows 1.000656');
  assert(Boolean(pNotice.displayTextOverride?.includes('ma_thu_tuc=934')), 'WITH_NOTICE includes portal link');
  assert(Boolean(pNotice.displayTextOverride?.includes('sau 15 giờ') && pNotice.displayTextOverride?.includes('ngày làm việc tiếp theo')), 'WITH_NOTICE states after-15h rule');

  // Late death registration fee (standalone + follow-up)
  const qLate = 'khai tử quá hạn có mất phí không?';
  const tLateStandalone = advanceContextOnUserInput(createEmptyChatContextFrame(), qLate);
  assertEqual(tLateStandalone.outboundQuery, qLate, 'keeps raw query for late death fee');
  assertEqual(tLateStandalone.nextFrame.activeScenario, 'DEATH_REGISTRATION_SITUATION', 'routes late death fee to DEATH_REGISTRATION_SITUATION');
  const pLate = resolvePostDecisionPresentation(tLateStandalone, { abstained: true });
  assert(Boolean(pLate.displayTextOverride?.includes('1.000656')), 'late fee includes 1.000656');
  assert(Boolean(pLate.displayTextOverride?.includes('đúng thời hạn') && pLate.displayTextOverride?.includes('đối tượng thuộc diện miễn')), 'explains timely/exempt free rule');
  assert(Boolean(pLate.displayTextOverride?.includes('HĐND cấp tỉnh/thành phố')), 'explains local provincial fee rule when late');
  assert(Boolean(pLate.displayTextOverride?.includes('sau 15 giờ') && pLate.displayTextOverride?.includes('ngày làm việc tiếp theo')), 'late fee states after-15h rule');

  const tLateFollowUp = advanceContextOnUserInput(tOpen.nextFrame, 'nếu quá hạn có mất phí không?');
  const pLateFollowUp = resolvePostDecisionPresentation(tLateFollowUp, { abstained: true });
  assert(Boolean(pLateFollowUp.displayTextOverride?.includes('HĐND cấp tỉnh/thành phố')), 'follow-up late death fee handles local rule');

  // Linked online NĐ 63/2024 amended by NĐ 301/2026
  const tLinked = advanceContextOnUserInput(createEmptyChatContextFrame(), 'làm liên thông khai tử xóa thường trú mai táng phí');
  const pLinked = resolvePostDecisionPresentation(tLinked, { abstained: false });
  assert(Boolean(pLinked.displayTextOverride?.includes('Nghị định 301/2026/NĐ-CP')), 'cites NĐ 301/2026/NĐ-CP');
  assert(Boolean(pLinked.displayTextOverride?.includes('01/09/2026')), 'cites effective date 01/09/2026');
  assert(Boolean(pLinked.displayTextOverride?.includes('không bắt buộc người dân ký số')), 'reflects NĐ 301/2026 no forced e-signing');
  assert(Boolean(pLinked.displayTextOverride?.includes('trả ngay kết quả sau khi hoàn thành từng thủ tục')), 'reflects NĐ 301/2026 partial result return');
  assert(!pLinked.displayTextOverride?.includes('LĐTB&XH'), 'does not cite legacy LĐTB&XH agency');
  assert(Boolean(pLinked.displayTextOverride?.includes('dichvucong.gov.vn')), 'cites DVCQG/VNeID');

  // Lost death extract chain -> Điều 28 (không quá 10 ngày làm việc — NOT 25 ngày)
  let dFrame = advanceContextOnUserInput(createEmptyChatContextFrame(), 'mất trích lục khai tử').nextFrame;
  const pD1 = resolvePostDecisionPresentation({ nextFrame: dFrame, outboundQuery: 'mất trích lục khai tử', effectiveQuery: 'mất trích lục khai tử', topicSwitched: false }, { abstained: true });
  assertEqual(pD1.pendingQuestionSignal, 'REGISTRATION_YEAR', 'asks death registration year');
  dFrame = updateContextAfterBotReply(dFrame, { abstained: true, scenarioMatched: true, pendingQuestion: pD1.pendingQuestionSignal });

  const d2010 = advanceContextOnUserInput(dFrame, '2010');
  const pD2 = resolvePostDecisionPresentation(d2010, { abstained: true });
  assertEqual(pD2.pendingQuestionSignal, 'CIVIL_REGISTRY_BOOK_STATUS', 'asks death book status');
  dFrame = updateContextAfterBotReply(d2010.nextFrame, { abstained: true, scenarioMatched: true, pendingQuestion: pD2.pendingQuestionSignal });

  const dBook = advanceContextOnUserInput(dFrame, 'không biết sổ còn không');
  const pD3 = resolvePostDecisionPresentation(dBook, { abstained: true });
  assert(Boolean(pD3.displayTextOverride?.includes('không quá 10 ngày làm việc')), 'Điều 28 uses 10-working-day cap');
  assert(!pD3.displayTextOverride?.includes('25 ngày'), 'death re-registration must NOT say 25 ngày');
  assertEqual(pD3.pendingQuestionSignal, null, 'closes chain');

  // Control: "đăng ký khai tử mất bao lâu"
  const ctrlTime = advanceContextOnUserInput(createEmptyChatContextFrame(), 'đăng ký khai tử mất bao lâu');
  assertEqual(ctrlTime.nextFrame.activeScenario, null, 'death duration stays off scenario');
  assertEqual(ctrlTime.nextFrame.requestedFact, 'TIME', 'sets TIME');
});

test('safety precedence & statutory source metadata hold across all 4 groups', () => {
  const deniedBase = {
    answer: 'Từ chối: Không đủ thẩm quyền.',
    abstained: true,
    abstentionReason: 'PERMISSION_DENIED_SCOPE',
    maxSimilarity: 0,
    appliedThreshold: 0.78,
    citations: [],
    cached: false,
    responseTimeMs: 4,
    disclaimer: '',
    suggestions: ['Ẩn hoàn toàn'],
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

  for (const probe of [
    'xin trích lục hộ tịch',
    'đăng ký kết hôn khác tỉnh có cần giấy độc thân không?',
    'mất tại nhà chưa có giấy báo tử',
  ]) {
    const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), probe);
    assertEqual(turn.outboundQuery, probe, `keeps raw query for ${probe}`);
    const pres = resolvePostDecisionPresentation(turn, deniedBase);
    assertEqual(pres.scenarioMatched, false, `permissionDenied blocks scenario on ${probe}`);
    assertEqual(pres.displayTextOverride, undefined, `permissionDenied keeps backend text on ${probe}`);
    const botMsg = buildBotChatMessage({
      id: 'safety-test',
      userQuestion: probe,
      resp: deniedBase,
      wardName: 'Phường Rạch Giá',
      phoneNumber: '0297',
      timestamp: '23:20',
      postDecisionPresentation: pres,
    });
    assertEqual(botMsg.text, deniedBase.display.displayText, `Web renders exact denial for ${probe}`);
    assertEqual(botMsg.suggestions?.length ?? 0, 0, `Web hides menu for ${probe}`);
  }

  assertEqual(CIVIL_STATUS_SOURCE_REVIEW_DEADLINE, '2027-03-01', 'review deadline is 2027-03-01');
  for (const grp of ['LOST_BIRTH_CERTIFICATE', 'CIVIL_EXTRACT', 'MARRIAGE_SITUATION', 'DEATH_REGISTRATION_SITUATION'] as const) {
    const items = CIVIL_STATUS_LEGAL_SOURCES.filter((s) => s.group === grp);
    assert(items.length >= 2, `source table covers ${grp}`);
    assert(items.every((s) => s.reviewBefore === '2027-03-01'), `all sources in ${grp} require review before 01/03/2027`);
  }
  const deathSources = CIVIL_STATUS_LEGAL_SOURCES.filter((s) => s.group === 'DEATH_REGISTRATION_SITUATION');
  assert(deathSources.some((s) => s.scope.includes('1.000656') && s.sourceUrl?.includes('ma_thu_tuc=934')), 'death source table uses 1.000656');
  assert(deathSources.some((s) => s.documentNumber.includes('301/2026/NĐ-CP') && s.sourceUrl?.includes('docid=219043')), 'death source table cites NĐ 301/2026/NĐ-CP');
  assert(deathSources.every((s) => !s.scope.includes('1.000874')), 'death source table removed 1.000874');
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
  console.log(`\ncivilStatusScenarios.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
