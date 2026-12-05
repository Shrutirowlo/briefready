import type {
  AnalyzeBriefInput,
  CompareScopeInput,
} from '../hooks/briefContext';
import type {
  AuthStateResponse,
  BackendHealth,
  ClarityLoopDashboard,
  ClientInvitationSummary,
  ClientPortalMetadata,
  ClientPortalQuestionnairePayload,
  ClientPortalSubmitPayload,
  ClientPortalSubmitResponse,
  ClientQuestion,
  CreateInvitationResponse,
  DeveloperReviewStatus,
  FinalBriefContent,
  ForgotPasswordResponse,
  FreelancerProfile,
  ProjectBrief,
  RequestOtpResponse,
  RequirementClarification,
  RequirementItem,
  ScopeScenario,
  SessionSummary,
} from '../types/brief';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

let inMemoryCsrfToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setInMemoryCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)briefready_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  isNetworkError: boolean;

  constructor(message: string, status = 0, code = 'api_error', isNetworkError = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const method = (init?.method ?? 'GET').toUpperCase();
  const isPublicPortal = path.startsWith('/api/client-portal/');
  const isAuthBootstrap =
    path.startsWith('/api/auth/login') ||
    path.startsWith('/api/auth/register') ||
    path.startsWith('/api/auth/forgot-password') ||
    path.startsWith('/api/auth/reset-password') ||
    path === '/api/auth/me';

  const csrfToken = inMemoryCsrfToken ?? readCsrfCookie();
  const csrfHeader: Record<string, string> =
    !isPublicPortal &&
    csrfToken &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
      ? { 'X-CSRF-Token': csrfToken }
      : {};

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...csrfHeader,
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach BriefReady backend server. Make sure FastAPI is running on port 8000.',
      0,
      'network_error',
      true
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !isPublicPortal && !isAuthBootstrap && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const errObj = (data ?? {}) as { detail?: string; error?: string };
    throw new ApiError(
      errObj.detail || `Request failed with status ${response.status}`,
      response.status,
      errObj.error || 'http_error',
      false
    );
  }

  return data as T;
}

export function fetchBackendHealth(): Promise<BackendHealth> {
  return apiRequest<BackendHealth>('/api/health');
}

export function fetchBriefs(): Promise<ProjectBrief[]> {
  return apiRequest<ProjectBrief[]>('/api/briefs');
}

export function analyzeBriefApi(input: AnalyzeBriefInput): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>('/api/briefs/analyze', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateBriefMetaApi(
  briefId: string,
  patch: Partial<
    Pick<
      ProjectBrief,
      'name' | 'clientName' | 'status' | 'projectContext' | 'targetDeadline' | 'budgetRange'
    >
  >
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteBriefApi(briefId: string): Promise<void> {
  return apiRequest<void>(`/api/briefs/${briefId}`, {
    method: 'DELETE',
  });
}

export function addRequirementApi(
  briefId: string,
  req: Omit<RequirementItem, 'id'>
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/requirements`, {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function updateRequirementApi(
  briefId: string,
  reqId: string,
  patch: Partial<RequirementItem>
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/requirements/${reqId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteRequirementApi(briefId: string, reqId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/requirements/${reqId}`, {
    method: 'DELETE',
  });
}

export function toggleRiskApi(briefId: string, riskId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/risks/${riskId}/toggle`, {
    method: 'POST',
  });
}

export function resolveDecisionApi(
  briefId: string,
  decisionId: string,
  answer?: string
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/decisions/${decisionId}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ answer: answer || null }),
  });
}

export function reopenDecisionApi(briefId: string, decisionId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/decisions/${decisionId}/reopen`, {
    method: 'POST',
  });
}

export function deferDecisionApi(briefId: string, decisionId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/decisions/${decisionId}/defer`, {
    method: 'POST',
  });
}

export function addQuestionApi(
  briefId: string,
  question: Omit<ClientQuestion, 'id'>
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/questions`, {
    method: 'POST',
    body: JSON.stringify(question),
  });
}

export function answerQuestionApi(
  briefId: string,
  questionId: string,
  answer: string
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/questions/${questionId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ answer }),
  });
}

export function markQuestionSentApi(briefId: string, questionId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/questions/${questionId}/sent`, {
    method: 'POST',
  });
}

export function compareScopeApi(
  briefId: string,
  input: CompareScopeInput & { mode?: 'auto' | 'demo' | 'gemini' }
): Promise<ScopeScenario> {
  return apiRequest<ScopeScenario>(`/api/briefs/${briefId}/scenarios/compare`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateScenarioStatusApi(
  briefId: string,
  scenarioId: string,
  status: ScopeScenario['status']
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/scenarios/${scenarioId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function updateFinalBriefApi(
  briefId: string,
  finalBrief: FinalBriefContent
): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/final-brief`, {
    method: 'PUT',
    body: JSON.stringify(finalBrief),
  });
}

export function regenerateFinalBriefApi(briefId: string): Promise<ProjectBrief> {
  return apiRequest<ProjectBrief>(`/api/briefs/${briefId}/final-brief/regenerate`, {
    method: 'POST',
  });
}

export function resetDemoApi(): Promise<ProjectBrief[]> {
  return apiRequest<ProjectBrief[]>('/api/demo/reset', {
    method: 'POST',
  });
}

// --- Client Clarification Portal APIs ---
export function listAllInvitationsApi(): Promise<ClientInvitationSummary[]> {
  return apiRequest<ClientInvitationSummary[]>('/api/invitations');
}

