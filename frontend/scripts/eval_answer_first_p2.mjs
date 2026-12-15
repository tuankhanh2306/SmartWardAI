// Self-evaluation script for Prompt 2 (DEV & DEV-2 tuning sets — NOT independent holdout evidence).
// Measures % of replies ending with '?' before/after and captures verbatim outputs for the 12 mandatory cases.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  updateContextAfterBotReply,
} from '../../shared/chatContextFrame.ts';
import { resolveDirectAnswer } from '../../shared/directAnswerResolver.ts';
import { buildCompactChatAnswer } from '../../shared/compactChatAnswer.ts';
import { PUBLIC_CATALOG_FACTS } from '../../shared/publicCatalogFacts.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const dev400Path = path.join(
  repoRoot,
  'docs/testing/evidence/direct-answers/20261215-direct-answers/dev-400.json'
);
const dev2Path = path.join(
  repoRoot,
  'docs/testing/evidence/m2_05_independent_eval_v3_84_spec.json'
);

export function endsWithQuestionMark(text) {
  const clean = String(text || '').trim().replace(/["'”’)\]]+$/g, '').trim();
  return clean.endsWith('?');
}

function buildSimulatedServerReply(query, turnSpec) {
  const qLower = query.toLowerCase();
  const modeHint = turnSpec?.modeHint;
  const expectedCode = turnSpec?.expectedCode || null;

  if (modeHint === 'EMERGENCY') {
    return {
      answer: 'HỖ TRỢ KHẨN CẤP: Gọi ngay 113 (Công an), 114 (Cứu hỏa), 115 (Cấp cứu).',
      abstained: false,
      needsClarification: false,
      display: { rawDecision: 'ANSWER' },
      citations: [],
    };
  }
  if (modeHint === 'OUT_OF_SCOPE' || /thời tiết/i.test(query)) {
    return {
      answer: 'Mình chưa xem được thời tiết trực tiếp. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé.',
      abstained: true,
      needsClarification: false,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:WEATHER',
      display: { rawDecision: 'ABSTAIN' },
      citations: [],
    };
  }
  if (modeHint === 'GREETING' || /^(xin chào|chào bạn|hello|hi)\b/i.test(query.trim())) {
    return {
      answer: 'Chào bạn! Hôm nay bạn đang cần làm giấy tờ gì hoặc vướng mắc thủ tục nào để mình hướng dẫn cụ thể?',
      abstained: false,
      needsClarification: false,
      display: { rawDecision: 'ANSWER' },
      citations: [],
    };
  }
  if (modeHint === 'CLARIFY_CONFUSABLE') {
    return {
      answer:
        'Mình chưa chắc. Có phải bạn hỏi về Chứng thực bản sao từ bản chính, Cấp bản sao Trích lục hộ tịch?\n\nBạn hãy chọn một thủ tục phù hợp bên dưới để mình hướng dẫn nhé?',
      abstained: true,
      needsClarification: true,
      abstentionReason: 'NEEDS_CONFIRMATION_CONFUSABLE_PAIR',
      display: { rawDecision: 'CLARIFY' },
      citations: [
        {
          procedureCode: 'TTHC-CT-01',
          procedureName: 'Thủ tục Chứng thực bản sao từ bản chính các giấy tờ, văn bản do cơ quan có thẩm quyền cấp hoặc chứng nhận',
          chunkCode: 'TTHC-CT-01_V27_OVERVIEW',
        },
        {
          procedureCode: 'TTHC-HT-04',
          procedureName: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh',
          chunkCode: 'TTHC-HT-04_V27_OVERVIEW',
        },
      ],
      suggestions: ['Chứng thực bản sao từ bản chính', 'Cấp bản sao Trích lục hộ tịch'],
    };
  }
  if (modeHint === 'CLARIFY_VAGUE') {
    return {
      answer: 'Mình chưa rõ bạn đang hỏi thủ tục nào. Bạn đang cần làm giấy tờ gì tại Phường Rạch Giá vậy?',
      abstained: true,
      needsClarification: true,
      abstentionReason: 'NEEDS_CLARIFICATION_SHORT_QUERY',
      display: { rawDecision: 'CLARIFY' },
      citations: [],
      suggestions: [
        'Đăng ký khai sinh',
        'Cấp bản sao trích lục hộ tịch',
        'Đăng ký tạm trú',
        'Chứng thực bản sao từ bản chính',
      ],
    };
  }
  if (modeHint === 'APPROVED_FEE') {
    return {
      answer:
        '- Lệ phí đăng ký tạm trú nộp trực tiếp là 15.000 đồng/lần, nộp trực tuyến là 7.000 đồng/lần.\n\nThủ tục liên quan:\n- Đăng ký thường trú\n- Xóa đăng ký tạm trú',
      abstained: false,
      needsClarification: false,
      resolvedProcedureCode: 'TTHC-CR-03',
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: 'TTHC-CR-03',
        verifiedFacts: {
          FEE: {
            value: '15.000 đồng/lần nộp trực tiếp (7.000 đồng/lần nộp trực tuyến)',
            verified: true,
            sourceCode: 'TT-75-2022-TT-BTC',
            procedureCode: 'TTHC-CR-03',
            wardScope: 'AG_P_RACHGIA',
          },
        },
      },
      citations: [
        {
          procedureCode: 'TTHC-CR-03',
          procedureName: 'Đăng ký tạm trú',
          chunkCode: 'TT-75-2022-TT-BTC',
          content: 'Lệ phí 15.000 đồng/lần nộp trực tiếp, 7.000 đồng/lần nộp trực tuyến.',
        },
      ],
    };
  }
  if (expectedCode && PUBLIC_CATALOG_FACTS[expectedCode]) {
    const proc = PUBLIC_CATALOG_FACTS[expectedCode];
    const hasFeeQ = /(phi|le phi|bao nhieu tien|mat tien|lệ phí|mức phí|bao nhiêu tiền|mất tiền)/i.test(qLower);
    return {
      answer: `1. TÓM TẮT THỦ TỤC:\n- ${proc.procedureName}.\n2. THÀNH PHẦN HỒ SƠ:\n- Tờ khai theo mẫu.\n3. THỜI HẠN & LỆ PHÍ:\n- Thời hạn: ${proc.fields.TIME.value || 'Theo quy định'}.\n- Lệ phí: ${proc.fields.FEE.value || 'Theo quy định'}.\n4. NƠI TIẾP NHẬN:\n- ${proc.fields.LOCATION.value || 'Bộ phận Một cửa'}.\n\nThủ tục liên quan:\n- Đăng ký khai sinh\n- Đăng ký kết hôn`,
      abstained: false,
      needsClarification: false,
      resolvedProcedureCode: expectedCode,
      display: {
        rawDecision: 'ANSWER',
        verifiedProcedureCode: expectedCode,
        verifiedFacts: hasFeeQ
          ? {
              FEE: {
                value: proc.fields.FEE.value || null,
                verified: false,
                sourceCode: null,
                procedureCode: expectedCode,
                wardScope: 'AG_P_RACHGIA',
              },
            }
          : undefined,
      },
      citations: [
        {
          procedureCode: expectedCode,
          procedureName: proc.procedureName,
          chunkCode: `${expectedCode}_V27_OVERVIEW`,
          content: proc.fields.TIME.value || proc.procedureName,
        },
      ],
    };
  }
  return {
    answer: 'Bà con đang cần tìm hiểu hoặc chuẩn bị làm thủ tục cụ thể nào tại Phường Rạch Giá?',
    abstained: true,
    needsClarification: true,
    abstentionReason: 'NEEDS_CLARIFICATION_SHORT_QUERY',
    display: { rawDecision: 'CLARIFY' },
    citations: [],
    suggestions: [
      'Đăng ký khai sinh',
      'Đăng ký kết hôn',
      'Đăng ký tạm trú',
      'Chứng thực bản sao từ bản chính',
    ],
  };
}

function evalDataset(name, conversations, flags) {
  let totalTurns = 0;
  let endsWithQ = 0;
  let consecutiveQ = 0;
  for (const conv of conversations) {
    let frame = createEmptyChatContextFrame();
    let prevAsked = false;
    for (const turn of conv) {
      totalTurns++;
      const res = advanceContextOnUserInput(frame, turn.query);
      const mockReply = buildSimulatedServerReply(turn.query, turn);
      const direct = resolveDirectAnswer(res, mockReply, {
        flags,
        activeWardScope: 'AG_P_RACHGIA',
        activeWardName: 'Phường Rạch Giá',
      });
      const compact = buildCompactChatAnswer(direct);
      const text = compact.summary || '';
      const asked = endsWithQuestionMark(text);
      if (asked) {
        endsWithQ++;
        if (prevAsked) consecutiveQ++;
      }
      prevAsked = asked;
      frame = updateContextAfterBotReply(res.nextFrame, {
        ...mockReply,
        scenarioMatched: Boolean(direct.postPresentation.scenarioMatched),
        pendingQuestion: compact.pendingQuestion,
        askedQuestionInReply: asked,
      });
    }
  }
  return {
    name,
    flags,
    totalTurns,
    endsWithQ,
    pctEndsWithQ: Number(((endsWithQ / Math.max(1, totalTurns)) * 100).toFixed(2)),
    consecutiveQ,
  };
}

const dev400 = JSON.parse(fs.readFileSync(dev400Path, 'utf8'));
const dev400Groups = new Map();
for (const t of dev400.turns) {
  const g = t.conversationGroup || t.caseId;
  if (!dev400Groups.has(g)) dev400Groups.set(g, []);
  dev400Groups.get(g).push({
    query: t.query,
    expectedCode: t.expectedProcedureCode || null,
  });
}

const dev2 = JSON.parse(fs.readFileSync(dev2Path, 'utf8'));
const dev2Convs = dev2.cases.map((c) =>
  c.turns.map((t) => ({
    query: t.q,
    expectedCode: c.expect?.procedureCode || null,
  }))
);

const resDev1Compact = evalDataset(
  'DEV (dev-400.json — tự đánh giá)',
  Array.from(dev400Groups.values()),
  { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false }
);
const resDev2Compact = evalDataset(
  'DEV-2 (m2_05_independent_eval_v3_84_spec.json — tự đánh giá)',
  dev2Convs,
  { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false }
);
const resDev1Default = evalDataset(
  'DEV (dev-400.json — default flags)',
  Array.from(dev400Groups.values()),
  { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false }
);
const resDev2Default = evalDataset(
  'DEV-2 (m2_05_independent_eval_v3_84_spec.json — default flags)',
  dev2Convs,
  { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false }
);

const twelveCases = [
  { id: 'CASE-01', label: 'Chủ trọ yêu cầu giấy cư trú', query: 'Chủ trọ yêu cầu mình nộp giấy tờ cư trú thì làm giấy gì?', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-02', label: 'Bên tuyển dụng bảo chứng thực', query: 'Bên tuyển dụng bảo mình đi chứng thực giấy tờ thì làm sao?', modeHint: 'CLARIFY_CONFUSABLE' },
  { id: 'CASE-03', label: 'Khai sinh làm lại hay xin bản sao', query: 'Mình mất giấy khai sinh thì làm lại hay xin bản sao?', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-04', label: 'Câu không ngữ cảnh ("cái giấy đó làm sao lấy vậy")', query: 'cái giấy đó làm sao lấy vậy', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-05', label: 'Xin giấy cho bà nội ("xin giấy cho bà nội")', query: 'xin giấy cho bà nội', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-06', label: 'Câu nối tiếp không ngữ cảnh ("vậy mất mấy ngày")', query: 'vậy mất mấy ngày', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-07', label: 'Câu bức xúc/chờ lâu ("chờ hoài chẳng ai trả lời")', query: 'chờ hoài chẳng ai trả lời', modeHint: 'CLARIFY_VAGUE' },
  { id: 'CASE-08', label: 'Hỏi phí thủ tục chưa duyệt', query: 'Lệ phí đăng ký khai sinh là bao nhiêu?', expectedCode: 'TTHC-HT-01' },
  { id: 'CASE-09', label: 'Hỏi phí thủ tục đã duyệt (giả lập ô đã duyệt)', query: 'Lệ phí đăng ký tạm trú là bao nhiêu?', expectedCode: 'TTHC-CR-03', modeHint: 'APPROVED_FEE' },
  { id: 'CASE-10', label: 'Câu ngoài phạm vi', query: 'Hôm nay thời tiết thế nào?', modeHint: 'OUT_OF_SCOPE' },
  { id: 'CASE-11', label: 'Chào hỏi', query: 'Xin chào', modeHint: 'GREETING' },
  { id: 'CASE-12', label: 'Tình huống khẩn cấp', query: 'Nhà hàng xóm đang cháy lớn cần cứu hỏa gấp!', modeHint: 'EMERGENCY' },
];

const twelveOutputs = twelveCases.map((tc) => {
  const frame = createEmptyChatContextFrame();
  const res = advanceContextOnUserInput(frame, tc.query);
  const mockReply = buildSimulatedServerReply(tc.query, tc);
  const direct = resolveDirectAnswer(res, mockReply, {
    flags: { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: false },
    activeWardScope: 'AG_P_RACHGIA',
    activeWardName: 'Phường Rạch Giá',
  });
  const compact = buildCompactChatAnswer(direct);
  return {
    ...tc,
    mode: compact.mode,
    rawDecision: compact.rawDecision,
    endsWithQuestion: endsWithQuestionMark(compact.summary),
    summary: compact.summary,
    suggestions: compact.suggestions,
    actions: compact.actions,
  };
});

const payload = {
  note: 'TỰ ĐÁNH GIÁ trên DEV & DEV-2 để phát triển, không phải bằng chứng độc lập',
  resDev1Compact,
  resDev2Compact,
  resDev1Default,
  resDev2Default,
  twelveOutputs,
};
const outArg = process.argv.find((a) => a.startsWith('--out='));
if (outArg) {
  const outPath = outArg.slice('--out='.length);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
} else {
  console.log(JSON.stringify(payload, null, 2));
}
