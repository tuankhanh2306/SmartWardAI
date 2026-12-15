import assert from 'node:assert/strict';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../chatContextFrame';
import type { BotReplyContextSignal } from '../chatContextTypes';
import {
  buildClarifyAnswerFirst,
  CONFUSABLE_PROCEDURE_PAIRS,
  detectFrustrationOrWaitingQuery,
  enforceSingleQuestionGuard,
  stripStrayLeadingBullet,
  stripTrailingRelatedProceduresBlock,
} from '../answerFirstDisplay';
import {
  resolveWebCompactActionTarget,
  shouldRenderCompactAnswerCard,
} from '../citizenActionNavigation';
import { resolveDirectAnswerFlags } from '../directAnswerFlags';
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

test('Matrix (c): unapproved fact keeps the source in the link and copy, away from the visible and spoken answer', () => {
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
  assert.doesNotMatch(compact.summary, /https?:\/\//);
  assert.doesNotMatch(compact.ttsFullText, /https?:\/\//);
  assert.ok(compact.copyText.includes('2026-12-15'));
  assert.equal((compact.summary.match(/Bộ phận Một cửa/gi) || []).length, 1);
  assert.ok(!compact.summary.trim().endsWith('?'));
  assert.ok(!compact.summary.includes('Miễn phí'));
  const sourceAct = compact.actions.find((a) => a.id === 'check-official-source');
  assert.equal(sourceAct?.url, 'https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193');
  assert.ok(compact.copyText.includes(sourceAct!.url!));
  assert.equal(resolveWebCompactActionTarget(sourceAct!).kind, 'external-url');
});

test('a general procedure request after a fee response drops the old field but keeps the procedure', () => {
  const options = { activeWardScope: 'AG_P_RACHGIA', activeWardName: 'Phường Rạch Giá' };
  const reply = {
    answer: 'Bạn có thể chuẩn bị hồ sơ đăng ký khai sinh và xem hướng dẫn nộp hồ sơ.',
    resolvedProcedureCode: 'TTHC-HT-01',
    display: { rawDecision: 'ANSWER' as const },
  };
  const initial = advanceContextOnUserInput(createEmptyChatContextFrame(options.activeWardScope), 'phí khai sinh bao nhiêu');
  const fee = buildCompactChatAnswer(resolveDirectAnswer(initial, reply, options));
  assert.equal(fee.mode, 'DIRECT_UNVERIFIED_HONEST');
  const frame = updateContextAfterBotReply(initial.nextFrame, { ...reply, pendingQuestion: fee.pendingQuestion });

  for (const query of ['tôi làm giấy khai sinh', 'đăng ký khai sinh']) {
    const general = advanceContextOnUserInput(frame, query);
    assert.equal(general.outboundQuery, query);
    assert.equal(general.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
    assert.equal(general.topicSwitched, false);
    assert.equal(general.nextFrame.requestedFact, null);
    assert.deepEqual(general.nextFrame.requestedFacts, []);
    for (const compactDirectAnswerEnabled of [false, true]) {
      const direct = resolveDirectAnswer(general, reply, {
        ...options,
        flags: { compactDirectAnswerEnabled, publicCatalogCardEnabled: false },
      });
      assert.deepEqual(direct.requestedFields, []);
      assert.match(buildCompactChatAnswer(direct).summary, /chuẩn bị hồ sơ/);
      const clarified = buildCompactChatAnswer(resolveDirectAnswer(general, {
        ...reply,
        answer: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
        abstained: true,
        needsClarification: true,
        display: { rawDecision: 'CLARIFY' },
      }, {
        ...options,
        flags: { compactDirectAnswerEnabled, publicCatalogCardEnabled: false },
      }));
      assert.equal(clarified.rawDecision, 'CLARIFY');
      assert.equal(clarified.provenance, 'SOURCE_VERIFIED');
      assert.ok(clarified.isCompactMode);
      assert.match(clarified.summary, /chuẩn bị hồ sơ/);
      assert.doesNotMatch(clarified.summary, /\?|https?:\/\//);
      assert.deepEqual(clarified.suggestions, []);
      assert.ok(clarified.actions.some(action => action.id === 'check-official-source' && action.url?.includes('docid=178129')));
    }
    const followUp = advanceContextOnUserInput(general.nextFrame, 'còn bao lâu?');
    assert.equal(followUp.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
    assert.deepEqual(followUp.nextFrame.requestedFacts, ['TIME']);
  }

  const overdue = advanceContextOnUserInput(frame, 'khai sinh quá hạn');
  assert.deepEqual(overdue.nextFrame.requestedFacts, ['FEE']);
  assert.equal(overdue.nextFrame.confirmedFacts.overdue, true);
  const missingProcedure = advanceContextOnUserInput(createEmptyChatContextFrame(), 'phí làm giấy bao nhiêu');
  const clarified = advanceContextOnUserInput(missingProcedure.nextFrame, 'tôi làm giấy khai sinh');
  assert.deepEqual(clarified.nextFrame.requestedFacts, ['FEE']);
});

test('Matrix (d) & (f): vague deictic no-context queries return 1-line intro + popular chips without asking ?', () => {
  for (const q of ['cái giấy đó làm sao lấy vậy', 'xin giấy cho bà nội']) {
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

test('Matrix (e) & Web action nav: frustration uses word boundaries, routes to My Dossiers & One-Stop modal without sending button labels as chat', () => {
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
  assert.ok(!compact.summary.includes('vướng ở bước nào'));
  assert.ok(!compact.summary.includes('?'));
  assert.equal(compact.suggestions.length, 0, 'Nav actions must NOT sit in chat suggestions');

  const dossierAct = compact.actions.find((a) => a.id === 'open-my-dossiers');
  const oneStopAct = compact.actions.find((a) => a.id === 'open-one-stop-office');
  assert.ok(dossierAct && oneStopAct);
  assert.deepEqual(resolveWebCompactActionTarget(dossierAct!), { kind: 'route', to: '/citizen/form#tracking' });
  assert.deepEqual(resolveWebCompactActionTarget(oneStopAct!), { kind: 'one-stop-modal' });
});

test('Matrix (g): removes interrogative wording on consecutive turns instead of merely replacing ? with .', () => {
  const f0 = createEmptyChatContextFrame('AG_P_RACHGIA');
  const t1 = advanceContextOnUserInput(f0, 'Mình mất giấy khai sinh thì làm lại hay xin bản sao?', 'AG_P_RACHGIA');
  const c1 = buildCompactChatAnswer(resolveDirectAnswer(t1, { abstained: true, needsClarification: true }, { flags: compactFlags }));
  assert.ok(c1.summary.includes('Mất giấy khai sinh'));
  assert.ok((c1.summary.match(/\?/g) || []).length <= 1);

  const suppressed = enforceSingleQuestionGuard(
    'Mất giấy khai sinh chưa chắc phải đăng ký lại. Bạn mất bản chính, bản sao, giấy chứng sinh hay chưa từng đăng ký khai sinh?',
    true,
    false
  );
  assert.ok(!suppressed.includes('?'));
  assert.ok(!suppressed.includes('Bạn mất bản chính'), 'Must remove interrogative clause, not just swap ? to .');
  assert.ok(suppressed.includes('Mất giấy khai sinh chưa chắc phải đăng ký lại.'));
  assert.ok(suppressed.includes('bên dưới') || suppressed.includes('Xem chi tiết'));

  const f1 = updateContextAfterBotReply(t1.nextFrame, {
    scenarioMatched: true,
    pendingQuestion: c1.pendingQuestion,
    askedQuestionInReply: c1.summary.trim().endsWith('?'),
  });
  const t2 = advanceContextOnUserInput(f1, 'vậy phí làm giấy bao nhiêu?', 'AG_P_RACHGIA');
  const c2 = buildCompactChatAnswer(resolveDirectAnswer(t2, { abstained: true, needsClarification: true }, { flags: compactFlags }));
  assert.ok(!c2.summary.trim().endsWith('?'), `Expected no consecutive '?' in: ${c2.summary}`);
});

test('Matrix (h): all 11 confusable pairs match real catalog (CR-06=Thông báo lưu trú, HT-05/07 & BT-04 accurate)', () => {
  assert.equal(CONFUSABLE_PROCEDURE_PAIRS.length, 11);

  // TTHC-CR-03 vs TTHC-CR-06 (Thông báo lưu trú, NEVER CT07)
  const cr03cr06 = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
      { procedureCode: 'TTHC-CR-06', procedureName: 'Thông báo lưu trú' },
    ],
    PUBLIC_CATALOG_FACTS,
    'Phường Rạch Giá'
  );
  assert.ok(cr03cr06.summary.includes('Đăng ký tạm trú'));
  assert.ok(cr03cr06.summary.includes('Thông báo lưu trú'));
  assert.ok(!cr03cr06.summary.includes('CT07'));
  assert.ok(!cr03cr06.summary.includes('Xác nhận thông tin về cư trú'));

  // TTHC-CR-01 vs TTHC-CR-06 (Thông báo lưu trú, NEVER CT07)
  const cr01cr06 = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-CR-01', procedureName: 'Đăng ký thường trú' },
      { procedureCode: 'TTHC-CR-06', procedureName: 'Thông báo lưu trú' },
    ],
    PUBLIC_CATALOG_FACTS,
    'Phường Rạch Giá'
  );
  assert.ok(cr01cr06.summary.includes('Đăng ký thường trú'));
  assert.ok(cr01cr06.summary.includes('Thông báo lưu trú'));
  assert.ok(!cr01cr06.summary.includes('CT07'));

  // TTHC-CR-03 vs TTHC-CR-08 (CT01 vs CT07 supplementary comparison)
  const cr03cr08 = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
      { procedureCode: 'TTHC-CR-08', procedureName: 'Xác nhận thông tin về cư trú' },
    ],
    PUBLIC_CATALOG_FACTS,
    'Phường Rạch Giá'
  );
  assert.ok(cr03cr08.summary.includes('CT07'));
  assert.ok(cr03cr08.summary.includes('CT01'));

  // TTHC-HT-05 vs TTHC-HT-07 (nhận cha, mẹ, con có yếu tố nước ngoài vs chấm dứt giám hộ có yếu tố nước ngoài)
  const ht05ht07 = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-HT-05', procedureName: 'Thủ tục đăng ký nhận cha, mẹ, con có yếu tố nước ngoài' },
      { procedureCode: 'TTHC-HT-07', procedureName: 'Thủ tục đăng ký chấm dứt giám hộ có yếu tố nước ngoài' },
    ],
    PUBLIC_CATALOG_FACTS,
    'Phường Rạch Giá'
  );
  assert.ok(ht05ht07.summary.includes('cha, mẹ, con'));
  assert.ok(ht05ht07.summary.includes('giám hộ'));
  assert.ok(!ht05ht07.summary.includes('14 tuổi'));

  // TTHC-BT-02 vs TTHC-BT-04 (trợ cấp hưu trí xã hội)
  const bt02bt04 = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-BT-02', procedureName: 'Hỗ trợ chi phí mai táng cho đối tượng bảo trợ xã hội' },
      { procedureCode: 'TTHC-BT-04', procedureName: 'Hỗ trợ chi phí mai táng đối với đối tượng hưởng trợ cấp hưu trí xã hội' },
    ],
    PUBLIC_CATALOG_FACTS,
    'Phường Rạch Giá'
  );
  assert.ok(bt02bt04.summary.includes('hưu trí xã hội'));

  // TTHC-CT-01 vs TTHC-HT-04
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
});

