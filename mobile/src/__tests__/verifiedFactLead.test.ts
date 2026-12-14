import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
} from '../core/chatContextFrame';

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
});
