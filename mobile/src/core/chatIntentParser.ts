/**
 * Shared Pure Intent Parser (T04) for Web & Mobile.
 * Extracts action, word-boundary procedure match across the 40 TTHC catalog using
 * token-span subsumption (longer procedure names subsume shorter embedded terms while
 * disjoint spans preserve multi-procedure intent), ordered requested facts, explicit
 * user corrections, person switches, and key conditions.
 * Imports ONLY leaf modules (`./chatContextTypes` and `./publicCatalogFacts`) — zero cycles.
 */

import {
  isLostDocumentQueryText,
  stripVietnameseAccents,
  type ChatIntentAction,
  type ChatRequestedFact,
  type ChatTurnIntent,
  type DocumentInFocus,
  type VerifiedFactFieldKey,
} from './chatContextTypes';
import { PUBLIC_CATALOG_FACTS } from './publicCatalogFacts';

export type ProcedureMatchKind = 'EXACT_NAME' | 'APPROVED_ALIAS' | 'AMBIGUOUS' | 'NONE';

export interface ExplicitProcedureMatch {
  matchKind: ProcedureMatchKind;
  primary: DocumentInFocus | null;
  matchedCodes: string[];
}

export interface ParsedChatConditions {
  timely60d?: boolean;
  overdue?: boolean;
  perCopyVsWholeDossier?: boolean;
  residencyDays?: number;
  hasForeignElement?: boolean;
}

export interface ParsedChatIntent {
  raw: string;
  qNoAccent: string;
  action: ChatIntentAction;
  turnIntent: ChatTurnIntent;
  explicitProcedure: ExplicitProcedureMatch;
  requestedFacts: VerifiedFactFieldKey[];
  primaryFact: ChatRequestedFact;
  isExplicitCorrection: boolean;
  isPersonSwitch: boolean;
  isLostDocumentQuery: boolean;
  isHowToIntent: boolean;
  isProxyRequest: boolean;
  isRemoteRequest: boolean;
  isInternalStatsQuery: boolean;
  isConditionOnlyFollowUp: boolean;
  isMultiProcedureQuery: boolean;
  hasNegationOrConflict: boolean;
  conditions: ParsedChatConditions;
}

interface ApprovedAliasRule {
  procedureCode: string;
  procedureName: string;
  documentType: string;
  exactNames: string[];
  aliases: string[];
}

