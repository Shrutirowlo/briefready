from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


VerificationStatus = Literal["confirmed", "unclear", "missing", "unverified", "needs_review"]
EvidenceVerification = Literal["verified", "partial", "unverified"]
ImpactLevel = Literal["high", "medium", "low"]
BriefStatus = Literal["ready", "in_review", "needs_clarification", "draft"]
ScopeBucket = Literal["must_have", "should_have", "could_have", "needs_clarification"]
RequirementCategory = Literal["confirmed", "unclear", "missing"]
RequirementOrigin = Literal["client_stated", "ai_inferred", "user_edited"]
RiskKind = Literal["contradiction", "scope_risk", "technical_dependency"]
DecisionUrgency = Literal["immediate", "before_build", "later"]
DecisionStatus = Literal["open", "answered", "deferred"]
QuestionStatus = Literal["pending", "sent", "answered"]
ScenarioStatus = Literal["proposed", "accepted", "rejected"]
AnalysisMode = Literal["demo", "gemini"]
EvidenceSource = Literal["original_request", "client_questionnaire", "manual"]

InvitationStatus = Literal["pending", "used", "revoked", "expired"]
DeveloperReviewStatus = Literal["pending_review", "approved", "changes_requested"]
QuestionnaireCategory = Literal[
    "objectives",
    "design",
    "functionality",
    "authentication",
    "payments",
    "integrations",
    "delivery",
    "content",
    "budget",
    "project_specific",
]
QuestionType = Literal["single_select", "multi_select", "text"]
FeaturePriorityChoice = Literal[
    "must_have",
    "should_have",
    "could_have",
    "not_needed",
    "need_more_info",
]
BudgetFlexibility = Literal["strict", "somewhat_flexible", "flexible", "not_sure"]
PhasingWillingness = Literal["yes", "open_to_it", "no", "not_sure"]


class EvidenceSpanSchema(CamelModel):
    id: str
    requirement_id: str
    requirement_title: str
    quote: str
    start_index: Optional[int] = None
    end_index: Optional[int] = None
    verification_status: EvidenceVerification
    evidence_source: EvidenceSource = "original_request"
    note: Optional[str] = None


class RequirementItemSchema(CamelModel):
    id: str
    title: str
    explanation: str
    category: RequirementCategory
    source_evidence: Optional[str] = None
    evidence_source: EvidenceSource = "original_request"
    verification_status: VerificationStatus
    impact_level: ImpactLevel
    scope_bucket: ScopeBucket
    dependencies: list[str] = Field(default_factory=list)
    origin: RequirementOrigin = "client_stated"


class RiskContradictionSchema(CamelModel):
    id: str
    title: str
    description: str
    kind: RiskKind
    severity: ImpactLevel
    source_evidence_a: Optional[str] = None
    source_evidence_b: Optional[str] = None
    affected_requirements: list[str] = Field(default_factory=list)
    resolved: bool = False


class UnresolvedDecisionSchema(CamelModel):
    id: str
    title: str
    description: str
    impact_level: ImpactLevel
    dependency_count: int = 1
    urgency: DecisionUrgency
    status: DecisionStatus = "open"
    affected_component: str
    recommended_action: str
    resolved_answer: Optional[str] = None


class ClientQuestionSchema(CamelModel):
    id: str
    question: str
    why_it_matters: str
    affected_requirement: str
    priority: ImpactLevel
    suggested_choices: list[str] = Field(default_factory=list)
    status: QuestionStatus = "pending"
    confirmed_answer: Optional[str] = None


class ScopeScenarioSchema(CamelModel):
    id: str
    title: str
    original_summary: str
    proposed_change: str
    created_at: str
    status: ScenarioStatus = "proposed"
    added_requirements: list[str] = Field(default_factory=list)
    removed_requirements: list[str] = Field(default_factory=list)
    modified_requirements: list[str] = Field(default_factory=list)
    affected_components: list[str] = Field(default_factory=list)
    dependencies: list[str] = Field(default_factory=list)
    new_decisions_required: list[str] = Field(default_factory=list)
    possible_risks: list[str] = Field(default_factory=list)
    questions_for_client: list[str] = Field(default_factory=list)
    consequence_summary: str
    estimated_debt_delta: int = 0


