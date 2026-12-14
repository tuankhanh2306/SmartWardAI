/**
 * SmartWard AI Mobile — Verified Backend REST API Contracts
 * Aligned 100% with Spring Boot DTOs (vn.edu.uth.smartward.*)
 */

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  timestamp?: string;
  correlationId?: string;
}

// ============================================================================
// 1. Legal RAG & 40 Procedures (Module 1)
// ============================================================================

export interface LegalCitation {
  chunkCode: string;
  procedureCode: string;
  procedureName: string;
  title: string;
  legalReference: string;
  content: string;
  relevanceScore: number;
}

export interface RagAskRequest {
  question: string;
  wardName?: string;
  wardCode?: string;
  threshold?: number; // Default 0.78
  idempotencyKey?: string;
  history?: Array<{
    sender: 'citizen' | 'bot' | 'user' | 'assistant';
    text: string;
    procedureCode?: string;
  }>;
}

export interface AgentStep {
  stepIndex: number;
  toolName: string;
  label: string;
  success: boolean;
  latencyMs: number;
}

export interface AgentActionCard {
  type: 'OPEN_PREFILLED_FORM' | 'DOSSIER_STATUS' | 'WARD_ANALYTICS' | string;
  title: string;
  subtitle?: string;
  payload: Record<string, unknown>;
}

export type ChatDecision = 'ANSWER' | 'CLARIFY' | 'HITL' | 'ABSTAIN';

export type HitlRecordStatus = 'RECORDED' | 'CACHED_PREVIOUSLY' | 'UNCONFIRMED' | 'NOT_RECORDED';

export type ChatAnswerOrigin =
  | 'TEMPLATE_VERIFIED'
  | 'LLM_GENERATED'
  | 'DETERMINISTIC_GUARDRAIL'
  | 'FALLBACK_OVERLOAD'
  | 'UNKNOWN';

export interface VerifiedFieldFact {
  value: string;
  sourceCode: string | null;
  sourceTitle: string | null;
  verified: boolean;
  procedureCode: string | null;
  wardScope: string | null;
}

export interface ChatDisplayContract {
  contractVersion?: string;
  rawDecision?: ChatDecision;
  displayText?: string;
  answerOrigin?: ChatAnswerOrigin;
  hitlRecordStatus?: HitlRecordStatus;
  permissionDenied?: boolean;
  injectionBlocked?: boolean;
  fallbackUsed?: boolean;
  cached?: boolean;
  showCitations?: boolean;
  showProcedureMenu?: boolean;
  verifiedProcedureCode?: string | null;
  sourceCount?: number;
  verifiedFacts?: Record<string, VerifiedFieldFact>;
  renderMode?: string;
}

export interface AgentChatResponse {
  answer: string;
  role: string;
  steps: AgentStep[];
  actionCards: AgentActionCard[];
  citations: LegalCitation[];
  abstained: boolean;
  fallbackUsed: boolean;
  budgetExhausted: boolean;
  injectionBlocked?: boolean;
  traceId?: string;
  totalLatencyMs: number;
  disclaimer?: string;
  suggestions?: string[];
  hitlQueued?: boolean;
  needsClarification?: boolean;
  abstentionReason?: string;
  maxSimilarity?: number;
  appliedThreshold?: number;
  resolvedProcedureCode?: string;
  supportedFormType?: string;
  display?: ChatDisplayContract;
}

export interface RagAskResponse {
  answer: string;
  abstained: boolean;
  abstentionReason?: string;
  maxSimilarity: number;
  appliedThreshold: number;
  citations: LegalCitation[];
  cached: boolean;
  responseTimeMs: number;
  disclaimer: string;
  suggestions?: string[];
  hitlQueued?: boolean;
  needsClarification?: boolean;
  agentSteps?: AgentStep[];
  agentActionCards?: AgentActionCard[];
  traceId?: string;
  resolvedProcedureCode?: string;
  supportedFormType?: string;
  display?: ChatDisplayContract;
}

