/**
 * SmartWard AI Mobile — Tầng Giao tiếp REST API (Axios Client)
 * Khớp 100% với Spring Boot Controllers trên smartward-backend (:8080)
 */

import axios, { type AxiosInstance } from 'axios';
import { DEFAULT_WARD } from '../core/angiangWards';
import {
  clearOfficerSession,
  getOfficerToken,
  isJwtExpired,
} from '../storage/secureAuthStorage';
import type {
  ApiResponse,
  CivicReportRequest,
  CivicReportResponse,
  ClusterHandlingUpdateRequest,
  DossierSubmissionResponse,
  DossierTrackingRequest,
  DossierTrackingResponse,
  SubmitDossierSupplementRequest,
  FormImagePrecheckResponse,
  HitlGrayZoneItemDto,
  IncidentPhotoUploadResponse,
  IssueClusterDto,
  OfficerChangePinRequest,
  OfficerDossierDto,
  OfficerLoginRequest,
  OfficerLoginResponse,
  OfficerPrincipal,
  OfficerReviewRequest,
  ProcedureDetail,
  ProcedureItem,
  RagAskRequest,
  RagAskResponse,
  RegisterOfficerPushRequest,
  RegisterPushDeviceRequest,
  RegisterPushDeviceResponse,
  StructuredFormPrecheckRequest,
  StructuredFormPrecheckResponse,
  SubmitDossierRequest,
  UrgentIncidentAlertDto,
  VaultUploadResponse,
  WardListApiResponse,
} from '../types/api.types';

export const DEFAULT_EMULATOR_API_BASE_URL = 'http://10.0.2.2:8080/api/v1';
export const RAG_COLD_START_TIMEOUT_MS = 12000;
export const RAG_AGENT_FIRST_TIMEOUT_MS = 6500;
export const RAG_EXPLICIT_TIMEOUT_MS = 12000;
export const RAG_AUTO_LAN_TIMEOUT_MS = 4500;
export const PROCEDURES_SYNC_TIMEOUT_MS = 4000;
export const OFFICER_AUTH_TIMEOUT_MS = 8000;
export const RAG_CIRCUIT_COOLDOWN_MS = 45000;

export function isPrivateLanIpv4(host?: string | null): boolean {
  if (!host || typeof host !== 'string') return false;
  const trimmed = host.trim();
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(trimmed);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a === 192 && b === 168) return true;
  if (a === 10 && trimmed !== '10.0.2.2') return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function syncStaleLanHostInApiUrl(configuredUrl: string, liveLanHost: string): string {
  if (!configuredUrl || !liveLanHost || !isPrivateLanIpv4(liveLanHost)) return configuredUrl;
  const match = /^(https?:\/\/)([^/:?#]+)(:\d+)?(\/.*)?$/i.exec(configuredUrl.trim());
  if (!match) return configuredUrl;
  const [, scheme, configuredHost, portPart = '', pathPart = ''] = match;
  if (isPrivateLanIpv4(configuredHost) && configuredHost !== liveLanHost) {
    return `${scheme}${liveLanHost}${portPart}${pathPart}`.replace(/\/+$/, '');
  }
  return configuredUrl.trim().replace(/\/+$/, '');
}

export function extractLanHostFromExpoUri(rawUri?: string | null): string | null {
  if (!rawUri || typeof rawUri !== 'string') return null;
  const trimmed = rawUri.trim();
  if (!trimmed) return null;

  const withoutScheme = trimmed.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  const authority = withoutScheme.split('/')[0]?.split('?')[0]?.trim() || '';
  const hostWithoutPort = authority.replace(/:\d+$/, '').trim();
  const normalized = hostWithoutPort.toLowerCase();
  if (!normalized) return null;

  if (
    normalized === '10.0.2.2' ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '0.0.0.0' ||
    normalized.endsWith('.exp.direct') ||
    normalized.endsWith('.ngrok.io') ||
    normalized.endsWith('.ngrok-free.app') ||
    normalized.endsWith('.trycloudflare.com')
  ) {
    return null;
  }

  return hostWithoutPort;
}

export function resolveDefaultApiBaseUrl(
  customWindow?: { location?: { hostname?: string } },
  options?: { hostUri?: string | null }
): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL.replace(/\/+$/, '');
  }

  // When running on Web / Mobile Safari over LAN or localhost
  const globalRef = globalThis as unknown as {
    window?: { location?: { hostname?: string } };
    location?: { hostname?: string };
  };
  const targetWindow = customWindow || globalRef.window || globalRef;
  if (targetWindow && targetWindow.location?.hostname) {
    const host = targetWindow.location.hostname;
    if (host && host !== '10.0.2.2') {
      return `http://${host}:8080/api/v1`;
    }
  }

  // When running inside Expo Go over Wi-Fi LAN
  const lanHost = extractLanHostFromExpoUri(options?.hostUri);
  if (lanHost) {
    return `http://${lanHost}:8080/api/v1`;
  }

  return DEFAULT_EMULATOR_API_BASE_URL;
}

