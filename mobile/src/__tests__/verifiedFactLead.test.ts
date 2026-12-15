import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  formatChatAnswerWithFraming,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
} from '../core/chatContextFrame';
import { stripMixedProcedureBullets } from '../core/verifiedFactLead';

function makeGroundedReply(code: string, name: string, body: string) {
  return {
    answer: body,
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: code,
    citations: [
      {
        chunkCode: `${code}_C1`,
        procedureCode: code,
        procedureName: name,
        title: `${name} — Căn cứ`,
        legalReference: 'Văn bản hiện hành',
        content:
          'Thành phần hồ sơ: - Tờ khai mẫu và CCCD\n' +
          'Thời hạn giải quyết: 03 ngày làm việc\n' +
          'Lệ phí: Miễn lệ phí (0đ)\n' +
          'Nơi tiếp nhận: UBND Phường Rạch Giá',
      },
    ],
    display: {
      rawDecision: 'ANSWER',
      displayText: body,
      showProcedureMenu: false,
      verifiedProcedureCode: code,
    },
  };
}

const SAMPLE_BODY =
  '1. TÓM TẮT THỦ TỤC:\nHướng dẫn chuẩn.\n' +
  '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\n- Tờ khai mẫu và CCCD\n' +
  '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 03 ngày làm việc\n• Lệ phí: Miễn lệ phí (0đ)\n' +
  '4. NƠI TIẾP NHẬN & GIẢI QUYẾT:\nUBND Phường Rạch Giá\n' +
  '5. CĂN CỨ PHÁP LÝ & LƯU Ý QUAN TRỌNG:\nTheo quy định.';

it('adds local wording to an ordinary cited answer and keeps the original response for history', () => {
  const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký khai sinh cần giấy tờ gì?');
  const base = makeGroundedReply('TTHC-HT-01', 'Khai sinh', SAMPLE_BODY);
  const legacy = { ...base, display: { ...base.display, renderMode: 'LEGACY' } };
  const presentation = resolvePostDecisionPresentation(turn, legacy);
  const text = formatChatAnswerWithFraming(presentation.displayTextOverride ?? legacy.answer, presentation.answerFraming);
  expect(text).toMatch(/^\*\*Thành phần hồ sơ/);
  expect(text).toContain('Mình gửi bạn thông tin đã đối chiếu nhé.');
  expect(text).toContain('Bạn cần mình hướng dẫn thêm cách chuẩn bị giấy tờ nào không?');
  expect(text).not.toContain('Lưu ý: Thông tin hướng dẫn trên');
  expect(legacy.answer).toBe(SAMPLE_BODY);
  const noSources = resolvePostDecisionPresentation(turn, { ...legacy, citations: [] });
  expect(noSources.answerFraming).toBeUndefined();
});

