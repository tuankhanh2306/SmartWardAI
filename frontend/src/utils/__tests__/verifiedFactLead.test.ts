import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  formatChatAnswerWithFraming,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
} from '../chatContextFrame';
import { buildBotChatMessage } from '../../pages/CitizenPortal';
import { stripMixedProcedureBullets } from '../verifiedFactLead';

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

function makeGroundedReply(code: string, name: string, body: string, ref = 'Luật chuyên ngành') {
  return {
    answer: body,
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: code,
    maxSimilarity: 0.91,
    appliedThreshold: 0.78,
    citations: [
      {
        chunkCode: `${code}_C1`,
        procedureCode: code,
        procedureName: name,
        title: `${name} — Mục quy định`,
        legalReference: ref,
        content:
          'Thành phần hồ sơ: - Tờ khai theo mẫu và giấy tờ tùy thân CCCD/VNeID\n' +
          'Thời hạn giải quyết: 03 ngày làm việc\n' +
          'Lệ phí: Miễn lệ phí (0đ)\n' +
          'Nơi tiếp nhận: UBND / TTPVHCC Phường Rạch Giá',
        relevanceScore: 0.91,
      },
    ],
    cached: false,
    responseTimeMs: 42,
    disclaimer: '',
    display: {
      contractVersion: '1.1' as const,
      rawDecision: 'ANSWER' as const,
      displayText: body,
      answerOrigin: 'TEMPLATE_VERIFIED' as const,
      hitlRecordStatus: 'NOT_RECORDED' as const,
      permissionDenied: false,
      injectionBlocked: false,
      fallbackUsed: false,
      cached: false,
      showCitations: true,
      showProcedureMenu: false,
      verifiedProcedureCode: code,
      sourceCount: 1,
    },
  };
}

const SAMPLE_BODY =
  '1. TÓM TẮT THỦ TỤC:\nThủ tục giải quyết đúng quy định.\n' +
  '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\n- Tờ khai theo mẫu và giấy tờ tùy thân CCCD/VNeID\n' +
  '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 03 ngày làm việc\n• Lệ phí: Miễn lệ phí (0đ)\n' +
  '4. NƠI TIẾP NHẬN & GIẢI QUYẾT:\nUBND / TTPVHCC Phường Rạch Giá\n' +
  '5. CĂN CỨ PHÁP LÝ & LƯU Ý QUAN TRỌNG:\nNghị định hiện hành.';

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];
function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

test('M2-03: 8 unified fact-lead queries across 4 fact types place requested field FIRST with traceable sources (Display = TTS = Copy)', () => {
  const table: Array<{
    id: string;
    query: string;
    code: string;
    name: string;
    expectedField: 'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION';
    expectedPrefix: string;
    expectedValue: string;
  }> = [
    {
      id: 'F1',
      query: 'Đăng ký khai sinh hết bao nhiêu tiền?',
      code: 'TTHC-HT-01',
      name: 'Đăng ký khai sinh',
      expectedField: 'FEE',
      expectedPrefix: '**Lệ phí (TTHC-HT-01):**',
      expectedValue: 'Miễn lệ phí (0đ)',
    },
    {
      id: 'F2',
      query: 'Chứng thực sao y bản chính có mất phí không?',
      code: 'TTHC-CT-01',
      name: 'Chứng thực bản sao từ bản chính',
      expectedField: 'FEE',
      expectedPrefix: '**Lệ phí (TTHC-CT-01):**',
      expectedValue: 'Miễn lệ phí (0đ)',
    },
    {
      id: 'T1',
      query: 'Làm khai sinh mất bao lâu?',
      code: 'TTHC-HT-01',
      name: 'Đăng ký khai sinh',
      expectedField: 'TIME',
      expectedPrefix: '**Thời hạn giải quyết (TTHC-HT-01):**',
      expectedValue: '03 ngày làm việc',
    },
    {
      id: 'T2',
      query: 'Đăng ký kết hôn mấy ngày có kết quả?',
      code: 'TTHC-HT-02',
      name: 'Đăng ký kết hôn',
      expectedField: 'TIME',
      expectedPrefix: '**Thời hạn giải quyết (TTHC-HT-02):**',
      expectedValue: '03 ngày làm việc',
    },
    {
      id: 'D1',
      query: 'Thủ tục đăng ký khai sinh cần giấy tờ gì?',
      code: 'TTHC-HT-01',
      name: 'Đăng ký khai sinh',
      expectedField: 'DOCUMENTS',
      expectedPrefix: '**Thành phần hồ sơ (TTHC-HT-01):**',
      expectedValue: 'Tờ khai theo mẫu và giấy tờ tùy thân CCCD/VNeID',
    },
    {
      id: 'D2',
      query: 'Đăng ký thường trú CT01 chuẩn bị những gì?',
      code: 'TTHC-CR-01',
      name: 'Đăng ký thường trú',
      expectedField: 'DOCUMENTS',
      expectedPrefix: '**Thành phần hồ sơ (TTHC-CR-01):**',
      expectedValue: 'Tờ khai theo mẫu và giấy tờ tùy thân CCCD/VNeID',
    },
    {
      id: 'L1',
      query: 'Đăng ký khai tử nộp ở đâu?',
      code: 'TTHC-HT-13',
      name: 'Đăng ký khai tử',
      expectedField: 'LOCATION',
      expectedPrefix: '**Nơi tiếp nhận & giải quyết (TTHC-HT-13):**',
      expectedValue: 'UBND / TTPVHCC Phường Rạch Giá',
    },
    {
      id: 'L2',
      query: 'Chứng thực sao y bản chính làm ở đâu?',
      code: 'TTHC-CT-01',
      name: 'Chứng thực bản sao từ bản chính',
      expectedField: 'LOCATION',
      expectedPrefix: '**Nơi tiếp nhận & giải quyết (TTHC-CT-01):**',
      expectedValue: 'UBND / TTPVHCC Phường Rạch Giá',
    },
  ];

  for (const row of table) {
    const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), row.query);
    assertEqual(turn.outboundQuery, row.query, `${row.id}: keeps raw outbound query`);
    const reply = makeGroundedReply(row.code, row.name, SAMPLE_BODY);
    const presentation = resolvePostDecisionPresentation(turn, reply);
    assertEqual(presentation.factLeadApplied, true, `${row.id}: activates M2-03 factLeadApplied`);
    assertEqual(presentation.verifiedFactField, row.expectedField, `${row.id}: detects ${row.expectedField}`);
    const botMsg = buildBotChatMessage({
      id: row.id,
      userQuestion: row.query,
      resp: reply,
      wardName: 'Phường Rạch Giá',
      phoneNumber: '0297',
      timestamp: '09:45',
      postDecisionPresentation: presentation,
    });
    assert(botMsg.text.startsWith(`${row.expectedPrefix} ${row.expectedValue}`), `${row.id}: starts with requested field first`);
    assert(botMsg.text.includes(`[${row.code}_C1]`), `${row.id}: preserves traceable source citation`);
  }
});

