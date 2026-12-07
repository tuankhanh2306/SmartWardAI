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
}
