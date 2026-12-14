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

test('handles construction exemption (FIX-03 Đ48 VBHN 146/VBHN-VPQH household vs org 3.000785) & GPXD check (3.000761)', () => {
  // Household private house meeting K2 Đ43 + residential land is EXEMPT from Thông báo khởi công (Đ48 VBHN 146/VBHN-VPQH)
  const tHousehold = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Hộ gia đình xây nhà ở riêng lẻ nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch trên đất ở hợp pháp có cần giấy phép hay thông báo khởi công không?'
  );
  assertEqual(tHousehold.nextFrame.confirmedFacts.landConstructionIntent, 'BUILD_EXEMPT_NOTICE', 'detects BUILD_EXEMPT_NOTICE');
  const pHousehold = resolvePostDecisionPresentation(tHousehold, null);
  assert(Boolean(pHousehold.displayTextOverride?.includes('146/VBHN-VPQH') && pHousehold.displayTextOverride?.includes('Điều 48')), 'cites Đ48 VBHN 146/VBHN-VPQH');
  assert(Boolean(pHousehold.displayTextOverride?.includes('ĐƯỢC MIỄN gửi Thông báo khởi công')), 'states household exempt private home skips Thông báo khởi công');

  // Non-household / organization exempt project -> notice depends on category under khoản 3 Điều 43 & Điều 48 (3.000785)
  const tOrg = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Công trình dự án của doanh nghiệp thuộc diện miễn giấy phép xây dựng thì có phải thông báo khởi công không?'
  );
  assertEqual(tOrg.nextFrame.confirmedFacts.landConstructionIntent, 'BUILD_EXEMPT_NOTICE', 'detects BUILD_EXEMPT_NOTICE for org');
  const pOrg = resolvePostDecisionPresentation(tOrg, null);
  assert(Boolean(pOrg.displayTextOverride?.includes('3.000785') && pOrg.displayTextOverride?.includes('khoản 3 Điều 43')), 'states organization exempt project depends on khoản 3 Điều 43 for 3.000785');

  // Missing subject/planning/residential land on rural <7 floor question -> asks clarify instead of concluding
  const tPartial = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Xây nhà ở nông thôn dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch có cần giấy phép không?'
  );
  const pPartial = resolvePostDecisionPresentation(tPartial, null);
  assertEqual(pPartial.pendingQuestionSignal, 'LAND_CONSTRUCTION_SCOPE', 'asks clarify when subject or residential land is unconfirmed');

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
  const tFollow = advanceContextOnUserInput(fCheck, 'Cá nhân xây nhà trên đất ở hợp pháp, dưới 7 tầng, dưới 500 m², ngoài khu quy hoạch');
  assertEqual(tFollow.nextFrame.pendingQuestion, null, 'clears LAND_CONSTRUCTION_SCOPE after full exempt slots');
  const pFollow = resolvePostDecisionPresentation(tFollow, null);
  assert(Boolean(pFollow.displayTextOverride?.includes('ĐƯỢC MIỄN gửi Thông báo khởi công')), 'resolves household exempt follow-up without forcing 3.000785');
});

test('handles environmental registration (1.010839), multi-intent, land info request, boundary vs contract disputes (Đ235 vs NQ 04/2017), safety & FAQ control', () => {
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

  // Boundary/ownership dispute -> mandatory UBND xã mediation (Điều 235 Luật Đất đai 2024)
  const tDispute = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Hàng xóm lấn chiếm, đang tranh chấp ranh giới đất đai thì có làm sổ đỏ luôn được không?');
  assertEqual(tDispute.nextFrame.confirmedFacts.landConstructionIntent, 'LAND_DISPUTE_OR_OUT_OF_SCOPE', 'detects boundary dispute');
  const pDispute = resolvePostDecisionPresentation(tDispute, null);
  assert(Boolean(pDispute.displayTextOverride?.includes('Điều 235') && pDispute.displayTextOverride?.includes('bắt buộc')), 'cites Điều 235 mandatory mediation for boundary dispute');

  // Contract dispute -> mediation at UBND xã is NOT mandatory (NQ 04/2017/NQ-HĐTP)
  const tContractDispute = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Tranh chấp hợp đồng đặt cọc chuyển nhượng quyền sử dụng đất có bắt buộc hòa giải tại UBND xã trước khi khởi kiện không?'
  );
  assertEqual(tContractDispute.nextFrame.confirmedFacts.landConstructionIntent, 'LAND_CONTRACT_DISPUTE', 'detects LAND_CONTRACT_DISPUTE');
  const pContractDispute = resolvePostDecisionPresentation(tContractDispute, null);
  assert(Boolean(pContractDispute.displayTextOverride?.includes('04/2017/NQ-HĐTP') && pContractDispute.displayTextOverride?.toLowerCase().includes('không bắt buộc')), 'distinguishes contract dispute mediation exemption per NQ 04/2017');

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
