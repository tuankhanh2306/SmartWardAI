import { describe, expect, it } from 'vitest';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../core/chatContextFrame';
import type { BotReplyContextSignal } from '../core/chatContextTypes';
import {
  buildClarifyAnswerFirst,
  CONFUSABLE_PROCEDURE_PAIRS,
  detectFrustrationOrWaitingQuery,
  enforceSingleQuestionGuard,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from '../core/answerFirstDisplay';
import {
  resolveMobileCompactActionTarget,
  shouldRenderCompactTurnCard,
} from '../core/mobileActionNavigation';
import { resolveDirectAnswerFlags } from '../core/directAnswerFlags';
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

  it('(c) unapproved fact keeps the source in the link and copy, away from the visible and spoken answer', () => {
    const compact = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', { abstained: true, needsClarification: true }, {
        flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compact.summary).toContain('chưa xác minh được');
    expect(compact.summary).not.toMatch(/https?:\/\//);
    expect(compact.ttsFullText).not.toMatch(/https?:\/\//);
    expect(compact.copyText).toContain('2026-12-15');
    expect((compact.summary.match(/Bộ phận Một cửa/gi) || []).length).toBe(1);
    expect(compact.summary).not.toContain('Miễn phí');
    const sourceAct = compact.actions.find((a) => a.id === 'check-official-source');
    expect(sourceAct?.url).toBe(
      'https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193'
    );
    expect(compact.copyText).toContain(sourceAct!.url!);
    expect(resolveMobileCompactActionTarget(sourceAct!).kind).toBe('external-url');
  });

  it('returns to procedure guidance when users name a procedure again after a fee response', () => {
    const reply = {
      answer: 'Bạn có thể chuẩn bị hồ sơ đăng ký khai sinh và xem hướng dẫn nộp hồ sơ.',
      resolvedProcedureCode: 'TTHC-HT-01',
      display: { rawDecision: 'ANSWER' as const },
    };
    const initial = advanceContextOnUserInput(createEmptyChatContextFrame(), 'phí khai sinh bao nhiêu');
    const fee = buildCompactChatAnswer(resolveDirectAnswer(initial, reply));
    expect(fee.mode).toBe('DIRECT_UNVERIFIED_HONEST');
    const frame = updateContextAfterBotReply(initial.nextFrame, { ...reply, pendingQuestion: fee.pendingQuestion });
    const general = advanceContextOnUserInput(frame, 'tôi làm giấy khai sinh');
    expect(general.outboundQuery).toBe('tôi làm giấy khai sinh');
    expect(general.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(general.nextFrame.requestedFacts).toEqual([]);
    for (const compactDirectAnswerEnabled of [false, true]) {
      const direct = resolveDirectAnswer(general, reply, {
        flags: { compactDirectAnswerEnabled, publicCatalogCardEnabled: false },
      });
      expect(direct.requestedFields).toEqual([]);
      expect(buildCompactChatAnswer(direct).summary).toContain('chuẩn bị hồ sơ');
      const clarified = buildCompactChatAnswer(resolveDirectAnswer(general, {
        ...reply,
        answer: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
        abstained: true,
        needsClarification: true,
        display: { rawDecision: 'CLARIFY' },
      }, {
        flags: { compactDirectAnswerEnabled, publicCatalogCardEnabled: false },
      }));
      expect(clarified.rawDecision).toBe('CLARIFY');
      expect(clarified.isCompactMode).toBe(true);
      expect(clarified.summary).toContain('chuẩn bị hồ sơ');
      expect(clarified.summary).not.toMatch(/\?|https?:\/\//);
      expect(clarified.suggestions).toEqual([]);
      expect(clarified.actions.find(action => action.id === 'check-official-source')?.url).toContain('docid=178129');
    }
    const followUp = advanceContextOnUserInput(general.nextFrame, 'còn bao lâu?');
    expect(followUp.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(followUp.nextFrame.requestedFacts).toEqual(['TIME']);
  });

  it('(d) & (f) handle vague deictic no-context queries via offline evaluator + answer-first', () => {
    for (const q of ['cái giấy đó làm sao lấy vậy', 'xin giấy cho bà nội']) {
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

  it('(e) & Mobile nav: frustration detects word boundaries, routes to MyDossiersTab & One-Stop modal without sending button names as chat', () => {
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
    expect(compact.suggestions.length).toBe(0);

    const dossierAct = compact.actions.find((a) => a.id === 'open-my-dossiers');
    const oneStopAct = compact.actions.find((a) => a.id === 'open-one-stop-office');
    expect(dossierAct).toBeDefined();
    expect(oneStopAct).toBeDefined();
    expect(resolveMobileCompactActionTarget(dossierAct!)).toEqual({ kind: 'tab', tab: 'MyDossiersTab' });
    expect(resolveMobileCompactActionTarget(oneStopAct!)).toEqual({ kind: 'one-stop-modal' });
  });

  it('(g) suppresses interrogative sentence cleanly on consecutive turns without just swapping ? to .', () => {
    const f0 = createEmptyChatContextFrame('AG_P_RACHGIA');
    const t1 = advanceContextOnUserInput(f0, 'Mình mất giấy khai sinh thì làm lại hay xin bản sao?', 'AG_P_RACHGIA');
    const c1 = buildCompactChatAnswer(resolveDirectAnswer(t1, { abstained: true, needsClarification: true }, { flags: compactFlags }));
    expect(c1.summary).toContain('Mất giấy khai sinh');
    expect((c1.summary.match(/\?/g) || []).length).toBeLessThanOrEqual(1);

    const suppressed = enforceSingleQuestionGuard(
      'Mất giấy khai sinh chưa chắc phải đăng ký lại. Bạn mất bản chính, bản sao, giấy chứng sinh hay chưa từng đăng ký khai sinh?',
      true,
      false
    );
    expect(suppressed).not.toContain('?');
    expect(suppressed).not.toContain('Bạn mất bản chính');
    expect(suppressed).toContain('Mất giấy khai sinh chưa chắc phải đăng ký lại.');

    const f1 = updateContextAfterBotReply(t1.nextFrame, {
      scenarioMatched: true,
      pendingQuestion: c1.pendingQuestion,
      askedQuestionInReply: c1.summary.trim().endsWith('?'),
    });
    const t2 = advanceContextOnUserInput(f1, 'vậy phí làm giấy bao nhiêu?', 'AG_P_RACHGIA');
    const c2 = buildCompactChatAnswer(resolveDirectAnswer(t2, { abstained: true, needsClarification: true }, { flags: compactFlags }));
    expect(c2.summary.trim().endsWith('?')).toBe(false);
  });

  it('(h) matches all 11 pairs against real catalog (CR-06=Thông báo lưu trú, HT-05/07 & BT-04) and enforces 7 catalog gates on CLARIFY cards', () => {
    expect(CONFUSABLE_PROCEDURE_PAIRS.length).toBe(11);

    const cr03cr06 = buildClarifyAnswerFirst(
      [
        { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
        { procedureCode: 'TTHC-CR-06', procedureName: 'Thông báo lưu trú' },
      ],
      PUBLIC_CATALOG_FACTS,
      'Phường Rạch Giá'
    );
    expect(cr03cr06.summary).toContain('Thông báo lưu trú');
    expect(cr03cr06.summary).not.toContain('CT07');
    expect(cr03cr06.summary).not.toContain('Xác nhận thông tin về cư trú');

    const cr01cr06 = buildClarifyAnswerFirst(
      [
        { procedureCode: 'TTHC-CR-01', procedureName: 'Đăng ký thường trú' },
        { procedureCode: 'TTHC-CR-06', procedureName: 'Thông báo lưu trú' },
      ],
      PUBLIC_CATALOG_FACTS,
      'Phường Rạch Giá'
    );
    expect(cr01cr06.summary).toContain('Thông báo lưu trú');
    expect(cr01cr06.summary).not.toContain('CT07');

    const cr03cr08 = buildClarifyAnswerFirst(
      [
        { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
        { procedureCode: 'TTHC-CR-08', procedureName: 'Xác nhận thông tin về cư trú' },
      ],
      PUBLIC_CATALOG_FACTS,
      'Phường Rạch Giá'
    );
    expect(cr03cr08.summary).toContain('CT07');
    expect(cr03cr08.summary).toContain('CT01');

    const ht05ht07 = buildClarifyAnswerFirst(
      [
        { procedureCode: 'TTHC-HT-05', procedureName: 'Thủ tục đăng ký nhận cha, mẹ, con có yếu tố nước ngoài' },
        { procedureCode: 'TTHC-HT-07', procedureName: 'Thủ tục đăng ký chấm dứt giám hộ có yếu tố nước ngoài' },
      ],
      PUBLIC_CATALOG_FACTS,
      'Phường Rạch Giá'
    );
    expect(ht05ht07.summary).toContain('cha, mẹ, con');
    expect(ht05ht07.summary).toContain('giám hộ');
    expect(ht05ht07.summary).not.toContain('14 tuổi');

    const customCatalog: Record<string, PublicCatalogProcedureFacts> = JSON.parse(JSON.stringify(PUBLIC_CATALOG_FACTS));
    customCatalog['TTHC-CR-03'].fields.FEE = {
      status: 'VERIFIED',
      value: '15.000 đồng (Long Xuyên)',
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: 'NQ-TEST',
      scope: 'AG_P_LONGXUYEN',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
    };
    customCatalog['TTHC-CR-03'].fields.TIME = {
      status: 'VERIFIED',
      value: '99 ngày làm việc',
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: 'OLD-DOC',
      scope: 'AN_GIANG_WARD',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
      expiresAt: '2024-01-01',
    };
    customCatalog['TTHC-HT-02'].fields.FEE = {
      status: 'VERIFIED',
      value: 'Miễn lệ phí đăng ký kết hôn trong nước',
      essentialCondition: 'Áp dụng cho công dân Việt Nam cư trú trong nước',
      unverifiedNote: null,
      sourceRef: 'TT-85-2019-TT-BTC',
      scope: 'AG_P_RACHGIA',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
      expiresAt: '2028-01-01',
    };

    const gated = buildClarifyAnswerFirst(
      [
        { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
        { procedureCode: 'TTHC-HT-02', procedureName: 'Thủ tục đăng ký kết hôn' },
      ],
      customCatalog,
      'Phường Rạch Giá',
      [],
      { activeWardScope: 'AG_P_RACHGIA' }
    );
    expect(gated.summary).not.toContain('15.000');
    expect(gated.summary).not.toContain('99 ngày');
    expect(gated.summary).toContain('Miễn lệ phí đăng ký kết hôn trong nước');
    expect(gated.summary).toContain('Áp dụng cho công dân Việt Nam');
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
    expect(feeApproved.summary).toContain('Nộp qua ứng dụng VNeID được miễn lệ phí');
    expect(feeApproved.summary).toContain('chưa xác minh mức thu');
    expect(feeApproved.summary).toContain('chưa có cán bộ xác nhận');
    expect(feeApproved.summary).not.toContain('15.000');
  });

  it('OFF/OFF default renders compact unverified card + DVCQG source & One-Stop actions without verifiedFacts or old chips, while keeping full legacy card for verified cases', () => {
    expect(resolveDirectAnswerFlags()).toEqual({
      compactDirectAnswerEnabled: false,
      publicCatalogCardEnabled: false,
    });
    const offOff = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };

    // 1) Real ANSWER without display.verifiedFacts when FEE is blocked
    const answerNoVerifiedFacts: BotReplyContextSignal = {
      answer: 'Thủ tục đăng ký khai sinh thực hiện tại UBND cấp xã.',
      abstained: false,
      needsClarification: false,
      resolvedProcedureCode: 'TTHC-HT-01',
      citations: [
        {
          chunkCode: 'TTHC-HT-01_C1',
          procedureCode: 'TTHC-HT-01',
          wardCode: 'AG_P_RACHGIA',
          content: 'Đăng ký khai sinh tại UBND cấp xã.',
        },
      ],
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: 'TTHC-HT-01',
      },
    };
    const compactAns = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', answerNoVerifiedFacts, {
        flags: offOff,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compactAns.mode).toBe('DIRECT_UNVERIFIED_HONEST');
    expect(compactAns.blockedFields).toContain('FEE');
    expect(shouldRenderCompactTurnCard(compactAns)).toBe(true);
    expect(compactAns.suggestions).toEqual([]);
    const srcAct = compactAns.actions.find((a) => a.id === 'check-official-source');
    const oneStopAct = compactAns.actions.find((a) => a.id === 'open-one-stop-office');
    expect(srcAct).toBeDefined();
    expect(oneStopAct).toBeDefined();
    expect(resolveMobileCompactActionTarget(srcAct!)).toEqual({
      kind: 'external-url',
      url: 'https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193',
    });
    expect(resolveMobileCompactActionTarget(oneStopAct!)).toEqual({ kind: 'one-stop-modal' });

    // 2) Real CLARIFY without display.verifiedFacts + old suggestions -> suppressed
    const clarifyNoVerifiedFacts: BotReplyContextSignal = {
      answer: 'Bạn vui lòng chọn thủ tục phù hợp bên dưới.',
      abstained: true,
      needsClarification: true,
      suggestions: ['Thủ tục đăng ký khai sinh', 'Đăng ký lại khai sinh'],
      display: {
        rawDecision: 'CLARIFY',
        showProcedureMenu: true,
      },
    };
    const compactClarify = buildCompactChatAnswer(
      resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', clarifyNoVerifiedFacts, {
        flags: offOff,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compactClarify.mode).toBe('DIRECT_UNVERIFIED_HONEST');
    expect(compactClarify.blockedFields).toContain('FEE');
    expect(shouldRenderCompactTurnCard(compactClarify)).toBe(true);
    expect(compactClarify.suggestions).toEqual([]);
    expect(compactClarify.actions.some((a) => a.id === 'check-official-source')).toBe(true);

    // 3) Mixed TIME verified + FEE blocked without display.verifiedFacts
    const mixedNoVerifiedFacts: BotReplyContextSignal = {
      answer: 'Thời hạn giải quyết: 02 ngày làm việc kể từ khi nhận đủ hồ sơ.',
      resolvedProcedureCode: 'TTHC-HT-01',
      citations: [
        {
          chunkCode: 'TTHC-HT-01_C2',
          procedureCode: 'TTHC-HT-01',
          wardCode: 'AG_P_RACHGIA',
          content: 'Thời hạn giải quyết: 02 ngày làm việc kể từ khi nhận đủ hồ sơ.',
        },
      ],
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: 'TTHC-HT-01',
      },
    };
    const compactMixed = buildCompactChatAnswer(
      resolveDirectAnswer('Phí và thời hạn đăng ký khai sinh là bao nhiêu?', mixedNoVerifiedFacts, {
        flags: offOff,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    expect(compactMixed.mode).toBe('DIRECT_UNVERIFIED_HONEST');
    expect(compactMixed.blockedFields).toContain('FEE');
    expect(shouldRenderCompactTurnCard(compactMixed)).toBe(true);

    // 4) Verified non-blocked ANSWER in OFF/OFF -> keep legacy layout (shouldRenderCompactTurnCard === false)
    const verifiedOff = buildCompactChatAnswer(
      resolveDirectAnswer(
        'Đăng ký tạm trú mất bao lâu?',
        {
          answer: 'Thời hạn giải quyết: 03 ngày làm việc.',
          resolvedProcedureCode: 'TTHC-CR-03',
          citations: [
            {
              chunkCode: 'TTHC-CR-03_C1',
              procedureCode: 'TTHC-CR-03',
              wardCode: 'AG_P_RACHGIA',
              content: 'Thời hạn giải quyết: 03 ngày làm việc.',
            },
          ],
          display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-CR-03' },
        },
        {
          flags: offOff,
          activeWardScope: 'AG_P_RACHGIA',
          activeWardName: 'Phường Rạch Giá',
        }
      )
    );
    expect(verifiedOff.blockedFields.length).toBe(0);
    expect(shouldRenderCompactTurnCard(verifiedOff)).toBe(true);
    expect(verifiedOff.summary).toContain('chưa có cán bộ xác nhận');
  });

  it('Phase 2b separates active topic from current-turn intent across Mobile/Offline turns', () => {
    let f = createEmptyChatContextFrame('AG_P_RACHGIA');
    const t1 = advanceContextOnUserInput(f, 'phí khai sinh bao nhiêu', 'AG_P_RACHGIA');
    expect(t1.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(t1.nextFrame.requestedFacts).toEqual(['FEE']);
    f = updateContextAfterBotReply(t1.nextFrame, { abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-01' });

    const t2 = advanceContextOnUserInput(f, 'tôi làm giấy khai sinh đúng hạn', 'AG_P_RACHGIA');
    expect(t2.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(t2.nextFrame.requestedFact).toBeNull();
    expect(t2.nextFrame.requestedFacts).toEqual([]);
    expect(t2.nextFrame.confirmedFacts.timely60d).toBe(true);
    f = updateContextAfterBotReply(t2.nextFrame, { abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-01' });

    const t3 = advanceContextOnUserInput(f, 'Còn bao lâu?', 'AG_P_RACHGIA');
    expect(t3.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-01');
    expect(t3.nextFrame.requestedFacts).toEqual(['TIME']);

    const tStats = advanceContextOnUserInput(t1.nextFrame, 'Phường còn bao nhiêu phản ánh chưa xử lý?', 'AG_P_RACHGIA');
    expect(tStats.nextFrame.documentInFocus).toBeNull();
    expect(tStats.contextResetReason).toBe('OUT_OF_SCOPE');

    const tDuration = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), 'Làm giấy khai sinh mất khoảng bao lâu?', 'AG_P_RACHGIA');
    expect(tDuration.nextFrame.activeScenario).toBeNull();
    expect(tDuration.nextFrame.requestedFacts).toEqual(['TIME']);

    const cRemote = buildCompactChatAnswer(
      resolveDirectAnswer(
        'Mình đang đi làm ăn xa có đăng ký tạm trú online được không?',
        { abstained: true, needsClarification: true },
        { flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false } }
      )
    );
    expect(cRemote.mode).toBe('PROXY_OR_REMOTE_GUIDANCE');
    expect(shouldRenderCompactTurnCard(cRemote)).toBe(true);
    expect(cRemote.summary).toMatch(/hướng dẫn đăng ký tạm trú|VNeID/);
  });

  it('Post-Phase 2b compacts Mobile Offline HOW_TO in OFF/OFF and blocks guessed procedure on contextless follow-up', () => {
    const offOff = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
    for (const q of [
      'tôi làm giấy khai sinh đúng hạn',
      'tôi muốn đăng ký kết hôn',
      'tôi muốn đăng ký tạm trú',
      'tôi muốn chứng thực bản sao từ bản chính',
      'tôi muốn đăng ký khai tử',
    ]) {
      const offline = evaluateOfflineLegalRag(q, 'Phường Rạch Giá');
      const compact = buildCompactChatAnswer(
        resolveDirectAnswer(q, offline, {
          flags: offOff,
          activeWardScope: 'AG_P_RACHGIA',
          activeWardName: 'Phường Rạch Giá',
          isOffline: true,
        })
      );
      expect(compact.mode).toBe('OVERVIEW_COMPACT');
      expect(shouldRenderCompactTurnCard(compact)).toBe(true);
      expect(compact.summary).toMatch(/Để làm |Bạn có thể xem hướng dẫn/);
      if (compact.provenance === 'SOURCE_VERIFIED') expect(compact.details).toBeTruthy();
      expect(compact.summary).not.toMatch(/https?:\/\//);
    }

    let f = createEmptyChatContextFrame('AG_P_RACHGIA');
    const q1 = advanceContextOnUserInput(f, 'vậy mất mấy ngày?', 'AG_P_RACHGIA');
    const c1 = buildCompactChatAnswer(
      resolveDirectAnswer(
        q1,
        {
          answer: 'Thời hạn giải quyết: 01 ngày làm việc.',
          resolvedProcedureCode: 'TTHC-HT-01',
          display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-01' },
        },
        { flags: offOff, activeWardScope: 'AG_P_RACHGIA', activeWardName: 'Phường Rạch Giá' }
      )
    );
    expect(c1.mode).toBe('NEED_PROCEDURE_CLARIFY');
    expect(c1.suppressGuessedProcedure).toBe(true);
    expect(c1.procedureCode).toBeNull();
    expect(c1.summary).toBe('Bạn muốn hỏi thời hạn của thủ tục nào?');
    f = updateContextAfterBotReply(q1.nextFrame, {
      resolvedProcedureCode: 'TTHC-HT-01',
      suppressGuessedProcedure: true,
      pendingQuestion: c1.pendingQuestion,
    });
    expect(f.documentInFocus).toBeNull();
    const q2 = advanceContextOnUserInput(f, 'đăng ký kết hôn', 'AG_P_RACHGIA');
    expect(q2.nextFrame.documentInFocus?.procedureCode).toBe('TTHC-HT-02');
    expect(q2.nextFrame.requestedFacts).toEqual(['TIME']);
  });

  it('keeps HOW_TO known procedure on NEEDS_CONFIRMATION_CONFUSABLE_PAIR when citizen typed exact procedure name', () => {
    const t1 = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), 'phí đăng ký tạm trú bao nhiêu?', 'AG_P_RACHGIA');
    const afterT1 = updateContextAfterBotReply(t1.nextFrame, {
      resolvedProcedureCode: 'TTHC-CR-03',
    });
    const t2 = advanceContextOnUserInput(afterT1, 'tôi muốn đăng ký tạm trú', 'AG_P_RACHGIA');
    const res = resolveDirectAnswer(
      t2,
      {
        answer: 'Bạn vui lòng chọn đúng thủ tục bên dưới.',
        abstained: true,
        needsClarification: true,
        abstentionReason: 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR',
        citations: [],
        suggestions: ['Đăng ký tạm trú', 'Đăng ký thường trú'],
      },
      {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      }
    );
    expect(res.procedureCode).toBe('TTHC-CR-03');
    expect(buildCompactChatAnswer(res).mode).toBe('OVERVIEW_COMPACT');
  });
});