const DEFAULT_API_BASE_URL = resolveDefaultApiBaseUrl();

let currentWardCode = DEFAULT_WARD.code;
let unauthorizedHandler: (() => void) | null = null;
let runtimePlatformOs = 'unknown';
let hasExplicitApiBaseUrl = Boolean(process.env.EXPO_PUBLIC_API_BASE_URL);
let ragBackendCircuitOpenUntil = 0;
let ragServerWarmedUp = false;

export const apiClient: AxiosInstance = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

export function configureRuntimeApiBaseUrl(params: {
  platformOs?: string;
  scriptUrl?: string | null;
  candidateUris?: Array<string | null | undefined>;
}): string {
  runtimePlatformOs = params.platformOs || 'unknown';
  if (runtimePlatformOs !== 'web') {
    const uris = [params.scriptUrl, ...(params.candidateUris ?? [])];
    let lanHost: string | null = null;
    for (const candidate of uris) {
      lanHost = extractLanHostFromExpoUri(candidate);
      if (lanHost) break;
    }
    if (lanHost) {
      const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
      if (envUrl) {
        // Auto-heal stale private LAN IPv4 in mobile/.env after Wi-Fi DHCP IP change while preserving port (e.g. :3000)
        const synced = syncStaleLanHostInApiUrl(envUrl, lanHost);
        if (synced !== apiClient.defaults.baseURL) {
          apiClient.defaults.baseURL = synced;
          ragBackendCircuitOpenUntil = 0;
        }
      } else if (!hasExplicitApiBaseUrl) {
        apiClient.defaults.baseURL = `http://${lanHost}:8080/api/v1`;
        ragBackendCircuitOpenUntil = 0;
      }
    }
  }
  return getApiBaseUrl();
}

export function setApiBaseUrl(url: string): void {
  const normalized = url.trim().replace(/\/+$/, '');
  if (normalized) {
    apiClient.defaults.baseURL = normalized;
    hasExplicitApiBaseUrl = true;
    resetRagBackendCircuit();
  }
}

export function getApiBaseUrl(): string {
  return String(apiClient.defaults.baseURL || DEFAULT_API_BASE_URL);
}

export function isUnreachableIosDefaultUrl(): boolean {
  return runtimePlatformOs === 'ios' && getApiBaseUrl() === DEFAULT_EMULATOR_API_BASE_URL;
}

export function shouldSkipRagOnlineCall(now = Date.now()): boolean {
  return isUnreachableIosDefaultUrl() || now < ragBackendCircuitOpenUntil;
}

export function markRagBackendNetworkFailure(now = Date.now()): void {
  ragBackendCircuitOpenUntil = now + RAG_CIRCUIT_COOLDOWN_MS;
}

export function markRagBackendSuccess(): void {
  ragBackendCircuitOpenUntil = 0;
  ragServerWarmedUp = true;
}

export function resetRagBackendCircuit(): void {
  ragBackendCircuitOpenUntil = 0;
}

export function isRagServerWarmedUp(): boolean {
  return ragServerWarmedUp;
}

/**
 * Lightweight background TLS/container warmup (/health) called when Citizen opens the AI screen
 * so cold-start latency is absorbed before the citizen sends their first question.
 */
export async function warmUpRagBackend(timeoutMs = 3500): Promise<boolean> {
  if (isUnreachableIosDefaultUrl() || ragServerWarmedUp) {
    return ragServerWarmedUp;
  }
  try {
    await apiClient.get('/health', { timeout: timeoutMs });
    markRagBackendSuccess();
    return true;
  } catch {
    return false;
  }
}

export function resolveRagRequestTimeoutMs(overrideMs?: number): number {
  if (typeof overrideMs === 'number' && overrideMs > 0) {
    return overrideMs;
  }
  if (!hasExplicitApiBaseUrl) {
    return RAG_AUTO_LAN_TIMEOUT_MS;
  }
  return ragServerWarmedUp ? RAG_AGENT_FIRST_TIMEOUT_MS : RAG_COLD_START_TIMEOUT_MS;
}

export function createRagIdempotencyKey(question?: string): string {
  const cleanLen = (question || '').trim().length;
  const rand = Math.random().toString(36).slice(2, 8);
  return `rag-${Date.now()}-${cleanLen}-${rand}`;
}

