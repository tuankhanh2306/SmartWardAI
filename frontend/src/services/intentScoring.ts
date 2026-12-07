/**
 * SmartWard AI — Shared Intent Scoring & Decision Guardrails
 * ==========================================================
 * Đồng bộ hóa logic đánh giá độ tin cậy giữa RAG Backend (θ = 0.78, θ_lower = 0.42)
 * và Fallback Matcher khi chạy offline.
 *
 * Ngưỡng quyết định (Decision Thresholds):
 * 1. FALLBACK_THRESHOLD = 0.60:
 *    Điểm tự tin tối thiểu để trả lời trực tiếp. Nếu S_max < 0.60, hệ thống từ chối trả lời (Abstain)
 *    và hướng dẫn công dân mô tả rõ hơn hoặc chọn từ 40 TTHC, tuyệt đối không đoán mò.
 *
 * 2. FALLBACK_AMBIGUOUS_GAP = 0.08:
 *    Khoảng cách an toàn tối thiểu giữa Hạng 1 và Hạng 2 (đồng bộ Backend 0.08 và Mobile 0.08).
 *    Nếu (S_top1 - S_top2) < 0.08, câu hỏi cần làm rõ kèm nút chọn thủ tục.
 *
 * 3. FALLBACK_LOWER_BOUND = 0.42:
 *    Ngưỡng sàn tương đương θ_lower của Backend RagQueryService.
 */

import type { LegalProcedureItem } from './legalTypes';
import { removeVietnameseAccents } from './intentClassifier';

export const FALLBACK_THRESHOLD = 0.60;
export const FALLBACK_AMBIGUOUS_GAP = 0.08;
export const FALLBACK_LOWER_BOUND = 0.42;

export const POPULAR_PROCEDURE_SUGGESTIONS: string[] = [
  '👶 Đăng ký khai sinh',
  '💍 Đăng ký kết hôn',
  '🏠 Đăng ký thường trú (CT01)',
  '💌 Xác nhận tình trạng hôn nhân',
  '📄 Chứng thực sao y bản chính',
  '🤝 Trợ cấp bảo trợ xã hội',
];

const VAGUE_CIVIC_TRIGGER_WORDS = new Set([
  'giay', 'lam', 'hoi', 'thu', 'tuc', 'ho', 'so', 'tu', 'van', 'giup', 'can', 'muon', 'xin', 'cai', 'nay',
  'bao', 'nhieu', 'tien', 'dau', 'duoc', 'khong',
]);

const SPECIFIC_TOPIC_KEYWORDS_WEB = [
  'tthc-', 'ct01', 'ct07', 'ct08', 'khai sinh', 'ket hon', 'khai tu', 'thuong tru', 'tam tru',
  'cu tru', 'chung thuc', 'sao y', 'chu ky', 'doc than', 'hon nhan', 'trich luc', 'bao tro',
  'mai tang', 'huu tri', 'dat dai', 'so do', 'xay dung', 'giam ho', 'di chuc', 'thua ke',
  'ho chieu', 'passport', 'bang lai', 'gplx', 'thue', 'bhxh', 'bao hiem', 'ly lich tu phap',
  'bien so xe', 'dang ky xe', 'can cuoc', 'cccd', 'toa an', 'thoi tiet', 'visa',
];

export function isShortOrVagueQuery(query: string): boolean {
  if (!query || !query.trim()) return false;
  const noAccent = removeVietnameseAccents(query.toLowerCase().trim())
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!noAccent || /^[\d\s]+$/.test(noAccent)) return false;

  for (const kw of SPECIFIC_TOPIC_KEYWORDS_WEB) {
    if (noAccent.includes(kw)) return false;
  }

  const tokens = noAccent.split(' ').filter((w) => w.length >= 2);
  if (tokens.length === 0) return false;

  const hasCivicCue = tokens.some((t) => VAGUE_CIVIC_TRIGGER_WORDS.has(t));
  if (!hasCivicCue) return false;

  const meaningful = tokens.filter((t) => !STOP_WORDS.has(t) && !VAGUE_CIVIC_TRIGGER_WORDS.has(t));
  return meaningful.length < 3;
}

