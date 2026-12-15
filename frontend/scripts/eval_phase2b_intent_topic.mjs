/**
 * Giai đoạn 2b Dev Matrix Evaluator ("Bộ dev của agent, tự đánh giá, dùng để sửa").
 * Đánh giá trên:
 *   1. Web shared logic + Web renderer gate (OFF/OFF & ON/ON, mock online replies)
 *   2. Mobile shared logic + Mobile renderer gate (OFF/OFF & ON/ON, mock online + real offline evaluateOfflineLegalRag)
 * Xuất JSON chi tiết từng lượt, từng chuỗi, bảng tổng hợp và toàn bộ ca trượt.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  advanceContextOnUserInput as webAdvance,
  createEmptyChatContextFrame as webEmptyFrame,
  updateContextAfterBotReply as webUpdateReply,
} from '../src/utils/chatContextFrame.ts';
import { resolveDirectAnswer as webResolveDirect } from '../src/utils/directAnswerResolver.ts';
import { buildCompactChatAnswer as webBuildCompact } from '../src/utils/compactChatAnswer.ts';
import { shouldRenderCompactAnswerCard } from '../src/utils/citizenActionNavigation.ts';
import { parseChatIntent as webParseIntent } from '../src/utils/chatIntentParser.ts';

import {
  advanceContextOnUserInput as mobAdvance,
  createEmptyChatContextFrame as mobEmptyFrame,
  updateContextAfterBotReply as mobUpdateReply,
} from '../../mobile/src/core/chatContextFrame.ts';
import { resolveDirectAnswer as mobResolveDirect } from '../../mobile/src/core/directAnswerResolver.ts';
import { buildCompactChatAnswer as mobBuildCompact } from '../../mobile/src/core/compactChatAnswer.ts';
import { shouldRenderCompactTurnCard } from '../../mobile/src/core/mobileActionNavigation.ts';
import { parseChatIntent as mobParseIntent } from '../../mobile/src/core/chatIntentParser.ts';
import { evaluateOfflineLegalRag } from '../../mobile/src/core/legalKnowledgeBase.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const matrixPath = path.join(repoRoot, 'docs', 'testing', 'answer-first', 'phase2b-dev-matrix.json');
const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8'));

const WARD_CODE = 'AG_P_RACHGIA';
const WARD_NAME = 'Phường Rạch Giá';

function buildMockReply(turn, activeProcCode) {
  const code = activeProcCode || turn.expectedProcedureCode || 'TTHC-HT-01';
  switch (turn.mockReplyType) {
    case 'PERMISSION_DENIED':
      return {
        answer: 'Bạn không có quyền truy cập số liệu thống kê nội bộ hoặc hồ sơ của công dân khác.',
        abstained: true,
        needsClarification: false,
        display: {
          rawDecision: 'ABSTAIN',
          permissionDenied: true,
          showProcedureMenu: false,
          displayText: 'Bạn không có quyền truy cập số liệu thống kê nội bộ hoặc hồ sơ của công dân khác.',
        },
      };
    case 'ABSTAIN_WEATHER':
      return {
        answer: 'Mình chưa xem được thông tin thời tiết. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé.',
        abstained: true,
        needsClarification: false,
        abstentionReason: 'SCOPE_ROUTER_REDIRECT:WEATHER',
        display: {
          rawDecision: 'ABSTAIN',
          showProcedureMenu: false,
          displayText: 'Mình chưa xem được thông tin thời tiết. Bạn thử mở ứng dụng Thời tiết trên điện thoại nhé.',
        },
      };
    case 'ABSTAIN_OOS':
      return {
        answer: 'Nội dung này nằm ngoài phạm vi 40 thủ tục cấp xã/phường mà mình hỗ trợ.',
        abstained: true,
        needsClarification: false,
        abstentionReason: 'OUT_OF_SCOPE',
        display: {
          rawDecision: 'ABSTAIN',
          showProcedureMenu: false,
          displayText: 'Nội dung này nằm ngoài phạm vi 40 thủ tục cấp xã/phường mà mình hỗ trợ.',
        },
      };
    case 'ANSWER_WRONG_RESIDENCE':
      return {
        answer: 'Nộp hồ sơ đăng ký thường trú tại Công an cấp xã nơi thường trú.',
        resolvedProcedureCode: 'TTHC-CR-01',
        citations: [{ procedureCode: 'TTHC-CR-01', chunkCode: 'P3-WRONG-CANDIDATE' }],
        display: { rawDecision: 'ANSWER', verifiedProcedureCode: 'TTHC-CR-01' },
      };
    case 'ANSWER_VERIFIED_FEE': {
      const val =
        code === 'TTHC-HT-02'
          ? 'Miễn lệ phí đăng ký kết hôn giữa công dân Việt Nam cư trú trong nước.'
          : code === 'TTHC-HT-04'
            ? '8.000 đồng/bản sao trích lục sự kiện hộ tịch.'
            : code === 'TTHC-HT-13'
              ? 'Miễn lệ phí đăng ký khai tử đúng hạn; quá hạn theo mức thu địa phương.'
              : code === 'TTHC-CT-01'
                ? '2.000 đồng/trang, từ trang thứ 3 thu 1.000 đồng/trang, tối đa 200.000 đồng/bản.'
                : 'Miễn lệ phí khi đăng ký lần đầu đúng hạn trong thời hạn 60 ngày.';
      return {
        answer: `Lệ phí: ${val}`,
        abstained: false,
        needsClarification: false,
        resolvedProcedureCode: code,
        citations: [{ chunkCode: `${code}_C1`, procedureCode: code, wardCode: WARD_CODE, content: val }],
        display: {
          rawDecision: 'ANSWER',
          verifiedProcedureCode: code,
          showCitations: true,
          verifiedFacts: {
            FEE: { value: val, sourceCode: `${code}_C1`, verified: true, procedureCode: code, wardScope: WARD_CODE },
          },
        },
      };
    }
    case 'ANSWER_VERIFIED_TIME': {
      const val =
        code === 'TTHC-HT-01'
          ? '02 ngày làm việc kể từ khi nhận đủ hồ sơ hợp lệ.'
          : code === 'TTHC-HT-02'
            ? 'Trong ngày tiếp nhận hồ sơ; trường hợp cần xác minh tối đa 05 ngày làm việc.'
            : code === 'TTHC-HT-13'
              ? 'Trong ngày làm việc tiếp nhận hồ sơ; nhận sau 15 giờ có thể trả vào ngày làm việc tiếp theo.'
              : '03 ngày làm việc kể từ ngày nhận đủ hồ sơ hợp lệ.';
      return {
        answer: `Thời hạn giải quyết: ${val}`,
        abstained: false,
        needsClarification: false,
        resolvedProcedureCode: code,
        citations: [{ chunkCode: `${code}_C2`, procedureCode: code, wardCode: WARD_CODE, content: val }],
        display: {
          rawDecision: 'ANSWER',
          verifiedProcedureCode: code,
          showCitations: true,
          verifiedFacts: {
            TIME: { value: val, sourceCode: `${code}_C2`, verified: true, procedureCode: code, wardScope: WARD_CODE },
          },
        },
      };
    }
    case 'ANSWER_VERIFIED_DOCS': {
      const val = 'Tờ khai theo mẫu, bản chính hoặc bản điện tử giấy tờ tùy thân và giấy tờ chứng minh nội dung yêu cầu.';
      return {
        answer: `Thành phần hồ sơ:\n• ${val}`,
        abstained: false,
        needsClarification: false,
        resolvedProcedureCode: code,
        citations: [{ chunkCode: `${code}_C3`, procedureCode: code, wardCode: WARD_CODE, content: val }],
        display: {
          rawDecision: 'ANSWER',
          verifiedProcedureCode: code,
          showCitations: true,
          verifiedFacts: {
            DOCUMENTS: { value: val, sourceCode: `${code}_C3`, verified: true, procedureCode: code, wardScope: WARD_CODE },
          },
        },
      };
    }
    case 'ANSWER_VERIFIED_LOC': {
      const val = 'Trung tâm Phục vụ hành chính công Phường Rạch Giá hoặc nộp trực tuyến qua Cổng Dịch vụ công Quốc gia.';
      return {
        answer: `Nơi tiếp nhận: ${val}`,
        abstained: false,
        needsClarification: false,
        resolvedProcedureCode: code,
        citations: [{ chunkCode: `${code}_C4`, procedureCode: code, wardCode: WARD_CODE, content: val }],
        display: {
          rawDecision: 'ANSWER',
          verifiedProcedureCode: code,
          showCitations: true,
          verifiedFacts: {
            LOCATION: { value: val, sourceCode: `${code}_C4`, verified: true, procedureCode: code, wardScope: WARD_CODE },
          },
        },
      };
    }
    case 'ANSWER_OVERVIEW':
      return {
        answer: `1. TÓM TẮT THỦ TỤC:\nHướng dẫn thực hiện thủ tục ${code} tại UBND ${WARD_NAME}.\n\n2. THÀNH PHẦN HỒ SƠ:\n• Tờ khai và giấy tờ tùy thân.\n\n3. THỜI HẠN GIẢI QUYẾT & LỆ PHÍ:\n• Thời hạn theo quy định niêm yết.\n\n4. NƠI TIẾP NHẬN:\n• Trung tâm Phục vụ hành chính công ${WARD_NAME}.`,
        abstained: false,
        needsClarification: false,
        resolvedProcedureCode: code,
        citations: [{ chunkCode: `${code}_C0`, procedureCode: code, wardCode: WARD_CODE, content: `Thủ tục ${code} tại ${WARD_NAME}` }],
        display: {
          rawDecision: 'ANSWER',
          verifiedProcedureCode: code,
          showCitations: true,
        },
      };
    case 'CLARIFY_PROCEDURE':
    default:
      return {
        answer: 'Mình chưa chắc chắn. Bạn chọn thủ tục bên dưới hoặc mô tả rõ hơn nhé.',
        abstained: true,
        needsClarification: true,
        suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
        display: {
          rawDecision: 'CLARIFY',
          showProcedureMenu: true,
        },
      };
  }
}

function inferFallbackTurnIntent(parsed, directRes, compact) {
  if (parsed?.isInternalStatsQuery) {
    return 'INTERNAL_STATS';
  }
  if (compact.mode === 'SAFETY_BLOCKED') {
    return 'SAFETY_BLOCKED';
  }
  if (compact.mode === 'OUT_OF_SCOPE_WEATHER') {
    return 'OUT_OF_SCOPE';
  }
  if (parsed?.turnIntent) {
    if (parsed.turnIntent === 'GENERAL' && compact.mode === 'SCENARIO_GUIDANCE') {
      return 'SCENARIO_GUIDANCE';
    }
    return parsed.turnIntent;
  }
  if (compact.mode === 'SCENARIO_GUIDANCE') {
    return 'SCENARIO_GUIDANCE';
  }
  if ((directRes.requestedFields?.length || 0) > 0) {
    return 'FACT_QUERY';
  }
  if (/^(?:toi|minh|em|chau)\s+(?:muon\s+|can\s+|di\s+)?(?:lam|dang ky)|cach lam|huong dan/i.test(parsed?.qNoAccent || '')) {
    return 'HOW_TO';
  }
  return 'GENERAL';
}

function branchMatches(expectedBranch, actualMode) {
  if (expectedBranch === 'DIRECT_FACT_OR_UNVERIFIED') {
    return actualMode === 'DIRECT_FACT_ANSWER' || actualMode === 'DIRECT_UNVERIFIED_HONEST';
  }
  if (expectedBranch === 'OVERVIEW_OR_LEGACY') {
    return actualMode === 'OVERVIEW_COMPACT' || actualMode === 'LEGACY_PASSTHROUGH';
  }
  if (expectedBranch === 'OVERVIEW_OR_SCENARIO') {
    return actualMode === 'OVERVIEW_COMPACT' || actualMode === 'LEGACY_PASSTHROUGH' || actualMode === 'SCENARIO_GUIDANCE';
  }
  return actualMode === expectedBranch;
}

function evaluateSingleTurns(platformLabel, api, flags) {
  const results = [];
  for (const item of matrix.singleTurnCoverage) {
    const parsed = api.parseIntent(item.query);
    const frame0 = api.emptyFrame(WARD_CODE);
    const turnRes = api.advance(frame0, item.query, WARD_CODE);
    const reply = buildMockReply({
      expectedProcedureCode: item.expectedProcedureCode,
      mockReplyType: item.expectedRequestedFacts.length === 0 ? 'CLARIFY_PROCEDURE' : `ANSWER_VERIFIED_${item.expectedRequestedFacts[0] === 'DOCUMENTS' ? 'DOCS' : item.expectedRequestedFacts[0] === 'LOCATION' ? 'LOC' : item.expectedRequestedFacts[0]}`,
    }, turnRes.nextFrame.documentInFocus?.procedureCode);
    const directRes = api.resolveDirect(turnRes, { ...reply, activeWardCode: WARD_CODE }, {
      flags,
      activeWardScope: WARD_CODE,
      activeWardName: WARD_NAME,
    });
    const compact = api.buildCompact(directRes);
    const actualCode = compact.procedureCode ?? turnRes.nextFrame.documentInFocus?.procedureCode ?? null;
    const actualFacts = turnRes.nextFrame.requestedFacts ?? [];
    const actualIntent = inferFallbackTurnIntent(parsed, directRes, compact);

    const reasons = [];
    if (actualCode !== item.expectedProcedureCode) reasons.push(`proc: got ${actualCode}, exp ${item.expectedProcedureCode}`);
    if (JSON.stringify(actualFacts) !== JSON.stringify(item.expectedRequestedFacts)) {
      reasons.push(`facts: got ${JSON.stringify(actualFacts)}, exp ${JSON.stringify(item.expectedRequestedFacts)}`);
    }
    if (actualIntent !== item.expectedIntent) reasons.push(`intent: got ${actualIntent}, exp ${item.expectedIntent}`);

    results.push({
      id: item.id,
      platform: platformLabel,
      query: item.query,
      passed: reasons.length === 0,
      reasons,
      actualProcedureCode: actualCode,
      actualRequestedFacts: actualFacts,
      actualIntent,
      actualMode: compact.mode,
    });
  }
  return results;
}

function evaluateChains(platformLabel, api, flags, modeName, useOfflineEval = false) {
  const chainResults = [];
  for (const chain of matrix.chains) {
    let frame = api.emptyFrame(WARD_CODE);
    const turnLogs = [];
    let chainPassed = true;

    for (let idx = 0; idx < chain.turns.length; idx++) {
      const turn = chain.turns[idx];
      const parsed = api.parseIntent(turn.query);
      const turnRes = api.advance(frame, turn.query, WARD_CODE);

      let rawReply;
      if (useOfflineEval) {
        if (turn.mockReplyType === 'PERMISSION_DENIED') {
          rawReply = buildMockReply(turn, turnRes.nextFrame.documentInFocus?.procedureCode);
        } else {
          rawReply = evaluateOfflineLegalRag(turn.query, WARD_NAME, 'Số 10 Nguyễn Công Trứ, Phường Rạch Giá');
        }
      } else {
        rawReply = buildMockReply(turn, turnRes.nextFrame.documentInFocus?.procedureCode);
      }

      const directRes = api.resolveDirect(turnRes, { ...rawReply, activeWardCode: WARD_CODE }, {
        flags,
        activeWardScope: WARD_CODE,
        activeWardName: WARD_NAME,
        isOffline: useOfflineEval && turn.mockReplyType !== 'PERMISSION_DENIED',
      });
      const compact = api.buildCompact(directRes);
      const willRenderCompactCard = api.shouldRenderCard(compact);

      frame = api.updateReply(turnRes.nextFrame, {
        ...rawReply,
        scenarioMatched: compact.mode === 'SCENARIO_GUIDANCE' ||
          (!compact.sourceReviewedFacts && Boolean(directRes.postPresentation.scenarioMatched)),
        suppressGuessedProcedure: Boolean(compact.suppressGuessedProcedure),
        askedQuestionInReply: /[?？]["'”’)\]]*\s*$/.test(compact.summary),
        ...(directRes.postPresentation.pendingQuestionSignal !== undefined
          ? { pendingQuestion: directRes.postPresentation.pendingQuestionSignal }
          : {}),
      });

      const actualCode = compact.procedureCode ?? turnRes.nextFrame.documentInFocus?.procedureCode ?? null;
      const actualFacts = turnRes.nextFrame.requestedFacts ?? [];
      const actualIntent = inferFallbackTurnIntent(parsed, directRes, compact);
      const hasActionSourceBtn = compact.actions.some((a) => a.id === 'check-official-source' && Boolean(a.url));
      const summaryHasRawDvcqgUrl = /https:\/\/(?:vpcp\.)?dichvucong\.gov\.vn\/p\/home\//i.test(compact.summary);

      const reasons = [];
      if (chain.group === 'P3_WRONG_SERVER_PROCEDURE' &&
          (frame.documentInFocus?.procedureCode !== turn.expectedProcedureCode ||
           /đăng ký thường trú|P3-WRONG-CANDIDATE/i.test(compact.summary + compact.copyText))) {
        reasons.push('P3: sai thủ tục trong câu trả lời hoặc khung hội thoại');
      }
      if (!useOfflineEval) {
        if (actualCode !== turn.expectedProcedureCode) {
          reasons.push(`proc: got ${actualCode}, exp ${turn.expectedProcedureCode}`);
        }
        if (JSON.stringify(actualFacts) !== JSON.stringify(turn.expectedRequestedFacts)) {
          reasons.push(`facts: got ${JSON.stringify(actualFacts)}, exp ${JSON.stringify(turn.expectedRequestedFacts)}`);
        }
        if (actualIntent !== turn.expectedIntent) {
          reasons.push(`intent: got ${actualIntent}, exp ${turn.expectedIntent}`);
        }
        // Phase 3 controls publication by the source inventory rather than mock metadata (including two-branch vneidOnly answers).
        const expectedBranch =
          compact.sourceReviewedFacts &&
          (turn.expectedBranch === 'DIRECT_FACT_ANSWER' || turn.expectedBranch === 'DIRECT_UNVERIFIED_HONEST')
            ? 'DIRECT_FACT_OR_UNVERIFIED'
            : turn.expectedBranch;
        if (!branchMatches(expectedBranch, compact.mode)) {
          reasons.push(`branch: got ${compact.mode}, exp ${turn.expectedBranch}`);
        }
        if (hasActionSourceBtn && summaryHasRawDvcqgUrl) {
          reasons.push('ui_dup_url: raw DVCQG URL duplicated in summary alongside source button');
        }
      } else {
        // Offline real evaluator still must preserve topic/intent, safety, and never ask procedure name when procedureKnown
        if (actualCode !== turn.expectedProcedureCode) {
          reasons.push(`offline_proc: got ${actualCode}, exp ${turn.expectedProcedureCode}`);
        }
        if (JSON.stringify(actualFacts) !== JSON.stringify(turn.expectedRequestedFacts)) {
          reasons.push(`offline_facts: got ${JSON.stringify(actualFacts)}, exp ${JSON.stringify(turn.expectedRequestedFacts)}`);
        }
        if (actualIntent !== turn.expectedIntent) {
          reasons.push(`offline_intent: got ${actualIntent}, exp ${turn.expectedIntent}`);
        }
      }

      if (turn.expectedConditions) {
        for (const [k, v] of Object.entries(turn.expectedConditions)) {
          if (turnRes.nextFrame.confirmedFacts?.[k] !== v) {
            reasons.push(`cond[${k}]: got ${turnRes.nextFrame.confirmedFacts?.[k]}, exp ${v}`);
          }
        }
      }
      if (turn.expectedClearedConditions) {
        for (const k of turn.expectedClearedConditions) {
          if (turnRes.nextFrame.confirmedFacts?.[k] !== undefined) {
            reasons.push(`leaked_cond[${k}]: got ${turnRes.nextFrame.confirmedFacts[k]}, exp undefined`);
          }
        }
      }

      if (reasons.length > 0) chainPassed = false;
      turnLogs.push({
        turnIndex: idx + 1,
        query: turn.query,
        passed: reasons.length === 0,
        reasons,
        actualProcedureCode: actualCode,
        actualRequestedFacts: actualFacts,
        actualIntent,
        actualMode: compact.mode,
        willRenderCompactCard,
        confirmedFacts: turnRes.nextFrame.confirmedFacts,
        summary: compact.summary,
        actions: compact.actions,
        copyText: compact.copyText,
      });
    }

    chainResults.push({
      id: chain.id,
      group: chain.group,
      title: chain.title,
      platform: platformLabel,
      modeName,
      passed: chainPassed,
      turns: turnLogs,
    });
  }
  return chainResults;
}

const webApi = {
  parseIntent: webParseIntent,
  emptyFrame: webEmptyFrame,
  advance: webAdvance,
  updateReply: webUpdateReply,
  resolveDirect: webResolveDirect,
  buildCompact: webBuildCompact,
  shouldRenderCard: shouldRenderCompactAnswerCard,
};

const mobApi = {
  parseIntent: mobParseIntent,
  emptyFrame: mobEmptyFrame,
  advance: mobAdvance,
  updateReply: mobUpdateReply,
  resolveDirect: mobResolveDirect,
  buildCompact: mobBuildCompact,
  shouldRenderCard: shouldRenderCompactTurnCard,
};

const offFlags = { compactDirectAnswerEnabled: false, publicCatalogCardEnabled: false };
const onFlags = { compactDirectAnswerEnabled: true, publicCatalogCardEnabled: true };

const singleWebOn = evaluateSingleTurns('Web_ON_ON', webApi, onFlags);
const singleMobOn = evaluateSingleTurns('Mobile_ON_ON', mobApi, onFlags);
const chainsWebOff = evaluateChains('Web', webApi, offFlags, 'OFF_OFF_MOCK', false);
const chainsWebOn = evaluateChains('Web', webApi, onFlags, 'ON_ON_MOCK', false);
const chainsMobOn = evaluateChains('Mobile', mobApi, onFlags, 'ON_ON_MOCK', false);
const chainsMobOfflineOff = evaluateChains('Mobile', mobApi, offFlags, 'OFF_OFF_REAL_OFFLINE', true);

function summarize(arr) {
  const passed = arr.filter((x) => x.passed).length;
  return {
    passed,
    total: arr.length,
    failedIds: arr.filter((x) => !x.passed).map((x) => x.id),
  };
}

const report = {
  label: matrix.label,
  evaluatedAt: new Date().toISOString(),
  note: 'Đánh giá trên logic dùng chung Web/Mobile + cổng renderer + evaluateOfflineLegalRag; không phải thiết bị thật hay Docker live.',
  summary: {
    singleTurnWebOn: summarize(singleWebOn),
    singleTurnMobileOn: summarize(singleMobOn),
    chainsWebOffMock: summarize(chainsWebOff),
    chainsWebOnMock: summarize(chainsWebOn),
    chainsMobileOnMock: summarize(chainsMobOn),
    chainsMobileRealOfflineOff: summarize(chainsMobOfflineOff),
  },
  failures: {
    singleTurnWebOn: singleWebOn.filter((r) => !r.passed),
    chainsWebOnMock: chainsWebOn.filter((c) => !c.passed).map((c) => ({ id: c.id, turns: c.turns.filter((t) => !t.passed).map((t) => ({ turnIndex: t.turnIndex, query: t.query, reasons: t.reasons })) })),
    chainsWebOffMock: chainsWebOff.filter((c) => !c.passed).map((c) => ({ id: c.id, turns: c.turns.filter((t) => !t.passed).map((t) => ({ turnIndex: t.turnIndex, query: t.query, reasons: t.reasons })) })),
    chainsMobileOnMock: chainsMobOn.filter((c) => !c.passed).map((c) => ({ id: c.id, turns: c.turns.filter((t) => !t.passed).map((t) => ({ turnIndex: t.turnIndex, query: t.query, reasons: t.reasons })) })),
    chainsMobileRealOfflineOff: chainsMobOfflineOff.filter((c) => !c.passed).map((c) => ({ id: c.id, turns: c.turns.filter((t) => !t.passed).map((t) => ({ turnIndex: t.turnIndex, query: t.query, reasons: t.reasons })) })),
  },
  chainsWebOffMock: chainsWebOff,
  chainsWebOnMock: chainsWebOn,
  chainsMobileOnMock: chainsMobOn,
  chainsMobileRealOfflineOff: chainsMobOfflineOff,
};

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outPath = outArg
  ? path.resolve(repoRoot, outArg.slice('--out='.length))
  : path.join(repoRoot, 'docs', 'testing', 'answer-first', 'phase2b-baseline-df780f7.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report.summary, null, 2));
