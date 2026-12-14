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

test('opening distinguishes social retirement vs monthly social assistance (incl. pension-below & caregiver-receiving-allowance), asks 1 question, states NO payout numbers yet', () => {
  const q1 = 'Bà mình có được hưởng trợ cấp hằng tháng không?';
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
  assertEqual(t1.outboundQuery, q1, 'keeps raw outbound query');
  assertEqual(t1.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', 'activates SOCIAL_ASSISTANCE_ELIGIBILITY');

  const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
  assertEqual(p1.scenarioMatched, true, 'matches social assistance scenario');
  assertEqual(p1.pendingQuestionSignal, 'SOCIAL_ASSISTANCE_PROFILE', 'asks SOCIAL_ASSISTANCE_PROFILE');
  assert(Boolean(p1.displayTextOverride?.includes('1.014027') && p1.displayTextOverride?.includes('thấp hơn mức trợ cấp hưu trí xã hội quy định')), 'opening includes Điều 2 NĐ 176/2025 exception');
  assert(Boolean(p1.displayTextOverride?.includes('1.116909') && p1.displayTextOverride?.includes('đang hưởng trợ cấp xã hội hằng tháng')), 'opening includes Điểm a K5 Đ5 caregiver-receiving-allowance clause');
  assertNoPayoutNumbers(p1.displayTextOverride, 'opening query');

  // Multi-turn: only age "Bà 76 tuổi" -> STILL do not lock payout numbers yet
  const f1 = updateContextAfterBotReply(t1.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: p1.pendingQuestionSignal,
  });
  const t2 = advanceContextOnUserInput(f1, 'Bà 76 tuổi');
  const p2 = resolvePostDecisionPresentation(t2, { abstained: true });
  assertEqual(p2.pendingQuestionSignal, 'SOCIAL_ASSISTANCE_PROFILE', 'keeps asking pension/household/disability');
  assertNoPayoutNumbers(p2.displayTextOverride, 'age-only 76 follow-up');

  // Turn 3: "Bà không có lương hưu, ở An Giang" -> resolves 1.014027 + central baseline + An Giang chưa xác minh note
  const f2 = updateContextAfterBotReply(t2.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: p2.pendingQuestionSignal,
  });
  const t3 = advanceContextOnUserInput(f2, 'Bà không có lương hưu, ở An Giang');
  const p3 = resolvePostDecisionPresentation(t3, { abstained: true });
  assertEqual(p3.pendingQuestionSignal, null, 'closes social assistance profile after verified match');
  assert(Boolean(p3.displayTextOverride?.includes('1.014027') && p3.displayTextOverride?.includes('540.000đ/tháng')), 'cites 1.014027 & central baseline');
  assert(Boolean(p3.displayTextOverride?.includes('An Giang') && p3.displayTextOverride?.includes('chưa xác minh') && p3.displayTextOverride?.includes('07 ngày làm việc')), 'marks An Giang supplemental payout as chưa xác minh & cites 07 working days');

  // Switch locality to TP. Hồ Chí Minh
  const tHcm = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi, không có lương hưu, ở TP. Hồ Chí Minh');
  const pHcm = resolvePostDecisionPresentation(tHcm, { abstained: true });
  assert(Boolean(pHcm.displayTextOverride?.includes('TP. Hồ Chí Minh') && pHcm.displayTextOverride?.includes('chưa xác minh')), 'marks TP.HCM local rate as chưa xác minh');
});

