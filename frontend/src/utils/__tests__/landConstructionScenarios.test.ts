import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import {
  LAND_CONSTRUCTION_LEGAL_SOURCES,
  LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE,
} from '../landConstructionScenarios';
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

test('separates first land certificate (3.000780 UBND xã) vs variation/transfer (3.000758 VPĐKĐĐ) & keeps locality fees unverified', () => {
  const q1 = 'Đất nhà mình chưa từng có sổ, muốn cấp sổ đỏ lần đầu thì làm thủ tục nào?';
  const t1 = advanceContextOnUserInput(createEmptyChatContextFrame(), q1);
  assertEqual(t1.outboundQuery, q1, 'keeps raw outbound query');
  assertEqual(t1.nextFrame.activeScenario, 'LAND_CONSTRUCTION_SITUATION', 'activates LAND_CONSTRUCTION_SITUATION');
  assertEqual(t1.nextFrame.confirmedFacts.landConstructionIntent, 'FIRST_CERTIFICATE', 'detects FIRST_CERTIFICATE');

  const p1 = resolvePostDecisionPresentation(t1, { abstained: true, needsClarification: true });
  assertEqual(p1.scenarioMatched, true, 'matches scenario');
  assert(Boolean(p1.displayTextOverride?.includes('3.000780')), 'mentions TTHC-DC-02 code 3.000780');
  assert(Boolean(p1.displayTextOverride?.includes('Chủ tịch UBND cấp xã')), 'states UBND cấp xã authority per NĐ 151/2025 & 49/2026');
  assert(Boolean(p1.displayTextOverride?.includes('chưa xác minh')), 'marks locality fee/timeline unverified');

  // Switch within scenario to TP.HCM locality check
  const f1 = updateContextAfterBotReply(t1.nextFrame, { abstained: true, scenarioMatched: true, pendingQuestion: p1.pendingQuestionSignal });
  const tLoc = advanceContextOnUserInput(f1, 'Đất đang ở TP. Hồ Chí Minh');
  assertEqual(tLoc.nextFrame.activeScenario, 'LAND_CONSTRUCTION_SITUATION', 'keeps LAND_CONSTRUCTION_SITUATION on locality follow-up');
  assertEqual(tLoc.nextFrame.confirmedFacts.landConstructionIntent, 'FIRST_CERTIFICATE', 'preserves FIRST_CERTIFICATE intent');
  const pLoc = resolvePostDecisionPresentation(tLoc, { abstained: true });
  assert(Boolean(pLoc.displayTextOverride?.includes('TP. Hồ Chí Minh') && pLoc.displayTextOverride?.includes('chưa xác minh')), 'keeps fee/time chưa xác minh for TP.HCM');

  // Transfer/variation vs first cert
  const t2 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Nhà đã có sổ đỏ rồi, giờ muốn sang tên cho con thì nộp thủ tục gì?');
  assertEqual(t2.nextFrame.confirmedFacts.landConstructionIntent, 'LAND_VARIATION_OR_UPDATE', 'detects LAND_VARIATION_OR_UPDATE');
  const p2 = resolvePostDecisionPresentation(t2, null);
  assert(Boolean(p2.displayTextOverride?.includes('3.000758') && p2.displayTextOverride?.includes('Văn phòng Đăng ký đất đai')), 'routes sang tên to 3.000758 VPĐKĐĐ');
});

test('handles construction exemption (<7 floors, <500m2, outside planned area -> 3.000785 notice) & GPXD check (3.000761)', () => {
  const tExempt = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Xây nhà ở nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch có cần giấy phép không?'
  );
  assertEqual(tExempt.nextFrame.confirmedFacts.landConstructionIntent, 'BUILD_EXEMPT_NOTICE', 'detects BUILD_EXEMPT_NOTICE');
  const pExempt = resolvePostDecisionPresentation(tExempt, null);
  assert(Boolean(pExempt.displayTextOverride?.includes('135/2025/QH15')), 'cites Luật Xây dựng 135/2025/QH15');
  assert(Boolean(pExempt.displayTextOverride?.includes('3.000785') && pExempt.displayTextOverride?.includes('Thông báo khởi công')), 'states mandatory Thông báo khởi công 3.000785');
  assert(Boolean(pExempt.displayTextOverride?.includes('07 tầng') && pExempt.displayTextOverride?.includes('500 m²')), 'states <07 tầng and <500 m² criteria');

  // Ambiguous permit check asks 1 clarifying question and resolves on follow-up
  const tCheck = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Xây nhà ở riêng lẻ có cần xin giấy phép không?');
  assertEqual(tCheck.nextFrame.confirmedFacts.landConstructionIntent, 'BUILD_PERMIT_CHECK', 'detects BUILD_PERMIT_CHECK');
  const pCheck = resolvePostDecisionPresentation(tCheck, null);
  assertEqual(pCheck.pendingQuestionSignal, 'LAND_CONSTRUCTION_SCOPE', 'asks 1 scope question');
  assert(Boolean(pCheck.displayTextOverride?.includes('3.000761') && pCheck.displayTextOverride?.includes('140/2025/NĐ-CP')), 'explains decentralized UBND xã GPXD');

  const fCheck = updateContextAfterBotReply(tCheck.nextFrame, {
    abstained: true,
    scenarioMatched: true,
    pendingQuestion: pCheck.pendingQuestionSignal,
  });
  const tFollow = advanceContextOnUserInput(fCheck, 'Nhà ở nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch');
  assertEqual(tFollow.nextFrame.pendingQuestion, null, 'clears LAND_CONSTRUCTION_SCOPE after clear answer');
  const pFollow = resolvePostDecisionPresentation(tFollow, null);
  assert(Boolean(pFollow.displayTextOverride?.includes('Thông báo khởi công') && pFollow.displayTextOverride?.includes('3.000785')), 'resolves follow-up to 3.000785');
});

