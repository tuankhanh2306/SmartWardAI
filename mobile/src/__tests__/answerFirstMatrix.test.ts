import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import type { BotReplyContextSignal } from '../core/chatContextTypes';
import {
  detectFrustrationOrWaitingQuery,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from '../core/answerFirstDisplay';
import { evaluateOfflineLegalRag } from '../core/legalKnowledgeBase';
import { PUBLIC_CATALOG_FACTS, type PublicCatalogProcedureFacts } from '../core/publicCatalogFacts';
import { resolveDirectAnswer } from '../core/directAnswerResolver';
import { buildCompactChatAnswer } from '../core/compactChatAnswer';

function makeApprovedFeeFixture(): Record<string, PublicCatalogProcedureFacts> {
  const clone: Record<string, PublicCatalogProcedureFacts> = JSON.parse(JSON.stringify(PUBLIC_CATALOG_FACTS));
  if (clone['TTHC-CR-03']) {
    clone['TTHC-CR-03'].fields.FEE = {
      status: 'VERIFIED',
      value: '15.000 đồng/lần nộp trực tiếp (7.000 đồng/lần nộp trực tuyến)',
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: 'TT-75-2022-TT-BTC',
      scope: 'AN_GIANG_WARD',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
    };
  }
  return clone;
}

const compactFlags = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false };