export function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as {
    response?: unknown;
    code?: unknown;
    name?: unknown;
    message?: unknown;
  };
  if (errObj.response) return false;
  const code = typeof errObj.code === 'string' ? errObj.code.toUpperCase() : '';
  const name = typeof errObj.name === 'string' ? errObj.name : '';
  if (
    code === 'ECONNABORTED' ||
    code === 'ERR_CANCELED' ||
    code === 'ETIMEDOUT' ||
    name === 'AbortError' ||
    name === 'CanceledError'
  ) {
    return true;
  }
  const message = typeof errObj.message === 'string' ? errObj.message : '';
  return /timeout|aborted|canceled|exceeded/i.test(message);
}

export function isNetworkOrTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as {
    response?: unknown;
    code?: unknown;
    message?: unknown;
    isAxiosError?: boolean;
    request?: unknown;
    name?: unknown;
  };
  if (errObj.response) return false;
  if (isTimeoutError(error)) return true;
  if (errObj.isAxiosError) return true;

  const code = typeof errObj.code === 'string' ? errObj.code.toUpperCase() : '';
  if (
    code === 'ERR_NETWORK' ||
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'EHOSTUNREACH'
  ) {
    return true;
  }

  if (errObj.request) return true;
  const message = typeof errObj.message === 'string' ? errObj.message : '';
  return /network|econn|etimedout/i.test(message);
}

export function resetRuntimeApiConfigForTests(): void {
  runtimePlatformOs = 'unknown';
  hasExplicitApiBaseUrl = Boolean(process.env.EXPO_PUBLIC_API_BASE_URL);
  ragBackendCircuitOpenUntil = 0;
  ragServerWarmedUp = false;
  apiClient.defaults.baseURL = resolveDefaultApiBaseUrl();
}

export function setActiveWardHeader(wardCode: string): void {
  if (wardCode && wardCode.trim()) {
    currentWardCode = wardCode.trim();
  }
}

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

// Request Interceptor: attach Authorization Bearer token (skip protected lookup on public RAG routes) & X-Ward-Code
apiClient.interceptors.request.use(async (config) => {
  config.headers = config.headers || {};
  config.headers['X-Ward-Code'] = currentWardCode;

  const reqUrl = String(config.url || '');
  const isPublicCitizenEndpoint =
    reqUrl.includes('/rag/ask') || reqUrl.includes('/procedures') || reqUrl.includes('/issues/track');
  if (!isPublicCitizenEndpoint) {
    const token = await getOfficerToken();
    if (token && !isJwtExpired(token)) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return config;
});

// Response Interceptor: handle 401 Unauthorized on protected routes
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || '');
    const isAuthEndpoint =
      url.includes('/auth/officer/login') || url.includes('/auth/officer/change-pin');

    if (status === 401 && !isAuthEndpoint) {
      await clearOfficerSession();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

function unwrapData<T>(payload: ApiResponse<T> | T): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    (payload as ApiResponse<T>).data !== undefined
  ) {
    return (payload as ApiResponse<T>).data;
  }
  return payload as T;
}

// ============================================================================
// 1. Procedures & Legal RAG (Module 1)
// ============================================================================

export async function fetchProcedures(params?: {
  category?: string;
  keyword?: string;
}): Promise<ProcedureItem[]> {
  if (isUnreachableIosDefaultUrl()) {
    throw new Error('IOS_UNREACHABLE_DEFAULT_HOST');
  }
  const resp = await apiClient.get<ApiResponse<ProcedureItem[]>>('/procedures', {
    params,
    timeout: PROCEDURES_SYNC_TIMEOUT_MS,
  });
  const list = unwrapData(resp.data);
  return Array.isArray(list) ? list : [];
}

export async function fetchProcedureDetail(procedureCode: string): Promise<ProcedureDetail> {
  const resp = await apiClient.get<ApiResponse<ProcedureDetail>>(
    `/procedures/${encodeURIComponent(procedureCode.trim())}`
  );
  return unwrapData(resp.data);
}

export async function askLegalRag(
  request: RagAskRequest,
  options?: { bypassCircuit?: boolean; timeoutMs?: number }
): Promise<RagAskResponse> {
  if (!options?.bypassCircuit && shouldSkipRagOnlineCall()) {
    throw new Error('RAG_BACKEND_CIRCUIT_OPEN');
  }
  const timeout = resolveRagRequestTimeoutMs(options?.timeoutMs);
  const idempotencyKey = request.idempotencyKey || createRagIdempotencyKey(request.question);
  const controller = new AbortController();
  const abortTimer = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    const resp = await apiClient.post<ApiResponse<RagAskResponse>>(
      '/rag/ask',
      {
        ...request,
        idempotencyKey,
        threshold: request.threshold ?? 0.78,
      },
      {
        timeout,
        signal: controller.signal,
        headers: { 'X-Idempotency-Key': idempotencyKey },
      }
    );
    markRagBackendSuccess();
    return unwrapData(resp.data);
  } catch (error) {
    if (isNetworkOrTimeoutError(error)) {
      markRagBackendNetworkFailure();
    }
    throw error;
  } finally {
    clearTimeout(abortTimer);
  }
}