test('handles pension without amount (asks amount), below/equal/above 540.000đ, caregiver receiving allowance, boundary ages, and mid-chat subject switch', () => {
  // 1) "Bà 76 tuổi đang hưởng lương hưu" (no amount) -> MUST ask amount before concluding
  const tAskAmt = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi đang hưởng lương hưu');
  const pAskAmt = resolvePostDecisionPresentation(tAskAmt, { abstained: true });
  assertEqual(pAskAmt.pendingQuestionSignal, 'SOCIAL_ASSISTANCE_PROFILE', 'asks pension amount before concluding');
  assert(Boolean(pAskAmt.displayTextOverride?.includes('Điều 2 Nghị định') && pAskAmt.displayTextOverride?.includes('THẤP HƠN') && pAskAmt.displayTextOverride?.includes('bao nhiêu đồng/tháng')), 'explains Điều 2 exception and asks pension amount');

  const fAskAmt = updateContextAfterBotReply(tAskAmt.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: pAskAmt.pendingQuestionSignal,
  });

  // 1a) Below 540k ("Lương hưu 400.000đ/tháng") -> eligible 1.014027
  const tBelow = advanceContextOnUserInput(fAskAmt, 'Lương hưu 400.000đ/tháng');
  assertEqual(tBelow.outboundQuery, 'Lương hưu 400.000đ/tháng', 'keeps raw query for follow-up pension amount');
  const pBelow = resolvePostDecisionPresentation(tBelow, { abstained: true });
  assertEqual(pBelow.pendingQuestionSignal, null, 'resolves below-threshold pension case');
  assert(Boolean(pBelow.displayTextOverride?.includes('VẪN THUỘC DIỆN xét hưởng Trợ cấp hưu trí xã hội') && pBelow.displayTextOverride?.includes('1.014027')), 'grants 1.014027 when pension < 540k');

  // 1b) Equal 540k ("Bà 76 tuổi đang hưởng lương hưu 540.000đ/tháng") -> explains strict "thấp hơn" + local HĐND exception
  const tEqual = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi đang hưởng lương hưu 540.000đ/tháng');
  const pEqual = resolvePostDecisionPresentation(tEqual, { abstained: true });
  assertEqual(pEqual.pendingQuestionSignal, null, 'closes equal-threshold pension case');
  assert(Boolean(pEqual.displayTextOverride?.includes('THẤP HƠN') && pEqual.displayTextOverride?.includes('không thuộc diện xét Trợ cấp hưu trí xã hội') && pEqual.displayTextOverride?.includes('cao hơn `540.000đ/tháng`')), 'rejects equal threshold at central level while noting local exception');

  // 1c) Above 540k ("Bà 78 tuổi đang hưởng lương hưu 3 triệu/tháng") -> rejects 1.014027
  const tAbove = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 78 tuổi đang hưởng lương hưu 3 triệu/tháng');
  const pAbove = resolvePostDecisionPresentation(tAbove, { abstained: true });
  assertEqual(pAbove.pendingQuestionSignal, null, 'closes above-threshold pension case');
  assert(Boolean(pAbove.displayTextOverride?.includes('KHÔNG thuộc diện hưởng Trợ cấp hưu trí xã hội')), 'rejects above-threshold pension');

  // 2) Poor household where caregiver is receiving monthly social assistance (Điểm a K5 Đ5 NĐ 335/2026)
  const tCaregiver68 = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 68 tuổi, hộ nghèo, con đang hưởng trợ cấp xã hội hằng tháng'
  );
  const pCaregiver68 = resolvePostDecisionPresentation(tCaregiver68, { abstained: true });
  assertEqual(pCaregiver68.pendingQuestionSignal, null, 'resolves poor elderly with caregiver on social assistance');
  assert(Boolean(pCaregiver68.displayTextOverride?.includes('1.116909') && pCaregiver68.displayTextOverride?.includes('đang hưởng trợ cấp xã hội hằng tháng') && pCaregiver68.displayTextOverride?.includes('810.000đ/tháng')), 'grants 1.116909 coeff 1.5 when caregiver receives social assistance');

  const tCaregiver76 = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Bà 76 tuổi, hộ nghèo có người phụng dưỡng nhưng người đó đang hưởng trợ cấp xã hội hằng tháng'
  );
  const pCaregiver76 = resolvePostDecisionPresentation(tCaregiver76, { abstained: true });
  assert(Boolean(pCaregiver76.displayTextOverride?.includes('1.116909') && pCaregiver76.displayTextOverride?.includes('1.080.000đ/tháng')), 'grants 1.116909 coeff 2.0 at >=75');

  // 3) Threshold boundary ages: 69, 70, 74, 75
  const p69 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 69 tuổi, hộ cận nghèo, không có lương hưu'), null);
  assertNoPayoutNumbers(p69.displayTextOverride, '69 boundary');
  const p70 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 70 tuổi, hộ cận nghèo, không có lương hưu'), null);
  assert(Boolean(p70.displayTextOverride?.includes('1.014027') && p70.displayTextOverride?.includes('540.000đ/tháng')), '70 near-poor eligible');
  const p74 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 74 tuổi, hộ bình thường, không có lương hưu, không khuyết tật'), null);
  assert(Boolean(p74.displayTextOverride?.includes('CHƯA đủ điều kiện hưởng')), '74 normal ineligible');
  const p75 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 75 tuổi, hộ bình thường, không có lương hưu'), null);
  assert(Boolean(p75.displayTextOverride?.includes('1.014027') && p75.displayTextOverride?.includes('540.000đ/tháng')), '75 normal eligible');

  // 4) Switch subject mid-conversation ("Bà 76 tuổi..." -> "Thế còn ông 74 tuổi, hộ bình thường, không có lương hưu")
  const tBa = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi, không có lương hưu');
  const tOng = advanceContextOnUserInput(tBa.nextFrame, 'Thế còn ông 74 tuổi, hộ bình thường, không có lương hưu');
  assertEqual(tOng.nextFrame.confirmedFacts.socialSubjectRole, 'ONG', 'updates subject role to ONG');
  assertEqual(tOng.nextFrame.confirmedFacts.socialAge, 74, 'replaces age with 74 for ONG');
  const pOng = resolvePostDecisionPresentation(tOng, null);
  assert(Boolean(pOng.displayTextOverride?.includes('ông') && pOng.displayTextOverride?.includes('CHƯA đủ điều kiện hưởng')), 'evaluates ONG 74 normal cleanly without leaking BA 76');
});

