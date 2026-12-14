/**
 * Shared Legal RAG & Agent API types.
 * Leaf module (zero imports) to prevent circular dependencies between api/client, rag.api, and geminiClient.
 */

export interface LegalCitation {
  chunkCode: string;
  procedureCode: string;
  procedureName: string;
  title: string;
  legalReference: string;
  content: string;
  relevanceScore: number;
}

export interface ConversationTurn {
  sender: 'citizen' | 'bot' | 'user' | 'assistant';
  text: string;
  procedureCode?: string;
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
  payload: Record<string, any>;
}

export type ChatDecision = 'ANSWER' | 'CLARIFY' | 'HITL' | 'ABSTAIN';

export type HitlRecordStatus =
  | 'RECORDED'
  | 'CACHED_PREVIOUSLY'
  | 'UNCONFIRMED'
  | 'NOT_RECORDED';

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
  contractVersion: string;
  rawDecision: ChatDecision;
  displayText: string;
  answerOrigin: ChatAnswerOrigin;
  hitlRecordStatus: HitlRecordStatus;
  permissionDenied: boolean;
  injectionBlocked: boolean;
  fallbackUsed: boolean;
  cached: boolean;
  showCitations: boolean;
  showProcedureMenu: boolean;
  verifiedProcedureCode: string | null;
  sourceCount: number;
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
  resolvedProcedureCode?: string;
  supportedFormType?: string | null;
  hitlQueued?: boolean;
  needsClarification?: boolean;
  abstentionReason?: string;
  maxSimilarity?: number;
  appliedThreshold?: number;
  suggestions?: string[];
  alternativeProcedures?: string[];
  display?: ChatDisplayContract;
}

export interface RagResponse {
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
  alternativeProcedures?: string[];
  hitlQueued?: boolean;
  needsClarification?: boolean;
  agentSteps?: AgentStep[];
  agentActionCards?: AgentActionCard[];
  traceId?: string;
  resolvedProcedureCode?: string;
  supportedFormType?: string | null;
  display?: ChatDisplayContract;
}
