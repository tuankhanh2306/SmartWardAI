import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resolvePostDecisionPresentation,
} from '../core/chatContextFrame';
import { sanitizeCitizenAnswerText } from '../core/legalKnowledgeBase';

describe('T01 Baseline Bug Reproduction (Mobile Direct Answers)', () => {
  it('reproduces newline collapse in sanitizeCitizenAnswerText (\\n\\n -> space)', () => {
    const formatted =
      '**Lệ phí (TTHC-HT-01):** Miễn lệ phí\n' +
      '• **Nguồn đối chiếu:** [C1]\n\n' +
      '1. TÓM TẮT:\nThủ tục đăng ký khai sinh.\n\n' +
      '2. THÀNH PHẦN HỒ SƠ:\nTờ khai và giấy chứng sinh.\n\n' +
      '*Lưu ý: Tham khảo.*';
    const sanitized = sanitizeCitizenAnswerText(formatted);
    // At baseline a073b4f, /\s{2,}/g collapses \n\n into a single space!
    expect(formatted).toContain('\n\n');
    expect(sanitized).not.toContain('\n\n');
  });

  it('reproduces verbose full-article output on follow-up fee query when factual body is 5 sections', () => {
    const turn1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh');
    const longBody =
      '1. TÓM TẮT THỦ TỤC:\nĐăng ký khai sinh tại UBND cấp xã cho trẻ em sinh ra trên địa bàn.\n\n' +
      '2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai đăng ký khai sinh theo mẫu.\n- Bản chính Giấy chứng sinh.\n- CCCD người đi đăng ký.\n- Giấy chứng nhận kết hôn của cha mẹ nếu có.\n\n' +
      '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn: Ngay trong ngày tiếp nhận hồ sơ hợp lệ.\n• Lệ phí: Miễn lệ phí khi đăng ký đúng hạn.\n\n' +
      '4. NƠI TIẾP NHẬN:\nBộ phận Tiếp nhận và Trả kết quả UBND cấp xã.\n\n' +
      '5. CĂN CỨ PHÁP LÝ:\nĐiều 15, Điều 16 Luật Hộ tịch 2014; Thông tư 04/2020/TT-BTP.\n\n' +
      '*Lưu ý: Thông tin hướng dẫn trên chỉ mang tính chất tham khảo, không thay thế quyết định chính thức của công chức tiếp nhận hồ sơ tại Bộ phận Một cửa.*';

    const reply = {
      answer: longBody,
      abstained: false,
      needsClarification: false,
      resolvedProcedureCode: 'TTHC-HT-01',
      citations: [
        {
          chunkCode: 'TTHC-HT-01_F1',
          procedureCode: 'TTHC-HT-01',
          title: 'Lệ phí khai sinh',
          content: 'Lệ phí: Miễn lệ phí khi đăng ký đúng hạn.',
        },
      ],
      display: {
        rawDecision: 'ANSWER' as const,
        verifiedProcedureCode: 'TTHC-HT-01',
        displayText: longBody,
      },
    };
    const turn2 = advanceContextOnUserInput(turn1.nextFrame, 'chi phí làm giấy bao nhiêu');
    const pres = resolvePostDecisionPresentation(turn2, reply);
    expect((pres.displayTextOverride || '').length).toBeGreaterThan(220);
  });

  it('reproduces CLARIFY with single candidate leaving displayTextOverride undefined (forces manual chip tap)', () => {
    const turn = advanceContextOnUserInput(createEmptyChatContextFrame(), 'phí khai sinh như thế nào ?');
    const clarifyReply = {
      answer: 'Hệ thống gợi ý các thủ tục gần nhất.',
      abstained: true,
      needsClarification: true,
      resolvedProcedureCode: undefined,
      citations: [],
      suggestions: ['Thủ tục đăng ký khai sinh'],
      display: {
        rawDecision: 'CLARIFY' as const,
        showProcedureMenu: true,
        displayText: 'Hệ thống gợi ý các thủ tục gần nhất.',
      },
    };
    const pres = resolvePostDecisionPresentation(turn, clarifyReply);
    expect(pres.displayTextOverride).toBeUndefined();
  });
});