class FinalBriefContentSchema(CamelModel):
    project_overview: str
    objectives: list[str] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)
    out_of_scope: list[str] = Field(default_factory=list)
    acceptance_criteria: list[str] = Field(default_factory=list)
    assumptions_and_limitations: list[str] = Field(default_factory=list)


class ProjectBriefSchema(CamelModel):
    id: str
    name: str
    client_name: str
    created_at: str
    updated_at: str
    status: BriefStatus
    is_demo: bool
    analysis_mode: AnalysisMode
    raw_client_request: str
    project_context: Optional[str] = None
    target_deadline: Optional[str] = None
    budget_range: Optional[str] = None
    requirements: list[RequirementItemSchema] = Field(default_factory=list)
    risks: list[RiskContradictionSchema] = Field(default_factory=list)
    evidence: list[EvidenceSpanSchema] = Field(default_factory=list)
    decisions: list[UnresolvedDecisionSchema] = Field(default_factory=list)
    questions: list[ClientQuestionSchema] = Field(default_factory=list)
    scenarios: list[ScopeScenarioSchema] = Field(default_factory=list)
    final_brief: FinalBriefContentSchema


# Request payloads
class AnalyzeBriefRequest(CamelModel):
    name: str = Field(min_length=2, max_length=200)
    client_name: str = Field(min_length=2, max_length=200)
    raw_client_request: str = Field(min_length=20)
    project_context: Optional[str] = None
    target_deadline: Optional[str] = None
    budget_range: Optional[str] = None
    mode: Literal["auto", "demo", "gemini"] = "auto"


class UpdateBriefMetaRequest(CamelModel):
    name: Optional[str] = None
    client_name: Optional[str] = None
    status: Optional[BriefStatus] = None
    project_context: Optional[str] = None
    target_deadline: Optional[str] = None
    budget_range: Optional[str] = None


class CreateRequirementRequest(CamelModel):
    title: str = Field(min_length=2)
    explanation: str = Field(min_length=2)
    category: RequirementCategory = "unclear"
    source_evidence: Optional[str] = None
    impact_level: ImpactLevel = "medium"
    scope_bucket: ScopeBucket = "must_have"
    dependencies: list[str] = Field(default_factory=list)
    origin: RequirementOrigin = "user_edited"


class UpdateRequirementRequest(CamelModel):
    title: Optional[str] = None
    explanation: Optional[str] = None
    category: Optional[RequirementCategory] = None
    source_evidence: Optional[str] = None
    impact_level: Optional[ImpactLevel] = None
    scope_bucket: Optional[ScopeBucket] = None
    dependencies: Optional[list[str]] = None
    origin: Optional[RequirementOrigin] = None


class DecisionResolveRequest(CamelModel):
    answer: Optional[str] = None


class CreateQuestionRequest(CamelModel):
    question: str = Field(min_length=5)
    why_it_matters: str = "Clarifies scope before implementation."
    affected_requirement: str = "General Project Scope"
    priority: ImpactLevel = "medium"
    suggested_choices: list[str] = Field(default_factory=list)


class AnswerQuestionRequest(CamelModel):
    answer: str = Field(min_length=1)


class CompareScopeRequest(CamelModel):
    title: str = Field(min_length=2, max_length=200)
    original_summary: str = Field(min_length=5)
    proposed_change: str = Field(min_length=5)
    mode: Literal["auto", "demo", "gemini"] = "auto"


class UpdateScenarioStatusRequest(CamelModel):
    status: ScenarioStatus


class ScoreBreakdownSchema(CamelModel):
    readiness_score: int
    assumption_debt_score: int
    confirmed_count: int
    unclear_count: int
    missing_count: int
    open_decisions_count: int
    high_impact_open_count: int
    unverified_count: int
    unresolved_risks_count: int
    formula_notes: list[str]


