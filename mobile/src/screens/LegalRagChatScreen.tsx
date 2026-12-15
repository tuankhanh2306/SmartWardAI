/**
 * SmartWard AI Mobile — Tab 1: 40 TTHC & Hỏi Đáp AI (Clean Mobile Pro Max)
 * - Bỏ hoàn toàn thanh kỹ thuật thừa (θ = 0.78, Offline 40, mã xã...) khỏi mặt tiền
 * - Nút bấm tối giản, 1 thẻ trả lời trắng phẳng phân cách bằng đường kẻ mảnh (không lồng hộp)
 * - Hỗ trợ đầy đủ: 40 TTHC Online/Offline, Guardrail an toàn, TTS MỞ/TẮT, Tải .DOCX/.PDF (0 nút In)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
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
  AlertTriangle,
  ArrowRight,
  Bot,
  FileCheck2,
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
import { AgentActionCardsMobile } from '../components/AgentActionCardsMobile';
import { TemplateDownloadBar } from '../components/TemplateDownloadBar';
import { VoiceReaderToggle } from '../components/VoiceReaderToggle';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import {
  resolveAbstentionHeaderTitle,
  resolveChatDisplay,
} from '../core/chatDisplayContract';
import { splitSearchMatch } from '../core/searchMatch';
import { normalizeVietnameseText } from '../core/angiangWards';
import {
  AN_GIANG_40_PROCEDURES,
  buildFivePartAnswer,
  evaluateOfflineLegalRag,
  evaluateRagGuardrailState,
  formatCitizenCitationLabel,
  isGreetingOrSmallTalk,
  isShortOrVagueQuery,
  matchesProcedureFilter,
  PROCEDURE_FILTER_CHIPS,
  resolveCoreFormTypeForProcedure,
  sanitizeCitizenAnswerText,
  buildNoSuitableProcedureGuidance,
  type FivePartLegalAnswer,
  type ProcedureFilterKey,
} from '../core/legalKnowledgeBase';
import {
  advanceContextOnUserInput,
  createEmptyChatContextFrame,
  formatChatAnswerWithFraming,
  resetChatContextFrame,
  resolvePostDecisionPresentation,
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

interface RagTurn {
  id: string;
  idempotencyKey?: string;
  topicEpoch?: number;
  scenarioMatched?: boolean;
  answerFraming?: ChatAnswerFraming;
  pendingQuestion?: ChatPendingQuestion;
  question: string;
  pending?: boolean;
  upgradingOnline?: boolean;
  response?: RagAskResponse;
  fiveParts?: FivePartLegalAnswer;
  responseSource?: 'online' | 'offline' | 'cache';
  fallbackReason?: 'timeout' | 'offline';
  latencyMs?: number;
  createdAt: string;
}

interface RagSessionCacheEntry {
  response: RagAskResponse;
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
  const contextFrameRef = useRef<ChatContextFrame>(createEmptyChatContextFrame());
  const conversationEpochRef = useRef<number>(0);
  const topicEpochRef = useRef<number>(0);

  const [subTab, setSubTab] = useState<'chat' | 'catalog'>('chat');
  const [procedures, setProcedures] = useState<ProcedureItem[]>(AN_GIANG_40_PROCEDURES);
  const [activeFilter, setActiveFilter] = useState<ProcedureFilterKey>('ALL');
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [questionInput, setQuestionInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [waitingLong, setWaitingLong] = useState(false);
  const [turns, setTurns] = useState<RagTurn[]>([]);

  useEffect(() => {
    if (!isAsking) {
      setWaitingLong(false);
      return;
    }
    const timer = setTimeout(() => {
      setWaitingLong(true);
    }, 2800);
    return () => clearTimeout(timer);
  }, [isAsking]);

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

  // Keep latest messages visible above the soft keyboard when typing
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated: true });
      }, 60);
    });
    return () => sub.remove();
  }, []);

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
      const turnResolution = advanceContextOnUserInput(contextFrameRef.current, cleanQ);
      contextFrameRef.current = turnResolution.nextFrame;
      if (turnResolution.topicSwitched || turnResolution.contextResetReason) {
        topicEpochRef.current += 1;
      }
      const activeTopicEpoch = topicEpochRef.current;
      const isOosOrSmallTalk =
        turnResolution.contextResetReason === 'OUT_OF_SCOPE' ||
        turnResolution.contextResetReason === 'SMALL_TALK';
      // Never rewrite the outbound query sent to backend or offline RAG.
      const outboundQ = turnResolution.outboundQuery;

      const idempotencyKey = options?.idempotencyKey || createRagIdempotencyKey(outboundQ);
      const turnId = `rag-${startedAt}-${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const procScope =
        !turnResolution.topicSwitched && turnResolution.nextFrame.documentInFocus?.procedureCode
          ? turnResolution.nextFrame.documentInFocus.procedureCode
          : 'NONE';
      const cacheKey = `${currentWard.code}::${procScope}::${normalizeVietnameseText(outboundQ)}`;

      stopSpeaking();
      setSubTab('chat');
      setQuestionInput('');

      // Fast Path A: Instant local response for greetings, small-talk, or standalone vague queries without active context
      const allowVagueFastPath =
        !turnResolution.nextFrame.documentInFocus && !turnResolution.justConfirmedRegistrationYear;
      if (
        !options?.forceOnline &&
        (isGreetingOrSmallTalk(outboundQ) || (allowVagueFastPath && isShortOrVagueQuery(outboundQ)))
      ) {
        const offlineResp = evaluateOfflineLegalRag(
          outboundQ,
          currentWard.name,
          currentWard.officeAddress
        );
        const presentation = resolvePostDecisionPresentation(turnResolution, offlineResp);
        const presentedResp = applyPostDecisionPresentationToMobile(offlineResp, presentation);
        contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
          ...presentedResp,
          scenarioMatched: Boolean(presentation.scenarioMatched),
          ...(presentation.pendingQuestionSignal !== undefined
            ? { pendingQuestion: presentation.pendingQuestionSignal }
            : {}),
        });
        if (
          isOosOrSmallTalk ||
          (contextFrameRef.current.turnCount === 0 && !contextFrameRef.current.documentInFocus)
        ) {
          topicEpochRef.current += 1;
        }
        setTurns((prev) => [
          ...prev,
          {
            id: turnId,
            topicEpoch: activeTopicEpoch,
            scenarioMatched: Boolean(presentation.scenarioMatched),
            pendingQuestion: presentation.pendingQuestionSignal ?? null,
            question: cleanQ,
            pending: false,
            response: presentedResp,
            fiveParts: presentedResp.fiveParts,
            responseSource: 'offline',
            latencyMs: offlineResp.responseTimeMs ?? Math.max(1, Date.now() - startedAt),
            createdAt,
          },
        ]);
        setTimeout(() => {
          chatScrollRef.current?.scrollToEnd({ animated: true });
        }, 40);
        return;
      }

      // Fast Path B: Instant hit from in-session memory cache
      if (!options?.forceOnline) {
        const cached = ragCacheRef.current.get(cacheKey);
        if (cached && Date.now() <= cached.expiresAt) {
          const presentation = resolvePostDecisionPresentation(turnResolution, cached.response);
          const presentedResp = applyPostDecisionPresentationToMobile(
            { ...cached.response, fiveParts: cached.fiveParts },
            presentation
          );
          contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
            ...presentedResp,
            scenarioMatched: Boolean(presentation.scenarioMatched),
            ...(presentation.pendingQuestionSignal !== undefined
              ? { pendingQuestion: presentation.pendingQuestionSignal }
              : {}),
          });
          if (
            isOosOrSmallTalk ||
            (contextFrameRef.current.turnCount === 0 && !contextFrameRef.current.documentInFocus)
          ) {
            topicEpochRef.current += 1;
          }
          setTurns((prev) => [
            ...prev,
            {
              id: turnId,
              topicEpoch: activeTopicEpoch,
              scenarioMatched: Boolean(presentation.scenarioMatched),
              pendingQuestion: presentation.pendingQuestionSignal ?? null,
              question: cleanQ,
              pending: false,
              response: presentedResp,
              fiveParts: presentedResp.fiveParts,
              answerFraming: presentation.answerFraming,
              responseSource: 'cache',
              latencyMs: Math.max(1, Date.now() - startedAt),
              createdAt,
            },
          ]);
          setTimeout(() => {
            chatScrollRef.current?.scrollToEnd({ animated: true });
          }, 40);
          return;
        }
      }

      // Optimistic UI: Show citizen message & loading bubble immediately
      const history: NonNullable<RagAskRequest['history']> = [];
      if (!turnResolution.topicSwitched && !isOosOrSmallTalk) {
        for (const prevTurn of turns
          .filter((t) => t.topicEpoch === activeTopicEpoch && !t.pending && t.response)
          .slice(-2)) {
          history.push({ sender: 'citizen', text: prevTurn.question });
          history.push({
            sender: 'bot',
            text: prevTurn.response!.answer,
            procedureCode:
              prevTurn.response!.resolvedProcedureCode || prevTurn.response!.citations?.[0]?.procedureCode,
          });
        }
      }

      // Fast Path C (Stale-While-Revalidate): For confident local 40-TTHC matches, show instant
      // structured guidance (< 20ms) immediately and seamlessly upgrade with online AI answer.
      const instantPreview = !options?.forceOnline
        ? evaluateOfflineLegalRag(outboundQ, currentWard.name, currentWard.officeAddress)
        : null;
      const hasConfidentLocalPreview = Boolean(
        !turnResolution.nextFrame.activeScenario &&
          instantPreview &&
          !instantPreview.abstained &&
          !instantPreview.needsClarification &&
          instantPreview.fiveParts
      );

      setIsAsking(!hasConfidentLocalPreview);
      setTurns((prev) => [
        ...prev,
        hasConfidentLocalPreview && instantPreview
          ? {
              id: turnId,
              idempotencyKey,
              topicEpoch: activeTopicEpoch,
              question: cleanQ,
              pending: false,
              upgradingOnline: true,
              response: instantPreview,
              fiveParts: instantPreview.fiveParts,
              responseSource: 'offline',
              latencyMs: Math.max(1, Date.now() - startedAt),
              createdAt,
            }
          : {
              id: turnId,
              idempotencyKey,
              topicEpoch: activeTopicEpoch,
              question: cleanQ,
              pending: true,
              createdAt,
            },
      ]);
      setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated: true });
      }, 40);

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
        if (conversationEpochRef.current !== requestEpoch) {
          return;
        }

        const matchedCode = onlineResp.citations?.[0]?.procedureCode;
        const matchedOfflineEntry = matchedCode
          ? AN_GIANG_40_PROCEDURES.find((p) => p.procedureCode === matchedCode)
          : undefined;
        const fiveParts = matchedOfflineEntry
          ? buildFivePartAnswer(
              matchedOfflineEntry,
              currentWard.name,
              currentWard.officeAddress
            )
          : undefined;

        const presentation = resolvePostDecisionPresentation(turnResolution, {
          ...onlineResp,
          activeWardCode: currentWard.code,
        });
        const presentedResp = applyPostDecisionPresentationToMobile(
          { ...onlineResp, fiveParts },
          presentation
        );
        contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
          ...presentedResp,
          scenarioMatched: Boolean(presentation.scenarioMatched),
          ...(presentation.pendingQuestionSignal !== undefined
            ? { pendingQuestion: presentation.pendingQuestionSignal }
            : {}),
        });
        if (
          isOosOrSmallTalk ||
          (contextFrameRef.current.turnCount === 0 && !contextFrameRef.current.documentInFocus)
        ) {
          topicEpochRef.current += 1;
        }

        storeRagSessionCache(
          cacheKey,
          { response: presentedResp, fiveParts: presentedResp.fiveParts, source: 'online' },
          RAG_ONLINE_CACHE_TTL_MS
        );

        const latencyMs = Math.max(1, Date.now() - startedAt);
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  pending: false,
                  upgradingOnline: false,
                  scenarioMatched: Boolean(presentation.scenarioMatched),
                  pendingQuestion: presentation.pendingQuestionSignal ?? null,
                  response: presentedResp,
                  fiveParts: presentedResp.fiveParts,
                  answerFraming: presentation.answerFraming,
                  responseSource: 'online',
                  latencyMs,
                }
              : t
          )
        );
      } catch (err) {
        if (conversationEpochRef.current !== requestEpoch) {
          return;
        }
        if (hasConfidentLocalPreview && instantPreview) {
          const presentation = resolvePostDecisionPresentation(turnResolution, {
            ...instantPreview,
            activeWardCode: currentWard.code,
          });
          const presentedPreview = applyPostDecisionPresentationToMobile(instantPreview, presentation);
          contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
            ...presentedPreview,
            scenarioMatched: Boolean(presentation.scenarioMatched),
            ...(presentation.pendingQuestionSignal !== undefined
              ? { pendingQuestion: presentation.pendingQuestionSignal }
              : {}),
          });
          storeRagSessionCache(
            cacheKey,
            { response: presentedPreview, fiveParts: presentedPreview.fiveParts, source: 'offline' },
            RAG_OFFLINE_CACHE_TTL_MS
          );
          setTurns((prev) =>
            prev.map((t) =>
              t.id === turnId
                ? {
                    ...t,
                    upgradingOnline: false,
                    scenarioMatched: Boolean(presentation.scenarioMatched),
                    pendingQuestion: presentation.pendingQuestionSignal ?? null,
                    response: presentedPreview,
                    fiveParts: presentedPreview.fiveParts,
                    fallbackReason: isTimeoutError(err) ? 'timeout' : 'offline',
                  }
                : t
            )
          );
          return;
        }
        const localStarted = Date.now();
        const offlineResp = evaluateOfflineLegalRag(
          outboundQ,
          currentWard.name,
          currentWard.officeAddress
        );
        const presentation = resolvePostDecisionPresentation(turnResolution, offlineResp);
        const presentedOffline = applyPostDecisionPresentationToMobile(offlineResp, presentation);
        contextFrameRef.current = updateContextAfterBotReply(contextFrameRef.current, {
          ...presentedOffline,
          scenarioMatched: Boolean(presentation.scenarioMatched),
          ...(presentation.pendingQuestionSignal !== undefined
            ? { pendingQuestion: presentation.pendingQuestionSignal }
            : {}),
        });
        if (
          isOosOrSmallTalk ||
          (contextFrameRef.current.turnCount === 0 && !contextFrameRef.current.documentInFocus)
        ) {
          topicEpochRef.current += 1;
        }
        storeRagSessionCache(
          cacheKey,
          { response: presentedOffline, fiveParts: presentedOffline.fiveParts, source: 'offline' },
          RAG_OFFLINE_CACHE_TTL_MS
        );

        const localLatencyMs = offlineResp.responseTimeMs ?? Math.max(1, Date.now() - localStarted);
        const timedOut = isTimeoutError(err);
        const fallbackReason: 'timeout' | 'offline' = timedOut ? 'timeout' : 'offline';
        const honestOfflineResponse: RagAskResponse & { fiveParts?: FivePartLegalAnswer } =
          timedOut && presentedOffline.abstained && !presentedOffline.needsClarification && !presentation.displayTextOverride
            ? {
                ...presentedOffline,
                answer:
                  'Máy chủ phản hồi chậm (hết thời gian chờ) nên ứng dụng tạm tra cứu ngoại tuyến trên thiết bị; ' +
                  'chưa chắc máy chủ đã ghi nhận câu hỏi này. ' +
                  presentedOffline.answer.replace(
                    /^Hiện đang tra cứu ngoại tuyến trên thiết bị nên chưa đủ thông tin để trả lời chắc chắn và chưa thể gửi câu hỏi về hệ thống UBND [^.]+\./,
                    'Chưa có phản hồi xác nhận từ máy chủ.'
                  ),
              }
            : presentedOffline;
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  idempotencyKey,
                  pending: false,
                  scenarioMatched: Boolean(presentation.scenarioMatched),
                  pendingQuestion: presentation.pendingQuestionSignal ?? null,
                  response: honestOfflineResponse,
                  fiveParts: honestOfflineResponse.fiveParts,
                  responseSource: 'offline',
                  fallbackReason,
                  latencyMs: localLatencyMs,
                }
              : t
          )
        );
      } finally {
        if (conversationEpochRef.current === requestEpoch) {
          setIsAsking(false);
          setTimeout(() => {
            chatScrollRef.current?.scrollToEnd({ animated: true });
          }, 80);
        }
      }
    },
    [
      currentWard.code,
      currentWard.name,
      currentWard.officeAddress,
      isAsking,
      stopSpeaking,
      storeRagSessionCache,
      turns,
    ]
  );

  const handleResetChat = () => {
    conversationEpochRef.current += 1;
    topicEpochRef.current += 1;
    setIsAsking(false);
    setWaitingLong(false);
    stopSpeaking();
    contextFrameRef.current = resetChatContextFrame();
    setTurns([]);
  };

  const handleNoSuitableProcedure = () => {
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
    const newTurn: RagTurn = {
      id: `rag-none-${Date.now()}`,
      question: 'Không có thủ tục nào phù hợp',
      response: localResp,
      responseSource: 'offline',
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [...prev, newTurn]);
  };

  const handleNavigateToPrecheck = (formType: CoreFormType) => {
    stopSpeaking();
    navigation.navigate('SmartFormTab', { initialFormType: formType });
  };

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
                if (turn.pending || !response) {
                  return (
                    <View key={turn.id} style={styles.turnBlock}>
                      {/* Citizen Bubble rendered immediately (Optimistic UI) */}
                      <View style={styles.citizenRow}>
                        <View style={styles.citizenBubble}>
                          <Text style={[styles.citizenBubbleText, typography.bodyMd]}>
                            {turn.question}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.botCard, { padding: responsive.cardPadding }]}>
                        <View style={styles.pendingWrap}>
                          <ActivityIndicator size="small" color={COLORS.citizenCrimson} />
                          <Text style={[styles.pendingText, typography.bodyMd]}>
                            {waitingLong
                              ? 'Đang tìm trên máy chủ, vui lòng chờ giây lát...'
                              : 'Đang tìm thủ tục phù hợp...'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                }

                const guardrail = evaluateRagGuardrailState(response);
                const resolvedDisplay = resolveChatDisplay(response);
                const displayAnswer = sanitizeCitizenAnswerText(
                  formatChatAnswerWithFraming(resolvedDisplay.displayText, turn.answerFraming)
                );
                const isClarifying = resolvedDisplay.rawDecision === 'CLARIFY';
                const isAbstained =
                  resolvedDisplay.rawDecision === 'ABSTAIN' ||
                  resolvedDisplay.rawDecision === 'HITL' ||
                  resolvedDisplay.permissionDenied ||
                  resolvedDisplay.injectionBlocked;
                const isGreeting =
                  !isAbstained &&
                  !isClarifying &&
                  !resolvedDisplay.showCitations &&
                  !resolvedDisplay.verifiedProcedureCode &&
                  (!response.citations || response.citations.length === 0) &&
                  !turn.fiveParts;
                const visibleCitations = resolvedDisplay.showCitations ? response.citations : [];
                const primaryCitation = visibleCitations?.[0];
                const procedureCode =
                  resolvedDisplay.verifiedProcedureCode ||
                  primaryCitation?.procedureCode ||
                  turn.fiveParts?.procedureCode ||
                  'TTHC-AG';
                const procedureName =
                  primaryCitation?.procedureName || turn.fiveParts?.procedureName || turn.question;
                const matchedFormType = resolveCoreFormTypeForProcedure(procedureCode);
                const legalBasis =
                  primaryCitation?.legalReference || turn.fiveParts?.legalBasis;
                const readableCitationLabel =
                  resolvedDisplay.showCitations && primaryCitation
                    ? formatCitizenCitationLabel(primaryCitation)
                    : undefined;

                const abstentionHeaderTitle = resolveAbstentionHeaderTitle(
                  resolvedDisplay,
                  turn.responseSource
                );
                const isWarningTone =
                  resolvedDisplay.rawDecision === 'HITL' ||
                  (guardrail.isHitlGrayZone &&
                    !resolvedDisplay.permissionDenied &&
                    !resolvedDisplay.injectionBlocked &&
                    !resolvedDisplay.fallbackUsed);

                return (
                  <View key={turn.id} style={styles.turnBlock}>
                    {/* Citizen Bubble */}
                    <View style={styles.citizenRow}>
                      <View style={styles.citizenBubble}>
                        <Text style={[styles.citizenBubbleText, typography.bodyMd]}>
                          {turn.question}
                        </Text>
                      </View>
                    </View>

                    {/* Clean Single-Surface Bot Card */}
                    <View style={[styles.botCard, { padding: responsive.cardPadding }]}>
                      {turn.scenarioMatched ? (
                        <View style={styles.answerWrap}>
                          <View style={styles.answerHeader}>
                            <Text style={[styles.answerTitle, typography.headingMd]} numberOfLines={2}>
                              Hướng dẫn tình huống hộ tịch
                            </Text>
                            <VoiceReaderToggle itemId={turn.id} textToRead={displayAnswer} />
                          </View>
                          <View style={styles.hairline} />
                          <Text style={[styles.partText, typography.bodyMd]}>{displayAnswer}</Text>
                          {response.suggestions && response.suggestions.length > 0 ? (
                            <View style={styles.greetingSuggestionsContainer}>
                              <Text style={[styles.greetingSuggestionsTitle, typography.captionSm]}>
                                {turn.pendingQuestion ? 'Chọn tình huống phù hợp:' : 'Bước tiếp theo:'}
                              </Text>
                              <View style={styles.greetingSuggestionsRow}>
                                {response.suggestions.slice(0, 6).map((suggestion, sIdx) => (
                                  <Pressable
                                    key={`scenario-sug-${sIdx}`}
                                    accessibilityRole="button"
                                    onPress={() => {
                                      const cleanPrompt = suggestion.replace(/^[^\p{L}\p{N}]+\s*/u, '');
                                      void handleAskQuestion(cleanPrompt);
                                    }}
                                    style={({ pressed }) => [
                                      styles.greetingSuggestionChip,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Text
                                      style={[styles.greetingSuggestionText, typography.captionSm]}
                                      numberOfLines={1}
                                    >
                                      {suggestion}
                                    </Text>
                                  </Pressable>
                                ))}
                              </View>
                            </View>
                          ) : null}
                        </View>
                      ) : isClarifying ? (
                        <View style={styles.answerWrap}>
                          <View style={styles.answerHeader}>
                            <Text style={[styles.answerTitle, typography.headingMd]} numberOfLines={2}>
                              Bạn đang cần làm thủ tục nào?
                            </Text>
                            <VoiceReaderToggle itemId={turn.id} textToRead={displayAnswer} />
                          </View>
                          <View style={styles.hairline} />
                          <Text style={[styles.partText, typography.bodyMd]}>{displayAnswer}</Text>
                          {resolvedDisplay.showProcedureMenu &&
                          response.suggestions &&
                          response.suggestions.length > 0 ? (
                            <View style={styles.greetingSuggestionsContainer}>
                              <Text style={[styles.greetingSuggestionsTitle, typography.captionSm]}>
                                Chọn nhanh thủ tục phổ biến:
                              </Text>
                              <View style={styles.greetingSuggestionsRow}>
                                {response.suggestions.slice(0, 6).map((suggestion, sIdx) => (
                                  <Pressable
                                    key={`clarify-sug-${sIdx}`}
                                    accessibilityRole="button"
                                    onPress={() => {
                                      const cleanPrompt = suggestion.replace(/^[^\p{L}\p{N}]+\s*/u, '');
                                      void handleAskQuestion(cleanPrompt);
                                    }}
                                    style={({ pressed }) => [
                                      styles.greetingSuggestionChip,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Text
                                      style={[styles.greetingSuggestionText, typography.captionSm]}
                                      numberOfLines={1}
                                    >
                                      {suggestion}
                                    </Text>
                                  </Pressable>
                                ))}
                                <Pressable
                                  key="no-suitable-procedure"
                                  accessibilityRole="button"
                                  onPress={handleNoSuitableProcedure}
                                  style={({ pressed }) => [
                                    styles.greetingSuggestionChip,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Text
                                    style={[styles.greetingSuggestionText, typography.captionSm]}
                                    numberOfLines={1}
                                  >
                                    Không có thủ tục nào phù hợp
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          ) : null}
                        </View>
                      ) : isAbstained ? (
                        <View style={styles.abstentionWrap}>
                          <View style={styles.abstentionHeader}>
                            <AlertTriangle
                              size={16}
                              color={
                                isWarningTone
                                  ? COLORS.warningAccent
                                  : COLORS.errorAccent
                              }
                            />
                            <Text
                              style={[
                                typography.bodyBold,
                                isWarningTone
                                  ? styles.warnTitle
                                  : styles.errTitle,
                              ]}
                            >
                              {abstentionHeaderTitle}
                            </Text>
                          </View>
                          <Text style={[styles.partText, typography.bodyMd]}>
                            {displayAnswer}
                          </Text>
                          {resolvedDisplay.showProcedureMenu &&
                          response.suggestions &&
                          response.suggestions.length > 0 ? (
                            <View style={styles.greetingSuggestionsContainer}>
                              <Text style={[styles.greetingSuggestionsTitle, typography.captionSm]}>
                                Thủ tục gợi ý:
                              </Text>
                              <View style={styles.greetingSuggestionsRow}>
                                {response.suggestions.slice(0, 6).map((suggestion, sIdx) => (
                                  <Pressable
                                    key={`abs-sug-${sIdx}`}
                                    accessibilityRole="button"
                                    onPress={() => {
                                      const cleanPrompt = suggestion.replace(/^[^\p{L}\p{N}]+\s*/u, '');
                                      void handleAskQuestion(cleanPrompt);
                                    }}
                                    style={({ pressed }) => [
                                      styles.greetingSuggestionChip,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Text
                                      style={[styles.greetingSuggestionText, typography.captionSm]}
                                      numberOfLines={1}
                                    >
                                      {suggestion}
                                    </Text>
                                  </Pressable>
                                ))}
                                <Pressable
                                  key="no-suitable-procedure"
                                  accessibilityRole="button"
                                  onPress={handleNoSuitableProcedure}
                                  style={({ pressed }) => [
                                    styles.greetingSuggestionChip,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Text
                                    style={[styles.greetingSuggestionText, typography.captionSm]}
                                    numberOfLines={1}
                                  >
                                    Không có thủ tục nào phù hợp
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          ) : null}
                          <VoiceReaderToggle
                            itemId={turn.id}
                            textToRead={displayAnswer}
                          />
                        </View>
                      ) : (
                        <View style={styles.answerWrap}>
                          <View style={styles.answerHeader}>
                            <Text
                              style={[styles.answerTitle, typography.headingMd]}
                              numberOfLines={2}
                            >
                              {isGreeting
                                ? `Trợ lý Một Cửa • ${currentWard.name}`
                                : procedureName}
                            </Text>
                            <VoiceReaderToggle
                              itemId={turn.id}
                              textToRead={
                                isGreeting
                                  ? displayAnswer
                                  : `${procedureName}. ${displayAnswer}`
                              }
                            />
                          </View>

                          <View style={styles.hairline} />

                          {turn.fiveParts ? (
                            <View style={styles.sectionsList}>
                              {turn.answerFraming && (
                                <Text style={[styles.partText, typography.bodyMd]}>{turn.answerFraming.opening}</Text>
                              )}
                              <View style={styles.sectionItem}>
                                <Text style={[styles.sectionLabel, typography.bodyBold]}>
                                  1. Hồ sơ cần chuẩn bị
                                </Text>
                                <Text style={[styles.partText, typography.bodyMd]}>
                                  {turn.fiveParts.requiredDocs}
                                </Text>
                              </View>

                              <View style={styles.hairline} />

                              <View style={styles.sectionItem}>
                                <Text style={[styles.sectionLabel, typography.bodyBold]}>
                                  2. Thời hạn &amp; Lệ phí
                                </Text>
                                <Text style={[styles.partText, typography.bodyMd]}>
                                  • Thời hạn: {turn.fiveParts.processingTime}
                                  {'\n'}• Lệ phí: {turn.fiveParts.feeAndExemption}
                                </Text>
                              </View>

                              <View style={styles.hairline} />

                              <View style={styles.sectionItem}>
                                <Text style={[styles.sectionLabel, typography.bodyBold]}>
                                  3. Nơi nộp &amp; Căn cứ pháp lý
                                </Text>
                                <Text style={[styles.partText, typography.bodyMd]}>
                                  • {turn.fiveParts.receivingOffice}
                                  {'\n'}• {turn.fiveParts.legalBasis}
                                </Text>
                              </View>
                              {turn.answerFraming && (
                                <Text style={[styles.partText, typography.bodyMd]}>{turn.answerFraming.closing}</Text>
                              )}
                            </View>
                          ) : (
                            <>
                              <Text style={[styles.partText, typography.bodyMd]}>
                                {displayAnswer}
                              </Text>
                              {readableCitationLabel ? (
                                <Text style={[styles.latencyMetaText, typography.captionSm]}>
                                  Căn cứ: {readableCitationLabel}
                                </Text>
                              ) : null}
                            </>
                          )}

                          <AgentActionCardsMobile
                            steps={response.agentSteps}
                            cards={response.agentActionCards}
                            onOpenPrefilledForm={(targetFormType, initialDraft) => {
                              stopSpeaking();
                              navigation.navigate('SmartFormTab', {
                                initialFormType: targetFormType,
                                initialDraft,
                              });
                            }}
                          />

                          {isGreeting ? (
                            resolvedDisplay.showProcedureMenu &&
                            response.suggestions &&
                            response.suggestions.length > 0 ? (
                              <View style={styles.greetingSuggestionsContainer}>
                                <Text style={[styles.greetingSuggestionsTitle, typography.captionSm]}>
                                  Gợi ý câu hỏi phổ biến:
                                </Text>
                                <View style={styles.greetingSuggestionsRow}>
                                  {response.suggestions.map((suggestion, sIdx) => (
                                    <Pressable
                                      key={`sug-${sIdx}`}
                                      accessibilityRole="button"
                                      onPress={() => {
                                        const cleanPrompt = suggestion.replace(/^[^\w\s]+\s*/, '');
                                        void handleAskQuestion(cleanPrompt);
                                      }}
                                      style={({ pressed }) => [
                                        styles.greetingSuggestionChip,
                                        pressed && styles.pressed,
                                      ]}
                                    >
                                      <Text
                                        style={[styles.greetingSuggestionText, typography.captionSm]}
                                        numberOfLines={1}
                                      >
                                        {suggestion}
                                      </Text>
                                    </Pressable>
                                  ))}
                                </View>
                              </View>
                            ) : null
                          ) : (
                            <>
                              <View style={styles.hairline} />

                              <TemplateDownloadBar
                                procedureCode={procedureCode}
                                procedureName={procedureName}
                                wardName={currentWard.name}
                                formType={matchedFormType}
                                legalBasis={legalBasis}
                              />

                              {matchedFormType ? (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => handleNavigateToPrecheck(matchedFormType)}
                                  style={({ pressed }) => [
                                    styles.handoffBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <FileCheck2 size={16} color={COLORS.citizenCrimson} />
                                  <Text style={styles.handoffBtnText} numberOfLines={1}>
                                    Kiểm tra tờ khai ({matchedFormType})
                                  </Text>
                                  <ArrowRight size={15} color={COLORS.citizenCrimson} />
                                </Pressable>
                              ) : null}
                            </>
                          )}
                        </View>
                      )}

                      <View style={styles.cardFooterMeta}>
                        <Text style={[styles.latencyMetaText, typography.captionSm]}>
                          {formatLatencyBadge(turn.responseSource, turn.latencyMs, turn.fallbackReason, turn.upgradingOnline)}
                        </Text>
                        {turn.responseSource === 'offline' && !isGreeting && !isClarifying ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Thử máy chủ"
                            disabled={isAsking}
                            onPress={() => {
                              void handleAskQuestion(turn.question, {
                                forceOnline: true,
                                idempotencyKey: turn.idempotencyKey,
                              });
                            }}
                            style={({ pressed }) => [
                              styles.retryServerBtn,
                              pressed && styles.pressed,
                            ]}
                          >
                            <RotateCcw size={12} color={COLORS.citizenCrimson} />
                            <Text style={styles.retryServerText}>Thử máy chủ</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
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
              onFocus={() => {
                setTimeout(() => {
                  chatScrollRef.current?.scrollToEnd({ animated: true });
                }, 120);
              }}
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
});