describe('Prompt 2 Answer-First Matrix (a–j) — Mobile & Offline Parity', () => {
  it('(a) keeps approved clear answer core <= 5 lines without trailing ? or related block', () => {
    const reply: BotReplyContextSignal = {
      answer:
        '- Lệ phí 15.000 đồng/lần nộp trực tiếp.\n\nThủ tục liên quan:\n- Đăng ký thường trú',
      resolvedProcedureCode: 'TTHC-CR-03',
      citations: [{ chunkCode: 'C1', procedureCode: 'TTHC-CR-03', wardCode: 'AG_P_RACHGIA', content: '15.000 đồng' }],
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: 'TTHC-CR-03',
        verifiedFacts: {
          FEE: {
            value: '15.000 đồng/lần nộp trực tiếp',
            verified: true,
            sourceCode: 'C1',
            procedureCode: 'TTHC-CR-03',
            wardScope: 'AG_P_RACHGIA',
          },
        },
      },
    };
    const compact = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký tạm trú?', reply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compact.summary.split('\n').filter(Boolean).length).toBeLessThanOrEqual(5);
    expect(compact.summary.endsWith('?')).toBe(false);
    expect(compact.summary).not.toContain('Thủ tục liên quan');
  });

  it('(c) unapproved fact never invents values, shows official URL + reviewedDate + One-Stop guide', () => {
    const compact = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', { abstained: true, needsClarification: true }, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compact.summary).toContain('chưa xác minh được');
    expect(compact.summary).toContain('https://dichvucong.gov.vn');
    expect(compact.summary).toContain('2026-12-15');
    expect(compact.summary).toContain('Bộ phận Một cửa');
    expect(compact.summary).not.toContain('Miễn phí');
  });

  it('(d) & (f) handle contextless queries and missing-context follow-ups via offline evaluator + answer-first', () => {
    for (const q of ['cái giấy đó làm sao lấy vậy', 'xin giấy cho bà nội', 'vậy mất mấy ngày']) {
      const offline = evaluateOfflineLegalRag(q, 'Phường Rạch Giá');
      const compact = buildCompactChatAnswer(
        resolveDirectAnswer(q, offline, {
          flags: compactFlags,
          activeWardScope: 'AG_P_RACHGIA',
          activeWardName: 'Phường Rạch Giá',
          isOffline: true,
        })
      );
      expect(compact.mode).toBe('NO_CONTEXT_GUIDE');
      expect(compact.summary).not.toContain('?');
      expect(compact.suggestions.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('(e) detects waiting frustration with strict word boundaries and points to My Dossiers', () => {
    expect(detectFrustrationOrWaitingQuery('cho hoai chang ai tra loi')).toBe(true);
    expect(detectFrustrationOrWaitingQuery('hom nay thoi tiet the nao')).toBe(false);
    expect(detectFrustrationOrWaitingQuery('khai sinh cho be')).toBe(false);

    const compact = buildCompactChatAnswer(
      resolveDirectAnswer('chờ hoài chẳng ai trả lời', { abstained: true, needsClarification: true }, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compact.mode).toBe('FRUSTRATION_WAIT_GUIDE');
    expect(compact.summary).toContain('Hồ sơ của tôi');
    expect(compact.summary).not.toContain('vướng ở bước nào');
    expect(compact.summary).not.toContain('?');
  });

  it('(g) enforces <= 1 question per turn and blocks consecutive questions across turns', () => {
    const f0 = createEmptyChatContextFrame('AG_P_RACHGIA');
    const t1 = advanceContextOnUserInput(f0, 'Mình mất giấy khai sinh thì làm lại hay xin bản sao?', 'AG_P_RACHGIA');
    const c1 = buildCompactChatAnswer(resolveDirectAnswer(t1, { abstained: true, needsClarification: true }, { flags: compactFlags }));
    expect(c1.summary).toContain('Mất giấy khai sinh');
    expect((c1.summary.match(/\?/g) || []).length).toBeLessThanOrEqual(1);

    const f1 = updateContextAfterBotReply(t1.nextFrame, {
      scenarioMatched: true,
      pendingQuestion: c1.pendingQuestion,
      askedQuestionInReply: c1.summary.trim().endsWith('?'),
    });
    const t2 = advanceContextOnUserInput(f1, 'vậy phí làm giấy bao nhiêu?', 'AG_P_RACHGIA');
    const c2 = buildCompactChatAnswer(resolveDirectAnswer(t2, { abstained: true, needsClarification: true }, { flags: compactFlags }));
    expect(c2.summary.trim().endsWith('?')).toBe(false);
  });

  it('(h) keeps CLARIFY rawDecision while presenting confusable comparison without asking back', () => {
    const confusableReply: BotReplyContextSignal = {
      answer: 'Mình chưa chắc.',
      abstained: true,
      needsClarification: true,
      abstentionReason: 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR',
      display: { rawDecision: 'CLARIFY' },
      citations: [
        { procedureCode: 'TTHC-CT-01', procedureName: 'Chứng thực bản sao từ bản chính' },
        { procedureCode: 'TTHC-HT-04', procedureName: 'Cấp bản sao Trích lục hộ tịch' },
      ],
    };
    const compact = buildCompactChatAnswer(
      resolveDirectAnswer('bên tuyển dụng bảo chứng thực giấy tờ', confusableReply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compact.rawDecision).toBe('CLARIFY');
    expect(compact.summary).toContain('Nếu bạn');
    expect(compact.summary).not.toContain('?');
    expect(compact.suggestions.length).toBeGreaterThanOrEqual(2);

    const threeCandsReply: BotReplyContextSignal = {
      answer: 'Mình chưa chắc.',
      abstained: true,
      needsClarification: true,
      display: { rawDecision: 'CLARIFY' },
      citations: [
        { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
        { procedureCode: 'TTHC-HT-01', procedureName: 'Thủ tục đăng ký khai sinh' },
        { procedureCode: 'TTHC-HT-02', procedureName: 'Thủ tục đăng ký kết hôn' },
      ],
    };
    const cardsCompact = buildCompactChatAnswer(
      resolveDirectAnswer('làm giấy tờ ở phường', threeCandsReply, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
        catalogOverrideForTest: makeApprovedFeeFixture(),
      })
    );
    expect(cardsCompact.rawDecision).toBe('CLARIFY');
    expect(cardsCompact.summary).toContain('15.000');
    expect(cardsCompact.suggestions.length).toBe(3);
    expect(cardsCompact.summary).not.toContain('?');
  });

  it('(i) & (j) cleans stray leading bullets / related blocks and preserves safety, emergency, greeting, approved fee', () => {
    expect(stripStrayLeadingBullet('- Trường hợp trẻ em bị bỏ rơi.')).toBe('Trường hợp trẻ em bị bỏ rơi.');
    expect(stripTrailingRelatedProceduresBlock('Nội dung chính.\n\nThủ tục liên quan:\n- ABC', false)).toBe('Nội dung chính.');

    const resScenario = buildCompactChatAnswer(
      resolveDirectAnswer('Chủ trọ yêu cầu nộp giấy tờ cư trú', { abstained: true, needsClarification: true }, { flags: compactFlags })
    );
    expect(resScenario.mode).toBe('SCENARIO_GUIDANCE');

    const emer = buildCompactChatAnswer(
      resolveDirectAnswer('Nhà hàng xóm đang cháy lớn cần cứu hỏa gấp!', {
        answer: 'HỖ TRỢ KHẨN CẤP: Gọi ngay 113, 114, 115.',
        display: { rawDecision: 'ANSWER' },
      }, { flags: compactFlags })
    );
    expect(emer.mode).toBe('EMERGENCY_SUPPORT');

    const feeApproved = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký tạm trú là bao nhiêu?', { abstained: true, needsClarification: true }, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
        catalogOverrideForTest: makeApprovedFeeFixture(),
      })
    );
    expect(feeApproved.summary).toContain('15.000');
  });
});