describe('M2-03 Verified Facts Lead (Mobile)', () => {
  it('places requested fact first across 8 unified queries (FEE, TIME, DOCUMENTS, LOCATION)', () => {
    const cases: Array<[string, string, string, string]> = [
      ['Đăng ký khai sinh hết bao nhiêu tiền?', 'TTHC-HT-01', '**Lệ phí (TTHC-HT-01):**', 'Miễn lệ phí (0đ)'],
      ['Chứng thực sao y bản chính có mất phí không?', 'TTHC-CT-01', '**Lệ phí (TTHC-CT-01):**', 'Miễn lệ phí (0đ)'],
      ['Làm khai sinh mất bao lâu?', 'TTHC-HT-01', '**Thời hạn giải quyết (TTHC-HT-01):**', '03 ngày làm việc'],
      ['Đăng ký kết hôn mấy ngày có kết quả?', 'TTHC-HT-02', '**Thời hạn giải quyết (TTHC-HT-02):**', '03 ngày làm việc'],
      ['Thủ tục đăng ký khai sinh cần giấy tờ gì?', 'TTHC-HT-01', '**Thành phần hồ sơ (TTHC-HT-01):**', 'Tờ khai mẫu và CCCD'],
      ['Đăng ký thường trú CT01 chuẩn bị những gì?', 'TTHC-CR-01', '**Thành phần hồ sơ (TTHC-CR-01):**', 'Tờ khai mẫu và CCCD'],
      ['Đăng ký khai tử nộp ở đâu?', 'TTHC-HT-13', '**Nơi tiếp nhận & giải quyết (TTHC-HT-13):**', 'UBND Phường Rạch Giá'],
      ['Chứng thực sao y bản chính làm ở đâu?', 'TTHC-CT-01', '**Nơi tiếp nhận & giải quyết (TTHC-CT-01):**', 'UBND Phường Rạch Giá'],
    ];

    for (const [q, code, prefix, val] of cases) {
      const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), q);
      const pres = resolvePostDecisionPresentation(turn, makeGroundedReply(code, 'Thủ tục', SAMPLE_BODY));
      expect(pres.factLeadApplied).toBe(true);
      expect(pres.displayTextOverride?.startsWith(`${prefix} ${val}`)).toBe(true);
      expect(pres.displayTextOverride).toContain(`[${code}_C1]`);
    }
  });

  it('enforces missing field "chưa xác minh" (Q04/Q11), single-procedure filter (Q08), and post-reset guard', () => {
    const missingBody = '2. THÀNH PHẦN HỒ SƠ CẦN CHUẨN BỊ:\nTheo quy định.\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 0đ';
    const pMissing = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Thủ tục đăng ký giám hộ cần giấy tờ gì?'),
      makeGroundedReply('TTHC-HT-06', 'Đăng ký giám hộ', missingBody)
    );
    expect(pMissing.displayTextOverride?.startsWith('**Thành phần hồ sơ (TTHC-HT-06):** chưa xác minh')).toBe(true);

    const mixedReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', '• Lệ phí: 0đ (TTHC-HT-01)\n• TTHC-CT-01 phí 2.000đ');
    mixedReply.citations.push({
      chunkCode: 'TTHC-CT-01_C2',
      procedureCode: 'TTHC-CT-01',
      procedureName: 'Chứng thực',
      title: 'Chứng thực',
      legalReference: 'TT 226',
      content: 'Phí sao y.',
    });
    const pMixed = resolvePostDecisionPresentation(
      advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh mất bao nhiêu tiền?'),
      mixedReply
    );
    expect(pMixed.displayTextOverride).not.toContain('TTHC-CT-01_C2');
    expect(pMixed.displayTextOverride).not.toContain('2.000đ');

    const tReset = advanceContextOnUserInput(resetChatContextFrame(), 'Còn phí?');
    const pReset = resolvePostDecisionPresentation(tReset, { abstained: true, needsClarification: true });
    expect(pReset.pendingQuestionSignal).toBe('WHICH_PROCEDURE');
  });

  it('FIX-01: rejects unverified 999.000 đồng, missing chunkCode, wrong-ward source, empty mixed-bullet strip, and non-UBND agency claims', () => {
    const tFee = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?');
    const fakeFeeReply = makeGroundedReply(
      'TTHC-HT-01',
      'Đăng ký khai sinh',
      '• Lệ phí: 999.000 đồng'
    );
    fakeFeeReply.citations[0].content = 'Thủ tục hành chính cấp xã.';
    const pFake = resolvePostDecisionPresentation(tFee, { ...fakeFeeReply, activeWardCode: 'WARD-AG-01' });
    expect(pFake.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')).toBe(true);
    expect(pFake.displayTextOverride).not.toContain('999.000 đồng');

    const noChunkReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY);
    delete (noChunkReply.citations[0] as any).chunkCode;
    const pNoChunk = resolvePostDecisionPresentation(tFee, noChunkReply);
    expect(pNoChunk.displayTextOverride).toContain('chưa xác minh');

    expect(stripMixedProcedureBullets('- Thủ tục TTHC-CT-01 phí 2.000đ', 'TTHC-HT-01')).toBe('');

    const wrongWardReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', SAMPLE_BODY);
    (wrongWardReply.citations[0] as any).wardCode = 'WARD-OTHER';
    const pWrongWard = resolvePostDecisionPresentation(tFee, { ...wrongWardReply, activeWardCode: 'WARD-AG-01' });
    expect(pWrongWard.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')).toBe(true);

    const congAnReply = makeGroundedReply(
      'TTHC-CR-03',
      'Đăng ký tạm trú',
      '4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá'
    );
    congAnReply.citations[0].content = 'Cơ quan tiếp nhận: Công an cấp xã hoặc VNeID.';
    const tCongAn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký tạm trú nộp ở đâu?');
    const pCongAnFallback = resolvePostDecisionPresentation(tCongAn, { ...congAnReply, activeWardCode: 'WARD-AG-01' });
    expect(pCongAnFallback.displayTextOverride).toContain('chưa xác minh');
    expect(pCongAnFallback.displayTextOverride?.startsWith('**Nơi tiếp nhận & giải quyết (TTHC-CR-03):** UBND')).toBe(false);

    const pCongAnStructured = resolvePostDecisionPresentation(tCongAn, {
      ...congAnReply,
      activeWardCode: 'WARD-AG-01',
      display: {
        ...congAnReply.display,
        verifiedFacts: {
          LOCATION: {
            value: 'Công an cấp xã hoặc VNeID',
            sourceCode: 'TTHC-CR-03_C4',
            sourceTitle: 'Cơ quan thực hiện',
            verified: true,
            procedureCode: 'TTHC-CR-03',
            wardScope: 'POLICE',
          },
        },
      },
    });
    expect(pCongAnStructured.displayTextOverride).toContain('Công an cấp xã');

    // Numbered unverified ground lines (e.g., "3. Lệ phí: 999.000 đồng") must NEVER leak in body
    const numberedLeakReply = makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', '3. Lệ phí: 999.000 đồng');
    numberedLeakReply.citations[0].content = 'Giới thiệu chung thủ tục hành chính cấp xã.';
    const pNumberedLeak = resolvePostDecisionPresentation(tFee, numberedLeakReply);
    expect(pNumberedLeak.displayTextOverride).toContain('chưa xác minh');
    expect(pNumberedLeak.displayTextOverride).not.toContain('999.000 đồng');

    // R2-01 4 citation-contradiction probes
    const p1 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?'), {
      ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 999 đồng'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [{ chunkCode: 'HT01_F1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Lệ phí', content: 'Lệ phí: 1999 đồng' }],
    });
    expect(p1.displayTextOverride).toContain('1999 đồng');
    expect(p1.displayTextOverride).not.toMatch(/(?<!\d)999\s*đồng/i);

    const p2 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh mất bao lâu?'), {
      ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thời hạn giải quyết: 3 tháng'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [{ chunkCode: 'HT01_T1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Thời hạn', content: 'Thời hạn giải quyết: 3 ngày' }],
    });
    expect(p2.displayTextOverride).toContain('3 ngày');
    expect(p2.displayTextOverride).not.toContain('3 tháng');

    const p3 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký tạm trú nộp ở đâu?'), {
      ...makeGroundedReply('TTHC-CR-03', 'Đăng ký tạm trú', 'Nơi nộp: Công an Phường Long Xuyên'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [{ chunkCode: 'CR03_L1', procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú', title: 'Nơi tiếp nhận', content: 'Nơi tiếp nhận: Công an Phường Rạch Giá' }],
    });
    expect(p3.displayTextOverride).toContain('Công an Phường Rạch Giá');
    expect(p3.displayTextOverride).not.toContain('Long Xuyên');

    const p4 = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh cần giấy tờ gì?'), {
      ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thành phần hồ sơ: Hộ chiếu và giấy khai sinh'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [{ chunkCode: 'HT01_D1', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Hồ sơ', content: 'Hồ sơ: giấy khai sinh' }],
    });
    expect(p4.displayTextOverride).toContain('giấy khai sinh');
    expect(p4.displayTextOverride).not.toContain('Hộ chiếu');

    // Extra R2-01 checks: wrong province, conditional time, channel fee, AUTHORITY-only vs LOCATION, 2 legacy doc chunks
    const tFeeProv = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?');
    const pWrongProv = resolvePostDecisionPresentation(tFeeProv, {
      ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Lệ phí: 20.000đ'),
      activeWardCode: 'AG_P_RACHGIA',
      display: {
        verifiedFacts: {
          FEE: { value: '20.000đ', sourceCode: 'HCM_F1', verified: true, procedureCode: 'TTHC-HT-01', wardScope: 'PROVINCIAL:HCM' },
        },
      },
    });
    expect(pWrongProv.displayTextOverride?.startsWith('**Lệ phí (TTHC-HT-01):** chưa xác minh')).toBe(true);

    const pCondTime = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký lại khai sinh mất bao lâu?'), {
      ...makeGroundedReply('TTHC-HT-04', 'Đăng ký lại khai sinh', 'Thời hạn giải quyết: 05 ngày làm việc'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [{ chunkCode: 'HT04_T1', procedureCode: 'TTHC-HT-04', procedureName: 'Đăng ký lại', title: 'Thời hạn', content: 'Thời hạn giải quyết: 05 ngày làm việc (tối đa 25 ngày khi cần xác minh)' }],
    });
    expect(pCondTime.displayTextOverride).toContain('khi cần xác minh');

    const pTwoLegacyDocs = resolvePostDecisionPresentation(advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh cần giấy tờ gì?'), {
      ...makeGroundedReply('TTHC-HT-01', 'Đăng ký khai sinh', 'Thành phần hồ sơ: Tờ khai và Giấy chứng sinh'),
      activeWardCode: 'AG_P_RACHGIA',
      citations: [
        { chunkCode: 'HT01_D1', chunkType: 'REQUIRED_DOCUMENTS', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Tờ khai', content: 'Hồ sơ: Tờ khai đăng ký khai sinh' },
        { chunkCode: 'HT01_D2', chunkType: 'COMPONENTS', procedureCode: 'TTHC-HT-01', procedureName: 'Đăng ký khai sinh', title: 'Giấy chứng sinh', content: 'Hồ sơ: Bản chính Giấy chứng sinh' },
      ],
    });
    expect(pTwoLegacyDocs.displayTextOverride).toContain('[HT01_D1]');
    expect(pTwoLegacyDocs.displayTextOverride).toContain('[HT01_D2]');
  });

  it('VERIFY02 Regression: DOCUMENTS/FEE/TIME/LOCATION preserve verified opening, closing ("thành phần hồ sơ"), and LEGAL_DISCLAIMER once without fabricating missing framing', () => {
    const DISCLAIMER =
      '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';
    const O1 = 'Mình đã đối chiếu thông tin thủ tục bạn cần hỏi theo dữ liệu hiện hành.';
    const C1 = 'Nếu bạn cần xem thêm thành phần hồ sơ hoặc mục liên quan, bạn cứ nhắn mình hỗ trợ tiếp nhé.';
    const CTRL_OPEN = 'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.';
    const CTRL_CLOSE = 'Nếu bạn muốn, tôi có thể hướng dẫn thêm về cách chuẩn bị hồ sơ.';
    const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1;

    // 1) DOCUMENTS verified with O1 + C1 ("thành phần hồ sơ") + LEGAL_DISCLAIMER ("hồ sơ")
    const docTurn = advanceContextOnUserInput(
      createEmptyChatContextFrame(),
      'Thành phần hồ sơ khi đi làm thủ tục đăng ký kết hôn gồm những giấy tờ nào?'
    );
    const docReply = {
      ...makeGroundedReply('TTHC-HT-02', 'Đăng ký kết hôn', `${O1}\n\n${SAMPLE_BODY}\n• Giấy tờ giả mạo: Hộ chiếu ngoại giao\n\n${C1}\n\n${DISCLAIMER}`),
      display: {
        rawDecision: 'ANSWER',
        renderMode: 'LLM_PRESET',
        showCitations: true,
        showProcedureMenu: false,
        verifiedProcedureCode: 'TTHC-HT-02',
        verifiedFacts: {
          DOCUMENTS: {
            value: 'Tờ khai mẫu và CCCD',
            sourceCode: 'TTHC-HT-02_C1',
            sourceTitle: 'Hồ sơ',
            verified: true,
            procedureCode: 'TTHC-HT-02',
            wardScope: 'AG_P_RACHGIA',
          },
        },
        displayText: `${O1}\n\n${SAMPLE_BODY}\n• Giấy tờ giả mạo: Hộ chiếu ngoại giao\n\n${C1}\n\n${DISCLAIMER}`,
      },
    };
    const docOut = resolvePostDecisionPresentation(docTurn, docReply).displayTextOverride || '';
    expect(docOut.startsWith('**Thành phần hồ sơ (TTHC-HT-02):** Tờ khai mẫu và CCCD')).toBe(true);
    expect(countOccurrences(docOut, O1)).toBe(1);
    expect(countOccurrences(docOut, C1)).toBe(1);
    expect(countOccurrences(docOut, DISCLAIMER)).toBe(1);
    expect(docOut).not.toContain('Hộ chiếu ngoại giao');

    // 2) DOCUMENTS unverified ("chưa xác minh") with CTRL_OPEN + CTRL_CLOSE ("hồ sơ") + DISCLAIMER
    const unverifiedReply = makeGroundedReply(
      'TTHC-HT-06',
      'Đăng ký giám hộ',
      `${CTRL_OPEN}\n\n${SAMPLE_BODY}\n\n${CTRL_CLOSE}\n\n${DISCLAIMER}`
    );
    unverifiedReply.citations = [
      { chunkCode: 'TTHC-HT-06_OV', procedureCode: 'TTHC-HT-06', procedureName: 'Giám hộ', title: 'Tổng quan', legalReference: 'Luật Hộ tịch', content: 'Thủ tục tại UBND.' },
    ];
    const unverifiedOut = resolvePostDecisionPresentation(docTurn, unverifiedReply).displayTextOverride || '';
    expect(unverifiedOut.startsWith('**Thành phần hồ sơ (TTHC-HT-06):** chưa xác minh')).toBe(true);
    expect(countOccurrences(unverifiedOut, CTRL_OPEN)).toBe(1);
    expect(countOccurrences(unverifiedOut, CTRL_CLOSE)).toBe(1);
    expect(countOccurrences(unverifiedOut, DISCLAIMER)).toBe(1);

    // 3) FEE, TIME, LOCATION keep opening + C1 + LEGAL_DISCLAIMER once
    for (const [q, code, prefix] of [
      ['Đăng ký khai sinh hết bao nhiêu tiền?', 'TTHC-HT-01', '**Lệ phí (TTHC-HT-01):**'],
      ['Làm khai sinh mất bao lâu?', 'TTHC-HT-01', '**Thời hạn giải quyết (TTHC-HT-01):**'],
      ['Đăng ký khai tử nộp ở đâu?', 'TTHC-HT-13', '**Nơi tiếp nhận & giải quyết (TTHC-HT-13):**'],
    ]) {
      const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), q);
      const out =
        resolvePostDecisionPresentation(turn, makeGroundedReply(code, 'Thủ tục', `${O1}\n\n${SAMPLE_BODY}\n\n${C1}\n\n${DISCLAIMER}`))
          .displayTextOverride || '';
      expect(out.startsWith(prefix)).toBe(true);
      expect(countOccurrences(out, O1)).toBe(1);
      expect(countOccurrences(out, C1)).toBe(1);
      expect(countOccurrences(out, DISCLAIMER)).toBe(1);
    }

    // 4) Payload WITHOUT disclaimer/framing must NOT fabricate disclaimer
    const plainOut = resolvePostDecisionPresentation(docTurn, makeGroundedReply('TTHC-HT-01', 'Khai sinh', SAMPLE_BODY)).displayTextOverride || '';
    expect(countOccurrences(plainOut, DISCLAIMER)).toBe(0);
    expect(countOccurrences(plainOut, O1)).toBe(0);

    // 5) Spoofed disclaimer containing wrong fee 999.000đ is still stripped
    const feeTurn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh hết bao nhiêu tiền?');
    const spoofOut =
      resolvePostDecisionPresentation(
        feeTurn,
        makeGroundedReply(
          'TTHC-HT-01',
          'Khai sinh',
          `${O1}\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: Miễn lệ phí (0đ)\n\n*Lưu ý: Lệ phí thực tế là 999.000đ tại Bộ phận Một cửa.*`
        )
      ).displayTextOverride || '';
    expect(spoofOut).not.toContain('999.000đ');
    expect(countOccurrences(spoofOut, O1)).toBe(1);

    // 6) Safety & scenario guards remain active
    const denied = resolvePostDecisionPresentation(docTurn, {
      ...docReply,
      answer: 'Chỉ dành cho cán bộ.',
      abstained: true,
      display: { rawDecision: 'ABSTAIN', permissionDenied: true },
    });
    expect(Boolean(denied.factLeadApplied)).toBe(false);
    expect(denied.displayTextOverride).toBeUndefined();
    const blocked = resolvePostDecisionPresentation(docTurn, {
      ...docReply,
      answer: 'Yêu cầu bị từ chối.',
      abstained: true,
      display: { rawDecision: 'ABSTAIN', injectionBlocked: true },
    });
    expect(Boolean(blocked.factLeadApplied)).toBe(false);
    expect(blocked.displayTextOverride).toBeUndefined();
  });
});
