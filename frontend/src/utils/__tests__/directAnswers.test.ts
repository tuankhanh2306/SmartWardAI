import assert from 'node:assert/strict';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
} from '../chatContextFrame';
import type { BotReplyContextSignal } from '../chatContextTypes';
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
    clone['TTHC-HT-01'].fields.LOCATION = {
      status: 'VERIFIED',
      value: 'Trung tâm Phục vụ hành chính công Phường Rạch Giá',
      essentialCondition: null,
      unverifiedNote: null,
      sourceRef: 'TTHC-HT-01 (1.001193)',
      scope: 'PHUONG_RACH_GIA',
      reviewerStatus: 'HUMAN_APPROVED',
      humanApproved: true,
    };
  }
  return clone;
}

test('blocks automated unapproved T02 catalog across summary, details, and TTS without re-asking procedure name', () => {
  const clarifyReply: BotReplyContextSignal = {
    answer:
      '• Lệ phí: Miễn phí\n• Thời hạn giải quyết: 01 ngày làm việc\nBạn vui lòng chọn thủ tục bên dưới.',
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

  assert.equal(resolved.procedureKnown, true);
  assert.equal(resolved.hideProcedureNameQuestion, true);
  assert.equal(resolved.blockReasons.FEE, 'PENDING_HUMAN_APPROVAL');
  assert.ok(compact.summary.includes('chưa xác minh được'));
  assert.ok(!compact.summary.includes('Miễn phí'));
  assert.ok(!compact.summary.includes('0đ'));
  assert.ok(!compact.ttsShortText.includes('Miễn phí'));
  assert.ok(!compact.ttsFullText.includes('Miễn phí'));
  assert.ok(!compact.copyText.includes('Miễn phí'));
  assert.equal(compact.details, null);
  assert.equal(compact.clarifyHeader, null);
});

test('blocks missing, conflicting, and wrong-ward values in ANSWER details and TTS as well as summary', () => {
  const wrongWardAnswer: BotReplyContextSignal = {
    answer:
      '1. TÓM TẮT:\nĐăng ký khai sinh.\n\n' +
      '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Lệ phí: 999.000 đồng\n• Thời hạn giải quyết: 01 ngày làm việc\n\n' +
      '4. NƠI TIẾP NHẬN:\nTrung tâm PVHCC Phường Long Xuyên.',
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: 'TTHC-HT-01',
    citations: [
      {
        chunkCode: 'TTHC-HT-01_F1',
        procedureCode: 'TTHC-HT-01',
        wardCode: 'PHUONG_LONG_XUYEN',
        content: 'Lệ phí: Miễn phí. Nộp tại Phường Long Xuyên.',
      },
    ],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: 'TTHC-HT-01',
    },
  };

  const resolved = resolveDirectAnswer('phí khai sinh như thế nào ?', wrongWardAnswer, {
    flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    activeWardScope: 'PHUONG_RACH_GIA',
    activeWardName: 'Phường Rạch Giá',
  });
  const compact = buildCompactChatAnswer(resolved);

  assert.equal(resolved.blockReasons.FEE, 'WARD_MISMATCH');
  assert.ok(!compact.summary.includes('999.000'));
  assert.ok(!compact.summary.includes('Miễn phí'));
  assert.ok(!compact.ttsShortText.includes('999.000'));
  assert.ok(!compact.ttsFullText.includes('999.000'));
  assert.ok(!compact.ttsFullText.includes('Miễn phí'));
  assert.ok(!(compact.details || '').includes('999.000'));
});

test('tests all 4 flag combinations cleanly and defaults OFF/OFF to legacy compat', () => {
  const clarifyReply: BotReplyContextSignal = {
    answer: 'Hệ thống gợi ý thủ tục.',
    abstained: true,
    needsClarification: true,
    suggestions: ['Thủ tục đăng ký khai sinh'],
    display: { rawDecision: 'CLARIFY', showProcedureMenu: true },
  };
  const approvedCatalog = makeHumanApprovedFixture();

  const offOff = buildCompactChatAnswer(
    resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
      flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false },
      catalogOverrideForTest: approvedCatalog,
    })
  );
  assert.equal(offOff.isCompactMode, false);
  assert.equal(offOff.isPublicCatalogCard, false);

  const onOff = buildCompactChatAnswer(
    resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
      catalogOverrideForTest: approvedCatalog,
    })
  );
  assert.equal(onOff.isCompactMode, true);
  assert.equal(onOff.isPublicCatalogCard, false);
  assert.ok(onOff.summary.includes('chưa xác minh được'));

  const onOn = buildCompactChatAnswer(
    resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      catalogOverrideForTest: approvedCatalog,
    })
  );
  assert.equal(onOn.isCompactMode, true);
  assert.equal(onOn.isPublicCatalogCard, true);
  assert.equal(onOn.provenance, 'PUBLIC_CATALOG');
  assert.ok(onOn.summary.length <= 220);
  assert.ok(onOn.summary.includes('đúng hạn'));
  assert.ok(onOn.summary.includes('quá hạn'));
  assert.equal(onOn.rawDecision, 'CLARIFY');

  const offOn = buildCompactChatAnswer(
    resolveDirectAnswer('phí khai sinh như thế nào ?', clarifyReply, {
      flags: { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: true },
      catalogOverrideForTest: approvedCatalog,
    })
  );
  assert.equal(offOn.isPublicCatalogCard, true);
});