class HealthDimensionSchema(CamelModel):
    id: str
    title: str
    score: int
    status: Literal["pass", "warning", "fail"]
    summary: str


class BriefHealthCheckSchema(CamelModel):
    brief_id: str
    overall_health: int
    verdict: Literal["go", "conditional_go", "hold"]
    verdict_label: str
    dimensions: list[HealthDimensionSchema]
    scores: ScoreBreakdownSchema


class BackendHealthResponse(CamelModel):
    connected: bool = True
    gemini_configured: bool
    active_mode: AnalysisMode
    model_name: str
    last_checked_at: str
    message: str


# Structured Gemini Output Schemas (strict JSON schema for LLM)
class GeminiExtractedRequirement(BaseModel):
    title: str
    explanation: str
    category: RequirementCategory
    source_evidence: Optional[str] = None
    impact_level: ImpactLevel
    scope_bucket: ScopeBucket


class GeminiExtractedRisk(BaseModel):
    title: str
    description: str
    kind: RiskKind
    severity: ImpactLevel
    source_evidence_a: Optional[str] = None
    source_evidence_b: Optional[str] = None


class GeminiExtractedDecision(BaseModel):
    title: str
    description: str
    impact_level: ImpactLevel
    dependency_count: int = 1
    urgency: DecisionUrgency
    affected_component: str
    recommended_action: str


class GeminiExtractedQuestion(BaseModel):
    question: str
    why_it_matters: str
    affected_requirement: str
    priority: ImpactLevel
    suggested_choices: list[str] = Field(default_factory=list)


class GeminiExtractionOutput(BaseModel):
    requirements: list[GeminiExtractedRequirement]
    risks: list[GeminiExtractedRisk] = Field(default_factory=list)
    decisions: list[GeminiExtractedDecision] = Field(default_factory=list)
    questions: list[GeminiExtractedQuestion] = Field(default_factory=list)
    project_overview: str
    objectives: list[str] = Field(default_factory=list)
    deliverables: list[str] = Field(default_factory=list)
    out_of_scope: list[str] = Field(default_factory=list)
    acceptance_criteria: list[str] = Field(default_factory=list)
    assumptions_and_limitations: list[str] = Field(default_factory=list)


class GeminiScopeComparisonOutput(BaseModel):
    added_requirements: list[str] = Field(default_factory=list)
    removed_requirements: list[str] = Field(default_factory=list)
    modified_requirements: list[str] = Field(default_factory=list)
    affected_components: list[str] = Field(default_factory=list)
    dependencies: list[str] = Field(default_factory=list)
    new_decisions_required: list[str] = Field(default_factory=list)
    possible_risks: list[str] = Field(default_factory=list)
    questions_for_client: list[str] = Field(default_factory=list)
    consequence_summary: str
    estimated_debt_delta: int = 0


# --- Client Clarification Portal Schemas ---
class QuestionOptionSchema(CamelModel):
    id: str
    label: str
    value: str
    is_special: bool = False


class QuestionnaireQuestionSchema(CamelModel):
    id: str
    category: QuestionnaireCategory
    question_type: QuestionType
    prompt: str
    helper_text: Optional[str] = None
    required: bool = True
    linked_requirement_id: Optional[str] = None
    options: list[QuestionOptionSchema] = Field(default_factory=list)


class FeaturePrioritySchema(CamelModel):
    id: str
    requirement_id: Optional[str] = None
    feature_title: str
    feature_description: str
    suggested_priority: FeaturePriorityChoice = "should_have"
    client_priority: Optional[FeaturePriorityChoice] = None
    client_note: Optional[str] = None
    origin: Literal["extracted", "ai_suggested", "client_added"] = "extracted"


class ClientQuestionResponseSchema(CamelModel):
    question_id: str
    selected_options: list[str] = Field(default_factory=list)
    other_text: Optional[str] = None
    text_answer: Optional[str] = None
    answered_at: Optional[str] = None


