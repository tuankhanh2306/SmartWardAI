import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import {
  RESIDENCY_LEGAL_SOURCES,
  RESIDENCY_SOURCE_VERIFIED_DATE,
} from '../residencyScenarios';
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

test('LANDLORD_RESIDENCY_DOCS opens comparison CT07 vs CT01 and asks single clarifying purpose question', () => {
  const q1 = 'chủ trọ yêu cầu giấy tờ cư trú';
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
  assertEqual(t1.outboundQuery, q1, 'keeps raw outbound query');
  assertEqual(t1.nextFrame.activeScenario, 'LANDLORD_RESIDENCY_DOCS', 'activates LANDLORD_RESIDENCY_DOCS');

  const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
  assertEqual(p1.scenarioMatched, true, 'matches landlord scenario');
  assertEqual(p1.pendingQuestionSignal, 'RESIDENCY_DOC_PURPOSE', 'asks RESIDENCY_DOC_PURPOSE');
  assert(Boolean(p1.displayTextOverride?.includes('CT07')), 'mentions CT07');
  assert(Boolean(p1.displayTextOverride?.includes('1.010041')), 'mentions CT07 portal code 1.010041');
  assert(Boolean(p1.displayTextOverride?.includes('Đăng ký tạm trú')), 'distinguishes Đăng ký tạm trú');
  assert(Boolean(p1.displayTextOverride?.includes('Công an cấp xã')), 'states Công an cấp xã authority');
  assert(Boolean(p1.displayTextOverride?.includes('116/2026/TT-BCA')), 'cites TT 116/2026/TT-BCA');

  // Direct comparison query also enters scenario and clarifies purpose
  const qCompare = 'thuê trọ cần làm tạm trú hay xác nhận cư trú?';
  const tCompare = advanceContextOnUserInput(createEmptyChatContextFrame(), qCompare);
  assertEqual(tCompare.nextFrame.activeScenario, 'LANDLORD_RESIDENCY_DOCS', 'comparison enters scenario');
  const pCompare = resolvePostDecisionPresentation(tCompare, { abstained: false });
  assertEqual(pCompare.pendingQuestionSignal, 'RESIDENCY_DOC_PURPOSE', 'comparison clarifies purpose first');
});

test('handles 4 purpose follow-ups: CT07, >=30 days temp residence, <30 days stay notice, and landlord refuses', () => {
  const tOpen = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chủ trọ yêu cầu giấy tờ cư trú');
  const pOpen = resolvePostDecisionPresentation(tOpen, { abstained: true });
  const frameAfterOpen = updateContextAfterBotReply(tOpen.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: pOpen.pendingQuestionSignal,
  });

  // 1) CT07
  const tCt07 = advanceContextOnUserInput(frameAfterOpen, 'chủ trọ cần giấy xác nhận cư trú (CT07)');
  assertEqual(tCt07.outboundQuery, 'chủ trọ cần giấy xác nhận cư trú (CT07)', 'CT07 keeps raw query');
  const pCt07 = resolvePostDecisionPresentation(tCt07, { abstained: false });
  assert(Boolean(pCt07.displayTextOverride?.includes('1.010041')), 'CT07 cites 1.010041');
  assert(Boolean(pCt07.displayTextOverride?.includes('0đ')), 'CT07 states free');
  assert(Boolean(pCt07.displayTextOverride?.includes('1/2 ngày làm việc')), 'CT07 states 1/2 working day');
  assert(Boolean(pCt07.displayTextOverride?.includes('01 năm')), 'CT07 states 1-year validity');
  assert(Boolean(pCt07.displayTextOverride?.includes('không thay thế nghĩa vụ đăng ký tạm trú')), 'warns CT07 does not replace temp residence');
  assertEqual(pCt07.pendingQuestionSignal, null, 'closes CT07 follow-up');

  // 2) >= 30 days temp residence
  const t30 = advanceContextOnUserInput(frameAfterOpen, 'mình thuê trọ từ 30 ngày trở lên');
  const p30 = resolvePostDecisionPresentation(t30, { abstained: false });
  assert(Boolean(p30.displayTextOverride?.includes('Công an cấp xã')), 'temp residence names Công an cấp xã');
  assert(Boolean(p30.displayTextOverride?.includes('1.116789') && p30.displayTextOverride?.includes('1.004194')), 'temp residence cites 1.116789 / 1.004194');
  assert(Boolean(p30.displayTextOverride?.includes('03 ngày làm việc')), 'states 3 working days');
  assert(Boolean(p30.displayTextOverride?.includes('15.000đ') && p30.displayTextOverride?.includes('7.000đ')), 'cites TT 75/2022 fees');
  assert(Boolean(p30.displayTextOverride?.includes('58/2026/NĐ-CP') && p30.displayTextOverride?.includes('không bắt buộc phải công chứng')), 'cites NĐ 58/2026 no notarization');

  // 3) < 30 days stay notice
  const tUnder30 = advanceContextOnUserInput(frameAfterOpen, 'mình chỉ ở tạm dưới 30 ngày');
  const pUnder30 = resolvePostDecisionPresentation(tUnder30, { abstained: true });
  assert(Boolean(pUnder30.displayTextOverride?.includes('Thông báo lưu trú')), 'states Thông báo lưu trú');
  assert(Boolean(pUnder30.displayTextOverride?.includes('2.001159')), 'cites 2.001159');
  assert(Boolean(pUnder30.displayTextOverride?.includes('Điều 30 Luật Cư trú 2020')), 'cites Điều 30');
  assert(Boolean(pUnder30.displayTextOverride?.includes('23 giờ')), 'states 23h deadline');
  assert(Boolean(pUnder30.displayTextOverride?.includes('0đ')), 'stay notice is free');

  // 4) Landlord refuses / no contract
  const tRefuse = advanceContextOnUserInput(frameAfterOpen, 'chủ trọ không ký cho đăng ký tạm trú');
  const pRefuse = resolvePostDecisionPresentation(tRefuse, { abstained: true });
  assert(Boolean(pRefuse.displayTextOverride?.includes('58/2026/NĐ-CP')), 'explains NĐ 58/2026 in refusal branch');
  assert(Boolean(pRefuse.displayTextOverride?.includes('Công an cấp xã')), 'advises contacting Công an cấp xã');
  assert(Boolean(pRefuse.displayTextOverride?.includes('Không dùng `CT07` để thay đăng ký tạm trú')), 'clarifies CT07 cannot substitute');
});