test('Matrix (h) 7-condition gate: CLARIFY cards block wrong ward, expired, missing sourceRef, and unapproved facts', () => {
  const customCatalog: Record<string, PublicCatalogProcedureFacts> = JSON.parse(JSON.stringify(PUBLIC_CATALOG_FACTS));
  // Wrong ward fee -> MUST be blocked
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
  // Expired time -> MUST be blocked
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
  // Missing sourceRef -> MUST be blocked
  customCatalog['TTHC-HT-01'].fields.FEE = {
    status: 'VERIFIED',
    value: '88.888 đồng',
    essentialCondition: null,
    unverifiedNote: null,
    sourceRef: '',
    scope: 'AN_GIANG_WARD',
    reviewerStatus: 'HUMAN_APPROVED',
    humanApproved: true,
  };
  // Truly valid + approved + condition preserved -> MUST appear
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

  const out = buildClarifyAnswerFirst(
    [
      { procedureCode: 'TTHC-CR-03', procedureName: 'Đăng ký tạm trú' },
      { procedureCode: 'TTHC-HT-01', procedureName: 'Thủ tục đăng ký khai sinh' },
      { procedureCode: 'TTHC-HT-02', procedureName: 'Thủ tục đăng ký kết hôn' },
    ],
    customCatalog,
    'Phường Rạch Giá',
    [],
    { activeWardScope: 'AG_P_RACHGIA' }
  );
  assert.ok(!out.summary.includes('15.000'), 'Must block wrong-ward fact in CLARIFY');
  assert.ok(!out.summary.includes('99 ngày'), 'Must block expired fact in CLARIFY');
  assert.ok(!out.summary.includes('88.888'), 'Must block fact with empty sourceRef in CLARIFY');
  assert.ok(out.summary.includes('Miễn lệ phí đăng ký kết hôn trong nước'));
  assert.ok(out.summary.includes('Áp dụng cho công dân Việt Nam'));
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
  assert.match(approvedFee.summary, /Nộp qua ứng dụng VNeID được miễn lệ phí/);
  assert.match(approvedFee.summary, /chưa xác minh mức thu/);
  assert.match(approvedFee.summary, /chưa có cán bộ xác nhận/);
  assert.doesNotMatch(approvedFee.summary, /15\.000/);
});

