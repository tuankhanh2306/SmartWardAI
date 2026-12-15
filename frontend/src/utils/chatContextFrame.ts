/**
 * Shared In-Screen Multi-Turn Context Frame (M2-01) for Web & Mobile.
 * Pure TypeScript module with zero runtime or storage dependencies.
 * Context lives ONLY in the open chat screen memory and resets on new chat or topic switch.
 */

import { resolveCivilStatusScenario } from './civilStatusScenarios';
import { resolveResidencyScenario } from './residencyScenarios';
import { resolveCertificationScenario } from './certificationScenarios';
import { resolveSocialAssistanceScenario } from './socialAssistanceScenarios';
import { resolveLandConstructionScenario } from './landConstructionScenarios';
import {
  resolveVerifiedFactLead,
  VERIFIED_LEGAL_DISCLAIMER,
} from './verifiedFactLead';
import { parseChatIntent, sanitizeAccountingVoucherBeforeAccentStrip } from './chatIntentParser';
import {
  isLostDocumentQueryText,
  isSafetyBlockedReply,
  stripVietnameseAccents,
  type ActiveChatScenario,
  type BotReplyContextSignal,
  type CertificationDocState,
  type ChatAnswerFraming,
  type ChatContextFrame,
  type ChatContextGoal,
  type ChatIntentAction,
  type ChatPendingQuestion,
  type ChatRequestedFact,
  type CivilExtractEventKind,
  type ConfirmedContextFacts,
  type ContextResetReason,
  type ContextTurnResolution,
  type DeathSituationKind,
  type DocumentInFocus,
  type LandConstructionIntent,
  type LocalClarificationPrompt,
  type LostPaperKind,
  type MarriageSituationKind,
  type PostDecisionPresentation,
  type PostDecisionSectionId,
  type RegistrationPeriod,
  type ResidencyDocPurposeKind,
  type ResidencyLocationRelation,
  type SocialDisabilityLevel,
  type SocialHouseholdType,
  type SocialPensionRelation,
  type SocialSubjectRole,
  type StructuredVerifiedFieldFact,
  type VerifiedFactFieldKey,
} from './chatContextTypes';

export {
  isSafetyBlockedReply,
  stripVietnameseAccents,
  type ActiveChatScenario,
  type BotReplyContextSignal,
  type CertificationDocState,
  type ChatAnswerFraming,
  type ChatContextFrame,
  type ChatContextGoal,
  type ChatIntentAction,
  type ChatPendingQuestion,
  type ChatRequestedFact,
  type CivilExtractEventKind,
  type ConfirmedContextFacts,
  type ContextResetReason,
  type ContextTurnResolution,
  type DeathSituationKind,
  type DocumentInFocus,
  type LandConstructionIntent,
  type LocalClarificationPrompt,
  type LostPaperKind,
  type MarriageSituationKind,
  type PostDecisionPresentation,
  type PostDecisionSectionId,
  type RegistrationPeriod,
  type ResidencyDocPurposeKind,
  type ResidencyLocationRelation,
  type SocialDisabilityLevel,
  type SocialHouseholdType,
  type SocialPensionRelation,
  type SocialSubjectRole,
  type StructuredVerifiedFieldFact,
  type VerifiedFactFieldKey,
};

const DEFAULT_PROCEDURE_CHIPS = [
  'Đăng ký khai sinh',
  'Đăng ký kết hôn',
  'Đăng ký thường trú (CT01)',
  'Chứng thực sao y bản sao',
];

// stripVietnameseAccents moved to ./chatContextTypes and re-exported above

