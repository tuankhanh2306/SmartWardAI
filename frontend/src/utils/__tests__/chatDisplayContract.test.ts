import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../../api/modules/http';
import { askCivicAgent, askLegalRag } from '../../api/modules/rag.api';
import type {
  AgentChatResponse,
  ChatDisplayContract,
  LegalCitation,
  RagResponse,
} from '../../api/modules/ragTypes';
import { AccessibilityProvider } from '../../context/AccessibilityContext';
import { WardProvider } from '../../context/WardContext';
import { isWeatherForecastQuery } from '../../services/intentClassifier';
import {
  buildBotChatMessage,
  CitizenPortal,
  type ChatMessage,
} from '../../pages/CitizenPortal';
import {
  NEUTRAL_HITL_DISPLAY_TEXT,
  resolveChatDisplay,
} from '../chatDisplayContract';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`
    );
  }
}

const SAMPLE_CITATION: LegalCitation = {
  chunkCode: 'TTHC-HT-02_V27_OVERVIEW',
  procedureCode: 'TTHC-HT-02',
  procedureName: 'Thủ tục đăng ký kết hôn',
  title: 'Tổng quan Thủ tục đăng ký kết hôn',
  legalReference: 'Luật Hộ tịch 2014',
  content: 'Hai bên nam nữ nộp tờ khai đăng ký kết hôn tại UBND cấp xã.',
  relevanceScore: 0.89,
};

function makeDisplay(
  overrides: Partial<ChatDisplayContract> = {}
): ChatDisplayContract {
  return {
    contractVersion: '1.1',
    rawDecision: 'ANSWER',
    displayText: 'Nội dung chuẩn',
    answerOrigin: 'TEMPLATE_VERIFIED',
    hitlRecordStatus: 'NOT_RECORDED',
    permissionDenied: false,
    injectionBlocked: false,
    fallbackUsed: false,
    cached: false,
    showCitations: false,
    showProcedureMenu: false,
    verifiedProcedureCode: null,
    sourceCount: 0,
    ...overrides,
  };
}

function makeRagResponse(overrides: Partial<RagResponse> = {}): RagResponse {
  return {
    answer: 'Câu trả lời mặc định',
    abstained: false,
    maxSimilarity: 0.85,
    appliedThreshold: 0.6,
    citations: [],
    cached: false,
    responseTimeMs: 12,
    disclaimer: 'Thông tin tham khảo',
    ...overrides,
  };
}

function ensureStoragePolyfill(): void {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.localStorage === 'undefined') {
    const store = new Map<string, string>();
    g.localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };
  }
}

function renderPortalWithBotMessage(msg: ChatMessage): string {
  ensureStoragePolyfill();
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(
        WardProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(CitizenPortal, { initialMessages: [msg] })
        )
      )
    )
  );
}

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];
function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

// ============================================================================
// 1. resolveChatDisplay — All 4 decisions, origins, HITL statuses & fallbacks
// ============================================================================

test('resolveChatDisplay handles null/undefined safely', () => {
  const res = resolveChatDisplay(null);
  assertEqual(res.rawDecision, 'ABSTAIN', 'null rawDecision');
  assertEqual(res.hitlRecordStatus, 'NOT_RECORDED', 'null hitlRecordStatus');
  assertEqual(res.displayText, '', 'null displayText');
  assertEqual(res.showCitations, false, 'null showCitations');
  assertEqual(res.showProcedureMenu, false, 'null showProcedureMenu');
  assertEqual(res.isConfirmedHitlRecorded, false, 'null isConfirmedHitlRecorded');
});

test('resolveChatDisplay ANSWER + TEMPLATE_VERIFIED', () => {
  const resp = makeRagResponse({
    answer: 'Legacy text',
    citations: [SAMPLE_CITATION],
    resolvedProcedureCode: 'TTHC-HT-02',
    suggestions: ['Hồ sơ cần những gì?', 'Lệ phí bao nhiêu?'],
    display: makeDisplay({
      rawDecision: 'ANSWER',
      displayText: 'Thủ tục đăng ký kết hôn chuẩn v1.1',
      answerOrigin: 'TEMPLATE_VERIFIED',
      showCitations: true,
      showProcedureMenu: true,
      verifiedProcedureCode: 'TTHC-HT-02',
      sourceCount: 1,
    }),
  });
  const res = resolveChatDisplay(resp);
  assertEqual(res.rawDecision, 'ANSWER', 'rawDecision');
  assertEqual(res.answerOrigin, 'TEMPLATE_VERIFIED', 'answerOrigin');
  assertEqual(res.displayText, 'Thủ tục đăng ký kết hôn chuẩn v1.1', 'displayText');
  assertEqual(res.showCitations, true, 'showCitations');
  assertEqual(res.showProcedureMenu, true, 'showProcedureMenu');
  assertEqual(res.verifiedProcedureCode, 'TTHC-HT-02', 'verifiedProcedureCode');
  assertEqual(res.sourceCount, 1, 'sourceCount');
});

test('resolveChatDisplay ANSWER + LLM_GENERATED', () => {
  const resp = makeRagResponse({
    citations: [SAMPLE_CITATION],
    resolvedProcedureCode: 'TTHC-HT-01',
    display: makeDisplay({
      rawDecision: 'ANSWER',
      displayText: '[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh...',
      answerOrigin: 'LLM_GENERATED',
      showCitations: true,
      showProcedureMenu: true,
      verifiedProcedureCode: 'TTHC-HT-01',
      sourceCount: 1,
    }),
  });
  const res = resolveChatDisplay(resp);
  assertEqual(res.rawDecision, 'ANSWER', 'rawDecision');
  assertEqual(res.answerOrigin, 'LLM_GENERATED', 'answerOrigin');
  assertEqual(res.showCitations, true, 'showCitations');
});

test('resolveChatDisplay ANSWER + UNKNOWN (explicit & legacy payload without display)', () => {
  const explicitUnknown = resolveChatDisplay(
    makeRagResponse({
      citations: [SAMPLE_CITATION],
      display: makeDisplay({
        rawDecision: 'ANSWER',
        displayText: 'Nội dung từ nguồn chưa xác định nhánh sinh',
        answerOrigin: 'UNKNOWN',
        showCitations: true,
        showProcedureMenu: false,
      }),
    })
  );
  assertEqual(explicitUnknown.answerOrigin, 'UNKNOWN', 'explicit UNKNOWN');
  assertEqual(explicitUnknown.showProcedureMenu, false, 'explicit showProcedureMenu=false');

  const legacyAnswer = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu trả lời legacy',
      citations: [SAMPLE_CITATION],
      suggestions: ['Lệ phí bao nhiêu?'],
    })
  );
  assertEqual(legacyAnswer.rawDecision, 'ANSWER', 'legacy rawDecision');
  assertEqual(legacyAnswer.answerOrigin, 'UNKNOWN', 'legacy answerOrigin');
  assertEqual(legacyAnswer.hitlRecordStatus, 'NOT_RECORDED', 'legacy hitlRecordStatus');
  assertEqual(legacyAnswer.displayText, 'Câu trả lời legacy', 'legacy displayText');
  assertEqual(legacyAnswer.showCitations, true, 'legacy showCitations');
  assertEqual(legacyAnswer.showProcedureMenu, true, 'legacy showProcedureMenu');
});

test('resolveChatDisplay CLARIFY missing-info', () => {
  const resp = makeRagResponse({
    answer: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
    abstained: true,
    needsClarification: true,
    hitlQueued: false,
    suggestions: ['Thủ tục đăng ký khai sinh', 'Thủ tục cấp bản sao trích lục hộ tịch'],
    display: makeDisplay({
      rawDecision: 'CLARIFY',
      displayText: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      showCitations: false,
      showProcedureMenu: true,
    }),
  });
  const res = resolveChatDisplay(resp);
  assertEqual(res.rawDecision, 'CLARIFY', 'clarify decision');
  assertEqual(res.answerOrigin, 'DETERMINISTIC_GUARDRAIL', 'clarify origin');
  assertEqual(res.hitlRecordStatus, 'NOT_RECORDED', 'clarify hitl');
  assertEqual(res.showCitations, false, 'clarify showCitations');
  assertEqual(res.showProcedureMenu, true, 'clarify showProcedureMenu');
});

test('resolveChatDisplay HITL RECORDED vs CACHED_PREVIOUSLY vs UNCONFIRMED', () => {
  const recorded = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: false,
      suggestions: ['Đăng ký khai sinh'],
      display: makeDisplay({
        rawDecision: 'HITL',
        displayText: 'Hệ thống chưa tìm thấy thông tin. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'RECORDED',
        showProcedureMenu: true,
      }),
    })
  );
  assertEqual(recorded.rawDecision, 'HITL', 'recorded decision');
  assertEqual(recorded.hitlRecordStatus, 'RECORDED', 'recorded status');
  assertEqual(recorded.isConfirmedHitlRecorded, true, 'recorded confirmed');
  assert(recorded.displayText.includes('đã được ghi nhận'), 'recorded preserves confirmed text');

  // CACHED_PREVIOUSLY even if backend/legacy displayText mistakenly had assertive wording
  const cachedHitl = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: true,
      display: makeDisplay({
        rawDecision: 'HITL',
        displayText: 'Câu hỏi đã được ghi nhận trước đó',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'CACHED_PREVIOUSLY',
        cached: true,
        showProcedureMenu: true,
      }),
    })
  );
  assertEqual(cachedHitl.hitlRecordStatus, 'CACHED_PREVIOUSLY', 'cached status');
  assertEqual(cachedHitl.isConfirmedHitlRecorded, false, 'cached isConfirmedHitlRecorded=false');
  assertEqual(cachedHitl.displayText, NEUTRAL_HITL_DISPLAY_TEXT, 'cached uses neutral text');

  // Legacy HITL without display: NEVER infer RECORDED!
  const legacyHitlCached = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: true,
    })
  );
  assertEqual(legacyHitlCached.rawDecision, 'HITL', 'legacy cached hitl decision');
  assertEqual(legacyHitlCached.hitlRecordStatus, 'CACHED_PREVIOUSLY', 'legacy cached hitl status');
  assertEqual(legacyHitlCached.isConfirmedHitlRecorded, false, 'legacy cached not confirmed');
  assertEqual(legacyHitlCached.displayText, NEUTRAL_HITL_DISPLAY_TEXT, 'legacy cached neutral text');

  const legacyHitlUnconfirmed = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: false,
    })
  );
  assertEqual(legacyHitlUnconfirmed.hitlRecordStatus, 'UNCONFIRMED', 'legacy unconfirmed status');
  assertEqual(legacyHitlUnconfirmed.isConfirmedHitlRecorded, false, 'legacy unconfirmed not confirmed');
  assertEqual(legacyHitlUnconfirmed.displayText, NEUTRAL_HITL_DISPLAY_TEXT, 'legacy unconfirmed neutral text');
});

test('resolveChatDisplay ABSTAIN weather SCOPE_ROUTER_REDIRECT, RBAC permissionDenied, FALLBACK_OVERLOAD & greeting', () => {
  const weatherExplicit = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
      abstained: true,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE',
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
      display: makeDisplay({
        rawDecision: 'ABSTAIN',
        displayText: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        showCitations: false,
        showProcedureMenu: false,
      }),
    })
  );
  assertEqual(weatherExplicit.rawDecision, 'ABSTAIN', 'weather decision');
  assertEqual(weatherExplicit.showProcedureMenu, false, 'weather hides menu');
  assertEqual(weatherExplicit.showCitations, false, 'weather hides citations');

  // Legacy SCOPE_ROUTER_REDIRECT without display
  const weatherLegacy = resolveChatDisplay(
    makeRagResponse({
      answer: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
      abstained: true,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE',
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
    })
  );
  assertEqual(weatherLegacy.showProcedureMenu, false, 'legacy weather hides menu');

  const rbac = resolveChatDisplay(
    makeRagResponse({
      answer: 'Chức năng thống kê vận hành nội bộ chỉ dành cho Cán bộ xã hoặc Quản trị viên.',
      abstained: true,
      suggestions: ['Đăng ký khai sinh'],
      display: makeDisplay({
        rawDecision: 'ABSTAIN',
        displayText: 'Chức năng thống kê vận hành nội bộ chỉ dành cho Cán bộ xã hoặc Quản trị viên.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        permissionDenied: true,
        showProcedureMenu: false,
        showCitations: false,
      }),
    })
  );
  assertEqual(rbac.permissionDenied, true, 'rbac permissionDenied');
  assertEqual(rbac.showProcedureMenu, false, 'rbac hides menu');

  const overload = resolveChatDisplay(
    makeRagResponse({
      answer: 'Hệ thống trợ lý đang tạm quá tải.',
      abstained: true,
      suggestions: ['Đăng ký khai sinh'],
      display: makeDisplay({
        rawDecision: 'ABSTAIN',
        displayText: 'Hệ thống trợ lý đang tạm quá tải.',
        answerOrigin: 'FALLBACK_OVERLOAD',
        fallbackUsed: true,
        showProcedureMenu: false,
        showCitations: false,
      }),
    })
  );
  assertEqual(overload.answerOrigin, 'FALLBACK_OVERLOAD', 'overload origin');
  assertEqual(overload.fallbackUsed, true, 'overload fallbackUsed');
  assertEqual(overload.showProcedureMenu, false, 'overload hides menu');

  const greeting = resolveChatDisplay(
    makeRagResponse({
      answer: 'Xin chào! Tôi là Trợ lý Pháp lý Một Cửa.',
      abstained: false,
      citations: [],
      suggestions: ['Đăng ký khai sinh'],
    })
  );
  assertEqual(greeting.rawDecision, 'ANSWER', 'greeting decision');
  assertEqual(greeting.showCitations, false, 'greeting hides citations');
  assertEqual(greeting.showProcedureMenu, true, 'greeting allows quick suggestions');
});

// ============================================================================
// 2. buildBotChatMessage — Canonical text & suggestion menu gating
// ============================================================================

test('buildBotChatMessage enforces canonical displayText and suppresses menu when showProcedureMenu=false', () => {
  const weatherMsg = buildBotChatMessage({
    id: 'm1',
    userQuestion: 'Thời tiết hôm nay thế nào?',
    resp: makeRagResponse({
      answer: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
      abstained: true,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE',
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
      display: makeDisplay({
        rawDecision: 'ABSTAIN',
        displayText: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        showProcedureMenu: false,
      }),
    }),
    wardName: 'Phường Long Xuyên',
    phoneNumber: '0296 3826 123',
    timestamp: '09:00',
  });
  assertEqual(weatherMsg.suggestions?.length ?? 0, 0, 'weather clears suggestions');

  const cachedHitlMsg = buildBotChatMessage({
    id: 'm2',
    userQuestion: 'Câu hỏi hiếm gặp',
    resp: makeRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: true,
      suggestions: ['Đăng ký khai sinh'],
    }),
    wardName: 'Phường Long Xuyên',
    phoneNumber: '0296 3826 123',
    timestamp: '09:01',
  });
  assertEqual(cachedHitlMsg.text, NEUTRAL_HITL_DISPLAY_TEXT, 'cached HITL botMsg.text is neutral');
  assert(!cachedHitlMsg.text.includes('đã được ghi nhận'), 'cached HITL botMsg.text never claims recorded');
  assertEqual(cachedHitlMsg.suggestions?.length ?? 0, 1, 'cached HITL keeps suggestions when allowed');
});

// ============================================================================
// 3. rag.api.ts — askCivicAgent & askLegalRag preserve display and cached
// ============================================================================

test('askCivicAgent and askLegalRag preserve display and cached from backend responses', async () => {
  const originalPost = api.post.bind(api);
  try {
    const mockAgentPayload: AgentChatResponse = {
      answer: 'Legacy HITL text đã được ghi nhận',
      role: 'CITIZEN',
      steps: [],
      actionCards: [],
      citations: [],
      abstained: true,
      fallbackUsed: false,
      budgetExhausted: false,
      totalLatencyMs: 25,
      hitlQueued: true,
      needsClarification: false,
      display: makeDisplay({
        rawDecision: 'HITL',
        displayText: NEUTRAL_HITL_DISPLAY_TEXT,
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'CACHED_PREVIOUSLY',
        cached: true,
        showProcedureMenu: true,
      }),
    };

    (api as { post: typeof api.post }).post = (async (url: string) => {
      if (url === '/agent/chat') {
        return { data: mockAgentPayload } as never;
      }
      return {
        data: {
          ...makeRagResponse({
            answer: 'Trả lời từ /rag/ask',
            citations: [SAMPLE_CITATION],
            cached: true,
            display: makeDisplay({
              rawDecision: 'ANSWER',
              displayText: 'Trả lời từ /rag/ask',
              answerOrigin: 'TEMPLATE_VERIFIED',
              cached: true,
              showCitations: true,
              showProcedureMenu: true,
              verifiedProcedureCode: 'TTHC-HT-02',
              sourceCount: 1,
            }),
          }),
        },
      } as never;
    }) as typeof api.post;

    const agentRes = await askCivicAgent('Thủ tục lạ không có trong KB');
    assertEqual(agentRes.cached, true, 'askCivicAgent preserves display.cached=true');
    assertEqual(agentRes.display?.hitlRecordStatus, 'CACHED_PREVIOUSLY', 'askCivicAgent preserves display');

    const ragRes = await askLegalRag('Thủ tục đăng ký kết hôn tại phường');
    assertEqual(ragRes.cached, true, 'askLegalRag preserves cached=true');
    assertEqual(ragRes.display?.answerOrigin, 'TEMPLATE_VERIFIED', 'askLegalRag preserves display');
  } finally {
    (api as { post: typeof api.post }).post = originalPost;
  }
});

// ============================================================================
// 4. CitizenPortal UI rendering tests via react-dom/server
// ============================================================================

test('CitizenPortal renders weather SCOPE_ROUTER_REDIRECT without 40-procedure menu or citations', () => {
  const resp = makeRagResponse({
    answer: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
    abstained: true,
    abstentionReason: 'SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE',
    suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
    display: makeDisplay({
      rawDecision: 'ABSTAIN',
      displayText: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      showCitations: false,
      showProcedureMenu: false,
    }),
  });
  const msg = buildBotChatMessage({
    id: 'ui-weather',
    userQuestion: 'Hôm nay trời có mưa không?',
    resp,
    wardName: 'Phường Long Xuyên',
    phoneNumber: '0296 3826 123',
    timestamp: '09:10',
  });
  const html = renderPortalWithBotMessage(msg);
  assert(html.includes('Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.'), 'weather text shown');
  assert(!html.includes('Chọn thủ tục cần hỏi:'), 'weather hides Chọn thủ tục cần hỏi');
  assert(!html.includes('Căn cứ thủ tục'), 'weather hides citation button');
});

test('CitizenPortal renders CLARIFY missing-info with candidate chips and without amber HITL dock', () => {
  const resp = makeRagResponse({
    answer: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
    abstained: true,
    needsClarification: true,
    hitlQueued: false,
    suggestions: ['Thủ tục đăng ký khai sinh', 'Thủ tục cấp bản sao trích lục hộ tịch'],
    display: makeDisplay({
      rawDecision: 'CLARIFY',
      displayText: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      showCitations: false,
      showProcedureMenu: true,
    }),
  });
  const msg = buildBotChatMessage({
    id: 'ui-clarify',
    userQuestion: 'làm giấy',
    resp,
    wardName: 'Phường Long Xuyên',
    phoneNumber: '0296 3826 123',
    timestamp: '09:11',
  });
  const html = renderPortalWithBotMessage(msg);
  assert(html.includes('Chọn thủ tục cần hỏi:'), 'clarify renders suggestion heading');
  assert(html.includes('Thủ tục đăng ký khai sinh'), 'clarify renders candidate 1');
  assert(!html.includes('Câu hỏi đã được ghi nhận'), 'clarify does not render HITL recorded banner');
});

test('CitizenPortal renders citizen RBAC permissionDenied without HITL or 40-procedure amber dock', () => {
  const resp = makeRagResponse({
    answer: 'Chức năng thống kê vận hành nội bộ chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.',
    abstained: true,
    suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
    display: makeDisplay({
      rawDecision: 'ABSTAIN',
      displayText: 'Chức năng thống kê vận hành nội bộ chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      permissionDenied: true,
      showCitations: false,
      showProcedureMenu: false,
    }),
  });
  const msg = buildBotChatMessage({
    id: 'ui-rbac',
    userQuestion: 'Thống kê hồ sơ quá hạn SLA của phường',
    resp,
    wardName: 'Phường Long Xuyên',
    phoneNumber: '0296 3826 123',
    timestamp: '09:12',
  });
  const html = renderPortalWithBotMessage(msg);
  assert(html.includes('Chức năng thống kê vận hành nội bộ'), 'RBAC denial text shown');
  assert(!html.includes('Chọn thủ tục cần hỏi:'), 'RBAC hides procedure menu');
  assert(!html.includes('bộ 40 thủ tục cấp xã'), 'RBAC hides 40-procedure amber dock');
  assert(!html.includes('Câu hỏi đã được ghi nhận'), 'RBAC hides HITL recorded banner');
});

test('CitizenPortal renders cached HITL neutrally and recorded HITL with confirmation', () => {
  const cachedResp = makeRagResponse({
    answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
    abstained: true,
    hitlQueued: true,
    cached: true,
    suggestions: ['Đăng ký khai sinh'],
    display: makeDisplay({
      rawDecision: 'HITL',
      displayText: NEUTRAL_HITL_DISPLAY_TEXT,
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      hitlRecordStatus: 'CACHED_PREVIOUSLY',
      cached: true,
      showProcedureMenu: true,
    }),
  });
  const cachedHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-hitl-cached',
      userQuestion: 'Hỏi ngoài bộ thủ tục (cache)',
      resp: cachedResp,
      wardName: 'Phường Long Xuyên',
      phoneNumber: '0296 3826 123',
      timestamp: '09:13',
    })
  );
  assert(cachedHtml.includes(NEUTRAL_HITL_DISPLAY_TEXT), 'cached HITL shows neutral text');
  assert(!cachedHtml.includes('đã được ghi nhận'), 'cached HITL never claims newly recorded');
  assert(cachedHtml.includes('Bộ phận Một cửa UBND Phường Long Xuyên'), 'cached HITL shows contact dock');

  const recordedResp = makeRagResponse({
    answer: 'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.',
    abstained: true,
    hitlQueued: true,
    cached: false,
    suggestions: ['Đăng ký khai sinh'],
    display: makeDisplay({
      rawDecision: 'HITL',
      displayText: 'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.',
      answerOrigin: 'DETERMINISTIC_GUARDRAIL',
      hitlRecordStatus: 'RECORDED',
      cached: false,
      showProcedureMenu: true,
    }),
  });
  const recordedHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-hitl-recorded',
      userQuestion: 'Hỏi ngoài bộ thủ tục (mới)',
      resp: recordedResp,
      wardName: 'Phường Long Xuyên',
      phoneNumber: '0296 3826 123',
      timestamp: '09:14',
    })
  );
  assert(
    recordedHtml.includes('Câu hỏi đã được ghi nhận để cán bộ bổ sung vào kho kiến thức'),
    'recorded HITL shows confirmed recorded banner'
  );
});

test('CitizenPortal renders greeting without citations and ANSWER with gated citations', () => {
  const greetingHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-greeting',
      userQuestion: 'Xin chào',
      resp: makeRagResponse({
        answer: 'Xin chào! Tôi là Trợ lý Pháp lý Một Cửa.',
        citations: [],
        suggestions: ['Đăng ký khai sinh'],
      }),
      wardName: 'Phường Long Xuyên',
      phoneNumber: '0296 3826 123',
      timestamp: '09:15',
    })
  );
  assert(greetingHtml.includes('Xin chào! Tôi là Trợ lý Pháp lý Một Cửa.'), 'greeting text shown');
  assert(!greetingHtml.includes('Chọn thủ tục cần hỏi:'), 'greeting hides abstention suggestion header');
  assert(!greetingHtml.includes('Bấm xem chi tiết căn cứ pháp lý'), 'greeting hides citation button');

  const citedHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-cited',
      userQuestion: 'Đăng ký kết hôn cần gì?',
      resp: makeRagResponse({
        answer: 'Thủ tục đăng ký kết hôn gồm tờ khai và giấy tờ tùy thân.',
        citations: [SAMPLE_CITATION],
        resolvedProcedureCode: 'TTHC-HT-02',
        display: makeDisplay({
          rawDecision: 'ANSWER',
          displayText: 'Thủ tục đăng ký kết hôn gồm tờ khai và giấy tờ tùy thân.',
          answerOrigin: 'TEMPLATE_VERIFIED',
          showCitations: true,
          showProcedureMenu: true,
          verifiedProcedureCode: 'TTHC-HT-02',
          sourceCount: 1,
        }),
      }),
      wardName: 'Phường Long Xuyên',
      phoneNumber: '0296 3826 123',
      timestamp: '09:16',
    })
  );
  assert(citedHtml.includes('Luật Hộ tịch 2014'), 'ANSWER renders citation button');

  const hiddenCitationHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-hidden-cite',
      userQuestion: 'Đăng ký kết hôn',
      resp: makeRagResponse({
        answer: 'Thủ tục đăng ký kết hôn.',
        citations: [SAMPLE_CITATION],
        display: makeDisplay({
          rawDecision: 'ANSWER',
          displayText: 'Thủ tục đăng ký kết hôn.',
          answerOrigin: 'UNKNOWN',
          showCitations: false,
          showProcedureMenu: false,
        }),
      }),
      wardName: 'Phường Long Xuyên',
      phoneNumber: '0296 3826 123',
      timestamp: '09:17',
    })
  );
  assert(!hiddenCitationHtml.includes('Bấm xem chi tiết căn cứ pháp lý'), 'showCitations=false hides citation button');
});

test('local weather path returns friendly response, hides procedure menu & Hoi tiep strip, and keeps ward hours', async () => {
  assertEqual(isWeatherForecastQuery('Hôm nay thời tiết thế nào?'), true, 'weather detection matches');
  assertEqual(isWeatherForecastQuery('Mưa vậy UBND có làm việc không?'), false, 'ward hours mentioning rain is not weather');
  assertEqual(isWeatherForecastQuery('Ngập đường báo ai?'), false, 'flooding incident report is not weather');

  const weatherResp = await askLegalRag('Hôm nay thời tiết thế nào?', 3, {
    wardName: 'Phường Rạch Giá, Tỉnh An Giang',
    officeAddress: 'Số 10 Nguyễn Trung Trực',
  });
  assertEqual(weatherResp.abstained, true, 'weather abstains');
  assertEqual(weatherResp.abstentionReason, 'SCOPE_ROUTER_REDIRECT:WEATHER', 'weather abstention reason');
  assertEqual(weatherResp.suggestions?.length ?? 0, 0, 'weather has no procedure suggestions');
  assertEqual(weatherResp.display?.showProcedureMenu, false, 'weather display hides menu');
  assert(weatherResp.answer.includes('nchmf.gov.vn'), 'weather points to nchmf.gov.vn');

  const weatherHtml = renderPortalWithBotMessage(
    buildBotChatMessage({
      id: 'ui-weather-local',
      userQuestion: 'Hôm nay thời tiết thế nào?',
      resp: weatherResp,
      wardName: 'Phường Rạch Giá',
      phoneNumber: '0297 3862 001',
      timestamp: '09:18',
    })
  );
  assert(!weatherHtml.includes('Hỏi tiếp:'), 'weather SSR hides Hoi tiep bar');
  assert(!weatherHtml.includes('Gợi ý:'), 'weather SSR hides Goi y bar');
  assert(!weatherHtml.includes('Chọn thủ tục cần hỏi:'), 'weather SSR hides procedure selection chips');
  assert(!weatherHtml.includes('bộ 40 thủ tục cấp xã'), 'weather SSR hides amber 40-procedure dock');
});

async function main(): Promise<void> {
  let passed = 0;
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
      console.log(`  ✓ PASS: ${t.name}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ FAIL: ${t.name}`);
      console.error(err);
    }
  }
  console.log(`\nchatDisplayContract.test.ts: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
}

void main();