test('M2-03: handles warm "còn phí?", cold/post-reset clarify, Q04/Q11 missing fields -> "chưa xác minh", and Q08 cross-procedure filter', () => {
  // 1) Warm "còn phí?" -> keeps TTHC-HT-01; after reset -> asks WHICH_PROCEDURE without sticking to TTHC-HT-01
  const tWarm1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký khai sinh cần giấy tờ gì?');
  const tWarm2 = advanceContextOnUserInput(tWarm1.nextFrame, 'Còn phí?');
  const pWarm = resolvePostDecisionPresentation(
    tWarm2,
    makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY)
  );
  assert(Boolean(pWarm.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** Miễn lệ phí (0đ)')), 'warm "còn phí?" puts TTHC-HT-01 fee first');

  const tAfterReset = advanceContextOnUserInput(resetChatContextFrame(), 'Còn phí?');
  const pAfterReset = resolvePostDecisionPresentation(tAfterReset, { abstained: true, needsClarification: true });
  assertEqual(pAfterReset.pendingQuestionSignal, 'WHICH_PROCEDURE', 'after reset "còn phí?" clarifies which procedure without sticking to old procedure');

  // 2) Q04 / Q11 missing documents ("Theo quy định" / omitted section 2) -> must say "chưa xác minh"
  const missingDocsBody =
    '1. TÓM TẮT THỦ TỤC:\nThủ tục đăng ký giám hộ.\n' +
    '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\nTheo quy định hiện hành.\n' +
    '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 03 ngày làm việc\n• Lệ phí: Chưa xác minh\n' +
    '4. NƠI TIẾP NHẬN & GIẢI QUYẾT:\nUBND Phường Rạch Giá';
  const tQ04 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký giám hộ cần giấy tờ gì?');
  const pQ04 = resolvePostDecisionPresentation(
    tQ04,
    makeGroundedReply('TTHC-HT-06', 'Thủ tục đăng ký giám hộ', missingDocsBody)
  );
  assert(Boolean(pQ04.displayTextOverride?.startsWith('**Thành phần hồ sơ (TTHC-HT-06):** chưa xác minh')), 'Q04/Q11 missing documents renders "chưa xác minh"');

  // 3) Q08 mixed-procedure query & mixed citations -> only keeps resolvedProcedureCode facts & sources
  const mixedBody =
    '1. TÓM TẮT THỦ TỤC:\nĐăng ký khai sinh.\n' +
    '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\nGiấy chứng sinh bản chính (TTHC-HT-01).\n' +
    '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: Trong ngày\n• Lệ phí: Miễn lệ phí (TTHC-HT-01)\n• TTHC-CT-01 phí 2.000đ/trang';
  const mixedReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', mixedBody);
  mixedReply.citations.push({
    chunkCode: 'TTHC-CT-01_C2',
    procedureCode: 'TTHC-CT-01',
    procedureName: 'Chứng thực bản sao',
    title: 'Chứng thực bản sao — Lệ phí',
    legalReference: 'TT 226/2016/TT-BTC',
    content: 'Phí sao y.',
    relevanceScore: 0.62,
  });
  const tQ08 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?');
  const pQ08 = resolvePostDecisionPresentation(tQ08, mixedReply);
  assert(Boolean(pQ08.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** Miễn lệ phí (0đ)')), 'Q08 keeps only resolved procedure fee');
  assert(!pQ08.displayTextOverride?.includes('TTHC-CT-01_C2'), 'Q08 excludes citations from second procedure');
  assert(!pQ08.displayTextOverride?.includes('2.000đ/trang'), 'Q08 strips bullet from second procedure');
});

test('FIX-01: rejects unverified 999.000 đồng, missing chunkCode, wrong-ward source, empty mixed-bullet strip, and non-UBND agency claims', () => {
  // 1) Fake 999.000 đồng in prose while citation only has overview text -> must NOT promote 999.000 đồng
  const fakeFeeReply = {
    ...makeGroundedReply(
      'TTHC-HT-01',
      'Đăng ký khai sinh',
      '1. TÓM TẮT:\nThủ tục.\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 999.000 đồng\n4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá'
    ),
    citations: [
      {
        chunkCode: 'TTHC-HT-01_OVERVIEW',
        procedureCode: 'TTHC-HT-01',
        procedureName: 'Đăng ký khai sinh',
        title: 'Đăng ký khai sinh — Giới thiệu chung',
        legalReference: 'Luật Hộ tịch',
        content: 'Thủ tục hành chính thực hiện tại UBND cấp xã.',
        relevanceScore: 0.89,
      },
    ],
  };
  const tFakeFee = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh mất bao nhiêu tiền?');
  const pFakeFee = resolvePostDecisionPresentation(tFakeFee, { ...fakeFeeReply, activeWardCode: 'WARD-AG-01' });
  assertEqual(pFakeFee.factLeadApplied, true, 'fake fee enters verified lead path');
  assert(Boolean(pFakeFee.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')), 'fake 999.000 đồng must render "chưa xác minh"');
  assert(!pFakeFee.displayTextOverride?.includes('999.000 đồng'), 'displayTextOverride drops unverified 999.000 đồng');

  // 2) Missing chunkCode in citation without display.verifiedFacts -> refuses unverified value
  const noChunkReply = {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY),
    citations: [
      {
        procedureCode: 'TTHC-HT-01',
        procedureName: 'Đăng ký khai sinh',
        title: 'Lệ phí',
        legalReference: 'Luật Hộ tịch',
        content: 'Lệ phí: 500.000đ',
        relevanceScore: 0.9,
      },
    ],
  };
  const pNoChunk = resolvePostDecisionPresentation(tFakeFee, noChunkReply);
  assert(Boolean(pNoChunk.displayTextOverride?.includes('chưa xác minh')), 'citation without chunkCode cannot verify fee lead');

  // 3) Mixed-procedure bullet stripping returns '' when all lines belong to another procedure (never leaks raw text)
  const onlyOtherProc = '- Thủ tục TTHC-CT-01 cần mang bản chính (TTHC-CT-01)\n• Lệ phí TTHC-CT-02 10.000đ';
  assertEqual(stripMixedProcedureBullets(onlyOtherProc, 'TTHC-HT-01'), '', 'mixed-procedure strip returns empty instead of raw mixed text');

  // 4) Wrong wardCode on citation while UI is WARD-AG-01 -> cannot trust source for location/fee
  const wrongWardReply = {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY),
    citations: [
      {
        chunkCode: 'TTHC-HT-01_C9',
        procedureCode: 'TTHC-HT-01',
        procedureName: 'Đăng ký khai sinh',
        title: 'Đăng ký khai sinh — Nơi nộp',
        legalReference: 'VBHN 401',
        wardCode: 'WARD-OTHER-99',
        content: 'Lệ phí: Miễn lệ phí (0đ)\nNơi tiếp nhận: UBND Phường Khác',
        relevanceScore: 0.88,
      },
    ],
    activeWardCode: 'WARD-AG-01',
  };
  const pWrongWard = resolvePostDecisionPresentation(tFakeFee, wrongWardReply);
  assert(Boolean(pWrongWard.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')), 'wrong-ward citation renders chưa xác minh');

  // 5) Non-UBND procedure (TTHC-CR-03 Công an xã) while UI ward is UBND -> must NEVER assert UBND receives it
  const congAnReply = makeGroundedReply(
    'TTHC-CR-03',
    'Đăng ký tạm trú',
    '1. TÓM TẮT:\nĐăng ký tạm trú.\n4. NƠI TIẾP NHẬN & GIẢI QUYẾT:\nUBND / TTPVHCC Phường Rạch Giá\n5. CĂN CỨ:\nLuật Cư trú.'
  );
  congAnReply.citations[0].content = 'Cơ quan tiếp nhận: Công an cấp xã hoặc Cổng DVC Bộ Công an.';
  const tCongAn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký tạm trú nộp ở đâu?');
  const pCongAnFallback = resolvePostDecisionPresentation(tCongAn, { ...congAnReply, activeWardCode: 'WARD-AG-01' });
  assert(Boolean(pCongAnFallback.displayTextOverride?.includes('chưa xác minh')), 'conflicting UBND prose vs Công an citation becomes chưa xác minh');
  assert(!pCongAnFallback.displayTextOverride?.startsWith('**Nơi tiếp nhận & giải quyết (TTHC-CR-03):** UBND'), 'does not falsely claim UBND receives TTHC-CR-03');

  const pCongAnStructured = resolvePostDecisionPresentation(tCongAn, {
    ...congAnReply,
    activeWardCode: 'WARD-AG-01',
    display: {
      ...congAnReply.display,
      verifiedFacts: {
        LOCATION: {
          value: 'Công an cấp xã hoặc Cổng DVC Bộ Công an',
          sourceCode: 'TTHC-CR-03_C4',
          sourceTitle: 'Cơ quan thực hiện',
          verified: true,
          procedureCode: 'TTHC-CR-03',
          wardScope: 'POLICE',
        },
      },
    },
  });
  assert(Boolean(pCongAnStructured.displayTextOverride?.startsWith('**Nơi tiếp nhận & giải quyết (TTHC-CR-03):** Công an cấp xã')), 'uses Công an cấp xã from structured verifiedFacts');
  const congAnMsg = buildBotChatMessage({
    id: 'fix01-congan',
    userQuestion: 'Đăng ký tạm trú nộp ở đâu?',
    resp: congAnReply,
    wardName: 'Phường Rạch Giá',
    phoneNumber: '0297',
    timestamp: '10:00',
    postDecisionPresentation: pCongAnStructured,
  });
  assertEqual(congAnMsg.text, pCongAnStructured.displayTextOverride, 'Display = TTS = Copy canonical parity on FIX-01');

  // Numbered unverified ground lines (e.g., "3. Lệ phí: 999.000 đồng") must NEVER leak in body
  const numberedLeakReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', '3. Lệ phí: 999.000 đồng');
  numberedLeakReply.citations[0].content = 'Giới thiệu chung thủ tục hành chính cấp xã.';
  const pNumberedLeak = resolvePostDecisionPresentation(tFakeFee, numberedLeakReply);
  assert(Boolean(pNumberedLeak.displayTextOverride?.includes('chưa xác minh')), 'numbered unverified line triggers chưa xác minh');
  assert(!pNumberedLeak.displayTextOverride?.includes('999.000 đồng'), 'numbered unverified 999.000 đồng is redacted from body');
});

test('R2-01: blocks 4 citation-contradiction probes in BOTH lead and body, rejects bare PROVINCIAL & missing procCode', () => {
  // Probe 1: FEE 1999 đồng vs 999 đồng
  const tFeeProbe = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh lệ phí hết bao nhiêu?');
  const p1 = resolvePostDecisionPresentation(tFeeProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 999 đồng'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'HT01_F1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Lệ phí', content: 'Lệ phí: 1999 đồng' }],
  });
  assert(Boolean(p1.displayTextOverride?.includes('1999 đồng')), 'Probe 1 uses exact citation 1999 đồng');
  assert(!/(?<!\d)999\s*đồng/i.test(p1.displayTextOverride || ''), 'Probe 1 strips wrong 999 đồng from lead AND body/TTS/copy');

  // Probe 2: TIME 3 ngày vs 3 tháng
  const tTimeProbe = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh mất bao lâu?');
  const p2 = resolvePostDecisionPresentation(tTimeProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thời hạn giải quyết: 3 tháng'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'HT01_T1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Thời hạn', content: 'Thời hạn giải quyết: 3 ngày' }],
  });
  assert(Boolean(p2.displayTextOverride?.includes('3 ngày')), 'Probe 2 uses exact citation 3 ngày');
  assert(!p2.displayTextOverride?.includes('3 tháng'), 'Probe 2 strips wrong unit 3 tháng from lead AND body');

  // Probe 3: LOCATION Công an Phường Rạch Giá vs Công an Phường Long Xuyên
  const tLocProbe = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký tạm trú nộp ở đâu?');
  const p3 = resolvePostDecisionPresentation(tLocProbe, {
    ...makeGroundedReply('TTHC-CR-03', 'Đăng ký tạm trú', 'Nơi nộp: Công an Phường Long Xuyên'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'CR03_L1', procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú', title: 'Nơi tiếp nhận', content: 'Nơi tiếp nhận: Công an Phường Rạch Giá' }],
  });
  assert(Boolean(p3.displayTextOverride?.includes('Công an Phường Rạch Giá')), 'Probe 3 uses citation Công an Phường Rạch Giá');
  assert(!p3.displayTextOverride?.includes('Long Xuyên'), 'Probe 3 strips wrong locality Long Xuyên from lead AND body');

  // Probe 4: DOCUMENTS giấy khai sinh vs Hộ chiếu và giấy khai sinh
  const tDocProbe = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh cần giấy tờ gì?');
  const p4 = resolvePostDecisionPresentation(tDocProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thành phần hồ sơ: Hộ chiếu và giấy khai sinh'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'HT01_D1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Hồ sơ', content: 'Hồ sơ: giấy khai sinh' }],
  });
  assert(Boolean(p4.displayTextOverride?.includes('giấy khai sinh')), 'Probe 4 keeps giấy khai sinh');
  assert(!p4.displayTextOverride?.includes('Hộ chiếu'), 'Probe 4 strips invented Hộ chiếu from lead AND body');

  // Structured guardrails: bare PROVINCIAL, wrong province, missing procedureCode -> chưa xác minh; multi sourceCodes joined
  const pBareProv = resolvePostDecisionPresentation(tFeeProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 20.000đ'),
    activeWardCode: 'AG_P_RACHGIA',
    display: {
      verifiedFacts: {
        FEE: { value: '20.000đ', sourceCode: 'HT01_F2', verified: true, procedureCode: 'TTHC-HT-01', wardScope: 'PROVINCIAL' },
      },
    },
  });
  assert(Boolean(pBareProv.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')), 'bare PROVINCIAL must be rejected');

  const pMissingProc = resolvePostDecisionPresentation(tFeeProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 20.000đ'),
    activeWardCode: 'AG_P_RACHGIA',
    display: {
      verifiedFacts: {
        FEE: { value: '20.000đ', sourceCode: 'HT01_F2', verified: true, wardScope: 'AG_P_RACHGIA' },
      },
    },
  });
  assert(Boolean(pMissingProc.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')), 'missing procedureCode must be rejected');

  const pMultiDocs = resolvePostDecisionPresentation(tDocProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thành phần hồ sơ:\n- Tờ khai\n- Giấy chứng sinh'),
    activeWardCode: 'AG_P_RACHGIA',
    display: {
      verifiedFacts: {
        DOCUMENTS: {
          value: 'Tờ khai; Giấy chứng sinh',
          sourceCode: 'DOC_1; DOC_2',
          sourceCodes: ['DOC_1', 'DOC_2'],
          sourceTitle: 'Hồ sơ',
          verified: true,
          procedureCode: 'TTHC-HT-01',
          wardScope: 'PROVINCIAL:AG',
        },
      },
    },
  });
  assert(Boolean(pMultiDocs.displayTextOverride?.includes('[DOC_1]; [DOC_2]')), 'joins multiple sourceCodes cleanly for provincial AG scope');

  // Extra R2-01 cases: wrong province PROVINCIAL:HCM vs AG_P_RACHGIA, conditional time ("khi cần xác minh"),
  // channel-dependent fees, AUTHORITY-only chunk rejected for LOCATION, and 2 independent legacy doc chunks
  const pWrongProv = resolvePostDecisionPresentation(tFeeProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 20.000đ'),
    activeWardCode: 'AG_P_RACHGIA',
    display: {
      verifiedFacts: {
        FEE: { value: '20.000đ', sourceCode: 'HCM_F1', verified: true, procedureCode: 'TTHC-HT-01', wardScope: 'PROVINCIAL:HCM' },
      },
    },
  });
  assert(Boolean(pWrongProv.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')), 'wrong province PROVINCIAL:HCM is rejected on AG_P_RACHGIA');

  const pCondTime = resolvePostDecisionPresentation(tTimeProbe, {
    ...makeGroundedReply('TTHC-HT-04', 'Đăng ký lại khai sinh', 'Thời hạn giải quyết: 05 ngày làm việc'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'HT04_T1', procedureCode: 'TTHC-HT-04', procedureName: 'Đăng ký lại', title: 'Thời hạn', content: 'Thời hạn giải quyết: 05 ngày làm việc (tối đa 25 ngày khi cần xác minh)' }],
  });
  assert(Boolean(pCondTime.displayTextOverride?.includes('khi cần xác minh')), 'preserves conditional time "khi cần xác minh" from citation');

  const pChannelFee = resolvePostDecisionPresentation(tFeeProbe, {
    ...makeGroundedReply('TTHC-CT-01', 'Chứng thực', 'Lệ phí: 2.000đ'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'CT01_F1', procedureCode: 'TTHC-CT-01', procedureName: 'Chứng thực', title: 'Lệ phí', content: 'Lệ phí: 2.000đ/trang trực tiếp / miễn lệ phí trực tuyến' }],
  });
  assert(Boolean(pChannelFee.displayTextOverride?.includes('trực tuyến')), 'preserves channel-dependent fee condition from citation');

  const pAuthorityOnly = resolvePostDecisionPresentation(tLocProbe, {
    ...makeGroundedReply('TTHC-DC-02', 'Cấp GCN lần đầu', 'Nơi tiếp nhận: UBND Phường Rạch Giá'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [{ chunkCode: 'DC02_AUTH', chunkType: 'AUTHORITY', procedureCode: 'TTHC-DC-02', procedureName: 'Cấp GCN', title: 'Thẩm quyền', content: 'Thẩm quyền quyết định: Chủ tịch UBND cấp xã có thẩm quyền quyết định' }],
  });
  assert(Boolean(pAuthorityOnly.displayTextOverride?.startsWith('**Nơi tiếp nhận & giải quyết (TTHC-DC-02):** chưa xác minh')), 'AUTHORITY-only chunk without receiving cue renders chưa xác minh');

  const pTwoLegacyDocs = resolvePostDecisionPresentation(tDocProbe, {
    ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thành phần hồ sơ: Tờ khai và Giấy chứng sinh'),
    activeWardCode: 'AG_P_RACHGIA',
    citations: [
      { chunkCode: 'HT01_D1', chunkType: 'REQUIRED_DOCUMENTS', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Tờ khai', content: 'Hồ sơ: Tờ khai đăng ký khai sinh' },
      { chunkCode: 'HT01_D2', chunkType: 'COMPONENTS', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Giấy chứng sinh', content: 'Hồ sơ: Bản chính Giấy chứng sinh' },
    ],
  });
  assert(Boolean(pTwoLegacyDocs.displayTextOverride?.includes('[HT01_D1]') && pTwoLegacyDocs.displayTextOverride?.includes('[HT01_D2]')), '2 independent legacy document chunks both cited');
});

test('VERIFY02 Regression: DOCUMENTS/FEE/TIME/LOCATION preserve verified opening, closing ("thành phần hồ sơ"), and LEGAL_DISCLAIMER exactly once without fabricating missing framing', () => {
  const DISCLAIMER =
    '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';
  const O1 = 'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.';
  const C1 = 'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.';
  const CTRL_OPEN = 'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.';
  const CTRL_CLOSE = 'Nếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ.';
  const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1;

  // 1) DOCUMENTS with O1 + C1 ("thành phần hồ sơ") + LEGAL_DISCLAIMER ("hồ sơ"), verified via structured verifiedFacts
  const docPrompt = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Thành phần hồ sơ khi đi làm thủ tục đăng ký kết hôn gồm những giấy tờ nào?'
  );
  const docFramedBody = `${O1}\n\n${SAMPLE_BODY}\n• Giấy tờ giả mạo: Hộ chiếu ngoại giao\n\n${C1}\n\n${DISCLAIMER}`;
  const docReply = makeGroundedReply('TTHC-HT-02', 'Đăng ký kết hôn', docFramedBody);
  docReply.display = {
    ...docReply.display,
    verifiedFacts: {
      DOCUMENTS: {
        value: 'Tờ khai theo mẫu và CCCD',
        sourceCode: 'TTHC-HT-02_C1',
        sourceTitle: 'Hồ sơ',
        verified: true,
        procedureCode: 'TTHC-HT-02',
        wardScope: 'AG_P_RACHGIA',
      },
    },
  } as typeof docReply.display & { verifiedFacts: Record<string, unknown> };
  const docPres = resolvePostDecisionPresentation(docPrompt, docReply);
  const docOut = docPres.displayTextOverride || '';
  assert(docOut.startsWith('**Thành phần hồ sơ (TTHC-HT-02):** Tờ khai theo mẫu và CCCD'), 'DOCUMENTS leadBlock stays first');
  assertEqual(countOccurrences(docOut, O1), 1, 'O1 opening kept exactly once on DOCUMENTS');
  assertEqual(countOccurrences(docOut, C1), 1, 'C1 closing containing "thành phần hồ sơ" kept exactly once on DOCUMENTS');
  assertEqual(countOccurrences(docOut, DISCLAIMER), 1, 'LEGAL_DISCLAIMER kept exactly once on DOCUMENTS');
  assert(!docOut.includes('Hộ chiếu ngoại giao'), 'contradicting doc line inside factualBody is still sanitized');

  const docMsg = buildBotChatMessage({
    id: 'reg-doc-1',
    userQuestion: 'Thành phần hồ sơ?',
    resp: docReply as never,
    wardName: 'Phường Rạch Giá',
    phoneNumber: '0297123456',
    timestamp: '2026-12-15T00:00:00Z',
    postDecisionPresentation: docPres,
  });
  assertEqual(docMsg.text, docOut, 'Web canonical text for Display/TTS/Copy matches exact preserved output');
  assertEqual(docMsg.ragData?.citations?.length, 1, 'Citations stay preserved');

  // 2) DOCUMENTS unverified ("chưa xác minh") with default CTRL_OPEN + CTRL_CLOSE ("hồ sơ") + LEGAL_DISCLAIMER
  const docUnverifiedBody = `${CTRL_OPEN}\n\n${SAMPLE_BODY}\n\n${CTRL_CLOSE}\n\n${DISCLAIMER}`;
  const docUnverifiedReply = makeGroundedReply('TTHC-HT-06', 'Đăng ký giám hộ', docUnverifiedBody);
  docUnverifiedReply.citations = [
    { chunkCode: 'TTHC-HT-06_OV', procedureCode: 'TTHC-HT-06', procedureName: 'Giám hộ', title: 'Tổng quan', legalReference: 'Luật Hộ tịch', content: 'Thủ tục tại UBND.', relevanceScore: 0.9 },
  ];
  const docUnverifiedOut = resolvePostDecisionPresentation(docPrompt, docUnverifiedReply).displayTextOverride || '';
  assert(docUnverifiedOut.startsWith('**Thành phần hồ sơ (TTHC-HT-06):** chưa xác minh'), 'unverified DOCUMENTS renders chưa xác minh');
  assertEqual(countOccurrences(docUnverifiedOut, CTRL_OPEN), 1, 'CTRL_OPEN preserved once even when chưa xác minh');
  assertEqual(countOccurrences(docUnverifiedOut, CTRL_CLOSE), 1, 'CTRL_CLOSE preserved once even when chưa xác minh');
  assertEqual(countOccurrences(docUnverifiedOut, DISCLAIMER), 1, 'LEGAL_DISCLAIMER preserved once even when chưa xác minh');

  // 3) FEE, TIME, LOCATION keep opening + C1 + LEGAL_DISCLAIMER exactly once
  for (const [q, code, prefix] of [
    ['Đăng ký khai sinh hết bao nhiêu tiền?', 'TTHC-HT-01', '**Lệ phí (TTHC-HT-01):**'],
    ['Làm khai sinh mất bao lâu?', 'TTHC-HT-01', '**Thời hạn giải quyết (TTHC-HT-01):**'],
    ['Đăng ký khai tử nộp ở đâu?', 'TTHC-HT-13', '**Nơi tiếp nhận & giải quyết (TTHC-HT-13):**'],
  ]) {
    const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), q);
    const body = `${O1}\n\n${SAMPLE_BODY}\n\n${C1}\n\n${DISCLAIMER}`;
    const res = resolvePostDecisionPresentation(turn, makeGroundedReply(code, 'Thủ tục', body));
    const out = res.displayTextOverride || '';
    assert(out.startsWith(prefix), `${q} leads with ${prefix}`);
    assertEqual(countOccurrences(out, O1), 1, `${q} keeps O1 once`);
    assertEqual(countOccurrences(out, C1), 1, `${q} keeps C1 once`);
    assertEqual(countOccurrences(out, DISCLAIMER), 1, `${q} keeps DISCLAIMER once`);
  }

  // 4) Payload WITHOUT disclaimer or framing MUST NOT fabricate DISCLAIMER or framing
  const plainOut = resolvePostDecisionPresentation(
    docPrompt,
    makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY)
  ).displayTextOverride || '';
  assertEqual(countOccurrences(plainOut, DISCLAIMER), 0, 'does not inject LEGAL_DISCLAIMER into payload that lacked it');
  assertEqual(countOccurrences(plainOut, O1), 0, 'does not inject O1 into payload that lacked it');

  // 5) Mutated/spoofed disclaimer with fake fee MUST NOT be exempted from sanitization
  const feeTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?');
  const spoofedDisclaimer = '*Lưu ý: Lệ phí phải nộp là 999.000đ tại Bộ phận Một cửa.*';
  const spoofReply = makeGroundedReply(
    'TTHC-HT-01',
    'Đăng ký khai sinh',
    `${O1}\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn lệ phí (0đ)\n\n${spoofedDisclaimer}`
  );
  const spoofOut = resolvePostDecisionPresentation(feeTurn, spoofReply).displayTextOverride || '';
  assert(!spoofOut.includes('999.000đ'), 'spoofed disclaimer containing unverified fee 999.000đ is still stripped');
  assertEqual(countOccurrences(spoofOut, O1), 1, 'legitimate O1 still preserved');

  // 6) Safety & scenario override guards remain intact
  const deniedOut = resolvePostDecisionPresentation(docPrompt, {
    ...docReply,
    answer: 'Chỉ dành cho cán bộ.',
    abstained: true,
    display: { rawDecision: 'ABSTAIN', permissionDenied: true },
  });
  assertEqual(Boolean(deniedOut.factLeadApplied), false, 'permissionDenied still suppresses factLead');
  assertEqual(deniedOut.displayTextOverride, undefined, 'permissionDenied leaves displayTextOverride undefined');
  const blockedOut = resolvePostDecisionPresentation(docPrompt, {
    ...docReply,
    answer: 'Yêu cầu bị từ chối.',
    abstained: true,
    display: { rawDecision: 'ABSTAIN', injectionBlocked: true },
  });
  assertEqual(Boolean(blockedOut.factLeadApplied), false, 'injectionBlocked still suppresses factLead');
  assertEqual(blockedOut.displayTextOverride, undefined, 'injectionBlocked leaves displayTextOverride undefined');
  const scenarioTurn = advanceContextOnUserInput(
    createEmptyChatContextFrame(),
    'Mình mất bản chính giấy khai sinh thì có cần làm lại không nhỉ?'
  );
  const scenarioOut = resolvePostDecisionPresentation(scenarioTurn, makeGroundedReply('TTHC-HT-04', 'Đăng ký lại', docFramedBody));
  assertEqual(scenarioOut.scenarioMatched, true, 'civil-status scenario override still takes precedence');
});

test('Local wording follows the requested field and keeps history, citations and the notice intact', () => {
  const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh mất bao lâu?');
  const notice = '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';
  const base = makeGroundedReply('TTHC-HT-01', 'Khai sinh', SAMPLE_BODY + '\n\n' + notice);
  const reply = {
    ...base,
    display: {
      ...base.display,
      renderMode: 'LEGACY',
      verifiedFacts: {
        TIME: { value: '03 ngày làm việc', verified: true, sourceCode: 'TTHC-HT-01_C1', procedureCode: 'TTHC-HT-01', sourceTitle: null, wardScope: null },
        FEE: { value: 'chưa xác minh', verified: false, sourceCode: null, procedureCode: 'TTHC-HT-01', sourceTitle: null, wardScope: null },
      },
    },
  };
  const presentation = resolvePostDecisionPresentation(turn, reply);
  const msg = buildBotChatMessage({
    id: 'local-wording',
    userQuestion: turn.outboundQuery,
    resp: reply,
    wardName: 'Rạch Giá',
    phoneNumber: '',
    timestamp: '12:00',
    postDecisionPresentation: presentation,
  });
  const visible = formatChatAnswerWithFraming(msg.text, msg.answerFraming);
  assertEqual(msg.text, presentation.displayTextOverride, 'keep the pre-wording answer for history');
  assertEqual(msg.ragData?.citations, reply.citations, 'same citation objects');
  assert(visible.startsWith('**Thời hạn giải quyết (TTHC-HT-01):** 03 ngày'), 'requested field stays first');
  assert(visible.includes('Mình gửi bạn thông tin đã đối chiếu nhé.'), 'use friendly opening for the verified field');
  assert(visible.includes('Bạn muốn xem thêm cách tính thời hạn'), 'closing stays on time');
  assert(visible.includes('[TTHC-HT-01_C1]'), 'keep source reference');
  assert(visible.endsWith(notice), 'preserve the legal notice at the end');
  assertEqual(visible.split(notice).length, 2, 'keep exactly one legal notice');
  const unverified = resolvePostDecisionPresentation(turn, {
    ...reply,
    display: {
      ...reply.display,
      verifiedFacts: { TIME: { value: 'chưa xác minh', verified: false } },
    },
  });
  assertEqual(unverified.answerFraming?.opening, 'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.', 'use cautious wording for an unverified field');

  for (const blockedReply of [
    { ...reply, hitlQueued: true },
    { ...reply, citations: [] },
    { ...reply, display: { ...reply.display, fallbackUsed: true } },
    { ...reply, display: { ...reply.display, renderMode: 'LLM_PRESET' } },
    { ...reply, display: { ...reply.display, permissionDenied: true } },
    { ...reply, display: { ...reply.display, showCitations: false } },
    { ...reply, citations: [{ ...reply.citations[0], procedureCode: 'TTHC-HT-02' }] },
  ]) {
    assertEqual(resolvePostDecisionPresentation(turn, blockedReply).answerFraming, undefined, 'skip ineligible wording');
  }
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
  console.log(`\nverifiedFactLead.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
