/**
 * Verified Facts Lead Formatter (M2-03) for Web & Mobile:
 *   - Runs strictly post-decision on grounded ANSWER turns (never alters RAG routing, retrieval, or safety/HITL).
 *   - Places the citizen-requested verified field (FEE | TIME | DOCUMENTS | LOCATION) FIRST,
 *     followed by the remaining verified content and traceable sources.
 *   - Strict procedure-code filtering: only reads citations/facts matching resolvedProcedureCode (prevents cross-procedure mix like Q08).
 *   - Missing or placeholder fields ("theo quy định", empty, "n/a") render explicitly as "chưa xác minh".
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 */

import {
  isSafetyBlockedReply,
  type BotReplyContextSignal,
  type ChatRequestedFact,
  type ContextTurnResolution,
  type PostDecisionPresentation,
  type PostDecisionSectionId,
} from './chatContextFrame';

export type VerifiedFactFieldKey = 'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION';

const FACT_LABELS: Record<VerifiedFactFieldKey, string> = {
  FEE: 'Lệ phí',
  TIME: 'Thời hạn giải quyết',
  DOCUMENTS: 'Thành phần hồ sơ',
  LOCATION: 'Nơi tiếp nhận & giải quyết',
};

const SECTION_IDS: Record<VerifiedFactFieldKey, PostDecisionSectionId> = {
  DOCUMENTS: 2,
  FEE: 3,
  TIME: 3,
  LOCATION: 4,
};

