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

test('formats Vietnamese channels, informative OVERVIEW, compact LOCATION/SCENARIO, and unified unverified birth fee', () => {
  const cfBlobReply: BotReplyContextSignal = {
    answer:
      'Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh.\n\n' +
      '1. TÓM TẮT THỦ TỤC:\nThủ tục đăng ký khai sinh cho trẻ mới sinh được giải quyết trong 01 ngày làm việc tại Ủy ban nhân dân cấp xã.\n\n' +
      '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày. Mức phí/lệ phí: Miễn phí / Không thu lệ phí.\n\n' +
      '4. NƠI TIẾP NHẬN:\nUBND Phường Rạch Giá, Tỉnh An Giang — Đường Nguyễn Trung Trực, Trung tâm Rạch Giá.',
    resolvedProcedureCode: 'TTHC-HT-01',
    citations: [
      {
        chunkCode: 'TTHC-HT-01_V1',
        procedureCode: 'TTHC-HT-01',
        wardCode: 'AG_P_RACHGIA',
        content:
          'Thủ tục: Thủ tục đăng ký khai sinh. Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày. Mức phí/lệ phí: Miễn phí / Không thu lệ phí.',
      },
    ],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: 'TTHC-HT-01',
      verifiedFacts: {
        TIME: {
          value: 'Thủ tục: Thủ tục đăng ký khai sinh. Cơ quan có thẩm quyền giải quyết: Bộ Tư pháp. Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày. Mức phí/lệ phí: Miễn phí / Không thu lệ phí.',
          sourceCode: 'TTHC-HT-01_V1',
          verified: true,
          procedureCode: 'TTHC-HT-01',
          wardScope: 'AG_P_RACHGIA',
        },
        LOCATION: {
          value:
            'UBND Phường Rạch Giá, Tỉnh An Giang — Đường Nguyễn Trung Trực, Trung tâm Rạch Giá, Tỉnh An Giang (- Cơ quan tiếp nhận & trả kết quả: Trung tâm Phục vụ hành chính công cấp xã (NĐ 118/2025, sửa đổi bởi NĐ 367/2025 & NĐ 309/2026). - Cơ quan thẩm định & ký kết quả: Công chức chuyên môn thẩm định → Lãnh đạo UBND cấp xã ký duyệt.)',
          sourceCode: 'TTHC-HT-01_V1',
          verified: true,
          procedureCode: 'TTHC-HT-01',
          wardScope: 'AG_P_RACHGIA',
        },
        FEE: {
          value: 'Miễn phí / Không thu lệ phí',
          sourceCode: 'TTHC-HT-01_V1',
          verified: true,
          procedureCode: 'TTHC-HT-01',
          wardScope: 'AG_P_RACHGIA',
        },
      },
    },
  };

  const compactFlags = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false };

  const timeCompact = buildCompactChatAnswer(
    resolveDirectAnswer('còn bao lâu? khai sinh', cfBlobReply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(timeCompact.summary.length <= 220);
  assert.ok(!/\b(?:ONLINE|POSTAL|DIRECT)\b/.test(timeCompact.summary));
  assert.ok(timeCompact.summary.includes('trực tiếp') && timeCompact.summary.includes('trực tuyến'));
  assert.ok(!/Miễn phí/i.test(timeCompact.summary));

  const locCompact = buildCompactChatAnswer(
    resolveDirectAnswer('nộp ở đâu? khai sinh', cfBlobReply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(locCompact.summary.length <= 220);
  assert.ok(locCompact.details && locCompact.details.includes('Trung tâm Phục vụ hành chính công'));
  assert.equal(locCompact.essentialConditions.length, 0);

  // Contextless follow-up without topic MUST ask for procedure name instead of adopting backend guess
  const contextlessTime = buildCompactChatAnswer(
    resolveDirectAnswer('còn bao lâu?', cfBlobReply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.equal(contextlessTime.mode, 'NEED_PROCEDURE_CLARIFY');
  assert.equal(contextlessTime.suppressGuessedProcedure, true);
  assert.equal(contextlessTime.procedureCode, null);
  assert.equal(contextlessTime.summary, 'Bạn muốn hỏi thời hạn của thủ tục nào?');

  const feeUnverified = buildCompactChatAnswer(
    resolveDirectAnswer('chi phí làm giấy bao nhiêu khai sinh', cfBlobReply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(!feeUnverified.summary.includes('xác minh đủ mức lệ phí miễn'));
  assert.ok(!/miễn lệ phí|Miễn phí|0đ/i.test(feeUnverified.summary));
  assert.ok(feeUnverified.summary.includes('chưa xác minh được mức lệ phí'));

  const overview = buildCompactChatAnswer(
    resolveDirectAnswer('Đăng ký khai sinh', cfBlobReply, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.ok(!overview.summary.startsWith('Mình hiểu bạn hỏi về'));
  assert.ok(overview.summary.includes('01 ngày làm việc') || overview.summary.includes('Ủy ban nhân dân cấp xã'));

  // T7-08 scenario compact + full details + TTS/Copy
  const f1 = createEmptyChatContextFrame('AG_P_RACHGIA');
  const r6 = advanceContextOnUserInput(f1, 'Đăng ký khai sinh', 'AG_P_RACHGIA');
  const r8 = advanceContextOnUserInput(r6.nextFrame, 'không, mình xin bản sao', 'AG_P_RACHGIA');
  const sc8 = buildCompactChatAnswer(
    resolveDirectAnswer(r8, { abstained: true, needsClarification: true }, {
      flags: compactFlags,
      activeWardScope: 'AG_P_RACHGIA',
      activeWardName: 'Phường Rạch Giá',
    })
  );
  assert.equal(sc8.mode, 'SCENARIO_GUIDANCE');
  assert.ok(sc8.summary.length <= 220);
  assert.ok(sc8.summary.endsWith('?'));
  assert.equal(sc8.detailsButtonLabel, 'Xem đủ hướng dẫn');
  assert.ok((sc8.details || '').length > 400);
  assert.equal(sc8.ttsShortText, sc8.summary);
  assert.equal(sc8.ttsFullText, sc8.details);
  assert.equal(sc8.copyText, sc8.details);
  assert.ok(sc8.sourceRefs.every((s) => s.kind !== 'RAG_VERIFIED'), 'Scenario sources never mislabeled as RAG_VERIFIED');

  // Exact ON/OFF user probes: must NEVER truncate mid-word ("2 điều.", "chưa xuất.") or lowercase after period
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
    assert.ok(!cP.summary.includes('2 điều.'), `No mid-word slice: ${cP.summary}`);
    assert.ok(!cP.summary.includes('chưa xuất.'), `No mid-word period slice: ${cP.summary}`);
    assert.ok(!/\.\s+[a-zà-ỹ]/.test(cP.summary), `No lowercase continuation after period: ${cP.summary}`);
    const openCount = (cP.summary.match(/\(/g) || []).length;
    const closeCount = (cP.summary.match(/\)/g) || []).length;
    assert.equal(openCount, closeCount, `Balanced parentheses in: ${cP.summary}`);
    assert.ok(cP.sourceRefs.every((s) => s.kind !== 'RAG_VERIFIED'), 'Scenario legalSources use SCENARIO_LEGAL_BASIS');
  }
});

console.log('\ndirectAnswers.test.ts complete.');