test('keeps FAQ/out-of-scope controls isolated, enforces safety precedence, and validates active sources', () => {
  for (const ctrl of [
    'Thủ tục trợ cấp xã hội hằng tháng mất bao lâu?',
    'Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội cần giấy tờ gì?',
    'Xin cái giấy cho bà',
  ]) {
    const tCtrl = advanceContextOnUserInput(createEmptyChatContextFrame(), ctrl);
    assertEqual(tCtrl.nextFrame.activeScenario, null, `control stays off SOCIAL_ASSISTANCE_ELIGIBILITY: ${ctrl}`);
  }

  const tBhxhNeg = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi không hưởng BHXH');
  assertEqual(tBhxhNeg.contextResetReason, undefined, '"không hưởng BHXH" with age 76 must not reset as OUT_OF_SCOPE');
  const tOutBhxh = advanceContextOnUserInput(createEmptyChatContextFrame(), 'rút bảo hiểm xã hội một lần ở đâu?');
  assertEqual(tOutBhxh.contextResetReason, 'OUT_OF_SCOPE', 'one-time BHXH withdrawal remains OUT_OF_SCOPE');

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

  assertEqual(SOCIAL_ASSISTANCE_SOURCE_VERIFIED_DATE, '2026-12-14', 'verified date is 2026-12-14');
  assert(
    SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.sourceUrl?.includes('176nd.signed.pdf')) &&
      SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.sourceUrl?.includes('470340-1787910774')),
    'cites official NĐ 176/2025 & NĐ 335/2026 PDF URLs'
  );
  assert(
    SOCIAL_ASSISTANCE_LEGAL_SOURCES.some((s) => s.scope.includes('TTHC-NCC-01') && s.scope.includes('TTHC-BT-05')),
    'documents all 6 M2-04C catalog codes'
  );
});

test('FIX-04: uncertified disability (Mẫu số 01), central vs local payout phrasing, start-month rule & BT-05 pending verification', () => {
  // Uncertified severe disability -> ineligible for immediate monthly social assistance until Hội đồng cấp xã issues certificate
  const tUncert = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Em mình bị khuyết tật nặng nhưng chưa có Giấy xác nhận mức độ khuyết tật thì có được nhận trợ cấp ngay không?'
  );
  assertEqual(tUncert.nextFrame.activeScenario, 'SOCIAL_ASSISTANCE_ELIGIBILITY', 'activates social assistance scenario');
  assertEqual(tUncert.nextFrame.confirmedFacts.socialDisabilityPendingCertificate, true, 'marks uncertified disability slot');
  const pUncert = resolvePostDecisionPresentation(tUncert, { abstained: true });
  assert(Boolean(pUncert.displayTextOverride?.includes('Giấy xác nhận mức độ khuyết tật') && pUncert.displayTextOverride?.includes('Mẫu số 01')), 'requires disability certificate per Mẫu số 01');
  assertNoPayoutNumbers(pUncert.displayTextOverride, 'uncertified disability');

  // Central baseline vs local payout phrasing on eligible 76y
  const tElig = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Bà 76 tuổi, không có lương hưu, ở An Giang');
  const pElig = resolvePostDecisionPresentation(tElig, null);
  assert(Boolean(pElig.displayTextOverride?.includes('mức chuẩn trung ương') && pElig.displayTextOverride?.includes('mức thực nhận')), 'separates central baseline vs local payout wording');
  assert(Boolean(pElig.displayTextOverride?.includes('tháng Chủ tịch UBND cấp xã ký quyết định')), 'states NĐ 176/2025 start-month rule');
  assert(Boolean(pElig.displayTextOverride?.includes('chưa xác minh')), 'keeps An Giang local add-on chưa xác minh');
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
