/**
 * Citizen-facing citation formatting & jargon sanitization utilities.
 * Raw internal chunk codes (e.g. [TTHC-HT-12_V27_LEGAL_BASIS]) and similarity
 * math (S_max, θ, HITL Queue) are stripped from citizen UI and TTS while kept
 * intact on structured LegalCitation.chunkCode for officer dashboards & logs.
 */

import type { LegalCitation } from '../api/modules/ragTypes';

const RAW_CHUNK_TOKEN_REGEX =
  /(?:\[([A-Za-z0-9_\-]+)\]|(?:TTHC-[A-Z0-9\-]+_[A-Z0-9_]+|[A-Z]{2,5}-\d{2}[A-Z0-9\-]*_V\d+_[A-Z_]+|_V\d+_[A-Z_]+))/gi;

export function formatCitizenCitationLabel(citation: Partial<LegalCitation>): string {
  const proc = (citation.procedureName || '').trim();
  const ref = (citation.legalReference || '').trim();
  const title = (citation.title || '').trim();

  const clean = (s: string) => s.replace(/_V\d+_[A-Z_]+\b/g, '').trim();

  if (proc && ref && !ref.toLowerCase().includes(proc.toLowerCase())) {
    return clean(`${proc} — ${ref}`);
  }
  return clean(ref || proc || title || 'Căn cứ thủ tục hành chính hiện hành');
}

export function sanitizeCitizenText(text: string): string {
  if (!text) return '';
  return text
    .replace(/\[([A-Za-z0-9_\-]+)\]/g, (full, code: string) => {
      const upper = code.toUpperCase();
      if (
        upper.startsWith('TTHC-') ||
        upper.includes('_V') ||
        upper.includes('_LEGAL_BASIS') ||
        upper.includes('_OVERVIEW') ||
        upper.includes('_CONDITIONS') ||
        upper.includes('_PROCESS_STEP') ||
        upper.includes('_TIME_FEE') ||
        upper.includes('_CHUNK_') ||
        /^[A-Z]{2,5}-\d{2}/.test(upper)
      ) {
        return '';
      }
      return full;
    })
    .replace(RAW_CHUNK_TOKEN_REGEX, '')
    .replace(/\((?:0\.\d+\s*[≤<=]\s*)?S_max[^)]*\)/gi, '')
    .replace(/\((?:θ|theta)\s*[=<>≤≥][^)]*\)/gi, '')
    .replace(/\(\s*HITL(?:\s+Queue)?\s*\)/gi, '')
    .replace(/\bHITL(?:\s+Queue)?\b/gi, 'cán bộ chuyên môn')
    .replace(/\bvùng xám(?:\s+độ tin cậy(?:\s+pháp lý)?)?\b/gi, 'chưa đủ căn cứ')
    .replace(/\bS_max\b/gi, 'độ phù hợp')
    .replace(/\s{2,}/g, ' ')
    .replace(/ +([.,;:])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
