import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  askCivicAgent,
  askLegalRag,
  resetRuntimeApiConfigForTests,
} from '../api/client';
import {
  NEUTRAL_HITL_DISPLAY_TEXT,
  resolveAbstentionHeaderTitle,
  resolveChatDisplay,
} from '../core/chatDisplayContract';
import {
  evaluateOfflineLegalRag,
  sanitizeCitizenAnswerText,
} from '../core/legalKnowledgeBase';
import type { AgentChatResponse, ApiResponse, RagAskResponse } from '../types/api.types';

function makeBaseRagResponse(overrides: Partial<RagAskResponse> = {}): RagAskResponse {
  return {
    answer: 'Nội dung trả lời mặc định',
    abstained: false,
    maxSimilarity: 0.85,
    appliedThreshold: 0.78,
    citations: [],
    cached: false,
    responseTimeMs: 120,
    disclaimer: '',
    ...overrides,
  };
}

describe('chatDisplayContract — M1-03 Mobile Display Contract v1.1', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetRuntimeApiConfigForTests();
  });

  it('handles ANSWER with TEMPLATE_VERIFIED, LLM_GENERATED, and UNKNOWN origins', () => {
    const citation = {
      chunkCode: 'TTHC-HT-02_V27_OVERVIEW',
      procedureCode: 'TTHC-HT-02',
      procedureName: 'Thủ tục đăng ký kết hôn',
      title: 'Tổng quan Thủ tục đăng ký kết hôn',
      legalReference: 'Luật Hộ tịch 2014',
      content: 'Hồ sơ gồm tờ khai và giấy xác nhận tình trạng hôn nhân.',
      relevanceScore: 0.86,
    };

    const templateResp = makeBaseRagResponse({
      answer: '1. TÓM TẮT THỦ TỤC: Đăng ký kết hôn.',
      citations: [citation],
      resolvedProcedureCode: 'TTHC-HT-02',
      suggestions: ['Hồ sơ cần những gì?', 'Lệ phí bao nhiêu?'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ANSWER',
        displayText: '1. TÓM TẮT THỦ TỤC: Đăng ký kết hôn.',
        answerOrigin: 'TEMPLATE_VERIFIED',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: true,
        showProcedureMenu: true,
        verifiedProcedureCode: 'TTHC-HT-02',
        sourceCount: 1,
      },
    });
    const resolvedTemplate = resolveChatDisplay(templateResp);
    expect(resolvedTemplate.rawDecision).toBe('ANSWER');
    expect(resolvedTemplate.answerOrigin).toBe('TEMPLATE_VERIFIED');
    expect(resolvedTemplate.hitlRecordStatus).toBe('NOT_RECORDED');
    expect(resolvedTemplate.showCitations).toBe(true);
    expect(resolvedTemplate.showProcedureMenu).toBe(true);
    expect(resolvedTemplate.verifiedProcedureCode).toBe('TTHC-HT-02');
    expect(resolvedTemplate.isConfirmedHitlRecorded).toBe(false);

    const llmResp = makeBaseRagResponse({
      answer: '[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh giải quyết trong ngày.',
      citations: [
        {
          ...citation,
          chunkCode: 'KS-01-DK_OVERVIEW',
          procedureCode: 'TTHC-HT-01',
          procedureName: 'Thủ tục đăng ký khai sinh',
        },
      ],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ANSWER',
        displayText: '[KS-01-DK_OVERVIEW] Thủ tục đăng ký khai sinh giải quyết trong ngày.',
        answerOrigin: 'LLM_GENERATED',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: true,
        showProcedureMenu: true,
        verifiedProcedureCode: 'TTHC-HT-01',
        sourceCount: 1,
      },
    });
    const resolvedLlm = resolveChatDisplay(llmResp);
    expect(resolvedLlm.rawDecision).toBe('ANSWER');
    expect(resolvedLlm.answerOrigin).toBe('LLM_GENERATED');
    expect(sanitizeCitizenAnswerText(resolvedLlm.displayText)).toBe(
      'Thủ tục đăng ký khai sinh giải quyết trong ngày.'
    );

    const unknownResp = makeBaseRagResponse({
      answer: 'Thông tin thủ tục đã được xác minh.',
      citations: [citation],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ANSWER',
        displayText: 'Thông tin thủ tục đã được xác minh.',
        answerOrigin: 'UNKNOWN',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: true,
        showProcedureMenu: false,
        verifiedProcedureCode: 'TTHC-HT-02',
        sourceCount: 1,
      },
    });
    const resolvedUnknown = resolveChatDisplay(unknownResp);
    expect(resolvedUnknown.rawDecision).toBe('ANSWER');
    expect(resolvedUnknown.answerOrigin).toBe('UNKNOWN');
    expect(resolvedUnknown.showProcedureMenu).toBe(false);
  });

  it('handles CLARIFY missing-info decision with suggestions enabled and citations hidden', () => {
    const clarifyResp = makeBaseRagResponse({
      answer: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
      abstained: true,
      abstentionReason: 'NEEDS_CLARIFICATION_MULTI_CANDIDATE',
      needsClarification: true,
      hitlQueued: false,
      suggestions: ['Thủ tục đăng ký khai sinh', 'Thủ tục cấp bản sao trích lục hộ tịch'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'CLARIFY',
        displayText: 'Mình chưa chắc. Có phải bạn hỏi về Thủ tục đăng ký khai sinh?',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: false,
        showProcedureMenu: true,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });

    const resolved = resolveChatDisplay(clarifyResp);
    expect(resolved.rawDecision).toBe('CLARIFY');
    expect(resolved.answerOrigin).toBe('DETERMINISTIC_GUARDRAIL');
    expect(resolved.hitlRecordStatus).toBe('NOT_RECORDED');
    expect(resolved.showCitations).toBe(false);
    expect(resolved.showProcedureMenu).toBe(true);
    expect(resolved.isConfirmedHitlRecorded).toBe(false);
  });

  it('handles HITL RECORDED vs CACHED_PREVIOUSLY vs UNCONFIRMED strictly', () => {
    const recordedResp = makeBaseRagResponse({
      answer:
        'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.',
      abstained: true,
      hitlQueued: true,
      cached: false,
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'HITL',
        displayText:
          'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: false,
        showProcedureMenu: true,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedRecorded = resolveChatDisplay(recordedResp);
    expect(resolvedRecorded.rawDecision).toBe('HITL');
    expect(resolvedRecorded.hitlRecordStatus).toBe('RECORDED');
    expect(resolvedRecorded.isConfirmedHitlRecorded).toBe(true);
    expect(resolvedRecorded.displayText).toContain('đã được ghi nhận');
    expect(resolveAbstentionHeaderTitle(resolvedRecorded, 'online')).toBe(
      'Câu hỏi đã được ghi nhận để cán bộ rà soát'
    );

    const cachedResp = makeBaseRagResponse({
      answer:
        'Hệ thống chưa tìm thấy thông tin thủ tục đủ độ tin cậy để trả lời chắc chắn cho câu hỏi này. Câu hỏi đã được ghi nhận để cán bộ rà soát và bổ sung vào kho kiến thức.',
      abstained: true,
      hitlQueued: true,
      cached: true,
      suggestions: ['Đăng ký khai sinh'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'HITL',
        displayText: NEUTRAL_HITL_DISPLAY_TEXT,
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'CACHED_PREVIOUSLY',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: true,
        showCitations: false,
        showProcedureMenu: true,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedCached = resolveChatDisplay(cachedResp);
    expect(resolvedCached.hitlRecordStatus).toBe('CACHED_PREVIOUSLY');
    expect(resolvedCached.isConfirmedHitlRecorded).toBe(false);
    expect(resolvedCached.displayText).toBe(NEUTRAL_HITL_DISPLAY_TEXT);
    expect(resolvedCached.displayText).not.toContain('đã được ghi nhận');
    expect(resolveAbstentionHeaderTitle(resolvedCached, 'online')).toBe(
      'Chưa đủ thông tin để trả lời ngay'
    );
    expect(resolveAbstentionHeaderTitle(resolvedCached, 'online')).not.toContain(
      'đã được ghi nhận'
    );

    // Even if displayText mistakenly contains "đã được ghi nhận" on UNCONFIRMED, neutralize it
    const unconfirmedAssertiveResp = makeBaseRagResponse({
      answer: 'Câu hỏi đã được ghi nhận vào hàng đợi.',
      abstained: true,
      hitlQueued: true,
      cached: false,
      suggestions: ['Đăng ký khai sinh'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'HITL',
        displayText: 'Câu hỏi đã được ghi nhận vào hàng đợi.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'UNCONFIRMED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: false,
        showProcedureMenu: true,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedUnconfirmed = resolveChatDisplay(unconfirmedAssertiveResp);
    expect(resolvedUnconfirmed.hitlRecordStatus).toBe('UNCONFIRMED');
    expect(resolvedUnconfirmed.isConfirmedHitlRecorded).toBe(false);
    expect(resolvedUnconfirmed.displayText).toBe(NEUTRAL_HITL_DISPLAY_TEXT);
    expect(resolvedUnconfirmed.displayText).not.toContain('đã được ghi nhận');
    expect(resolveAbstentionHeaderTitle(resolvedUnconfirmed, 'online')).toBe(
      'Chưa đủ thông tin để trả lời ngay'
    );
  });

  it('handles ABSTAIN for weather SCOPE_ROUTER_REDIRECT, citizen RBAC permissionDenied, and FALLBACK_OVERLOAD', () => {
    const weatherResp = makeBaseRagResponse({
      answer: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
      abstained: true,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:OUT_OF_SCOPE',
      suggestions: ['Đăng ký khai sinh', 'Đăng ký kết hôn'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ABSTAIN',
        displayText: 'Câu hỏi nằm ngoài phạm vi thủ tục hành chính cấp xã/phường.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: false,
        showProcedureMenu: false,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedWeather = resolveChatDisplay(weatherResp);
    expect(resolvedWeather.rawDecision).toBe('ABSTAIN');
    expect(resolvedWeather.showProcedureMenu).toBe(false);
    expect(resolvedWeather.showCitations).toBe(false);
    expect(resolveAbstentionHeaderTitle(resolvedWeather, 'online')).toBe(
      'Ngoài phạm vi 40 thủ tục cấp xã'
    );

    const rbacResp = makeBaseRagResponse({
      answer:
        'Chức năng thống kê vận hành nội bộ (hồ sơ quá hạn SLA, tổng hợp sự cố cấp xã) chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.',
      abstained: true,
      suggestions: ['Đăng ký khai sinh'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ABSTAIN',
        displayText:
          'Chức năng thống kê vận hành nội bộ (hồ sơ quá hạn SLA, tổng hợp sự cố cấp xã) chỉ dành cho Cán bộ xã hoặc Quản trị viên đã đăng nhập.',
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: true,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: false,
        showProcedureMenu: false,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedRbac = resolveChatDisplay(rbacResp);
    expect(resolvedRbac.rawDecision).toBe('ABSTAIN');
    expect(resolvedRbac.permissionDenied).toBe(true);
    expect(resolvedRbac.showProcedureMenu).toBe(false);
    expect(resolveAbstentionHeaderTitle(resolvedRbac, 'online')).toBe(
      'Chức năng chỉ dành cho Cán bộ xã'
    );

    const overloadResp = makeBaseRagResponse({
      answer:
        'Hệ thống trợ lý đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã.',
      abstained: true,
      suggestions: ['Đăng ký khai sinh'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'ABSTAIN',
        displayText:
          'Hệ thống trợ lý đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc liên hệ trực tiếp Bộ phận Một cửa UBND xã.',
        answerOrigin: 'FALLBACK_OVERLOAD',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: true,
        cached: false,
        showCitations: false,
        showProcedureMenu: false,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    });
    const resolvedOverload = resolveChatDisplay(overloadResp);
    expect(resolvedOverload.rawDecision).toBe('ABSTAIN');
    expect(resolvedOverload.answerOrigin).toBe('FALLBACK_OVERLOAD');
    expect(resolvedOverload.fallbackUsed).toBe(true);
    expect(resolvedOverload.showProcedureMenu).toBe(false);
    expect(resolveAbstentionHeaderTitle(resolvedOverload, 'online')).toBe(
      'Hệ thống trợ lý đang tạm quá tải'
    );
  });

  it('handles greeting and offline KB responses consistently without display metadata', () => {
    const greetingResp = evaluateOfflineLegalRag('xin chào', 'Phường Long Xuyên');
    const resolvedGreeting = resolveChatDisplay(greetingResp);
    expect(resolvedGreeting.rawDecision).toBe('ANSWER');
    expect(resolvedGreeting.answerOrigin).toBe('UNKNOWN');
    expect(resolvedGreeting.hitlRecordStatus).toBe('NOT_RECORDED');
    expect(resolvedGreeting.showCitations).toBe(false);
    expect(resolvedGreeting.showProcedureMenu).toBe(true);
    expect(resolvedGreeting.displayText).toContain('Phường Long Xuyên');

    const offlineAnswer = evaluateOfflineLegalRag(
      'Thủ tục đăng ký thường trú mẫu CT01 cần giấy tờ gì?',
      'Phường Long Xuyên'
    );
    const resolvedOfflineAnswer = resolveChatDisplay(offlineAnswer);
    expect(resolvedOfflineAnswer.rawDecision).toBe('ANSWER');
    expect(resolvedOfflineAnswer.showCitations).toBe(true);
    expect(resolvedOfflineAnswer.sourceCount).toBe(1);

    const offlineUncertain = evaluateOfflineLegalRag(
      'sóc nuôi hồ sơ đặc thù 1985',
      'Phường Rạch Giá'
    );
    const resolvedOfflineUncertain = resolveChatDisplay(offlineUncertain);
    expect(resolvedOfflineUncertain.rawDecision).toBe('ABSTAIN');
    expect(resolvedOfflineUncertain.hitlRecordStatus).toBe('NOT_RECORDED');
    expect(resolvedOfflineUncertain.isConfirmedHitlRecorded).toBe(false);
    expect(resolvedOfflineUncertain.showProcedureMenu).toBe(true);
    expect(resolveAbstentionHeaderTitle(resolvedOfflineUncertain, 'offline')).toBe(
      'Chưa tìm thấy trong dữ liệu ngoại tuyến'
    );
  });

  it('applies strict legacy fallback when response.display is absent (never infers RECORDED)', () => {
    // Legacy HITL with cached=false MUST become UNCONFIRMED + neutral text
    const legacyHitlUncached = makeBaseRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: false,
      suggestions: ['Đăng ký khai sinh'],
    });
    const resolvedUncached = resolveChatDisplay(legacyHitlUncached);
    expect(resolvedUncached.rawDecision).toBe('HITL');
    expect(resolvedUncached.hitlRecordStatus).toBe('UNCONFIRMED');
    expect(resolvedUncached.isConfirmedHitlRecorded).toBe(false);
    expect(resolvedUncached.answerOrigin).toBe('DETERMINISTIC_GUARDRAIL');
    expect(resolvedUncached.displayText).toBe(NEUTRAL_HITL_DISPLAY_TEXT);
    expect(resolvedUncached.displayText).not.toContain('đã được ghi nhận');
    expect(resolveAbstentionHeaderTitle(resolvedUncached, 'online')).toBe(
      'Chưa đủ thông tin để trả lời ngay'
    );

    // Legacy HITL with cached=true MUST become CACHED_PREVIOUSLY + neutral text
    const legacyHitlCached = makeBaseRagResponse({
      answer: 'Câu hỏi đã được ghi nhận để cán bộ rà soát.',
      abstained: true,
      hitlQueued: true,
      cached: true,
      suggestions: ['Đăng ký kết hôn'],
    });
    const resolvedCached = resolveChatDisplay(legacyHitlCached);
    expect(resolvedCached.rawDecision).toBe('HITL');
    expect(resolvedCached.hitlRecordStatus).toBe('CACHED_PREVIOUSLY');
    expect(resolvedCached.isConfirmedHitlRecorded).toBe(false);
    expect(resolvedCached.displayText).toBe(NEUTRAL_HITL_DISPLAY_TEXT);

    // Legacy SCOPE_ROUTER_REDIRECT hides procedure menu even if suggestions exist
    const legacyScopeRedirect = makeBaseRagResponse({
      answer: 'Câu hỏi nằm ngoài phạm vi hành chính xã/phường.',
      abstained: true,
      abstentionReason: 'SCOPE_ROUTER_REDIRECT:WEATHER',
      suggestions: ['Đăng ký khai sinh'],
    });
    const resolvedScope = resolveChatDisplay(legacyScopeRedirect);
    expect(resolvedScope.rawDecision).toBe('ABSTAIN');
    expect(resolvedScope.showProcedureMenu).toBe(false);
    expect(resolvedScope.showCitations).toBe(false);

    // Null/undefined safe fallback
    const resolvedNull = resolveChatDisplay(null);
    expect(resolvedNull.rawDecision).toBe('ABSTAIN');
    expect(resolvedNull.displayText).toBe('');
    expect(resolvedNull.isConfirmedHitlRecorded).toBe(false);
  });

  it('preserves display and cached flag in askCivicAgent and askLegalRag', async () => {
    const agentPayload: AgentChatResponse = {
      answer: 'Câu hỏi đã được ghi nhận.',
      role: 'CITIZEN',
      steps: [],
      actionCards: [],
      citations: [],
      abstained: true,
      fallbackUsed: false,
      budgetExhausted: false,
      totalLatencyMs: 95,
      hitlQueued: true,
      needsClarification: false,
      suggestions: ['Đăng ký khai sinh'],
      display: {
        contractVersion: '1.1',
        rawDecision: 'HITL',
        displayText: NEUTRAL_HITL_DISPLAY_TEXT,
        answerOrigin: 'DETERMINISTIC_GUARDRAIL',
        hitlRecordStatus: 'CACHED_PREVIOUSLY',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: true,
        showCitations: false,
        showProcedureMenu: true,
        verifiedProcedureCode: null,
        sourceCount: 0,
      },
    };

    const ragPayload: RagAskResponse = makeBaseRagResponse({
      answer: 'Thủ tục đăng ký kết hôn gồm tờ khai và giấy xác nhận.',
      resolvedProcedureCode: 'TTHC-HT-02',
      display: {
        contractVersion: '1.1',
        rawDecision: 'ANSWER',
        displayText: 'Thủ tục đăng ký kết hôn gồm tờ khai và giấy xác nhận.',
        answerOrigin: 'TEMPLATE_VERIFIED',
        hitlRecordStatus: 'NOT_RECORDED',
        permissionDenied: false,
        injectionBlocked: false,
        fallbackUsed: false,
        cached: false,
        showCitations: true,
        showProcedureMenu: true,
        verifiedProcedureCode: 'TTHC-HT-02',
        sourceCount: 1,
      },
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (url) => {
      if (url === '/agent/chat') {
        return {
          data: { success: true, data: agentPayload } satisfies ApiResponse<AgentChatResponse>,
        };
      }
      return {
        data: { success: true, data: ragPayload } satisfies ApiResponse<RagAskResponse>,
      };
    });

    const agentRes = await askCivicAgent(
      { question: 'Câu hỏi vùng xám từ cache' },
      { bypassCircuit: true }
    );
    expect(agentRes.display).toEqual(agentPayload.display);
    expect(agentRes.cached).toBe(true);
    expect(resolveChatDisplay(agentRes).hitlRecordStatus).toBe('CACHED_PREVIOUSLY');

    const ragRes = await askLegalRag(
      { question: 'Đăng ký kết hôn' },
      { bypassCircuit: true }
    );
    expect(ragRes.display).toEqual(ragPayload.display);
    expect(resolveChatDisplay(ragRes).answerOrigin).toBe('TEMPLATE_VERIFIED');
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('wires LegalRagChatScreen + ChatTurnCard to resolveChatDisplay, canonical TTS text, gated menu, and gated citations', () => {
    const screenSrc = readFileSync(
      resolve(__dirname, '../screens/LegalRagChatScreen.tsx'),
      'utf8'
    );
    const cardSrc = readFileSync(
      resolve(__dirname, '../components/ChatTurnCard.tsx'),
      'utf8'
    );
    const combinedSrc = `${screenSrc}\n${cardSrc}`;
    expect(combinedSrc).toContain('resolveChatDisplay(response)');
    expect(combinedSrc).toContain('sanitizeCitizenAnswerText(');
    expect(combinedSrc).toContain('formatChatAnswerWithFraming(');
    expect(combinedSrc).toContain('resolveAbstentionHeaderTitle(');
    expect(combinedSrc).toContain('resolvedDisplay.showProcedureMenu');
    expect(combinedSrc).toContain('resolvedDisplay.showCitations');
    expect(combinedSrc).not.toContain('sanitizeCitizenAnswerText(response.answer)');
  });
});
