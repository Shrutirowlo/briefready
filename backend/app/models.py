from sqlalchemy import Boolean, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base


class FreelancerRecord(Base):
    __tablename__ = "freelancers"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False)
    last_login_at: Mapped[str | None] = mapped_column(String(64), nullable=True)

    profile: Mapped["FreelancerProfileRecord | None"] = relationship(
        back_populates="freelancer", cascade="all, delete-orphan", uselist=False
    )
    sessions: Mapped[list["SessionRecord"]] = relationship(
        back_populates="freelancer", cascade="all, delete-orphan"
    )
    projects: Mapped[list["BriefRecord"]] = relationship(
        back_populates="freelancer", cascade="all, delete-orphan"
    )
    password_resets: Mapped[list["PasswordResetRecord"]] = relationship(
        back_populates="freelancer", cascade="all, delete-orphan"
    )


class FreelancerProfileRecord(Base):
    __tablename__ = "freelancer_profiles"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    freelancer_id: Mapped[str] = mapped_column(
        ForeignKey("freelancers.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    professional_title: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    skills_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    studio_name: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    portfolio_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    contact_info: Mapped[str | None] = mapped_column(String(300), nullable=True)
    preferred_analysis_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="auto")
    strict_evidence_check: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False)

    freelancer: Mapped[FreelancerRecord] = relationship(back_populates="profile")


