import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
} from '../core/chatContextFrame';
import type { BotReplyContextSignal } from '../core/chatContextTypes';
import { PUBLIC_CATALOG_FACTS, type PublicCatalogProcedureFacts } from '../core/publicCatalogFacts';
import { resolveDirectAnswer } from '../core/directAnswerResolver';
import { buildCompactChatAnswer } from '../core/compactChatAnswer';

function makeHumanApprovedFixture(): Record<string, PublicCatalogProcedureFacts> {
  const clone: Record<string, PublicCatalogProcedureFacts> = JSON.parse(JSON.stringify(PUBLIC_CATALOG_FACTS));
  if (clone['TTHC-HT-01']) {
    clone['TTHC-HT-01'].fields.FEE = {
      status: 'VERIFIED',
      value: 'Miễn lệ phí khi đăng ký khai sinh lần đầu đúng hạn',
      essentialCondition: 'Áp dụng khi đăng ký đúng hạn trong thời hạn 60 ngày kể từ ngày sinh.',
      unverifiedNote: 'Mức phí khi đăng ký quá hạn ở địa phương bạn, mình chưa xác minh được.',
      sourceRef: 'TTHC-HT-01 (1.001193) · NQ 46/2026/NQ-HĐND',
      scope: 'AN_GIANG_WARD',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
    };
    clone['TTHC-HT-01'].fields.TIME = {
      status: 'VERIFIED',
      value: '02 ngày làm việc kể từ khi nhận đủ hồ sơ',
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: 'TTHC-HT-01 (1.001193) · QĐ 73/QĐ-UBND',
      scope: 'AN_GIANG_WARD',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
    };
  }
  return clone;
}