/**
 * Multi-step Civic AI Agent chat (POST /api/v1/agent/chat) with automatic fallback to askLegalRag (/rag/ask).
 */
export async function askCivicAgent(
  request: RagAskRequest,
  options?: { bypassCircuit?: boolean; timeoutMs?: number }
): Promise<RagAskResponse> {
  if (!options?.bypassCircuit && shouldSkipRagOnlineCall()) {
    throw new Error('RAG_BACKEND_CIRCUIT_OPEN');
  }
  const timeout = resolveRagRequestTimeoutMs(options?.timeoutMs);
  const idempotencyKey = request.idempotencyKey || createRagIdempotencyKey(request.question);
  const controller = new AbortController();
  const abortTimer = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    const historyPayload = (request.history || []).slice(-6).map((h) => ({
      role: h.sender === 'citizen' || h.sender === 'user' ? 'citizen' : 'assistant',
      content: h.text,
      procedureCode: h.procedureCode,
    }));
    const resp = await apiClient.post<ApiResponse<import('../types/api.types').AgentChatResponse>>(
      '/agent/chat',
      {
        message: request.question,
        wardCode: request.wardCode,
        wardName: request.wardName,
        idempotencyKey,
        history: historyPayload.length > 0 ? historyPayload : undefined,
      },
      {
        timeout,
        signal: controller.signal,
        headers: { 'X-Idempotency-Key': idempotencyKey },
      }
    );
    const agent = unwrapData(resp.data);
    if (agent && agent.answer) {
      markRagBackendSuccess();
      return {
        answer: agent.answer,
        abstained: Boolean(agent.abstained),
        abstentionReason: agent.abstentionReason,
        maxSimilarity:
          agent.maxSimilarity ??
          agent.citations?.[0]?.relevanceScore ??
          (agent.abstained ? 0.4 : 0.9),
        appliedThreshold: agent.appliedThreshold ?? 0.78,
        citations: Array.isArray(agent.citations) ? agent.citations : [],
        cached: Boolean(agent.display?.cached),
        responseTimeMs: agent.totalLatencyMs ?? 0,
        disclaimer:
          agent.disclaimer ||
          'Trợ lý SmartWard AI hỗ trợ tra cứu và điền nháp tờ khai theo quy định hành chính.',
        suggestions: Array.isArray(agent.suggestions) ? agent.suggestions : undefined,
        hitlQueued: Boolean(agent.hitlQueued),
        needsClarification: Boolean(agent.needsClarification),
        agentSteps: Array.isArray(agent.steps) ? agent.steps : [],
        agentActionCards: Array.isArray(agent.actionCards) ? agent.actionCards : [],
        traceId: agent.traceId,
        resolvedProcedureCode: agent.resolvedProcedureCode,
        supportedFormType: agent.supportedFormType,
        display: agent.display,
      };
    }
  } catch (error) {
    // Do NOT stack another blocking wait on /rag/ask when /agent/chat already timed out or failed at network level
    if (isNetworkOrTimeoutError(error)) {
      markRagBackendNetworkFailure();
      throw error;
    }
    // Fall through to /rag/ask only for non-timeout endpoint unavailability (e.g., 404/405)
  } finally {
    clearTimeout(abortTimer);
  }
  return askLegalRag({ ...request, idempotencyKey }, options);
}

// ============================================================================
// 2. Smart Form Precheck & Zero-Trust Vault (Modules 2 & 4)
// ============================================================================

export async function precheckStructuredForm(
  request: StructuredFormPrecheckRequest
): Promise<StructuredFormPrecheckResponse> {
  const resp = await apiClient.post<ApiResponse<StructuredFormPrecheckResponse>>(
    '/forms/precheck',
    request
  );
  return unwrapData(resp.data);
}

export async function precheckFormDocumentImage(
  fileUri: string,
  mimeType: string,
  expectedDocType: string,
  fileName = `doc_${Date.now()}.jpg`
): Promise<FormImagePrecheckResponse> {
  const formData = new FormData();
  formData.append('file', {
    uri: fileUri,
    name: fileName,
    type: mimeType || 'image/jpeg',
  } as unknown as Blob);
  formData.append('formType', expectedDocType);
  const resp = await apiClient.post<ApiResponse<FormImagePrecheckResponse>>(
    '/forms/precheck',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }
  );
  return unwrapData(resp.data);
}