export interface ScoredProcedure {
  item: LegalProcedureItem;
  score: number;
}

export interface IntentDecision {
  status: 'CONFIDENT' | 'AMBIGUOUS' | 'ABSTAIN';
  needsClarification?: boolean;
  top1?: ScoredProcedure;
  top2?: ScoredProcedure;
  maxScore: number;
  scoreGap: number;
  reason: string;
  ambiguousCandidates?: LegalProcedureItem[];
  clarifyingQuestion?: string;
  clarifyingSuggestions?: string[];
  abstentionMessage?: string;
}

/**
 * Word-boundary aware phrase matcher to eliminate false-positive substring collisions
 * (e.g. prevents "bao tro" from matching "o tro" in temporary residence TTHC-CR-03).
 */
export function matchesPhrase(text: string, phrase: string): boolean {
  if (!text || !phrase) return false;
  const t = text.toLowerCase();
  const p = phrase.toLowerCase().trim();
  if (!p) return false;
  if (t === p) return true;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const boundaryRegex = new RegExp(
    `(^|[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ])${escaped}($|[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ])`,
    'i'
  );
  return boundaryRegex.test(t);
}

const STOP_WORDS = new Set([
  'la', 'là', 'va', 'và', 'cua', 'của', 'cho', 'co', 'có', 'tai', 'tại', 'o', 'ở',
  'gi', 'gì', 'nao', 'nào', 'dau', 'đâu', 'duoc', 'được', 'nhu', 'như', 'the', 'thế',
  'thi', 'thì', 'ra', 'sao', 'toi', 'tôi', 'muon', 'muốn', 'hay', 'hãy', 'lam', 'làm',
  'can', 'cần', 'giup', 'giúp', 'em', 'anh', 'chi', 'chị', 'minh', 'mình', 'nay', 'này',
  'do', 'đó', 'voi', 'với', 've', 'về', 'trong', 'cac', 'các', 'nhung', 'những', 'mot', 'một',
  'da', 'dạ', 'a', 'ạ', 'nhe', 'nhé', 'nha', 'di', 'đi', 'giùm', 'dum', 'hi', 'hello', 'alo', 'chao', 'chào'
]);

/**
 * Chấm điểm tương đồng ngữ nghĩa & từ khóa giữa câu hỏi và danh mục thủ tục
 */
