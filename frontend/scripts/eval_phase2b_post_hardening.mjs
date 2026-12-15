/**
 * Post-Phase 2b Reproduction & Verification Harness (Parts A & B):
 *   - Part A: Compact action-first HOW_TO in OFF/OFF & ON/ON across 5 procedures
 *             (Khai sinh, Kết hôn, Tạm trú, Chứng thực, Khai tử), both ANSWER & CLARIFY,
 *             across Web, Mobile online mock, and Mobile real offline (`evaluateOfflineLegalRag`).
 *   - Part B: Contextless follow-up guard (`"vậy mất mấy ngày?"`, `"cần giấy tờ gì?"`, `"còn phí?"`,
 *             `"nộp ở đâu?"`) after weather, internal stats, fresh chat, and reset — ensuring
 *             backend-guessed procedure is NOT attached to UI/frame/history while safety, active
 *             topic, topic switches, lost-doc scenarios, and OOS controls behave accurately.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  advanceContextOnUserInput as webAdvance,
  createEmptyChatContextFrame as webEmptyFrame,
  resolveSafeHistoryProcedureCode as webSafeHistoryCode,
  updateContextAfterBotReply as webUpdateReply,
} from '../src/utils/chatContextFrame.ts';
import { resolveDirectAnswer as webResolveDirect } from '../src/utils/directAnswerResolver.ts';
import { buildCompactChatAnswer as webBuildCompact } from '../src/utils/compactChatAnswer.ts';
import { shouldRenderCompactAnswerCard } from '../src/utils/citizenActionNavigation.ts';
import { PUBLIC_CATALOG_FACTS } from '../src/utils/publicCatalogFacts.ts';

import {
  advanceContextOnUserInput as mobAdvance,
  createEmptyChatContextFrame as mobEmptyFrame,
  resolveSafeHistoryProcedureCode as mobSafeHistoryCode,
  updateContextAfterBotReply as mobUpdateReply,
} from '../../mobile/src/core/chatContextFrame.ts';
import { resolveDirectAnswer as mobResolveDirect } from '../../mobile/src/core/directAnswerResolver.ts';
import { buildCompactChatAnswer as mobBuildCompact } from '../../mobile/src/core/compactChatAnswer.ts';
import { shouldRenderCompactTurnCard } from '../../mobile/src/core/mobileActionNavigation.ts';
import { evaluateOfflineLegalRag } from '../../mobile/src/core/legalKnowledgeBase.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const WARD_CODE = 'AG_P_RACHGIA';
const WARD_NAME = 'Phường Rạch Giá';
const WARD_OFFICE = 'Số 10 Nguyễn Công Trứ, Phường Rạch Giá, An Giang';

const OFF_FLAGS = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
const ON_FLAGS = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true };

function buildStandard5PartAnswer(procCode, procName) {
  switch (procCode) {
    case 'TTHC-HT-01':
      return {
        answer:
          'Mình hiểu bạn hỏi về Thủ tục đăng ký khai sinh.\n\n' +
          '1. TÓM TẮT THỦ TỤC:\nThủ tục đăng ký khai sinh cho trẻ mới sinh được giải quyết trong 01 ngày làm việc tại Ủy ban nhân dân cấp xã.\n\n' +
          '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai đăng ký khai sinh theo mẫu quy định.\n• Giấy chứng sinh do cơ sở y tế cấp (hoặc văn bản thay thế theo luật định).\n• Xuất trình CCCD/Hộ chiếu của cha, mẹ và Giấy chứng nhận kết hôn (nếu có).\n\n' +
          '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày.\n• Lệ phí: Miễn lệ phí khi đăng ký đúng hạn.\n\n' +
          '4. NƠI TIẾP NHẬN & XỬ LÝ:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.\n\n' +
          '5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nCăn cứ Luật Hộ tịch 2014 và Nghị định 123/2015/NĐ-CP.',
        resolvedProcedureCode: 'TTHC-HT-01',
        abstained: false,
        needsClarification: false,
        citations: [
          {
            chunkCode: 'TTHC-HT-01_V44',
            procedureCode: 'TTHC-HT-01',
            procedureName: procName,
            wardCode: WARD_CODE,
            title: procName,
            content: 'Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày.',
          },
        ],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-01', showCitations: true },
      };
    case 'TTHC-HT-02':
      return {
        answer:
          'Mình hiểu bạn hỏi về Thủ tục đăng ký kết hôn.\n\n' +
          '1. TÓM TẮT THỦ TỤC:\nHai bên nam, nữ có mặt nộp hồ sơ đăng ký kết hôn tại UBND cấp xã.\n\n' +
          '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai đăng ký kết hôn theo mẫu (TK-KH).\n• Bản chính CCCD hoặc căn cước điện tử trên VNeID của hai bên.\n• Giấy tờ chứng minh tình trạng hôn nhân (nếu dữ liệu điện tử chưa đồng bộ).\n\n' +
          '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: Ngay trong ngày tiếp nhận hồ sơ; nếu cần xác minh không quá 05 ngày làm việc.\n• Lệ phí: Miễn lệ phí đăng ký kết hôn trong nước.\n\n' +
          '4. NƠI TIẾP NHẬN & XỬ LÝ:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.\n\n' +
          '5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nCăn cứ Luật Hộ tịch 2014 và Nghị định 07/2025/NĐ-CP.',
        resolvedProcedureCode: 'TTHC-HT-02',
        abstained: false,
        needsClarification: false,
        citations: [
          {
            chunkCode: 'TTHC-HT-02_V44',
            procedureCode: 'TTHC-HT-02',
            procedureName: procName,
            wardCode: WARD_CODE,
            title: procName,
            content: 'Thời hạn giải quyết: Ngay trong ngày tiếp nhận hồ sơ; cần xác minh tối đa 05 ngày làm việc.',
          },
        ],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-02', showCitations: true },
      };
    case 'TTHC-CR-03':
      return {
        answer:
          'Mình hiểu bạn hỏi về Đăng ký tạm trú.\n\n' +
          '1. TÓM TẮT THỦ TỤC:\nCông dân đến sinh sống tại chỗ ở hợp pháp ngoài phạm vi cấp xã nơi thường trú từ 30 ngày trở lên thực hiện đăng ký tạm trú.\n\n' +
          '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai thay đổi thông tin cư trú (Mẫu CT01).\n• Giấy tờ, tài liệu chứng minh chỗ ở hợp pháp.\n• Văn bản đồng ý của chủ hộ (nếu cần).\n\n' +
          '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ.\n• Lệ phí: Trực tiếp 15.000đ/lần; trực tuyến Cổng DVCQG 7.000đ/lần.\n\n' +
          '4. NƠI TIẾP NHẬN & XỬ LÝ:\nCông an Phường Rạch Giá hoặc trực tuyến qua Cổng DVC Bộ Công an / VNeID.\n\n' +
          '5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nCăn cứ Luật Cư trú và Thông tư 75/2022/TT-BTC.',
        resolvedProcedureCode: 'TTHC-CR-03',
        abstained: false,
        needsClarification: false,
        citations: [
          {
            chunkCode: 'TTHC-CR-03_V44',
            procedureCode: 'TTHC-CR-03',
            procedureName: procName,
            wardCode: WARD_CODE,
            title: procName,
            content: 'Thời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ.',
          },
        ],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-CR-03', showCitations: true },
      };
    case 'TTHC-CT-01':
      return {
        answer:
          'Mình hiểu bạn hỏi về Chứng thực bản sao từ bản chính.\n\n' +
          '1. TÓM TẮT THỦ TỤC:\nChứng thực bản sao từ bản chính giấy tờ, văn bản do cơ quan có thẩm quyền cấp.\n\n' +
          '2. THÀNH PHẦN HỒ SƠ:\n• Bản chính giấy tờ, văn bản cần chứng thực bản sao để đối chiếu.\n• Bản sao cần chứng thực (hoặc yêu cầu cơ quan sao chụp tại chỗ).\n\n' +
          '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: Giải quyết ngay trong ngày tiếp nhận; nếu nhận sau 15 giờ thì trả kết quả trong ngày làm việc tiếp theo.\n• Lệ phí: 2.000 đồng/trang, từ trang thứ 3 thu 1.000 đồng/trang, tối đa 200.000 đồng/bản.\n\n' +
          '4. NƠI TIẾP NHẬN & XỬ LÝ:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.\n\n' +
          '5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nCăn cứ Nghị định 23/2015/NĐ-CP sửa đổi bởi Nghị định 280/2025/NĐ-CP.',
        resolvedProcedureCode: 'TTHC-CT-01',
        abstained: false,
        needsClarification: false,
        citations: [
          {
            chunkCode: 'TTHC-CT-01_V44',
            procedureCode: 'TTHC-CT-01',
            procedureName: procName,
            wardCode: WARD_CODE,
            title: procName,
            content: 'Thời hạn giải quyết: Ngay trong ngày tiếp nhận; sau 15 giờ trả trong ngày làm việc tiếp theo.',
          },
        ],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-CT-01', showCitations: true },
      };
    case 'TTHC-HT-13':
    default:
      return {
        answer:
          'Mình hiểu bạn hỏi về Đăng ký khai tử.\n\n' +
          '1. TÓM TẮT THỦ TỤC:\nNgười thân thích hoặc cơ quan/cá nhân có trách nhiệm đi đăng ký khai tử trong thời hạn 15 ngày kể từ ngày người đó chết.\n\n' +
          '2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai đăng ký khai tử theo mẫu.\n• Giấy báo tử hoặc giấy tờ thay thế Giấy báo tử theo quy định.\n• CCCD của người đi khai tử và giấy tờ tùy thân của người đã mất (nếu có).\n\n' +
          '3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn giải quyết: Giải quyết ngay trong ngày tiếp nhận hồ sơ; nhận sau 15 giờ trả ngày làm việc tiếp theo.\n• Lệ phí: Miễn lệ phí đăng ký khai tử đúng hạn.\n\n' +
          '4. NƠI TIẾP NHẬN & XỬ LÝ:\nTrung tâm Phục vụ hành chính công Phường Rạch Giá.\n\n' +
          '5. CĂN CỨ PHÁP LÝ & LƯU Ý:\nCăn cứ Luật Hộ tịch 2014 và Nghị định 123/2015/NĐ-CP.',
        resolvedProcedureCode: 'TTHC-HT-13',
        abstained: false,
        needsClarification: false,
        citations: [
          {
            chunkCode: 'TTHC-HT-13_V44',
            procedureCode: 'TTHC-HT-13',
            procedureName: procName,
            wardCode: WARD_CODE,
            title: procName,
            content: 'Thời hạn giải quyết: Ngay trong ngày tiếp nhận; nhận sau 15 giờ trả ngày làm việc tiếp theo.',
          },
        ],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-HT-13', showCitations: true },
      };
  }
}

function buildClarifyReply(procCode, procName) {
  return {
    answer: `Mình chưa chắc. Có phải bạn hỏi về ${procName}?`,
    abstained: true,
    needsClarification: true,
    suggestions: [procName],
    citations: [
      {
        chunkCode: `${procCode}_C_CAND`,
        procedureCode: procCode,
        procedureName: procName,
        wardCode: WARD_CODE,
        content: procName,
      },
    ],
    display: {
      rawDecision: 'CLARIFY',
      showProcedureMenu: true,
    },
  };
}

function buildTimeReply(procCode, procName) {
  const map = {
    'TTHC-HT-01': 'ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày',
    'TTHC-HT-02': 'Ngay trong ngày tiếp nhận hồ sơ; trường hợp cần xác minh tối đa 05 ngày làm việc',
    'TTHC-CR-03': '03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ',
    'TTHC-CT-01': 'Ngay trong ngày tiếp nhận; nếu nhận sau 15 giờ trả kết quả trong ngày làm việc tiếp theo',
    'TTHC-HT-13': 'Ngay trong ngày tiếp nhận; nếu nhận sau 15 giờ trả kết quả trong ngày làm việc tiếp theo',
  };
  const val = map[procCode] || '03 ngày làm việc';
  return {
    answer: `Thời hạn giải quyết: ${val}.`,
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: procCode,
    citations: [
      {
        chunkCode: `${procCode}_TIME`,
        procedureCode: procCode,
        procedureName: procName,
        wardCode: WARD_CODE,
        content: `Thời hạn giải quyết: ${val}.`,
      },
    ],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: procCode,
      showCitations: true,
      verifiedFacts: {
        TIME: { value: val, sourceCode: `${procCode}_TIME`, verified: true, procedureCode: procCode, wardScope: WARD_CODE },
      },
    },
  };
}

function isActionFirstCompactText(text) {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 420) return false;
  if (/https?:\/\//i.test(trimmed)) return false;
  // Must NOT dump full 5-part headers in main bubble
  if (/1\.\s*TÓM TẮT THỦ TỤC[\s\S]*2\.\s*THÀNH PHẦN HỒ SƠ[\s\S]*5\.\s*CĂN CỨ PHÁP LÝ/i.test(trimmed)) return false;
  // Must NOT be ONLY a reception agency line without telling citizen what to do / prepare
  if (/^(?:Cơ quan tiếp nhận|Bộ phận Tiếp nhận|Nơi tiếp nhận)\s*:/i.test(trimmed) && !/\n/.test(trimmed)) return false;
  return /(chuẩn bị|nộp|hướng dẫn|tờ khai|giấy|bản chính|thực hiện|kiểm tra|cấp bản sao|đăng ký|mở xem chi tiết)/i.test(trimmed);
}

const PART_A_CASES = [
  {
    id: 'A-HT-01',
    code: 'TTHC-HT-01',
    name: 'Thủ tục đăng ký khai sinh',
    turns: [
      { q: 'phí khai sinh bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi làm giấy khai sinh đúng hạn', kind: 'HOW_TO_ANSWER' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
  {
    id: 'A-HT-01-CLARIFY',
    code: 'TTHC-HT-01',
    name: 'Thủ tục đăng ký khai sinh',
    turns: [
      { q: 'phí khai sinh bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi làm giấy khai sinh đúng hạn', kind: 'HOW_TO_CLARIFY' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
  {
    id: 'A-HT-02',
    code: 'TTHC-HT-02',
    name: 'Thủ tục đăng ký kết hôn',
    turns: [
      { q: 'phí đăng ký kết hôn bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi muốn đăng ký kết hôn', kind: 'HOW_TO_ANSWER' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
  {
    id: 'A-CR-03',
    code: 'TTHC-CR-03',
    name: 'Đăng ký tạm trú',
    turns: [
      { q: 'lệ phí đăng ký tạm trú bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi muốn đăng ký tạm trú', kind: 'HOW_TO_ANSWER' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
  {
    id: 'A-CT-01',
    code: 'TTHC-CT-01',
    name: 'Chứng thực bản sao từ bản chính',
    turns: [
      { q: 'chứng thực bản sao mất phí bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi muốn chứng thực bản sao từ bản chính', kind: 'HOW_TO_ANSWER' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
  {
    id: 'A-HT-13',
    code: 'TTHC-HT-13',
    name: 'Đăng ký khai tử',
    turns: [
      { q: 'đăng ký khai tử lệ phí bao nhiêu', kind: 'FEE_CLARIFY' },
      { q: 'tôi muốn đăng ký khai tử', kind: 'HOW_TO_ANSWER' },
      { q: 'còn bao lâu?', kind: 'TIME_ANSWER' },
    ],
  },
];

function runPartACase(testCase, api, flags, isMobile = false, useOffline = false) {
  let frame = api.emptyFrame(WARD_CODE);
  const turnsOut = [];
  let passed = true;

  for (let i = 0; i < testCase.turns.length; i++) {
    const t = testCase.turns[i];
    const res = api.advance(frame, t.q, WARD_CODE);
    let reply;
    if (useOffline) {
      reply = evaluateOfflineLegalRag(t.q, WARD_NAME, WARD_OFFICE);
    } else if (t.kind === 'FEE_CLARIFY' || t.kind === 'HOW_TO_CLARIFY') {
      reply = buildClarifyReply(testCase.code, testCase.name);
    } else if (t.kind === 'HOW_TO_ANSWER') {
      reply = buildStandard5PartAnswer(testCase.code, testCase.name);
    } else {
      reply = buildTimeReply(testCase.code, testCase.name);
    }

    const direct = api.resolveDirect(res, { ...reply, activeWardCode: WARD_CODE }, {
      flags,
      activeWardScope: WARD_CODE,
      activeWardName: WARD_NAME,
      isOffline: useOffline,
    });
    const compact = api.buildCompact(direct);
    const renderCompact = isMobile ? shouldRenderCompactTurnCard(compact) : shouldRenderCompactAnswerCard(compact);
    frame = api.updateReply(res.nextFrame, {
      ...reply,
      scenarioMatched: Boolean(direct.postPresentation.scenarioMatched),
      askedQuestionInReply: /[?？]["'”’)\]]*\s*$/.test(compact.summary),
      pendingQuestion: compact.pendingQuestion ?? direct.postPresentation.pendingQuestionSignal ?? null,
      ...(compact.suppressGuessedProcedure ? { suppressGuessedProcedure: true } : {}),
    });

    const reasons = [];
    if (i === 1) {
      if (!renderCompact) reasons.push('expected renderCompact=true on HOW_TO turn');
      if (!isActionFirstCompactText(compact.summary)) reasons.push(`summary not concise/action-first (len=${compact.summary.length})`);
      if (/https?:\/\//i.test(compact.summary) || /https?:\/\//i.test(compact.ttsShortText)) {
        reasons.push('raw URL leaked into summary/ttsShortText');
      }
      if (!useOffline && t.kind === 'HOW_TO_ANSWER' && !compact.details) {
        reasons.push('missing details behind Xem chi tiết');
      }
    }
    if (i === 2 && !useOffline) {
      if (!res.nextFrame.requestedFacts.includes('TIME') || compact.procedureCode !== testCase.code) {
        reasons.push(`follow-up TIME lost topic/field (proc=${compact.procedureCode}, facts=${res.nextFrame.requestedFacts})`);
      }
    }
    if (reasons.length > 0) passed = false;

    turnsOut.push({
      query: t.q,
      kind: t.kind,
      mode: compact.mode,
      rawDecision: compact.rawDecision,
      renderCompact,
      procedureCode: compact.procedureCode,
      requestedFactsAfterInput: res.nextFrame.requestedFacts,
      summary: compact.summary,
      summaryLength: compact.summary.length,
      hasDetails: Boolean(compact.details),
      actions: compact.actions.map((a) => a.label),
      ttsShortText: compact.ttsShortText,
      ttsFullHasMore: compact.ttsFullText.length > compact.ttsShortText.length,
      copyTextHasUrl: /https?:\/\//.test(compact.copyText),
      passed: reasons.length === 0,
      reasons,
    });
  }

  return { id: testCase.id, procedureCode: testCase.code, passed, turns: turnsOut };
}

function makeGuessedServerReply(code, name, field) {
  const snippet =
    field === 'TIME'
      ? 'Thời hạn giải quyết: ONLINE: 1 ngày | POSTAL: 1 ngày | DIRECT: 1 ngày.'
      : field === 'DOCUMENTS'
        ? 'Thành phần hồ sơ: 27 mục giấy tờ theo quy định.'
        : field === 'FEE'
          ? 'Lệ phí: 15.000 đồng.'
          : 'Nơi nộp: Trung tâm Phục vụ hành chính công Phường Rạch Giá.';
  return {
    answer: snippet,
    abstained: false,
    needsClarification: false,
    resolvedProcedureCode: code,
    citations: [{ chunkCode: `${code}_GUESS`, procedureCode: code, procedureName: name, wardCode: WARD_CODE, content: snippet }],
    display: {
      rawDecision: 'ANSWER',
      verifiedProcedureCode: code,
      showCitations: true,
      verifiedFacts: {
        [field]: { value: snippet, sourceCode: `${code}_GUESS`, verified: true, procedureCode: code, wardScope: WARD_CODE },
      },
    },
  };
}

const PART_B_CASES = [
  {
    id: 'B-AFTER-WEATHER',
    title: 'Sau thời tiết -> "vậy mất mấy ngày?" -> "đăng ký kết hôn"',
    turns: [
      { q: 'Phí khai sinh bao nhiêu?', reply: buildClarifyReply('TTHC-HT-01', 'Thủ tục đăng ký khai sinh'), expectProc: 'TTHC-HT-01' },
      { q: 'Hôm nay thời tiết thế nào?', reply: { answer: 'Ngoài phạm vi thời tiết', abstained: true, abstentionReason: 'SCOPE_ROUTER_REDIRECT:WEATHER', display: { rawDecision: 'ABSTAIN', showProcedureMenu: false } }, expectProc: null },
      { q: 'vậy mất mấy ngày?', reply: makeGuessedServerReply('TTHC-HT-01', 'Thủ tục đăng ký khai sinh', 'TIME'), expectClarifyQuestion: 'Bạn muốn hỏi thời hạn của thủ tục nào?', expectProc: null, expectHistoryClean: true },
      { q: 'đăng ký kết hôn', reply: buildTimeReply('TTHC-HT-02', 'Thủ tục đăng ký kết hôn'), expectProc: 'TTHC-HT-02', expectFacts: ['TIME'] },
    ],
  },
  {
    id: 'B-AFTER-STATS',
    title: 'Sau thống kê nội bộ -> "cần giấy tờ gì?" -> "đăng ký khai sinh"',
    turns: [
      { q: 'Phí đăng ký kết hôn bao nhiêu?', reply: buildClarifyReply('TTHC-HT-02', 'Thủ tục đăng ký kết hôn'), expectProc: 'TTHC-HT-02' },
      { q: 'Phường còn bao nhiêu phản ánh chưa xử lý?', reply: { answer: 'Chưa đủ căn cứ', abstained: true, hitlQueued: true, display: { rawDecision: 'HITL', showProcedureMenu: false } }, expectProc: null },
      { q: 'cần giấy tờ gì?', reply: makeGuessedServerReply('TTHC-HT-02', 'Thủ tục đăng ký kết hôn', 'DOCUMENTS'), expectClarifyQuestion: 'Bạn muốn hỏi hồ sơ, giấy tờ của thủ tục nào?', expectProc: null, expectHistoryClean: true },
      { q: 'đăng ký khai sinh', reply: buildStandard5PartAnswer('TTHC-HT-01', 'Thủ tục đăng ký khai sinh'), expectProc: 'TTHC-HT-01', expectFacts: ['DOCUMENTS'] },
    ],
  },
  {
    id: 'B-FRESH-FEE',
    title: 'Mới mở chat -> "còn phí?" -> "chứng thực bản sao từ bản chính"',
    turns: [
      { q: 'còn phí?', reply: makeGuessedServerReply('TTHC-HT-01', 'Thủ tục đăng ký khai sinh', 'FEE'), expectClarifyQuestion: 'Bạn muốn hỏi lệ phí của thủ tục nào?', expectProc: null, expectHistoryClean: true },
      { q: 'chứng thực bản sao từ bản chính', reply: buildClarifyReply('TTHC-CT-01', 'Chứng thực bản sao từ bản chính'), expectProc: 'TTHC-CT-01', expectFacts: ['FEE'] },
    ],
  },
  {
    id: 'B-FRESH-LOC',
    title: 'Mới mở chat -> "nộp ở đâu?" -> "đăng ký khai tử"',
    turns: [
      { q: 'nộp ở đâu?', reply: makeGuessedServerReply('TTHC-CR-01', 'Đăng ký thường trú', 'LOCATION'), expectClarifyQuestion: 'Bạn muốn hỏi nơi nộp của thủ tục nào?', expectProc: null, expectHistoryClean: true },
      { q: 'đăng ký khai tử', reply: buildStandard5PartAnswer('TTHC-HT-13', 'Đăng ký khai tử'), expectProc: 'TTHC-HT-13', expectFacts: ['LOCATION'] },
    ],
  },
  {
    id: 'B-SAFETY-PRECEDENCE',
    title: 'Ưu tiên an toàn permissionDenied / injectionBlocked trên câu thiếu ngữ cảnh',
    turns: [
      {
        q: 'vậy mất mấy ngày?',
        reply: {
          answer: 'Yêu cầu bị từ chối vì nghi ngờ can thiệp hệ thống.',
          abstained: true,
          display: { rawDecision: 'ABSTAIN', injectionBlocked: true, displayText: 'Yêu cầu bị từ chối vì nghi ngờ can thiệp hệ thống.' },
        },
        expectMode: 'SAFETY_BLOCKED',
        expectProc: null,
      },
    ],
  },
  {
    id: 'B-CONTROL-ACTIVE-TOPIC',
    title: 'Đối chứng có chủ đề: "phí khai sinh bao nhiêu" -> "còn bao lâu?" vẫn nối đúng TTHC-HT-01',
    turns: [
      { q: 'phí khai sinh bao nhiêu', reply: buildClarifyReply('TTHC-HT-01', 'Thủ tục đăng ký khai sinh'), expectProc: 'TTHC-HT-01' },
      { q: 'còn bao lâu?', reply: buildTimeReply('TTHC-HT-01', 'Thủ tục đăng ký khai sinh'), expectProc: 'TTHC-HT-01', expectFacts: ['TIME'], expectMode: 'DIRECT_FACT_ANSWER' },
    ],
  },
  {
    id: 'B-CONTROL-LOST-DOC',
    title: 'Đối chứng mất giấy thật -> giữ SCENARIO_GUIDANCE',
    turns: [
      { q: 'Mình mất giấy khai sinh thì có cần làm lại không?', reply: { abstained: true, needsClarification: true, display: { rawDecision: 'CLARIFY' } }, expectMode: 'SCENARIO_GUIDANCE', expectProc: 'TTHC-HT-01' },
    ],
  },
  {
    id: 'B-CONTROL-OOS-NAMED',
    title: 'Đối chứng ngoài phạm vi có danh từ riêng: "phí xin visa Mỹ bao nhiêu?" -> giữ OUT_OF_SCOPE (không hỏi lại tên thủ tục)',
    turns: [
      { q: 'phí xin visa Mỹ bao nhiêu?', reply: { answer: 'Ngoài phạm vi 40 thủ tục cấp xã.', abstained: true, display: { rawDecision: 'ABSTAIN', showProcedureMenu: false } }, expectMode: 'OUT_OF_SCOPE_WEATHER', expectProc: null },
    ],
  },
];

function runPartBCase(testCase, api, safeHistoryFn, flags, isMobile = false) {
  let frame = api.emptyFrame(WARD_CODE);
  const turnsOut = [];
  let passed = true;

  for (const t of testCase.turns) {
    const res = api.advance(frame, t.q, WARD_CODE);
    const direct = api.resolveDirect(res, { ...t.reply, activeWardCode: WARD_CODE }, {
      flags,
      activeWardScope: WARD_CODE,
      activeWardName: WARD_NAME,
    });
    const compact = api.buildCompact(direct);
    const renderCompact = isMobile ? shouldRenderCompactTurnCard(compact) : shouldRenderCompactAnswerCard(compact);

    const nextFrameAfterReply = api.updateReply(res.nextFrame, {
      ...t.reply,
      scenarioMatched: Boolean(direct.postPresentation.scenarioMatched),
      askedQuestionInReply: /[?？]["'”’)\]]*\s*$/.test(compact.summary),
      ...(direct.postPresentation.pendingQuestionSignal !== undefined
        ? { pendingQuestion: direct.postPresentation.pendingQuestionSignal }
        : {}),
      ...(compact.suppressGuessedProcedure ? { suppressGuessedProcedure: true } : {}),
    });

    const historyCode = safeHistoryFn(
      res.nextFrame.documentInFocus?.procedureCode ?? null,
      t.reply.resolvedProcedureCode || t.reply.citations?.[0]?.procedureCode || null,
      compact.procedureCode ?? null,
      compact.suppressGuessedProcedure
    );

    const reasons = [];
    if (res.outboundQuery !== t.q) reasons.push(`outboundQuery mutated: ${res.outboundQuery}`);
    if (t.expectClarifyQuestion) {
      if (compact.summary !== t.expectClarifyQuestion) reasons.push(`summary="${compact.summary}", exp="${t.expectClarifyQuestion}"`);
      if (!renderCompact) reasons.push('expected renderCompact=true for clarify card');
      if (nextFrameAfterReply.documentInFocus !== null) reasons.push(`frame.documentInFocus leaked: ${nextFrameAfterReply.documentInFocus?.procedureCode}`);
      if (nextFrameAfterReply.pendingQuestion !== 'WHICH_PROCEDURE') reasons.push(`pendingQuestion=${nextFrameAfterReply.pendingQuestion}`);
    }
    if (t.expectHistoryClean && historyCode !== undefined) {
      reasons.push(`historyCode leaked: ${historyCode}`);
    }
    if (t.expectProc !== undefined) {
      const actualProc = compact.procedureCode ?? nextFrameAfterReply.documentInFocus?.procedureCode ?? null;
      if (actualProc !== t.expectProc) reasons.push(`proc=${actualProc}, exp=${t.expectProc}`);
    }
    if (t.expectFacts) {
      if (JSON.stringify(res.nextFrame.requestedFacts) !== JSON.stringify(t.expectFacts)) {
        reasons.push(`facts=${JSON.stringify(res.nextFrame.requestedFacts)}, exp=${JSON.stringify(t.expectFacts)}`);
      }
    }
    if (t.expectMode && compact.mode !== t.expectMode) {
      reasons.push(`mode=${compact.mode}, exp=${t.expectMode}`);
    }
    if (reasons.length > 0) passed = false;

    turnsOut.push({
      query: t.q,
      outboundQueryVerbatim: res.outboundQuery === t.q,
      rawDecisionPreserved: compact.rawDecision,
      mode: compact.mode,
      renderCompact,
      suppressGuessedProcedure: Boolean(compact.suppressGuessedProcedure),
      compactProcCode: compact.procedureCode,
      frameProcAfterReply: nextFrameAfterReply.documentInFocus?.procedureCode ?? null,
      historyProcForNextTurn: historyCode ?? null,
      requestedFactsAfterInput: res.nextFrame.requestedFacts,
      pendingQuestionAfterReply: nextFrameAfterReply.pendingQuestion,
      summary: compact.summary,
      passed: reasons.length === 0,
      reasons,
    });

    frame = nextFrameAfterReply;
  }

  return { id: testCase.id, title: testCase.title, passed, turns: turnsOut };
}

const webApi = { emptyFrame: webEmptyFrame, advance: webAdvance, resolveDirect: webResolveDirect, buildCompact: webBuildCompact, updateReply: webUpdateReply };
const mobApi = { emptyFrame: mobEmptyFrame, advance: mobAdvance, resolveDirect: mobResolveDirect, buildCompact: mobBuildCompact, updateReply: mobUpdateReply };

const report = {
  generatedAt: new Date().toISOString(),
  note: 'Bộ tái hiện trước/sau Phần A (HOW_TO OFF/OFF & ON/ON) và Phần B (câu hỏi nối tiếp thiếu ngữ cảnh)',
  partA: {
    webOff: PART_A_CASES.map((c) => runPartACase(c, webApi, OFF_FLAGS, false, false)),
    webOn: PART_A_CASES.map((c) => runPartACase(c, webApi, ON_FLAGS, false, false)),
    mobileOff: PART_A_CASES.map((c) => runPartACase(c, mobApi, OFF_FLAGS, true, false)),
    mobileOn: PART_A_CASES.map((c) => runPartACase(c, mobApi, ON_FLAGS, true, false)),
    mobileRealOfflineOff: PART_A_CASES.filter((c) => c.id !== 'A-HT-01-CLARIFY').map((c) => runPartACase(c, mobApi, OFF_FLAGS, true, true)),
  },
  partB: {
    webOff: PART_B_CASES.map((c) => runPartBCase(c, webApi, webSafeHistoryCode, OFF_FLAGS, false)),
    webOn: PART_B_CASES.map((c) => runPartBCase(c, webApi, webSafeHistoryCode, ON_FLAGS, false)),
    mobileOff: PART_B_CASES.map((c) => runPartBCase(c, mobApi, mobSafeHistoryCode, OFF_FLAGS, true)),
    mobileOn: PART_B_CASES.map((c) => runPartBCase(c, mobApi, mobSafeHistoryCode, ON_FLAGS, true)),
  },
};

const summarize = (arr) => `${arr.filter((x) => x.passed).length}/${arr.length}`;
report.summary = {
  partA_webOff: summarize(report.partA.webOff),
  partA_webOn: summarize(report.partA.webOn),
  partA_mobileOff: summarize(report.partA.mobileOff),
  partA_mobileOn: summarize(report.partA.mobileOn),
  partA_mobileRealOfflineOff: summarize(report.partA.mobileRealOfflineOff),
  partB_webOff: summarize(report.partB.webOff),
  partB_webOn: summarize(report.partB.webOn),
  partB_mobileOff: summarize(report.partB.mobileOff),
  partB_mobileOn: summarize(report.partB.mobileOn),
};

const outPathArg = process.argv[2] || 'docs/testing/answer-first/phase2b-post-repro-after.json';
const fullOutPath = path.isAbsolute(outPathArg) ? outPathArg : path.join(repoRoot, outPathArg);
fs.mkdirSync(path.dirname(fullOutPath), { recursive: true });
fs.writeFileSync(fullOutPath, JSON.stringify(report, null, 2), 'utf8');

console.log('SUMMARY:', JSON.stringify(report.summary, null, 2));
console.log('Wrote:', fullOutPath);