test('standard residency FAQ controls stay off scenario & safety precedence + active legal sources hold', () => {
  for (const ctrl of [
    'Thủ tục đăng ký thường trú mẫu CT01 cần những giấy tờ gì?',
    'hướng dẫn nộp mẫu CT01 thường trú',
    'đăng ký tạm trú mất bao lâu',
    'đăng ký tạm trú hết bao nhiêu tiền?',
    'xin CT07 ở đâu',
  ]) {
    const tCtrl = advanceContextOnUserInput(createEmptyChatContextFrame(), ctrl);
    assertEqual(tCtrl.nextFrame.activeScenario, null, `control stays off LANDLORD_RESIDENCY_DOCS: ${ctrl}`);
  }

  // Topic switch out from LANDLORD_RESIDENCY_DOCS back to CT01 permanent residence clears scenario
  const inLandlord = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chủ trọ yêu cầu giấy tờ cư trú').nextFrame;
  const switched = advanceContextOnUserInput(inLandlord, 'Thủ tục đăng ký thường trú mẫu CT01 cần những giấy tờ gì?');
  assertEqual(switched.nextFrame.activeScenario, null, 'topic switch clears LANDLORD_RESIDENCY_DOCS');
  assertEqual(switched.topicSwitched, true, 'marks topicSwitched');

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
  const tBlocked = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chủ trọ yêu cầu giấy tờ cư trú');
  const pBlocked = resolvePostDecisionPresentation(tBlocked, deniedResp);
  assertEqual(pBlocked.scenarioMatched, false, 'permissionDenied suppresses landlord scenario');
  assertEqual(pBlocked.displayTextOverride, undefined, 'keeps backend refusal text');
  const botMsg = buildBotChatMessage({
    id: 'res-safety',
    userQuestion: 'chủ trọ yêu cầu giấy tờ cư trú',
    resp: deniedResp,
    wardName: 'Phường Rạch Giá',
    phoneNumber: '0297',
    timestamp: '08:30',
    postDecisionPresentation: pBlocked,
  });
  assertEqual(botMsg.text, deniedResp.display.displayText, 'renders denial verbatim');
  assertEqual(botMsg.suggestions?.length ?? 0, 0, 'hides scenario chips');

  // Legal sources must reflect active 2026 rules (TT 116/2026 replacing TT 55/2021 & 66/2023)
  assertEqual(RESIDENCY_SOURCE_VERIFIED_DATE, '2026-12-14', 'verified date is 2026-12-14');
  assert(RESIDENCY_LEGAL_SOURCES.some((s) => s.documentNumber.includes('116/2026/TT-BCA')), 'cites TT 116/2026/TT-BCA');
  assert(RESIDENCY_LEGAL_SOURCES.some((s) => s.documentNumber.includes('58/2026/NĐ-CP')), 'cites NĐ 58/2026/NĐ-CP');
  assert(RESIDENCY_LEGAL_SOURCES.some((s) => s.documentNumber.includes('75/2022/TT-BTC')), 'cites TT 75/2022/TT-BTC');
  assert(
    RESIDENCY_LEGAL_SOURCES.every((s) => !/^Thông tư (55\/2021|66\/2023)/.test(s.documentNumber)),
    'does not treat repealed TT 55/2021 or TT 66/2023 as active primary regulation'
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
  console.log(`\nresidencyScenarios.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
