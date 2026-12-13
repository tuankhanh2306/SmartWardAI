/**
 * Shared In-Screen Multi-Turn Context Frame (M2-01) for Web & Mobile.
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Context lives ONLY in the open chat screen memory and resets on new chat or topic switch.
 */

export type ChatContextGoal =
  | 'PROCEDURE_INFO'
  | 'LOST_DOCUMENT'
  | 'RE_REGISTER'
  | 'COPY_EXTRACT'
  | 'FEE_TIME_CHECK'
  | 'CLARIFYING'
  | null;

export type ChatRequestedFact =
  | 'FEE'
  | 'TIME'
  | 'DOCUMENTS'
  | 'LOCATION'
  | 'LEGAL_BASIS'
  | 'ELIGIBILITY'
  | 'OVERVIEW'
  | null;

export type ChatPendingQuestion =
  | 'REGISTRATION_YEAR'
  | 'LOST_PAPER_KIND'
  | 'CIVIL_REGISTRY_BOOK_STATUS'
  | 'WHICH_PROCEDURE'
  | 'CLARIFY_DOCUMENT'
  | null;

export type LostPaperKind = 'ORIGINAL' | 'COPY' | 'BIRTH_CERTIFICATE' | 'UNKNOWN';

export interface DocumentInFocus {
  procedureCode: string | null;
  procedureName: string | null;
  documentType: string | null;
}

export interface ConfirmedContextFacts {
  registrationYear?: number;
  birthYear?: number;
  lostPaperKind?: LostPaperKind;
  hasCivilRegistryBook?: boolean | 'UNKNOWN';
}

export interface ChatContextFrame {
  goal: ChatContextGoal;
  documentInFocus: DocumentInFocus | null;
  requestedFact: ChatRequestedFact;
  confirmedFacts: ConfirmedContextFacts;
  pendingQuestion: ChatPendingQuestion;
  turnCount: number;
}

export interface LocalClarificationPrompt {
  answer: string;
  pendingQuestion: ChatPendingQuestion;
  suggestions: string[];
}

export type ContextResetReason =
  | 'NEW_TOPIC'
  | 'OUT_OF_SCOPE'
  | 'SMALL_TALK'
  | 'EXPLICIT_RESET';

export type PostDecisionSectionId = 2 | 3 | 4 | 5 | null;

export interface ContextTurnResolution {
  nextFrame: ChatContextFrame;
  outboundQuery: string;
  /** @deprecated Kept equal to outboundQuery; outbound RAG queries are never rewritten. */
  effectiveQuery: string;
  topicSwitched: boolean;
  contextResetReason?: ContextResetReason;
  localClarification?: LocalClarificationPrompt;
  justConfirmedRegistrationYear?: number;
}

export interface BotReplyContextSignal {
  answer?: string;
  resolvedProcedureCode?: string | null;
  citations?: Array<{
    procedureCode?: string | null;
    procedureName?: string | null;
  }>;
  abstained?: boolean;
  needsClarification?: boolean;
  abstentionReason?: string | null;
  pendingQuestion?: ChatPendingQuestion;
  display?: {
    rawDecision?: string;
    showProcedureMenu?: boolean;
  };
}

export interface PostDecisionPresentation {
  displayTextOverride?: string;
  overrideSuggestions?: string[];
  pendingQuestionSignal?: ChatPendingQuestion;
  preferredSectionId: PostDecisionSectionId;
}

const DEFAULT_PROCEDURE_CHIPS = [
  'Đăng ký khai sinh',
  'Đăng ký kết hôn',
  'Đăng ký thường trú (CT01)',
  'Chứng thực sao y bản sao',
];

