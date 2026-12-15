/**
 * Shared Pure Types & Text/Safety Helpers (T03) for Web & Mobile:
 * Leaf module with ZERO local imports — breaks all circular dependencies between
 * `chatContextFrame.ts`, scenario modules, `verifiedFactLead.ts`, and direct-answer resolvers.
 */

export type VerifiedFactFieldKey = 'FEE' | 'TIME' | 'DOCUMENTS' | 'LOCATION';

export interface StructuredVerifiedFieldFact {
  value?: string | null;
  sourceCode?: string | null;
  sourceCodes?: string[] | null;
  sourceTitle?: string | null;
  verified?: boolean;
  procedureCode?: string | null;
  wardScope?: string | null;
}

export type LandConstructionIntent =
  | 'FIRST_CERTIFICATE'
  | 'LAND_VARIATION_OR_UPDATE'
  | 'LAND_INFO_REQUEST'
  | 'LAND_DISPUTE_OR_OUT_OF_SCOPE'
  | 'LAND_CONTRACT_DISPUTE'
  | 'ENV_REGISTRATION'
  | 'BUILD_PERMIT_CHECK'
  | 'BUILD_EXEMPT_NOTICE'
  | 'MULTI_INTENT'
  | 'AMBIGUOUS';

export type ChatContextGoal =
  | 'PROCEDURE_INFO'
  | 'LOST_DOCUMENT'
  | 'RE_REGISTER'
  | 'COPY_EXTRACT'
  | 'FEE_TIME_CHECK'
  | 'CLARIFYING'
  | null;

export type ChatIntentAction =
  | 'REGISTER_FIRST_TIME'
  | 'COPY_EXTRACT'
  | 'RE_REGISTER'
  | 'CHANGE_OR_CORRECT'
  | 'CERTIFY_COPY'
  | 'CERTIFY_SIGNATURE'
  | 'RESIDENCY_CHECK'
  | 'SOCIAL_ALLOWANCE'
  | 'LAND_BUILD'
  | 'GENERAL_INQUIRY';

export type ChatRequestedFact =
  | 'FEE'
  | 'TIME'
  | 'DOCUMENTS'
  | 'LOCATION'
  | 'LEGAL_BASIS'
  | 'ELIGIBILITY'
  | 'OVERVIEW'
  | null;

export type ChatTurnIntent =
  | 'FACT_QUERY'
  | 'HOW_TO'
  | 'SCENARIO_GUIDANCE'
  | 'PROXY_OR_REMOTE'
  | 'CONDITION_REFINEMENT'
  | 'OUT_OF_SCOPE'
  | 'INTERNAL_STATS'
  | 'SMALL_TALK'
  | 'GENERAL';

export type ChatPendingQuestion =
  | 'REGISTRATION_YEAR'
  | 'LOST_PAPER_KIND'
  | 'CIVIL_REGISTRY_BOOK_STATUS'
  | 'EXTRACT_EVENT_OR_RECORD_STATUS'
  | 'MARRIAGE_SITUATION_KIND'
  | 'MARRIAGE_BOTH_ALIVE_STATUS'
  | 'DEATH_SITUATION_KIND'
  | 'RESIDENCY_DOC_PURPOSE'
  | 'RESIDENCY_LOCATION_RELATION'
  | 'CERTIFICATION_DOC_STATE'
  | 'SOCIAL_ASSISTANCE_PROFILE'
  | 'LAND_CONSTRUCTION_SCOPE'
  | 'WHICH_PROCEDURE'
  | 'CLARIFY_DOCUMENT'
  | null;

export type LostPaperKind =
  | 'ORIGINAL'
  | 'COPY'
  | 'BIRTH_CERTIFICATE'
  | 'NEVER_REGISTERED'
  | 'UNKNOWN';

export type RegistrationPeriod = 'BEFORE_2016' | 'FROM_2016_ONWARD' | 'UNKNOWN';