export interface ProcedureItem {
  procedureCode: string;
  officialPortalCode?: string;
  procedureName: string;
  category: string;
  agency: string;
  processingTime: string;
  fee: string;
  status: string;
  chunksCount: number;
  formType?: CoreFormType;
}

export interface ProcedureDetail extends ProcedureItem {
  process?: string;
  sourceUrl?: string;
  chunks?: Array<{
    chunkId: string;
    chunkType: string;
    title: string;
    content: string;
    legalReference: string;
  }>;
}

// ============================================================================
// 2. Smart Form Precheck & AI Vision Gate (Module 2)
// ============================================================================

export type CoreFormType = 'CT01' | 'TK-KS' | 'TK-KH' | 'TK-BTXH';

export interface FieldValidation {
  fieldName: string;
  providedValue: string;
  valid: boolean;
  errorCode?: string;
  errorMessage?: string;
  confidenceScore: number;
}

export interface StructuredFormPrecheckRequest {
  procedureCode: string;
  formType: CoreFormType;
  citizenCccd: string;
  fullName: string;
  dateOfBirth: string;
  gender?: string;
  cccdIssueDate?: string;
  address: string;
  qrVerified?: boolean;
  fields?: Record<string, unknown>;
  formData: Record<string, string>;
}

export interface StructuredFormPrecheckResponse {
  submissionId: string;
  procedureCode: string;
  overallValid: boolean;
  fieldValidations: FieldValidation[];
  warnings: string[];
  processedAt: string;
  processingTimeMs: number;
}

export interface ExtractedFormOcrFields {
  fullName?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  cccdNumber?: string | null;
  issueDate?: string | null;
  issuePlace?: string | null;
  permanentAddress?: string | null;
  phoneNumber?: string | null;
  childFullName?: string | null;
  childDob?: string | null;
  childGender?: string | null;
  childEthnicity?: string | null;
  childBirthPlace?: string | null;
  motherFullName?: string | null;
  fatherFullName?: string | null;
  birthCertNumber?: string | null;
  birthCertIssueDate?: string | null;
  hospitalName?: string | null;
  hasRedSeal?: boolean | null;
  ocrStatus?: string | null;
  readabilityStatus?: string | null;
  readabilityReason?: string | null;
  detectedDocumentType?: string | null;
  isBlankTemplate?: boolean | null;
  rawTextExcerpt?: string | null;
  overallConfidence?: number | null;
  fieldConfidences?: Record<string, number>;
}

export interface FormImagePrecheckResponse {
  submissionCode?: string;
  formType?: string;
  valid: boolean;
  overallConfidence?: number;
  extractedFields?: ExtractedFormOcrFields;
  summaryMessage?: string;
  ocrStatus?: 'COMPLETED' | 'UNAVAILABLE' | string;
  readabilityStatus?: 'CLEAR' | 'BLURRY' | 'TOO_DARK' | 'GLARE' | 'CROPPED' | 'UNREADABLE' | 'NOT_EVALUATED' | string;
  readabilityReason?: string | null;
  detectedDocumentType?: string | null;
  isBlankTemplate?: boolean | null;
  matchedFieldCount?: number | null;
}

// ============================================================================
// 3. Zero-Trust Document Vault (Module 4 — Decree 13/2023/ND-CP)
// ============================================================================

export type VaultDocumentType = 'CT01_FORM' | 'CCCD_FRONT' | 'BIRTH_CERT' | 'MARRIAGE_FORM' | 'SOCIAL_ASSISTANCE_FORM' | 'SUPPLEMENT_DOC';

export interface VaultUploadResponse {
  docId: string;
  documentId?: string;
  documentCode?: string;
  oneTimeToken: string;
  viewUrl: string;
  tokenExpiresInSeconds?: number;
  expiresAt?: string;
  encryptionAlgorithm?: string;
  watermarkText?: string;
  watermarkApplied: boolean;
  message?: string;
}