class SessionRecord(Base):
    __tablename__ = "freelancer_sessions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    freelancer_id: Mapped[str] = mapped_column(
        ForeignKey("freelancers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    csrf_token: Mapped[str] = mapped_column(String(128), nullable=False)
    remember_me: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    user_agent: Mapped[str | None] = mapped_column(String(300), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    last_active_at: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[str] = mapped_column(String(64), nullable=False)
    revoked_at: Mapped[str | None] = mapped_column(String(64), nullable=True)

    freelancer: Mapped[FreelancerRecord] = relationship(back_populates="sessions")


class PasswordResetRecord(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    freelancer_id: Mapped[str] = mapped_column(
        ForeignKey("freelancers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[str] = mapped_column(String(64), nullable=False)
    used_at: Mapped[str | None] = mapped_column(String(64), nullable=True)

    freelancer: Mapped[FreelancerRecord] = relationship(back_populates="password_resets")


class BriefRecord(Base):
    __tablename__ = "briefs"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    freelancer_id: Mapped[str | None] = mapped_column(
        ForeignKey("freelancers.id", ondelete="CASCADE"), index=True, nullable=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    client_name: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="in_review")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    analysis_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="demo")
    raw_client_request: Mapped[str] = mapped_column(Text, nullable=False)
    project_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_deadline: Mapped[str | None] = mapped_column(String(64), nullable=True)
    budget_range: Mapped[str | None] = mapped_column(String(120), nullable=True)
    final_brief_json: Mapped[dict] = mapped_column(JSON, nullable=False)

    requirements: Mapped[list["RequirementRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan", order_by="RequirementRecord.position"
    )
    risks: Mapped[list["RiskRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan"
    )
    evidence: Mapped[list["EvidenceRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan"
    )
    decisions: Mapped[list["DecisionRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan"
    )
    questions: Mapped[list["QuestionRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan"
    )
    scenarios: Mapped[list["ScenarioRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan"
    )
    invitations: Mapped[list["ClientInvitationRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan", order_by="ClientInvitationRecord.created_at.desc()"
    )
    clarifications: Mapped[list["RequirementClarificationRecord"]] = relationship(
        back_populates="brief", cascade="all, delete-orphan", order_by="RequirementClarificationRecord.position"
    )
    freelancer: Mapped["FreelancerRecord | None"] = relationship(back_populates="projects")


class RequirementRecord(Base):
    __tablename__ = "requirements"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    source_evidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_source: Mapped[str] = mapped_column(String(32), nullable=False, default="original_request")
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    impact_level: Mapped[str] = mapped_column(String(20), nullable=False)
    scope_bucket: Mapped[str] = mapped_column(String(32), nullable=False)
    dependencies_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    origin: Mapped[str] = mapped_column(String(32), nullable=False, default="client_stated")

    brief: Mapped[BriefRecord] = relationship(back_populates="requirements")


class RiskRecord(Base):
    __tablename__ = "risks"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    source_evidence_a: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_evidence_b: Mapped[str | None] = mapped_column(Text, nullable=True)
    affected_requirements_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    brief: Mapped[BriefRecord] = relationship(back_populates="risks")


class EvidenceRecord(Base):
    __tablename__ = "evidence_spans"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    requirement_id: Mapped[str] = mapped_column(String(80), nullable=False)
    requirement_title: Mapped[str] = mapped_column(String(300), nullable=False)
    quote: Mapped[str] = mapped_column(Text, nullable=False)
    start_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    end_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    evidence_source: Mapped[str] = mapped_column(String(32), nullable=False, default="original_request")
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    brief: Mapped[BriefRecord] = relationship(back_populates="evidence")


class DecisionRecord(Base):
    __tablename__ = "decisions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    impact_level: Mapped[str] = mapped_column(String(20), nullable=False)
    dependency_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    urgency: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open")
    affected_component: Mapped[str] = mapped_column(String(200), nullable=False)
    recommended_action: Mapped[str] = mapped_column(Text, nullable=False)
    resolved_answer: Mapped[str | None] = mapped_column(Text, nullable=True)

    brief: Mapped[BriefRecord] = relationship(back_populates="decisions")


class QuestionRecord(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    why_it_matters: Mapped[str] = mapped_column(Text, nullable=False)
    affected_requirement: Mapped[str] = mapped_column(String(300), nullable=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False)
    suggested_choices_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    confirmed_answer: Mapped[str | None] = mapped_column(Text, nullable=True)

    brief: Mapped[BriefRecord] = relationship(back_populates="questions")


class ScenarioRecord(Base):
    __tablename__ = "scope_scenarios"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    original_summary: Mapped[str] = mapped_column(Text, nullable=False)
    proposed_change: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="proposed")
    added_requirements_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    removed_requirements_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    modified_requirements_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    affected_components_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    dependencies_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    new_decisions_required_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    possible_risks_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    questions_for_client_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    consequence_summary: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_debt_delta: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    brief: Mapped[BriefRecord] = relationship(back_populates="scenarios")


class ClientInvitationRecord(Base):
    __tablename__ = "client_invitations"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    freelancer_id: Mapped[str | None] = mapped_column(
        ForeignKey("freelancers.id", ondelete="CASCADE"), index=True, nullable=True
    )
    client_name: Mapped[str] = mapped_column(String(200), nullable=False)
    client_email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    token_prefix: Mapped[str] = mapped_column(String(16), nullable=False)
    access_code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    require_email_otp: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    otp_code_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    otp_expires_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    otp_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    locked_until: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    developer_review_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending_review")
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[str] = mapped_column(String(64), nullable=False)
    submitted_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    revoked_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    project_summary_for_client: Mapped[str] = mapped_column(Text, nullable=False)

    brief: Mapped[BriefRecord] = relationship(back_populates="invitations")
    questionnaire: Mapped["QuestionnaireRecord | None"] = relationship(
        back_populates="invitation", cascade="all, delete-orphan", uselist=False
    )
    questions: Mapped[list["QuestionnaireQuestionRecord"]] = relationship(
        back_populates="invitation",
        cascade="all, delete-orphan",
        order_by="QuestionnaireQuestionRecord.position",
    )
    responses: Mapped[list["ClientResponseRecord"]] = relationship(
        back_populates="invitation", cascade="all, delete-orphan"
    )
    feature_priorities: Mapped[list["FeaturePriorityRecord"]] = relationship(
        back_populates="invitation",
        cascade="all, delete-orphan",
        order_by="FeaturePriorityRecord.position",
    )
    budget_preference: Mapped["BudgetPreferenceRecord | None"] = relationship(
        back_populates="invitation", cascade="all, delete-orphan", uselist=False
    )
    audit_logs: Mapped[list["InvitationAuditLogRecord"]] = relationship(
        back_populates="invitation",
        cascade="all, delete-orphan",
        order_by="InvitationAuditLogRecord.created_at.desc()",
    )


class QuestionnaireRecord(Base):
    __tablename__ = "questionnaires"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), unique=True, index=True
    )
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    instructions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    submitted_at: Mapped[str | None] = mapped_column(String(64), nullable=True)

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="questionnaire")
    questions: Mapped[list["QuestionnaireQuestionRecord"]] = relationship(
        back_populates="questionnaire",
        order_by="QuestionnaireQuestionRecord.position",
    )


class QuestionnaireQuestionRecord(Base):
    __tablename__ = "questionnaire_questions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), index=True
    )
    questionnaire_id: Mapped[str | None] = mapped_column(
        ForeignKey("questionnaires.id", ondelete="CASCADE"), index=True, nullable=True
    )
    brief_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    question_type: Mapped[str] = mapped_column(String(32), nullable=False)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    helper_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    linked_requirement_id: Mapped[str | None] = mapped_column(String(80), nullable=True)

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="questions")
    questionnaire: Mapped["QuestionnaireRecord | None"] = relationship(back_populates="questions")
    options: Mapped[list["QuestionOptionRecord"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="QuestionOptionRecord.position",
    )


class QuestionOptionRecord(Base):
    __tablename__ = "question_options"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    question_id: Mapped[str] = mapped_column(
        ForeignKey("questionnaire_questions.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    label: Mapped[str] = mapped_column(String(300), nullable=False)
    value: Mapped[str] = mapped_column(String(300), nullable=False)
    is_special: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    question: Mapped[QuestionnaireQuestionRecord] = relationship(back_populates="options")


class ClientResponseRecord(Base):
    __tablename__ = "client_question_responses"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), index=True
    )
    question_id: Mapped[str] = mapped_column(
        ForeignKey("questionnaire_questions.id", ondelete="CASCADE"), index=True
    )
    selected_options_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    other_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    text_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    answered_at: Mapped[str] = mapped_column(String(64), nullable=False)

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="responses")


class FeaturePriorityRecord(Base):
    __tablename__ = "client_feature_priorities"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    requirement_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    feature_title: Mapped[str] = mapped_column(String(300), nullable=False)
    feature_description: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_priority: Mapped[str] = mapped_column(String(32), nullable=False, default="should_have")
    client_priority: Mapped[str | None] = mapped_column(String(32), nullable=True)
    client_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str] = mapped_column(String(32), nullable=False, default="extracted")

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="feature_priorities")


class BudgetPreferenceRecord(Base):
    __tablename__ = "client_budget_preferences"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), unique=True, index=True
    )
    approximate_budget: Mapped[str] = mapped_column(String(120), nullable=False)
    budget_flexibility: Mapped[str] = mapped_column(String(40), nullable=False)
    preferred_timeline: Mapped[str] = mapped_column(String(120), nullable=False)
    willing_to_phase: Mapped[str] = mapped_column(String(40), nullable=False)
    essential_over_optional: Mapped[str] = mapped_column(String(40), nullable=False)
    additional_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    mismatch_warnings_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False)

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="budget_preference")