class BudgetPreferenceSchema(CamelModel):
    approximate_budget: str
    budget_flexibility: BudgetFlexibility
    preferred_timeline: str
    willing_to_phase: PhasingWillingness
    essential_over_optional: PhasingWillingness
    additional_notes: Optional[str] = None
    mismatch_warnings: list[str] = Field(default_factory=list)
    updated_at: Optional[str] = None


class InvitationAuditLogSchema(CamelModel):
    id: str
    event_type: str
    actor: str
    detail: str
    created_at: str


class ClientInvitationSummarySchema(CamelModel):
    id: str
    brief_id: str
    client_name: str
    client_email: Optional[str] = None
    token_prefix: str
    require_email_otp: bool
    otp_verified: bool
    status: InvitationStatus
    developer_review_status: DeveloperReviewStatus
    created_at: str
    expires_at: str
    submitted_at: Optional[str] = None
    revoked_at: Optional[str] = None
    reviewed_at: Optional[str] = None
    project_summary_for_client: str
    total_questions: int
    answered_questions: int
    completion_percent: int
    questions: list[QuestionnaireQuestionSchema] = Field(default_factory=list)
    responses: list[ClientQuestionResponseSchema] = Field(default_factory=list)
    feature_priorities: list[FeaturePrioritySchema] = Field(default_factory=list)
    budget_preference: Optional[BudgetPreferenceSchema] = None
    audit_logs: list[InvitationAuditLogSchema] = Field(default_factory=list)


class CreateInvitationRequest(CamelModel):
    client_email: Optional[str] = None
    expires_in_days: int = Field(default=14, ge=1, le=90)
    require_email_otp: bool = False
    mode: Literal["auto", "demo", "gemini"] = "auto"


class CreateInvitationResponse(CamelModel):
    invitation: ClientInvitationSummarySchema
    invitation_token: str
    access_code: str
    portal_path: str


class ClientPortalMetadataResponse(CamelModel):
    project_name: str
    client_name: str
    status: InvitationStatus
    require_email_otp: bool
    otp_verified: bool
    masked_email: Optional[str] = None
    expires_at: str
    project_summary_for_client: str


class VerifyAccessRequest(CamelModel):
    access_code: str = Field(min_length=4, max_length=16)
    otp_code: Optional[str] = None


class RequestOtpResponse(CamelModel):
    sent: bool
    delivery_mode: Literal["email", "simulated"]
    message: str
    simulated_otp_preview: Optional[str] = None


class ClientPortalQuestionnairePayload(CamelModel):
    project_name: str
    client_name: str
    project_summary: str
    expires_at: str
    submitted_at: Optional[str] = None
    status: InvitationStatus
    questions: list[QuestionnaireQuestionSchema]
    feature_priorities: list[FeaturePrioritySchema]
    existing_responses: list[ClientQuestionResponseSchema] = Field(default_factory=list)
    existing_budget_preference: Optional[BudgetPreferenceSchema] = None


class AdditionalFeatureInput(CamelModel):
    feature_title: str = Field(min_length=2, max_length=200)
    feature_description: str = ""
    client_priority: FeaturePriorityChoice = "should_have"
    client_note: Optional[str] = None


class ClientFeaturePrioritySubmission(CamelModel):
    id: str
    client_priority: FeaturePriorityChoice
    client_note: Optional[str] = None


class ClientPortalDraftSaveRequest(CamelModel):
    access_code: str = Field(min_length=4, max_length=16)
    otp_code: Optional[str] = None
    responses: list[ClientQuestionResponseSchema] = Field(default_factory=list)
    feature_priorities: list[ClientFeaturePrioritySubmission] = Field(default_factory=list)
    budget_preference: Optional[BudgetPreferenceSchema] = None


class ClientPortalDraftSaveResponse(CamelModel):
    saved: bool
    saved_at: str
    answered_questions: int


class ClientPortalSubmitRequest(CamelModel):
    access_code: str = Field(min_length=4, max_length=16)
    otp_code: Optional[str] = None
    responses: list[ClientQuestionResponseSchema]
    feature_priorities: list[ClientFeaturePrioritySubmission]
    additional_features: list[AdditionalFeatureInput] = Field(default_factory=list)
    budget_preference: BudgetPreferenceSchema
    mode: Literal["auto", "demo", "gemini"] = "auto"


