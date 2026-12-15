/**
 * SmartWard AI Mobile — Tab 1: 40 TTHC & Hỏi Đáp AI (Clean Mobile Pro Max)
 * - Bỏ hoàn toàn thanh kỹ thuật thừa (θ = 0.78, Offline 40, mã xã...) khỏi mặt tiền
 * - Nút bấm tối giản, 1 thẻ trả lời trắng phẳng phân cách bằng đường kẻ mảnh (không lồng hộp)
 * - Hỗ trợ đầy đủ: 40 TTHC Online/Offline, Guardrail an toàn, TTS MỞ/TẮT, Tải .DOCX/.PDF (0 nút In)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  ArrowRight,
  Bot,
  FileText,
  HeartHandshake,
  Home,
  Layers,
  RotateCcw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react-native';
import {
  askCivicAgent,
  createRagIdempotencyKey,
  fetchProcedures,
  isTimeoutError,
  resetRagBackendCircuit,
  warmUpRagBackend,
} from '../api/client';
import {
  ChatTurnCard,
  type AnonymousTurnFeedback,
  type MobileChatTurnItem,
} from '../components/ChatTurnCard';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import {
  createChatScrollState,
  beginSendRequest,
  onAsyncReplySettled,
  onUserScrollDragStart,
  registerTurnTopOffset,
  resetChatScrollSession,
  updateScrollMetrics,
  type ChatScrollState,
} from '../core/chatScrollController';
import { buildCompactChatAnswer } from '../core/compactChatAnswer';
import { detectFrustrationOrWaitingQuery } from '../core/answerFirstDisplay';
import {
  getDirectAnswerFlagsKey,
  resolveDirectAnswerFlags,
} from '../core/directAnswerFlags';
import { resolveDirectAnswer } from '../core/directAnswerResolver';
import { stripVietnameseAccents } from '../core/chatContextTypes';
import { PUBLIC_CATALOG_VERSION } from '../core/publicCatalogFacts';
import { splitSearchMatch } from '../core/searchMatch';
import { normalizeVietnameseText } from '../core/angiangWards';
import {
  AN_GIANG_40_PROCEDURES,
  buildFivePartAnswer,
  evaluateOfflineLegalRag,
  isGreetingOrSmallTalk,
  isShortOrVagueQuery,
  matchesProcedureFilter,
  PROCEDURE_FILTER_CHIPS,
  resolveCoreFormTypeForProcedure,
  buildNoSuitableProcedureGuidance,
  type FivePartLegalAnswer,
  type ProcedureFilterKey,
} from '../core/legalKnowledgeBase';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
  resolveSafeHistoryProcedureCode,
  updateContextAfterBotReply,
  type ChatAnswerFraming,
  type ChatContextFrame,
  type ChatPendingQuestion,
  type PostDecisionPresentation,
} from '../core/chatContextFrame';
import type { RootTabParamList } from '../navigation/BottomTabNavigator';
import {
  getCachedProcedures,
  upsertCachedProcedures,
} from '../storage/sqliteDb';
import { useResponsivePhone } from '../theme/responsive';
import {
  COLORS,
  DOMAIN_THRESHOLDS,
  MIN_TOUCH_TARGET,
  RADIUS,
  SPACING,
} from '../theme/tokens';
import type {
  CoreFormType,
  ProcedureItem,
  RagAskRequest,
  RagAskResponse,
} from '../types/api.types';

const RAG_ONLINE_CACHE_TTL_MS = 5 * 60 * 1000;
const RAG_OFFLINE_CACHE_TTL_MS = 60 * 1000;
const RAG_SESSION_CACHE_MAX_ENTRIES = 40;

interface RagTurn extends MobileChatTurnItem {
  answerFraming?: ChatAnswerFraming;
}

interface RagSessionCacheEntry {
  rawResponse: RagAskResponse;
  fiveParts?: FivePartLegalAnswer;
  source: 'online' | 'offline';
  expiresAt: number;
}

  function formatLatencyBadge(
  source?: 'online' | 'offline' | 'cache',
  latencyMs?: number,
  fallbackReason?: 'timeout' | 'offline',
  upgradingOnline?: boolean
): string {
  const safeMs = Math.max(1, latencyMs ?? 1);
  if (upgradingOnline) {
    return `Hiển thị nhanh • ${safeMs}ms • Đang đối chiếu AI trực tuyến…`;
  }
  if (source === 'online') {
    const timeLabel = safeMs >= 1000 ? `${(safeMs / 1000).toFixed(1)}s` : `${safeMs}ms`;
    return `Trực tuyến • ${timeLabel}`;
  }
  if (source === 'cache') {
    return `Bộ nhớ đệm • ${safeMs}ms`;
  }
  if (fallbackReason === 'timeout') {
    return `Ngoại tuyến (quá giờ chờ — chưa chắc đã ghi nhận) • ${safeMs}ms`;
  }
  return `Trả lời ngoại tuyến • ${safeMs}ms`;
}

function highlightedLabel(label: string, query: string) {
  return splitSearchMatch(label, query).map((part, index) =>
    part.matched ? <Text key={index} style={styles.searchMatch}>{part.text}</Text> : part.text
  );
}

function applyPostDecisionPresentationToMobile(
  resp: RagAskResponse & { fiveParts?: FivePartLegalAnswer },
  presentation: PostDecisionPresentation
): RagAskResponse & { fiveParts?: FivePartLegalAnswer } {
  if (!presentation.displayTextOverride && presentation.overrideSuggestions === undefined) {
    return resp;
  }
  const nextText = presentation.displayTextOverride ?? resp.display?.displayText ?? resp.answer;
  const nextSuggestions = presentation.overrideSuggestions ?? resp.suggestions;
  return {
    ...resp,
    answer: nextText,
    suggestions: nextSuggestions,
    fiveParts: presentation.displayTextOverride ? undefined : resp.fiveParts,
    display: resp.display
      ? {
          ...resp.display,
          displayText: nextText,
          showProcedureMenu: (nextSuggestions?.length ?? 0) > 0,
        }
      : undefined,
  };
}

export const LegalRagChatScreen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const { currentWard } = useWard();
  const { typography, fontScaleMode, stopSpeaking } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const insets = useSafeAreaInsets();
  const keyboardVerticalOffset = Platform.OS === 'ios' ? insets.top + 52 : 0;

  const chatScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const ragCacheRef = useRef<Map<string, RagSessionCacheEntry>>(new Map());
  const feedbackLogRef = useRef<AnonymousTurnFeedback[]>([]);
  const scrollStateRef = useRef<ChatScrollState>(createChatScrollState(0));
  const contextFrameRef = useRef<ChatContextFrame>(createEmptyChatContextFrame(currentWard.code));
  const conversationEpochRef = useRef<number>(0);
  const topicEpochRef = useRef<number>(0);

  const directFlags = useMemo(() => resolveDirectAnswerFlags(), []);
  const directFlagsKey = useMemo(() => getDirectAnswerFlagsKey(directFlags), [directFlags]);

  const [subTab, setSubTab] = useState<'chat' | 'catalog'>('chat');
  const [showOneStopModal, setShowOneStopModal] = useState(false);
  const [procedures, setProcedures] = useState<ProcedureItem[]>(AN_GIANG_40_PROCEDURES);
  const [activeFilter, setActiveFilter] = useState<ProcedureFilterKey>('ALL');
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [questionInput, setQuestionInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [turns, setTurns] = useState<RagTurn[]>([]);

  // Invalidate cache & scroll state cleanly whenever active ward scope changes
  useEffect(() => {
    conversationEpochRef.current += 1;
    topicEpochRef.current += 1;
    ragCacheRef.current.clear();
    scrollStateRef.current = resetChatScrollSession(scrollStateRef.current);
    contextFrameRef.current = createEmptyChatContextFrame(currentWard.code);
    setIsAsking(false);
  }, [currentWard.code]);

  // Stop TTS immediately when leaving Tab 1 or unmounting
  useEffect(() => {
    const unsubscribeBlur = navigation.addListener('blur', () => {
      stopSpeaking();
    });
    return () => {
      unsubscribeBlur();
      stopSpeaking();
    };
  }, [navigation, stopSpeaking]);

  // Sync 40 TTHC silently in background + warm up TLS/Railway container before first question
  useEffect(() => {
    void warmUpRagBackend();
    let mounted = true;
    (async () => {
      try {
        const remoteList = await fetchProcedures();
        if (mounted && remoteList.length > 0) {
          setProcedures(remoteList);
          await upsertCachedProcedures(remoteList);
          return;
        }
      } catch {
        // Fallback to SQLite
      }

      try {
        const cached = await getCachedProcedures();
        if (mounted && cached.length > 0) {
          setProcedures(
            cached.map((row) => ({
              procedureCode: row.procedure_code,
              officialPortalCode: row.legal_basis || undefined,
              procedureName: row.procedure_name,
              category: row.category,
              agency: 'UBND cấp xã / phường',
              processingTime: row.processing_time || 'Theo quy định',
              fee: row.fee_text || 'Theo quy định',
              status: 'ACTIVE',
              chunksCount: 4,
              formType: (row.form_type as CoreFormType | null) || undefined,
            }))
          );
          return;
        }
      } catch {
        // Fallback to bundled
      }

      if (mounted) {
        setProcedures(AN_GIANG_40_PROCEDURES);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const quickCards = useMemo(
    () => [
      {
        code: 'TTHC-CR-01',
        title: 'Thường trú',
        sub: 'Mẫu CT01',
        Icon: Home,
        prompt: `Thủ tục đăng ký thường trú mẫu CT01 tại ${currentWard.name} cần giấy tờ gì?`,
      },
      {
        code: 'TTHC-HT-01',
        title: 'Khai sinh',
        sub: 'Miễn phí',
        Icon: FileText,
        prompt: `Thủ tục đăng ký khai sinh cho trẻ mới sinh tại ${currentWard.name} gồm giấy tờ gì?`,
      },
      {
        code: 'TTHC-HT-02',
        title: 'Kết hôn',
        sub: 'Giấy độc thân',
        Icon: HeartHandshake,
        prompt: `Thủ tục đăng ký kết hôn và giấy xác nhận tình trạng hôn nhân tại ${currentWard.name}?`,
      },
      {
        code: 'TTHC-BT-01',
        title: 'Bảo trợ XH',
        sub: 'Người cao tuổi',
        Icon: Users,
        prompt: `Hồ sơ hưởng trợ cấp bảo trợ xã hội hằng tháng cho người cao tuổi tại ${currentWard.name}?`,
      },
    ],
    [currentWard.name]
  );

  const filteredProcedures = useMemo(() => {
    const normKw = normalizeVietnameseText(catalogKeyword);
    return procedures.filter((p) => {
      if (!matchesProcedureFilter(p, activeFilter)) return false;
      if (!normKw) return true;
      return (
        normalizeVietnameseText(p.procedureName).includes(normKw) ||
        normalizeVietnameseText(p.procedureCode).includes(normKw) ||
        normalizeVietnameseText(p.category).includes(normKw)
      );
    });
  }, [procedures, activeFilter, catalogKeyword]);

  const storeRagSessionCache = useCallback(
    (key: string, entry: Omit<RagSessionCacheEntry, 'expiresAt'>, ttlMs: number) => {
      const cache = ragCacheRef.current;
      if (cache.size >= RAG_SESSION_CACHE_MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) {
          cache.delete(oldestKey);
        }
      }
      cache.set(key, {
        ...entry,
        expiresAt: Date.now() + ttlMs,
      });
    },
    []
  );

  const handleAskQuestion = useCallback(
    async (rawQuestion: string, options?: { forceOnline?: boolean; idempotencyKey?: string }) => {
      const cleanQ = rawQuestion.trim();
      if (!cleanQ || isAsking) return;

      const startedAt = Date.now();
      const requestEpoch = conversationEpochRef.current;
      const turnId = `rag-${startedAt}-${Math.random().toString(36).slice(2, 6)}`;
      const sendCtrl = beginSendRequest(
        scrollStateRef.current,
        turnId,
        normalizeVietnameseText(cleanQ),
        startedAt
      );
      if (!sendCtrl.accepted) {
        return;
      }
      scrollStateRef.current = sendCtrl.nextState;
      const requestId = sendCtrl.requestId;

      const turnResolution = advanceContextOnUserInput(
        contextFrameRef.current,
        cleanQ,
        currentWard.code
      );
      contextFrameRef.current = turnResolution.nextFrame;
      if (turnResolution.topicSwitched || turnResolution.contextResetReason) {
        topicEpochRef.current += 1;
      }
      const activeTopicEpoch = topicEpochRef.current;
      const isOosOrSmallTalk =
        turnResolution.contextResetReason === 'OUT_OF_SCOPE' ||
        turnResolution.contextResetReason === 'SMALL_TALK';
      const outboundQ = turnResolution.outboundQuery;

      const idempotencyKey = options?.idempotencyKey || createRagIdempotencyKey(outboundQ);
      const createdAt = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const procScope =
        !turnResolution.topicSwitched && turnResolution.nextFrame.documentInFocus?.procedureCode
          ? turnResolution.nextFrame.documentInFocus.procedureCode
          : 'NONE';
      const actionScope = turnResolution.nextFrame.activeAction || 'GENERAL';
      const factsScope = (turnResolution.nextFrame.requestedFacts || []).join(',');
      const cacheKey = [
        requestEpoch,
        'citizen',
        currentWard.code,
        procScope,
        actionScope,
        factsScope,
        directFlagsKey,
        PUBLIC_CATALOG_VERSION,
        normalizeVietnameseText(outboundQ),
      ].join('::');

      stopSpeaking();
      setSubTab('chat');
      setQuestionInput('');

      const finalizeTurnReply = (
        rawResp: RagAskResponse & { fiveParts?: FivePartLegalAnswer },
        source: 'online' | 'offline' | 'cache',
        fallbackReason?: 'timeout' | 'offline',
        latencyMsOverride?: number
      ) => {
        const directRes = resolveDirectAnswer(
          turnResolution,
          { ...rawResp, activeWardCode: currentWard.code },
          {
            flags: directFlags,
            activeWardScope: currentWard.code,
            activeWardName: currentWard.name,
            isOffline: source === 'offline',
          }
        );
        const compactAnswer = buildCompactChatAnswer(directRes);
        const presentedResp = applyPostDecisionPresentationToMobile(
          rawResp,
          directRes.postPresentation
        );
        contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
          ...presentedResp,
          scenarioMatched: compactAnswer.mode === 'SCENARIO_GUIDANCE' ||
            (!compactAnswer.sourceReviewedFacts && Boolean(directRes.postPresentation.scenarioMatched)),
          suppressGuessedProcedure: Boolean(compactAnswer.suppressGuessedProcedure),
          askedQuestionInReply: /[?？]["'”’)\]]*\s*$/.test(compactAnswer.summary),
          ...(compactAnswer.pendingQuestion !== undefined
            ? { pendingQuestion: compactAnswer.pendingQuestion }
            : directRes.postPresentation.pendingQuestionSignal !== undefined
              ? { pendingQuestion: directRes.postPresentation.pendingQuestionSignal }
              : {}),
        });
        if (
          isOosOrSmallTalk ||
          (contextFrameRef.current.turnCount === 0 && !contextFrameRef.current.documentInFocus)
        ) {
          topicEpochRef.current += 1;
        }
        return {
          presentedResp,
          compactAnswer,
          presentation: directRes.postPresentation,
          latencyMs: latencyMsOverride ?? Math.max(1, Date.now() - startedAt),
          source,
          fallbackReason,
        };
      };

      // Fast Path A: Greeting, small-talk, or standalone vague queries without active context
      const allowVagueFastPath =
        !turnResolution.nextFrame.documentInFocus && !turnResolution.justConfirmedRegistrationYear;
      const isFrustrationFastPath = detectFrustrationOrWaitingQuery(stripVietnameseAccents(outboundQ));
      if (
        !options?.forceOnline &&
        (isFrustrationFastPath || isGreetingOrSmallTalk(outboundQ) || (allowVagueFastPath && isShortOrVagueQuery(outboundQ)))
      ) {
        const offlineResp = evaluateOfflineLegalRag(
          outboundQ,
          currentWard.name,
          currentWard.officeAddress
        );
        const finalized = finalizeTurnReply(
          offlineResp,
          'offline',
          undefined,
          offlineResp.responseTimeMs ?? Math.max(1, Date.now() - startedAt)
        );
        scrollStateRef.current = onAsyncReplySettled(
          scrollStateRef.current,
          requestEpoch,
          requestId
        ).nextState;
        setTurns((prev) => [
          ...prev,
          {
            id: turnId,
            topicEpoch: activeTopicEpoch,
            scenarioMatched: Boolean(finalized.presentation.scenarioMatched),
            pendingQuestion:
              finalized.compactAnswer.pendingQuestion ??
              finalized.presentation.pendingQuestionSignal ??
              null,
            question: cleanQ,
            pending: false,
            response: finalized.presentedResp,
            fiveParts: finalized.presentedResp.fiveParts,
            compactAnswer: finalized.compactAnswer,
            responseSource: 'offline',
            latencyMs: finalized.latencyMs,
            createdAt,
          },
        ]);
        return;
      }

      // Fast Path B: Instant hit from isolated session cache storing RAW response (no double framing)
      if (!options?.forceOnline) {
        const cached = ragCacheRef.current.get(cacheKey);
        if (cached && Date.now() <= cached.expiresAt) {
          const finalized = finalizeTurnReply(
            { ...cached.rawResponse, fiveParts: cached.fiveParts },
            'cache'
          );
          scrollStateRef.current = onAsyncReplySettled(
            scrollStateRef.current,
            requestEpoch,
            requestId
          ).nextState;
          setTurns((prev) => [
            ...prev,
            {
              id: turnId,
              topicEpoch: activeTopicEpoch,
              scenarioMatched: Boolean(finalized.presentation.scenarioMatched),
              pendingQuestion:
                finalized.compactAnswer.pendingQuestion ??
                finalized.presentation.pendingQuestionSignal ??
                null,
              question: cleanQ,
              pending: false,
              response: finalized.presentedResp,
              fiveParts: finalized.presentedResp.fiveParts,
              compactAnswer: finalized.compactAnswer,
              answerFraming: finalized.presentation.answerFraming,
              responseSource: 'cache',
              latencyMs: finalized.latencyMs,
              createdAt,
            },
          ]);
          return;
        }
      }

      // Optimistic UI: Show citizen message & compact pending state inside same card (zero offline flash!)
      const activeFocusCode = turnResolution.nextFrame.documentInFocus?.procedureCode ?? null;
      const history: NonNullable<RagAskRequest['history']> = [];
      if (!turnResolution.topicSwitched && !isOosOrSmallTalk) {
        for (const prevTurn of turns
          .filter((t) => t.topicEpoch === activeTopicEpoch && !t.pending && t.response)
          .slice(-2)) {
          const rawServerCode =
            prevTurn.response!.resolvedProcedureCode ||
            prevTurn.response!.citations?.[0]?.procedureCode ||
            null;
          const guessed = Boolean(prevTurn.compactAnswer?.suppressGuessedProcedure);
          const safeCode = resolveSafeHistoryProcedureCode(
            activeFocusCode,
            rawServerCode,
            prevTurn.compactAnswer?.procedureCode ?? null,
            guessed
          );
          const serverMismatch = Boolean(
            activeFocusCode &&
              rawServerCode &&
              rawServerCode.trim().toUpperCase() !== activeFocusCode.trim().toUpperCase()
          );
          const safeBotText =
            guessed || serverMismatch || prevTurn.compactAnswer?.sourceReviewedFacts || (prevTurn.compactAnswer?.blockedFields?.length ?? 0) > 0
              ? prevTurn.compactAnswer?.summary || prevTurn.response!.answer
              : prevTurn.response!.answer;
          history.push({ sender: 'citizen', text: prevTurn.question });
          history.push({
            sender: 'bot',
            text: safeBotText,
            procedureCode: safeCode,
          });
        }
      }

      setIsAsking(true);
      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          idempotencyKey,
          topicEpoch: activeTopicEpoch,
          question: cleanQ,
          pending: true,
          createdAt,
        },
      ]);

      try {
        if (options?.forceOnline) {
          resetRagBackendCircuit();
        }
        const onlineResp = await askCivicAgent(
          {
            question: outboundQ,
            wardName: currentWard.name,
            wardCode: currentWard.code,
            threshold: DOMAIN_THRESHOLDS.ragDirectAnswerSimilarity,
            idempotencyKey,
            history: history.length > 0 ? history : undefined,
          },
          { bypassCircuit: options?.forceOnline }
        );

        const settle = onAsyncReplySettled(scrollStateRef.current, requestEpoch, requestId);
        if (!settle.acceptReply || conversationEpochRef.current !== requestEpoch) {
          return;
        }
        scrollStateRef.current = settle.nextState;

        const matchedCode = onlineResp.citations?.[0]?.procedureCode;
        const matchedOfflineEntry = matchedCode
          ? AN_GIANG_40_PROCEDURES.find((p) => p.procedureCode === matchedCode)
          : undefined;
        const fiveParts = matchedOfflineEntry
          ? buildFivePartAnswer(matchedOfflineEntry, currentWard.name, currentWard.officeAddress)
          : undefined;
        const rawOnlineWithParts = { ...onlineResp, fiveParts };

        // Store RAW backend payload in session cache (never post-formatted framing)
        storeRagSessionCache(
          cacheKey,
          { rawResponse: onlineResp, fiveParts, source: 'online' },
          RAG_ONLINE_CACHE_TTL_MS
        );

        const finalized = finalizeTurnReply(rawOnlineWithParts, 'online');
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  pending: false,
                  scenarioMatched: Boolean(finalized.presentation.scenarioMatched),
                  pendingQuestion:
                    finalized.compactAnswer.pendingQuestion ??
                    finalized.presentation.pendingQuestionSignal ??
                    null,
                  response: finalized.presentedResp,
                  fiveParts: finalized.presentedResp.fiveParts,
                  compactAnswer: finalized.compactAnswer,
                  answerFraming: finalized.presentation.answerFraming,
                  responseSource: 'online',
                  latencyMs: finalized.latencyMs,
                }
              : t
          )
        );
      } catch (err) {
        const settle = onAsyncReplySettled(scrollStateRef.current, requestEpoch, requestId);
        if (!settle.acceptReply || conversationEpochRef.current !== requestEpoch) {
          return;
        }
        scrollStateRef.current = settle.nextState;

        const localStarted = Date.now();
        const offlineResp = evaluateOfflineLegalRag(
          outboundQ,
          currentWard.name,
          currentWard.officeAddress
        );
        const timedOut = isTimeoutError(err);
        const fallbackReason: 'timeout' | 'offline' = timedOut ? 'timeout' : 'offline';
        storeRagSessionCache(
          cacheKey,
          { rawResponse: offlineResp, fiveParts: offlineResp.fiveParts, source: 'offline' },
          RAG_OFFLINE_CACHE_TTL_MS
        );

        const finalized = finalizeTurnReply(
          offlineResp,
          'offline',
          fallbackReason,
          offlineResp.responseTimeMs ?? Math.max(1, Date.now() - localStarted)
        );
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  idempotencyKey,
                  pending: false,
                  scenarioMatched: Boolean(finalized.presentation.scenarioMatched),
                  pendingQuestion:
                    finalized.compactAnswer.pendingQuestion ??
                    finalized.presentation.pendingQuestionSignal ??
                    null,
                  response: finalized.presentedResp,
                  fiveParts: finalized.presentedResp.fiveParts,
                  compactAnswer: finalized.compactAnswer,
                  responseSource: 'offline',
                  fallbackReason,
                  latencyMs: finalized.latencyMs,
                }
              : t
          )
        );
      } finally {
        if (conversationEpochRef.current === requestEpoch) {
          setIsAsking(false);
        }
      }
    },
    [
      currentWard.code,
      currentWard.name,
      currentWard.officeAddress,
      directFlags,
      directFlagsKey,
      isAsking,
      stopSpeaking,
      storeRagSessionCache,
      turns,
    ]
  );

  const handleResetChat = useCallback(() => {
    conversationEpochRef.current += 1;
    topicEpochRef.current += 1;
    ragCacheRef.current.clear();
    scrollStateRef.current = resetChatScrollSession(scrollStateRef.current);
    setIsAsking(false);
    stopSpeaking();
    contextFrameRef.current = resetChatContextFrame();
    setTurns([]);
  }, [stopSpeaking]);

  const handleNoSuitableProcedure = useCallback(() => {
    stopSpeaking();
    const guidance = buildNoSuitableProcedureGuidance(currentWard.name, currentWard.officeAddress);
    const localResp: RagAskResponse = {
      answer: guidance,
      abstained: true,
      needsClarification: false,
      hitlQueued: false,
      maxSimilarity: 0,
      appliedThreshold: DOMAIN_THRESHOLDS.ragDirectAnswerSimilarity,
      citations: [],
      cached: true,
      responseTimeMs: 1,
      disclaimer: 'Vui lòng liên hệ Bộ phận Một cửa UBND cấp xã/phường để được hỗ trợ trực tiếp.',
      suggestions: [],
    };
    const directRes = resolveDirectAnswer('Không có thủ tục nào phù hợp', localResp, {
      flags: directFlags,
      activeWardScope: currentWard.code,
      activeWardName: currentWard.name,
      isOffline: true,
    });
    const newTurn: RagTurn = {
      id: `rag-none-${Date.now()}`,
      question: 'Không có thủ tục nào phù hợp',
      response: localResp,
      compactAnswer: buildCompactChatAnswer(directRes),
      responseSource: 'offline',
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [...prev, newTurn]);
  }, [currentWard.code, currentWard.name, currentWard.officeAddress, directFlags, stopSpeaking]);

  const handleNavigateToPrecheck = useCallback(
    (formType: CoreFormType, initialDraft?: Record<string, unknown>) => {
      stopSpeaking();
      navigation.navigate('SmartFormTab', {
        initialFormType: formType,
        ...(initialDraft ? { initialDraft } : {}),
      } as never);
    },
    [navigation, stopSpeaking]
  );

  const handleLayoutTurn = useCallback((turnId: string, y: number) => {
    const reg = registerTurnTopOffset(scrollStateRef.current, turnId, y);
    scrollStateRef.current = reg.nextState;
    if (reg.targetScrollY !== null) {
      chatScrollRef.current?.scrollTo({ y: reg.targetScrollY, animated: true });
    }
  }, []);

  const handleAskSuggestion = useCallback(
    (prompt: string) => {
      void handleAskQuestion(prompt);
    },
    [handleAskQuestion]
  );

  const handleRetryOnline = useCallback(
    (question: string, idempotencyKey?: string) => {
      void handleAskQuestion(question, { forceOnline: true, idempotencyKey });
    },
    [handleAskQuestion]
  );

  const handleAnonymousFeedback = useCallback((feedback: AnonymousTurnFeedback) => {
    // Strictly client-side anonymized category telemetry; NEVER send query/history/IP/deviceId to /rag/feedback
    const ring = feedbackLogRef.current;
    if (ring.length >= 100) ring.shift();
    ring.push(feedback);
  }, []);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      {/* Compact 2-Mode Switcher + Clear Chat Button */}
      <View
        style={[
          styles.segmentedWrap,
          { paddingHorizontal: responsive.horizontalPadding },
        ]}
      >
        <View style={styles.segmentedTrack}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: subTab === 'chat' }}
            onPress={() => setSubTab('chat')}
            style={[
              styles.segmentedBtn,
              subTab === 'chat' && styles.segmentedBtnActive,
            ]}
          >
            <Bot
              size={15}
              color={subTab === 'chat' ? COLORS.citizenBubble : COLORS.textSecondary}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.segmentedText,
                subTab === 'chat' && styles.segmentedTextActive,
              ]}
            >
              Hỏi đáp
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: subTab === 'catalog' }}
            onPress={() => setSubTab('catalog')}
            style={[
              styles.segmentedBtn,
              subTab === 'catalog' && styles.segmentedBtnActive,
            ]}
          >
            <Layers
              size={15}
              color={subTab === 'catalog' ? COLORS.citizenBubble : COLORS.textSecondary}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.segmentedText,
                subTab === 'catalog' && styles.segmentedTextActive,
              ]}
            >
              40 thủ tục
            </Text>
          </Pressable>
        </View>

        {subTab === 'chat' && turns.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Làm mới hội thoại"
            onPress={handleResetChat}
            style={({ pressed }) => [styles.resetIconBtn, pressed && styles.pressed]}
          >
            <RotateCcw size={16} color={COLORS.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {subTab === 'chat' ? (
        <View style={styles.chatWorkspace}>
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatScroll}
            contentContainerStyle={[
              styles.chatScrollContent,
              { paddingHorizontal: responsive.horizontalPadding },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            scrollEventThrottle={100}
            onScrollBeginDrag={() => {
              scrollStateRef.current = onUserScrollDragStart(scrollStateRef.current);
            }}
            onScroll={(e) => {
              scrollStateRef.current = updateScrollMetrics(scrollStateRef.current, {
                offsetY: e.nativeEvent.contentOffset.y,
                contentHeight: e.nativeEvent.contentSize.height,
                layoutHeight: e.nativeEvent.layoutMeasurement.height,
              });
            }}
          >
            {turns.length === 0 ? (
              <View style={styles.emptyWelcome}>
                <Text style={[styles.welcomeHeading, typography.headingLg]}>
                  Tôi có thể giúp gì cho bạn?
                </Text>
                <Text style={[styles.welcomeSub, typography.captionSm]}>
                  Chọn nhanh thủ tục hoặc đặt câu hỏi bên dưới
                </Text>

                <View style={styles.bentoGrid}>
                  {quickCards.map((card) => {
                    const IconComp = card.Icon;
                    return (
                      <Pressable
                        key={card.code}
                        accessibilityRole="button"
                        onPress={() => {
                          void handleAskQuestion(card.prompt);
                        }}
                        style={({ pressed }) => [
                          styles.bentoCard,
                          {
                            width: responsive.bentoColumns === 2 ? '48.5%' : '100%',
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.bentoIconWrap}>
                          <IconComp size={16} color={COLORS.citizenBubble} />
                        </View>
                        <Text
                          style={[styles.bentoTitle, typography.bodyBold]}
                          numberOfLines={1}
                        >
                          {card.title}
                        </Text>
                        <Text
                          style={[styles.bentoMeta, typography.captionSm]}
                          numberOfLines={1}
                        >
                          {card.sub}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSubTab('catalog')}
                  style={({ pressed }) => [styles.viewCatalogBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.viewCatalogText}>Xem tất cả 40 thủ tục</Text>
                  <ArrowRight size={14} color={COLORS.citizenBubble} />
                </Pressable>
              </View>
            ) : (
              turns.map((turn) => {
                const response = turn.response;
                const primaryCitation = response?.citations?.[0];
                const procedureCode =
                  response?.display?.verifiedProcedureCode ||
                  response?.resolvedProcedureCode ||
                  primaryCitation?.procedureCode ||
                  turn.fiveParts?.procedureCode ||
                  'TTHC-AG';
                const procedureName =
                  turn.compactAnswer?.procedureName ||
                  primaryCitation?.procedureName ||
                  turn.fiveParts?.procedureName ||
                  turn.question;
                const matchedFormType = resolveCoreFormTypeForProcedure(procedureCode);
                const legalBasis =
                  primaryCitation?.legalReference || turn.fiveParts?.legalBasis || '';

                return (
                  <ChatTurnCard
                    key={turn.id}
                    turn={turn}
                    currentWardName={currentWard.name}
                    isAsking={isAsking}
                    headingStyle={typography.headingMd}
                    bodyStyle={typography.bodyMd}
                    bodyBoldStyle={typography.bodyBold}
                    captionStyle={typography.captionSm}
                    onLayoutTurn={handleLayoutTurn}
                    onAskSuggestion={handleAskSuggestion}
                    onNoSuitableProcedure={handleNoSuitableProcedure}
                    onRetryOnline={handleRetryOnline}
                    onNavigateToPrecheck={handleNavigateToPrecheck}
                    onOpenMyDossiers={() => {
                      stopSpeaking();
                      navigation.navigate('MyDossiersTab' as never);
                    }}
                    onOpenOneStopOffice={() => setShowOneStopModal(true)}
                    onOpenOfficialSource={(url) => {
                      if (url && /^https:\/\//i.test(url)) {
                        void Linking.openURL(url);
                      } else {
                        setSubTab('catalog');
                      }
                    }}
                    onAnonymousFeedback={handleAnonymousFeedback}
                    matchedFormType={matchedFormType}
                    legalBasis={legalBasis}
                    procedureName={procedureName}
                    procedureCode={procedureCode}
                  />
                );
              })
            )}
          </ScrollView>

          {/* Floating Clean Bottom Composer */}
          <View
            style={[
              styles.composerBar,
              { paddingHorizontal: responsive.horizontalPadding },
            ]}
          >
            <TextInput
              value={questionInput}
              onChangeText={setQuestionInput}
              placeholder="Hỏi thủ tục cần làm..."
              placeholderTextColor={COLORS.textMuted}
              style={[styles.composerInput, typography.bodyMd]}
              returnKeyType="send"
              onSubmitEditing={() => {
                void handleAskQuestion(questionInput);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gửi câu hỏi"
              disabled={isAsking || !questionInput.trim()}
              onPress={() => {
                void handleAskQuestion(questionInput);
              }}
              style={({ pressed }) => [
                styles.composerSendBtn,
                (!questionInput.trim() || isAsking) && styles.composerSendDisabled,
                pressed && styles.pressed,
              ]}
            >
              {isAsking ? (
                <ActivityIndicator size="small" color={COLORS.onPrimary} />
              ) : (
                <Send size={17} color={COLORS.onPrimary} />
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        /* SUB-TAB 2: Clean 40 Procedures Directory */
        <ScrollView
          style={styles.catalogScroll}
          contentContainerStyle={[
            styles.catalogContent,
            { paddingHorizontal: responsive.horizontalPadding },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.catalogSearchWrap}>
            <Search size={16} color={COLORS.textMuted} />
            <TextInput
              value={catalogKeyword}
              onChangeText={setCatalogKeyword}
              placeholder="Tìm thủ tục (VD: CT01, khai sinh)..."
              placeholderTextColor={COLORS.textMuted}
              style={[styles.catalogSearchInput, typography.bodyMd]}
            />
            {catalogKeyword.length > 0 ? (
              <Pressable onPress={() => setCatalogKeyword('')} hitSlop={8}>
                <X size={16} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {PROCEDURE_FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  onPress={() => setActiveFilter(chip.key)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.procList}>
            {filteredProcedures.map((proc) => (
              <Pressable
                key={proc.procedureCode}
                accessibilityRole="button"
                onPress={() => {
                  void handleAskQuestion(
                    `Hướng dẫn thủ tục ${proc.procedureCode}: ${proc.procedureName}`
                  );
                }}
                style={({ pressed }) => [
                  styles.procRow,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.procTextCol}>
                  <Text style={[styles.procName, typography.bodyBold]} numberOfLines={2}>
                    {highlightedLabel(proc.procedureName, catalogKeyword)}
                  </Text>
                  <Text style={[styles.procMeta, typography.captionSm]} numberOfLines={1}>
                    {[proc.procedureCode, proc.category].filter(value =>
                      catalogKeyword.trim() && normalizeVietnameseText(value).includes(normalizeVietnameseText(catalogKeyword))
                    ).map(value => (
                      <Text key={value}>
                        {highlightedLabel(value, catalogKeyword)} •{' '}
                      </Text>
                    ))}
                    {proc.processingTime} • {proc.fee}
                  </Text>
                </View>
                <ArrowRight size={16} color={COLORS.textMuted} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}

      <Modal
        visible={showOneStopModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOneStopModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, typography.headingMd]}>
                Bộ phận Một cửa • {currentWard.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng thông tin Bộ phận Một cửa"
                onPress={() => setShowOneStopModal(false)}
                hitSlop={8}
              >
                <X size={20} color={COLORS.textSecondary} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <Text style={[styles.modalLabel, typography.captionSm]}>Địa chỉ tiếp nhận</Text>
              <Text style={[styles.modalValue, typography.bodyMd]}>{currentWard.officeAddress}</Text>
              <Text style={[styles.modalLabel, typography.captionSm]}>Giờ làm việc</Text>
              <Text style={[styles.modalValue, typography.bodyMd]}>{currentWard.workingHours}</Text>
              <Text style={[styles.modalLabel, typography.captionSm]}>Điện thoại hỗ trợ</Text>
              <Text style={[styles.modalValue, typography.bodyBold]}>{currentWard.phoneNumber}</Text>
            </View>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setShowOneStopModal(false);
                  void Linking.openURL(`tel:${currentWard.phoneNumber.replace(/\s+/g, '')}`);
                }}
                style={({ pressed }) => [styles.modalSecondaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.modalSecondaryText}>Gọi đường dây nóng</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setShowOneStopModal(false);
                  stopSpeaking();
                  navigation.navigate('MyDossiersTab' as never);
                }}
                style={({ pressed }) => [styles.modalPrimaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.modalPrimaryText}>Hồ sơ của tôi</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
  },
  searchMatch: { backgroundColor: '#FFEB99', color: '#000000', fontWeight: 'bold' },
  segmentedWrap: {
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.citizenSurface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  segmentedTrack: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    padding: 3,
    gap: 4,
  },
  segmentedBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  segmentedBtnActive: {
    backgroundColor: COLORS.card,
  },
  segmentedText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  segmentedTextActive: {
    color: COLORS.citizenBubble,
  },
  resetIconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatWorkspace: {
    flex: 1,
  },
  chatScroll: {
    flex: 1,
  },
  chatScrollContent: {
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
    gap: SPACING.md,
    flexGrow: 1,
  },
  emptyWelcome: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  welcomeHeading: {
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  welcomeSub: {
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  bentoGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  bentoCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.md,
    gap: 4,
  },
  bentoIconWrap: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.citizenCrimsonSoftBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  bentoTitle: {
    color: COLORS.textPrimary,
  },
  bentoMeta: {
    color: COLORS.textMuted,
  },
  viewCatalogBtn: {
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewCatalogText: {
    color: COLORS.citizenBubble,
    fontSize: 13,
    fontWeight: '700',
  },
  turnBlock: {
    gap: SPACING.sm,
  },
  citizenRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  citizenBubble: {
    maxWidth: '84%',
    backgroundColor: COLORS.citizenBubble,
    borderRadius: RADIUS.xl,
    borderBottomRightRadius: RADIUS.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  citizenBubbleText: {
    color: COLORS.onPrimary,
  },
  botCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  pendingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  pendingText: {
    color: COLORS.textSecondary,
  },
  cardFooterMeta: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  latencyMetaText: {
    color: COLORS.textMuted,
    flex: 1,
  },
  retryServerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.citizenCrimsonSoftBg,
    borderWidth: 1,
    borderColor: COLORS.citizenCrimsonSoftBorder,
  },
  retryServerText: {
    color: COLORS.citizenCrimson,
    fontSize: 11.5,
    fontWeight: '700',
  },
  abstentionWrap: {
    gap: SPACING.sm,
  },
  abstentionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  warnTitle: {
    color: COLORS.warningText,
    flex: 1,
  },
  errTitle: {
    color: COLORS.errorText,
    flex: 1,
  },
  answerWrap: {
    gap: SPACING.sm,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  answerTitle: {
    color: COLORS.textPrimary,
    flex: 1,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.borderSubtle,
  },
  sectionsList: {
    gap: SPACING.sm,
  },
  sectionItem: {
    gap: 3,
  },
  sectionLabel: {
    color: COLORS.citizenBubble,
  },
  partText: {
    color: COLORS.textPrimary,
  },
  handoffBtn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimsonSoftBg,
    borderWidth: 1,
    borderColor: COLORS.citizenCrimsonSoftBorder,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  handoffBtnText: {
    color: COLORS.citizenCrimson,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  greetingSuggestionsContainer: {
    gap: SPACING.xs,
    paddingTop: SPACING.xs,
  },
  greetingSuggestionsTitle: {
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  greetingSuggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  greetingSuggestionChip: {
    minHeight: 34,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  greetingSuggestionText: {
    color: COLORS.citizenCrimson,
    fontWeight: '700',
  },
  composerBar: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  composerInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
  },
  composerSendBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.citizenCrimson,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  composerSendDisabled: {
    backgroundColor: COLORS.textDisabled,
  },
  catalogScroll: {
    flex: 1,
  },
  catalogContent: {
    paddingBottom: SPACING.xxl,
    gap: SPACING.sm,
  },
  catalogSearchWrap: {
    minHeight: 44,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  catalogSearchInput: {
    flex: 1,
    minWidth: 0,
    color: COLORS.textPrimary,
  },
  filterRow: {
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: 34,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.citizenCrimson,
    borderColor: COLORS.citizenCrimson,
  },
  filterChipText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: COLORS.onPrimary,
  },
  procList: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    overflow: 'hidden',
  },
  procRow: {
    minHeight: MIN_TOUCH_TARGET + 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  procTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  procName: {
    color: COLORS.textPrimary,
  },
  procMeta: {
    color: COLORS.textMuted,
  },
  pressed: {
    opacity: 0.82,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    flex: 1,
  },
  modalBody: {
    gap: 4,
    paddingVertical: SPACING.xs,
  },
  modalLabel: {
    color: COLORS.textMuted,
    marginTop: 4,
  },
  modalValue: {
    color: COLORS.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  modalSecondaryBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  modalSecondaryText: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
  modalPrimaryBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimson,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  modalPrimaryText: {
    color: COLORS.onPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
});