test('OFF/OFF default: ANSWER and CLARIFY without display.verifiedFacts when fact blocked show card + DVCQG source link + One-Stop button and zero old suggestion chips', () => {
  assert.deepEqual(resolveDirectAnswerFlags(), {
    compactDirectAnswerEnabled: false,
    publicCatalogCardEnabled: false,
  });
  const offOff = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };

  // 1) Real ANSWER without display.verifiedFacts where TTHC-HT-01 fee is blocked (no timely/60-day basis)
  const answerNoVerifiedFacts: BotReplyContextSignal = {
    answer: 'Thủ tục đăng ký khai sinh thực hiện tại UBND cấp xã. Lệ phí: Miễn lệ phí.',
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
      showCitations: true,
    },
  };
  const compactAns = buildCompactChatAnswer(
    resolveDirectAnswer('Lệ phí đăng ký khai sinh là bao nhiêu?', answerNoVerifiedFacts, {
      flags: offOff,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.equal(compactAns.mode, 'DIRECT_UNVERIFIED_HONEST');
  assert.ok(compactAns.blockedFields.includes('FEE'));
  assert.equal(shouldRenderCompactAnswerCard(compactAns), true);
  assert.equal(compactAns.suggestions.length, 0);
  const ansSrc = compactAns.actions.find((a) => a.id === 'check-official-source');
  const ansOneStop = compactAns.actions.find((a) => a.id === 'open-one-stop-office');
  assert.ok(ansSrc && ansOneStop);
  assert.deepEqual(resolveWebCompactActionTarget(ansSrc!), {
    kind: 'external-url',
    href: 'https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193',
  });
  assert.deepEqual(resolveWebCompactActionTarget(ansOneStop!), { kind: 'one-stop-modal' });

  // 2) Real CLARIFY without display.verifiedFacts (must suppress old suggestion chips and show next-step links)
  const clarifyNoVerifiedFacts: BotReplyContextSignal = {
    answer: 'Hệ thống chưa đủ căn cứ chắc chắn, bạn có thể chọn thủ tục phù hợp bên dưới.',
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
  assert.equal(compactClarify.mode, 'DIRECT_UNVERIFIED_HONEST');
  assert.ok(compactClarify.blockedFields.includes('FEE'));
  assert.equal(shouldRenderCompactAnswerCard(compactClarify), true);
  assert.equal(compactClarify.suggestions.length, 0);
  const clarSrc = compactClarify.actions.find((a) => a.id === 'check-official-source');
  assert.deepEqual(resolveWebCompactActionTarget(clarSrc!), {
    kind: 'external-url',
    href: 'https://vpcp.dichvucong.gov.vn/p/home/dvc-chi-tiet-thu-tuc-dung-chung.html?ma_thu_tuc=1.001193',
  });

  // 3) Mixed ANSWER (TIME verified, FEE blocked) without display.verifiedFacts in OFF/OFF
  const mixedNoVerifiedFacts: BotReplyContextSignal = {
    answer: 'Thời hạn giải quyết: 02 ngày làm việc kể từ khi nhận đủ hồ sơ.',
    abstained: false,
    needsClarification: false,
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
  assert.equal(compactMixed.mode, 'DIRECT_UNVERIFIED_HONEST');
  assert.ok(compactMixed.blockedFields.includes('FEE'));
  assert.equal(shouldRenderCompactAnswerCard(compactMixed), true);
  assert.ok(compactMixed.actions.some((a) => a.id === 'check-official-source'));

  // 4) Non-blocked verified ANSWER under OFF/OFF MUST keep full legacy rendering (shouldRenderCompactAnswerCard === false)
  const verifiedNonBlocked: BotReplyContextSignal = {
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
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: 'TTHC-CR-03',
    },
  };
  const compactVerifiedOff = buildCompactChatAnswer(
    resolveDirectAnswer('Đăng ký tạm trú mất bao lâu?', verifiedNonBlocked, {
      flags: offOff,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.equal(compactVerifiedOff.blockedFields.length, 0);
  assert.equal(shouldRenderCompactAnswerCard(compactVerifiedOff), true);
  assert.match(compactVerifiedOff.summary, /chưa có cán bộ xác nhận/);
});

test('Phase 2b: separates active topic from current-turn intent (HOW_TO with conditions, pure condition refinement, OOS/stats exit, lost vs duration, proxy/remote)', () => {
  // 1) "phí khai sinh bao nhiêu" -> "tôi làm giấy khai sinh đúng hạn" -> "Còn bao lâu?"
  let f = createEmptyChatContextFrame('AG_P_RACHGIA');
  const t1 = advanceContextOnUserInput(f, 'phí khai sinh bao nhiêu', 'AG_P_RACHGIA');
  assert.equal(t1.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.deepEqual(t1.nextFrame.requestedFacts, ['FEE']);
  f = updateContextAfterBotReply(t1.nextFrame, { abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-01' });

  const t2 = advanceContextOnUserInput(f, 'tôi làm giấy khai sinh đúng hạn', 'AG_P_RACHGIA');
  assert.equal(t2.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.equal(t2.nextFrame.requestedFact, null, 'HOW_TO with condition MUST clear old FEE');
  assert.deepEqual(t2.nextFrame.requestedFacts, []);
  assert.equal(t2.nextFrame.confirmedFacts.timely60d, true);
  const c2 = buildCompactChatAnswer(resolveDirectAnswer(t2, { abstained: true, needsClarification: true }, { flags: compactFlags }));
  assert.equal(c2.mode, 'OVERVIEW_COMPACT');
  assert.ok(!c2.summary.includes('https://'), 'Raw URL kept in action button/copyText only');
  f = updateContextAfterBotReply(t2.nextFrame, { abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-01' });

  const t3 = advanceContextOnUserInput(f, 'Còn bao lâu?', 'AG_P_RACHGIA');
  assert.equal(t3.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.deepEqual(t3.nextFrame.requestedFacts, ['TIME']);

  // 2) Pure condition refinement ("đúng hạn thì sao?") preserves FEE & procedure
  const fFee = updateContextAfterBotReply(t1.nextFrame, { abstained: true, needsClarification: true, resolvedProcedureCode: 'TTHC-HT-01' });
  const tCond = advanceContextOnUserInput(fFee, 'đúng hạn thì sao?', 'AG_P_RACHGIA');
  assert.equal(tCond.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-01');
  assert.deepEqual(tCond.nextFrame.requestedFacts, ['FEE']);
  assert.equal(tCond.nextFrame.confirmedFacts.timely60d, true);

  // 3) Topic switch clears old conditions ("timely60d") without deleting new scenario slots
  const tSwitch = advanceContextOnUserInput(t2.nextFrame, 'Mình chỉ có bản photocopy đi chứng thực được không?', 'AG_P_RACHGIA');
  assert.equal(tSwitch.nextFrame.documentInFocus?.procedureCode, 'TTHC-CT-01');
  assert.equal(tSwitch.nextFrame.confirmedFacts.timely60d, undefined);
  assert.equal(tSwitch.nextFrame.confirmedFacts.certificationDocState, 'PHOTOCOPY_OR_PHOTO_ONLY');

  // 4) Internal stats & weather exit previous topic cleanly (even with procedure keyword in stats query)
  const tStats = advanceContextOnUserInput(t1.nextFrame, 'Phường mình tháng này có bao nhiêu hồ sơ khai sinh tồn đọng chưa xử lý?', 'AG_P_RACHGIA');
  assert.equal(tStats.nextFrame.documentInFocus, null);
  assert.equal(tStats.contextResetReason, 'OUT_OF_SCOPE');

  // 5) "mất khoảng bao lâu?" & "Nộp hồ sơ ở đâu?" must NOT misclassify as lost paper or proxy
  const tDuration = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), 'Làm giấy khai sinh mất khoảng bao lâu?', 'AG_P_RACHGIA');
  assert.equal(tDuration.nextFrame.activeScenario, null);
  assert.deepEqual(tDuration.nextFrame.requestedFacts, ['TIME']);

  const tLoc = advanceContextOnUserInput(createEmptyChatContextFrame('AG_P_RACHGIA'), 'Nộp hồ sơ bảo trợ xã hội ở đâu?', 'AG_P_RACHGIA');
  assert.deepEqual(tLoc.nextFrame.requestedFacts, ['LOCATION']);
  assert.equal(tLoc.nextFrame.confirmedFacts.isProxyRequest, undefined);

  // 6) Proxy / remote short guidance works in OFF/OFF too
  const offOff = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
  const cProxy = buildCompactChatAnswer(
    resolveDirectAnswer('Tôi đi làm đăng ký khai tử thay cho bà nội được không?', { abstained: true, needsClarification: true }, { flags: offOff })
  );
  assert.equal(cProxy.mode, 'PROXY_OR_REMOTE_GUIDANCE');
  assert.equal(shouldRenderCompactAnswerCard(cProxy), true);
  assert.ok(cProxy.summary.includes('thân thích') || cProxy.summary.includes('ủy quyền'));
});

test('Post-Phase 2b (A & B): compact HOW_TO in OFF/OFF across 5 procedures & contextless follow-up guard suppressing server guesses', () => {
  const offOff = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
  const opts = { flags: offOff, activeWardScope: 'AG_P_RACHGIA', activeWardName: 'Phường Rạch Giá' };

  // Part A: OFF/OFF HOW_TO produces action-first summary, keeps full docs & legal basis in details, no raw URL in summary
  const howToQueries = [
    { q: 'tôi làm giấy khai sinh đúng hạn', code: 'TTHC-HT-01', docs: 'Giấy chứng sinh' },
    { q: 'tôi muốn đăng ký kết hôn', code: 'TTHC-HT-02', docs: 'Tờ khai đăng ký kết hôn' },
    { q: 'tôi muốn đăng ký tạm trú', code: 'TTHC-CR-03', docs: 'Mẫu CT01' },
    { q: 'tôi muốn chứng thực bản sao từ bản chính', code: 'TTHC-CT-01', docs: 'Bản chính giấy tờ' },
    { q: 'tôi muốn đăng ký khai tử', code: 'TTHC-HT-13', docs: 'Giấy báo tử' },
  ];
  for (const item of howToQueries) {
    const f0 = createEmptyChatContextFrame('AG_P_RACHGIA');
    const rHow = advanceContextOnUserInput(f0, item.q, 'AG_P_RACHGIA');
    const reply5Part: BotReplyContextSignal = {
      answer:
        `1. TÓM TẮT THỦ TỤC:\nHướng dẫn ${item.code}.\n\n` +
        `2. THÀNH PHẦN HỒ SƠ:\n• ${item.docs}.\n• Giấy tờ tùy thân (CCCD/VNeID).\n\n` +
        `3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 02 ngày làm việc.\n\n` +
        `4. NƠI TIẾP NHẬN:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.\n\n` +
        `5. CĂN CỨ PHÁP LÝ:\nLuật hiện hành.`,
      resolvedProcedureCode: item.code,
      citations: [{ chunkCode: `${item.code}_V1`, procedureCode: item.code, wardCode: 'AG_P_RACHGIA', content: item.docs }],
      display: { rawDecision: 'ANSWER', verifiedProcedureCode: item.code, showCitations: true },
    };
    const compact = buildCompactChatAnswer(resolveDirectAnswer(rHow, reply5Part, opts));
    assert.equal(compact.mode, 'OVERVIEW_COMPACT');
    assert.equal(shouldRenderCompactAnswerCard(compact), true);
    assert.ok(/Để làm |Bạn có thể xem hướng dẫn/.test(compact.summary), `Expected action-first lead for ${item.code}: ${compact.summary}`);
    assert.ok(!compact.summary.includes('5. CĂN CỨ PHÁP LÝ'));
    assert.ok(!/https?:\/\//.test(compact.summary));
    assert.ok(!/https?:\/\//.test(compact.ttsShortText));
    assert.doesNotMatch(compact.details || '', /02 ngày làm việc/);
    if (compact.provenance === 'SOURCE_VERIFIED') assert.ok(compact.details);
    const followFrame = updateContextAfterBotReply(rHow.nextFrame, { ...reply5Part, pendingQuestion: compact.pendingQuestion });
    const nextTime = advanceContextOnUserInput(followFrame, 'còn bao lâu?', 'AG_P_RACHGIA');
    assert.equal(nextTime.nextFrame.documentInFocus?.procedureCode, item.code);
    assert.deepEqual(nextTime.nextFrame.requestedFacts, ['TIME']);
  }

  // Part B: Contextless follow-up suppresses backend guess, asks field-specific clarify, then continues on procedure reply
  const guessedServerReply: BotReplyContextSignal = {
    answer: 'Thời hạn giải quyết: 01 ngày làm việc.',
    resolvedProcedureCode: 'TTHC-HT-01',
    citations: [{ chunkCode: 'TTHC-HT-01_C1', procedureCode: 'TTHC-HT-01', wardCode: 'AG_P_RACHGIA', content: '01 ngày làm việc' }],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: 'TTHC-HT-01',
      showCitations: true,
      verifiedFacts: { TIME: { value: '01 ngày làm việc', sourceCode: 'TTHC-HT-01_C1', verified: true, procedureCode: 'TTHC-HT-01', wardScope: 'AG_P_RACHGIA' } },
    },
  };
  let f = createEmptyChatContextFrame('AG_P_RACHGIA');
  const q1 = advanceContextOnUserInput(f, 'vậy mất mấy ngày?', 'AG_P_RACHGIA');
  const c1 = buildCompactChatAnswer(resolveDirectAnswer(q1, guessedServerReply, opts));
  assert.equal(c1.mode, 'NEED_PROCEDURE_CLARIFY');
  assert.equal(c1.suppressGuessedProcedure, true);
  assert.equal(c1.procedureCode, null);
  assert.equal(c1.rawDecision, 'ANSWER', 'Preserve rawDecision cleanly');
  assert.equal(c1.summary, 'Bạn muốn hỏi thời hạn của thủ tục nào?');
  assert.equal(shouldRenderCompactAnswerCard(c1), true);
  f = updateContextAfterBotReply(q1.nextFrame, {
    ...guessedServerReply,
    suppressGuessedProcedure: true,
    pendingQuestion: c1.pendingQuestion,
  });
  assert.equal(f.documentInFocus, null, 'Must NOT attach backend guess to frame');
  const q2 = advanceContextOnUserInput(f, 'đăng ký kết hôn', 'AG_P_RACHGIA');
  assert.equal(q2.nextFrame.documentInFocus?.procedureCode, 'TTHC-HT-02');
  assert.deepEqual(q2.nextFrame.requestedFacts, ['TIME']);

  // Safety priority over contextless query
  const safetyRes = buildCompactChatAnswer(
    resolveDirectAnswer('vậy mất mấy ngày?', {
      answer: 'Yêu cầu bị chặn.',
      abstained: true,
      display: { rawDecision: 'ABSTAIN', permissionDenied: true },
    }, opts)
  );
  assert.equal(safetyRes.mode, 'SAFETY_BLOCKED');

  // Exact procedure name in HOW_TO with backend NEEDS_CONFIRMATION_CONFUSABLE_PAIR & empty citations must keep OVERVIEW_COMPACT guide
  const exactHowToClarify = buildCompactChatAnswer(
    resolveDirectAnswer('tôi muốn đăng ký tạm trú', {
      answer: 'Bạn đang hỏi thủ tục nào?',
      abstained: true,
      needsClarification: true,
      abstentionReason: 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR',
      citations: [],
      suggestions: ['Đăng ký tạm trú', 'Thông báo lưu trú'],
      display: { rawDecision: 'CLARIFY', showProcedureMenu: true },
    }, opts)
  );
  assert.equal(exactHowToClarify.mode, 'OVERVIEW_COMPACT');
  assert.equal(exactHowToClarify.procedureCode, 'TTHC-CR-03');
  assert.match(exactHowToClarify.summary, /đăng ký tạm trú|Công an cấp xã/);
});

console.log('\nanswerFirstMatrix.test.ts complete.');