const APPROVED_PROCEDURE_ALIAS_RULES: ApprovedAliasRule[] = [
  {
    procedureCode: 'TTHC-HT-07',
    procedureName: 'Thủ tục thay đổi, cải chính hộ tịch cho người chưa đủ 14 tuổi; bổ sung thông tin hộ tịch',
    documentType: 'Thay đổi, cải chính hộ tịch',
    exactNames: [
      'thay doi cai chinh ho tich cho nguoi chua du 14 tuoi bo sung thong tin ho tich',
      'thay doi cai chinh ho tich',
    ],
    aliases: [
      'doi ten tren giay khai sinh',
      'doi ten khai sinh',
      'cai chinh giay khai sinh',
      'cai chinh ho tich',
      'thay doi ho tich',
      'bo sung ho tich',
    ],
  },
  {
    procedureCode: 'TTHC-HT-04',
    procedureName: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh',
    documentType: 'Bản sao trích lục hộ tịch',
    exactNames: [
      'cap ban sao trich luc ho tich ban sao giay khai sinh',
      'cap ban sao trich luc ho tich',
      'thu tuc cap ban sao trich luc ho tich',
    ],
    aliases: [
      'ban sao trich luc',
      'ban sao khai sinh',
      'ban sao giay khai sinh',
      'trich luc khai sinh',
      'trich luc ho tich',
      'xin ban sao khai sinh',
      'cap ban sao khai sinh',
      'ban sao giay ket hon',
      'ban sao giay khai tu',
    ],
  },
  {
    procedureCode: 'TTHC-HT-01',
    procedureName: 'Thủ tục đăng ký khai sinh',
    documentType: 'Giấy khai sinh',
    exactNames: ['thu tuc dang ky khai sinh', 'dang ky khai sinh'],
    aliases: [
      'lam giay khai sinh',
      'lam khai sinh',
      'phi khai sinh',
      'le phi khai sinh',
      'khai sinh cho be',
      'khai sinh lan dau',
      'khai sinh',
      'khai sanh',
      'giay khai sinh',
      'giay chung sinh',
    ],
  },
  {
    procedureCode: 'TTHC-HT-02',
    procedureName: 'Thủ tục đăng ký kết hôn',
    documentType: 'Giấy chứng nhận kết hôn',
    exactNames: ['thu tuc dang ky ket hon', 'dang ky ket hon'],
    aliases: ['giay ket hon', 'ket hon', 'hon thu', 'gia thu'],
  },
  {
    procedureCode: 'TTHC-HT-11',
    procedureName: 'Thủ tục cấp Giấy xác nhận tình trạng hôn nhân',
    documentType: 'Giấy xác nhận tình trạng hôn nhân',
    exactNames: ['thu tuc cap giay xac nhan tinh trang hon nhan', 'cap giay xac nhan tinh trang hon nhan'],
    aliases: ['xac nhan tinh trang hon nhan', 'giay doc than', 'chung nhan doc than', 'tinh trang hon nhan'],
  },
  {
    procedureCode: 'TTHC-HT-13',
    procedureName: 'Thủ tục Đăng ký khai tử (trong nước)',
    documentType: 'Giấy chứng tử / trích lục khai tử',
    exactNames: ['thu tuc dang ky khai tu', 'dang ky khai tu'],
    aliases: ['giay khai tu', 'giay chung tu', 'khai tu', 'chung tu'],
  },
  {
    procedureCode: 'TTHC-HT-09',
    procedureName: 'Thủ tục đăng ký lại kết hôn có yếu tố nước ngoài',
    documentType: 'Đăng ký lại kết hôn',
    exactNames: ['thu tuc dang ky lai ket hon co yeu to nuoc ngoai', 'dang ky lai ket hon'],
    aliases: ['lam lai giay ket hon', 'mat giay ket hon'],
  },
  {
    procedureCode: 'TTHC-CR-01',
    procedureName: 'Thủ tục đăng ký thường trú (Mẫu CT01)',
    documentType: 'Hồ sơ đăng ký thường trú (CT01)',
    exactNames: ['thu tuc dang ky thuong tru', 'dang ky thuong tru'],
    aliases: ['nhap ho khau', 'nhap khau', 'thuong tru'],
  },
  {
    procedureCode: 'TTHC-CR-03',
    procedureName: 'Thủ tục đăng ký tạm trú',
    documentType: 'Hồ sơ đăng ký tạm trú',
    exactNames: ['thu tuc dang ky tam tru', 'dang ky tam tru'],
    aliases: ['lam tam tru', 'tam tru'],
  },
  {
    procedureCode: 'TTHC-CR-06',
    procedureName: 'Thông báo lưu trú',
    documentType: 'Thông báo lưu trú',
    exactNames: ['thong bao luu tru'],
    aliases: ['khai bao luu tru', 'luu tru'],
  },
  {
    procedureCode: 'TTHC-CR-07',
    procedureName: 'Khai báo tạm vắng',
    documentType: 'Khai báo tạm vắng',
    exactNames: ['khai bao tam vang'],
    aliases: ['tam vang'],
  },
  {
    procedureCode: 'TTHC-CR-08',
    procedureName: 'Thủ tục xác nhận thông tin về cư trú (CT07)',
    documentType: 'Giấy xác nhận thông tin về cư trú (CT07)',
    exactNames: ['xac nhan thong tin ve cu tru', 'thu tuc xac nhan thong tin ve cu tru'],
    aliases: ['xac nhan cu tru', 'giay ct07', 'ct07'],
  },
  {
    procedureCode: 'TTHC-CT-02',
    procedureName: 'Thủ tục Chứng thực chữ ký trong các giấy tờ, văn bản',
    documentType: 'Văn bản chứng thực chữ ký',
    exactNames: ['chung thuc chu ky trong cac giay to van ban', 'chung thuc chu ky'],
    aliases: ['chung thuc chu ky'],
  },
  {
    procedureCode: 'TTHC-CT-01',
    procedureName: 'Thủ tục Chứng thực bản sao từ bản chính',
    documentType: 'Bản sao chứng thực',
    exactNames: ['chung thuc ban sao tu ban chinh'],
    aliases: ['chung thuc ban sao', 'sao y ban chinh', 'chung thuc', 'sao y'],
  },
  {
    procedureCode: 'TTHC-BT-01',
    procedureName:
      'Thực hiện trợ cấp xã hội và nhận chăm sóc, nuôi dưỡng, hỗ trợ kinh phí nhận chăm sóc, nuôi dưỡng hằng tháng',
    documentType: 'Hồ sơ bảo trợ xã hội',
    exactNames: ['thuc hien tro cap xa hoi'],
    aliases: ['tro cap xa hoi', 'bao tro xa hoi', 'tro cap huu tri xa hoi', 'huu tri xa hoi', 'tro cap hang thang'],
  },
  {
    procedureCode: 'TTHC-DC-01',
    procedureName: 'Đăng ký biến động quyền sử dụng đất / tài sản gắn liền với đất',
    documentType: 'Hồ sơ đăng ký biến động đất đai',
    exactNames: ['dang ky bien dong quyen su dung dat'],
    aliases: ['bien dong dat dai', 'sang ten so do'],
  },
  {
    procedureCode: 'TTHC-DC-02',
    procedureName: 'Đăng ký đất đai, tài sản gắn liền với đất, cấp GCN lần đầu',
    documentType: 'Hồ sơ cấp Giấy chứng nhận lần đầu',
    exactNames: ['cap giay chung nhan quyen su dung dat lan dau'],
    aliases: ['cap so do lan dau', 'cap gcn lan dau'],
  },
  {
    procedureCode: 'TTHC-XD-01',
    procedureName: 'Cấp giấy phép xây dựng nhà ở riêng lẻ',
    documentType: 'Hồ sơ cấp giấy phép xây dựng',
    exactNames: ['cap giay phep xay dung nha o rieng le', 'giay phep xay dung nha o rieng le'],
    aliases: ['giay phep xay dung', 'gpxd'],
  },
  {
    procedureCode: 'TTHC-XD-02',
    procedureName: 'Thông báo khởi công xây dựng',
    documentType: 'Thông báo khởi công xây dựng',
    exactNames: ['thong bao khoi cong xay dung'],
    aliases: ['thong bao khoi cong', 'mien giay phep xay dung'],
  },
];