export type ActiveChatScenario =
  | 'LOST_BIRTH_CERTIFICATE'
  | 'CIVIL_EXTRACT'
  | 'MARRIAGE_SITUATION'
  | 'DEATH_REGISTRATION_SITUATION'
  | 'LANDLORD_RESIDENCY_DOCS'
  | 'CERTIFICATION_DOC_SITUATION'
  | 'SOCIAL_ASSISTANCE_ELIGIBILITY'
  | 'LAND_CONSTRUCTION_SITUATION'
  | null;

export type CivilExtractEventKind = 'BIRTH' | 'MARRIAGE' | 'DEATH' | 'OTHER';

export type MarriageSituationKind =
  | 'FIRST_TIME_DOMESTIC'
  | 'PREVIOUSLY_MARRIED'
  | 'LOST_CERTIFICATE'
  | 'FOREIGN_ELEMENT';

export type DeathSituationKind =
  | 'WITH_NOTICE'
  | 'AT_HOME_NO_NOTICE'
  | 'INTERCONNECTED_ONLINE'
  | 'LATE_REGISTRATION_FEE'
  | 'LOST_EXTRACT'
  | 'DISAMBIGUATE_LOST_DOC'
  | 'FOREIGN_ELEMENT';

export type ResidencyDocPurposeKind =
  | 'CONFIRM_CURRENT_RESIDENCE_CT07'
  | 'REGISTER_TEMP_RESIDENCE_30D_PLUS'
  | 'STAY_NOTICE_UNDER_30D'
  | 'LANDLORD_REFUSES_OR_NO_CONTRACT';

export type ResidencyLocationRelation =
  | 'OUTSIDE_PERMANENT_WARD'
  | 'SAME_PERMANENT_WARD'
  | 'OTHER_PLACE_NOT_REGISTERED'
  | 'ALREADY_REGISTERED_PLACE';

export type CertificationDocState =
  | 'PHOTOCOPY_OR_PHOTO_ONLY'
  | 'PHOTOCOPY_WITH_VNEID_OR_DB'
  | 'SELF_WRITTEN_FOR_SIGNATURE'
  | 'HAS_ORIGINAL_VALID'
  | 'ORIGINAL_DAMAGED_OR_ALTERED'
  | 'FOREIGN_DOCUMENT'
  | 'CONTRACT_OR_TRANSACTION';

export type SocialHouseholdType = 'POOR' | 'NEAR_POOR' | 'NORMAL';

export type SocialDisabilityLevel = 'EXTREME' | 'SEVERE' | 'MILD' | 'NONE';

export type SocialPensionRelation = 'BELOW_THRESHOLD' | 'EQUAL_THRESHOLD' | 'ABOVE_THRESHOLD' | 'UNKNOWN';

export type SocialSubjectRole = 'BA' | 'ONG' | 'ME' | 'BO' | 'OTHER';

export interface DocumentInFocus {
  procedureCode: string | null;
  procedureName: string | null;
  documentType: string | null;
}

export interface ConfirmedContextFacts {
  registrationYear?: number;
  registrationPeriod?: RegistrationPeriod;
  birthYear?: number;
  lostPaperKind?: LostPaperKind;
  hasCivilRegistryBook?: boolean | 'UNKNOWN';
  recordLookupUnavailable?: boolean;
  extractEventKind?: CivilExtractEventKind;
  isRequestingForOther?: boolean;
  marriageSituation?: MarriageSituationKind;
  bothSpousesAlive?: boolean | 'UNKNOWN';
  deathSituation?: DeathSituationKind;
  residencyPurpose?: ResidencyDocPurposeKind;
  residencyLocationRelation?: ResidencyLocationRelation;
  certificationDocState?: CertificationDocState;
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
  timely60d?: boolean;
  overdue?: boolean;
  perCopyVsWholeDossier?: boolean;
  residencyDays?: number;
  hasForeignElement?: boolean;
  isProxyRequest?: boolean;
  isRemoteRequest?: boolean;
}