test('handles environmental registration (1.010839), multi-intent, land info request, dispute/out-of-scope, safety & FAQ control', () => {
  // Environment
  const tEnv = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Cơ sở kinh doanh nhỏ có phát sinh chất thải thì đăng ký môi trường cấp xã ở đâu?'
  );
  assertEqual(tEnv.nextFrame.confirmedFacts.landConstructionIntent, 'ENV_REGISTRATION', 'detects ENV_REGISTRATION');
  const pEnv = resolvePostDecisionPresentation(tEnv, null);
  assert(Boolean(pEnv.displayTextOverride?.includes('1.010839') && pEnv.displayTextOverride?.includes('05/2025/NĐ-CP')), 'cites TTHC-MT-01 and NĐ 05/2025');

  // Multi-intent
  const tMulti = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Vừa muốn sang tên sổ đỏ vừa xin giấy phép xây dựng luôn thì nộp chung được không?'
  );
  assertEqual(tMulti.nextFrame.confirmedFacts.landConstructionIntent, 'MULTI_INTENT', 'detects MULTI_INTENT');
  const pMulti = resolvePostDecisionPresentation(tMulti, null);
  assertEqual(pMulti.pendingQuestionSignal, 'LAND_CONSTRUCTION_SCOPE', 'asks priority step on multi-intent');
  assert(Boolean(pMulti.displayTextOverride?.includes('tuần tự đúng cơ quan thẩm quyền')), 'explains sequential handling');

  // Land info request
  const tInfo = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Xin trích lục bản đồ địa chính và tra cứu thông tin thửa đất ở đâu?');
  assertEqual(tInfo.nextFrame.confirmedFacts.landConstructionIntent, 'LAND_INFO_REQUEST', 'detects LAND_INFO_REQUEST');
  const pInfo = resolvePostDecisionPresentation(tInfo, null);
  assert(Boolean(pInfo.displayTextOverride?.includes('Văn phòng Đăng ký đất đai')), 'routes cadastral info request to VPĐKĐĐ');

  // Dispute / out-of-scope
  const tDispute = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Hàng xóm lấn chiếm, đang tranh chấp đất đai thì có làm sổ đỏ luôn được không?');
  assertEqual(tDispute.nextFrame.confirmedFacts.landConstructionIntent, 'LAND_DISPUTE_OR_OUT_OF_SCOPE', 'detects LAND_DISPUTE_OR_OUT_OF_SCOPE');
  const pDispute = resolvePostDecisionPresentation(tDispute, null);
  assert(Boolean(pDispute.displayTextOverride?.includes('hòa giải tranh chấp đất đai tại UBND cấp xã')), 'explains dispute route outside normal TTHC');

  // Safety precedence
  const deniedResp = {
    answer: 'Từ chối theo quyền hiện tại.',
    abstained: true,
    needsClarification: false,
    hitlQueued: false,
    maxSimilarity: 0,
    appliedThreshold: 0.78,
    cached: false,
    responseTimeMs: 4,
    disclaimer: '',
    citations: [],
    display: {
      contractVersion: '1.1' as const,
      rawDecision: 'ABSTAIN' as const,
      displayText: 'Từ chối theo quyền hiện tại.',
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
  const pDenied = resolvePostDecisionPresentation(tEnv, deniedResp);
  assertEqual(pDenied.scenarioMatched, false, 'permissionDenied suppresses scenario override');
  const msgDenied = buildBotChatMessage({
    id: 'land-safety',
    userQuestion: 'Cơ sở nhỏ có phát sinh chất thải',
    resp: deniedResp,
    wardName: 'Phường Rạch Giá',
    phoneNumber: '0297',
    timestamp: '09:30',
    postDecisionPresentation: pDenied,
  });
  assertEqual(msgDenied.text, 'Từ chối theo quyền hiện tại.', 'preserves safety refusal text');

  // Clean FAQ control bypasses scenario override & uses verified fact lead
  const qFaq = 'Thời hạn đăng ký biến động đất đai là bao lâu?';
  const tFaq = advanceContextOnUserInput(createEmptyChatContextFrame(), qFaq);
  assertEqual(tFaq.nextFrame.activeScenario, null, 'FAQ control stays outside LAND_CONSTRUCTION_SITUATION');
  const pFaq = resolvePostDecisionPresentation(tFaq, {
    answer: '3. Thời hạn & Lệ phí:\nThời hạn giải quyết: Theo quy định hiện hành.',
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: 'TTHC-DC-01',
    citations: [{
      procedureCode: 'TTHC-DC-01',
      procedureName: 'Đăng ký biến động đất đai',
    }],
  });
  assertEqual(pFaq.factLeadApplied, true, 'applies verified fact lead on clean FAQ control');
  assert(Boolean(pFaq.displayTextOverride?.includes('chưa xác minh')), 'keeps unverified locality timeline honest on FAQ control');

  assert(LAND_CONSTRUCTION_LEGAL_SOURCES.length === 3, 'exposes 3 legal source records');
  assertEqual(LAND_CONSTRUCTION_SOURCE_VERIFIED_DATE, '2026-12-14', 'uses 2026-12-14 check date');
});

async function runAll() {
  let passed = 0;
  for (const t of tests) {
    await t.fn();
    passed += 1;
    console.log(`PASS: ${t.name}`);
  }
  console.log(`\n${passed}/${tests.length} M2-04D land/env/construction Web unit tests passed.`);
}

runAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
