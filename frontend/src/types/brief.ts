export type VerificationStatus =
  | 'confirmed'
  | 'unclear'
  | 'missing'
  | 'unverified'
  | 'needs_review';

export type ImpactLevel = 'high' | 'medium' | 'low';

export type BriefStatus = 'ready' | 'in_review' | 'needs_clarification' | 'draft';

export type ScopeBucket = 'must_have' | 'should_have' | 'could_have' | 'needs_clarification';

export type EvidenceSource = 'original_request' | 'client_questionnaire' | 'manual';

export interface EvidenceSpan {
  id: string;
  requirementId: string;
  requirementTitle: string;
  quote: string;
  startIndex: number | null;
  endIndex: number | null;
  verificationStatus: 'verified' | 'partial' | 'unverified';
  evidenceSource?: EvidenceSource;
  note?: string;
}

export interface RequirementItem {
  id: string;
  title: string;
  explanation: string;
  category: 'confirmed' | 'unclear' | 'missing';
  sourceEvidence: string | null;
  evidenceSource?: EvidenceSource;
  verificationStatus: VerificationStatus;
  impactLevel: ImpactLevel;
  scopeBucket: ScopeBucket;
  dependencies: string[];
  origin: 'client_stated' | 'ai_inferred' | 'user_edited';
}

export interface RiskContradiction {
  id: string;
  title: string;
  description: string;
  kind: 'contradiction' | 'scope_risk' | 'technical_dependency';
  severity: ImpactLevel;
  sourceEvidenceA?: string;
  sourceEvidenceB?: string;
  affectedRequirements: string[];
  resolved: boolean;
}

export interface UnresolvedDecision {
  id: string;
  title: string;
  description: string;
  impactLevel: ImpactLevel;
  dependencyCount: number;
  urgency: 'immediate' | 'before_build' | 'later';
  status: 'open' | 'answered' | 'deferred';
  affectedComponent: string;
  recommendedAction: string;
  resolvedAnswer?: string;
}

export interface ClientQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  affectedRequirement: string;
  priority: ImpactLevel;
  suggestedChoices: string[];
  status: 'pending' | 'sent' | 'answered';
  confirmedAnswer?: string;
}

export interface ScopeScenario {
  id: string;
  title: string;
  originalSummary: string;
  proposedChange: string;
  createdAt: string;
  status: 'proposed' | 'accepted' | 'rejected';
  addedRequirements: string[];
  removedRequirements: string[];
  modifiedRequirements: string[];
  affectedComponents: string[];
  dependencies: string[];
  newDecisionsRequired: string[];
  possibleRisks: string[];
  questionsForClient: string[];
  consequenceSummary: string;
  estimatedDebtDelta: number;
}

export interface FinalBriefContent {
  projectOverview: string;
  objectives: string[];
  deliverables: string[];
  outOfScope: string[];
  acceptanceCriteria: string[];
  assumptionsAndLimitations: string[];
}

export interface ProjectBrief {
  id: string;
  name: string;
  clientName: string;
  createdAt: string;
  updatedAt: string;
  status: BriefStatus;
  isDemo: boolean;
  analysisMode: 'demo' | 'gemini';
  rawClientRequest: string;
  projectContext?: string;
  targetDeadline?: string;
  budgetRange?: string;
  requirements: RequirementItem[];
  risks: RiskContradiction[];
  evidence: EvidenceSpan[];
  decisions: UnresolvedDecision[];
  questions: ClientQuestion[];
  scenarios: ScopeScenario[];
  finalBrief: FinalBriefContent;
}

export interface BackendHealth {
  connected: boolean;
  geminiConfigured: boolean;
  activeMode: 'gemini' | 'demo';
  modelName: string;
  lastCheckedAt: string;
  message?: string;
}

export interface WorkspaceSettings {
  userName: string;
  userRole: string;
  studioName: string;
  preferredAnalysisMode: 'auto' | 'demo' | 'gemini';
  strictEvidenceCheck: boolean;
}

