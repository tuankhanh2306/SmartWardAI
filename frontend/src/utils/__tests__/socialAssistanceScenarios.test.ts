import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import {
  SOCIAL_ASSISTANCE_LEGAL_SOURCES,
  SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE,
} from '../socialAssistanceScenarios';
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

function assertNoPayoutNumbers(text: string | undefined, context: string): void {
  assert(Boolean(text), `Expected displayTextOverride in ${context}`);
  for (const num of ['540.000đ', '810.000đ', '1.080.000đ', '1.350.000đ', '1.620.000đ']) {
    assert(!text!.includes(num), `Unexpected payout figure ${num} before full verification in ${context}`);
  }
}

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];
function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

test('opening query distinguishes social retirement vs monthly social assistance, asks 1 question, and states NO payout numbers yet', () => {
  const q1 = 'Bà mình có được hưởng trợ cấp hằng tháng không?';
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
  assertEqual(t1.outboundQuery, q1, 'keeps raw outbound query');
  assertEqual(t1.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', 'activates SOCIAL_ASSISTANCE_ELIGIBILITY');

  const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
  assertEqual(p1.scenarioMatched, true, 'matches social assistance scenario');
  assertEqual(p1.pendingQuestionSignal, 'SOCIAL_ASSISTANCE_PROFILE', 'asks SOCIAL_ASSISTANCE_PROFILE');
  assert(Boolean(p1.displayTextOverride?.includes('Trợ cấp hưu trí xã hội hằng tháng') && p1.displayTextOverride?.includes('1.014027')), 'distinguishes social retirement 1.014027');
  assert(Boolean(p1.displayTextOverride?.includes('Trợ cấp xã hội hằng tháng') && p1.displayTextOverride?.includes('1.116909')), 'distinguishes social assistance 1.116909');
  assert(Boolean(p1.displayTextOverride?.includes('335/2026/NĐ-CP') && p1.displayTextOverride?.includes('176/2025/NĐ-CP')), 'cites active decrees');
  assertNoPayoutNumbers(p1.displayTextOverride, 'opening query');

  // Multi-turn: only age "Bà 76 tuổi" -> STILL do not lock payout numbers yet
  const f1 = updateContextAfterBotReply(t1.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: p1.pendingQuestionSignal,
  });
  const q2 = 'Bà 76 tuổi';
  const t2 = advanceContextOnUserInput(f1, q2);
  assertEqual(t2.outboundQuery, q2, 'keeps raw query at turn 2');
  assertEqual(t2.nextFrame.confirmedFacts.socialAge, 76, 'captures age 76');
  const p2 = resolvePostDecisionPresentation(t2, { abstained: true });
  assertEqual(p2.pendingQuestionSignal, 'SOCIAL_ASSISTANCE_PROFILE', 'keeps asking pension/household/disability');
  assertNoPayoutNumbers(p2.displayTextOverride, 'age-only 76 follow-up');

  // Turn 3: "Bà không có lương hưu, ở An Giang" -> resolves 1.014027 + An Giang baseline 540.000đ/tháng
  const f2 = updateContextAfterBotReply(t2.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: p2.pendingQuestionSignal,
  });
  const q3 = 'Bà không có lương hưu, ở An Giang';
  const t3 = advanceContextOnUserInput(f2, q3);
  assertEqual(t3.outboundQuery, q3, 'keeps raw query at turn 3');
  assertEqual(t3.nextFrame.confirmedFacts.socialAge, 76, 'preserves age 76 from turn 2');
  assertEqual(t3.nextFrame.confirmedFacts.socialHasPensionOrBhxh, false, 'records no pension');
  assertEqual(t3.nextFrame.confirmedFacts.socialMentionedAnGiang, true, 'records An Giang locality');

  const p3 = resolvePostDecisionPresentation(t3, { abstained: true });
  assertEqual(p3.pendingQuestionSignal, null, 'closes social assistance profile after verified match');
  assert(Boolean(p3.displayTextOverride?.includes('1.014027')), 'cites 1.014027');
  assert(Boolean(p3.displayTextOverride?.includes('540.000đ/tháng')), 'cites 540.000đ/tháng central baseline after full verification');
  assert(Boolean(p3.displayTextOverride?.includes('An Giang') && p3.displayTextOverride?.includes('07 ngày làm việc')), 'notes An Giang baseline & 07 working days');
});

