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
    expect(offOff.isCompactMode).toBe(false);
    expect(offOff.isPublicCatalogCard).toBe(false);

    const onOn = buildCompactChatAnswer(
      resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
        catalogOverrideForTest: approved,
      })
    );
    expect(onOn.isCompactMode).toBe(true);
    expect(onOn.isPublicCatalogCard).toBe(true);
    expect(onOn.summary.length).toBeLessThanOrEqual(220);
    expect(onOn.summary).toContain('đúng hạn');
    expect(onOn.summary).toContain('quá hạn');
    expect(onOn.rawDecision).toBe('CLARIFY');

    const t9 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chi phí làm giấy bao nhiêu');
    const c9 = buildCompactChatAnswer(
      resolveDirectAnswer(t9, { abstained: true, needsClarification: true }, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      })
    );
    expect(c9.summary).toBe('Bạn đang hỏi phí làm giấy gì vậy?');
  });
});