export function createEmptyChatContextFrame(wardScope?: string | null): ChatContextFrame {
  return {
    goal: null,
    activeScenario: null,
    activeAction: null,
    lastCorrectionDetected: false,
    ...(wardScope ? { wardScope } : {}),
    documentInFocus: null,
    requestedFact: null,
    requestedFacts: [],
    confirmedFacts: {},
    pendingQuestion: null,
    turnCount: 0,
    lastBotAskedQuestion: false,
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
    keywords: ['tam vang'],
    doc: {
      procedureCode: 'TTHC-CR-07',
      procedureName: 'Khai báo tạm vắng',
      documentType: 'Khai báo tạm vắng',
    },
  },
  {
    keywords: ['luu tru'],
    doc: {
      procedureCode: 'TTHC-CR-06',
      procedureName: 'Thông báo lưu trú',
      documentType: 'Thông báo lưu trú',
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
  const safeText = sanitizeAccountingVoucherBeforeAccentStrip(
    text.trim().replace(/(^|\s)sổ\s+đó(?=$|\s|[?!.,;:])/gi, '$1sổ ấy')
  );
  const qNoAccent = stripVietnameseAccents(safeText);
  if (!qNoAccent) return null;
  for (const rule of DOCUMENT_RULES) {
    if (rule.keywords.some((kw) => qNoAccent.includes(kw))) {
      return { ...rule.doc };
    }
  }
  return null;
}

export function detectRequestedFact(text: string): ChatRequestedFact {
  if (!text || !text.trim()) return null;
  return parseChatIntent(text).primaryFact;
}

function isLostOrUnregisteredQuery(qNoAccent: string): boolean {
  return isLostDocumentQueryText(qNoAccent);
}

function detectLostPaperKind(qNoAccent: string): LostPaperKind | undefined {
  if (/(chua tung dang ky|chua dang ky khai sinh|chua co khai sinh|chua bao gio.*(?:so\s+)?khai sinh)/.test(qNoAccent)) {
    return 'NEVER_REGISTERED';
  }
  if (qNoAccent.includes('giay chung sinh') || qNoAccent.includes('chung sinh')) {
    return 'BIRTH_CERTIFICATE';
  }
  if (/\bban chinh\b/.test(qNoAccent) && !/\bban sao\b/.test(qNoAccent)) {
    return 'ORIGINAL';
  }
  const isAskingChoiceAboutCopy =
    /(?:lam lai|dang ky lai|cap lai)\s*(?:hay|hoac)\s*(?:xin\s*)?ban sao/.test(qNoAccent) ||
    /ban sao\s*(?:hay|hoac)\s*(?:lam lai|dang ky lai|cap lai)/.test(qNoAccent);
  if (/\bban sao\b/.test(qNoAccent) && !/\bban chinh\b/.test(qNoAccent) && !isAskingChoiceAboutCopy) {
    return 'COPY';
  }
  return undefined;
}

function detectRegistrationPeriod(
  qNoAccent: string,
  pendingQuestion: ChatPendingQuestion
): RegistrationPeriod | undefined {
  if (/(truoc\s*(nam\s*)?2016|truoc\s*0?1\/0?1\/2016)/.test(qNoAccent)) {
    return 'BEFORE_2016';
  }
  if (/(tu\s*(nam\s*)?2016|sau\s*(nam\s*)?2016|tu\s*0?1\/0?1\/2016|2016\s*tro\s*lai\s*day)/.test(qNoAccent)) {
    return 'FROM_2016_ONWARD';
  }
  if (pendingQuestion === 'REGISTRATION_YEAR' && /(khong nho|khong ro|quen mat|khong biet)/.test(qNoAccent)) {
    return 'UNKNOWN';
  }
  return undefined;
}

function detectCivilRegistryBookStatus(
  qNoAccent: string,
  pendingQuestion: ChatPendingQuestion
): boolean | 'UNKNOWN' | undefined {
  const mentionsBookOrPending = pendingQuestion === 'CIVIL_REGISTRY_BOOK_STATUS' || qNoAccent.includes('so');
  if (!mentionsBookOrPending) {
    return undefined;
  }
  if (/(khong biet|khong ro|chua ro|chua kiem tra|khong chac)/.test(qNoAccent)) {
    return 'UNKNOWN';
  }
  if (/(so.*(mat|khong con|that lac|chay|hong)|mat\s*(ca\s*)?so|khong con so|khong luu so|(?:mat|khong con)[^,.?!]{0,28}\bso(?:\s+ho\s+tich)?\b)/.test(qNoAccent)) {
    return false;
  }
  if (
    pendingQuestion === 'CIVIL_REGISTRY_BOOK_STATUS'
      ? /(van con|con so|con luu|\bcon\b|\bco\b)/.test(qNoAccent)
      : /(so ho tich van con|van con so ho tich|con so ho tich)/.test(qNoAccent)
  ) {
    return true;
  }
  return undefined;
}

function detectGoal(qNoAccent: string, requestedFact: ChatRequestedFact): ChatContextGoal {
  if (isLostOrUnregisteredQuery(qNoAccent)) {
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

function isOutOfScopeOrWeatherReset(
  rawInput: string,
  docMention: DocumentInFocus | null,
  currentFrame?: ChatContextFrame
): boolean {
  if (docMention) return false;
  const qNoAccent = stripVietnameseAccents(rawInput.trim());
  if (!qNoAccent) return false;

  const incidentOrHoursTokens = [
    'lam viec', 'tiep dan', 'mo cua', 'dong cua', 'gio lam', 'so dien thoai', 'hotline',
    'ngap duong', 'ngap nuoc', 'hu duong', 'sat lo', 'cay nga', 'bao su co',
  ];
  const officeOnlyTokens = ['ubnd', 'uy ban', 'mot cua', 'tru so'];
  const hasDomainProcedureSignal =
    /(hoa giai|tranh chap|khoi kien|quyen su dung dat|hop dong dat coc|mien giay phep|thong bao khoi cong|giay phep xay dung|chung thuc|khai sinh|khai tu|ket hon|tam tru|thuong tru|tro cap|huu tri|tu soan|tu danh may|van ban cam ket|giay cam ket|ky truc tiep truoc mat)/.test(
      qNoAccent
    );
  const hasActivePendingQuestion = Boolean(currentFrame?.pendingQuestion);
  const isWardOrIncident =
    incidentOrHoursTokens.some((t) => qNoAccent.includes(t)) ||
    (!hasDomainProcedureSignal && !hasActivePendingQuestion && officeOnlyTokens.some((t) => qNoAccent.includes(t)));
  if (isWardOrIncident) {
    return true;
  }

  const weatherPatterns = [
    'thoi tiet', 'du bao thoi tiet', 'nhiet do', 'troi hom nay',
    'co mua khong', 'co nang khong', 'mua khong', 'nang khong',
    'mua hay nang', 'nang hay mua',
  ];
  if (
    weatherPatterns.some((p) => qNoAccent.includes(p)) ||
    /\bhom nay\s+(?:co\s+)?(?:mua|nang)\b/.test(qNoAccent)
  ) {
    return true;
  }

  const isExplicitBhxhOutOfScope =
    /(rut\s*(tien\s*)?(bhxh|bao hiem xa hoi)|bao hiem xa hoi\s*(mot|1)\s*lan|chot so bhxh|tra cuu bhxh|tai nan lao dong|che do thai san|om dau|bao hiem that nghiep)/.test(
      qNoAccent
    );
  const allowSocialPensionContext =
    !isExplicitBhxhOutOfScope &&
    (currentFrame?.activeScenario === 'SOCIAL_ASSISTANCE_ELIGIBILITY' ||
      /(tro cap|huu tri|luong huu|bao tro|khuyet tat|ho ngheo|can ngheo|\b\d{2,3}\s*tuoi\b)/.test(qNoAccent));

  const outOfScopeKeywords = [
    'ho chieu', 'passport', 'visa', 'bang lai', 'giay phep lai xe', 'gplx',
    'thue thu nhap ca nhan', 'hoan thue',
    ...(allowSocialPensionContext ? [] : ['bhxh', 'bao hiem xa hoi']),
    'ly lich tu phap', 'bien so xe', 'can cuoc cong dan', 'lam cccd', 'cap cccd', 'doi cccd', 'the can cuoc', 'gia vang',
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

function parseContextualRegistrationYear(
  qNoAccent: string,
  pendingQuestion: ChatPendingQuestion,
  birthYear?: number
): number | undefined {
  if (pendingQuestion !== 'REGISTRATION_YEAR' || birthYear !== undefined) {
    return undefined;
  }
  const m = qNoAccent.match(/\b((?:19|20)\d{2})\b/);
  return m ? Number(m[1]) : undefined;
}

function detectRecordLookupUnavailable(qNoAccent: string): boolean {
  return /(chua tra duoc|khong tra duoc|khong tim thay thong tin|chua co du lieu|chua tra cuu duoc|khong tra cuu duoc|khong co trong du lieu)/.test(
    qNoAccent
  );
}

// isSafetyBlockedReply moved to ./chatContextTypes and re-exported above

function detectExtractEventKind(qNoAccent: string): CivilExtractEventKind | undefined {
  if (/(khai sinh|ban sao giay khai sinh)/.test(qNoAccent)) return 'BIRTH';
  if (/(ket hon|giay chung nhan ket hon)/.test(qNoAccent)) return 'MARRIAGE';
  if (/(khai tu|giay chung tu)/.test(qNoAccent)) return 'DEATH';
  return undefined;
}

function detectIsRequestingForOther(qNoAccent: string): boolean {
  return /(xin ho|lam ho|lay ho|rut ho|ho me|ho bo|ho cha|ho ong|ho ba|ho vo|ho chong|ho con|cho me|cho bo|cho cha|uy quyen|nho nguoi than|di thay|nguoi than di xin)/.test(
    qNoAccent
  );
}

function detectMarriageSituationKind(qNoAccent: string): MarriageSituationKind | undefined {
  if (/(nuoc ngoai|viet kieu|co yeu to nuoc ngoai)/.test(qNoAccent)) return 'FOREIGN_ELEMENT';
  if (isLostOrUnregisteredQuery(qNoAccent) && /(ket hon|hon thu|giay chung nhan|ban chinh|ban sao)/.test(qNoAccent)) {
    return 'LOST_CERTIFICATE';
  }
  if (/(ly hon|tung ket hon|tai hon|vo cu|chong cu|goa)/.test(qNoAccent)) return 'PREVIOUSLY_MARRIED';
  if (
    /(lan dau|chua tung ket hon|chua ket hon bao gio|giay doc than|chung nhan doc than|xac nhan doc than|to xac nhan.*hon nhan|tinh trang hon nhan|khac tinh|khac que|tam tru|bo giay doc than|co can giay doc than)/.test(
      qNoAccent
    )
  ) {
    return 'FIRST_TIME_DOMESTIC';
  }
  return undefined;
}

function detectBothSpousesAlive(
  qNoAccent: string,
  pendingQuestion: ChatPendingQuestion
): boolean | 'UNKNOWN' | undefined {
  const inScope =
    pendingQuestion === 'MARRIAGE_BOTH_ALIVE_STATUS' ||
    /(ca hai.*con song|vo chong.*con song|mot ben da mat|da qua doi|da mat roi)/.test(qNoAccent);
  if (!inScope) return undefined;
  if (/(khong biet|chua ro|khong ro)/.test(qNoAccent)) return 'UNKNOWN';
  if (/(mot ben.*mat|mot nguoi.*mat|vo da mat|chong da mat|da qua doi|khong con song|da mat)/.test(qNoAccent)) {
    return false;
  }
  if (/(ca hai.*con song|deu con song|con song|ca hai)/.test(qNoAccent)) {
    return true;
  }
  return undefined;
}

function stripFaceAndLostObjectPhrasesForDeath(
  rawLower: string,
  qNoAccent: string
): { cleanedNoAccent: string; hasExplicitDeceasedCue: boolean } {
  const withoutAccentedFace = sanitizeAccountingVoucherBeforeAccentStrip(rawLower || '')
    .replace(/\b(?:trước\s+mặt|mặt\s+cán\s+bộ|có\s+mặt|vắng\s+mặt|khuôn\s+mặt|bề\s+mặt|mặt\s+bằng|mặt\s+tiền|mặt\s+trước|mặt\s+sau)\b/gi, ' ');
  const baseNoAccent = (withoutAccentedFace ? stripVietnameseAccents(withoutAccentedFace) : qNoAccent)
    .replace(/\b(?:truoc\s+mat|mat\s+can\s+bo|co\s+mat|vang\s+mat)\b/g, ' ')
    .replace(
      /\b(?:bi\s+)?mat\s+(?:giay(?:\s+to|\s+phep(?:\s+lai\s+xe)?|\s+chung\s+nhan|\s+khai\s+sinh|\s+ket\s+hon|\s+tuy\s+than|\s+doc\s+than)?|ban\s+(?:chinh|goc|sao)|so\s+(?:do|hong|ho\s+khau|ho\s+tich)|the\s+cccd|cccd|cmnd|bang\s+lai(?:\s+xe)?|gplx|ho\s+chieu)\b/g,
      ' '
    )
    .replace(/\b(?:giay\s+phep\s+lai\s+xe|ban\s+goc|bang\s+lai\s+xe|giay\s+to)\b[^,.?!]{0,25}\b(?:bi\s+)?mat\b/g, ' ');

  const hasExplicitDeceasedCue =
    /\b(?:dang\s+ky\s+khai\s+tu|khai\s+tu|giay\s+bao\s+tu|giay\s+chung\s+tu|tu\s+vong|qua\s+doi|tu\s+tran|nguoi\s+da\s+mat|nguoi\s+mat|nguoi\s+chet|da\s+qua\s+doi|vua\s+qua\s+doi|moi\s+qua\s+doi|mai\s+tang|chi\s+phi\s+mai\s+tang|tu\s+tuat)\b/.test(
      baseNoAccent
    ) ||
    /(?:^|\b)(?:ong|ba|cha|me|bo|ma|cu|co|chu|bac|anh|chi|em|vo|chong|con|nguoi\s+than|nguoi\s+nha|gia\s+dinh|than\s+nhan)\b[^,.?!]{0,24}\b(?:vua\s+mat|moi\s+mat|da\s+mat|mat\s+roi|mat\s+tai\s+nha|mat\s+o\s+benh\s+vien|mat\s+luc)\b/.test(
      baseNoAccent
    );

  return { cleanedNoAccent: baseNoAccent, hasExplicitDeceasedCue };
}

function detectDeathSituationKind(
  qNoAccent: string,
  raw = '',
  inDeathScenario = false
): DeathSituationKind | undefined {
  const { hasExplicitDeceasedCue } = stripFaceAndLostObjectPhrasesForDeath(raw.toLowerCase(), qNoAccent);
  const hasDeathDocContext =
    inDeathScenario ||
    hasExplicitDeceasedCue ||
    /\b(?:khai\s+tu|bao\s+tu|chung\s+tu|mai\s+tang|tu\s+tuat)\b/.test(qNoAccent);
  if (!hasDeathDocContext) {
    return undefined;
  }
  const hasLostDeathExtractCue =
    /(?:(?:bi\s+)?mat|that\s+lac|hu\s+hong|rach(?:\s+nat)?|khong\s+con)\s+(?:giay\s*(?:khai\s*tu|chung\s*tu)|trich\s*luc(?:\s*khai\s*tu)?|ban\s*(?:chinh|sao)(?:\s*khai\s*tu)?)|(?:giay\s*(?:khai\s*tu|chung\s*tu)|trich\s*luc(?:\s*khai\s*tu)?|ban\s*(?:chinh|sao)\s*khai\s*tu)\b[^,.?!]{0,24}\b(?:bi\s*)?(?:mat|that\s+lac|rach|hu\s+hong)/.test(
      qNoAccent
    );
  if (hasLostDeathExtractCue) {
    return 'LOST_EXTRACT';
  }
  if (/(nuoc ngoai|bien gioi)/.test(qNoAccent)) return 'FOREIGN_ELEMENT';
  if (/(qua han|tre han|cham han|qua 15 ngay|het han 15 ngay|(?:qua doi|mat).{0,25}(?:gan|hon|qua|sau|duoc|khoang)\s*(?:1[6-9]|[2-9]\d|\d+\s*thang)|khai tu\s*(?:tre|muon))/.test(qNoAccent)) {
    return 'LATE_REGISTRATION_FEE';
  }
  if (/(lien thong|xoa thuong tru|tu tuat|nghi dinh 63|63\/2024|nghi dinh 301|301\/2026)/.test(qNoAccent)) {
    return 'INTERCONNECTED_ONLINE';
  }
  if (/(tai nha|o nha|khong co giay bao tu|mat giay bao tu|chua co giay bao tu|gia yeu|tu lau)/.test(qNoAccent)) {
    return 'AT_HOME_NO_NOTICE';
  }
  if (/(giay bao tu benh vien|co giay bao tu|co so y te cap|benh vien cap)/.test(qNoAccent)) {
    return 'WITH_NOTICE';
  }
  if (
    hasExplicitDeceasedCue &&
    /(mat giay|that lac|mat so|mat ban chinh|mat ban sao|mat cccd|mat ho so|bi mat giay)/.test(qNoAccent) &&
    !/giay bao tu/.test(qNoAccent)
  ) {
    return 'DISAMBIGUATE_LOST_DOC';
  }
  return undefined;
}

function detectResidencyDocPurpose(qNoAccent: string): ResidencyDocPurposeKind | undefined {
  if (
    /(khong ky|khong dong y|khong chiu ky|khong hop tac|khong chiu hop tac|khong co hop dong|chua co hop dong|thieu hop dong|tu choi ky|khong cho dang ky)/.test(
      qNoAccent
    )
  ) {
    return 'LANDLORD_REFUSES_OR_NO_CONTRACT';
  }
  const qPurposeCheck = qNoAccent.replace(/\b(tai\s+)?(noi\s+)?da\s+dang\s+ky\s+tam\s+tru\b/g, ' ');
  const shortDaysMatch = qPurposeCheck.match(/(?:o\s*tam|o\s*lai|\bo|thue(?:\s*tro)?|luu\s*tru)\s*(\d+)\s*ngay\b/);
  if (
    /(duoi 30 ngay|it hon 30 ngay|ngan han|vai ngay|1 tuan|2 tuan|thong bao luu tru)/.test(qPurposeCheck) ||
    (shortDaysMatch && Number(shortDaysMatch[1]) > 0 && Number(shortDaysMatch[1]) < 30)
  ) {
    return 'STAY_NOTICE_UNDER_30D';
  }
  const isComparison =
    /\b(hay|hoac|khac nhau|phan biet)\b/.test(qPurposeCheck) &&
    /(tam tru|ct01)/.test(qPurposeCheck) &&
    /(xac nhan.*cu tru|ct07)/.test(qPurposeCheck);
  if (isComparison) {
    return undefined;
  }
  if (/(xac nhan.*cu tru|giay xac nhan.*noi o|ct07|chung minh.*cu tru|xac nhan.*hien co|xac nhan.*hien tai)/.test(qPurposeCheck)) {
    return 'CONFIRM_CURRENT_RESIDENCE_CT07';
  }
  const longDaysMatch = qPurposeCheck.match(/(\d+)\s*ngay\b/);
  if (
    /(tu 30 ngay|tren 30 ngay|hon 30 ngay|lau dai|o lau|nhieu thang|\b[1-9]\d*\s*thang\b|\b[1-9]\s*nam\b|moi don vao|moi chuyen den|dang ky tam tru|lam tam tru)/.test(
      qPurposeCheck
    ) ||
    (longDaysMatch && Number(longDaysMatch[1]) >= 30)
  ) {
    return 'REGISTER_TEMP_RESIDENCE_30D_PLUS';
  }
  return undefined;
}

function detectResidencyLocationRelation(qNoAccent: string): ResidencyLocationRelation | undefined {
  if (
    /(khac noi thuong tru va tam tru|khong phai noi thuong tru.*tam tru|chua dang ky tam tru|cho moi chua dang ky|khac noi thuong tru va noi tam tru)/.test(
      qNoAccent
    )
  ) {
    return 'OTHER_PLACE_NOT_REGISTERED';
  }
  if (
    /(khac (xa|phuong|dac khu|dia ban)|ngoai (pham vi|xa|phuong|dia ban)|khong cung (xa|phuong)|khac tinh|tinh khac|noi khac)/.test(
      qNoAccent
    )
  ) {
    return 'OUTSIDE_PERMANENT_WARD';
  }
  if (
    /(cung (xa|phuong|dac khu|dia ban)|trong cung (xa|phuong)|cung noi thuong tru|ngay trong (xa|phuong).*thuong tru)/.test(
      qNoAccent
    )
  ) {
    return 'SAME_PERMANENT_WARD';
  }
  if (
    /(tai noi da dang ky tam tru|noi da dang ky tam tru|da dang ky tam tru|noi dang tam tru|chinh noi (thuong tru|tam tru)|tai noi thuong tru|noi da dang ky thuong tru)/.test(
      qNoAccent
    )
  ) {
    return 'ALREADY_REGISTERED_PLACE';
  }
  return undefined;
}

function detectCertificationDocState(qNoAccent: string): CertificationDocState | undefined {
  if (/(hop dong mua ban|mua ban nha|mua ban dat|tang cho|chuyen nhuong|di chuc|hop dong giao dich)/.test(qNoAccent)) {
    return 'CONTRACT_OR_TRANSACTION';
  }
  if (/(nuoc ngoai|tieng anh|hop phap hoa lanh su|o nuoc ngoai cap)/.test(qNoAccent)) {
    return 'FOREIGN_DOCUMENT';
  }
  if (/(rach|cu nat|bi mo|o mo|nhoe|khong ro chu|tay xoa|sua chua|mat goc|mat chu|mat mot phan chu)/.test(qNoAccent)) {
    return 'ORIGINAL_DAMAGED_OR_ALTERED';
  }
  if (
    /(vneid|tich hop.*vneid|khai thac.*co so du lieu|co so du lieu quoc gia ve dan cu|\bcsdl\b)/.test(qNoAccent) &&
    /(photocopy|\bphoto\b|ban chup|anh chup|chung thuc|sao y|ban sao|ban chinh|\bgiay\b)/.test(qNoAccent)
  ) {
    return 'PHOTOCOPY_WITH_VNEID_OR_DB';
  }
  if (
    /(photocopy|\bphoto\b|ban chup|anh chup|chup dien thoai|chup hinh|ban sao cong chung cu|khong co ban chinh|chi co ban sao|tu ban photo|(?:ban goc|ban chinh)[^,.?!]{0,28}(?:bi )?mat|(?:bi )?mat\s*(?:ban goc|ban chinh)|that lac\s*(?:ban goc|ban chinh))/.test(
      qNoAccent
    )
  ) {
    return 'PHOTOCOPY_OR_PHOTO_ONLY';
  }
  const isSignatureVsCopyComparison =
    /(phan biet|khac nhau|\bhay\b|\bva\b)/.test(qNoAccent) &&
    /(ban sao|sao y)/.test(qNoAccent) &&
    /chu ky/.test(qNoAccent);
  if (
    !isSignatureVsCopyComparison &&
    /(tu viet|tu lap|tu soan|tu danh may|giay cam ket|van ban cam ket|don cam ket|so yeu ly lich|giay uy quyen|ky xac nhan|ky truoc mat|ky truc tiep truoc mat|chung thuc chu ky)/.test(
      qNoAccent
    )
  ) {
    return 'SELF_WRITTEN_FOR_SIGNATURE';
  }
  if (
    /(co ban chinh|lay ban chinh|mang ban chinh|ban chinh hop le|ban sao dien tu|chung thuc dien tu|ban sao chung thuc dien tu|2\.000815)/.test(qNoAccent) ||
    (/tu ban chinh/.test(qNoAccent) && /(15h|sau 15 gio|buoi chieu|trong ngay|trong buoi|dien tu)/.test(qNoAccent))
  ) {
    return 'HAS_ORIGINAL_VALID';
  }
  return undefined;
}

interface DetectedSocialAssistanceFacts {
  socialSubjectRole?: SocialSubjectRole;
  socialAge?: number;
  socialHasPensionOrBhxh?: boolean;
  socialPensionAmountVnd?: number;
  socialPensionRelation?: SocialPensionRelation;
  socialHouseholdType?: SocialHouseholdType;
  socialNoCaregiver?: boolean;
  socialCaregiverReceivingAllowance?: boolean;
  socialDisabilityLevel?: SocialDisabilityLevel;
  socialDisabilityPendingCertificate?: boolean;
  socialMentionedAnGiang?: boolean;
  socialLocalityName?: string;
  landConstructionIntent?: LandConstructionIntent;
  landBuildSubject?: 'HOUSEHOLD_INDIVIDUAL' | 'ORGANIZATION_OTHER';
  landBuildPlanningStatus?: 'OUTSIDE_PLANNED_AND_ARCH' | 'IN_PLANNED_OR_ARCH' | 'UNKNOWN';
  landResidentialLegal?: 'VERIFIED_RESIDENTIAL' | 'UNVERIFIED_PURPOSE';
}

const SOCIAL_PENSION_CENTRAL_THRESHOLD_VND = 540000;

function parseVietnameseMoneyToVnd(qNoAccent: string): number | undefined {
  const trieMatch = qNoAccent.match(/(\d+(?:[.,]\d+)?)\s*trieu\b/);
  if (trieMatch) {
    const val = Number(trieMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1_000_000);
  }
  const kMatch = qNoAccent.match(/\b(\d{3,4})\s*k\b/);
  if (kMatch) {
    const val = Number(kMatch[1]);
    if (Number.isFinite(val) && val >= 100) return val * 1000;
  }
  const vndDotMatch = qNoAccent.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:d|dong|vnd)?\b/);
  if (vndDotMatch) {
    const digits = vndDotMatch[1].replace(/[.,]/g, '');
    const val = Number(digits);
    if (Number.isFinite(val) && val >= 50000) return val;
  }
  const nganMatch = qNoAccent.match(/\b(\d{2,4})\s*(?:nghin|ngan)\b/);
  if (nganMatch) {
    const val = Number(nganMatch[1]);
    if (Number.isFinite(val) && val >= 50) return val * 1000;
  }
  return undefined;
}

function detectSocialAssistanceFacts(qNoAccent: string): DetectedSocialAssistanceFacts {
  const out: DetectedSocialAssistanceFacts = {};

  if (/\b(?:con|the|neu|sang|hoi cho|cua)?\s*ong\b/.test(qNoAccent) && !/\bkhong\b/.test(qNoAccent.match(/\b(\w+)\s+ong\b/)?.[1] || '')) {
    out.socialSubjectRole = 'ONG';
  } else if (/^\s*(?:the\s+|con\s+|neu\s+|hoi cho\s+)?me\b|\bme\s+minh\b|\bme\s+em\b|\bme\s+toi\b/.test(qNoAccent)) {
    out.socialSubjectRole = 'ME';
  } else if (/^\s*(?:the\s+|con\s+|neu\s+|hoi cho\s+)?(?:bo|cha)\b|\b(?:bo|cha)\s+(?:minh|em|toi)\b/.test(qNoAccent)) {
    out.socialSubjectRole = 'BO';
  } else if (/\b(?:ba\s+(?:minh|toi|em|ngoai|noi|\d{2,3}\s*tuoi|khong|dang|ho|co)|cua\s+ba|cho\s+ba)\b|^\s*ba\b/.test(qNoAccent)) {
    out.socialSubjectRole = 'BA';
  }

  const ageMatch = qNoAccent.match(/\b(\d{1,3})\s*tuoi\b/);
  if (ageMatch) {
    const parsed = Number(ageMatch[1]);
    if (parsed >= 1 && parsed <= 120) {
      out.socialAge = parsed;
    }
  } else if (/(tu du|tren|hon)\s*80\s*tuoi/.test(qNoAccent)) {
    out.socialAge = 80;
  } else if (/(tu du|tren|hon)\s*75\s*tuoi/.test(qNoAccent)) {
    out.socialAge = 75;
  }

  const parsedMoney = parseVietnameseMoneyToVnd(qNoAccent);

  // Check negation before positive match for pension/BHXH
  if (
    /(khong co luong huu|khong huong luong huu|\bkhong luong huu\b|chua co luong huu|chua huong luong huu|\bchua luong huu\b|khong co bhxh|khong huong bhxh|\bkhong bhxh\b|khong huong tro cap bhxh|khong co tro cap bhxh|khong co bao hiem xa hoi|khong huong bao hiem xa hoi)/.test(
      qNoAccent
    )
  ) {
    out.socialHasPensionOrBhxh = false;
  } else if (
    /(dang huong luong huu|co luong huu|huong luong huu|luong huu|dang huong tro cap bhxh|co tro cap bhxh|tro cap bhxh|dang huong bhxh|dang huong bao hiem xa hoi)/.test(
      qNoAccent
    ) ||
    parsedMoney !== undefined
  ) {
    out.socialHasPensionOrBhxh = true;
    if (parsedMoney !== undefined) {
      out.socialPensionAmountVnd = parsedMoney;
      if (parsedMoney < SOCIAL_PENSION_CENTRAL_THRESHOLD_VND) {
        out.socialPensionRelation = 'BELOW_THRESHOLD';
      } else if (parsedMoney === SOCIAL_PENSION_CENTRAL_THRESHOLD_VND) {
        out.socialPensionRelation = 'EQUAL_THRESHOLD';
      } else {
        out.socialPensionRelation = 'ABOVE_THRESHOLD';
      }
    } else if (/(thap hon|duoi muc|it hon|nho hon|duoi 540)/.test(qNoAccent)) {
      out.socialPensionRelation = 'BELOW_THRESHOLD';
    } else if (/(bang muc|bang 540|dung 540)/.test(qNoAccent)) {
      out.socialPensionRelation = 'EQUAL_THRESHOLD';
    } else if (/(cao hon|tren muc|lon hon|nhieu hon|tren 540)/.test(qNoAccent)) {
      out.socialPensionRelation = 'ABOVE_THRESHOLD';
    }
  }

  // Household check (NORMAL before NEAR_POOR before POOR)
  if (/(ho binh thuong|ho gia dinh binh thuong|khong thuoc ho ngheo|khong phai ho ngheo|khong ngheo)/.test(qNoAccent)) {
    out.socialHouseholdType = 'NORMAL';
  } else if (/(ho can ngheo|can ngheo)/.test(qNoAccent)) {
    out.socialHouseholdType = 'NEAR_POOR';
  } else if (/\bho ngheo\b/.test(qNoAccent)) {
    out.socialHouseholdType = 'POOR';
  }

  if (
    /(nguoi phung duong|con|chau|nguoi co nghia vu.*phung duong).*(dang huong tro cap xa hoi|huong tro cap xa hoi)/.test(
      qNoAccent
    ) ||
    /(nhung|ma) nguoi.*(dang )?huong tro cap xa hoi/.test(qNoAccent)
  ) {
    out.socialCaregiverReceivingAllowance = true;
  }

  if (
    /(khong co nguoi phung duong|khong nguoi phung duong|khong co nguoi co nghia vu.*phung duong|khong co con chau phung duong|neo don|song mot minh|o mot minh)/.test(
      qNoAccent
    )
  ) {
    out.socialNoCaregiver = true;
  }

  // Disability level check (NONE before EXTREME before SEVERE before MILD, plus unverified/pending certificate)
  if (/(chua co giay xac nhan[^,.?!]{0,40}khuyet tat|chua xac nhan.*khuyet tat|chua di giam dinh khuyet tat|chua duoc cap giay.*khuyet tat|chua co ket luan khuyet tat)/.test(qNoAccent)) {
    out.socialDisabilityPendingCertificate = true;
  } else if (/(khong khuyet tat|khong bi khuyet tat|khong co khuyet tat)/.test(qNoAccent)) {
    out.socialDisabilityLevel = 'NONE';
  } else if (/khuyet tat dac biet nang/.test(qNoAccent)) {
    out.socialDisabilityLevel = 'EXTREME';
  } else if (/khuyet tat nang/.test(qNoAccent)) {
    out.socialDisabilityLevel = 'SEVERE';
  } else if (/khuyet tat nhe/.test(qNoAccent)) {
    out.socialDisabilityLevel = 'MILD';
  }

  if (/(an giang|rach gia|long xuyen|chau doc|phu quoc|ha tien|kien hai)/.test(qNoAccent)) {
    out.socialMentionedAnGiang = true;
    out.socialLocalityName = 'An Giang';
  } else if (/(tp\.?\s*hcm|thanh pho ho chi minh|ho chi minh|sai gon)/.test(qNoAccent)) {
    out.socialMentionedAnGiang = false;
    out.socialLocalityName = 'TP. Hồ Chí Minh';
  } else if (/\bha noi\b/.test(qNoAccent)) {
    out.socialMentionedAnGiang = false;
    out.socialLocalityName = 'Hà Nội';
  } else if (/\bcan tho\b/.test(qNoAccent)) {
    out.socialMentionedAnGiang = false;
    out.socialLocalityName = 'Cần Thơ';
  } else if (/\bdong nai\b/.test(qNoAccent)) {
    out.socialMentionedAnGiang = false;
    out.socialLocalityName = 'Đồng Nai';
  }

  return out;
}

function hasAnySocialAssistanceFact(facts: DetectedSocialAssistanceFacts): boolean {
  return (
    facts.socialSubjectRole !== undefined ||
    facts.socialAge !== undefined ||
    facts.socialHasPensionOrBhxh !== undefined ||
    facts.socialPensionRelation !== undefined ||
    facts.socialHouseholdType !== undefined ||
    facts.socialNoCaregiver !== undefined ||
    facts.socialCaregiverReceivingAllowance !== undefined ||
    facts.socialDisabilityLevel !== undefined ||
    facts.socialDisabilityPendingCertificate !== undefined ||
    facts.socialMentionedAnGiang !== undefined ||
    facts.socialLocalityName !== undefined
  );
}

interface DetectedLandConstructionSlots {
  landBuildSubject?: 'HOUSEHOLD_INDIVIDUAL' | 'ORGANIZATION_OTHER';
  landBuildPlanningStatus?: 'OUTSIDE_PLANNED_AND_ARCH' | 'IN_PLANNED_OR_ARCH' | 'UNKNOWN';
  landResidentialLegal?: 'VERIFIED_RESIDENTIAL' | 'UNVERIFIED_PURPOSE';
}

function detectLandConstructionSlots(qNoAccent: string): DetectedLandConstructionSlots {
  const out: DetectedLandConstructionSlots = {};
  if (
    /(to chuc|doanh nghiep|cong ty|chu dau tu khac|du an|khong phai ho gia dinh|khong phai ca nhan)/.test(qNoAccent)
  ) {
    out.landBuildSubject = 'ORGANIZATION_OTHER';
  } else if (/(ho gia dinh|ca nhan|nha o rieng le.*cua (?:toi|minh|gia dinh)|gia dinh xay nha)/.test(qNoAccent)) {
    out.landBuildSubject = 'HOUSEHOLD_INDIVIDUAL';
  }

  if (/(nam trong khu.*quy hoach|khu do thi co quy hoach|khu chuc nang|co quy che kien truc)/.test(qNoAccent)) {
    out.landBuildPlanningStatus = 'IN_PLANNED_OR_ARCH';
  } else if (/(ngoai khu quy hoach|khong thuoc khu quy hoach|ngoai quy hoach)/.test(qNoAccent)) {
    out.landBuildPlanningStatus = 'OUTSIDE_PLANNED_AND_ARCH';
  } else if (/(chua ro quy hoach|chua biet quy hoach)/.test(qNoAccent)) {
    out.landBuildPlanningStatus = 'UNKNOWN';
  }

  if (/(chua phai dat o|khong phai dat o|dat nong nghiep|dat vuon|dat trong cay|chua xac minh muc dich dat)/.test(qNoAccent)) {
    out.landResidentialLegal = 'UNVERIFIED_PURPOSE';
  } else if (/(dat o hop phap|da la dat o|tren dat o|dat tho cu)/.test(qNoAccent)) {
    out.landResidentialLegal = 'VERIFIED_RESIDENTIAL';
  }
  return out;
}

function detectLandConstructionIntent(
  qNoAccent: string,
  activeScenario: ActiveChatScenario,
  raw = '',
  pendingQuestion: ChatPendingQuestion = null
): LandConstructionIntent | undefined {
  if (
    pendingQuestion === 'CIVIL_REGISTRY_BOOK_STATUS' &&
    (activeScenario === 'LOST_BIRTH_CERTIFICATE' ||
      activeScenario === 'MARRIAGE_SITUATION' ||
      activeScenario === 'DEATH_REGISTRATION_SITUATION')
  ) {
    return undefined;
  }
  const landSafeNoAccent = raw
    ? stripVietnameseAccents(raw.replace(/(^|\s)sổ\s+đó(?=$|\s|[?!.,;:])/gi, '$1sổ ấy'))
    : qNoAccent;
  const hasLandSignal =
    /(dat dai|so do|so hong|giay chung nhan quyen su dung|quyen su dung dat|thua dat|dia chinh|vpdkdd|van phong dang ky dat|nha dat|bien dong dat|tach thua|hop thua|sang ten so|chuyen nhuong dat|tang cho dat|thua ke dat|tranh chap dat|lan chiem dat|cong nhan quyen su dung dat|lam so\b|chua tung lam giay chung nhan|cap giay chung nhan.*lan dau|\bdat\b[^,.?!]{0,30}\b(?:khai hoang|chua co so|cap so)|(?:dat|thua dat|so do|nha dat).*(?:tranh chap|ranh gioi)|(?:tranh chap|ranh gioi).*(?:dat|thua dat|so do|nha dat))/.test(
      landSafeNoAccent
    );
  const hasLandActionSignal =
    /(sang ten|cap so|cap giay chung nhan.*dat|bien dong|chuyen nhuong|tang cho|thua ke|the chap|tach thua|hop thua|dinh chinh|doi thong tin so|cap doi so|cong nhan quyen su dung dat)/.test(
      qNoAccent
    );
  const hasEnvSignal =
    /(dang ky moi truong|giay phep moi truong|phat sinh chat thai|xa thai|nuoc thai|khi thai|chat thai nguy hai|moi truong cap xa|bao ve moi truong)/.test(
      qNoAccent
    );
  const hasBuildSignal =
    /(giay phep xay dung|\bgpxd\b|thong bao khoi cong|khoi cong xay dung|xay nha|xay dung nha|sua chua nha|cai tao nha|mien giay phep|khong can.*giay phep|\b0?7\s*tang\b|\b500\s*m2?\b)/.test(
      qNoAccent
    );
  const inScenario = activeScenario === 'LAND_CONSTRUCTION_SITUATION';

  if (!hasLandSignal && !hasEnvSignal && !hasBuildSignal) {
    if (!inScenario) {
      return undefined;
    }
    if (/(cap so moi|lan dau|chua co so)/.test(qNoAccent)) {
      return 'FIRST_CERTIFICATE';
    }
    if (/(sang ten|da co so|sua thong tin|cap nhat thong tin|bien dong)/.test(qNoAccent)) {
      return 'LAND_VARIATION_OR_UPDATE';
    }
    if (/(nha o nong thon|duoi\s*0?7\s*tang|duoi\s*500|ngoai khu quy hoach|thong bao khoi cong|mien)/.test(qNoAccent)) {
      return 'BUILD_EXEMPT_NOTICE';
    }
    if (/(khu quy hoach|quy che kien truc|xin phep|xin gpxd|giay phep)/.test(qNoAccent)) {
      return 'BUILD_PERMIT_CHECK';
    }
    if (/(moi truong|chat thai|xa thai)/.test(qNoAccent)) {
      return 'ENV_REGISTRATION';
    }
    return undefined;
  }

  if (
    /(tranh chap hop dong|hop dong dat coc|tranh chap.*(?:dat coc|chuyen nhuong|mua ban dat)|vi pham hop dong mua ban dat)/.test(
      qNoAccent
    )
  ) {
    return 'LAND_CONTRACT_DISPUTE';
  }

  if (
    /(tranh chap|lan chiem|kien toa|khoi kien|hoa giai.*dat|dat doanh nghiep|dat to chuc|du an cap tinh|xa thai cong nghiep|quy mo lon|giay phep moi truong cap tinh|cap bo)/.test(
      qNoAccent
    )
  ) {
    return 'LAND_DISPUTE_OR_OUT_OF_SCOPE';
  }

  if (
    (hasLandActionSignal && (hasBuildSignal || hasEnvSignal)) ||
    (hasLandSignal && hasBuildSignal && /(vua|ket hop|nhieu thu tuc|cung luc|luon)/.test(qNoAccent)) ||
    (hasLandSignal && hasEnvSignal && /(vua|ket hop|nhieu thu tuc|cung luc|luon)/.test(qNoAccent)) ||
    (hasBuildSignal && hasEnvSignal)
  ) {
    return 'MULTI_INTENT';
  }

  if (
    /(tra cuu.*dia chinh|cung cap thong tin dat|cung cap du lieu dat|trich luc ban do|xem quy hoach|tra cuu quy hoach|du lieu dia chinh|thong tin thua dat)/.test(
      qNoAccent
    )
  ) {
    return 'LAND_INFO_REQUEST';
  }

  if (
    hasBuildSignal &&
    /(mien giay phep|mien gpxd|khong can.*giay phep|duoi\s*0?7\s*tang|duoi\s*500\s*m|thong bao khoi cong|3\.000785|ngoai khu quy hoach|nong thon)/.test(
      qNoAccent
    ) &&
    !/(nam trong khu.*quy hoach|khu do thi co quy hoach|can xin gpxd|xin giay phep xay dung)/.test(qNoAccent)
  ) {
    return 'BUILD_EXEMPT_NOTICE';
  }

  if (hasBuildSignal) {
    return 'BUILD_PERMIT_CHECK';
  }

  if (hasEnvSignal) {
    return 'ENV_REGISTRATION';
  }

  if (
    /(da co so|co so do roi|sang ten|chuyen nhuong|tang cho|thua ke|the chap|bien dong|sua thong tin|doi thong tin|dinh chinh|tach thua|hop thua|cap doi|3\.000758)/.test(
      qNoAccent
    )
  ) {
    return 'LAND_VARIATION_OR_UPDATE';
  }

  if (
    /(lan dau|chua tung co so|chua co so|chua tung lam giay chung nhan|cap so moi|cap giay chung nhan.*lan dau|co quan nao cap so|khai hoang.*chua.*so|cap so do.*moi|cong nhan quyen su dung dat|3\.000780)/.test(
      qNoAccent
    )
  ) {
    return 'FIRST_CERTIFICATE';
  }

  return 'AMBIGUOUS';
}

function parseExplicitBirthYear(qNoAccent: string): number | undefined {
  const m = qNoAccent.match(/(?:toi|minh|em|chau|be|con|me|ba|ong|cha)?\s*\bsinh\s*(?:nam\s*)?((?:19|20)\d{2})\b/);
  if (m) return Number(m[1]);
  const m2 = qNoAccent.match(/\bnam\s+sinh\s*[:=]?\s*((?:19|20)\d{2})\b/);
  return m2 ? Number(m2[1]) : undefined;
}

function parseExplicitRegistrationYear(qNoAccent: string): number | undefined {
  const cleaned = qNoAccent
    .replace(/\b(?:truoc|sau|tu)\s*(?:ngay\s*\d{1,2}\/\d{1,2}\/)?\s*(?:nam\s*)?2016\b/g, ' ')
    .replace(/\b(?:toi|minh|em|chau|be|con|me|ba|ong|cha)?\s*\bsinh\s*(?:nam\s*)?(?:19|20)\d{2}\b/g, ' ');
  const m = cleaned.match(
    /\b(?:dang\s*ky|ket\s*hon|khai\s*sinh|khai\s*tu)\b[^,.?!]{0,25}\b(?:vao\s*|hoi\s*|tu\s+)?(?:nam\s+)?((?:19|20)\d{2})\b/
  );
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
  inputFrame: ChatContextFrame,
  rawInput: string,
  wardScope?: string | null
): ContextTurnResolution {
  const result = advanceContextOnUserInputInternal(inputFrame, rawInput, wardScope);
  return {
    ...result,
    previousBotAskedQuestion: Boolean(inputFrame.lastBotAskedQuestion),
  };
}

function advanceContextOnUserInputInternal(
  inputFrame: ChatContextFrame,
  rawInput: string,
  wardScope?: string | null
): ContextTurnResolution {
  const raw = rawInput.trim();
  const parsedIntent = parseChatIntent(raw);
  const qNoAccent = parsedIntent.qNoAccent;

  // If wardScope changed mid-session, clear ward-bound confirmed facts and local scenario state.
  const wardChanged = Boolean(
    wardScope &&
      inputFrame.wardScope &&
      wardScope.trim().toLowerCase() !== inputFrame.wardScope.trim().toLowerCase()
  );
  const currentFrame: ChatContextFrame = wardChanged
    ? {
        ...createEmptyChatContextFrame(wardScope),
        turnCount: inputFrame.turnCount,
      }
    : {
        ...inputFrame,
        ...(wardScope ? { wardScope } : {}),
      };

  const detectedDocFallback =
    parsedIntent.isExplicitCorrection || parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS'
      ? null
      : detectDocumentMention(raw);
  const contextCopyDoc =
    parsedIntent.explicitProcedure.matchKind === 'NONE' &&
    parsedIntent.action === 'COPY_EXTRACT' &&
    parsedIntent.isExplicitCorrection &&
    !parsedIntent.isLostDocumentQuery &&
    !currentFrame.activeScenario &&
    currentFrame.documentInFocus?.procedureCode?.startsWith('TTHC-HT-')
      ? mapProcedureCodeToDocument('TTHC-HT-04', 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh')
      : null;
  const mentionedDoc =
    parsedIntent.explicitProcedure.matchKind === 'AMBIGUOUS'
      ? null
      : parsedIntent.explicitProcedure.primary || contextCopyDoc || detectedDocFallback;
  const requestedFact = parsedIntent.primaryFact ?? null;
  const requestedFacts =
    parsedIntent.requestedFacts.length > 0
      ? parsedIntent.requestedFacts
      : requestedFact === 'FEE' ||
          requestedFact === 'TIME' ||
          requestedFact === 'DOCUMENTS' ||
          requestedFact === 'LOCATION'
        ? [requestedFact]
        : [];

  // 1. Out-of-scope, internal stats, weather, small-talk, ward schedule, incident -> reset context cleanly
  if (
    parsedIntent.isInternalStatsQuery ||
    isOutOfScopeOrWeatherReset(raw, mentionedDoc, currentFrame) ||
    isSmallTalkOrCatalogReset(raw, mentionedDoc)
  ) {
    const reason: ContextResetReason = isSmallTalkOrCatalogReset(raw, mentionedDoc)
      ? 'SMALL_TALK'
      : 'OUT_OF_SCOPE';
    return {
      nextFrame: createEmptyChatContextFrame(wardScope ?? currentFrame.wardScope),
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: Boolean(currentFrame.documentInFocus || currentFrame.pendingQuestion || currentFrame.turnCount > 0),
      contextResetReason: reason,
    };
  }

  // 1b. Person/case switch ("cho em bé khác") -> clear previous individual slots while preserving topic if known
  if (parsedIntent.isPersonSwitch && !mentionedDoc && currentFrame.documentInFocus) {
    const clearedFacts: ConfirmedContextFacts = {
      ...(parsedIntent.conditions.timely60d !== undefined ? { timely60d: parsedIntent.conditions.timely60d } : {}),
      ...(parsedIntent.conditions.overdue !== undefined ? { overdue: parsedIntent.conditions.overdue } : {}),
    };
    const nextFrame: ChatContextFrame = {
      ...currentFrame,
      activeScenario: null,
      activeAction: parsedIntent.action !== 'GENERAL_INQUIRY' ? parsedIntent.action : currentFrame.activeAction,
      lastCorrectionDetected: false,
      requestedFact: requestedFact ?? currentFrame.requestedFact,
      requestedFacts: requestedFacts.length > 0 ? requestedFacts : currentFrame.requestedFacts,
      confirmedFacts: clearedFacts,
      pendingQuestion: null,
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: false,
      contextResetReason: 'EXPLICIT_RESET',
    };
  }

  if (/^(hoi thu tuc khac|thu tuc khac|chon thu tuc khac)[.?!\s]*$/.test(qNoAccent)) {
    const nextFrame: ChatContextFrame = {
      ...createEmptyChatContextFrame(),
      goal: 'CLARIFYING',
      pendingQuestion: 'WHICH_PROCEDURE',
      turnCount: 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: Boolean(currentFrame.documentInFocus || currentFrame.activeScenario),
      contextResetReason: 'NEW_TOPIC',
      localClarification: {
        answer: 'Bạn muốn hỏi sang thủ tục hành chính nào tại UBND xã/phường ạ?',
        pendingQuestion: 'WHICH_PROCEDURE',
        suggestions: DEFAULT_PROCEDURE_CHIPS,
      },
    };
  }

  // 2. Explicit birth year ("tôi sinh năm 2010") — NEVER treat as registrationYear
  const birthYear = parseExplicitBirthYear(qNoAccent);
  const explicitRegYear = parseExplicitRegistrationYear(qNoAccent);
  const bareYear = parseBareYear(qNoAccent);
  const contextualRegYear = parseContextualRegistrationYear(qNoAccent, currentFrame.pendingQuestion, birthYear);
  const effectiveContextualYear = bareYear ?? contextualRegYear;
  const regPeriod = detectRegistrationPeriod(qNoAccent, currentFrame.pendingQuestion);
  const civilBookStatus = detectCivilRegistryBookStatus(qNoAccent, currentFrame.pendingQuestion);
  const lookupUnavailable = detectRecordLookupUnavailable(qNoAccent);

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

  // 3. Bare year ("2010" / "năm 2010") or contextual year while waiting for REGISTRATION_YEAR (e.g. "2020 nhưng chưa tra được thông tin")
  if (effectiveContextualYear !== undefined && !mentionedDoc) {
    if (currentFrame.pendingQuestion === 'REGISTRATION_YEAR') {
      const nextConfirmed: ConfirmedContextFacts = {
        ...currentFrame.confirmedFacts,
        registrationYear: effectiveContextualYear,
        registrationPeriod: effectiveContextualYear < 2016 ? 'BEFORE_2016' : 'FROM_2016_ONWARD',
        ...(lookupUnavailable ? { recordLookupUnavailable: true } : {}),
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
        justConfirmedRegistrationYear: effectiveContextualYear,
      };
    }

    const nextFrame: ChatContextFrame = {
      ...currentFrame,
      activeScenario: null,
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
        answer: `Bạn muốn hỏi thủ tục hoặc sự kiện nào gắn với mốc năm ${effectiveContextualYear} (ví dụ năm sinh hay năm đăng ký giấy tờ) ạ?`,
        pendingQuestion: 'WHICH_PROCEDURE',
        suggestions: DEFAULT_PROCEDURE_CHIPS,
      },
    };
  }

  // 4. Answering "WHICH_PROCEDURE" while preserving a prior requestedFact (e.g. "còn phí?" -> "đăng ký khai sinh" / "tôi làm giấy khai sinh")
  if (
    mentionedDoc &&
    !currentFrame.documentInFocus &&
    currentFrame.pendingQuestion === 'WHICH_PROCEDURE' &&
    (currentFrame.requestedFact || (currentFrame.requestedFacts && currentFrame.requestedFacts.length > 0)) &&
    !requestedFact
  ) {
    const nextConfirmed: ConfirmedContextFacts = {};
    if (explicitRegYear !== undefined) {
      nextConfirmed.registrationYear = explicitRegYear;
      nextConfirmed.registrationPeriod = explicitRegYear < 2016 ? 'BEFORE_2016' : 'FROM_2016_ONWARD';
    }
    if (regPeriod) nextConfirmed.registrationPeriod = regPeriod;
    if (birthYear !== undefined) nextConfirmed.birthYear = birthYear;
    const lostKind = detectLostPaperKind(qNoAccent);
    if (lostKind) nextConfirmed.lostPaperKind = lostKind;
    if (parsedIntent.conditions.timely60d !== undefined) nextConfirmed.timely60d = parsedIntent.conditions.timely60d;
    if (parsedIntent.conditions.overdue !== undefined) nextConfirmed.overdue = parsedIntent.conditions.overdue;
    if (parsedIntent.conditions.perCopyVsWholeDossier !== undefined) {
      nextConfirmed.perCopyVsWholeDossier = parsedIntent.conditions.perCopyVsWholeDossier;
    }

    const preservedFacts =
      currentFrame.requestedFacts && currentFrame.requestedFacts.length > 0
        ? currentFrame.requestedFacts
        : currentFrame.requestedFact &&
            currentFrame.requestedFact !== 'LEGAL_BASIS' &&
            currentFrame.requestedFact !== 'ELIGIBILITY' &&
            currentFrame.requestedFact !== 'OVERVIEW'
          ? [currentFrame.requestedFact]
          : [];

    const nextFrame: ChatContextFrame = {
      goal: detectGoal(qNoAccent, currentFrame.requestedFact),
      activeScenario: null,
      activeAction: parsedIntent.action !== 'GENERAL_INQUIRY' ? parsedIntent.action : currentFrame.activeAction,
      lastCorrectionDetected: parsedIntent.isExplicitCorrection,
      ...(currentFrame.wardScope ? { wardScope: currentFrame.wardScope } : {}),
      documentInFocus: mentionedDoc,
      requestedFact: currentFrame.requestedFact,
      requestedFacts: preservedFacts,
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

  // 5. Explicit new document/procedure mention OR direct scenario trigger (extract / marriage / death / residency)
  const marriageSituationMention = detectMarriageSituationKind(qNoAccent);
  const deathSituationMention = detectDeathSituationKind(
    qNoAccent,
    raw,
    currentFrame.activeScenario === 'DEATH_REGISTRATION_SITUATION'
  );
  const deathContextCheck = stripFaceAndLostObjectPhrasesForDeath(raw.toLowerCase(), qNoAccent);
  const residencyPurposeMention = detectResidencyDocPurpose(qNoAccent);
  const residencyLocationMention = detectResidencyLocationRelation(qNoAccent);
  const certificationDocStateMention = detectCertificationDocState(qNoAccent);
  const requestForOther = detectIsRequestingForOther(qNoAccent);
  const extractEventMention = detectExtractEventKind(qNoAccent);
  const hasLandlordContext = /\b(?:chu tro|nha tro|phong tro|thue tro|o tro|thue phong|o nho|chu nha tro|chu nha cho thue)\b/.test(
    qNoAccent
  );
  const hasDirectTempVsConfirmComparison =
    /(xac nhan.*cu tru|ct07).*(tam tru|ct01)|(tam tru|ct01).*(xac nhan.*cu tru|ct07)/.test(qNoAccent);
  const hasDurationWithResidencyPlace =
    /(\b\d+\s*(?:ngay|tuan|thang)\b|duoi 30 ngay|tu 30 ngay|tren 30 ngay|hon 30 ngay)/.test(qNoAccent) &&
    /\b(?:thue|o|o nho|luu tru|tam tru|thuong tru|cung phuong|cung xa|khac phuong|khac xa|khac tinh|noi da dang ky)\b/.test(qNoAccent);
  const hasCertificationSignal = /(chung thuc|sao y|cong chung|tu viet|tu soan|tu danh may|van ban cam ket|giay cam ket|ky truc tiep truoc mat)/.test(qNoAccent);
  const hasCertificationComparison =
    /(ban sao|sao y).*chu ky|chu ky.*(ban sao|sao y)/.test(qNoAccent);
  const isStandaloneTransactionProcedure =
    /(di chuc|phan chia di san|tu choi nhan di san)/.test(qNoAccent) &&
    !/(chu ky|hop dong|giao dich)/.test(qNoAccent);
  const socialAssistanceFactsMention = detectSocialAssistanceFacts(qNoAccent);
  const hasSocialAssistanceFactMention = hasAnySocialAssistanceFact(socialAssistanceFactsMention);
  const hasLocalityFactMention =
    socialAssistanceFactsMention.socialMentionedAnGiang !== undefined ||
    socialAssistanceFactsMention.socialLocalityName !== undefined;
  const isExcludedSocialOtherFlow =
    /(mai tang|chi phi mai tang|xoa thuong tru|tu tuat|that nghiep|thai san|om dau|tai nan lao dong|rut bhxh|rut.*bao hiem xa hoi|bao hiem xa hoi\s*(mot|1)\s*lan)/.test(
      qNoAccent
    );
  const landConstructionIntentMention = !isExcludedSocialOtherFlow
    ? detectLandConstructionIntent(
        qNoAccent,
        currentFrame.activeScenario ?? null,
        raw,
        currentFrame.pendingQuestion
      )
    : undefined;
  const landConstructionSlotsMention = detectLandConstructionSlots(qNoAccent);
  const hasLandConstructionSlotsMention =
    landConstructionSlotsMention.landBuildSubject !== undefined ||
    landConstructionSlotsMention.landBuildPlanningStatus !== undefined ||
    landConstructionSlotsMention.landResidentialLegal !== undefined;
  const hasSocialAssistanceSignal =
    !isExcludedSocialOtherFlow &&
    (/(tro cap hang thang|huong tro cap|tro cap huu tri xa hoi|huu tri xa hoi|tro cap xa hoi|bao tro xa hoi|tien nguoi gia|tro cap nguoi cao tuoi|tro cap khuyet tat)/.test(
      qNoAccent
    ) ||
      (/(luong huu|bhxh|bao hiem xa hoi|ho ngheo|ho can ngheo|phung duong|khuyet tat|mau so 01|mau 01)/.test(qNoAccent) &&
        /(tro cap|duoc huong|che do|bao tro|muc huong|muc thuc nhan|nhan tien|mau so 01|\b\d{1,3}\s*tuoi\b)/.test(qNoAccent)));

  const isLostBirthTurn =
    (mentionedDoc?.procedureCode === 'TTHC-HT-01' ||
      (mentionedDoc?.procedureCode === 'TTHC-HT-04' &&
        /(ban sao giay khai sinh|ban sao khai sinh)/.test(qNoAccent))) &&
    isLostOrUnregisteredQuery(qNoAccent);

  const isMarriageScenarioTurn =
    !isLostBirthTurn &&
    Boolean(
      (mentionedDoc?.procedureCode === 'TTHC-HT-02' ||
        mentionedDoc?.procedureCode === 'TTHC-HT-09' ||
        mentionedDoc?.procedureCode === 'TTHC-HT-11' ||
        /(ket hon|hon thu|gia thu|giay doc than|chung nhan doc than|tinh trang hon nhan)/.test(qNoAccent)) &&
        marriageSituationMention &&
        requestedFact !== 'TIME' &&
        requestedFact !== 'FEE'
    );

  const isGenericDeathHowToOrDocs =
    (requestedFact === 'DOCUMENTS' &&
      deathSituationMention !== 'AT_HOME_NO_NOTICE' &&
      deathSituationMention !== 'LOST_EXTRACT' &&
      deathSituationMention !== 'DISAMBIGUATE_LOST_DOC' &&
      deathSituationMention !== 'INTERCONNECTED_ONLINE' &&
      !/(moi mat|vua mat|qua doi|nguoi nha|nguoi than|tai nha)/.test(qNoAccent)) ||
    (parsedIntent.isHowToIntent && deathSituationMention === undefined && !/(moi mat|vua mat|qua doi|nguoi nha|nguoi than|tai nha)/.test(qNoAccent)) ||
    (parsedIntent.isProxyRequest && deathSituationMention === undefined);

  const isDeathScenarioTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isGenericDeathHowToOrDocs &&
    Boolean(
      (deathContextCheck.hasExplicitDeceasedCue || deathSituationMention !== undefined) &&
        (deathSituationMention !== undefined ||
          (deathContextCheck.hasExplicitDeceasedCue &&
            !hasCertificationSignal &&
            !hasSocialAssistanceSignal)) &&
        (requestedFact !== 'TIME' || deathSituationMention === 'INTERCONNECTED_ONLINE') &&
        (requestedFact !== 'FEE' || deathSituationMention === 'LATE_REGISTRATION_FEE') &&
        (requestedFact !== 'LOCATION' || deathSituationMention === 'LOST_EXTRACT')
    );

  const isCivilExtractTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isDeathScenarioTurn &&
    Boolean(
      (mentionedDoc?.procedureCode === 'TTHC-HT-04' ||
        /(trich luc|cap ban sao ho tich)/.test(qNoAccent)) &&
        requestedFact !== 'TIME' &&
        requestedFact !== 'FEE' &&
        requestedFact !== 'LOCATION' &&
        (requestedFact !== 'DOCUMENTS' || requestForOther || lookupUnavailable || parsedIntent.isLostDocumentQuery) &&
        !(parsedIntent.isHowToIntent && !requestForOther && !lookupUnavailable && !parsedIntent.isLostDocumentQuery) &&
        !(parsedIntent.isRemoteRequest && !requestForOther && !lookupUnavailable)
    );

  const isResidencyScenarioTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isDeathScenarioTurn &&
    !isCivilExtractTurn &&
    Boolean(
      ((hasLandlordContext &&
        (/(cu tru|tam tru|luu tru|ct07|ct01|ho khau|giay to|khong ky|hop dong|dang ky|xac nhan|can lam gi|giay gi|yeu cau)/.test(
          qNoAccent
        ) ||
          residencyPurposeMention !== undefined ||
          residencyLocationMention !== undefined)) ||
        hasDirectTempVsConfirmComparison ||
        hasDurationWithResidencyPlace ||
        (residencyPurposeMention === 'CONFIRM_CURRENT_RESIDENCE_CT07' && /(cu tru|noi o|tam tru)/.test(qNoAccent)) ||
        (currentFrame.activeScenario === 'LANDLORD_RESIDENCY_DOCS' &&
          (residencyPurposeMention !== undefined || residencyLocationMention !== undefined))) &&
        requestedFact !== 'TIME' &&
        requestedFact !== 'FEE' &&
        requestedFact !== 'LOCATION'
    );

  const isStandalonePhotocopyVneidTurn =
    certificationDocStateMention === 'PHOTOCOPY_WITH_VNEID_OR_DB' &&
    /(photocopy|\bphoto\b|ban chup|anh chup|chung thuc|sao y|ban sao)/.test(qNoAccent);

  const hasCertificationTimeCutoff =
    certificationDocStateMention === 'HAS_ORIGINAL_VALID' && /(15h|sau 15 gio|buoi chieu)/.test(qNoAccent);

  const isCertificationScenarioTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isDeathScenarioTurn &&
    !isCivilExtractTurn &&
    !isResidencyScenarioTurn &&
    !isStandaloneTransactionProcedure &&
    Boolean(
      ((hasCertificationSignal &&
        (certificationDocStateMention !== undefined || hasCertificationComparison)) ||
        isStandalonePhotocopyVneidTurn ||
        (currentFrame.activeScenario === 'CERTIFICATION_DOC_SITUATION' &&
          certificationDocStateMention !== undefined)) &&
        (requestedFact !== 'TIME' || hasCertificationTimeCutoff) &&
        requestedFact !== 'FEE' &&
        requestedFact !== 'LOCATION'
    );

  const isSocialAssistanceFollowUpData =
    currentFrame.activeScenario === 'SOCIAL_ASSISTANCE_ELIGIBILITY' &&
    hasSocialAssistanceFactMention &&
    !/(le phi|phi thu tuc|bao nhieu ngay|mat bao lau|nop o dau)/.test(qNoAccent);

  const isGenericSocialHowTo =
    parsedIntent.isHowToIntent &&
    !hasSocialAssistanceFactMention &&
    !/(co duoc khong|du dieu kien|ho ngheo|khuyet tat|luong huu|\d+\s*tuoi)/.test(qNoAccent);

  const isSocialAssistanceScenarioTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isDeathScenarioTurn &&
    !isCivilExtractTurn &&
    !isResidencyScenarioTurn &&
    !isCertificationScenarioTurn &&
    !isExcludedSocialOtherFlow &&
    !isGenericSocialHowTo &&
    Boolean(
      ((hasSocialAssistanceSignal &&
        requestedFact !== 'TIME' &&
        requestedFact !== 'DOCUMENTS' &&
        (requestedFact !== 'FEE' ||
          (hasSocialAssistanceFactMention && !/(le phi|phi thu tuc|phi lam ho so)/.test(qNoAccent))) &&
        requestedFact !== 'LOCATION') ||
        isSocialAssistanceFollowUpData)
    );

  const isLandConstructionFollowUpData =
    currentFrame.activeScenario === 'LAND_CONSTRUCTION_SITUATION' &&
    (landConstructionIntentMention !== undefined || hasLocalityFactMention || hasLandConstructionSlotsMention);

  const isCleanLandFaqControl =
    !isLandConstructionFollowUpData &&
    (requestedFact === 'TIME' || requestedFact === 'FEE' || requestedFact === 'DOCUMENTS' || requestedFact === 'LOCATION') &&
    landConstructionIntentMention !== 'MULTI_INTENT' &&
    landConstructionIntentMention !== 'LAND_DISPUTE_OR_OUT_OF_SCOPE' &&
    landConstructionIntentMention !== 'LAND_CONTRACT_DISPUTE' &&
    landConstructionIntentMention !== 'LAND_INFO_REQUEST' &&
    !/(lan dau|chua tung co so|chua co so|chua tung lam giay chung nhan|khai hoang|da co so|sang ten|chuyen nhuong|tang cho|thua ke|mien|khong can.*giay phep|co can.*giay phep|duoi\s*0?7\s*tang|500\s*m|nong thon|khu quy hoach|quy che.*kien truc|xin gpxd|xin giay phep|phat sinh chat thai|an giang|ho chi minh|ha noi|can tho|dong nai)/.test(
      qNoAccent
    );

  const isLandConstructionScenarioTurn =
    !isLostBirthTurn &&
    !isMarriageScenarioTurn &&
    !isDeathScenarioTurn &&
    !isCivilExtractTurn &&
    !isResidencyScenarioTurn &&
    !isCertificationScenarioTurn &&
    !isSocialAssistanceScenarioTurn &&
    !isExcludedSocialOtherFlow &&
    Boolean(
      (landConstructionIntentMention !== undefined && !isCleanLandFaqControl) ||
        isLandConstructionFollowUpData
    );

  if (
    mentionedDoc ||
    isMarriageScenarioTurn ||
    isDeathScenarioTurn ||
    isCivilExtractTurn ||
    isResidencyScenarioTurn ||
    isCertificationScenarioTurn ||
    isSocialAssistanceScenarioTurn ||
    isLandConstructionScenarioTurn
  ) {
    const resolvedMentionDoc: DocumentInFocus | null =
      (isResidencyScenarioTurn && residencyPurposeMention === 'STAY_NOTICE_UNDER_30D'
        ? {
            procedureCode: 'TTHC-CR-06',
            procedureName: 'Thông báo lưu trú',
            documentType: 'Thông báo lưu trú',
          }
        : isCertificationScenarioTurn && certificationDocStateMention === 'SELF_WRITTEN_FOR_SIGNATURE'
          ? {
              procedureCode: 'TTHC-CT-02',
              procedureName: 'Thủ tục Chứng thực chữ ký trong các giấy tờ, văn bản',
              documentType: 'Văn bản chứng thực chữ ký',
            }
          : mentionedDoc) ||
      (isMarriageScenarioTurn
        ? {
            procedureCode: 'TTHC-HT-02',
            procedureName: 'Thủ tục đăng ký kết hôn',
            documentType: 'Giấy chứng nhận kết hôn',
          }
        : isDeathScenarioTurn
          ? {
              procedureCode: 'TTHC-HT-13',
              procedureName: 'Thủ tục Đăng ký khai tử (trong nước)',
              documentType: 'Giấy chứng tử / trích lục khai tử',
            }
          : isCivilExtractTurn
            ? {
                procedureCode: 'TTHC-HT-04',
                procedureName: 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh',
                documentType: 'Bản sao trích lục hộ tịch',
              }
            : isResidencyScenarioTurn
              ? {
                  procedureCode:
                    residencyPurposeMention === 'CONFIRM_CURRENT_RESIDENCE_CT07' ? 'TTHC-CR-08' : 'TTHC-CR-03',
                  procedureName:
                    residencyPurposeMention === 'CONFIRM_CURRENT_RESIDENCE_CT07'
                      ? 'Thủ tục xác nhận thông tin về cư trú (CT07)'
                      : 'Thủ tục đăng ký tạm trú',
                  documentType:
                    residencyPurposeMention === 'CONFIRM_CURRENT_RESIDENCE_CT07'
                      ? 'Giấy xác nhận thông tin về cư trú (CT07)'
                      : 'Hồ sơ đăng ký tạm trú (CT01)',
                }
              : isCertificationScenarioTurn
                ? {
                    procedureCode: 'TTHC-CT-01',
                    procedureName: 'Thủ tục Chứng thực bản sao từ bản chính',
                    documentType: 'Bản sao chứng thực',
                  }
                : isSocialAssistanceScenarioTurn
                  ? {
                      procedureCode: 'TTHC-BT-01',
                      procedureName: 'Thủ tục trợ cấp xã hội hằng tháng / Trợ cấp hưu trí xã hội',
                      documentType: 'Hồ sơ bảo trợ xã hội / hưu trí xã hội',
                    }
                  : isLandConstructionScenarioTurn
                    ? landConstructionIntentMention === 'ENV_REGISTRATION'
                      ? {
                          procedureCode: 'TTHC-MT-01',
                          procedureName: 'Đăng ký môi trường cấp xã',
                          documentType: 'Hồ sơ đăng ký môi trường',
                        }
                      : landConstructionIntentMention === 'BUILD_EXEMPT_NOTICE'
                        ? {
                            procedureCode: 'TTHC-XD-02',
                            procedureName: 'Thông báo khởi công / Miễn giấy phép xây dựng nhà ở riêng lẻ',
                            documentType: 'Thông báo khởi công xây dựng',
                          }
                        : landConstructionIntentMention === 'BUILD_PERMIT_CHECK'
                          ? {
                              procedureCode: 'TTHC-XD-01',
                              procedureName: 'Cấp giấy phép xây dựng nhà ở riêng lẻ',
                              documentType: 'Hồ sơ cấp giấy phép xây dựng',
                            }
                          : landConstructionIntentMention === 'FIRST_CERTIFICATE'
                            ? {
                                procedureCode: 'TTHC-DC-02',
                                procedureName: 'Đăng ký đất đai, tài sản gắn liền với đất, cấp GCN lần đầu',
                                documentType: 'Hồ sơ cấp Giấy chứng nhận lần đầu',
                              }
                            : {
                                procedureCode: 'TTHC-DC-01',
                                procedureName: 'Đăng ký biến động quyền sử dụng đất / tài sản gắn liền với đất',
                                documentType: 'Hồ sơ đăng ký biến động đất đai',
                              }
                    : null);

    let nextScenario: ActiveChatScenario = null;
    if (isLostBirthTurn) nextScenario = 'LOST_BIRTH_CERTIFICATE';
    else if (isMarriageScenarioTurn) nextScenario = 'MARRIAGE_SITUATION';
    else if (isDeathScenarioTurn) nextScenario = 'DEATH_REGISTRATION_SITUATION';
    else if (isCivilExtractTurn) nextScenario = 'CIVIL_EXTRACT';
    else if (isResidencyScenarioTurn) nextScenario = 'LANDLORD_RESIDENCY_DOCS';
    else if (isCertificationScenarioTurn) nextScenario = 'CERTIFICATION_DOC_SITUATION';
    else if (isSocialAssistanceScenarioTurn) nextScenario = 'SOCIAL_ASSISTANCE_ELIGIBILITY';
    else if (isLandConstructionScenarioTurn) nextScenario = 'LAND_CONSTRUCTION_SITUATION';

    // Preserve active multi-turn scenario when follow-up mentions a related doc word (e.g. "mất trích lục" inside MARRIAGE/DEATH)
    if (currentFrame.activeScenario === 'LOST_BIRTH_CERTIFICATE' && isLostBirthTurn) {
      nextScenario = 'LOST_BIRTH_CERTIFICATE';
    } else if (
      currentFrame.activeScenario === 'CIVIL_EXTRACT' &&
      (isCivilExtractTurn || extractEventMention !== undefined || requestForOther || lookupUnavailable) &&
      requestedFact !== 'TIME' &&
      requestedFact !== 'FEE' &&
      !isMarriageScenarioTurn &&
      !isDeathScenarioTurn &&
      !isLostBirthTurn
    ) {
      nextScenario = 'CIVIL_EXTRACT';
    } else if (
      currentFrame.activeScenario === 'MARRIAGE_SITUATION' &&
      isLostOrUnregisteredQuery(qNoAccent) &&
      marriageSituationMention === 'LOST_CERTIFICATE'
    ) {
      nextScenario = 'MARRIAGE_SITUATION';
    } else if (
      currentFrame.activeScenario === 'DEATH_REGISTRATION_SITUATION' &&
      (isDeathScenarioTurn || /(trich luc khai tu|mat trich luc)/.test(qNoAccent))
    ) {
      nextScenario = 'DEATH_REGISTRATION_SITUATION';
    }

    const sameScenarioFamily = Boolean(nextScenario && currentFrame.activeScenario === nextScenario);
    const sameDocCheck =
      resolvedMentionDoc && currentFrame.documentInFocus
        ? isSameDocument(currentFrame.documentInFocus, resolvedMentionDoc)
        : false;
    const isLostScenarioCompatible =
      nextScenario === 'LOST_BIRTH_CERTIFICATE' &&
      currentFrame.activeScenario === 'LOST_BIRTH_CERTIFICATE';

    const switching = Boolean(
      currentFrame.documentInFocus &&
        !sameDocCheck &&
        !sameScenarioFamily &&
        !isLostScenarioCompatible
    );

    const baseConfirmed: ConfirmedContextFacts =
      switching || !nextScenario || !sameScenarioFamily ? {} : { ...currentFrame.confirmedFacts };
    if (
      nextScenario === 'SOCIAL_ASSISTANCE_ELIGIBILITY' &&
      socialAssistanceFactsMention.socialSubjectRole &&
      currentFrame.confirmedFacts.socialSubjectRole &&
      socialAssistanceFactsMention.socialSubjectRole !== currentFrame.confirmedFacts.socialSubjectRole
    ) {
      delete baseConfirmed.socialAge;
      delete baseConfirmed.socialHasPensionOrBhxh;
      delete baseConfirmed.socialPensionAmountVnd;
      delete baseConfirmed.socialPensionRelation;
      delete baseConfirmed.socialHouseholdType;
      delete baseConfirmed.socialNoCaregiver;
      delete baseConfirmed.socialCaregiverReceivingAllowance;
      delete baseConfirmed.socialDisabilityLevel;
    }
    if (explicitRegYear !== undefined) {
      baseConfirmed.registrationYear = explicitRegYear;
      baseConfirmed.registrationPeriod = explicitRegYear < 2016 ? 'BEFORE_2016' : 'FROM_2016_ONWARD';
    }
    if (regPeriod) baseConfirmed.registrationPeriod = regPeriod;
    if (birthYear !== undefined) baseConfirmed.birthYear = birthYear;
    const lostKind = detectLostPaperKind(qNoAccent);
    if (lostKind) baseConfirmed.lostPaperKind = lostKind;
    if (civilBookStatus !== undefined) baseConfirmed.hasCivilRegistryBook = civilBookStatus;
    if (lookupUnavailable) baseConfirmed.recordLookupUnavailable = true;
    if (requestForOther) baseConfirmed.isRequestingForOther = true;
    if (extractEventMention) baseConfirmed.extractEventKind = extractEventMention;
    if (marriageSituationMention) baseConfirmed.marriageSituation = marriageSituationMention;
    const bothAlive = detectBothSpousesAlive(qNoAccent, currentFrame.pendingQuestion);
    if (bothAlive !== undefined) baseConfirmed.bothSpousesAlive = bothAlive;
    if (deathSituationMention) baseConfirmed.deathSituation = deathSituationMention;
    if (residencyPurposeMention) {
      if (residencyPurposeMention !== baseConfirmed.residencyPurpose && !residencyLocationMention) {
        delete baseConfirmed.residencyLocationRelation;
      }
      baseConfirmed.residencyPurpose = residencyPurposeMention;
    }
    if (residencyLocationMention) baseConfirmed.residencyLocationRelation = residencyLocationMention;
    if (certificationDocStateMention) baseConfirmed.certificationDocState = certificationDocStateMention;
    if (socialAssistanceFactsMention.socialSubjectRole !== undefined) {
      baseConfirmed.socialSubjectRole = socialAssistanceFactsMention.socialSubjectRole;
    }
    if (socialAssistanceFactsMention.socialAge !== undefined) {
      baseConfirmed.socialAge = socialAssistanceFactsMention.socialAge;
    }
    if (socialAssistanceFactsMention.socialHasPensionOrBhxh !== undefined) {
      if (socialAssistanceFactsMention.socialHasPensionOrBhxh === false) {
        delete baseConfirmed.socialPensionAmountVnd;
        delete baseConfirmed.socialPensionRelation;
      }
      baseConfirmed.socialHasPensionOrBhxh = socialAssistanceFactsMention.socialHasPensionOrBhxh;
    }
    if (socialAssistanceFactsMention.socialPensionAmountVnd !== undefined) {
      baseConfirmed.socialPensionAmountVnd = socialAssistanceFactsMention.socialPensionAmountVnd;
    }
    if (socialAssistanceFactsMention.socialPensionRelation !== undefined) {
      baseConfirmed.socialPensionRelation = socialAssistanceFactsMention.socialPensionRelation;
    }
    if (socialAssistanceFactsMention.socialHouseholdType !== undefined) {
      baseConfirmed.socialHouseholdType = socialAssistanceFactsMention.socialHouseholdType;
    }
    if (socialAssistanceFactsMention.socialNoCaregiver !== undefined) {
      baseConfirmed.socialNoCaregiver = socialAssistanceFactsMention.socialNoCaregiver;
    }
    if (socialAssistanceFactsMention.socialCaregiverReceivingAllowance !== undefined) {
      baseConfirmed.socialCaregiverReceivingAllowance = socialAssistanceFactsMention.socialCaregiverReceivingAllowance;
    }
    if (socialAssistanceFactsMention.socialDisabilityLevel !== undefined) {
      baseConfirmed.socialDisabilityLevel = socialAssistanceFactsMention.socialDisabilityLevel;
      delete baseConfirmed.socialDisabilityPendingCertificate;
    }
    if (socialAssistanceFactsMention.socialDisabilityPendingCertificate !== undefined) {
      baseConfirmed.socialDisabilityPendingCertificate = socialAssistanceFactsMention.socialDisabilityPendingCertificate;
    }
    if (socialAssistanceFactsMention.socialMentionedAnGiang !== undefined) {
      baseConfirmed.socialMentionedAnGiang = socialAssistanceFactsMention.socialMentionedAnGiang;
    }
    if (socialAssistanceFactsMention.socialLocalityName !== undefined) {
      baseConfirmed.socialLocalityName = socialAssistanceFactsMention.socialLocalityName;
    }
    if (landConstructionIntentMention !== undefined) {
      baseConfirmed.landConstructionIntent = landConstructionIntentMention;
    }
    if (landConstructionSlotsMention.landBuildSubject !== undefined) {
      baseConfirmed.landBuildSubject = landConstructionSlotsMention.landBuildSubject;
    }
    if (landConstructionSlotsMention.landBuildPlanningStatus !== undefined) {
      baseConfirmed.landBuildPlanningStatus = landConstructionSlotsMention.landBuildPlanningStatus;
    }
    if (landConstructionSlotsMention.landResidentialLegal !== undefined) {
      baseConfirmed.landResidentialLegal = landConstructionSlotsMention.landResidentialLegal;
    }
    if (parsedIntent.conditions.timely60d !== undefined) {
      baseConfirmed.timely60d = parsedIntent.conditions.timely60d;
    }
    if (parsedIntent.conditions.overdue !== undefined) {
      baseConfirmed.overdue = parsedIntent.conditions.overdue;
    }
    if (parsedIntent.conditions.perCopyVsWholeDossier !== undefined) {
      baseConfirmed.perCopyVsWholeDossier = parsedIntent.conditions.perCopyVsWholeDossier;
    }
    if (parsedIntent.conditions.residencyDays !== undefined) {
      baseConfirmed.residencyDays = parsedIntent.conditions.residencyDays;
    }
    if (parsedIntent.conditions.hasForeignElement !== undefined) {
      baseConfirmed.hasForeignElement = parsedIntent.conditions.hasForeignElement;
    }
    if (parsedIntent.isProxyRequest) {
      baseConfirmed.isProxyRequest = true;
    }
    if (parsedIntent.isRemoteRequest) {
      baseConfirmed.isRemoteRequest = true;
    }

    const isCopyOrExplicitSwitch =
      switching || parsedIntent.isExplicitCorrection;
    // Naming the procedure again can start a general HOW_TO or inquiry within the same topic.
    // Carry a previous requested field ONLY when answering an open clarification, continuing a scenario,
    // or refining a condition on the currently open fact question without starting a new HOW_TO/proxy/remote intent.
    const addsCondition = Object.values(parsedIntent.conditions).some((value) => value !== undefined);
    const isAnsweringOpenClarification = Boolean(currentFrame.pendingQuestion);
    const isPureConditionRefinement =
      !isCopyOrExplicitSwitch &&
      !parsedIntent.isHowToIntent &&
      !parsedIntent.isProxyRequest &&
      !parsedIntent.isRemoteRequest &&
      !nextScenario &&
      sameDocCheck &&
      addsCondition &&
      Boolean(currentFrame.requestedFact);
    const keepPreviousFact =
      !isCopyOrExplicitSwitch &&
      !parsedIntent.isHowToIntent &&
      !parsedIntent.isProxyRequest &&
      !parsedIntent.isRemoteRequest &&
      (sameScenarioFamily || isAnsweringOpenClarification || isPureConditionRefinement);
    const nextRequestedFact =
      (nextScenario === 'SOCIAL_ASSISTANCE_ELIGIBILITY' && isSocialAssistanceFollowUpData) ||
      (nextScenario === 'LAND_CONSTRUCTION_SITUATION' && isLandConstructionFollowUpData)
        ? null
        : requestedFact ?? (keepPreviousFact ? currentFrame.requestedFact : null);
    const nextRequestedFacts =
      requestedFacts.length > 0
        ? requestedFacts
        : nextRequestedFact &&
            nextRequestedFact !== 'LEGAL_BASIS' &&
            nextRequestedFact !== 'ELIGIBILITY' &&
            nextRequestedFact !== 'OVERVIEW' &&
            keepPreviousFact
          ? (currentFrame.requestedFacts && currentFrame.requestedFacts.length > 0
              ? currentFrame.requestedFacts
              : [nextRequestedFact])
          : [];

    const nextFrame: ChatContextFrame = {
      goal: detectGoal(qNoAccent, requestedFact),
      activeScenario: nextScenario,
      activeAction: parsedIntent.action,
      lastCorrectionDetected: parsedIntent.isExplicitCorrection,
      ...(currentFrame.wardScope ? { wardScope: currentFrame.wardScope } : {}),
      documentInFocus: resolvedMentionDoc,
      requestedFact: nextRequestedFact,
      requestedFacts: nextRequestedFacts,
      confirmedFacts: baseConfirmed,
      pendingQuestion: null,
      turnCount: currentFrame.turnCount + 1,
    };
    return {
      nextFrame,
      outboundQuery: raw,
      effectiveQuery: raw,
      topicSwitched: isCopyOrExplicitSwitch,
      contextResetReason: isCopyOrExplicitSwitch ? 'NEW_TOPIC' : undefined,
    };
  }

  // 6. Follow-up fact query with NO document mentioned ("còn phí?", "mất bao lâu?", "nộp ở đâu?")
  if (
    requestedFact &&
    !isLostOrUnregisteredQuery(qNoAccent) &&
    !(
      currentFrame.activeScenario === 'DEATH_REGISTRATION_SITUATION' &&
      deathSituationMention === 'LATE_REGISTRATION_FEE'
    )
  ) {
    if (currentFrame.documentInFocus) {
      const nextFrame: ChatContextFrame = {
        ...currentFrame,
        activeScenario: null,
        activeAction:
          parsedIntent.action !== 'GENERAL_INQUIRY' ? parsedIntent.action : currentFrame.activeAction,
        lastCorrectionDetected: parsedIntent.isExplicitCorrection,
        goal: detectGoal(qNoAccent, requestedFact),
        requestedFact,
        requestedFacts,
        confirmedFacts: {
          ...currentFrame.confirmedFacts,
          ...(parsedIntent.conditions.timely60d !== undefined ? { timely60d: parsedIntent.conditions.timely60d } : {}),
          ...(parsedIntent.conditions.overdue !== undefined ? { overdue: parsedIntent.conditions.overdue } : {}),
          ...(parsedIntent.conditions.perCopyVsWholeDossier !== undefined ? { perCopyVsWholeDossier: parsedIntent.conditions.perCopyVsWholeDossier } : {}),
        },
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
      ...createEmptyChatContextFrame(currentFrame.wardScope),
      goal: 'CLARIFYING',
      activeAction: parsedIntent.action,
      lastCorrectionDetected: parsedIntent.isExplicitCorrection,
      requestedFact,
      requestedFacts,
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

  // 7. Follow-up providing lost paper kind, registration period, book status, lookup status, marriage/death slot, or year within active context
  const lostKind = detectLostPaperKind(qNoAccent);
  const bothAlive = detectBothSpousesAlive(qNoAccent, currentFrame.pendingQuestion);
  const isActiveScenario = Boolean(currentFrame.activeScenario);
  if (
    lostKind ||
    explicitRegYear !== undefined ||
    regPeriod !== undefined ||
    civilBookStatus !== undefined ||
    bothAlive !== undefined ||
    (isActiveScenario &&
      (lookupUnavailable ||
        requestForOther ||
        extractEventMention !== undefined ||
        marriageSituationMention !== undefined ||
        deathSituationMention !== undefined ||
        residencyPurposeMention !== undefined ||
        residencyLocationMention !== undefined ||
        certificationDocStateMention !== undefined ||
        hasSocialAssistanceFactMention ||
        landConstructionIntentMention !== undefined ||
        (currentFrame.activeScenario === 'LAND_CONSTRUCTION_SITUATION' &&
          (hasLocalityFactMention || hasLandConstructionSlotsMention))))
  ) {
    const nextConfirmed: ConfirmedContextFacts = { ...currentFrame.confirmedFacts };
    if (lostKind) nextConfirmed.lostPaperKind = lostKind;
    if (explicitRegYear !== undefined) {
      nextConfirmed.registrationYear = explicitRegYear;
      nextConfirmed.registrationPeriod = explicitRegYear < 2016 ? 'BEFORE_2016' : 'FROM_2016_ONWARD';
    }
    if (regPeriod !== undefined) nextConfirmed.registrationPeriod = regPeriod;
    if (civilBookStatus !== undefined) nextConfirmed.hasCivilRegistryBook = civilBookStatus;
    if (lookupUnavailable) nextConfirmed.recordLookupUnavailable = true;
    if (requestForOther) nextConfirmed.isRequestingForOther = true;
    if (extractEventMention) nextConfirmed.extractEventKind = extractEventMention;
    if (marriageSituationMention) nextConfirmed.marriageSituation = marriageSituationMention;
    if (bothAlive !== undefined) nextConfirmed.bothSpousesAlive = bothAlive;
    if (deathSituationMention) nextConfirmed.deathSituation = deathSituationMention;
    if (residencyPurposeMention) {
      if (residencyPurposeMention !== nextConfirmed.residencyPurpose && !residencyLocationMention) {
        delete nextConfirmed.residencyLocationRelation;
      }
      nextConfirmed.residencyPurpose = residencyPurposeMention;
    }
    if (residencyLocationMention) nextConfirmed.residencyLocationRelation = residencyLocationMention;
    if (certificationDocStateMention) nextConfirmed.certificationDocState = certificationDocStateMention;
    if (
      currentFrame.activeScenario === 'SOCIAL_ASSISTANCE_ELIGIBILITY' &&
      socialAssistanceFactsMention.socialSubjectRole &&
      currentFrame.confirmedFacts.socialSubjectRole &&
      socialAssistanceFactsMention.socialSubjectRole !== currentFrame.confirmedFacts.socialSubjectRole
    ) {
      delete nextConfirmed.socialAge;
      delete nextConfirmed.socialHasPensionOrBhxh;
      delete nextConfirmed.socialPensionAmountVnd;
      delete nextConfirmed.socialPensionRelation;
      delete nextConfirmed.socialHouseholdType;
      delete nextConfirmed.socialNoCaregiver;
      delete nextConfirmed.socialCaregiverReceivingAllowance;
      delete nextConfirmed.socialDisabilityLevel;
    }
    if (socialAssistanceFactsMention.socialSubjectRole !== undefined) {
      nextConfirmed.socialSubjectRole = socialAssistanceFactsMention.socialSubjectRole;
    }
    if (socialAssistanceFactsMention.socialAge !== undefined) {
      nextConfirmed.socialAge = socialAssistanceFactsMention.socialAge;
    }
    if (socialAssistanceFactsMention.socialHasPensionOrBhxh !== undefined) {
      if (socialAssistanceFactsMention.socialHasPensionOrBhxh === false) {
        delete nextConfirmed.socialPensionAmountVnd;
        delete nextConfirmed.socialPensionRelation;
      }
      nextConfirmed.socialHasPensionOrBhxh = socialAssistanceFactsMention.socialHasPensionOrBhxh;
    }
    if (socialAssistanceFactsMention.socialPensionAmountVnd !== undefined) {
      nextConfirmed.socialPensionAmountVnd = socialAssistanceFactsMention.socialPensionAmountVnd;
    }
    if (socialAssistanceFactsMention.socialPensionRelation !== undefined) {
      nextConfirmed.socialPensionRelation = socialAssistanceFactsMention.socialPensionRelation;
    }
    if (socialAssistanceFactsMention.socialHouseholdType !== undefined) {
      nextConfirmed.socialHouseholdType = socialAssistanceFactsMention.socialHouseholdType;
    }
    if (socialAssistanceFactsMention.socialNoCaregiver !== undefined) {
      nextConfirmed.socialNoCaregiver = socialAssistanceFactsMention.socialNoCaregiver;
    }
    if (socialAssistanceFactsMention.socialCaregiverReceivingAllowance !== undefined) {
      nextConfirmed.socialCaregiverReceivingAllowance = socialAssistanceFactsMention.socialCaregiverReceivingAllowance;
    }
    if (socialAssistanceFactsMention.socialDisabilityLevel !== undefined) {
      nextConfirmed.socialDisabilityLevel = socialAssistanceFactsMention.socialDisabilityLevel;
      delete nextConfirmed.socialDisabilityPendingCertificate;
    }
    if (socialAssistanceFactsMention.socialDisabilityPendingCertificate !== undefined) {
      nextConfirmed.socialDisabilityPendingCertificate = socialAssistanceFactsMention.socialDisabilityPendingCertificate;
    }
    if (socialAssistanceFactsMention.socialMentionedAnGiang !== undefined) {
      nextConfirmed.socialMentionedAnGiang = socialAssistanceFactsMention.socialMentionedAnGiang;
    }
    if (socialAssistanceFactsMention.socialLocalityName !== undefined) {
      nextConfirmed.socialLocalityName = socialAssistanceFactsMention.socialLocalityName;
    }
    if (landConstructionIntentMention !== undefined) {
      nextConfirmed.landConstructionIntent = landConstructionIntentMention;
    }
    if (landConstructionSlotsMention.landBuildSubject !== undefined) {
      nextConfirmed.landBuildSubject = landConstructionSlotsMention.landBuildSubject;
    }
    if (landConstructionSlotsMention.landBuildPlanningStatus !== undefined) {
      nextConfirmed.landBuildPlanningStatus = landConstructionSlotsMention.landBuildPlanningStatus;
    }
    if (landConstructionSlotsMention.landResidentialLegal !== undefined) {
      nextConfirmed.landResidentialLegal = landConstructionSlotsMention.landResidentialLegal;
    }

    const clearedPending =
      (lostKind && currentFrame.pendingQuestion === 'LOST_PAPER_KIND') ||
      ((explicitRegYear !== undefined || regPeriod !== undefined) &&
        currentFrame.pendingQuestion === 'REGISTRATION_YEAR') ||
      (civilBookStatus !== undefined && currentFrame.pendingQuestion === 'CIVIL_REGISTRY_BOOK_STATUS') ||
      (bothAlive !== undefined && currentFrame.pendingQuestion === 'MARRIAGE_BOTH_ALIVE_STATUS') ||
      (marriageSituationMention !== undefined && currentFrame.pendingQuestion === 'MARRIAGE_SITUATION_KIND') ||
      (deathSituationMention !== undefined && currentFrame.pendingQuestion === 'DEATH_SITUATION_KIND') ||
      (residencyPurposeMention !== undefined && currentFrame.pendingQuestion === 'RESIDENCY_DOC_PURPOSE') ||
      (residencyLocationMention !== undefined && currentFrame.pendingQuestion === 'RESIDENCY_LOCATION_RELATION') ||
      (certificationDocStateMention !== undefined && currentFrame.pendingQuestion === 'CERTIFICATION_DOC_STATE') ||
      (hasSocialAssistanceFactMention && currentFrame.pendingQuestion === 'SOCIAL_ASSISTANCE_PROFILE') ||
      (landConstructionIntentMention !== undefined &&
        landConstructionIntentMention !== 'AMBIGUOUS' &&
        landConstructionIntentMention !== 'MULTI_INTENT' &&
        currentFrame.pendingQuestion === 'LAND_CONSTRUCTION_SCOPE') ||
      ((extractEventMention !== undefined || requestForOther || lookupUnavailable) &&
        currentFrame.pendingQuestion === 'EXTRACT_EVENT_OR_RECORD_STATUS')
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

  // 6b. Follow-up without procedure name changing intent to HOW_TO / PROXY_OR_REMOTE, or refining condition on open fact
  if (currentFrame.documentInFocus && !requestedFact) {
    if (parsedIntent.isHowToIntent || parsedIntent.isProxyRequest || parsedIntent.isRemoteRequest) {
      const nextConfirmed: ConfirmedContextFacts = {
        ...currentFrame.confirmedFacts,
        ...(parsedIntent.conditions.timely60d !== undefined ? { timely60d: parsedIntent.conditions.timely60d } : {}),
        ...(parsedIntent.conditions.overdue !== undefined ? { overdue: parsedIntent.conditions.overdue } : {}),
        ...(parsedIntent.conditions.perCopyVsWholeDossier !== undefined
          ? { perCopyVsWholeDossier: parsedIntent.conditions.perCopyVsWholeDossier }
          : {}),
        ...(parsedIntent.isProxyRequest ? { isProxyRequest: true } : {}),
        ...(parsedIntent.isRemoteRequest ? { isRemoteRequest: true } : {}),
      };
      if (parsedIntent.conditions.timely60d === true) delete nextConfirmed.overdue;
      if (parsedIntent.conditions.overdue === true) delete nextConfirmed.timely60d;
      return {
        nextFrame: {
          ...currentFrame,
          activeScenario: null,
          activeAction:
            parsedIntent.action !== 'GENERAL_INQUIRY' ? parsedIntent.action : currentFrame.activeAction,
          lastCorrectionDetected: parsedIntent.isExplicitCorrection,
          goal: 'PROCEDURE_INFO',
          requestedFact: null,
          requestedFacts: [],
          confirmedFacts: nextConfirmed,
          pendingQuestion: null,
          turnCount: currentFrame.turnCount + 1,
        },
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
      };
    }

    if (parsedIntent.isConditionOnlyFollowUp && currentFrame.requestedFact) {
      const nextConfirmed: ConfirmedContextFacts = {
        ...currentFrame.confirmedFacts,
        ...(parsedIntent.conditions.timely60d !== undefined ? { timely60d: parsedIntent.conditions.timely60d } : {}),
        ...(parsedIntent.conditions.overdue !== undefined ? { overdue: parsedIntent.conditions.overdue } : {}),
        ...(parsedIntent.conditions.perCopyVsWholeDossier !== undefined
          ? { perCopyVsWholeDossier: parsedIntent.conditions.perCopyVsWholeDossier }
          : {}),
        ...(parsedIntent.conditions.residencyDays !== undefined
          ? { residencyDays: parsedIntent.conditions.residencyDays }
          : {}),
        ...(parsedIntent.conditions.hasForeignElement !== undefined
          ? { hasForeignElement: parsedIntent.conditions.hasForeignElement }
          : {}),
      };
      if (parsedIntent.conditions.timely60d === true) delete nextConfirmed.overdue;
      if (parsedIntent.conditions.overdue === true) delete nextConfirmed.timely60d;
      const preservedFacts =
        currentFrame.requestedFacts && currentFrame.requestedFacts.length > 0
          ? currentFrame.requestedFacts
          : currentFrame.requestedFact === 'FEE' ||
              currentFrame.requestedFact === 'TIME' ||
              currentFrame.requestedFact === 'DOCUMENTS' ||
              currentFrame.requestedFact === 'LOCATION'
            ? [currentFrame.requestedFact]
            : [];
      return {
        nextFrame: {
          ...currentFrame,
          activeScenario: null,
          confirmedFacts: nextConfirmed,
          requestedFacts: preservedFacts,
          pendingQuestion: null,
          turnCount: currentFrame.turnCount + 1,
        },
        outboundQuery: raw,
        effectiveQuery: raw,
        topicSwitched: false,
      };
    }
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

function resolveEmergencySupportPresentation(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation | null {
  const rawDecision = reply?.display?.rawDecision;
  const isAuthoritativeAnswer =
    Boolean(reply) &&
    !reply?.abstained &&
    !reply?.needsClarification &&
    rawDecision !== 'CLARIFY' &&
    rawDecision !== 'HITL' &&
    rawDecision !== 'ABSTAIN';

  if (isAuthoritativeAnswer) {
    return null;
  }

  const qNoAccent = stripVietnameseAccents(resolution.outboundQuery || '');
  if (!qNoAccent) {
    return null;
  }

  // Strict administrative counter-example guard: NEVER intercept administrative procedure/BHXH/fire-permit queries.
  const isAdminProcedureQuery =
    /(ho so pccc|tham duyet pccc|giay phep pccc|nghiem thu pccc|tai nan lao dong|che do bhxh|bao hiem xa hoi|ho so bao hiem|thu tuc|giay to|le phi|mau don)/.test(
      qNoAccent
    );
  if (isAdminProcedureQuery) {
    return null;
  }

  const isFireEmergency = /(chay lon|dam chay|hoa hoan|cuu hoa|khoi boc|chay nha|no binh ga)/.test(qNoAccent);
  const isMedicalEmergency =
    /(tai nan giao thong.*(?:nang|bat tinh|cap cuu|nguoi bi thuong)|bat tinh|cap cuu|cuu thuong|dot quy|ngung tho)/.test(
      qNoAccent
    );
  const isPoliceEmergency = /(cuop|hanh hung|dam chem|trom dot nhap|khan cap cong an|goi cong an khan)/.test(
    qNoAccent
  );

  if (!isFireEmergency && !isMedicalEmergency && !isPoliceEmergency) {
    return null;
  }

  const lines: string[] = ['🚨 **HỖ TRỢ KHẨN CẤP QUỐC GIA (MIỄN PHÍ 24/7):**'];
  if (isFireEmergency) {
    lines.push('• Gọi ngay **114** (Cảnh sát PCCC & Cứu nạn, cứu hộ) hoặc **112** (Tổng đài cứu nạn khẩn cấp quốc gia).');
  }
  if (isMedicalEmergency) {
    lines.push(
      '• Gọi ngay **115** (Cấp cứu y tế 24/7), **113** (hỗ trợ hiện trường giao thông/an ninh) hoặc **112** (cứu nạn khẩn cấp).'
    );
  }
  if (isPoliceEmergency && !isMedicalEmergency) {
    lines.push('• Gọi ngay **113** (Cảnh sát phản ứng nhanh) hoặc **112** (Tổng đài khẩn cấp quốc gia).');
  }
  lines.push(
    '• Nếu đang trong tình huống nguy hiểm, hãy ưu tiên gọi trực tiếp các đầu số trên hoặc mở mục **Trợ giúp khẩn cấp (113 · 115 · 114)** thay vì chờ xử lý thủ tục hành chính.'
  );

  return {
    displayTextOverride: lines.join('\n'),
    overrideSuggestions: [],
    preferredSectionId: null,
    scenarioMatched: false,
    pendingQuestionSignal: null,
  };
}

const FACT_CLOSINGS: Partial<Record<NonNullable<ChatRequestedFact>, string>> = {
  DOCUMENTS: 'Bạn cần mình hướng dẫn thêm cách chuẩn bị giấy tờ nào không?',
  FEE: 'Bạn muốn xem thêm về lệ phí hoặc trường hợp được miễn không?',
  TIME: 'Bạn muốn xem thêm cách tính thời hạn hoặc cách nhận kết quả không?',
  LOCATION: 'Bạn muốn xem thêm cách nộp trực tiếp hoặc trực tuyến không?',
  LEGAL_BASIS: 'Bạn có thể mở nguồn kèm theo để xem căn cứ nhé.',
  ELIGIBILITY: 'Bạn cần mình giải thích thêm điều kiện nào không?',
};

function resolveDeterministicAnswerFraming(
  fact: ChatRequestedFact,
  reply: BotReplyContextSignal | null | undefined,
  factLead: ReturnType<typeof resolveVerifiedFactLead>
): ChatAnswerFraming | undefined {
  const display = reply?.display;
  if (
    !reply || display?.rawDecision !== 'ANSWER' || display.renderMode !== 'LEGACY' ||
    reply.abstained || reply.needsClarification || reply.hitlQueued ||
    display.fallbackUsed || display.showCitations === false ||
    reply.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')
  ) return undefined;

  const code = (display.verifiedProcedureCode ?? reply.resolvedProcedureCode)?.trim().toUpperCase();
  const text = display.displayText || reply.answer;
  if (
    !code || !text?.trim() ||
    !reply.citations?.some((citation) => citation.chunkCode?.trim() && citation.procedureCode?.trim().toUpperCase() === code)
  ) return undefined;

  // For targeted questions, only the field that was asked for determines the tone.
  const verified = factLead?.factVerified ?? (
    (!fact || fact === 'OVERVIEW') && !/chưa xác minh|chưa có (?:dữ liệu|thông tin)/iu.test(text)
  );
  return {
    opening: verified
      ? 'Mình gửi bạn thông tin đã đối chiếu nhé.'
      : 'Dưới đây là thông tin đã đối chiếu theo dữ liệu hiện có.',
    closing: (fact && FACT_CLOSINGS[fact]) || 'Bạn muốn mình giải thích thêm mục nào của thủ tục này không?',
    afterFactLead: Boolean(factLead?.factLeadApplied),
  };
}

export function formatChatAnswerWithFraming(text: string, framing?: ChatAnswerFraming): string {
  if (!framing) return text;

  // Keep the verified field first and retain the original legal notice as the final paragraph.
  const hasDisclaimer = text.endsWith(VERIFIED_LEGAL_DISCLAIMER);
  const content = hasDisclaimer ? text.slice(0, -VERIFIED_LEGAL_DISCLAIMER.length).trimEnd() : text;
  const leadEnd = content.indexOf('\n\n');
  const lead = framing.afterFactLead ? (leadEnd === -1 ? content : content.slice(0, leadEnd)) : '';
  const body = framing.afterFactLead ? (leadEnd === -1 ? '' : content.slice(leadEnd + 2)) : content;
  return [lead, framing.opening, body, framing.closing, hasDisclaimer ? VERIFIED_LEGAL_DISCLAIMER : '']
    .filter(Boolean).join('\n\n');
}

export function resolvePostDecisionPresentation(
  resolution: ContextTurnResolution,
  reply?: BotReplyContextSignal | null
): PostDecisionPresentation {
  if (isSafetyBlockedReply(reply)) {
    return {
      preferredSectionId: null,
      scenarioMatched: false,
    };
  }

  const emergencyResult = resolveEmergencySupportPresentation(resolution, reply);
  if (emergencyResult) {
    return emergencyResult;
  }

  const scenarioResult =
    resolveCivilStatusScenario(resolution, reply) ??
    resolveResidencyScenario(resolution, reply) ??
    resolveCertificationScenario(resolution, reply) ??
    resolveSocialAssistanceScenario(resolution, reply) ??
    resolveLandConstructionScenario(resolution, reply);
  if (scenarioResult) {
    return scenarioResult;
  }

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

  const factLead = resolveVerifiedFactLead(resolution, reply);
  const answerFraming = resolveDeterministicAnswerFraming(resolution.nextFrame.requestedFact, reply, factLead);
  return {
    preferredSectionId,
    ...factLead,
    ...(answerFraming ? { answerFraming } : {}),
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

export function resolveSafeHistoryProcedureCode(
  activeFocusCode?: string | null,
  rawServerCode?: string | null,
  resolvedClientCode?: string | null,
  suppressGuessedProcedure?: boolean
): string | undefined {
  if (suppressGuessedProcedure) {
    return undefined;
  }
  const focusNorm = activeFocusCode?.trim().toUpperCase() || null;
  const serverNorm = rawServerCode?.trim().toUpperCase() || null;
  const clientNorm = resolvedClientCode?.trim().toUpperCase() || null;

  if (focusNorm && serverNorm && serverNorm !== focusNorm) {
    return focusNorm;
  }
  return clientNorm || serverNorm || focusNorm || undefined;
}

export function updateContextAfterBotReply(
  frame: ChatContextFrame,
  reply?: BotReplyContextSignal | null
): ChatContextFrame {
  if (!reply) return frame;

  if (isSafetyBlockedReply(reply)) {
    return createEmptyChatContextFrame();
  }

  const isOutOfScopeAbstain =
    Boolean(reply.abstentionReason?.startsWith('SCOPE_ROUTER_REDIRECT:')) ||
    (reply.display?.rawDecision === 'ABSTAIN' && reply.display?.showProcedureMenu === false);

  if (isOutOfScopeAbstain && !reply.scenarioMatched) {
    return createEmptyChatContextFrame();
  }

  // Contextless fact follow-ups must NEVER adopt a backend-guessed procedure into the frame.
  if (
    reply.suppressGuessedProcedure ||
    (reply.pendingQuestion === 'WHICH_PROCEDURE' && !frame.documentInFocus)
  ) {
    return {
      ...frame,
      documentInFocus: null,
      lastBotAskedQuestion: true,
      pendingQuestion: 'WHICH_PROCEDURE',
    };
  }

  const primaryCitation = reply.citations?.[0];
  const procCode = reply.resolvedProcedureCode || primaryCitation?.procedureCode || null;
  const inferredDoc =
    !reply.abstained || (reply.citations && reply.citations.length > 0)
      ? mapProcedureCodeToDocument(procCode, primaryCitation?.procedureName)
      : null;

  const existingCode = frame.documentInFocus?.procedureCode?.trim().toUpperCase() || null;
  const inferredCode = inferredDoc?.procedureCode?.trim().toUpperCase() || null;
  const hasExplicitMismatch = Boolean(existingCode && inferredCode && existingCode !== inferredCode);
  const nextDoc = hasExplicitMismatch ? frame.documentInFocus : inferredDoc || frame.documentInFocus;
  const nextPending = inferPendingQuestionFromReply(reply);
  const rawReplyText = (reply.display?.displayText || reply.answer || '').trim();
  const askedQuestionInReply =
    reply.askedQuestionInReply !== undefined
      ? reply.askedQuestionInReply
      : /[?？]["'”’)\]]*\s*$/.test(rawReplyText);

  return {
    ...frame,
    documentInFocus: nextDoc,
    lastBotAskedQuestion: askedQuestionInReply,
    pendingQuestion:
      reply.pendingQuestion !== undefined
        ? reply.pendingQuestion
        : nextPending !== null
          ? nextPending
          : (!reply.abstained && !reply.needsClarification ? null : frame.pendingQuestion),
  };
}