export function scoreProcedureCatalog(query: string, catalog: LegalProcedureItem[]): ScoredProcedure[] {
  const q = query.toLowerCase().trim();
  const qNoAccent = removeVietnameseAccents(q);

  const queryTokens = q
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

  const scored: ScoredProcedure[] = catalog.map((item) => {
    let score = 0;

    // 1. So khớp từ khóa đặc trưng (Highest Confidence: +0.50 + độ dài cụm từ)
    let bestKwScore = 0;
    for (const kw of item.keywords) {
      const kwNoAccent = removeVietnameseAccents(kw);
      if (matchesPhrase(q, kw) || matchesPhrase(qNoAccent, kwNoAccent)) {
        const wordCount = kw.split(/\s+/).length;
        const kwScore = 0.50 + Math.min(0.20, Math.max(0, (wordCount - 1) * 0.05));
        if (kwScore > bestKwScore) {
          bestKwScore = kwScore;
        }
      }
    }
    score += bestKwScore;

    // 2. So khớp tên thủ tục chính thức (+0.40)
    const nameNoAccent = removeVietnameseAccents(item.name);
    if (matchesPhrase(q, item.name) || matchesPhrase(qNoAccent, nameNoAccent)) {
      score += 0.40;
    }

    // Trừ điểm xung đột ngữ nghĩa rõ ràng:
    // "mai táng" / "mai tang" là tử tuất / mai táng, không phải trợ cấp sống hàng tháng TTHC-BT-01
    if ((q.includes('mai táng') || q.includes('mai tang')) && item.code === 'TTHC-BT-01') {
      score -= 0.35;
    }
    // "trích lục" là xin cấp lại bản sao TTHC-HT-04, không phải đăng ký mới lần đầu TTHC-HT-01, 02, 03
    if ((q.includes('trích lục') || q.includes('trich luc')) && ['TTHC-HT-01', 'TTHC-HT-02', 'TTHC-HT-03'].includes(item.code)) {
      score -= 0.35;
    }

    // 3. Toàn bộ nội dung quy định, hồ sơ, thẩm quyền (+0.30 theo tỷ lệ token overlap)
    if (queryTokens.length > 0) {
      const fullText = (
        item.name + ' ' + item.category + ' ' + item.keyRules.join(' ') + ' ' + item.dossier.join(' ')
      ).toLowerCase();
      const docTokens = new Set(
        fullText
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .split(/\s+/)
          .filter(Boolean)
      );

      let matchedTokens = 0;
      for (const token of queryTokens) {
        if (docTokens.has(token)) {
          matchedTokens++;
        }
      }
      score += (matchedTokens / queryTokens.length) * 0.30;
    }

    // Giới hạn điểm chuẩn hóa trong khoảng [0.0, 0.98]
    const normalizedScore = Number(Math.min(0.98, Math.max(0.0, score)).toFixed(3));
    return { item, score: normalizedScore };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

/**
 * Đánh giá độ tin cậy quyết định (Confidence Decision Guardrail):
 * Áp dụng logic 3 phân loại: CONFIDENT, AMBIGUOUS, ABSTAIN.
 */
export function evaluateIntentDecision(
  query: string,
  scoredProcedures: ScoredProcedure[],
  wardName: string = 'UBND cấp xã'
): IntentDecision {
  const [top1, top2] = scoredProcedures;
  const maxScore = top1?.score || 0.0;
  const secondScore = top2?.score || 0.0;
  const scoreGap = top1 && top2 ? Number((top1.score - top2.score).toFixed(3)) : maxScore;

  // 0. Câu hỏi quá ngắn / mơ hồ (VD: "làm giấy", "giấy", "hỏi cái này") -> Hỏi làm rõ kèm 6 nút gợi ý
  if (isShortOrVagueQuery(query)) {
    const clarifyingQuestion =
      `Bà con đang cần làm loại giấy tờ hoặc thủ tục cụ thể nào tại ${wardName}? ` +
      `Vui lòng chọn nhanh một trong các thủ tục phổ biến bên dưới hoặc mô tả rõ hơn để được hướng dẫn chính xác.`;
    return {
      status: 'ABSTAIN',
      needsClarification: true,
      top1,
      top2,
      maxScore,
      scoreGap,
      reason: 'Short or vague query requiring clarification',
      clarifyingQuestion,
      abstentionMessage: clarifyingQuestion,
      clarifyingSuggestions: POPULAR_PROCEDURE_SUGGESTIONS,
    };
  }

  // 1. Trường hợp không tìm thấy hoặc điểm quá thấp < FALLBACK_THRESHOLD (0.60)
  if (!top1 || maxScore < FALLBACK_THRESHOLD) {
    const noAccentQ = removeVietnameseAccents(query.toLowerCase());
    const reason = `Điểm tương đồng cao nhất (${maxScore}) thấp hơn ngưỡng tin cậy an toàn (${FALLBACK_THRESHOLD}).`;
    const isCccdQuery =
      noAccentQ.includes('cccd') || noAccentQ.includes('can cuoc');
    const abstentionMessage = isCccdQuery
      ? `Thủ tục cấp/đổi Thẻ căn cước (CCCD) thuộc thẩm quyền của Công an cấp huyện / Công an cấp xã (bộ phận Căn cước), không thuộc nhóm 40 thủ tục của UBND cấp xã tại ${wardName}. Bà con vui lòng liên hệ trực tiếp cơ quan Công an gần nhất.`
      : `Hiện ở chế độ dự phòng ngoại tuyến (hỗ trợ nhanh 13/40 thủ tục phổ biến), hệ thống chưa tìm thấy hướng dẫn phù hợp tại ${wardName}. ` +
        `Bà con vui lòng kết nối máy chủ để tra cứu đủ 40 thủ tục hoặc chọn đúng thủ tục bên dưới.`;

    // Log phục vụ vòng lặp cải thiện liên tục (Bước 5)
    console.warn(`[INTENT_ABSTAIN] Query: "${query}" | S_max: ${maxScore} < ${FALLBACK_THRESHOLD}`);

    return {
      status: 'ABSTAIN',
      needsClarification: false,
      top1,
      top2,
      maxScore,
      scoreGap,
      reason,
      abstentionMessage,
      clarifyingSuggestions: POPULAR_PROCEDURE_SUGGESTIONS.slice(0, 4),
    };
  }

  // 2. Trường hợp Vùng xám mơ hồ (Ambiguous): chỉ hỏi làm rõ khi 2 thủ tục thật sự khác nhau, khác nội dung, và top2 >= FALLBACK_LOWER_BOUND
  const top1RulesNorm = (top1.item.keyRules || []).join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
  const top2RulesNorm = (top2?.item.keyRules || []).join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
  const distinctContent = !top1RulesNorm || !top2RulesNorm || top1RulesNorm !== top2RulesNorm;
  if (
    top2 &&
    top2.item.code !== top1.item.code &&
    distinctContent &&
    secondScore >= FALLBACK_LOWER_BOUND &&
    scoreGap < FALLBACK_AMBIGUOUS_GAP
  ) {
    const reason = `Khoảng cách điểm giữa 2 thủ tục đứng đầu quá hẹp (Gap = ${scoreGap} < ${FALLBACK_AMBIGUOUS_GAP}).`;
    const clarifyingQuestion =
      `Dạ, câu hỏi của bà con có thể liên quan đến các thủ tục sau tại ${wardName}:\n\n` +
      `1. **${top1.item.name}** (${top1.item.category})\n` +
      `2. **${top2.item.name}** (${top2.item.category})\n\n` +
      `Bà con vui lòng bấm chọn 1 trong các nút bên dưới để được hướng dẫn hồ sơ và lệ phí chính xác nhất:`;

    console.warn(
      `[INTENT_AMBIGUOUS] Query: "${query}" | Top1: "${top1.item.name}" (${top1.score}) vs Top2: "${top2.item.name}" (${top2.score}) | Gap: ${scoreGap}`
    );

    const suggestions = [`👉 ${top1.item.name}`, `👉 ${top2.item.name}`];
    for (const pop of POPULAR_PROCEDURE_SUGGESTIONS) {
      if (suggestions.length >= 6) break;
      const cleanPop = pop.replace(/^[^\p{L}\p{N}]+\s*/u, '').trim().toLowerCase();
      if (!suggestions.some((s) => s.toLowerCase().includes(cleanPop))) {
        suggestions.push(pop);
      }
    }

    return {
      status: 'AMBIGUOUS',
      needsClarification: true,
      top1,
      top2,
      maxScore,
      scoreGap,
      reason,
      ambiguousCandidates: [top1.item, top2.item],
      clarifyingQuestion,
      clarifyingSuggestions: suggestions,
    };
  }

  // 3. Trường hợp Tự tin cao (CONFIDENT): S_max >= 0.60 và Gap >= 0.12
  return {
    status: 'CONFIDENT',
    top1,
    top2,
    maxScore,
    scoreGap,
    reason: `Độ tin cậy cao (${maxScore} >= ${FALLBACK_THRESHOLD}) và cách biệt rõ ràng (Gap ${scoreGap} >= ${FALLBACK_AMBIGUOUS_GAP}).`,
  };
}