// --- Client Clarification Portal Types ---
export type InvitationStatus = 'pending' | 'used' | 'revoked' | 'expired';
export type DeveloperReviewStatus = 'pending_review' | 'approved' | 'changes_requested';
export type QuestionnaireCategory =
  | 'objectives'
  | 'design'
  | 'functionality'
  | 'authentication'
  | 'payments'
  | 'integrations'
  | 'delivery'
  | 'content'
  | 'budget'
  | 'project_specific';
export type QuestionType = 'single_select' | 'multi_select' | 'text';
export type FeaturePriorityChoice =
  | 'must_have'
  | 'should_have'
  | 'could_have'
  | 'not_needed'
  | 'need_more_info';
export type BudgetFlexibility = 'strict' | 'somewhat_flexible' | 'flexible' | 'not_sure';
export type PhasingWillingness = 'yes' | 'open_to_it' | 'no' | 'not_sure';

export interface QuestionOption {
  id: string;
  label: string;
  value: string;
  isSpecial: boolean;
}

export interface QuestionnaireQuestion {
  id: string;
  category: QuestionnaireCategory;
  questionType: QuestionType;
  prompt: string;
  helperText?: string | null;
  required: boolean;
  linkedRequirementId?: string | null;
  options: QuestionOption[];
}

export interface FeaturePriorityItem {
  id: string;
  requirementId?: string | null;
  featureTitle: string;
  featureDescription: string;
  suggestedPriority: FeaturePriorityChoice;
  clientPriority?: FeaturePriorityChoice | null;
  clientNote?: string | null;
  origin: 'extracted' | 'ai_suggested' | 'client_added';
}

export interface ClientQuestionResponse {
  questionId: string;
  selectedOptions: string[];
  otherText?: string | null;
  textAnswer?: string | null;
  answeredAt?: string | null;
}

export interface BudgetPreference {
  approximateBudget: string;
  budgetFlexibility: BudgetFlexibility;
  preferredTimeline: string;
  willingToPhase: PhasingWillingness;
  essentialOverOptional: PhasingWillingness;
  additionalNotes?: string | null;
  mismatchWarnings?: string[];
  updatedAt?: string | null;
}

export interface InvitationAuditLog {
  id: string;
  eventType: string;
  actor: string;
  detail: string;
  createdAt: string;
}

export interface ClientInvitationSummary {
  id: string;
  briefId: string;
  clientName: string;
  clientEmail?: string | null;
  tokenPrefix: string;
  requireEmailOtp: boolean;
  otpVerified: boolean;
  status: InvitationStatus;
  developerReviewStatus: DeveloperReviewStatus;
  createdAt: string;
  expiresAt: string;
  submittedAt?: string | null;
  revokedAt?: string | null;
  reviewedAt?: string | null;
  projectSummaryForClient: string;
  totalQuestions: number;
  answeredQuestions: number;
  completionPercent: number;
  questions: QuestionnaireQuestion[];
  responses: ClientQuestionResponse[];
  featurePriorities: FeaturePriorityItem[];
  budgetPreference?: BudgetPreference | null;
  auditLogs?: InvitationAuditLog[];
}

export interface CreateInvitationResponse {
  invitation: ClientInvitationSummary;
  invitationToken: string;
  accessCode: string;
  portalPath: string;
}

export interface ClientPortalMetadata {
  projectName: string;
  clientName: string;
  status: InvitationStatus;
  requireEmailOtp: boolean;
  otpVerified: boolean;
  maskedEmail?: string | null;
  expiresAt: string;
  projectSummaryForClient: string;
}

export interface RequestOtpResponse {
  sent: boolean;
  deliveryMode: 'email' | 'simulated';
  message: string;
  simulatedOtpPreview?: string | null;
}

export interface ClientPortalQuestionnairePayload {
  projectName: string;
  clientName: string;
  projectSummary: string;
  expiresAt: string;
  submittedAt?: string | null;
  status: InvitationStatus;
  questions: QuestionnaireQuestion[];
  featurePriorities: FeaturePriorityItem[];
  existingResponses: ClientQuestionResponse[];
  existingBudgetPreference?: BudgetPreference | null;
}