test('verifies 72 near-poor eligible, 72 normal ineligible, pension denial (BHXH guard), poor no-caregiver (1.5/2.0), and disability levels (1,080k/1,350k)', () => {
  // 1) 72 near-poor, no pension -> 1.014027 + central baseline + locality caveat
  const tNearPoor = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 72 tuổi, hộ cận nghèo, không có lương hưu'
  );
  const pNearPoor = resolvePostDecisionPresentation(tNearPoor, { abstained: true });
  assertEqual(pNearPoor.pendingQuestionSignal, null, 'closes near-poor 72 case');
  assert(Boolean(pNearPoor.displayTextOverride?.includes('1.014027') && pNearPoor.displayTextOverride?.includes('540.000đ/tháng')), 'grants 1.014027 for 70-74 near-poor');
  assert(Boolean(pNearPoor.displayTextOverride?.includes('HĐND cấp tỉnh')), 'notes locality HĐND caveat when locality unspecified');

  // 2) Counterexample: 72 normal household, no pension, no disability -> ineligible, NO payout amount
  const tNormal72 = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 72 tuổi, hộ bình thường, không có lương hưu, không khuyết tật'
  );
  const pNormal72 = resolvePostDecisionPresentation(tNormal72, { abstained: true });
  assertEqual(pNormal72.pendingQuestionSignal, null, 'closes ineligible 72 normal case');
  assert(Boolean(pNormal72.displayTextOverride?.includes('CHƯA đủ điều kiện hưởng')), 'clearly states ineligibility for 72 normal');
  assertNoPayoutNumbers(pNormal72.displayTextOverride, 'ineligible 72 normal');

  // 3) Counterexample: 78 receiving pension & test that "không hưởng BHXH" does not trigger OUT_OF_SCOPE reset
  const tPension = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 78 tuổi đang hưởng lương hưu');
  const pPension = resolvePostDecisionPresentation(tPension, { abstained: true });
  assert(Boolean(pPension.displayTextOverride?.includes('không thuộc diện hưởng Trợ cấp hưu trí xã hội')), 'rejects social retirement when already receiving pension');

  const tBhxhNeg = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi không hưởng BHXH');
  assertEqual(tBhxhNeg.contextResetReason, undefined, '"không hưởng BHXH" with age 76 must not reset as OUT_OF_SCOPE');
  assertEqual(tBhxhNeg.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', '"không hưởng BHXH" stays in SOCIAL_ASSISTANCE_ELIGIBILITY');

  // 4) 68 poor without caregiver -> 1.116909, coeff 1.5 (810.000đ/tháng); 76 poor without caregiver -> 2.0 (1.080.000đ/tháng)
  const tPoor68 = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 68 tuổi, hộ nghèo không có người phụng dưỡng'
  );
  const pPoor68 = resolvePostDecisionPresentation(tPoor68, { abstained: true });
  assert(Boolean(pPoor68.displayTextOverride?.includes('1.116909') && pPoor68.displayTextOverride?.includes('1,5') && pPoor68.displayTextOverride?.includes('810.000đ/tháng')), '68 poor no caregiver gets 1.5x (810.000đ)');

  const tPoor76 = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 76 tuổi, hộ nghèo không có người phụng dưỡng'
  );
  const pPoor76 = resolvePostDecisionPresentation(tPoor76, { abstained: true });
  assert(Boolean(pPoor76.displayTextOverride?.includes('1.116909') && pPoor76.displayTextOverride?.includes('2,0') && pPoor76.displayTextOverride?.includes('1.080.000đ/tháng')), '76 poor no caregiver gets 2.0x (1.080.000đ)');

  // 5) Disability levels: severe >=60 (2.0 = 1.080.000đ), extreme >=60 (2.5 = 1.350.000đ), mild -> ineligible under disability
  const tSev = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 70 tuổi, có giấy xác nhận khuyết tật nặng'
  );
  const pSev = resolvePostDecisionPresentation(tSev, { abstained: true });
  assert(Boolean(pSev.displayTextOverride?.includes('1.116909') && pSev.displayTextOverride?.includes('2,0') && pSev.displayTextOverride?.includes('1.080.000đ/tháng')), 'severe disability >=60 gets 2.0x (1.080.000đ)');

  const tExt = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 70 tuổi, có giấy xác nhận khuyết tật đặc biệt nặng'
  );
  const pExt = resolvePostDecisionPresentation(tExt, { abstained: true });
  assert(Boolean(pExt.displayTextOverride?.includes('1.116909') && pExt.displayTextOverride?.includes('2,5') && pExt.displayTextOverride?.includes('1.350.000đ/tháng')), 'extreme disability >=60 gets 2.5x (1.350.000đ)');

  const tMild = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà có giấy xác nhận khuyết tật nhẹ, đi xin trợ cấp được không?'
  );
  const pMild = resolvePostDecisionPresentation(tMild, { abstained: true });
  assert(Boolean(pMild.displayTextOverride?.includes('KHÔNG thuộc diện hưởng Trợ cấp xã hội hằng tháng')), 'mild disability is ineligible under disability group');
  assertNoPayoutNumbers(pMild.displayTextOverride, 'mild disability without age/poverty info');
});

