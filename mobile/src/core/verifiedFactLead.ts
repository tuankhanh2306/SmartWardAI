/**
 * Verified Facts Lead Formatter (M2-03 + FIX-01 Hardened Field-Level Grounding) for Web & Mobile:
 *   - Runs strictly post-decision on grounded ANSWER turns (never alters RAG routing, retrieval, or safety/HITL).
 *   - Enforces field-level evidence:
 *       1) Prefers structured `display.verifiedFacts[field]` when `verified === true`, `sourceCode` non-blank,
 *          `procedureCode` matches, and `wardScope` (if present) matches active ward. If `display.verifiedFacts`
 *          is present and says unverified/wrong-ward, ALWAYS renders "chưa xác minh" (never scrapes free prose!).
 *       2) For legacy/offline payloads without `display.verifiedFacts`, requires a citation of matching
 *          `procedureCode`, non-blank `chunkCode`, matching ward (if present), AND content/excerpt evidence
 *          supporting the key tokens/numbers of the extracted field. Rejects ungrounded numbers (e.g. fake 999.000đ)
 *          or UBND inference when procedure agency belongs to Công an / VNeID / VPĐKĐĐ / Bộ Ngoại giao.
 *   - Never attaches unrelated citations to free-generated prose; ungrounded values display as "chưa xác minh".
 *
 * Pure TypeScript module with zero runtime or storage dependencies.
 */