class InvitationAuditLogRecord(Base):
    __tablename__ = "invitation_audit_logs"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    invitation_id: Mapped[str] = mapped_column(
        ForeignKey("client_invitations.id", ondelete="CASCADE"), index=True
    )
    brief_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)
    actor: Mapped[str] = mapped_column(String(48), nullable=False)
    detail: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)

    invitation: Mapped[ClientInvitationRecord] = relationship(back_populates="audit_logs")


class RequirementClarificationRecord(Base):
    __tablename__ = "requirement_clarifications"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    brief_id: Mapped[str] = mapped_column(ForeignKey("briefs.id", ondelete="CASCADE"), index=True)
    requirement_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    requirement_title: Mapped[str] = mapped_column(String(300), nullable=False)
    original_requirement_text: Mapped[str] = mapped_column(Text, nullable=False)
    original_source: Mapped[str] = mapped_column(Text, nullable=False)
    current_status: Mapped[str] = mapped_column(String(40), nullable=False, default="still_unclear")
    previous_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    client_question: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    remaining_information_needed: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolution_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    supporting_evidence_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    follow_up_question: Mapped[str | None] = mapped_column(Text, nullable=True)
    follow_up_why: Mapped[str | None] = mapped_column(Text, nullable=True)
    follow_up_choices_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    asked_questions_history_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    manual_review_flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    freelancer_review_status: Mapped[str] = mapped_column(String(40), nullable=False, default="pending")
    freelancer_review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False)

    brief: Mapped[BriefRecord] = relationship(back_populates="clarifications")
    revisions: Mapped[list["ClarityRevisionRecord"]] = relationship(
        back_populates="clarification",
        cascade="all, delete-orphan",
        order_by="ClarityRevisionRecord.created_at.desc()",
    )


class ClarityRevisionRecord(Base):
    __tablename__ = "clarity_revisions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    clarification_id: Mapped[str] = mapped_column(
        ForeignKey("requirement_clarifications.id", ondelete="CASCADE"), index=True
    )
    brief_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    requirement_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    actor: Mapped[str] = mapped_column(String(48), nullable=False)
    action: Mapped[str] = mapped_column(String(48), nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str] = mapped_column(String(40), nullable=False)
    client_question: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    follow_up_question: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_snapshot_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)

    clarification: Mapped[RequirementClarificationRecord] = relationship(back_populates="revisions")