test('keeps FAQ/out-of-scope controls off scenario, enforces safety precedence, and validates active sources', () => {
  for (const ctrl of [
    'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?',
    'Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội cần giấy tờ gì?',
    'Xin cái giấy cho bà',
  ]) {
    const tCtrl = advanceContextOnUserInput(createEmptyChatContextFrame(), ctrl);
    assertEqual(tCtrl.nextFrame.activeScenario, null, `control stays off SOCIAL_ASSISTANCE_ELIGIBILITY: ${ctrl}`);
  }

  const tOutBhxh = advanceContextOnUserInput(createEmptyChatContextFrame(), 'rút bảo hiểm xã hội một lần ở đâu?');
  assertEqual(tOutBhxh.contextResetReason, 'OUT_OF_SCOPE', 'one-time BHXH withdrawal remains OUT_OF_SCOPE');
  assertEqual(tOutBhxh.nextFrame.activeScenario, null, 'one-time BHXH withdrawal stays off social assistance');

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
  const tBlocked = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà mình có được hưởng trợ cấp hằng tháng không?');
  const pBlocked = resolvePostDecisionPresentation(tBlocked, deniedResp);
  assertEqual(pBlocked.scenarioMatched, false, 'permissionDenied blocks scenario');
  assertEqual(pBlocked.displayTextOverride, undefined, 'keeps denial text');
  const botMsg = buildBotChatMessage({
    id: 'social-safety',
    userQuestion: 'Bà mình có được hưởng trợ cấp hằng tháng không?',
    resp: deniedResp,
    wardName: 'Phường Rạch Giá',
    phoneNumber: '0297',
    timestamp: '09:30',
    postDecisionPresentation: pBlocked,
  });
  assertEqual(botMsg.text, deniedResp.display.displayText, 'renders denial verbatim');
  assertEqual(botMsg.suggestions?.length ?? 0, 0, 'suppresses scenario chips');

  // Active legal sources check
  assertEqual(SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE, '2026-12-14', 'verified date is 2026-12-14');
  assert(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.documentNumber.includes('41/2024/QH15') && s.documentNumber.includes('176/2025/NĐ-CP')), 'cites BHXH Law 2024 & NĐ 176/2025');
  assert(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.documentNumber.includes('335/2026/NĐ-CP')), 'cites NĐ 335/2026/NĐ-CP');
  assert(SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.documentNumber.includes('4595/QĐ-UBND')), 'cites An Giang 4595/QĐ-UBND');
  assert(
    SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.scope.includes('1.014027')) &&
      SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.scope.includes('1.116909')),
    'cites 1.014027 and 1.116909'
  );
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
  console.log(`\nsocialAssistanceScenarios.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