import {
  isSafetyBlockedReply,
  stripVietnameseAccents,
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

export interface StructuredVerifiedFieldFact {
  value?: string | null;
  sourceCode?: string | null;
  sourceTitle?: string | null;
  verified?: boolean;
  procedureCode?: string | null;
  wardScope?: string | null;
}

export interface ExtendedCitationSignal {
  chunkCode?: string | null;
  chunkType?: string | null;
  procedureCode?: string | null;
  procedureName?: string | null;
  legalReference?: string | null;
  title?: string | null;
  content?: string | null;
  excerpt?: string | null;
  wardCode?: string | null;
}

export interface ExtendedBotReplySignal extends BotReplyContextSignal {
  answer?: string;
  activeWardCode?: string | null;
  citations?: ExtendedCitationSignal[];
  display?: BotReplyContextSignal['display'] & {
    displayText?: string;
    verifiedProcedureCode?: string | null;
    hitlRecordStatus?: string;
    fallbackUsed?: boolean;
    verifiedFacts?: Record<string, StructuredVerifiedFieldFact>;
    renderMode?: string;
  };
}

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

export function stripMixedProcedureBullets(text: string, primaryCode: string | null): string {
  if (!primaryCode) return text;
  const target = primaryCode.trim().toUpperCase();
  const lines = text.split('\n');
  const filtered = lines.filter((line) => {
    const codes = line.match(/\bTTHC-[A-Z0-9-]+\b/gi) || [];
    if (codes.length === 0) return true;
    // Keep line ONLY when EVERY procedure code mentioned on that line belongs to primaryCode.
    return codes.every((c) => c.toUpperCase() === target);
  });
  return filtered.join('\n').trim();
}

function extractFieldValueFromGroundedText(text: string, field: VerifiedFactFieldKey): string {
  const normalizedLines = text.split(/\r?\n/);

  if (field === 'FEE') {
    for (const line of normalizedLines) {
      const m = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:\s*(.+)$/i
      );
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'TIME') {
    for (const line of normalizedLines) {
      const m = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:\s*(.+)$/i
      );
      if (m) return normalizeUnverifiedValue(m[1]);
    }
    return 'chưa xác minh';
  }

  if (field === 'DOCUMENTS') {
    for (const line of normalizedLines) {
      const inline = line.match(
        /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị)(?:\*\*)?\s*:\s*(.+)$/i
      );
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
    const inline = line.match(
      /^(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Địa điểm nộp)(?:\*\*)?\s*:\s*(.+)$/i
    );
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

function isWardScopeCompatible(wardScope?: string | null, activeWardCode?: string | null): boolean {
  if (!wardScope || !activeWardCode) return true;
  const scopeNorm = wardScope.trim().toUpperCase();
  const activeNorm = activeWardCode.trim().toUpperCase();
  if (!scopeNorm || scopeNorm === 'NATIONAL' || scopeNorm === 'PROVINCIAL' || scopeNorm === 'POLICE') {
    return true;
  }
  return scopeNorm === activeNorm;
}

function formatCitationLabel(c: ExtendedCitationSignal): string {
  const code = (c.chunkCode || '').trim();
  const labelPart = (c.title || c.legalReference || c.procedureName || '').trim();
  if (code && labelPart) return `${labelPart} [${code}]`;
  return code || labelPart;
}

function normalizeTokenText(s: string): string {
  return stripVietnameseAccents(s).replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
}

function isExternalAgencyText(text: string): boolean {
  const noAcc = stripVietnameseAccents(text);
  const hasExternal = /(cong an|bo ngoai giao|van phong dang ky dat dai|vpdkdd|so tu phap)/.test(noAcc);
  const mentionsUbnd = /(ubnd|uy ban nhan dan|trung tam phuc vu hanh chinh cong|bo phan mot cua)/.test(noAcc);
  return hasExternal && !mentionsUbnd;
}

function isCitationSupportingField(
  citation: ExtendedCitationSignal,
  field: VerifiedFactFieldKey,
  extractedValue: string
): boolean {
  const rawContent = (citation.content || citation.excerpt || '').trim();
  if (!rawContent || !citation.chunkCode || !citation.chunkCode.trim()) {
    return false;
  }
  const contentNoAcc = stripVietnameseAccents(rawContent);
  const valNoAcc = stripVietnameseAccents(extractedValue);
  const contentFlat = normalizeTokenText(rawContent);

  if (field === 'FEE') {
    const hasFeeCue = /(le phi|\bphi\b|dong|vnd|mien le phi|mien phi|0d)/.test(contentNoAcc);
    if (!hasFeeCue) return false;
    const feeValWithoutCodes = extractedValue.replace(/\bTTHC-[A-Z0-9-]+\b/gi, '');
    const nums = feeValWithoutCodes.match(/\d+(?:[.,]\d+)*/g) || [];
    for (const num of nums) {
      const flatNum = num.replace(/[.,]/g, '');
      if (!contentFlat.includes(flatNum) && !contentNoAcc.includes(num.toLowerCase())) {
        return false;
      }
    }
    if (/(mien le phi|mien phi)/.test(valNoAcc) && !/(mien le phi|mien phi|\b0d\b|\b0 dong\b)/.test(contentNoAcc)) {
      return false;
    }
    return true;
  }

  if (field === 'TIME') {
    const hasTimeCue = /(thoi han|thoi gian|ngay lam viec|\bngay\b|\bgio\b|trong ngay)/.test(contentNoAcc);
    if (!hasTimeCue) return false;
    const nums = extractedValue.match(/\d+/g) || [];
    for (const num of nums) {
      const nTrim = String(Number(num));
      const re = new RegExp(`\\b0?${nTrim}\\b`);
      if (!re.test(contentNoAcc)) return false;
    }
    if (/trong ngay/.test(valNoAcc) && !/(trong ngay|ngay trong ngay)/.test(contentNoAcc)) {
      return false;
    }
    return true;
  }

  if (field === 'DOCUMENTS') {
    const chunkType = (citation.chunkType || '').toUpperCase();
    const hasDocCue =
      ['REQUIRED_DOCUMENTS', 'DOCUMENTS', 'COMPONENTS', 'CONDITIONS'].includes(chunkType) ||
      /(ho so|giay to|to khai|chung sinh|cccd|vneid|ban sao|ban chinh|giay xac nhan)/.test(contentNoAcc);
    if (!hasDocCue) return false;
    const valWords = valNoAcc
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !['giay', 'khong', 'duoc', 'theo', 'cung'].includes(w));
    if (valWords.length === 0) return false;
    return valWords.some((w) => contentNoAcc.includes(w));
  }

  // LOCATION
  const hasLocCue =
    /(noi nop|noi tiep nhan|co quan thuc hien|co quan giai quyet|ubnd|uy ban|cong an|bo phan mot cua|ttpvhcc|vpdkdd|bo ngoai giao|vneid|dvcqg)/.test(
      contentNoAcc
    );
  if (!hasLocCue) return false;
  if (isExternalAgencyText(rawContent) && !isExternalAgencyText(extractedValue)) {
    return false;
  }
  return true;
}

function isEligibleFactField(fact: ChatRequestedFact): fact is VerifiedFactFieldKey {
  return fact === 'FEE' || fact === 'TIME' || fact === 'DOCUMENTS' || fact === 'LOCATION';
}

function sanitizeUnverifiedBodyFieldLines(body: string, field: VerifiedFactFieldKey): string {
  const lineMatcher: Record<VerifiedFactFieldKey, RegExp> = {
    FEE: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Lệ phí|Mức thu lệ phí|Phí(?:\s*\/\s*Lệ phí)?)(?:\*\*)?\s*:)\s*.+$/i,
    TIME: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thời hạn(?:\s+giải quyết)?|Thời gian(?:\s+giải quyết)?)(?:\*\*)?\s*:)\s*.+$/i,
    DOCUMENTS: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Thành phần hồ sơ|Giấy tờ(?:\s+cần chuẩn bị)?|Hồ sơ cần chuẩn bị)(?:\*\*)?\s*:)\s*.+$/i,
    LOCATION: /^(\s*(?:(?:\d+\.\s*)|(?:[-•*]\s*))?(?:\*\*)?(?:Nơi tiếp nhận(?:\s*(?:&|và)\s*giải quyết)?|Nơi nộp(?:\s+hồ sơ)?|Địa điểm nộp)(?:\*\*)?\s*:)\s*.+$/i,
  };
  return body
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(lineMatcher[field]);
      if (m) {
        return `${m[1]} chưa xác minh (chưa có căn cứ trực tiếp trong nguồn đối chiếu)`;
      }
      return line;
    })
    .join('\n')
    .trim();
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

  const primaryCode =
    reply.display?.verifiedProcedureCode ||
    reply.resolvedProcedureCode ||
    resolution.nextFrame.documentInFocus?.procedureCode ||
    reply.citations?.[0]?.procedureCode ||
    null;

  const cleanSourceText = stripMixedProcedureBullets(sourceText, primaryCode);
  const label = FACT_LABELS[fact];
  const procTag = primaryCode ? ` (${primaryCode})` : '';

  let finalValue = 'chưa xác minh';
  let sourceSummary = 'chưa xác minh';

  const structuredMap = reply.display?.verifiedFacts;
  if (structuredMap && typeof structuredMap === 'object' && fact in structuredMap) {
    // Path 1: Structured backend VerifiedAnswerFacts contract — NEVER fall back to unverified free prose.
    const entry = structuredMap[fact];
    const codeMatches =
      !primaryCode ||
      !entry?.procedureCode ||
      entry.procedureCode.trim().toUpperCase() === primaryCode.trim().toUpperCase();
    const wardMatches = isWardScopeCompatible(entry?.wardScope, reply.activeWardCode);
    const hasSourceCode = Boolean(entry?.sourceCode && entry.sourceCode.trim().length > 0);
    const normalizedVal = normalizeUnverifiedValue(entry?.value);
    if (entry?.verified === true && codeMatches && wardMatches && hasSourceCode && normalizedVal !== 'chưa xác minh') {
      finalValue = normalizedVal;
      const srcCode = entry.sourceCode!.trim();
      const srcTitle = (entry.sourceTitle || '').trim();
      sourceSummary = srcTitle ? `${srcTitle} [${srcCode}]` : `[${srcCode}]`;
    }
  } else {
    // Path 2: Legacy/Offline citation grounding — require non-empty chunkCode, matching procCode,
    // matching wardScope (if present), and field-level evidence in citation content.
    const candidateValue = extractFieldValueFromGroundedText(cleanSourceText, fact);
    const matchingCitations = (reply.citations || []).filter((c) => {
      if (!c || !c.chunkCode || !c.chunkCode.trim()) return false;
      if (primaryCode && (!c.procedureCode || c.procedureCode.trim().toUpperCase() !== primaryCode.trim().toUpperCase())) {
        return false;
      }
      if (!isWardScopeCompatible(c.wardCode, reply.activeWardCode)) {
        return false;
      }
      return true;
    });

    if (candidateValue !== 'chưa xác minh' && matchingCitations.length > 0) {
      const supporting = matchingCitations.filter((c) => isCitationSupportingField(c, fact, candidateValue));
      if (supporting.length > 0) {
        finalValue = candidateValue;
        const sourceList = supporting
          .map(formatCitationLabel)
          .filter((s) => Boolean(s && s.trim()))
          .filter((v, i, arr) => arr.indexOf(v) === i);
        sourceSummary = sourceList.length > 0 ? sourceList.join('; ') : 'chưa xác minh';
      }
    }
  }

  let sanitizedBody = cleanSourceText
    .replace(new RegExp(`^(?:\\*\\*)?${label}(?:\\s*\\([^)]*\\))?(?:\\*\\*)?\\s*:\\s*[^\\n]+\\n*`, 'i'), '')
    .trim();

  if (finalValue === 'chưa xác minh' && sanitizedBody) {
    sanitizedBody = sanitizeUnverifiedBodyFieldLines(sanitizedBody, fact);
  }

  const leadBlock =
    `**${label}${procTag}:** ${finalValue}\n` +
    `• **Nguồn đối chiếu:** ${sourceSummary}`;

  const canonicalText = sanitizedBody ? `${leadBlock}\n\n${sanitizedBody}` : leadBlock;

  return {
    displayTextOverride: canonicalText,
    preferredSectionId: SECTION_IDS[fact],
    scenarioMatched: false,
    factLeadApplied: true,
    verifiedFactField: fact,
  };
}