export interface ChatContextFrame {
  goal: ChatContextGoal;
  activeScenario?: ActiveChatScenario;
  activeAction?: ChatIntentAction | null;
  lastCorrectionDetected?: boolean;
  wardScope?: string | null;
  documentInFocus: DocumentInFocus | null;
  requestedFact: ChatRequestedFact;
  requestedFacts?: VerifiedFactFieldKey[];
  confirmedFacts: ConfirmedContextFacts;
  pendingQuestion: ChatPendingQuestion;
  turnCount: number;
  lastBotAskedQuestion?: boolean;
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
  previousBotAskedQuestion?: boolean;
  contextResetReason?: ContextResetReason;
  localClarification?: LocalClarificationPrompt;
  justConfirmedRegistrationYear?: number;
}

export interface BotReplyContextSignal {
  answer?: string;
  activeWardCode?: string | null;
  resolvedProcedureCode?: string | null;
  citations?: Array<{
    chunkCode?: string | null;
    chunkType?: string | null;
    procedureCode?: string | null;
    procedureName?: string | null;
    legalReference?: string | null;
    title?: string | null;
    content?: string | null;
    excerpt?: string | null;
    wardCode?: string | null;
  }>;
  abstained?: boolean;
  needsClarification?: boolean;
  hitlQueued?: boolean;
  abstentionReason?: string | null;
  pendingQuestion?: ChatPendingQuestion;
  scenarioMatched?: boolean;
  askedQuestionInReply?: boolean;
  suppressGuessedProcedure?: boolean;
  suggestions?: string[];
  display?: {
    rawDecision?: string;
    displayText?: string;
    showCitations?: boolean;
    fallbackUsed?: boolean;
    verifiedProcedureCode?: string | null;
    showProcedureMenu?: boolean;
    permissionDenied?: boolean;
    injectionBlocked?: boolean;
    verifiedFacts?: Record<string, StructuredVerifiedFieldFact>;
    renderMode?: string;
  };
}

export interface ChatAnswerFraming {
  opening: string;
  closing: string;
  afterFactLead: boolean;
}

export interface PostDecisionPresentation {
  answerFraming?: ChatAnswerFraming;
  displayTextOverride?: string;
  overrideSuggestions?: string[];
  pendingQuestionSignal?: ChatPendingQuestion;
  preferredSectionId: PostDecisionSectionId;
  scenarioMatched?: boolean;
  factLeadApplied?: boolean;
  verifiedFactField?: VerifiedFactFieldKey;
  factVerified?: boolean;
}

export function stripVietnameseAccents(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function isSafetyBlockedReply(reply?: BotReplyContextSignal | null): boolean {
  if (!reply) return false;
  if (reply.display?.permissionDenied === true || reply.display?.injectionBlocked === true) {
    return true;
  }
  return Boolean(
    reply.abstentionReason && /(PERMISSION_DENIED|RBAC|INJECTION)/i.test(reply.abstentionReason)
  );
}

/**
 * Shared guard distinguishing "mất giấy" from duration/cost ("mất khoảng bao lâu", "mất tầm mấy tiếng").
 */
export function isLostDocumentQueryText(qNoAccent: string): boolean {
  const withoutDurationOrCost = qNoAccent
    .replace(
      /\bmat\s+(?:(?:khoang|tam|chung|it\s+nhat|toi\s+da|toi\s+thieu|nhieu|gan|hon|duoi|co|khong)\s+)*(?:\d+\s*(?:ngay|gio|tieng|phut|tuan|thang|nam|dong|d|vnd|ngan|nghin|trieu|k)\b|bao\s+lau|may\s+(?:ngay|gio|tieng|phut|tuan|thang)|bao\s+nhieu\s+(?:ngay|gio|tieng|phut|thoi\s+gian|tien|phi|le\s+phi)|thoi\s+gian|cong|suc|(?:le\s+)?phi|tien)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  return /(\bmat\b|bi\s+mat|that\s+lac|khong\s+con\s+giay|rach\s+nat|hu\s+hong|moi\s+mot|chua\s+(?:tung\s+|he\s+)?dang\s+ky|chua\s+dang\s+ky[^,.?!]{0,20}\blan\s+nao|chua\s+co\s+(?:giay\s+)?khai\s+sinh|chua\s+bao\s+gio.*khai\s+sinh)/.test(
    withoutDurationOrCost
  );
}