// ============================================================================
// 4. Citizen Dossiers & Electronic QR Appointment Pass (PostgreSQL Sync)
// ============================================================================

export type DossierStatus =
  | 'PENDING'
  | 'OFFICIALLY_ACCEPTED'
  | 'UNDER_APPRAISAL'
  | 'PENDING_UBND_SIGNATURE'
  | 'CENTER_SIGNED'
  | 'TRANSFERRED_AWAITING_DECISION'
  | 'APPROVED'
  | 'SUPPLEMENT_REQUIRED'
  | 'SUPPLEMENTED'
  | 'READY_FOR_RETURN'
  | 'COMPLETED'
  | 'REJECTED';

export interface SubmitDossierRequest {
  dossierCode?: string;
  procedureCode: string;
  wardCode: string;
  citizenCccd: string;
  formData: Record<string, unknown>;
  precheckReport?: Record<string, unknown>;
  vaultDocIds?: string[];
  idempotencyKey?: string;
}

export interface DossierSubmissionResponse {
  dossierCode: string;
  procedureCode: string;
  wardCode: string;
  status: DossierStatus | string;
  slaDeadline?: string | null;
  createdAt: string;
  vaultDocIds?: string[];
  routingChannel?: string;
  receivingAgency?: string | null;
  officialReceiptNo?: string | null;
  receiptVerifiedAt?: string | null;
  qrKind?: 'SW_DRAFT' | 'SW_RECEIPT' | string;
  receiptVerified?: boolean;
}

export interface DossierTrackingRequest {
  dossierCode: string;
  last4Cccd: string;
}

export interface DossierTimelineEvent {
  id: number;
  dossierCode: string;
  who: string;
  fromStatus?: string;
  toStatus: string;
  reason?: string;
  createdAt: string;
}

export interface DossierTrackingResponse {
  dossierCode: string;
  procedureCode: string;
  procedureName: string;
  wardCode: string;
  citizenCccd: string; // Masked ********1234
  status: DossierStatus | string;
  slaDeadline?: string | null;
  officerFeedback?: string;
  appointmentCode?: string;
  precheckReport?: Record<string, unknown>;
  vaultDocIds?: string[];
  createdAt: string;
  updatedAt: string;
  timeline?: DossierTimelineEvent[];
  routingChannel?: string;
  receivingAgency?: string | null;
  officialReceiptNo?: string | null;
  receiptVerifiedAt?: string | null;
  qrKind?: 'SW_DRAFT' | 'SW_RECEIPT' | string;
  receiptVerified?: boolean;
  requestedSupplementItems?: string[] | null;
  supplementedAt?: string | null;
  supplementCount?: number;
}

export interface SubmitDossierSupplementRequest {
  last4Cccd: string;
  citizenNote?: string;
  updatedFields?: Record<string, unknown>;
  additionalVaultDocIds?: string[];
  idempotencyKey?: string;
}

export interface OfficerDossierDto {
  id: number | string;
  dossierCode: string;
  procedureCode: string;
  procedureName: string;
  wardCode: string;
  citizenCccd: string; // Masked ********1234
  citizenName: string;
  status: DossierStatus | string;
  slaDeadline?: string | null;
  officerFeedback?: string;
  appointmentCode?: string;
  formData: Record<string, unknown>;
  precheckReport?: Record<string, unknown>;
  vaultDocIds?: string[];
  requestedSupplementItems?: string[];
  supplementedAt?: string | null;
  supplementCount?: number;
  createdAt: string;
  updatedAt: string;
  routingChannel?: string;
  receivingAgency?: string | null;
  officialReceiptNo?: string | null;
  receiptVerifiedAt?: string | null;
  qrKind?: 'SW_DRAFT' | 'SW_RECEIPT' | string;
  receiptVerified?: boolean;
}