export function stripVietnameseAccents(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function createEmptyChatContextFrame(): ChatContextFrame {
  return {
    goal: null,
    documentInFocus: null,
    requestedFact: null,
    confirmedFacts: {},
    pendingQuestion: null,
    turnCount: 0,
  };
}

export function resetChatContextFrame(): ChatContextFrame {
  return createEmptyChatContextFrame();
}

const DOCUMENT_RULES: Array<{
  keywords: string[];
  doc: DocumentInFocus;
}> = [
  {
    keywords: ['trich luc ho tich', 'ban sao trich luc', 'ban sao khai sinh', 'ban sao giay khai sinh', 'cap ban sao'],
    doc: {
      procedureCode: 'TTHC-HT-04',
      procedureName: 'Thủ tục cấp bản sao trích lục hộ tịch',
      documentType: 'Bản sao trích lục hộ tịch',
    },
  },
  {
    keywords: ['dang ky lai khai sinh', 'lam lai khai sinh'],
    doc: {
      procedureCode: 'TTHC-HT-01',
      procedureName: 'Thủ tục đăng ký khai sinh',
      documentType: 'Giấy khai sinh',
    },
  },
  {
    keywords: ['khai sinh', 'khai sanh', 'giay chung sinh', 'chung sinh'],
    doc: {
      procedureCode: 'TTHC-HT-01',
      procedureName: 'Thủ tục đăng ký khai sinh',
      documentType: 'Giấy khai sinh',
    },
  },
  {
    keywords: ['ket hon', 'hon thu', 'gia thu'],
    doc: {
      procedureCode: 'TTHC-HT-02',
      procedureName: 'Thủ tục đăng ký kết hôn',
      documentType: 'Giấy chứng nhận kết hôn',
    },
  },
  {
    keywords: ['doc than', 'tinh trang hon nhan'],
    doc: {
      procedureCode: 'TTHC-HT-11',
      procedureName: 'Thủ tục cấp Giấy xác nhận tình trạng hôn nhân',
      documentType: 'Giấy xác nhận tình trạng hôn nhân',
    },
  },
  {
    keywords: ['khai tu', 'chung tu', 'bao tu'],
    doc: {
      procedureCode: 'TTHC-HT-13',
      procedureName: 'Thủ tục đăng ký khai tử',
      documentType: 'Giấy chứng tử / trích lục khai tử',
    },
  },
  {
    keywords: ['thuong tru', 'ct01', 'nhap khau', 'ho khau'],
    doc: {
      procedureCode: 'TTHC-CR-01',
      procedureName: 'Thủ tục đăng ký thường trú (Mẫu CT01)',
      documentType: 'Hồ sơ đăng ký thường trú (CT01)',
    },
  },
  {
    keywords: ['tam tru'],
    doc: {
      procedureCode: 'TTHC-CR-03',
      procedureName: 'Thủ tục đăng ký tạm trú',
      documentType: 'Hồ sơ đăng ký tạm trú',
    },
  },
  {
    keywords: ['ct07', 'xac nhan cu tru', 'thong tin ve cu tru'],
    doc: {
      procedureCode: 'TTHC-CR-08',
      procedureName: 'Thủ tục xác nhận thông tin về cư trú (CT07)',
      documentType: 'Giấy xác nhận thông tin về cư trú (CT07)',
    },
  },
  {
    keywords: ['tam vang', 'luu tru'],
    doc: {
      procedureCode: 'TTHC-CR-04',
      procedureName: 'Thủ tục khai báo tạm vắng / thông báo lưu trú',
      documentType: 'Khai báo tạm vắng / lưu trú',
    },
  },
  {
    keywords: ['chung thuc chu ky'],
    doc: {
      procedureCode: 'TTHC-CT-02',
      procedureName: 'Thủ tục chứng thực chữ ký',
      documentType: 'Văn bản chứng thực chữ ký',
    },
  },
  {
    keywords: ['chung thuc', 'sao y', 'chung giay'],
    doc: {
      procedureCode: 'TTHC-CT-01',
      procedureName: 'Thủ tục chứng thực bản sao từ bản chính',
      documentType: 'Bản sao chứng thực',
    },
  },
  {
    keywords: ['bao tro xa hoi', 'tro cap xa hoi', 'huu tri xa hoi', 'nguoi cao tuoi', 'mai tang phi', 'tien gia'],
    doc: {
      procedureCode: 'TTHC-BT-01',
      procedureName: 'Thủ tục trợ cấp xã hội hằng tháng',
      documentType: 'Hồ sơ bảo trợ xã hội',
    },
  },
  {
    keywords: ['dat dai', 'bien dong dat', 'so do', 'giay chung nhan quyen su dung dat'],
    doc: {
      procedureCode: 'TTHC-DC-01',
      procedureName: 'Thủ tục đất đai cấp xã',
      documentType: 'Hồ sơ đất đai',
    },
  },
];

export function mapProcedureCodeToDocument(procedureCode?: string | null, procedureName?: string | null): DocumentInFocus | null {
  if (!procedureCode) return null;
  const code = procedureCode.trim().toUpperCase();
  const matched = DOCUMENT_RULES.find((r) => r.doc.procedureCode === code);
  if (matched) {
    return {
      procedureCode: code,
      procedureName: procedureName && procedureName.trim() ? procedureName.trim() : matched.doc.procedureName,
      documentType: matched.doc.documentType,
    };
  }
  return {
    procedureCode: code,
    procedureName: procedureName && procedureName.trim() ? procedureName.trim() : code,
    documentType: procedureName && procedureName.trim() ? procedureName.trim() : code,
  };
}

export function detectDocumentMention(text: string): DocumentInFocus | null {
  const qNoAccent = stripVietnameseAccents(text.trim());
  if (!qNoAccent) return null;
  for (const rule of DOCUMENT_RULES) {
    if (rule.keywords.some((kw) => qNoAccent.includes(kw))) {
      return { ...rule.doc };
    }
  }
  return null;
}

export function detectRequestedFact(text: string): ChatRequestedFact {
  const qNoAccent = stripVietnameseAccents(text.trim());
  if (!qNoAccent) return null;
  if (/(le phi|chi phi|mat phi|mat tien|bao nhieu tien|het bao nhieu|con phi|\bphi\b)/.test(qNoAccent)) {
    return 'FEE';
  }
  if (/(bao lau|may ngay|thoi han|thoi gian|khi nao co|mat may ngay)/.test(qNoAccent)) {
    return 'TIME';
  }
  if (/(giay to|ho so|can gi|chuan bi gi|mang theo|thanh phan|can nhung gi)/.test(qNoAccent)) {
    return 'DOCUMENTS';
  }
  if (/(nop o dau|lam o dau|noi nop|noi tiep nhan|dia chi|cho nao|quay nao)/.test(qNoAccent)) {
    return 'LOCATION';
  }
  if (/(can cu|luat nao|nghi dinh|thong tu|quyet dinh)/.test(qNoAccent)) {
    return 'LEGAL_BASIS';
  }
  if (/(dieu kien|doi tuong|ai duoc|co duoc khong|can lam lai khong)/.test(qNoAccent)) {
    return 'ELIGIBILITY';
  }
  return null;
}

function detectLostPaperKind(qNoAccent: string): LostPaperKind | undefined {
  if (qNoAccent.includes('giay chung sinh') || qNoAccent.includes('chung sinh')) {
    return 'BIRTH_CERTIFICATE';
  }
  if (qNoAccent.includes('ban chinh')) {
    return 'ORIGINAL';
  }
  if (qNoAccent.includes('ban sao')) {
    return 'COPY';
  }
  return undefined;
}

function detectGoal(qNoAccent: string, requestedFact: ChatRequestedFact): ChatContextGoal {
  if (/(mat |bi mat|that lac)/.test(qNoAccent)) {
    return 'LOST_DOCUMENT';
  }
  if (/(dang ky lai|lam lai)/.test(qNoAccent)) {
    return 'RE_REGISTER';
  }
  if (/(trich luc|cap ban sao|xin ban sao)/.test(qNoAccent)) {
    return 'COPY_EXTRACT';
  }
  if (requestedFact === 'FEE' || requestedFact === 'TIME') {
    return 'FEE_TIME_CHECK';
  }
  return 'PROCEDURE_INFO';
}

function isOutOfScopeOrWeatherReset(rawInput: string, docMention: DocumentInFocus | null): boolean {
  if (docMention) return false;
  const qNoAccent = stripVietnameseAccents(rawInput.trim());
  if (!qNoAccent) return false;

  const wardOrIncident = [
    'ubnd', 'uy ban', 'mot cua', 'tru so', 'lam viec', 'tiep dan',
    'mo cua', 'dong cua', 'gio lam', 'so dien thoai', 'hotline',
    'ngap duong', 'ngap nuoc', 'hu duong', 'sat lo', 'cay nga', 'bao su co',
  ];
  const isWardOrIncident = wardOrIncident.some((t) => qNoAccent.includes(t));
  if (isWardOrIncident) {
    return true;
  }

  const weatherPatterns = [
    'thoi tiet', 'du bao thoi tiet', 'nhiet do', 'troi hom nay',
    'co mua khong', 'co nang khong', 'mua khong', 'nang khong',
  ];
  if (weatherPatterns.some((p) => qNoAccent.includes(p))) {
    return true;
  }

  const outOfScopeKeywords = [
    'ho chieu', 'passport', 'visa', 'bang lai', 'giay phep lai xe', 'gplx',
    'thue thu nhap ca nhan', 'hoan thue', 'bhxh', 'bao hiem xa hoi',
    'ly lich tu phap', 'bien so xe', 'can cuoc cong dan', 'gia vang',
    'chung khoan', 'bitcoin', 'crypto', 'xo so', 'thanh lap cong ty',
  ];
  return outOfScopeKeywords.some((k) => qNoAccent.includes(k));
}

function isSmallTalkOrCatalogReset(rawInput: string, docMention: DocumentInFocus | null): boolean {
  if (docMention) return false;
  const qNoAccent = stripVietnameseAccents(rawInput.trim()).replace(/[!?.,;:]+$/, '').trim();
  if (!qNoAccent) return false;

  const exactResetSet = new Set([
    'hi', 'hello', 'hey', 'alo', 'chao', 'xin chao', 'kinh chao', 'chao ban', 'chao bot',
    'cam on', 'cam on ban', 'thanks', 'thank you', 'ok', 'oke', 'tam biet', 'bye',
    'neu 40 thu tuc', '40 thu tuc', 'danh sach thu tuc', 'danh muc thu tuc',
  ]);
  if (exactResetSet.has(qNoAccent)) return true;

  if (/^(xin chao|chao |cam on|tam biet|neu 40|danh sach thu tuc)/.test(qNoAccent)) {
    return true;
  }
  return false;
}

function parseExplicitBirthYear(qNoAccent: string): number | undefined {
  const m = qNoAccent.match(/(?:toi|minh|em|chau|be|con|me|ba|ong|cha)?\s*\bsinh\s*(?:nam\s*)?((?:19|20)\d{2})\b/);
  if (m) return Number(m[1]);
  const m2 = qNoAccent.match(/\bnam\s+sinh\s*[:=]?\s*((?:19|20)\d{2})\b/);
  return m2 ? Number(m2[1]) : undefined;
}

function parseExplicitRegistrationYear(qNoAccent: string): number | undefined {
  const m = qNoAccent.match(/\bdang\s*ky\s*(?:vao\s*)?(?:nam\s*)?((?:19|20)\d{2})\b/);
  return m ? Number(m[1]) : undefined;
}

function parseBareYear(qNoAccent: string): number | undefined {
  const m = qNoAccent.match(/^(?:khoang\s+|tam\s+|vao\s+)?(?:nam\s+)?((?:19|20)\d{2})[.?!\s]*$/);
  return m ? Number(m[1]) : undefined;
}

function isSameDocument(a: DocumentInFocus | null, b: DocumentInFocus | null): boolean {
  if (!a || !b) return false;
  if (a.procedureCode && b.procedureCode) {
    return a.procedureCode === b.procedureCode;
  }
  return (a.procedureName || '').toLowerCase() === (b.procedureName || '').toLowerCase();
}

function mapRequestedFactToSectionId(fact: ChatRequestedFact): PostDecisionSectionId {
  switch (fact) {
    case 'DOCUMENTS':
      return 2;
    case 'FEE':
    case 'TIME':
      return 3;
    case 'LOCATION':
      return 4;
    case 'LEGAL_BASIS':
      return 5;
    default:
      return null;
  }
}

export function advanceContextOnUserInput(
  currentFrame: ChatContextFrame,
  rawInput: string
): ContextTurnResolution {
  const raw = rawInput.trim();
  const qNoAccent = stripVietnameseAccents(raw);
  const mentionedDoc = detectDocumentMention(raw);
  const requestedFact = detectRequestedFact(raw);

  // 1. Out-of-scope, weather, small-talk, ward schedule, incident -> reset context cleanly
  if (isOutOfScopeOrWeatherReset(raw, mentionedDoc) || isSmallTalkOrCatalogReset(raw, mentionedDoc)) {
    const reason: ContextResetReason = isSmallTalkOrCatalogReset(raw, mentionedDoc)
      ? 'SMALL_TALK'
      : 'OUT_OF_SCOPE';
    return {
      nextFrame: createEmptyChatContextFrame(),
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: Boolean(currentFrame.documentInFocus || currentFrame.pendingQuestion || currentFrame.turnCount > 0),
      contextResetReason: reason,
    };
  }

  // 2. Explicit birth year ("tôi sinh năm 2010") — NEVER treat as registrationYear
  const birthYear = parseExplicitBirthYear(qNoAccent);
  const explicitRegYear = parseExplicitRegistrationYear(qNoAccent);
  const bareYear = parseBareYear(qNoAccent);

  if (birthYear !== undefined && explicitRegYear === undefined) {
    const nextConfirmed: ConfirmedContextFacts = {
      ...currentFrame.confirmedFacts,
      birthYear,
    };
    if (currentFrame.pendingQuestion === 'REGISTRATION_YEAR') {
      const nextFrame: ChatContextFrame = {
        ...currentFrame,
        documentInFocus: mentionedDoc || currentFrame.documentInFocus,
        confirmedFacts: nextConfirmed,
        pendingQuestion: 'REGISTRATION_YEAR',
        turnCount: currentFrame.turnCount + 1,
      };
      return {
        nextFrame,
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
        localClarification: {
          answer: `Mình ghi nhận năm sinh ${birthYear} (không phải năm đăng ký giấy tờ). Cho mình hỏi giấy tờ này được đăng ký vào năm nào ạ?`,
          pendingQuestion: 'REGISTRATION_YEAR',
          suggestions: ['Trước năm 2016', 'Từ năm 2016 trở lại đây', 'Không nhớ rõ năm đăng ký'],
        },
      };
    }

    if (!mentionedDoc && !currentFrame.documentInFocus) {
      const nextFrame: ChatContextFrame = {
        ...createEmptyChatContextFrame(),
        goal: 'CLARIFYING',
        confirmedFacts: { birthYear },
        pendingQuestion: 'WHICH_PROCEDURE',
        turnCount: currentFrame.turnCount + 1,
      };
      return {
        nextFrame,
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
        localClarification: {
          answer: `Mình ghi nhận năm sinh ${birthYear}. Bạn đang muốn hỏi thủ tục hành chính nào tại UBND xã/phường ạ?`,
          pendingQuestion: 'WHICH_PROCEDURE',
          suggestions: DEFAULT_PROCEDURE_CHIPS,
        },
      };
    }
  }

  // 3. Bare year ("2010" / "năm 2010")
  if (bareYear !== undefined && !mentionedDoc) {
    if (currentFrame.pendingQuestion === 'REGISTRATION_YEAR') {
      const nextConfirmed: ConfirmedContextFacts = {
        ...currentFrame.confirmedFacts,
        registrationYear: bareYear,
      };
      const nextFrame: ChatContextFrame = {
        ...currentFrame,
        confirmedFacts: nextConfirmed,
        pendingQuestion: null,
        turnCount: currentFrame.turnCount + 1,
      };
      return {
        nextFrame,
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
        justConfirmedRegistrationYear: bareYear,
      };
    }

    const nextFrame: ChatContextFrame = {
      ...currentFrame,
      goal: 'CLARIFYING',
      pendingQuestion: 'WHICH_PROCEDURE',
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: false,
      localClarification: {
        answer: `Bạn muốn hỏi thủ tục hoặc sự kiện nào gắn với mốc năm ${bareYear} (ví dụ năm sinh hay năm đăng ký giấy tờ) ạ?`,
        pendingQuestion: 'WHICH_PROCEDURE',
        suggestions: DEFAULT_PROCEDURE_CHIPS,
      },
    };
  }

  // 4. Answering "WHICH_PROCEDURE" while preserving a prior requestedFact (e.g. "còn phí?" -> "đăng ký khai sinh")
  if (
    mentionedDoc &&
    currentFrame.pendingQuestion === 'WHICH_PROCEDURE' &&
    currentFrame.requestedFact &&
    !requestedFact
  ) {
    const nextConfirmed: ConfirmedContextFacts = {};
    if (explicitRegYear !== undefined) nextConfirmed.registrationYear = explicitRegYear;
    if (birthYear !== undefined) nextConfirmed.birthYear = birthYear;
    const lostKind = detectLostPaperKind(qNoAccent);
    if (lostKind) nextConfirmed.lostPaperKind = lostKind;

    const nextFrame: ChatContextFrame = {
      goal: detectGoal(qNoAccent, currentFrame.requestedFact),
      documentInFocus: mentionedDoc,
      requestedFact: currentFrame.requestedFact,
      confirmedFacts: nextConfirmed,
      pendingQuestion: null,
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: false,
    };
  }

  // 5. Explicit new document/procedure mention (either first turn or topic switch)
  if (mentionedDoc) {
    const switching = Boolean(currentFrame.documentInFocus && !isSameDocument(currentFrame.documentInFocus, mentionedDoc));
    const baseConfirmed: ConfirmedContextFacts = switching ? {} : { ...currentFrame.confirmedFacts };
    if (explicitRegYear !== undefined) baseConfirmed.registrationYear = explicitRegYear;
    if (birthYear !== undefined) baseConfirmed.birthYear = birthYear;
    const lostKind = detectLostPaperKind(qNoAccent);
    if (lostKind) baseConfirmed.lostPaperKind = lostKind;

    const nextFrame: ChatContextFrame = {
      goal: detectGoal(qNoAccent, requestedFact),
      documentInFocus: mentionedDoc,
      requestedFact: requestedFact || (switching ? null : currentFrame.requestedFact),
      confirmedFacts: baseConfirmed,
      pendingQuestion: null,
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: switching,
      contextResetReason: switching ? 'NEW_TOPIC' : undefined,
    };
  }

  // 6. Follow-up fact query with NO document mentioned ("còn phí?", "mất bao lâu?", "nộp ở đâu?")
  if (requestedFact) {
    if (currentFrame.documentInFocus) {
      const nextFrame: ChatContextFrame = {
        ...currentFrame,
        goal: detectGoal(qNoAccent, requestedFact),
        requestedFact,
        pendingQuestion: null,
        turnCount: currentFrame.turnCount + 1,
      };
      return {
        nextFrame,
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
      };
    }

    const nextFrame: ChatContextFrame = {
      ...createEmptyChatContextFrame(),
      goal: 'CLARIFYING',
      requestedFact,
      pendingQuestion: 'WHICH_PROCEDURE',
      turnCount: currentFrame.turnCount + 1,
    };
    const factLabel =
      requestedFact === 'FEE'
        ? 'lệ phí'
        : requestedFact === 'TIME'
          ? 'thời hạn giải quyết'
          : requestedFact === 'DOCUMENTS'
            ? 'giấy tờ cần chuẩn bị'
            : requestedFact === 'LOCATION'
              ? 'nơi nộp hồ sơ'
              : 'thông tin chi tiết';
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: false,
      localClarification: {
        answer: `Bạn đang muốn hỏi ${factLabel} của thủ tục nào ạ? Bạn chọn nhanh bên dưới hoặc gõ tên thủ tục giúp mình nhé.`,
        pendingQuestion: 'WHICH_PROCEDURE',
        suggestions: DEFAULT_PROCEDURE_CHIPS,
      },
    };
  }

  // 7. Follow-up providing lost paper kind or registration year phrasing within active context
  const lostKind = detectLostPaperKind(qNoAccent);
  if (lostKind || explicitRegYear !== undefined) {
    const nextConfirmed: ConfirmedContextFacts = { ...currentFrame.confirmedFacts };
    if (lostKind) nextConfirmed.lostPaperKind = lostKind;
    if (explicitRegYear !== undefined) nextConfirmed.registrationYear = explicitRegYear;
    const clearedPending =
      (lostKind && currentFrame.pendingQuestion === 'LOST_PAPER_KIND') ||
      (explicitRegYear !== undefined && currentFrame.pendingQuestion === 'REGISTRATION_YEAR')
        ? null
        : currentFrame.pendingQuestion;
    const nextFrame: ChatContextFrame = {
      ...currentFrame,
      goal: lostKind ? 'LOST_DOCUMENT' : currentFrame.goal,
      confirmedFacts: nextConfirmed,
      pendingQuestion: clearedPending,
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: false,
    };
  }

  return {
    nextFrame: {
      ...currentFrame,
      turnCount: currentFrame.turnCount + 1,
    },
    outboundQuery: raw,
    effectiveQuery: raw,
    topicSwitched: false,
  };
}