export async function uploadVaultDocument(formData: FormData): Promise<VaultUploadResponse> {
  const resp = await apiClient.post<ApiResponse<VaultUploadResponse>>('/vault/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return unwrapData(resp.data);
}

export async function fetchVaultDocumentOneTime(token: string): Promise<ArrayBuffer> {
  const resp = await apiClient.get<ArrayBuffer>(
    `/vault/view/${encodeURIComponent(token.trim())}`,
    { responseType: 'arraybuffer' }
  );
  return resp.data;
}

// ============================================================================
// 3. Citizen Dossiers & Officer QR Counter Lookup
// ============================================================================

export async function submitCitizenDossier(
  request: SubmitDossierRequest
): Promise<DossierSubmissionResponse> {
  const idempotencyKey =
    request.idempotencyKey || `MOB-${Date.now()}-${request.citizenCccd.slice(-4)}`;
  const resp = await apiClient.post<ApiResponse<DossierSubmissionResponse>>(
    '/dossiers',
    { ...request, idempotencyKey },
    { headers: { 'Idempotency-Key': idempotencyKey } }
  );
  return unwrapData(resp.data);
}

export async function trackCitizenDossier(
  request: DossierTrackingRequest
): Promise<DossierTrackingResponse> {
  const resp = await apiClient.post<ApiResponse<DossierTrackingResponse>>('/dossiers/track', {
    dossierCode: request.dossierCode.trim(),
    last4Cccd: request.last4Cccd.trim(),
  });
  return unwrapData(resp.data);
}

export async function submitCitizenDossierSupplement(
  dossierCode: string,
  request: SubmitDossierSupplementRequest
): Promise<DossierTrackingResponse> {
  const safeCode = encodeURIComponent(dossierCode.trim());
  const resp = await apiClient.post<ApiResponse<DossierTrackingResponse>>(
    `/dossiers/${safeCode}/supplement`,
    {
      last4Cccd: request.last4Cccd.trim(),
      citizenNote: request.citizenNote?.trim() || undefined,
      updatedFields: request.updatedFields,
      additionalVaultDocIds: request.additionalVaultDocIds,
      idempotencyKey: request.idempotencyKey,
    }
  );
  return unwrapData(resp.data);
}

export async function listOfficerDossiers(
  wardCode?: string,
  status?: string
): Promise<OfficerDossierDto[]> {
  const params: Record<string, string> = {};
  if (wardCode) params.wardCode = wardCode.trim();
  if (status) params.status = status.trim();
  const resp = await apiClient.get<ApiResponse<OfficerDossierDto[]>>('/dossiers/officer/list', {
    params,
  });
  const list = unwrapData(resp.data);
  return Array.isArray(list) ? list : [];
}

export async function lookupOfficerDossierByQr(code: string): Promise<OfficerDossierDto> {
  const resp = await apiClient.get<ApiResponse<OfficerDossierDto>>('/dossiers/officer/by-qr', {
    params: { code: code.trim() },
  });
  return unwrapData(resp.data);
}

export async function reviewOfficerDossier(
  dossierCode: string,
  payload: OfficerReviewRequest
): Promise<OfficerDossierDto> {
  const resp = await apiClient.put<ApiResponse<OfficerDossierDto>>(
    `/dossiers/${encodeURIComponent(dossierCode.trim())}/review`,
    payload
  );
  return unwrapData(resp.data);
}

// ============================================================================
// 4. Field Incident Reporting & 2-Phase GPS Triage (Module 3 — Verified Paths)
// ============================================================================

export async function uploadIncidentPhoto(
  uri: string,
  wardCode: string,
  fileName = `incident_${Date.now()}.jpg`,
  mimeType = 'image/jpeg'
): Promise<IncidentPhotoUploadResponse> {
  const formData = new FormData();
  formData.append('file', { uri, name: fileName, type: mimeType } as unknown as Blob);
  formData.append('wardCode', wardCode);
  const resp = await apiClient.post<ApiResponse<IncidentPhotoUploadResponse>>(
    '/issues/photos',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return unwrapData(resp.data);
}

export async function submitCivicIncidentReport(
  request: CivicReportRequest,
  options?: { idempotencyKey?: string }
): Promise<CivicReportResponse> {
  const idempotencyKey = (options?.idempotencyKey || '').trim();
  const config = idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined;
  const { title: _localOnlyTitle, ...apiPayload } = request;
  const resp = await apiClient.post<ApiResponse<CivicReportResponse>>(
    '/issues/report',
    apiPayload,
    config
  );
  const result = unwrapData(resp.data);
  if (!result?.reportCode?.startsWith('RPT_') || !result?.clusterCode?.startsWith('CLUST_')) {
    throw new Error('Máy chủ chưa xác nhận mã phản ánh.');
  }
  return result;
}

export async function fetchIssueClusters(params?: {
  wardCode?: string;
  status?: string;
}): Promise<IssueClusterDto[]> {
  const resp = await apiClient.get<ApiResponse<IssueClusterDto[]>>('/issues/clusters', { params });
  const list = unwrapData(resp.data);
  return Array.isArray(list) ? list : [];
}

/**
 * Option A: Public citizen incident tracking (GET /api/v1/issues/track?code=RPT_...|CLUST_...).
 * Returns backend-sanitized public handling progress (status, assignedUnit, resolutionNote, public handlingHistory).
 */
export async function trackCitizenIncident(code: string): Promise<IssueClusterDto | null> {
  const trimmed = (code || '').trim();
  if (!trimmed) return null;
  const resp = await apiClient.get<ApiResponse<IssueClusterDto>>('/issues/track', {
    params: { code: trimmed },
    timeout: 10000,
  });
  const raw = unwrapData(resp.data);
  if (!raw || typeof raw !== 'object') return null;
  const mapped = mapRawIssueClusters([raw]);
  return mapped[0] ?? null;
}

export function getActiveApiBaseUrl(): string {
  return String(apiClient.defaults.baseURL || DEFAULT_EMULATOR_API_BASE_URL);
}

export async function getOfficerPhotoAuthHeaders(): Promise<Record<string, string>> {
  const token = await getOfficerToken();
  if (!token || isJwtExpired(token)) return {};
  return { Authorization: `Bearer ${token}` };
}

function mapRawIssueClusters(rawList: unknown[]): IssueClusterDto[] {
  return rawList.map((raw) => {
    const item = raw as Record<string, unknown>;
    const rawReports = Array.isArray(item.reports) ? (item.reports as Array<Record<string, unknown>>) : [];
    const mappedReports = rawReports.map((rep) => ({
      reportCode: String(rep.reportCode ?? ''),
      description: String(rep.description ?? ''),
      submittedAt: typeof rep.submittedAt === 'string' ? rep.submittedAt : undefined,
      photoUrls: Array.isArray(rep.photoUrls) ? (rep.photoUrls as string[]) : [],
      reporterPhone: typeof rep.reporterPhone === 'string' ? rep.reporterPhone : undefined,
      addressText: typeof rep.addressText === 'string' ? rep.addressText : undefined,
      latitude: typeof rep.latitude === 'number' ? rep.latitude : Number.isFinite(Number(rep.latitude)) ? Number(rep.latitude) : undefined,
      longitude: typeof rep.longitude === 'number' ? rep.longitude : Number.isFinite(Number(rep.longitude)) ? Number(rep.longitude) : undefined,
    }));
    const rawHistory = Array.isArray(item.handlingHistory)
      ? (item.handlingHistory as Array<Record<string, unknown>>)
      : [];
    const mappedHistory = rawHistory.map((h) => ({
      timestamp: typeof h.timestamp === 'string' ? h.timestamp : undefined,
      actorBadge: typeof h.actorBadge === 'string' ? h.actorBadge : undefined,
      action: typeof h.action === 'string' ? h.action : undefined,
      status: typeof h.status === 'string' ? h.status : undefined,
      assignedUnit: typeof h.assignedUnit === 'string' ? h.assignedUnit : undefined,
      assignedToOfficer: typeof h.assignedToOfficer === 'string' ? h.assignedToOfficer : undefined,
      visibility: typeof h.visibility === 'string' ? h.visibility : undefined,
      note: typeof h.note === 'string' ? h.note : undefined,
    }));
    const rawExternalContacts = Array.isArray(item.externalContacts)
      ? (item.externalContacts as Array<Record<string, unknown>>)
      : [];
    const mappedExternalContacts = rawExternalContacts.map((ec) => ({
      id: typeof ec.id === 'string' ? ec.id : undefined,
      timestamp: typeof ec.timestamp === 'string' ? ec.timestamp : undefined,
      actorBadge: typeof ec.actorBadge === 'string' ? ec.actorBadge : undefined,
      agency: typeof ec.agency === 'string' ? ec.agency : undefined,
      dialedPhone: typeof ec.dialedPhone === 'string' ? ec.dialedPhone : undefined,
      contactPerson: typeof ec.contactPerson === 'string' ? ec.contactPerson : undefined,
      outcome: typeof ec.outcome === 'string' ? ec.outcome : undefined,
      note: typeof ec.note === 'string' ? ec.note : undefined,
    }));
    return {
      id: String(item.id ?? item.clusterCode ?? ''),
      clusterCode: String(item.clusterCode ?? ''),
      category: String(item.category ?? 'ROAD_DAMAGE'),
      centroidLatitude: Number(item.centerLatitude ?? item.centroidLatitude ?? 10.3864),
      centroidLongitude: Number(item.centerLongitude ?? item.centroidLongitude ?? 105.4352),
      title: String(item.title ?? 'Sự cố hiện trường'),
      descriptionSummary: String(item.descriptionSummary ?? item.title ?? ''),
      status: String(item.status ?? 'OPEN'),
      version: typeof item.version === 'number' ? item.version : 0,
      reportCount: Number(item.reportCount ?? 1),
      addressText: typeof item.addressText === 'string' ? item.addressText : undefined,
      locationSource: typeof item.locationSource === 'string' ? item.locationSource : undefined,
      locationAccuracyM: typeof item.locationAccuracyM === 'number' ? item.locationAccuracyM : undefined,
      wardCode: typeof item.wardCode === 'string' ? item.wardCode : undefined,
      wardName: typeof item.wardName === 'string' ? item.wardName : undefined,
      photoUrls: Array.isArray(item.photoUrls) ? (item.photoUrls as string[]) : [],
      photoCount:
        typeof item.photoCount === 'number'
          ? item.photoCount
          : Array.isArray(item.photoUrls)
          ? item.photoUrls.length
          : 0,
      assignedUnit: typeof item.assignedUnit === 'string' ? item.assignedUnit : undefined,
      assignedToOfficer:
        typeof item.assignedToOfficer === 'string' ? item.assignedToOfficer : undefined,
      assignmentTask: typeof item.assignmentTask === 'string' ? item.assignmentTask : undefined,
      assignedByBadge: typeof item.assignedByBadge === 'string' ? item.assignedByBadge : undefined,
      assignedAt: typeof item.assignedAt === 'string' ? item.assignedAt : undefined,
      resolutionNote: typeof item.resolutionNote === 'string' ? item.resolutionNote : undefined,
      externalContactAgency:
        typeof item.externalContactAgency === 'string' ? item.externalContactAgency : undefined,
      externalContactAt: typeof item.externalContactAt === 'string' ? item.externalContactAt : undefined,
      externalContactNote:
        typeof item.externalContactNote === 'string' ? item.externalContactNote : undefined,
      externalContacts: mappedExternalContacts,
      handlingHistory: mappedHistory,
      reports: mappedReports,
      createdAt: String(item.firstReportedAt ?? item.createdAt ?? new Date().toISOString()),
      lastReportAt: String(item.lastReportedAt ?? item.createdAt ?? new Date().toISOString()),
    };
  });
}

export async function fetchOfficerIssueClusters(params?: {
  wardCode?: string;
  status?: string;
}): Promise<IssueClusterDto[]> {
  const effectiveParams = {
    status: 'ALL',
    ...(params || {}),
  };
  const resp = await apiClient.get<ApiResponse<unknown[]>>('/issues/officer/clusters', {
    params: effectiveParams,
  });
  const list = unwrapData(resp.data);
  return Array.isArray(list) ? mapRawIssueClusters(list) : [];
}

export async function fetchOfficerIssueClusterDetail(clusterCode: string): Promise<IssueClusterDto> {
  const resp = await apiClient.get<ApiResponse<unknown>>(
    `/issues/officer/clusters/${encodeURIComponent(clusterCode.trim())}`
  );
  const item = unwrapData(resp.data);
  return mapRawIssueClusters([item])[0];
}

export async function fetchOfficerHitlQueue(): Promise<HitlGrayZoneItemDto[]> {
  const resp = await apiClient.get<ApiResponse<Array<Record<string, unknown>>>>('/rag/hitl-queue');
  const list = unwrapData(resp.data);
  if (!Array.isArray(list)) return [];
  return list.map((raw) => {
    const questionText = String(raw.query ?? raw.question ?? '').trim();
    const sim = Number(raw.similarityScore ?? raw.maxSimilarity ?? 0);
    return {
      id: String(raw.id ?? ''),
      question: questionText,
      query: questionText,
      maxSimilarity: Number.isFinite(sim) ? sim : 0,
      similarityScore: Number.isFinite(sim) ? sim : 0,
      suggestedAnswer: String(raw.suggestedAnswer ?? ''),
      approvedAnswer:
        typeof raw.approvedAnswer === 'string' ? raw.approvedAnswer : undefined,
      status: String(raw.status ?? 'PENDING'),
      wardName: typeof raw.wardName === 'string' ? raw.wardName : undefined,
      legalReference:
        typeof raw.legalReference === 'string' ? raw.legalReference : undefined,
      candidateProcedureName:
        typeof raw.candidateProcedureName === 'string'
          ? raw.candidateProcedureName
          : undefined,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
      resolvedAt: typeof raw.resolvedAt === 'string' ? raw.resolvedAt : undefined,
      resolvedBy: typeof raw.resolvedBy === 'string' ? raw.resolvedBy : undefined,
    };
  });
}

export async function resolveOfficerHitlItem(
  id: string,
  approvedAnswer: string,
  officerName?: string
): Promise<HitlGrayZoneItemDto> {
  const resp = await apiClient.post<ApiResponse<HitlGrayZoneItemDto>>(
    `/rag/hitl-queue/${encodeURIComponent(id.trim())}/resolve`,
    {
      approvedAnswer: approvedAnswer.trim(),
      officerName: officerName?.trim() || undefined,
    }
  );
  return unwrapData(resp.data);
}

export async function submitOfficerClusterHandling(
  clusterCode: string,
  payload: ClusterHandlingUpdateRequest
): Promise<IssueClusterDto> {
  const resp = await apiClient.patch<ApiResponse<unknown>>(
    `/issues/clusters/${encodeURIComponent(clusterCode.trim())}/status`,
    payload
  );
  const raw = unwrapData(resp.data);
  return mapRawIssueClusters([raw])[0];
}

export async function updateIssueClusterStatus(
  clusterCode: string,
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED',
  note?: string
): Promise<IssueClusterDto> {
  return submitOfficerClusterHandling(clusterCode, { status, resolutionNote: note });
}

// ============================================================================
// 5. Officer Auth (OfficerAuthController.java)
// ============================================================================

export async function loginOfficer(request: OfficerLoginRequest): Promise<OfficerLoginResponse> {
  const resp = await apiClient.post<ApiResponse<OfficerLoginResponse>>(
    '/auth/officer/login',
    {
      badgeId: request.badgeId.trim().toUpperCase(),
      pin: request.pin.trim(),
      wardCode: request.wardCode?.trim() || undefined,
    },
    { timeout: OFFICER_AUTH_TIMEOUT_MS }
  );
  return unwrapData(resp.data);
}

export async function fetchCurrentOfficer(): Promise<OfficerPrincipal> {
  const resp = await apiClient.get<ApiResponse<OfficerPrincipal>>('/auth/officer/me', {
    timeout: OFFICER_AUTH_TIMEOUT_MS,
  });
  return unwrapData(resp.data);
}

export async function changeOfficerPin(request: OfficerChangePinRequest): Promise<unknown> {
  const resp = await apiClient.post<ApiResponse<unknown>>('/auth/officer/change-pin', request, {
    timeout: OFFICER_AUTH_TIMEOUT_MS,
  });
  return unwrapData(resp.data);
}

export async function logoutOfficer(): Promise<void> {
  try {
    await apiClient.post('/auth/officer/logout', undefined, { timeout: OFFICER_AUTH_TIMEOUT_MS });
  } finally {
    await clearOfficerSession();
  }
}

// ============================================================================
// 6. Ward Registry Dynamic Sync (TASK-024) & Push Notifications (TASK-023)
// ============================================================================

export async function fetchWardsCatalog(params?: {
  q?: string;
  type?: string;
  includeBoundary?: boolean;
}): Promise<WardListApiResponse> {
  const resp = await apiClient.get<ApiResponse<WardListApiResponse>>('/wards', {
    params: {
      q: params?.q,
      type: params?.type,
      includeBoundary: params?.includeBoundary ?? true,
    },
    timeout: PROCEDURES_SYNC_TIMEOUT_MS,
  });
  return unwrapData(resp.data);
}

export async function registerPushDevice(
  request: RegisterPushDeviceRequest
): Promise<RegisterPushDeviceResponse> {
  const resp = await apiClient.post<ApiResponse<RegisterPushDeviceResponse>>(
    '/notifications/register-device',
    request
  );
  return unwrapData(resp.data);
}

export async function unregisterPushDevice(expoPushToken: string): Promise<{ unregistered: boolean }> {
  const resp = await apiClient.post<ApiResponse<{ unregistered: boolean }>>(
    '/notifications/unregister-device',
    { expoPushToken }
  );
  return unwrapData(resp.data);
}

export async function fetchOfficerUrgentAlerts(): Promise<UrgentIncidentAlertDto[]> {
  const resp = await apiClient.get<ApiResponse<UrgentIncidentAlertDto[]>>(
    '/issues/officer/urgent-alerts'
  );
  const data = unwrapData(resp.data);
  return Array.isArray(data) ? data : [];
}

export async function registerOfficerPushToken(
  request: RegisterOfficerPushRequest
): Promise<RegisterPushDeviceResponse> {
  const resp = await apiClient.post<ApiResponse<RegisterPushDeviceResponse>>(
    '/issues/officer/push-token',
    request
  );
  return unwrapData(resp.data);
}

export async function unregisterOfficerPushToken(
  expoPushToken?: string | null
): Promise<{ unregistered: boolean }> {
  const resp = await apiClient.post<ApiResponse<{ unregistered: boolean }>>(
    '/issues/officer/push-token/unregister',
    expoPushToken ? { expoPushToken } : {}
  );
  return unwrapData(resp.data);
}