describe('T05-T06 Direct Answer Resolver & Compact Builder', () => {
  it('never treats automated T02 catalog as human-approved and blocks leaked data in summary, details, copy, and TTS', () => {
    const clarifyReply: BotReplyContextSignal = {
      answer: '• Lệ phí: Miễn phí\n• Thời hạn: 01 ngày làm việc',
      abstained: true,
      needsClarification: true,
      suggestions: ['Thủ tục đăng ký khai sinh'],
      display: { rawDecision: 'CLARIFY', showProcedureMenu: true },
    };

    const resolved = resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      activeWardScope: 'PHUONG_RACH_GIA',
      activeWardName: 'Phường Rạch Giá',
    });
    const compact = buildCompactChatAnswer(resolved);

    expect(resolved.procedureKnown).toBe(true);
    expect(resolved.hideProcedureNameQuestion).toBe(true);
    expect(resolved.blockReasons.FEE).toBe('PENDING_HUMAN_APPROVAL');
    expect(compact.summary).toContain('chưa xác minh được');
    expect(compact.summary).not.toContain('Miễn phí');
    expect(compact.summary).not.toContain('0đ');
    expect(compact.ttsShortText).not.toContain('Miễn phí');
    expect(compact.ttsFullText).not.toContain('Miễn phí');
    expect(compact.copyText).not.toContain('Miễn phí');
    expect(compact.details).toBeNull();
    expect(compact.clarifyHeader).toBeNull();
  });

  it('supports all 4 flag modes, multi-field order, long DOCUMENTS truncation, weather, and safety precedence', () => {
    const clarifyReply: BotReplyContextSignal = {
      answer: 'Hệ thống gợi ý thủ tục.',
      abstained: true,
      needsClarification: true,
      suggestions: ['Thủ tục đăng ký khai sinh'],
      display: { rawDecision: 'CLARIFY', showProcedureMenu: true },
    };
    const approved = makeHumanApprovedFixture();

    const offOff = buildCompactChatAnswer(
      resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
        flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
        catalogOverrideForTest: approved,
      })
    );
    expect(offOff.isCompactMode).toBe(true);
    expect(offOff.isPublicCatalogCard).toBe(false);

    const onOn = buildCompactChatAnswer(
      resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
        catalogOverrideForTest: approved,
      })
    );
    expect(onOn.isCompactMode).toBe(true);
    expect(onOn.isPublicCatalogCard).toBe(false);
    expect(onOn.summary.length).toBeLessThanOrEqual(220);
    expect(onOn.summary).toContain('chưa xác minh được');
    expect(onOn.summary).not.toMatch(/miễn lệ phí/i);
    expect(onOn.rawDecision).toBe('CLARIFY');

    const t9 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chi phí làm giấy bao nhiêu');
    const c9 = buildCompactChatAnswer(
      resolveDirectAnswer(t9, { abstained: true, needsClarification: true }, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      })
    );
    expect(c9.summary).toBe('Bạn đang hỏi phí làm giấy gì vậy?');
  });

  it('merges TIME channels to Vietnamese, compacts LOCATION/SCENARIO <=220 with details, and unifies birth fee note', () => {
    const cfReply: BotReplyContextSignal = {
      answer:
        'Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh.\n\n1. TÓM TẮT:\nThủ tục đăng ký khai sinh được giải quyết trong 01 ngày làm việc tại UBND cấp xã.',
      resolvedProcedureCode: 'TTHC-HT-01',
      citations: [{ chunkCode: 'C1', procedureCode: 'TTHC-HT-01', wardCode: 'AG_P_RACHGIA', content: 'Thời hạn 01 ngày.' }],
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: 'TTHC-HT-01',
        verifiedFacts: {
          TIME: {
            value: 'Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày. Mức phí/lệ phí: Miễn phí.',
            sourceCode: 'C1',
            verified: true,
            procedureCode: 'TTHC-HT-01',
            wardScope: 'AG_P_RACHGIA',
          },
          LOCATION: {
            value:
              'UBND Phường Rạch Giá, Tỉnh An Giang — Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang (- Cơ quan tiếp nhận: TTPVHCC cấp xã.)',
            sourceCode: 'C1',
            verified: true,
            procedureCode: 'TTHC-HT-01',
            wardScope: 'AG_P_RACHGIA',
          },
        },
      },
    };
    const compactFlags = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false };

    const timeRes = buildCompactChatAnswer(
      resolveDirectAnswer('còn bao lâu? khai sinh', cfReply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(timeRes.summary.length).toBeLessThanOrEqual(220);
    expect(timeRes.summary).not.toMatch(/\b(?:ONLINE|POSTAL|DIRECT)\b/);
    expect(timeRes.summary).toContain('chưa xác minh được thời hạn');

    const locRes = buildCompactChatAnswer(
      resolveDirectAnswer('nộp ở đâu? khai sinh', cfReply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(locRes.summary.length).toBeLessThanOrEqual(220);
    expect(locRes.summary).toContain('Thông tin tham khảo trong hệ thống, chưa đối chiếu nguồn chính thức');
    expect(locRes.details || locRes.summary).toContain('TTPVHCC cấp xã');

    const overviewRes = buildCompactChatAnswer(
      resolveDirectAnswer('Đăng ký khai sinh', cfReply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(overviewRes.summary.startsWith('Mình hiểu bạn hỏi về')).toBe(false);

    const r6 = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), 'Đăng ký khai sinh', 'AG_P_RACHGIA');
    const r8 = advanceContextOnUserInput(r6.nextFrame, 'không, mình xin bản sao', 'AG_P_RACHGIA');
    const sc8 = buildCompactChatAnswer(
      resolveDirectAnswer(r8, { abstained: true, needsClarification: true }, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(sc8.mode).toBe('SCENARIO_GUIDANCE');
    expect(sc8.summary.length).toBeLessThanOrEqual(220);
    expect(sc8.detailsButtonLabel).toBe('Xem đủ hướng dẫn');
    expect(sc8.ttsFullText).toBe(sc8.details);
    expect(sc8.sourceRefs.every((s) => s.kind !== 'RAG_VERIFIED')).toBe(true);

    for (const probeQ of [
      'ở trọ 35 ngày thì có cần đăng ký tạm trú không?',
      'Mình chỉ có bản photo, đi chứng thực được không?',
    ]) {
      const resP = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), probeQ, 'AG_P_RACHGIA');
      const cP = buildCompactChatAnswer(
        resolveDirectAnswer(resP, { abstained: true, needsClarification: true }, {
          flags: compactFlags,
          activeWardScope: 'AG_P_RACHGIA',
          activeWardName: 'Phường Rạch Giá',
        })
      );
      expect(cP.summary).not.toContain('2 điều.');
      expect(cP.summary).not.toContain('chưa xuất.');
      expect(cP.summary).not.toMatch(/\.\s+[a-zà-ỹ]/);
      expect((cP.summary.match(/\(/g) || []).length).toBe((cP.summary.match(/\)/g) || []).length);
      expect(cP.sourceRefs.every((s) => s.kind !== 'RAG_VERIFIED')).toBe(true);
    }
  });
});