class ClientPortalSubmitResponse(CamelModel):
    submitted: bool
    submitted_at: str
    project_name: str
    answered_questions: int
    mismatch_warnings: list[str] = Field(default_factory=list)
    message: str


class DeveloperReviewRequest(CamelModel):
    review_status: DeveloperReviewStatus
    approve_updates: bool = True


# Gemini structured output for questionnaire & reanalysis
class GeminiQuestionnaireOption(BaseModel):
    label: str
    is_special: bool = False


class GeminiQuestionnaireQuestion(BaseModel):
    category: QuestionnaireCategory
    question_type: QuestionType
    prompt: str
    helper_text: Optional[str] = None
    linked_requirement_title: Optional[str] = None
    options: list[GeminiQuestionnaireOption] = Field(default_factory=list)


class GeminiSuggestedFeature(BaseModel):
    feature_title: str
    feature_description: str
    suggested_priority: FeaturePriorityChoice = "should_have"


class GeminiQuestionnaireOutput(BaseModel):
    project_summary_for_client: str
    questions: list[GeminiQuestionnaireQuestion]
    suggested_features: list[GeminiSuggestedFeature] = Field(default_factory=list)


class GeminiReanalysisOutput(BaseModel):
    updated_requirements: list[GeminiExtractedRequirement]
    new_contradictions_or_risks: list[GeminiExtractedRisk] = Field(default_factory=list)
    follow_up_questions: list[GeminiExtractedQuestion] = Field(default_factory=list)
    budget_mismatch_warnings: list[str] = Field(default_factory=list)
    updated_overview: str
    updated_objectives: list[str] = Field(default_factory=list)
    updated_deliverables: list[str] = Field(default_factory=list)
    updated_out_of_scope: list[str] = Field(default_factory=list)
    updated_acceptance_criteria: list[str] = Field(default_factory=list)
    updated_assumptions: list[str] = Field(default_factory=list)


# --- Freelancer Auth & Profile Schemas ---
class FreelancerSchema(CamelModel):
    id: str
    email: str
    full_name: str
    is_active: bool
    created_at: str
    last_login_at: Optional[str] = None


class FreelancerProfileSchema(CamelModel):
    id: str
    freelancer_id: str
    full_name: str
    photo_url: Optional[str] = None
    professional_title: str = ""
    bio: str = ""
    skills: list[str] = Field(default_factory=list)
    studio_name: str = ""
    portfolio_url: Optional[str] = None
    contact_info: Optional[str] = None
    preferred_analysis_mode: Literal["auto", "demo", "gemini"] = "auto"
    strict_evidence_check: bool = True
    updated_at: str


class AuthStateResponse(CamelModel):
    authenticated: bool
    freelancer: FreelancerSchema
    profile: FreelancerProfileSchema
    csrf_token: str
    session_expires_at: str