export function resolvePostDecisionPresentation(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation {
  const preferredSectionId = mapRequestedFactToSectionId(resolution.nextFrame.requestedFact);

  if (resolution.localClarification) {
    // Only apply client clarification post-decision when backend/offline did not already resolve an authoritative non-clarifying ANSWER.
    const isResolvedAnswer = Boolean(reply && !reply.abstained && !reply.needsClarification);
    if (!isResolvedAnswer) {
      return {
        displayTextOverride: resolution.localClarification.answer,
        overrideSuggestions: resolution.localClarification.suggestions,
        pendingQuestionSignal: resolution.localClarification.pendingQuestion,
        preferredSectionId,
      };
    }
  }

  if (
    resolution.justConfirmedRegistrationYear &&
    resolution.nextFrame.documentInFocus &&
    (!reply || reply.abstained || reply.needsClarification)
  ) {
    const docName = resolution.nextFrame.documentInFocus.procedureName || 'thủ tục đang trao đổi';
    return {
      displayTextOverride: `Mình đã ghi nhận mốc đăng ký năm ${resolution.justConfirmedRegistrationYear} cho ${docName}. Bạn cần xem tiếp thành phần hồ sơ, lệ phí hay điều kiện giải quyết ạ?`,
      overrideSuggestions: ['Cần giấy tờ gì?', 'Còn phí?', 'Thời hạn mất bao lâu?', 'Nộp ở đâu?'],
      pendingQuestionSignal: null,
      preferredSectionId,
    };
  }

  return {
    preferredSectionId,
  };
}

function inferPendingQuestionFromReply(reply?: BotReplyContextSignal | null): ChatPendingQuestion {
  if (!reply) return null;
  if (reply.pendingQuestion !== undefined) {
    return reply.pendingQuestion;
  }

  const isClarifyingTurn = Boolean(reply.needsClarification);
  if (!isClarifyingTurn) {
    return null;
  }

  const ansNoAccent = stripVietnameseAccents(reply.answer || '');
  if (!ansNoAccent) {
    return 'WHICH_PROCEDURE';
  }

  // Only infer specific slot questions from actual interrogative clauses (ending in `?`),
  // never from declarative guidance prose mentioning "Sổ hộ tịch", "năm đăng ký", or "bản chính".
  const interrogativeClauses = ansNoAccent.match(/[^.!?\n]*\?/g) || [];
  for (const clause of interrogativeClauses) {
    if (/(nam dang ky|dang ky nam nao|dang ky vao nam nao)/.test(clause)) {
      return 'REGISTRATION_YEAR';
    }
    if (/(ban chinh hay ban sao|mat ban chinh hay|loai giay bi mat|giay to nao bi mat)/.test(clause)) {
      return 'LOST_PAPER_KIND';
    }
    if (/(con so ho tich|so ho tich.*(con|khong|luu)|tinh trang so ho tich)/.test(clause)) {
      return 'CIVIL_REGISTRY_BOOK_STATUS';
    }
  }

  return 'WHICH_PROCEDURE';
}

export function updateContextAfterBotReply(
  frame: ChatContextFrame,
  reply?: BotReplyContextSignal | null
): ChatContextFrame {
  if (!reply) return frame;

  const isOutOfScopeAbstain =
    Boolean(reply.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')) ||
    (reply.display?.rawDecision === 'ABSTAIN' && reply.display?.showProcedureMenu === false);

  if (isOutOfScopeAbstain) {
    return createEmptyChatContextFrame();
  }

  const primaryCitation = reply.citations?.[0];
  const procCode = reply.resolvedProcedureCode || primaryCitation?.procedureCode || null;
  const inferredDoc =
    !reply.abstained || (reply.citations && reply.citations.length > 0)
      ? mapProcedureCodeToDocument(procCode, primaryCitation?.procedureName)
      : null;

  const nextDoc = inferredDoc || frame.documentInFocus;
  const nextPending = inferPendingQuestionFromReply(reply);

  return {
    ...frame,
    documentInFocus: nextDoc,
    pendingQuestion:
      reply.pendingQuestion !== undefined
        ? reply.pendingQuestion
        : nextPending !== null
          ? nextPending
          : (!reply.abstained && !reply.needsClarification ? null : frame.pendingQuestion),
  };
}