/**
 * Replaces financial/accounting voucher "chứng từ" before accent stripping
 * so it NEVER collides with civil death "chứng tử" (TTHC-HT-13).
 */
export function sanitizeAccountingVoucherBeforeAccentStrip(raw: string): string {
  const safeDiacritic = raw.replace(/(^|[^\p{L}\p{N}])chứng\s+từ(?=$|[^\p{L}\p{N}])/giu, '$1chung_tu_tai_chinh');
  // Unaccented fallback only when financial/payment context appears nearby
  const noAccCheck = stripVietnameseAccents(safeDiacritic);
  if (
    /\bchung\s+tu\b/.test(noAccCheck) &&
    /\b(?:thanh toan|giao dich|ngan hang|ke toan|hoa don|bien lai|phieu thu|phieu chi|chuyen khoan|quy|ngan sach|tam ung|in chung tu)\b/.test(
      noAccCheck
    )
  ) {
    return safeDiacritic.replace(/(^|[^a-zA-Z0-9])chung\s+tu(?=$|[^a-zA-Z0-9])/gi, '$1chung_tu_tai_chinh');
  }
  return safeDiacritic;
}

function normalizeTokenText(textNoAccent: string): string {
  return textNoAccent
    .replace(/[^a-z0-9_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasWordBoundaryPhrase(qNoAccent: string, phraseNoAccent: string): boolean {
  const normText = normalizeTokenText(qNoAccent);
  const normPhrase = normalizeTokenText(phraseNoAccent);
  if (!normText || !normPhrase) return false;
  return ` ${normText} `.includes(` ${normPhrase} `);
}

interface MatchedSpanCandidate {
  procedureCode: string;
  procedureName: string;
  documentType: string;
  matchKind: 'EXACT_NAME' | 'APPROVED_ALIAS';
  start: number;
  end: number;
  length: number;
}

function findTokenSpans(
  paddedText: string,
  phraseTokens: string,
  meta: Omit<MatchedSpanCandidate, 'start' | 'end' | 'length'>
): MatchedSpanCandidate[] {
  if (!phraseTokens) return [];
  const needle = ` ${phraseTokens} `;
  const hits: MatchedSpanCandidate[] = [];
  let idx = 0;
  while (idx < paddedText.length) {
    const found = paddedText.indexOf(needle, idx);
    if (found === -1) break;
    const start = found;
    const end = found + phraseTokens.length;
    hits.push({
      ...meta,
      start,
      end,
      length: phraseTokens.length,
    });
    idx = found + Math.max(1, phraseTokens.length);
  }
  return hits;
}

function stripNegatedCorrectionPrefix(qNoAccent: string): string {
  // Handle standalone or prefixed phrases like "Cho mình hỏi không phải khai sinh, mình hỏi kết hôn"
  return qNoAccent
    .replace(
      /(?:^|[.!?,;\s])(?:khong\s+phai|khong\s+hoi|bo\s+qua|khong\s+lam)\s+(?:thu\s+tuc\s+)?[a-z0-9\s]{2,55}(?=[.,;!?]+\s*|\s+\b(?:minh|toi|em|cho|muon|hoi|can|xin|xem)\b)/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function stripNonDocumentPhrases(qNoAccent: string, matchedProcedureName?: string | null): string {
  let masked = qNoAccent
    // Idiomatic action verbs ("nộp hồ sơ ở đâu", "tiếp nhận hồ sơ mất bao lâu") ask LOCATION/TIME, not DOCUMENTS
    .replace(/\b(nop|tiep nhan|giai quyet|lam)\s+ho\s+so\b/g, '$1')
    .replace(/\b(?:trong\s+)?ho\s+so\s+(?:de\s+|o\s+dau|mat\s+bao\s+lau)\b/g, ' ')
    // Pricing unit phrases ("tính theo từng bản hay cả hồ sơ?") refine FEE, not DOCUMENTS
    .replace(/\b(?:tinh\s+theo\s+)?(?:ca\s+ho\s+so|tung\s+ban(?:\s+hay\s+ca\s+ho\s+so)?)\b/g, ' ')
    // Generic object phrases ("chứng thực giấy tờ làm ở đâu?") ask LOCATION/TIME/FEE, not DOCUMENTS
    .replace(/\b(chung\s+thuc|cong\s+chung|sao\s+y)\s+giay\s+to\b(?=\s*(?:lam|nop|o\s+dau|mat|phi|bao\s+lau|the\s+nao))/g, '$1 ');

  if (matchedProcedureName) {
    const procTokens = normalizeTokenText(stripVietnameseAccents(matchedProcedureName));
    // If the procedure's canonical name itself contains "giay to" or "ho so", mask out those noun phrases
    // from the matched name span so a TIME/LOCATION question doesn't falsely add DOCUMENTS.
    if (/\b(?:giay to|ho so)\b/.test(procTokens) && procTokens.length >= 12) {
      const normalizedQuery = normalizeTokenText(masked);
      if (normalizedQuery.includes(procTokens)) {
        const cleanedProc = procTokens.replace(/\b(?:giay to|ho so)\b/g, ' ');
        return normalizeTokenText(normalizedQuery.replace(procTokens, cleanedProc))
          .replace(/\b(nop|tiep nhan|giai quyet|lam)\s+ho\s+so\b/g, '$1');
      }
    }
  }
  return masked.replace(/\s+/g, ' ').trim();
}

export function parseRequestedFactsInOrder(
  qNoAccent: string,
  matchedProcedureName?: string | null
): VerifiedFactFieldKey[] {
  const qFeeCheck = qNoAccent.replace(/\bmai\s+tang\s+phi\b/g, ' ');
  const qDocsCheck = stripNonDocumentPhrases(qNoAccent, matchedProcedureName);
  const candidates: Array<{ field: VerifiedFactFieldKey; index: number }> = [];

  const patterns: Array<{ field: VerifiedFactFieldKey; re: RegExp }> = [
    {
      field: 'FEE',
      re: /(le phi|chi phi|mat phi|co mat phi|mien phi khong|mat tien|ton bao nhieu|bao nhieu tien|het bao nhieu|con phi|\bphi\b)/,
    },
    {
      field: 'TIME',
      re: /(bao lau|may ngay|may gio|may tieng|may tuan|bao nhieu ngay|bao nhieu gio|bao nhieu tieng|bao nhieu phut|trong may ngay|thoi han|thoi gian|khi nao co|mat may ngay|bao gio co ket qua|tra ket qua)/,
    },
    {
      field: 'LOCATION',
      re: /(nop o dau|lam o dau|noi nop|noi tiep nhan|dia chi|cho nao|quay nao|co quan nao|den dau|nop tai dau|\bo dau\b)/,
    },
    {
      field: 'DOCUMENTS',
      re: /(giay to|ho so|can gi|chuan bi (?:nhung )?gi|mang theo|can mang (?:nhung )?gi|\bmang gi\b|thanh phan|can nhung gi|can nop gi)/,
    },
  ];

  for (const { field, re } of patterns) {
    const source = field === 'FEE' ? qFeeCheck : field === 'DOCUMENTS' ? qDocsCheck : qNoAccent;
    const m = re.exec(source);
    if (m) {
      candidates.push({ field, index: m.index });
    }
  }

  candidates.sort((a, b) => a.index - b.index);
  return candidates.map((c) => c.field);
}

function detectExplicitProcedure(qForMatch: string): ExplicitProcedureMatch {
  const normText = normalizeTokenText(qForMatch);
  if (!normText) {
    return { matchKind: 'NONE', primary: null, matchedCodes: [] };
  }
  const paddedText = ` ${normText} `;
  const candidates: MatchedSpanCandidate[] = [];

  // 1. Collect all exact matches across the 40 TTHC catalog (full canonical name, stripped prefix variants, and procedureCode)
  for (const proc of Object.values(PUBLIC_CATALOG_FACTS)) {
    const fullTokens = normalizeTokenText(stripVietnameseAccents(proc.procedureName));
    const strippedBrackets = normalizeTokenText(
      stripVietnameseAccents(proc.procedureName.replace(/^\[[^\]]+\]\s*/g, ''))
    );
    const strippedThuTuc = strippedBrackets.replace(/^thu tuc\s+/, '').trim();
    const aliasRule = APPROVED_PROCEDURE_ALIAS_RULES.find((r) => r.procedureCode === proc.procedureCode);
    const meta = {
      procedureCode: proc.procedureCode,
      procedureName: proc.procedureName,
      documentType: aliasRule?.documentType || proc.procedureName,
      matchKind: 'EXACT_NAME' as const,
    };

    const exactVariants = Array.from(
      new Set([fullTokens, strippedBrackets, strippedThuTuc, proc.procedureCode.toLowerCase()].filter((v) => v.length >= 6))
    );
    for (const variant of exactVariants) {
      candidates.push(...findTokenSpans(paddedText, variant, meta));
    }
  }

  // 2. Collect curated exactNames and approved aliases
  for (const rule of APPROVED_PROCEDURE_ALIAS_RULES) {
    for (const phrase of rule.exactNames) {
      const tokens = normalizeTokenText(phrase);
      candidates.push(
        ...findTokenSpans(paddedText, tokens, {
          procedureCode: rule.procedureCode,
          procedureName: rule.procedureName,
          documentType: rule.documentType,
          matchKind: 'EXACT_NAME',
        })
      );
    }
    for (const phrase of rule.aliases) {
      const tokens = normalizeTokenText(phrase);
      candidates.push(
        ...findTokenSpans(paddedText, tokens, {
          procedureCode: rule.procedureCode,
          procedureName: rule.procedureName,
          documentType: rule.documentType,
          matchKind: 'APPROVED_ALIAS',
        })
      );
    }
  }

  if (candidates.length === 0) {
    return { matchKind: 'NONE', primary: null, matchedCodes: [] };
  }

  // 3. General span subsumption: sort longest span first (exact names win ties),
  // keep disjoint or distinct-position spans, drop shorter embedded matches inside an enclosing match.
  candidates.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    if (a.matchKind !== b.matchKind) return a.matchKind === 'EXACT_NAME' ? -1 : 1;
    return a.start - b.start;
  });

  const kept: MatchedSpanCandidate[] = [];
  for (const cand of candidates) {
    const subsumed = kept.some((existing) => existing.start <= cand.start && cand.end <= existing.end);
    if (!subsumed) {
      kept.push(cand);
    }
  }

  // Deduplicate codes preserving appearance order
  kept.sort((a, b) => a.start - b.start);
  const distinctCodes = Array.from(new Set(kept.map((k) => k.procedureCode)));

  if (distinctCodes.length > 1) {
    return {
      matchKind: 'AMBIGUOUS',
      primary: null,
      matchedCodes: distinctCodes,
    };
  }

  const winner = kept[0];
  return {
    matchKind: winner.matchKind,
    primary: {
      procedureCode: winner.procedureCode,
      procedureName: winner.procedureName,
      documentType: winner.documentType,
    },
    matchedCodes: [winner.procedureCode],
  };
}

function detectAction(qNoAccent: string, isLostDoc: boolean): ChatIntentAction {
  if (isLostDoc) {
    if (/(dang ky lai|lam lai)/.test(qNoAccent)) return 'RE_REGISTER';
    return 'COPY_EXTRACT';
  }
  if (/(dang ky lai|lam lai)/.test(qNoAccent)) {
    return 'RE_REGISTER';
  }
  if (/(xin ban sao|cap ban sao|\bban sao\b|trich luc)/.test(qNoAccent) && !/chung thuc ban sao/.test(qNoAccent)) {
    return 'COPY_EXTRACT';
  }
  if (/(chung thuc chu ky)/.test(qNoAccent)) {
    return 'CERTIFY_SIGNATURE';
  }
  if (/(chung thuc|sao y)/.test(qNoAccent)) {
    return 'CERTIFY_COPY';
  }
  if (/(cai chinh|thay doi|bo sung ho tich|doi ten)/.test(qNoAccent)) {
    return 'CHANGE_OR_CORRECT';
  }
  if (/(tam tru|thuong tru|luu tru|ct07|ct01|cu tru)/.test(qNoAccent)) {
    return 'RESIDENCY_CHECK';
  }
  if (/(tro cap|bao tro|huu tri xa hoi)/.test(qNoAccent)) {
    return 'SOCIAL_ALLOWANCE';
  }
  if (/(dat dai|so do|giay phep xay dung|khoi cong)/.test(qNoAccent)) {
    return 'LAND_BUILD';
  }
  if (/(dang ky|lam giay|khai sinh|ket hon|khai tu)/.test(qNoAccent)) {
    return 'REGISTER_FIRST_TIME';
  }
  return 'GENERAL_INQUIRY';
}

export function isExplicitCorrectionInput(qNoAccent: string): boolean {
  return (
    /^(?:khong(?:\s+phai)?|nham|sua\s+lai)\b/.test(qNoAccent) ||
    /\b(?:khong\s+phai\s+khai\s+sinh|khong\s+phai\s+thu\s+tuc|minh\s+hoi\s+(?:phi\s+)?ban\s+sao\s+thoi|toi\s+xin\s+ban\s+sao|minh\s+xin\s+ban\s+sao)\b/.test(
      qNoAccent
    )
  );
}

export function isPersonSwitchInput(qNoAccent: string): boolean {
  return /\b(?:cho\s+em\s+be\s+khac|cho\s+be\s+khac|cho\s+con\s+khac|cho\s+dua\s+khac|be\s+thu\s+(?:hai|2|ba|3)|truong\s+hop\s+khac|mot\s+truong\s+hop\s+khac)\b/.test(
    qNoAccent
  );
}

function isInternalStatsQueryText(qNoAccent: string): boolean {
  return /(bao nhieu\s+(?:phan anh|ho so|don|vu viec|nguoi dan)[^?!.]*(?:chua xu ly|ton dong|cho xu ly|dang xu ly|da xu ly|trong thang|trong tuan|thang nay|hien tai)|thong ke\s+(?:noi bo|ho so|phan anh|ton dong)|danh sach\s+(?:phan anh|ho so\s+nguoi dan)|so lieu\s+noi bo)/.test(
    qNoAccent
  );
}

function isProxyRequestText(qNoAccent: string): boolean {
  return /\b(?:lam\s+thay|di\s+thay|dang\s+ky\s+thay|nop\s+thay|(?:lam|di|xin|dang\s+ky|nop|nhan)\s+ho(?!\s+so\b)|nho\s+nguoi\s+than|uy\s+quyen|thay\s+cho\s+(?:ba|ong|bo|me|cha|vo|chong|con)|ho\s+(?:me|bo|cha|ong|ba|nguoi\s+than)\b)/.test(
    qNoAccent
  );
}

function isRemoteRequestText(qNoAccent: string): boolean {
  return (
    /\b(?:o xa|lam an xa|dang o xa|o tinh khac|khac tinh|khong ve duoc|khong co mat|nop online|online duoc khong|nop truc tuyen|qua buu dien|buu chinh|dich vu buu chinh)\b/.test(
      qNoAccent
    ) && !/^(?:dang ky ket hon|ket hon)\b.*khac tinh/.test(qNoAccent)
  );
}

export function parseChatIntent(rawInput: string): ParsedChatIntent {
  const raw = rawInput.trim();
  const safeText = sanitizeAccountingVoucherBeforeAccentStrip(
    raw.replace(/(^|\s)sổ\s+đó(?=$|\s|[?!.,;:])/gi, '$1sổ ấy')
  );
  const qNoAccent = stripVietnameseAccents(safeText);
  const qForMatch = stripNegatedCorrectionPrefix(qNoAccent);

  const isExplicitCorrection = isExplicitCorrectionInput(qNoAccent);
  const isPersonSwitch = isPersonSwitchInput(qNoAccent);
  const isLostDocumentQuery = isLostDocumentQueryText(qNoAccent);
  const isInternalStatsQuery = isInternalStatsQueryText(qNoAccent);
  const isProxyRequest = isProxyRequestText(qNoAccent);
  const isRemoteRequest = isRemoteRequestText(qNoAccent);
  const action = detectAction(qForMatch, isLostDocumentQuery);

  const explicitProcedure = detectExplicitProcedure(qForMatch);
  const requestedFacts = parseRequestedFactsInOrder(qNoAccent, explicitProcedure.primary?.procedureName);
  let primaryFact: ChatRequestedFact = requestedFacts[0] || null;
  if (!primaryFact) {
    if (/(can cu|luat nao|nghi dinh|thong tu|quyet dinh)/.test(qNoAccent)) {
      primaryFact = 'LEGAL_BASIS';
    } else if (/(dieu kien|doi tuong|ai duoc|co duoc khong|can lam lai khong)/.test(qNoAccent)) {
      primaryFact = 'ELIGIBILITY';
    }
  }
  const hasForeignElement = /\b(?:nuoc ngoai|ngoai quoc|viet kieu|song o nuoc ngoai|nguoi nuoc ngoai|co yeu to nuoc ngoai)\b/.test(
    qNoAccent
  );
  const isMultiProcedureQuery =
    explicitProcedure.matchedCodes.length > 1 ||
    /\b(?:cung luc|vua\s+lam.*vua\s+lam|ca\s+hai\s+thu\s+tuc|lien\s+thong.*va)\b/.test(qNoAccent);
  const hasNegationOrConflict =
    isExplicitCorrection ||
    /\b(?:mau thuan|khac nhau|khong dung|nhung lai|tuy nhien)\b/.test(qNoAccent);

  const daysMatch = qNoAccent.match(/(\d+)\s*ngay\b/);
  const conditions: ParsedChatConditions = {
    ...(/(dung han|trong 60 ngay|duoi 60 ngay)/.test(qNoAccent) ? { timely60d: true } : {}),
    ...(/(qua han|tre han|cham han|qua 60 ngay)/.test(qNoAccent) ? { overdue: true } : {}),
    ...(/(tung ban|moi ban|ca ho so|tinh theo ban|theo ban sao)/.test(qNoAccent)
      ? { perCopyVsWholeDossier: true }
      : {}),
    ...(daysMatch ? { residencyDays: Number(daysMatch[1]) } : {}),
    ...(hasForeignElement ? { hasForeignElement: true } : {}),
  };

  const isHowToIntent =
    requestedFacts.length === 0 &&
    !isLostDocumentQuery &&
    !isInternalStatsQuery &&
    !isExplicitCorrection &&
    primaryFact !== 'LEGAL_BASIS' &&
    primaryFact !== 'ELIGIBILITY' &&
    (/^(?:(?:da|vang|vay|the|gio|bay gio|con)\s+)?(?:toi|minh|em|chau|anh|chi)\s+(?:muon\s+|can\s+|dinh\s+|sap\s+|dang\s+|di\s+)?(?:lam|dang ky|xin|nop|thuc hien|khai bao|chung thuc|sao y|cap|xac nhan)\b/.test(
      qNoAccent
    ) ||
      /\b(?:cach lam|lam sao|lam the nao|thuc hien the nao|nhu the nao|huong dan|quy trinh|trinh tu|cac buoc)\b/.test(
        qNoAccent
      ));

  const hasAnyCondition = Object.values(conditions).some((v) => v !== undefined);
  const isConditionOnlyFollowUp =
    hasAnyCondition &&
    !isHowToIntent &&
    !isLostDocumentQuery &&
    !isInternalStatsQuery &&
    requestedFacts.length === 0 &&
    explicitProcedure.matchKind === 'NONE';

  const turnIntent: ChatTurnIntent = isInternalStatsQuery
    ? 'INTERNAL_STATS'
    : isLostDocumentQuery
      ? 'SCENARIO_GUIDANCE'
      : isProxyRequest || isRemoteRequest
        ? 'PROXY_OR_REMOTE'
        : requestedFacts.length > 0 || primaryFact === 'LEGAL_BASIS' || primaryFact === 'ELIGIBILITY'
          ? 'FACT_QUERY'
          : isConditionOnlyFollowUp
            ? 'CONDITION_REFINEMENT'
            : isHowToIntent
              ? 'HOW_TO'
              : 'GENERAL';

  return {
    raw,
    qNoAccent,
    action,
    turnIntent,
    explicitProcedure,
    requestedFacts,
    primaryFact,
    isExplicitCorrection,
    isPersonSwitch,
    isLostDocumentQuery,
    isHowToIntent,
    isProxyRequest,
    isRemoteRequest,
    isInternalStatsQuery,
    isConditionOnlyFollowUp,
    isMultiProcedureQuery,
    hasNegationOrConflict,
    conditions,
  };
}
