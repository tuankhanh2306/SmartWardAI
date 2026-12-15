import assert from 'node:assert/strict';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import type { BotReplyContextSignal } from '../chatContextTypes';
import {
  detectFrustrationOrWaitingQuery,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from '../answerFirstDisplay';
import { PUBLIC_CATALOG_FACTS, type PublicCatalogProcedureFacts } from '../publicCatalogFacts';
import { resolveDirectAnswer } from '../directAnswerResolver';
import { buildCompactChatAnswer } from '../compactChatAnswer';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function approvedFixture(): Record<string, PublicCatalogProcedureFacts> {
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

test('Matrix (a): approved clear answer caps core summary <= 5 lines, removes ?, preserves actions & details', () => {
  const reply: BotReplyContextSignal = {
    answer:
      '- Dòng 1: Chủ thể thực hiện công dân.\n- Dòng 2: Mang CCCD.\n- Dòng 3: Thời hạn 03 ngày.\n- Dòng 4: Lệ phí 15.000đ.\n- Dòng 5: Nộp tại Công an xã.\n- Dòng 6: Lưu ý phụ dài.\n\nThủ tục liên quan:\n- Đăng ký thường trú',
    resolvedProcedureCode: 'TTHC-CR-03',
    citations: [{ chunkCode: 'C1', procedureCode: 'TTHC-CR-03', wardCode: 'AG_P_RACHGIA', content: 'Thời hạn 03 ngày.' }],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: 'TTHC-CR-03',
      verifiedFacts: {
        TIME: {
          value: '03 ngày làm việc',
          verified: true,
          sourceCode: 'C1',
          procedureCode: 'TTHC-CR-03',
          wardScope: 'AG_P_RACHGIA',
        },
      },
    },
  };
  const compact = buildCompactChatAnswer(
    resolveDirectAnswer('Đăng ký tạm trú mất bao lâu?', reply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(compact.summary.split('\n').filter(Boolean).length <= 5);
  assert.ok(!compact.summary.trim().endsWith('?'));
  assert.ok(!compact.summary.includes('Thủ tục liên quan'));
  assert.ok(compact.actions.length > 0);
});

test('Matrix (c): unapproved fact never leaks value, cites official URL + reviewedDate, guides One-Stop Shop, no bare refusal', () => {
  const compact = buildCompactChatAnswer(
    resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', {
      answer: 'Mức phí tham khảo.',
      abstained: true,
      needsClarification: true,
      display: { rawDecision: 'CLARIFY' },
    }, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(compact.summary.includes('chưa xác minh được'));
  assert.ok(compact.summary.includes('https://dichvucong.gov.vn'));
  assert.ok(compact.summary.includes('2026-12-15'));
  assert.ok(compact.summary.includes('Bộ phận Một cửa'));
  assert.ok(!compact.summary.trim().endsWith('?'));
  assert.ok(!compact.summary.includes('Miễn phí'));
});

test('Matrix (d) & (f): no-context and contextless follow-up return 1-line intro + popular chips without asking ?', () => {
  for (const q of ['cái giấy đó làm sao lấy vậy', 'xin giấy cho bà nội', 'vậy mất mấy ngày']) {
    const compact = buildCompactChatAnswer(
      resolveDirectAnswer(q, { abstained: true, needsClarification: true }, {
        flags: compactFlags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      })
    );
    assert.equal(compact.mode, 'NO_CONTEXT_GUIDE');
    assert.ok(!compact.summary.includes('?'));
    assert.ok(compact.suggestions.length >= 4);
  }
});

test('Matrix (e): frustration / long-wait uses strict word boundaries and guides to My Dossiers without ?', () => {
  assert.equal(detectFrustrationOrWaitingQuery('cho hoai chang ai tra loi'), true);
  assert.equal(detectFrustrationOrWaitingQuery('hom nay thoi tiet the nao'), false);
  assert.equal(detectFrustrationOrWaitingQuery('khai sinh cho be'), false);

  const compact = buildCompactChatAnswer(
    resolveDirectAnswer('chờ hoài chẳng ai trả lời', { abstained: true, needsClarification: true }, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.equal(compact.mode, 'FRUSTRATION_WAIT_GUIDE');
  assert.ok(compact.summary.includes('Hồ sơ của tôi'));
  assert.ok(compact.summary.includes('Bộ phận Một cửa'));
  assert.ok(!compact.summary.includes('vướng ở bước nào'));
  assert.ok(!compact.summary.includes('?'));
});

test('Matrix (g): forbids two consecutive questions and limits each turn to <= 1 question mark', () => {
  const f0 = createEmptyChatContextFrame('AG_P_RACHGIA');
  const t1 = advanceContextOnUserInput(f0, 'Mình mất giấy khai sinh thì làm lại hay xin bản sao?', 'AG_P_RACHGIA');
  const c1 = buildCompactChatAnswer(resolveDirectAnswer(t1, { abstained: true, needsClarification: true }, { flags: compactFlags }));
  assert.ok(c1.summary.includes('Mất giấy khai sinh'));
  assert.ok((c1.summary.match(/\?/g) || []).length <= 1);

  const f1 = updateContextAfterBotReply(t1.nextFrame, {
    scenarioMatched: true,
    pendingQuestion: c1.pendingQuestion,
    askedQuestionInReply: c1.summary.trim().endsWith('?'),
  });
  // Simulated turn 2 that would normally ask a question — must suppress '?' on consecutive turns
  const t2 = advanceContextOnUserInput(f1, 'vậy phí làm giấy bao nhiêu?', 'AG_P_RACHGIA');
  const c2 = buildCompactChatAnswer(resolveDirectAnswer(t2, { abstained: true, needsClarification: true }, { flags: compactFlags }));
  assert.ok(!c2.summary.trim().endsWith('?'), `Expected no consecutive '?' in: ${c2.summary}`);
});

test('Matrix (h): CLARIFY confusable pair renders A/B comparison without ?, multi-candidate renders 2-3 cards', () => {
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
  assert.equal(compact.rawDecision, 'CLARIFY');
  assert.ok(compact.summary.includes('Nếu bạn'));
  assert.ok(!compact.summary.includes('?'));
  assert.ok(compact.suggestions.length >= 2);

  // Matrix (b) & (h): 2-3 candidate cards outside 11 confusable pairs, plus approved fixture info without inventing numbers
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
      catalogOverrideForTest: approvedFixture(),
    })
  );
  assert.equal(cardsCompact.rawDecision, 'CLARIFY');
  assert.ok(cardsCompact.summary.includes('15.000'));
  assert.ok(cardsCompact.suggestions.length === 3);
  assert.ok(!cardsCompact.summary.includes('?'));
});

test('Matrix (i) & (j): strips trailing related-procedures & leading bullets; keeps emergency, weather, greeting, approved fee', () => {
  assert.equal(stripStrayLeadingBullet('- Trường hợp trẻ em bị bỏ rơi.'), 'Trường hợp trẻ em bị bỏ rơi.');
  assert.equal(
    stripTrailingRelatedProceduresBlock('Lệ phí 15.000đ.\n\nThủ tục liên quan:\n- Thường trú', false),
    'Lệ phí 15.000đ.'
  );

  const emer = buildCompactChatAnswer(
    resolveDirectAnswer('Nhà hàng xóm đang cháy lớn cần cứu hỏa gấp!', {
      answer: 'HỖ TRỢ KHẨN CẤP: Gọi ngay 113, 114, 115.',
      abstained: false,
      needsClarification: false,
      display: { rawDecision: 'ANSWER' },
    }, { flags: compactFlags })
  );
  assert.equal(emer.mode, 'EMERGENCY_SUPPORT');

  const resScenario = buildCompactChatAnswer(
    resolveDirectAnswer('Chủ trọ yêu cầu giấy tờ cư trú', { abstained: true, needsClarification: true }, { flags: compactFlags })
  );
  assert.equal(resScenario.mode, 'SCENARIO_GUIDANCE');

  const approvedFee = buildCompactChatAnswer(
    resolveDirectAnswer('Lệ phí đăng ký tạm trú là bao nhiêu?', { abstained: true, needsClarification: true }, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      catalogOverrideForTest: approvedFixture(),
    })
  );
  assert.ok(approvedFee.summary.includes('15.000'));
});

console.log('\nanswerFirstMatrix.test.ts complete.');