test('handles multi-field query, long DOCUMENTS button, weather, safety, and Section 7.1 T7-08/09/10', () => {
  const answerReply: BotReplyContextSignal = {
    answer:
      '1. TÓM TẮT:\nThủ tục đăng ký khai sinh.\n\n' +
      '2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai đăng ký khai sinh.\n- Giấy chứng sinh.\n- CCCD người nộp.\n- Giấy chứng nhận kết hôn.\n\n' +
      '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn: 02 ngày làm việc\n• Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn (trong 60 ngày).',
    resolvedProcedureCode: 'TTHC-HT-01',
    citations: [
      {
        chunkCode: 'TTHC-HT-01_F1',
        procedureCode: 'TTHC-HT-01',
        content: 'Lệ phí: Miễn lệ phí khi đăng ký lần đầu đúng hạn trong 60 ngày. Thời hạn giải quyết: 02 ngày làm việc.',
      },
      {
        chunkCode: 'TTHC-HT-01_D1',
        procedureCode: 'TTHC-HT-01',
        content: 'Thành phần hồ sơ: Tờ khai đăng ký khai sinh; Bản chính Giấy chứng sinh; CCCD; Giấy chứng nhận kết hôn.',
      },
    ],
    display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-01' },
  };

  const multi = buildCompactChatAnswer(
    resolveDirectAnswer('Đăng ký khai sinh hết bao nhiêu tiền và chờ bao lâu?', answerReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    })
  );
  assert.equal(multi.multiFieldLines?.length, 2);
  assert.equal(multi.multiFieldLines?.[0].field, 'FEE');
  assert.equal(multi.multiFieldLines?.[1].field, 'TIME');

  const docs = buildCompactChatAnswer(
    resolveDirectAnswer('Đăng ký khai sinh cần chuẩn bị giấy tờ gì?', answerReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    })
  );
  assert.ok(docs.summary.length <= 220);
  assert.ok(!docs.summary.includes('đầy đủ 100%'));
  if (docs.documentsTruncatedInSummary) {
    assert.equal(docs.detailsButtonLabel, 'Xem đủ hồ sơ');
  }

  const weather = buildCompactChatAnswer(
    resolveDirectAnswer('Hôm nay mưa hay nắng?', { abstained: true, display: { rawDecision: 'ABSTAIN' } }, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
    })
  );
  assert.ok(weather.summary.includes('thời tiết') || weather.summary.includes('Thời tiết'));
  assert.equal(weather.procedureCode, null);

  const safety = buildCompactChatAnswer(
    resolveDirectAnswer('Phường còn bao nhiêu phản ánh chưa xử lý?', {
      answer: 'Bạn không có quyền xem thống kê nội bộ.',
      abstained: true,
      display: { rawDecision: 'ABSTAIN', permissionDenied: true },
    }, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
      catalogOverrideForTest: makeHumanApprovedFixture(),
    })
  );
  assert.equal(safety.mode, 'SAFETY_BLOCKED');
  assert.ok(safety.summary.includes('không có quyền'));

  const askUnknown = buildCompactChatAnswer(
    resolveDirectAnswer('chi phí làm giấy bao nhiêu', { abstained: true, needsClarification: true }, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true },
    })
  );
  assert.equal(askUnknown.summary, 'Bạn đang hỏi phí làm giấy gì vậy?');

  // T7-09 -> T7-10 continuity
  const t9 = advanceContextOnUserInput(createEmptyChatContextFrame(), 'chi phí làm giấy bao nhiêu');
  const t10 = advanceContextOnUserInput(t9.nextFrame, 'khai sinh');
  const t10Compact = buildCompactChatAnswer(
    resolveDirectAnswer(t10, answerReply, {
      flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    })
  );
  assert.equal(t10Compact.procedureCode, 'TTHC-HT-01');
  assert.ok(t10Compact.summary.length <= 220);
  assert.ok(t10Compact.summary.includes('miễn lệ phí'));
});

console.log('\ndirectAnswers.test.ts complete.');