export interface ClientPortalSubmitPayload {
  accessCode: string;
  otpCode?: string;
  responses: ClientQuestionResponse[];
  featurePriorities: Array<{
    id: string;
    clientPriority: FeaturePriorityChoice;
    clientNote?: string | null;
  }>;
  additionalFeatures: Array<{
    featureTitle: string;
    featureDescription: string;
    clientPriority: FeaturePriorityChoice;
    clientNote?: string | null;
  }>;
  budgetPreference: BudgetPreference;
  mode?: 'auto' | 'demo' | 'gemini';
}

export interface ClientPortalSubmitResponse {
  submitted: boolean;
  submittedAt: string;
  projectName: string;
  answeredQuestions: number;
  mismatchWarnings: string[];
  message: string;
}

// --- Freelancer Authentication & Profile Types ---
export interface FreelancerAccount {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface FreelancerProfile {
  id: string;
  freelancerId: string;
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
  updatedAt: string;
}

export interface AuthStateResponse {
  authenticated: boolean;
  freelancer: FreelancerAccount;
  profile: FreelancerProfile;
  csrfToken: string;
  sessionExpiresAt: string;
}

export interface ForgotPasswordResponse {
  accepted: boolean;
  deliveryMode: 'email' | 'simulated';
  message: string;
  simulatedResetToken?: string | null;
}

export interface SessionSummary {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  rememberMe: boolean;
  userAgent?: string | null;
  ipAddress?: string | null;
  isCurrent: boolean;
}

// --- Clarity Loop — Intelligent Requirement Resolution Types ---
export type ClarityStatus =
  | 'confirmed'
  | 'clarified'
  | 'partially_clarified'
  | 'still_unclear'
  | 'conflicting'
  | 'awaiting_response';

export type ClarityReviewStatus =
  | 'pending'
  | 'approved'
  | 'clarification_requested'
  | 'manually_resolved';

export interface ClarityEvidenceItem {
  sourceType: 'original_request' | 'client_response' | 'freelancer_resolution';
  quote: string;
  verified: boolean;
  recordedAt: string;
  note?: string | null;
}

export interface ClarityRevision {
  id: string;
  actor: string;
  action: string;
  fromStatus?: ClarityStatus | null;
  toStatus: ClarityStatus;
  clientQuestion?: string | null;
  clientAnswer?: string | null;
  explanation: string;
  followUpQuestion?: string | null;
  evidenceSnapshot: ClarityEvidenceItem[];
  createdAt: string;
}

export interface RequirementClarification {
  id: string;
  briefId: string;
  requirementId: string;
  requirementTitle: string;
  originalRequirementText: string;
  originalSource: string;
  currentStatus: ClarityStatus;
  previousStatus?: ClarityStatus | null;
  clientQuestion?: string | null;
  clientAnswer?: string | null;
  remainingInformationNeeded?: string | null;
  resolutionExplanation: string;
  supportingEvidence: ClarityEvidenceItem[];
  followUpQuestion?: string | null;
  followUpWhy?: string | null;
  followUpChoices: string[];
  askedQuestionsHistory: string[];
  manualReviewFlagged: boolean;
  freelancerReviewStatus: ClarityReviewStatus;
  freelancerReviewNote?: string | null;
  updatedAt: string;
  revisions: ClarityRevision[];
}

export interface ClarityLoopSummary {
  totalRequirements: number;
  resolvedRequirements: number;
  confirmedCount: number;
  clarifiedCount: number;
  partiallyClarifiedCount: number;
  stillUnclearCount: number;
  conflictingCount: number;
  awaitingResponseCount: number;
  manualReviewCount: number;
}

export interface ClarityLoopDashboard {
  briefId: string;
  briefName: string;
  clientName: string;
  summary: ClarityLoopSummary;
  requirements: RequirementClarification[];
}