function normalizeUnverifiedValue(raw?: string | null): string {
  if (!raw) return 'chưa xác minh';
  const cleaned = raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[[A-Za-z0-9_\-]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'chưa xác minh';
  const lower = cleaned.toLowerCase();
  if (
    lower === 'n/a' ||
    lower === 'null' ||
    lower.includes('chưa xác minh') ||
    lower.includes('chưa có thông tin') ||
    lower.includes('chưa có dữ liệu') ||
    /^theo quy định(?:\s+(?:hiện hành|của pháp luật|pháp luật))?\.?$/i.test(cleaned)
  ) {
    return 'chưa xác minh';
  }
  return cleaned;
}

function stripMixedProcedureBullets(text: string, primaryCode: string | null): string {
  if (!primaryCode) return text;
  const lines = text.split('\n');
  const filtered = lines.filter((line) => {
    const codes = line.match(/\bTTHC-[A-Z0-9-]+\b/gi) || [];
    if (codes.length === 0) return true;
    return codes.some((c) => c.toUpperCase() === primaryCode.toUpperCase());
  });
  return filtered.join('\n').trim() || text;
}

function extractFieldValueFromGroundedText(text: string, field: VerifiedFactFieldKey): string {
  const normalizedLines = text.split(/\r?\n/);

  if (field === 'FEE') {
    for (const line of normalizedLines) {
      const m = line.match(/^(?:[-•*]\s*)?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:\s*(.+)$/i);
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'TIME') {
    for (const line of normalizedLines) {
      const m = line.match(/^(?:[-•*]\s*)?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:\s*(.+)$/i);
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'DOCUMENTS') {
    for (const line of normalizedLines) {
      const inline = line.match(/^(?:[-•*]\s*)?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị)(?:\*\*)?\s*:\s*(.+)$/i);
      if (inline && !/^2\.\s*THÀNH PHẦN HỒ SƠ/i.test(line.trim())) {
        return normalizeUnverifiedValue(inline[1]);
      }
    }
    const secStart = normalizedLines.findIndex((l) => /^2\.\s*THÀNH PHẦN HỒ SƠ/i.test(l.trim()));
    if (secStart >= 0) {
      const collected: string[] = [];
      const sameLineRest = normalizedLines[secStart].replace(/^2\.\s*THÀNH PHẦN HỒ SƠ[^:]*:\s*/i, '').trim();
      if (sameLineRest) collected.push(sameLineRest);
      for (let i = secStart + 1; i < normalizedLines.length; i++) {
        const cur = normalizedLines[i].trim();
        if (/^[3-5]\.\s+/.test(cur)) break;
        if (cur && !cur.startsWith('*Lưu ý:') && !cur.startsWith('Lưu ý:')) {
          collected.push(cur.replace(/^[•\-*]\s*/, ''));
        }
      }
      return normalizeUnverifiedValue(collected.join('; '));
    }
    return 'chưa xác minh';
  }

  // LOCATION
  for (const line of normalizedLines) {
    const inline = line.match(/^(?:[-•*]\s*)?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Địa điểm nộp)(?:\*\*)?\s*:\s*(.+)$/i);
    if (inline && !/^4\.\s*NƠI TIẾP NHẬN/i.test(line.trim())) {
      return normalizeUnverifiedValue(inline[1]);
    }
  }
  const locStart = normalizedLines.findIndex((l) => /^4\.\s*NƠI TIẾP NHẬN/i.test(l.trim()));
  if (locStart >= 0) {
    const collected: string[] = [];
    const sameLineRest = normalizedLines[locStart].replace(/^4\.\s*NƠI TIẾP NHẬN[^:]*:\s*/i, '').trim();
    if (sameLineRest) collected.push(sameLineRest);
    for (let i = locStart + 1; i < normalizedLines.length; i++) {
      const cur = normalizedLines[i].trim();
      if (/^5\.\s+/.test(cur)) break;
      if (cur && !cur.startsWith('*Lưu ý:') && !cur.startsWith('Lưu ý:')) {
        collected.push(cur.replace(/^[•\-*]\s*/, ''));
      }
    }
    return normalizeUnverifiedValue(collected.join('; '));
  }
  return 'chưa xác minh';
}

function isEligibleFactField(fact: ChatRequestedFact): fact is VerifiedFactFieldKey {
  return fact === 'FEE' || fact === 'TIME' || fact === 'DOCUMENTS' || fact === 'LOCATION';
}

export interface ExtendedBotReplySignal extends BotReplyContextSignal {
  answer?: string;
  citations?: Array<{
    chunkCode?: string;
    procedureCode?: string | null;
    procedureName?: string | null;
    legalReference?: string | null;
    title?: string | null;
  }>;
  display?: BotReplyContextSignal['display'] & {
    displayText?: string;
    verifiedProcedureCode?: string | null;
    hitlRecordStatus?: string;
    fallbackUsed?: boolean;
  };
}

export function resolveVerifiedFactLead(
  resolution: ContextTurnResolution,
  reply?: ExtendedBotReplySignal | null
): PostDecisionPresentation | null {
  if (!reply || isSafetyBlockedReply(reply)) {
    return null;
  }

  const rawDecision = reply.display?.rawDecision;
  if (
    reply.abstained ||
    reply.needsClarification ||
    rawDecision === 'ABSTAIN' ||
    rawDecision === 'CLARIFY' ||
    rawDecision === 'HITL' ||
    reply.display?.fallbackUsed
  ) {
    return null;
  }

  const fact = resolution.nextFrame.requestedFact;
  if (!isEligibleFactField(fact)) {
    return null;
  }

  const sourceText = (reply.display?.displayText || reply.answer || '').trim();
  if (!sourceText) {
    return null;
  }

  // Strictly match verified/resolved procedureCode to avoid blending chunks from another procedure (Q08).
  const primaryCode =
    reply.display?.verifiedProcedureCode ||
    reply.resolvedProcedureCode ||
    resolution.nextFrame.documentInFocus?.procedureCode ||
    reply.citations?.[0]?.procedureCode ||
    null;

  const matchingCitations = (reply.citations || []).filter((c) => {
    if (!primaryCode) return true;
    return !c.procedureCode || c.procedureCode.toUpperCase() === primaryCode.toUpperCase();
  });

  const cleanSourceText = stripMixedProcedureBullets(sourceText, primaryCode);
  const extractedValue = extractFieldValueFromGroundedText(cleanSourceText, fact);
  const label = FACT_LABELS[fact];
  const procTag = primaryCode ? ` (${primaryCode})` : '';

  const sourceList = matchingCitations
    .map((c) => {
      const code = c.chunkCode || c.procedureCode || '';
      const labelPart = c.title || c.legalReference || c.procedureName || '';
      if (code && labelPart) return `${labelPart} [${code}]`;
      return labelPart || code;
    })
    .filter((s) => Boolean(s && s.trim()))
    .filter((v, i, arr) => arr.indexOf(v) === i);

  const sourceSummary = sourceList.length > 0 ? sourceList.join('; ') : 'chưa xác minh';

  // Remove existing duplicate lead line if backend VerifiedAnswerFacts already prepended it
  const bodyWithoutDuplicateLead = cleanSourceText
    .replace(new RegExp(`^(?:\\*\\*)?${label}(?:\\*\\*)?\\s*:\\s*[^\\n]+\\n*`, 'i'), '')
    .trim();

  const leadBlock =
    `**${label}${procTag}:** ${extractedValue}\n` +
    `• **Nguồn đối chiếu:** ${sourceSummary}`;

  const canonicalText = bodyWithoutDuplicateLead
    ? `${leadBlock}\n\n${bodyWithoutDuplicateLead}`
    : leadBlock;

  return {
    displayTextOverride: canonicalText,
    preferredSectionId: SECTION_IDS[fact],
    scenarioMatched: false,
    factLeadApplied: true,
    verifiedFactField: fact,
  };
}