export function listInvitationsApi(briefId: string): Promise<ClientInvitationSummary[]> {
  return apiRequest<ClientInvitationSummary[]>(`/api/briefs/${briefId}/invitations`);
}

export function createInvitationApi(
  briefId: string,
  payload: {
    clientEmail?: string;
    expiresInDays?: number;
    requireEmailOtp?: boolean;
    mode?: 'auto' | 'demo' | 'gemini';
  }
): Promise<CreateInvitationResponse> {
  return apiRequest<CreateInvitationResponse>(`/api/briefs/${briefId}/invitations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function revokeInvitationApi(
  briefId: string,
  invitationId: string
): Promise<ClientInvitationSummary> {
  return apiRequest<ClientInvitationSummary>(
    `/api/briefs/${briefId}/invitations/${invitationId}/revoke`,
    { method: 'POST' }
  );
}

export function regenerateInvitationApi(
  briefId: string,
  invitationId: string
): Promise<CreateInvitationResponse> {
  return apiRequest<CreateInvitationResponse>(
    `/api/briefs/${briefId}/invitations/${invitationId}/regenerate`,
    { method: 'POST' }
  );
}

export function reviewInvitationApi(
  briefId: string,
  invitationId: string,
  payload: { reviewStatus: DeveloperReviewStatus; approveUpdates?: boolean }
): Promise<ClientInvitationSummary> {
  return apiRequest<ClientInvitationSummary>(
    `/api/briefs/${briefId}/invitations/${invitationId}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function getClientPortalMetadataApi(token: string): Promise<ClientPortalMetadata> {
  return apiRequest<ClientPortalMetadata>(`/api/client-portal/${encodeURIComponent(token)}`);
}

export function requestPortalOtpApi(token: string): Promise<RequestOtpResponse> {
  return apiRequest<RequestOtpResponse>(
    `/api/client-portal/${encodeURIComponent(token)}/request-otp`,
    { method: 'POST' }
  );
}

export function verifyClientPortalApi(
  token: string,
  payload: { accessCode: string; otpCode?: string }
): Promise<ClientPortalQuestionnairePayload> {
  return apiRequest<ClientPortalQuestionnairePayload>(
    `/api/client-portal/${encodeURIComponent(token)}/verify`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function submitClientPortalApi(
  token: string,
  payload: ClientPortalSubmitPayload
): Promise<ClientPortalSubmitResponse> {
  return apiRequest<ClientPortalSubmitResponse>(
    `/api/client-portal/${encodeURIComponent(token)}/submit`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function saveClientPortalDraftApi(
  token: string,
  payload: {
    accessCode: string;
    otpCode?: string;
    responses: ClientPortalSubmitPayload['responses'];
    featurePriorities: ClientPortalSubmitPayload['featurePriorities'];
    budgetPreference?: ClientPortalSubmitPayload['budgetPreference'];
  }
): Promise<{ saved: boolean; savedAt: string; answeredQuestions: number }> {
  return apiRequest<{ saved: boolean; savedAt: string; answeredQuestions: number }>(
    `/api/client-portal/${encodeURIComponent(token)}/save-draft`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

// --- Freelancer Authentication & Profile APIs ---
export function registerApi(payload: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  studioName?: string;
}): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginApi(payload: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutApi(): Promise<{ loggedOut: boolean }> {
  return apiRequest<{ loggedOut: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export function fetchAuthMeApi(): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>('/api/auth/me');
}

export function forgotPasswordApi(email: string): Promise<ForgotPasswordResponse> {
  return apiRequest<ForgotPasswordResponse>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPasswordApi(payload: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ reset: boolean; message: string }> {
  return apiRequest<{ reset: boolean; message: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchProfileApi(): Promise<FreelancerProfile> {
  return apiRequest<FreelancerProfile>('/api/profile');
}

export function updateProfileApi(payload: {
  fullName: string;
  photoUrl?: string | null;
  professionalTitle: string;
  bio: string;
  skills: string[];
  studioName: string;
  portfolioUrl?: string | null;
  contactInfo?: string | null;
  preferredAnalysisMode: 'auto' | 'demo' | 'gemini';
  strictEvidenceCheck: boolean;
}): Promise<AuthStateResponse> {
  return apiRequest<AuthStateResponse>('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function changePasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ changed: boolean; message: string }> {
  return apiRequest<{ changed: boolean; message: string }>('/api/profile/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listSessionsApi(): Promise<SessionSummary[]> {
  return apiRequest<SessionSummary[]>('/api/auth/sessions');
}

export function revokeOtherSessionsApi(): Promise<{ revokedCount: number }> {
  return apiRequest<{ revokedCount: number }>('/api/auth/sessions/revoke-others', {
    method: 'POST',
  });
}

// --- Clarity Loop APIs ---
export function getClarityLoopApi(briefId: string): Promise<ClarityLoopDashboard> {
  return apiRequest<ClarityLoopDashboard>(`/api/briefs/${briefId}/clarity-loop`);
}

export function evaluateClarityLoopApi(
  briefId: string,
  mode: 'auto' | 'demo' | 'gemini' = 'auto'
): Promise<ClarityLoopDashboard> {
  return apiRequest<ClarityLoopDashboard>(`/api/briefs/${briefId}/clarity-loop/evaluate`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function reviewClarityRequirementApi(
  briefId: string,
  clarificationId: string,
  payload: {
    action: 'approve' | 'request_clarification' | 'mark_resolved';
    reason?: string;
    followUpQuestion?: string;
    followUpChoices?: string[];
  }
): Promise<RequirementClarification> {
  return apiRequest<RequirementClarification>(
    `/api/briefs/${briefId}/clarity-loop/${clarificationId}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}