export interface OfficerReviewRequest {
  status: DossierStatus;
  officerFeedback?: string;
  reviewStatus?: string;
  feedbackReason?: string;
  appointmentCode?: string;
  requestedItems?: string[];
  receivingAgency?: string;
  officialReceiptNo?: string;
}

// ============================================================================
// 5. Civic Field Incident Reporting & 2-Phase GPS Triage (Module 3)
// ============================================================================

export type IncidentCategory =
  | 'ROAD_DAMAGE'
  | 'FLOODING'
  | 'LIGHTING_ELECTRICAL'
  | 'ENVIRONMENT'
  | 'ORDER_SECURITY'
  | 'TRAFFIC_ACCIDENT';

export interface CivicReportRequest {
  category: IncidentCategory;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  addressText: string;
  reporterPhone: string;
  wardCode?: string;
  wardName?: string;
  locationAccuracyM?: number;
  locationSource?: string;
  photoKeys?: string[];
}

export interface IncidentPhotoUploadResponse {
  photoKey: string;
  viewUrl: string;
  contentType: string;
  sizeBytes: number;
  exifStripped: boolean;
}

export interface CivicReportResponse {
  reportId?: string;
  reportCode?: string;
  clusterId?: string;
  clusterCode: string;
  category: string;
  assignedAction?: 'MERGED_INTO_EXISTING_CLUSTER' | 'NEW_CLUSTER_CREATED';
  mergedIntoExistingCluster?: boolean;
  reportCountInCluster?: number;
  totalReportsInCluster?: number;
  spatialRadiusMeters?: number;
  appliedRadiusMeters?: number;
  semanticSimilarity?: number;
  similarityWithClusterCentroid?: number;
  targetWardCode?: string;
  targetWardName?: string;
  message?: string;
}

export interface IncidentHandlingHistoryEntry {
  timestamp?: string;
  actorBadge?: string;
  action?: string;
  status?: string;
  assignedUnit?: string;
  assignedToOfficer?: string;
  visibility?: 'INTERNAL' | 'PUBLIC' | string;
  note?: string;
}

export interface ExternalContactEntry {
  id?: string;
  timestamp?: string;
  actorBadge?: string;
  agency?: string;
  dialedPhone?: string;
  contactPerson?: string;
  outcome?: 'NO_ANSWER' | 'SPOKE' | 'CONFIRMED_RECEIVED' | string;
  note?: string;
}

export interface ClusterHandlingUpdateRequest {
  status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  actionType?:
    | 'CLAIM'
    | 'ASSIGN'
    | 'LOG_EXTERNAL_CONTACT'
    | 'PROGRESS_UPDATE'
    | 'RESOLVE'
    | 'RETURN_TO_QUEUE'
    | 'REOPEN';
  expectedVersion?: number;
  assignedUnit?: string;
  assignedToOfficer?: string;
  assignmentTask?: string;
  internalProgressNote?: string;
  resolutionNote?: string;
  confirmExternalContact?: boolean;
  externalContactAgency?: string;
  externalContactPhone?: string;
  externalContactPerson?: string;
  externalContactOutcome?: 'NO_ANSWER' | 'SPOKE' | 'CONFIRMED_RECEIVED';
  externalContactNote?: string;
  reason?: string;
}

export interface ClusterReportItem {
  reportCode: string;
  description: string;
  submittedAt?: string;
  photoUrls?: string[];
  reporterPhone?: string;
  addressText?: string;
  latitude?: number;
  longitude?: number;
}

