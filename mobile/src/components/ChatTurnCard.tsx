/**
 * Memoized Chat Turn Card (T07 / T10) for Mobile (`LegalRagChatScreen`).
 * - Single card per turn with stable ID, zero flicker between offline & online previews.
 * - Renders CompactChatAnswer when flags enable it, preserving default legacy behavior when flags are OFF.
 * - TTS defaults to `ttsShortText` with an optional "Đọc đầy đủ" toggle.
 * - Includes anonymized citizen feedback bar (NO query text, history, IP, or deviceId sent to server).
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCheck2,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react-native';
import type { CompactChatAnswer } from '../core/compactChatAnswer';
import {
  resolveMobileCompactActionTarget,
  shouldRenderCompactTurnCard,
} from '../core/mobileActionNavigation';
import { formatChatAnswerWithFraming, type ChatAnswerFraming } from '../core/chatContextFrame';
import { resolveAbstentionHeaderTitle, resolveChatDisplay } from '../core/chatDisplayContract';
import {
  formatCitizenCitationLabel,
  sanitizeCitizenAnswerText,
  type FivePartLegalAnswer,
} from '../core/legalKnowledgeBase';
import type { ChatPendingQuestion } from '../core/chatContextTypes';
import { AgentActionCardsMobile } from './AgentActionCardsMobile';
import { TemplateDownloadBar } from './TemplateDownloadBar';
import { VoiceReaderToggle } from './VoiceReaderToggle';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';
import type { CoreFormType, RagAskResponse } from '../types/api.types';

export type FeedbackErrorCategory =
  | 'Hỏi lại thừa'
  | 'Sai thủ tục'
  | 'Sai thông tin'
  | 'Quá dài'
  | 'Chậm hoặc giật'
  | 'Khác';

export const ANONYMOUS_FEEDBACK_CATEGORIES: FeedbackErrorCategory[] = [
  'Hỏi lại thừa',
  'Sai thủ tục',
  'Sai thông tin',
  'Quá dài',
  'Chậm hoặc giật',
  'Khác',
];

export interface AnonymousTurnFeedback {
  turnId: string;
  helpful: boolean;
  errorCategory?: FeedbackErrorCategory;
  procedureCode?: string | null;
  appVersion: string;
}

export interface MobileChatTurnItem {
  id: string;
  idempotencyKey?: string;
  topicEpoch?: number;
  scenarioMatched?: boolean;
  pendingQuestion?: ChatPendingQuestion;
  question: string;
  pending?: boolean;
  answerFraming?: ChatAnswerFraming;
  response?: RagAskResponse;
  fiveParts?: FivePartLegalAnswer;
  compactAnswer?: CompactChatAnswer;
  responseSource?: 'online' | 'offline' | 'cache';
  fallbackReason?: 'timeout' | 'offline';
  latencyMs?: number;
  createdAt: string;
}

interface ChatTurnCardProps {
  turn: MobileChatTurnItem;
  currentWardName: string;
  isAsking: boolean;
  headingStyle: object;
  bodyStyle: object;
  bodyBoldStyle: object;
  captionStyle: object;
  onLayoutTurn?: (turnId: string, y: number) => void;
  onAskSuggestion: (prompt: string) => void;
  onNoSuitableProcedure: () => void;
  onRetryOnline: (question: string, idempotencyKey?: string) => void;
  onNavigateToPrecheck: (formType: CoreFormType, initialDraft?: Record<string, unknown>) => void;
  onOpenMyDossiers?: () => void;
  onOpenOneStopOffice?: () => void;
  onOpenOfficialSource?: (url?: string) => void;
  onAnonymousFeedback: (feedback: AnonymousTurnFeedback) => void;
  matchedFormType: CoreFormType | null;
  legalBasis: string;
  procedureName: string;
  procedureCode: string;
}

function formatLatencyMeta(
  source?: 'online' | 'offline' | 'cache',
  latencyMs?: number,
  fallbackReason?: 'timeout' | 'offline',
  isOfflineLocalCatalog?: boolean,
  offlineDate?: string | null
): string {
  const safeMs = Math.max(1, latencyMs ?? 1);
  if (isOfflineLocalCatalog) {
    return `Dữ liệu trên máy${offlineDate ? ` (${offlineDate})` : ''} • ${safeMs}ms`;
  }
  if (source === 'online') {
    const label = safeMs >= 1000 ? `${(safeMs / 1000).toFixed(1)}s` : `${safeMs}ms`;
    return `Trực tuyến • ${label}`;
  }
  if (source === 'cache') {
    return `Bộ nhớ đệm • ${safeMs}ms`;
  }
  if (fallbackReason === 'timeout') {
    return `Quá giờ chờ — chưa nhận đủ phản hồi máy chủ • ${safeMs}ms`;
  }
  return `Ngoại tuyến • ${safeMs}ms`;
}

export const ChatTurnCard: React.FC<ChatTurnCardProps> = React.memo(
  ({
    turn,
    currentWardName,
    isAsking,
    headingStyle,
    bodyStyle,
    bodyBoldStyle,
    captionStyle,
    onLayoutTurn,
    onAskSuggestion,
    onNoSuitableProcedure,
    onRetryOnline,
    onNavigateToPrecheck,
    onOpenMyDossiers,
    onOpenOneStopOffice,
    onOpenOfficialSource,
    onAnonymousFeedback,
    matchedFormType,
    legalBasis,
    procedureName,
    procedureCode,
  }) => {
    const [detailsExpanded, setDetailsExpanded] = useState(false);
    const [ttsFullMode, setTtsFullMode] = useState(false);
    const [feedbackChoice, setFeedbackChoice] = useState<'up' | 'down' | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<FeedbackErrorCategory | null>(null);
    const [copiedNotice, setCopiedNotice] = useState(false);

    const response = turn.response;
    const compact = turn.compactAnswer;
    const useCompact = shouldRenderCompactTurnCard(compact);

    const resolvedDisplay = resolveChatDisplay(response);
    const isWarningTone =
      resolvedDisplay.rawDecision === 'CLARIFY' ||
      resolvedDisplay.rawDecision === 'HITL' ||
      resolvedDisplay.fallbackUsed;

    const handleCopy = async () => {
      const textToCopy = compact?.copyText || sanitizeCitizenAnswerText(resolvedDisplay.displayText || response?.answer || '');
      if (!textToCopy) return;
      try {
        await Share.share({ message: textToCopy });
        setCopiedNotice(true);
        setTimeout(() => setCopiedNotice(false), 1800);
      } catch {
        // User cancelled share sheet
      }
    };

    const handleVote = (helpful: boolean) => {
      setFeedbackChoice(helpful ? 'up' : 'down');
      if (helpful) {
        onAnonymousFeedback({
          turnId: turn.id,
          helpful: true,
          procedureCode: compact?.procedureCode ?? response?.resolvedProcedureCode ?? null,
          appVersion: 'mobile-da-v1',
        });
      }
    };

    const handlePickCategory = (cat: FeedbackErrorCategory) => {
      setSelectedCategory(cat);
      onAnonymousFeedback({
        turnId: turn.id,
        helpful: false,
        errorCategory: cat,
        procedureCode: compact?.procedureCode ?? response?.resolvedProcedureCode ?? null,
        appVersion: 'mobile-da-v1',
      });
    };

    const renderCompactContent = () => {
      if (!compact || !response) return null;

      const ttsText = ttsFullMode ? compact.ttsFullText : compact.ttsShortText;
      const primaryCompactCitation = resolvedDisplay.showCitations ? response.citations?.[0] : undefined;
      const compactCitationLabel =
        resolvedDisplay.showCitations && primaryCompactCitation
          ? formatCitizenCitationLabel(primaryCompactCitation)
          : undefined;
      const showProcedureClarifyChips =
        (compact.mode === 'NEED_PROCEDURE_CLARIFY' ||
          compact.mode === 'NO_CONTEXT_GUIDE' ||
          compact.mode === 'GREETING_GUIDE' ||
          compact.mode === 'FRUSTRATION_WAIT_GUIDE') &&
        compact.suggestions.length > 0;

      return (
        <View style={styles.compactWrap}>
          {compact.clarifyHeader ? (
            <View style={styles.abstentionHeader}>
              <AlertTriangle size={16} color={COLORS.warningAccent} />
              <Text style={[bodyBoldStyle, styles.warnTitle]}>{compact.clarifyHeader}</Text>
            </View>
          ) : compact.mode === 'SAFETY_BLOCKED' || compact.mode === 'HITL_OR_ABSTAIN' ? (
            <View style={styles.abstentionHeader}>
              <AlertTriangle size={16} color={COLORS.errorAccent} />
              <Text style={[bodyBoldStyle, styles.errTitle]}>
                {resolveAbstentionHeaderTitle(resolvedDisplay, turn.responseSource)}
              </Text>
            </View>
          ) : null}

          {compact.multiFieldLines && compact.multiFieldLines.length > 1 ? (
            <View style={styles.multiFieldList}>
              {compact.multiFieldLines.map((line) => (
                <Text key={line.field} style={[styles.summaryText, bodyStyle]}>
                  <Text style={bodyBoldStyle}>{line.label}: </Text>
                  {line.text}
                </Text>
              ))}
            </View>
          ) : compact.clarifyHeader !== compact.summary ? (
            <Text style={[styles.summaryText, bodyStyle]}>{compact.summary}</Text>
          ) : null}

          {compact.essentialConditions.length > 0 ? (
            <View style={styles.conditionsBox}>
              {compact.essentialConditions.map((cond, idx) => (
                <Text key={`cond-${idx}`} style={[styles.conditionText, captionStyle]}>
                  • {cond}
                </Text>
              ))}
            </View>
          ) : null}

          {compact.sourceRefs.length > 0 ? (
            <View style={styles.sourceRow}>
              {compact.sourceRefs.map((src, idx) => (
                <View
                  key={`src-${idx}`}
                  style={[
                    styles.sourceBadge,
                    src.kind === 'PUBLIC_CATALOG' ? styles.sourceBadgeCatalog : styles.sourceBadgeRag,
                  ]}
                >
                  <Text style={[styles.sourceBadgeText, captionStyle]}>
                    {src.kind === 'PUBLIC_CATALOG'
                      ? `Danh mục công khai: ${src.label}`
                      : src.kind === 'SCENARIO_LEGAL_BASIS'
                        ? `Căn cứ tham chiếu: ${src.label}`
                        : src.kind === 'OFFLINE_CATALOG'
                          ? src.label
                          : `Nguồn: ${src.label}`}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {compactCitationLabel && !compact?.suppressGuessedProcedure ? (
            <Text style={[styles.latencyMetaText, captionStyle]}>
              Nguồn đối chiếu: {compactCitationLabel}
            </Text>
          ) : null}

          {compact.details ? (
            <View style={styles.detailsContainer}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetailsExpanded((prev) => !prev)}
                style={({ pressed }) => [styles.detailsToggleBtn, pressed && styles.pressed]}
              >
                <Text style={styles.detailsToggleText}>
                  {detailsExpanded
                    ? 'Thu gọn chi tiết'
                    : compact.detailsButtonLabel || 'Xem chi tiết'}
                </Text>
                {detailsExpanded ? (
                  <ChevronUp size={15} color={COLORS.citizenBubble} />
                ) : (
                  <ChevronDown size={15} color={COLORS.citizenBubble} />
                )}
              </Pressable>

              {detailsExpanded ? (
                <View style={styles.detailsExpandedBody}>
                  <Text style={[styles.partText, bodyStyle]}>{compact.details}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {showProcedureClarifyChips ? (
            <View style={styles.greetingSuggestionsRow}>
              {compact.suggestions.slice(0, 4).map((suggestion, sIdx) => (
                <Pressable
                  key={`cmp-sug-${sIdx}`}
                  accessibilityRole="button"
                  onPress={() => onAskSuggestion(suggestion.replace(/^[^\p{L}\p{N}]+\s*/u, ''))}
                  style={({ pressed }) => [styles.greetingSuggestionChip, pressed && styles.pressed]}
                >
                  <Text style={[styles.greetingSuggestionText, captionStyle]} numberOfLines={1}>
                    {suggestion}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={onNoSuitableProcedure}
                style={({ pressed }) => [styles.greetingSuggestionChip, pressed && styles.pressed]}
              >
                <Text style={[styles.greetingSuggestionText, captionStyle]} numberOfLines={1}>
                  Không có thủ tục nào phù hợp
                </Text>
              </Pressable>
            </View>
          ) : compact.mode === 'SCENARIO_GUIDANCE' && compact.suggestions.length > 0 ? (
            <View style={styles.greetingSuggestionsRow}>
              {compact.suggestions.slice(0, 4).map((suggestion, sIdx) => (
                <Pressable
                  key={`scn-sug-${sIdx}`}
                  accessibilityRole="button"
                  onPress={() => onAskSuggestion(suggestion)}
                  style={({ pressed }) => [styles.greetingSuggestionChip, pressed && styles.pressed]}
                >
                  <Text style={[styles.greetingSuggestionText, captionStyle]} numberOfLines={1}>
                    {suggestion}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {compact.actions.some(
            (a) => a.id !== 'open-details' && a.id !== 'open-full-docs'
          ) ? (
            <View style={styles.greetingSuggestionsRow}>
              {compact.actions
                .filter((a) => a.id !== 'open-details' && a.id !== 'open-full-docs')
                .map((act, aIdx) => {
                  const target = resolveMobileCompactActionTarget(act);
                  return (
                    <Pressable
                      key={`act-${act.id}-${aIdx}`}
                      accessibilityRole="button"
                      onPress={() => {
                        if (target.kind === 'tab') {
                          onOpenMyDossiers?.();
                        } else if (target.kind === 'one-stop-modal') {
                          onOpenOneStopOffice?.();
                        } else if (target.kind === 'external-url') {
                          onOpenOfficialSource?.(target.url);
                        } else if (target.kind === 'catalog-subtab') {
                          onOpenOfficialSource?.(undefined);
                        }
                      }}
                      style={({ pressed }) => [styles.actionNavBtn, pressed && styles.pressed]}
                    >
                      <Text style={[styles.actionNavText, captionStyle]} numberOfLines={1}>
                        {act.label}
                      </Text>
                      <ArrowRight size={13} color={COLORS.citizenCrimson} />
                    </Pressable>
                  );
                })}
            </View>
          ) : null}

          <View style={styles.toolbarRow}>
            <VoiceReaderToggle itemId={turn.id} textToRead={ttsText} />
            {compact.details ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setTtsFullMode((prev) => !prev)}
                style={({ pressed }) => [styles.smallPillBtn, pressed && styles.pressed]}
              >
                <Text style={styles.smallPillText}>
                  {ttsFullMode ? 'Đọc ngắn' : 'Đọc đầy đủ'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleCopy()}
              style={({ pressed }) => [styles.smallPillBtn, pressed && styles.pressed]}
            >
              <Copy size={13} color={COLORS.textSecondary} />
              <Text style={styles.smallPillText}>{copiedNotice ? 'Đã chia sẻ' : 'Sao chép'}</Text>
            </Pressable>
          </View>

          {matchedFormType && compact.procedureKnown && compact.mode !== 'SAFETY_BLOCKED' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onNavigateToPrecheck(matchedFormType)}
              style={({ pressed }) => [styles.handoffBtn, pressed && styles.pressed]}
            >
              <FileCheck2 size={16} color={COLORS.citizenCrimson} />
              <Text style={styles.handoffBtnText} numberOfLines={1}>
                Kiểm tra tờ khai ({matchedFormType})
              </Text>
              <ArrowRight size={15} color={COLORS.citizenCrimson} />
            </Pressable>
          ) : null}
        </View>
      );
    };

    const renderLegacyContent = () => {
      if (!response) return null;
      const legacyFramed = formatChatAnswerWithFraming(
        resolvedDisplay.displayText,
        turn.answerFraming
      );
      const safeText = sanitizeCitizenAnswerText(
        compact?.blockedFields && compact.blockedFields.length > 0
          ? compact.summary
          : compact?.summary || legacyFramed
      );
      const visibleCitations = resolvedDisplay.showCitations ? response.citations : [];
      const primaryCitation = visibleCitations?.[0];
      const readableCitationLabel =
        resolvedDisplay.showCitations && primaryCitation
          ? formatCitizenCitationLabel(primaryCitation)
          : undefined;
      const isAbstained = Boolean(response.abstained || response.needsClarification || response.hitlQueued);

      if (isAbstained) {
        const abstentionHeader =
          compact?.hideProcedureNameQuestion && compact?.clarifyHeader === null
            ? null
            : compact?.clarifyHeader || resolveAbstentionHeaderTitle(resolvedDisplay, turn.responseSource);
        return (
          <View style={styles.compactWrap}>
            {abstentionHeader ? (
              <View style={styles.abstentionHeader}>
                <AlertTriangle
                  size={16}
                  color={isWarningTone ? COLORS.warningAccent : COLORS.errorAccent}
                />
                <Text
                  style={[
                    bodyBoldStyle,
                    isWarningTone ? styles.warnTitle : styles.errTitle,
                  ]}
                >
                  {abstentionHeader}
                </Text>
              </View>
            ) : null}
            <Text style={[styles.partText, bodyStyle]}>{safeText}</Text>
            {resolvedDisplay.showProcedureMenu &&
            response.suggestions &&
            response.suggestions.length > 0 &&
            !(compact?.hideProcedureNameQuestion) ? (
              <View style={styles.greetingSuggestionsRow}>
                {response.suggestions.slice(0, 6).map((suggestion, sIdx) => (
                  <Pressable
                    key={`leg-sug-${sIdx}`}
                    accessibilityRole="button"
                    onPress={() => onAskSuggestion(suggestion.replace(/^[^\p{L}\p{N}]+\s*/u, ''))}
                    style={({ pressed }) => [styles.greetingSuggestionChip, pressed && styles.pressed]}
                  >
                    <Text style={[styles.greetingSuggestionText, captionStyle]} numberOfLines={1}>
                      {suggestion}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <VoiceReaderToggle itemId={turn.id} textToRead={compact?.ttsShortText || safeText} />
          </View>
        );
      }

      return (
        <View style={styles.compactWrap}>
          <View style={styles.answerHeader}>
            <Text style={[styles.answerTitle, headingStyle]} numberOfLines={2}>
              {procedureName || `Trợ lý Một Cửa • ${currentWardName}`}
            </Text>
            <VoiceReaderToggle
              itemId={turn.id}
              textToRead={compact?.ttsShortText || `${procedureName}. ${safeText}`}
            />
          </View>
          <View style={styles.hairline} />
          <Text style={[styles.partText, bodyStyle]}>{safeText}</Text>
          {readableCitationLabel ? (
            <Text style={[styles.latencyMetaText, captionStyle]}>
              Nguồn đối chiếu: {readableCitationLabel}
            </Text>
          ) : null}
          {matchedFormType ? (
            <TemplateDownloadBar
              procedureCode={procedureCode}
              procedureName={procedureName}
              wardName={currentWardName}
              formType={matchedFormType}
              legalBasis={legalBasis}
            />
          ) : null}
        </View>
      );
    };

    return (
      <View
        onLayout={(e) => {
          onLayoutTurn?.(turn.id, e.nativeEvent.layout.y);
        }}
        style={styles.turnBlock}
      >
        <View style={styles.userBubbleRow}>
          <View style={styles.userBubble}>
            <Text style={[styles.userBubbleText, bodyStyle]}>{turn.question}</Text>
            <Text style={styles.userTime}>{turn.createdAt}</Text>
          </View>
        </View>

        <View style={styles.flatAnswerCard}>
          {turn.pending || !response ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={COLORS.citizenCrimson} />
              <Text style={[styles.loadingText, bodyStyle]}>
                Đang tra cứu quy định và kiểm tra nguồn tại {currentWardName}...
              </Text>
            </View>
          ) : useCompact ? (
            renderCompactContent()
          ) : (
            renderLegacyContent()
          )}

          {(response?.agentActionCards?.length || response?.agentSteps?.length) ? (
            <AgentActionCardsMobile
              steps={response.agentSteps}
              cards={response.agentActionCards}
              onOpenPrefilledForm={(targetFormType, initialDraft) =>
                onNavigateToPrecheck(targetFormType, initialDraft as Record<string, unknown> | undefined)
              }
            />
          ) : null}

          {!turn.pending && response && compact?.mode !== 'SAFETY_BLOCKED' ? (
            <View style={styles.feedbackBar}>
              <View style={styles.feedbackButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleVote(true)}
                  style={[
                    styles.feedbackBtn,
                    feedbackChoice === 'up' && styles.feedbackBtnActive,
                  ]}
                >
                  <ThumbsUp size={13} color={feedbackChoice === 'up' ? COLORS.citizenBubble : COLORS.textSecondary} />
                  <Text style={[styles.feedbackText, captionStyle]}>Đúng ý</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleVote(false)}
                  style={[
                    styles.feedbackBtn,
                    feedbackChoice === 'down' && styles.feedbackBtnWarn,
                  ]}
                >
                  <ThumbsDown size={13} color={feedbackChoice === 'down' ? COLORS.errorAccent : COLORS.textSecondary} />
                  <Text style={[styles.feedbackText, captionStyle]}>Chưa đúng</Text>
                </Pressable>
              </View>
              {feedbackChoice === 'down' && !selectedCategory ? (
                <View style={styles.feedbackCatsRow}>
                  {ANONYMOUS_FEEDBACK_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat}
                      accessibilityRole="button"
                      onPress={() => handlePickCategory(cat)}
                      style={styles.feedbackCatChip}
                    >
                      <Text style={[styles.feedbackCatText, captionStyle]}>{cat}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : selectedCategory ? (
                <Text style={[styles.feedbackThanks, captionStyle]}>
                  Đã ghi nhận ẩn danh: {selectedCategory} (không gửi nội dung câu hỏi).
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.cardFooterMeta}>
            <Text style={[styles.latencyMetaText, captionStyle]}>
              {formatLatencyMeta(
                turn.responseSource,
                turn.latencyMs,
                turn.fallbackReason,
                compact?.isOfflineLocalCatalog,
                compact?.offlineCatalogDate
              )}
            </Text>
            {turn.responseSource === 'offline' && !turn.pending ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Thử máy chủ"
                disabled={isAsking}
                onPress={() => onRetryOnline(turn.question, turn.idempotencyKey)}
                style={({ pressed }) => [styles.retryServerBtn, pressed && styles.pressed]}
              >
                <RotateCcw size={12} color={COLORS.citizenCrimson} />
                <Text style={styles.retryServerText}>Thử máy chủ</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  turnBlock: {
    marginBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  userBubbleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '86%',
    backgroundColor: COLORS.citizenBubble,
    borderRadius: RADIUS.lg,
    borderBottomRightRadius: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  userBubbleText: {
    color: '#FFFFFF',
  },
  userTime: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 4,
    textAlign: 'right',
  },
  flatAnswerCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  loadingText: {
    color: COLORS.textSecondary,
    flex: 1,
  },
  compactWrap: {
    gap: SPACING.sm,
  },
  summaryText: {
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  multiFieldList: {
    gap: 6,
  },
  conditionsBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: SPACING.sm,
    gap: 4,
  },
  conditionText: {
    color: '#92400E',
  },
  sourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourceBadge: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  sourceBadgeRag: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  sourceBadgeCatalog: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  sourceBadgeText: {
    color: COLORS.textPrimary,
  },
  detailsContainer: {
    gap: 6,
  },
  detailsToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    minHeight: MIN_TOUCH_TARGET - 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  detailsToggleText: {
    color: COLORS.citizenBubble,
    fontWeight: '700',
    fontSize: 13,
  },
  detailsExpandedBody: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  smallPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: '#FFFFFF',
  },
  smallPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  abstentionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  warnTitle: {
    color: COLORS.warningAccent,
    flex: 1,
  },
  errTitle: {
    color: COLORS.errorAccent,
    flex: 1,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  answerTitle: {
    color: COLORS.textPrimary,
    flex: 1,
  },
  hairline: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
  partText: {
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  greetingSuggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  greetingSuggestionChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    justifyContent: 'center',
  },
  greetingSuggestionText: {
    color: COLORS.citizenBubble,
    fontWeight: '600',
  },
  actionNavBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimsonSoftBg,
    borderWidth: 1,
    borderColor: COLORS.citizenCrimsonSoftBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionNavText: {
    color: COLORS.citizenCrimson,
    fontWeight: '700',
  },
  handoffBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.citizenCrimson,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  handoffBtnText: {
    flex: 1,
    color: COLORS.citizenCrimson,
    fontWeight: '700',
    fontSize: 13.5,
  },
  feedbackBar: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 6,
  },
  feedbackButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  feedbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: '#FFFFFF',
  },
  feedbackBtnActive: {
    borderColor: COLORS.citizenBubble,
    backgroundColor: '#EFF6FF',
  },
  feedbackBtnWarn: {
    borderColor: COLORS.errorAccent,
    backgroundColor: '#FEF2F2',
  },
  feedbackText: {
    color: COLORS.textSecondary,
  },
  feedbackCatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  feedbackCatChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  feedbackCatText: {
    color: COLORS.errorAccent,
  },
  feedbackThanks: {
    color: COLORS.textSecondary,
  },
  cardFooterMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  latencyMetaText: {
    color: COLORS.textSecondary,
  },
  retryServerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  retryServerText: {
    color: COLORS.citizenCrimson,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
});
