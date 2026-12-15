import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
} from '../core/chatContextFrame';
import { resolveDirectAnswer } from '../core/directAnswerResolver';
import { buildCompactChatAnswer } from '../core/compactChatAnswer';
import { sanitizeCitizenAnswerText } from '../core/legalKnowledgeBase';

describe('T07-T10 Anti-Regression Tests (Mobile Direct Answers)', () => {
  it('preserves \\n\\n paragraph breaks and bullets in sanitizeCitizenAnswerText while stripping raw markdown asterisks', () => {
    const formatted =
      '**Lệ phí (TTHC-HT-01):** Miễn lệ phí\n' +
      '• **Nguồn đối chiếu:** [C1]\n\n' +
      '1. TÓM TẮT:\nThủ tục đăng ký khai sinh.\n\n' +
      '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai và giấy chứng sinh.\n\n' +
      '*Lưu ý: Tham khảo.*';
    const sanitized = sanitizeCitizenAnswerText(formatted);
    expect(sanitized).toContain('\n\n');
    expect(sanitized).toContain('\n• Nguồn đối chiếu:');
    expect(sanitized).not.toContain('**');
    expect(sanitized).not.toContain('*Lưu ý');
  });

  it('produces concise <= 220-char summary on follow-up fee query when compact flag is ON and keeps default OFF legacy separately verifiable', () => {
    const turn1 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'Đăng ký khai sinh');
    const longBody =
      '1. TÓM TẮT THỦ TỤC:\nĐăng ký khai sinh tại UBND cấp xã cho trẻ em sinh ra trên địa bàn.\n\n' +
      '2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai đăng ký khai sinh theo mẫu.\n- Bản chính Giấy chứng sinh.\n- CCCD người đi đăng ký.\n- Giấy chứng nhận kết hôn của cha mẹ nếu có.\n\n' +
      '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn: Ngay trong ngày tiếp nhận hồ sơ hợp lệ.\n• Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).\n\n' +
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
          content: 'Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).',
        },
      ],
      display: {
        rawDecision: 'ANSWER' as const,
        verifiedProcedureCode: 'TTHC-HT-01',
        displayText: longBody,
      },
    };
    const turn2 = advanceContextOnUserInput(turn1.nextFrame, 'chi phí làm giấy bao nhiêu');
    const compactOn = buildCompactChatAnswer(
      resolveDirectAnswer(turn2, reply, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
      })
    );
    expect(compactOn.summary.length).toBeLessThanOrEqual(220);
    expect(compactOn.summary).toContain('miễn lệ phí');
    expect(compactOn.details).toContain('THÀNH PHẦN HỒ SƠ');

    const defaultOff = buildCompactChatAnswer(
      resolveDirectAnswer(turn2, reply, {
        flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
      })
    );
    expect(defaultOff.isCompactMode).toBe(false);
    expect(defaultOff.summary.length).toBeGreaterThan(220);
  });

  it('never re-asks procedure name on single-candidate CLARIFY for birth fee and blocks unapproved catalog fee', () => {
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

    for (const flags of [
      { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
      { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
      { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
    ]) {
      const resolved = resolveDirectAnswer(turn, clarifyReply, { flags });
      const compact = buildCompactChatAnswer(resolved);
      expect(compact.hideProcedureNameQuestion).toBe(true);
      expect(compact.clarifyHeader).toBeNull();
      expect(compact.summary).toContain('chưa xác minh được');
      expect(compact.summary).not.toContain('Miễn phí');
      expect(compact.ttsShortText).not.toContain('Miễn phí');
      expect(compact.ttsFullText).not.toContain('Miễn phí');
    }
  });
});