export interface IssueClusterDto {
  id: string;
  clusterCode: string;
  category: string;
  centroidLatitude: number;
  centroidLongitude: number;
  title: string;
  descriptionSummary: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | string;
  version?: number;
  reportCount: number;
  addressText?: string;
  locationSource?: string;
  locationAccuracyM?: number;
  wardCode?: string;
  wardName?: string;
  photoUrls?: string[];
  photoCount?: number;
  assignedUnit?: string;
  assignedToOfficer?: string;
  assignmentTask?: string;
  assignedByBadge?: string;
  assignedAt?: string;
  resolutionNote?: string;
  externalContactAgency?: string;
  externalContactAt?: string;
  externalContactNote?: string;
  externalContacts?: ExternalContactEntry[];
  handlingHistory?: IncidentHandlingHistoryEntry[];
  reports?: ClusterReportItem[];
  createdAt: string;
  lastReportAt: string;
}

export interface HitlGrayZoneItemDto {
  id: string;
  question: string;
  query?: string;
  maxSimilarity: number;
  similarityScore?: number;
  suggestedAnswer: string;
  status: 'PENDING' | 'APPROVED' | string;
  wardName?: string;
  legalReference?: string;
  candidateProcedureName?: string;
  createdAt?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  approvedAnswer?: string;
}

// ============================================================================
// 6. Officer Authentication (OfficerAuthController.java)
// ============================================================================

export interface OfficerLoginRequest {
  badgeId: string;
  pin: string;
  wardCode?: string;
}

export interface OfficerChangePinRequest {
  badgeId: string;
  currentPin: string;
  newPin: string;
  confirmPin: string;
}

export interface OfficerPrincipal {
  badgeId: string;
  fullName: string;
  role: 'OFFICER' | 'ADMIN' | string;
  wardCode: string;
  wardName: string;
  department?: string;
  mustChangePin?: boolean;
  deskScope?: 'TTPVHCC_DOSSIER' | 'UBND_INCIDENT' | 'ALL_DESKS' | string;
}

// ============================================================================
// 7. Ward Registry API (TASK-024) & Push Notifications (TASK-023)
// ============================================================================

export interface WardApiDto {
  code: string;
  name: string;
  type: 'Phường' | 'Xã' | 'Thị trấn' | 'Đặc khu';
  area?: string;
  province: string;
  officeAddress: string;
  phoneNumber?: string;
  lat: number;
  lon: number;
  workingHours?: string;
  onlineServices?: string[];
  boundary?: [number, number][];
  coordSource?: 'official_gis' | 'osm' | 'manual_verified' | 'unverified';
  accuracyNote?: string;
}

export interface WardListApiResponse {
  totalCount: number;
  source: string;
  updatedAt: string;
  wards: WardApiDto[];
}

export interface RegisterPushDeviceRequest {
  expoPushToken: string;
  platform: 'ios' | 'android' | 'web';
  wardCode?: string;
  dossierCode?: string;
  deviceLabel?: string;
}

export interface RegisterOfficerPushRequest {
  expoPushToken: string;
  platform: 'ios' | 'android' | 'web';
  deviceLabel?: string;
  onDuty?: boolean;
}

export interface UrgentIncidentAlertDto {
  clusterCode: string;
  category: string;
  title: string;
  addressText?: string;
  wardCode?: string;
  status: string;
  urgencyReason: string;
  reportCount: number;
  photoCount: number;
  claimedByBadge?: string;
  claimedByName?: string;
  assignedToOfficer?: string;
  assignedUnit?: string;
  firstReportedAt?: string;
  lastReportAt?: string;
}

export interface RegisterPushDeviceResponse {
  registered: boolean;
  deviceId: number;
  platform: string;
  wardCode?: string;
  dossierCode?: string;
  updatedAt: string;
}

export interface OfficerLoginResponse {
  token?: string;
  accessToken?: string;
  tokenType?: string;
  expiresAtEpochSec?: number;
  expiresInSeconds?: number;
  expiresAt?: string;
  officer?: OfficerPrincipal;
  badgeId?: string;
  fullName?: string;
  role?: string;
  wardCode?: string;
  wardName?: string;
  mustChangePin?: boolean;
  deskScope?: 'TTPVHCC_DOSSIER' | 'UBND_INCIDENT' | 'ALL_DESKS' | string;
}