class RegisterRequest(CamelModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    studio_name: Optional[str] = Field(default="", max_length=200)


class LoginRequest(CamelModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class ForgotPasswordRequest(CamelModel):
    email: str = Field(min_length=3, max_length=200)


class ForgotPasswordResponse(CamelModel):
    accepted: bool
    delivery_mode: Literal["email", "simulated"] = "simulated"
    message: str
    simulated_reset_token: Optional[str] = None


class ResetPasswordRequest(CamelModel):
    token: str = Field(min_length=10, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class UpdateProfileRequest(CamelModel):
    full_name: str = Field(min_length=2, max_length=150)
    photo_url: Optional[str] = Field(default=None, max_length=2_000_000)
    professional_title: str = Field(default="", max_length=160)
    bio: str = Field(default="", max_length=3000)
    skills: list[str] = Field(default_factory=list)
    studio_name: str = Field(default="", max_length=200)
    portfolio_url: Optional[str] = Field(default=None, max_length=500)
    contact_info: Optional[str] = Field(default=None, max_length=300)
    preferred_analysis_mode: Literal["auto", "demo", "gemini"] = "auto"
    strict_evidence_check: bool = True


class ChangePasswordRequest(CamelModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class SessionSummarySchema(CamelModel):
    id: str
    created_at: str
    last_active_at: str
    expires_at: str
    remember_me: bool
    user_agent: Optional[str] = None
    ip_address: Optional[str] = None
    is_current: bool = False


# --- Clarity Loop — Intelligent Requirement Resolution Schemas ---
ClarityStatus = Literal[
    "confirmed",
    "clarified",
    "partially_clarified",
    "still_unclear",
    "conflicting",
    "awaiting_response",
]
ClarityReviewStatus = Literal[
    "pending",
    "approved",
    "clarification_requested",
    "manually_resolved",
]


class ClarityEvidenceItemSchema(CamelModel):
    source_type: Literal["original_request", "client_response", "freelancer_resolution"]
    quote: str
    verified: bool
    recorded_at: str
    note: Optional[str] = None


class ClarityRevisionSchema(CamelModel):
    id: str
    actor: str
    action: str
    from_status: Optional[ClarityStatus] = None
    to_status: ClarityStatus
    client_question: Optional[str] = None
    client_answer: Optional[str] = None
    explanation: str
    follow_up_question: Optional[str] = None
    evidence_snapshot: list[ClarityEvidenceItemSchema] = Field(default_factory=list)
    created_at: str


class RequirementClarificationSchema(CamelModel):
    id: str
    brief_id: str
    requirement_id: str
    requirement_title: str
    original_requirement_text: str
    original_source: str
    current_status: ClarityStatus
    previous_status: Optional[ClarityStatus] = None
    client_question: Optional[str] = None
    client_answer: Optional[str] = None
    remaining_information_needed: Optional[str] = None
    resolution_explanation: str
    supporting_evidence: list[ClarityEvidenceItemSchema] = Field(default_factory=list)
    follow_up_question: Optional[str] = None
    follow_up_why: Optional[str] = None
    follow_up_choices: list[str] = Field(default_factory=list)
    asked_questions_history: list[str] = Field(default_factory=list)
    manual_review_flagged: bool = False
    freelancer_review_status: ClarityReviewStatus = "pending"
    freelancer_review_note: Optional[str] = None
    updated_at: str
    revisions: list[ClarityRevisionSchema] = Field(default_factory=list)


class ClarityLoopSummarySchema(CamelModel):
    total_requirements: int
    resolved_requirements: int
    confirmed_count: int
    clarified_count: int
    partially_clarified_count: int
    still_unclear_count: int
    conflicting_count: int
    awaiting_response_count: int
    manual_review_count: int


class ClarityLoopDashboardSchema(CamelModel):
    brief_id: str
    brief_name: str
    client_name: str
    summary: ClarityLoopSummarySchema
    requirements: list[RequirementClarificationSchema] = Field(default_factory=list)


class ClarityEvaluateRequest(CamelModel):
    mode: Literal["auto", "demo", "gemini"] = "auto"


class ClarityReviewRequest(CamelModel):
    action: Literal["approve", "request_clarification", "mark_resolved"]
    reason: Optional[str] = Field(default=None, max_length=2000)
    follow_up_question: Optional[str] = Field(default=None, max_length=1000)
    follow_up_choices: list[str] = Field(default_factory=list)


class GeminiClarityItem(BaseModel):
    requirement_id: str
    evaluated_status: ClarityStatus
    resolution_explanation: str
    remaining_information_needed: Optional[str] = None
    cited_original_quote: Optional[str] = None
    cited_client_quote: Optional[str] = None
    follow_up_question: Optional[str] = None
    follow_up_why: Optional[str] = None
    follow_up_choices: list[str] = Field(default_factory=list)


class GeminiClarityEvaluationOutput(BaseModel):
    evaluations: list[GeminiClarityItem] = Field(default_factory=list)
