import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth_deps import get_current_freelancer, get_owned_brief_or_404
from ..database import get_db
from ..exceptions import (
    AuthorizationError,
    BriefNotFoundError,
    EntityNotFoundError,
    InvitationAuthError,
    RateLimitError,
)
from ..models import (
    BriefRecord,
    BudgetPreferenceRecord,
    ClientInvitationRecord,
    ClientResponseRecord,
    FeaturePriorityRecord,
    FreelancerRecord,
    InvitationAuditLogRecord,
    QuestionnaireRecord,
)
from ..rate_limit import (
    get_client_ip,
    portal_auth_limiter,
    portal_read_limiter,
    portal_submit_limiter,
)
from ..schemas import (
    ClientInvitationSummarySchema,
    ClientPortalDraftSaveRequest,
    ClientPortalDraftSaveResponse,
    ClientPortalMetadataResponse,
    ClientPortalQuestionnairePayload,
    ClientPortalSubmitRequest,
    ClientPortalSubmitResponse,
    CreateInvitationRequest,
    CreateInvitationResponse,
    DeveloperReviewRequest,
    FeaturePrioritySchema,
    QuestionOptionSchema,
    QuestionnaireQuestionSchema,
    RequestOtpResponse,
    VerifyAccessRequest,
)
from ..security import (
    generate_access_code,
    generate_otp_code,
    generate_secure_token,
    hash_secret,
    verify_secret,
)
from ..services.clarity_loop_service import ClarityLoopService
from ..services.mapper import brief_record_to_schema, invitation_record_to_schema
from ..services.questionnaire_service import QuestionnaireService
from ..services.reanalysis_service import ReanalysisService
from ..services.scoring_service import ScoringService

router = APIRouter(prefix="/api", tags=["client-portal"])


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def _now_dt() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _mask_email(email: str | None) -> str | None:
    if not email or "@" not in email:
        return None
    local, domain = email.split("@", 1)
    masked_local = (local[0] + "***") if len(local) <= 2 else (local[:2] + "***")
    return f"{masked_local}@{domain}"


def _norm_status(raw_status: str) -> str:
    if raw_status == "active":
        return "pending"
    if raw_status == "submitted":
        return "used"
    return raw_status


def _add_audit(
    inv: ClientInvitationRecord,
    *,
    event_type: str,
    actor: str,
    detail: str,
) -> None:
    inv.audit_logs.insert(
        0,
        InvitationAuditLogRecord(
            id=_uid("aud"),
            invitation_id=inv.id,
            brief_id=inv.brief_id,
            event_type=event_type,
            actor=actor,
            detail=detail,
            created_at=_iso(_now_dt()),
        ),
    )


def _resolve_invitation(db: Session, raw_token: str) -> ClientInvitationRecord:
    token_hash = hash_secret(raw_token)
    inv = db.scalars(
        select(ClientInvitationRecord).where(ClientInvitationRecord.token_hash == token_hash)
    ).first()
    if inv is None:
        raise InvitationAuthError(
            "This invitation link is invalid or no longer exists.",
            status_code=status.HTTP_404_NOT_FOUND,
            code="invitation_not_found",
        )
    st = _norm_status(inv.status)
    if st == "revoked":
        raise InvitationAuthError(
            "This invitation link has been revoked by the project lead.",
            status_code=status.HTTP_403_FORBIDDEN,
            code="invitation_revoked",
        )
    if st == "used":
        raise InvitationAuthError(
            "This one-time invitation has already been submitted and cannot be reused.",
            status_code=status.HTTP_409_CONFLICT,
            code="invitation_used",
        )
    if st == "expired" or _parse_iso(inv.expires_at) < _now_dt():
        if inv.status != "expired":
            inv.status = "expired"
            _add_audit(inv, event_type="expired", actor="system", detail="Invitation expired.")
            db.commit()
        raise InvitationAuthError(
            "This invitation link has expired. Please request a fresh link from the developer.",
            status_code=status.HTTP_410_GONE,
            code="invitation_expired",
        )
    return inv


def _record_failed_attempt(db: Session, inv: ClientInvitationRecord, reason: str) -> None:
    inv.failed_attempts = int(inv.failed_attempts or 0) + 1
    now = _now_dt()
    if inv.failed_attempts >= 5:
        inv.locked_until = _iso(now + timedelta(minutes=15))
        _add_audit(
            inv,
            event_type="locked_failed_attempts",
            actor="system",
            detail=f"Temporarily locked for 15 minutes after {inv.failed_attempts} failed attempts ({reason}).",
        )
        db.commit()
        raise RateLimitError(
            "Too many failed verification attempts. This invitation is temporarily locked for 15 minutes."
        )
    _add_audit(inv, event_type="failed_verification", actor="client", detail=reason)
    db.commit()


def _verify_access_and_otp(
    db: Session,
    inv: ClientInvitationRecord,
    access_code: str,
    otp_code: str | None,
) -> None:
    now = _now_dt()
    if inv.locked_until and _parse_iso(inv.locked_until) > now:
        raise RateLimitError(
            "Too many failed verification attempts. Please wait 15 minutes or request a new invitation from the freelancer."
        )

    if not verify_secret(access_code.upper(), inv.access_code_hash):
        _record_failed_attempt(db, inv, "Invalid access code submitted")
        raise InvitationAuthError(
            "Invalid access code. Please check the one-time code shared with you.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="invalid_access_code",
        )
    if inv.require_email_otp and not inv.otp_verified:
        if not otp_code:
            raise InvitationAuthError(
                "Email OTP verification is required before opening this questionnaire.",
                status_code=status.HTTP_401_UNAUTHORIZED,
                code="otp_required",
            )
        if not inv.otp_code_hash or not inv.otp_expires_at or _parse_iso(inv.otp_expires_at) < now:
            raise InvitationAuthError(
                "OTP has expired or was not requested. Please request a new code.",
                status_code=status.HTTP_401_UNAUTHORIZED,
                code="otp_expired",
            )
        if not verify_secret(otp_code.strip(), inv.otp_code_hash):
            _record_failed_attempt(db, inv, "Incorrect email OTP submitted")
            raise InvitationAuthError(
                "Incorrect email verification code.",
                status_code=status.HTTP_401_UNAUTHORIZED,
                code="invalid_otp",
            )
        inv.otp_verified = True
        _add_audit(inv, event_type="otp_verified", actor="client", detail="Email OTP verified.")

    inv.failed_attempts = 0
    inv.locked_until = None
    db.flush()


# --- Developer Invitation Management Routes ---
@router.get("/invitations", response_model=list[ClientInvitationSummarySchema])
def list_all_invitations(
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> list[ClientInvitationSummarySchema]:
    records = db.scalars(
        select(ClientInvitationRecord)
        .join(BriefRecord, BriefRecord.id == ClientInvitationRecord.brief_id)
        .where(BriefRecord.freelancer_id == current_freelancer.id)
        .order_by(ClientInvitationRecord.created_at.desc())
    ).all()
    now = _now_dt()
    changed = False
    for inv in records:
        if _norm_status(inv.status) == "pending" and _parse_iso(inv.expires_at) < now:
            inv.status = "expired"
            changed = True
    if changed:
        db.commit()
    return [invitation_record_to_schema(inv) for inv in records]


@router.get("/briefs/{brief_id}/invitations", response_model=list[ClientInvitationSummarySchema])
def list_brief_invitations(
    brief_id: str,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> list[ClientInvitationSummarySchema]:
    brief = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    now = _now_dt()
    changed = False
    for inv in brief.invitations:
        if _norm_status(inv.status) == "pending" and _parse_iso(inv.expires_at) < now:
            inv.status = "expired"
            changed = True
    if changed:
        db.commit()
    return [invitation_record_to_schema(inv) for inv in brief.invitations]


@router.post(
    "/briefs/{brief_id}/invitations",
    response_model=CreateInvitationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_client_invitation(
    brief_id: str,
    payload: CreateInvitationRequest,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> CreateInvitationResponse:
    brief = get_owned_brief_or_404(db, brief_id, current_freelancer.id)

    now = _now_dt()
    expires_at = now + timedelta(days=payload.expires_in_days)
    inv_id = _uid("inv")
    qnr_id = _uid("qnr")
    raw_token = generate_secure_token()
    access_code = generate_access_code()

    # Revoke any previously pending invitations to prevent stale tokens
    for existing in brief.invitations:
        if _norm_status(existing.status) == "pending":
            existing.status = "revoked"
            existing.revoked_at = _iso(now)
            _add_audit(
                existing,
                event_type="revoked",
                actor="freelancer",
                detail="Superseded by a newly generated invitation.",
            )

    brief_schema = brief_record_to_schema(brief)
    q_service = QuestionnaireService()
    client_summary, q_records, fp_records = q_service.generate_for_brief(
        invitation_id=inv_id,
        brief=brief_schema,
        mode=payload.mode,
    )

    now_iso = _iso(now)
    inv = ClientInvitationRecord(
        id=inv_id,
        brief_id=brief_id,
        freelancer_id=current_freelancer.id,
        client_name=brief.client_name,
        client_email=payload.client_email.strip() if payload.client_email else None,
        token_hash=hash_secret(raw_token),
        token_prefix=raw_token[:8],
        access_code_hash=hash_secret(access_code),
        require_email_otp=bool(payload.require_email_otp and payload.client_email),
        otp_verified=False,
        failed_attempts=0,
        locked_until=None,
        status="pending",
        developer_review_status="pending_review",
        created_at=now_iso,
        expires_at=_iso(expires_at),
        project_summary_for_client=client_summary,
    )
    inv.questionnaire = QuestionnaireRecord(
        id=qnr_id,
        invitation_id=inv_id,
        brief_id=brief_id,
        title=f"{brief.name} — Client Clarification Questionnaire",
        instructions="Please answer these targeted project clarification questions and confirm your feature priorities.",
        status="pending",
        created_at=now_iso,
    )
    for q_rec in q_records:
        q_rec.questionnaire_id = qnr_id
    inv.questions = q_records
    inv.feature_priorities = fp_records
    _add_audit(
        inv,
        event_type="created",
        actor="freelancer",
        detail=f"Invitation created with {len(q_records)} questions (expires in {payload.expires_in_days}d).",
    )
    db.add(inv)
    ClarityLoopService().mark_awaiting_for_invitation(
        brief_record=brief,
        invitation=inv,
    )
    db.commit()
    db.refresh(inv)

    return CreateInvitationResponse(
        invitation=invitation_record_to_schema(inv),
        invitation_token=raw_token,
        access_code=access_code,
        portal_path=f"/client/invite/{raw_token}",
    )


@router.post(
    "/briefs/{brief_id}/invitations/{invitation_id}/revoke",
    response_model=ClientInvitationSummarySchema,
)
def revoke_invitation(
    brief_id: str,
    invitation_id: str,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> ClientInvitationSummarySchema:
    _brief = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    inv = db.get(ClientInvitationRecord, invitation_id)
    if inv is None or inv.brief_id != brief_id:
        raise EntityNotFoundError("ClientInvitation", invitation_id)
    if inv.freelancer_id and inv.freelancer_id != current_freelancer.id:
        raise AuthorizationError("You do not have permission to manage this invitation.")
    inv.status = "revoked"
    inv.revoked_at = _iso(_now_dt())
    _add_audit(inv, event_type="revoked", actor="freelancer", detail="Revoked by freelancer.")
    db.commit()
    db.refresh(inv)
    return invitation_record_to_schema(inv)


@router.post(
    "/briefs/{brief_id}/invitations/{invitation_id}/regenerate",
    response_model=CreateInvitationResponse,
)
def regenerate_invitation(
    brief_id: str,
    invitation_id: str,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> CreateInvitationResponse:
    _brief = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    inv = db.get(ClientInvitationRecord, invitation_id)
    if inv is None or inv.brief_id != brief_id:
        raise EntityNotFoundError("ClientInvitation", invitation_id)
    if inv.freelancer_id and inv.freelancer_id != current_freelancer.id:
        raise AuthorizationError("You do not have permission to manage this invitation.")
    now = _now_dt()
    raw_token = generate_secure_token()
    access_code = generate_access_code()
    inv.token_hash = hash_secret(raw_token)
    inv.token_prefix = raw_token[:8]
    inv.access_code_hash = hash_secret(access_code)
    inv.status = "pending"
    inv.revoked_at = None
    inv.otp_verified = False
    inv.otp_code_hash = None
    inv.failed_attempts = 0
    inv.locked_until = None
    inv.expires_at = _iso(now + timedelta(days=14))
    _add_audit(
        inv,
        event_type="regenerated",
        actor="freelancer",
        detail="Regenerated new cryptographic token and one-time access code.",
    )
    db.commit()
    db.refresh(inv)
    return CreateInvitationResponse(
        invitation=invitation_record_to_schema(inv),
        invitation_token=raw_token,
        access_code=access_code,
        portal_path=f"/client/invite/{raw_token}",
    )


@router.post(
    "/briefs/{brief_id}/invitations/{invitation_id}/review",
    response_model=ClientInvitationSummarySchema,
)
def review_client_submission(
    brief_id: str,
    invitation_id: str,
    payload: DeveloperReviewRequest,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> ClientInvitationSummarySchema:
    brief = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    inv = db.get(ClientInvitationRecord, invitation_id)
    if inv is None or inv.brief_id != brief_id:
        raise EntityNotFoundError("ClientInvitation", invitation_id)
    if inv.freelancer_id and inv.freelancer_id != current_freelancer.id:
        raise AuthorizationError("You do not have permission to review this invitation.")

    inv.developer_review_status = payload.review_status
    inv.reviewed_at = _iso(_now_dt())

    if payload.review_status == "approved" and payload.approve_updates:
        schema = brief_record_to_schema(brief)
        scores = ScoringService.calculate_scores(schema)
        if scores.open_decisions_count == 0 and scores.unresolved_risks_count == 0:
            brief.status = "ready"
        else:
            brief.status = "in_review"
        brief.updated_at = _iso(_now_dt())

    _add_audit(
        inv,
        event_type=f"developer_{payload.review_status}",
        actor="freelancer",
        detail=f"Freelancer marked responses as {payload.review_status}.",
    )
    db.commit()
    db.refresh(inv)
    return invitation_record_to_schema(inv)


# --- Public Client-Facing Portal Routes (Strictly Isolated & Rate Limited) ---
@router.get("/client-portal/{token}", response_model=ClientPortalMetadataResponse)
def get_client_portal_metadata(
    token: str,
    request: Request,
    db: Session = Depends(get_db),
) -> ClientPortalMetadataResponse:
    portal_read_limiter.check(f"read:{get_client_ip(request)}")
    inv = _resolve_invitation(db, token)
    brief = db.get(BriefRecord, inv.brief_id)
    if brief is None:
        raise BriefNotFoundError(inv.brief_id)
    return ClientPortalMetadataResponse(
        project_name=brief.name,
        client_name=inv.client_name,
        status=_norm_status(inv.status),  # type: ignore[arg-type]
        require_email_otp=inv.require_email_otp,
        otp_verified=inv.otp_verified,
        masked_email=_mask_email(inv.client_email),
        expires_at=inv.expires_at,
        project_summary_for_client=inv.project_summary_for_client,
    )


@router.post("/client-portal/{token}/request-otp", response_model=RequestOtpResponse)
def request_portal_otp(
    token: str,
    request: Request,
    db: Session = Depends(get_db),
) -> RequestOtpResponse:
    portal_auth_limiter.check(f"otp:{get_client_ip(request)}:{token[:8]}")
    inv = _resolve_invitation(db, token)
    if not inv.require_email_otp or not inv.client_email:
        return RequestOtpResponse(
            sent=False,
            delivery_mode="simulated",
            message="Email OTP is not required for this invitation.",
        )

    otp = generate_otp_code()
    inv.otp_code_hash = hash_secret(otp)
    inv.otp_expires_at = _iso(_now_dt() + timedelta(minutes=10))
    _add_audit(inv, event_type="otp_requested", actor="client", detail="Requested email OTP.")
    db.commit()

    return RequestOtpResponse(
        sent=True,
        delivery_mode="simulated",
        message=f"Verification code generated for {_mask_email(inv.client_email)} (valid 10 minutes).",
        simulated_otp_preview=otp,
    )


@router.post("/client-portal/{token}/verify", response_model=ClientPortalQuestionnairePayload)
def verify_portal_access(
    token: str,
    payload: VerifyAccessRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ClientPortalQuestionnairePayload:
    portal_auth_limiter.check(f"verify:{get_client_ip(request)}:{token[:8]}")
    inv = _resolve_invitation(db, token)
    _verify_access_and_otp(db, inv, payload.access_code, payload.otp_code)
    _add_audit(inv, event_type="verified", actor="client", detail="Access code verified.")
    db.commit()

    brief = db.get(BriefRecord, inv.brief_id)
    if brief is None:
        raise BriefNotFoundError(inv.brief_id)

    inv_summary = invitation_record_to_schema(inv)
    return ClientPortalQuestionnairePayload(
        project_name=brief.name,
        client_name=inv.client_name,
        project_summary=inv.project_summary_for_client,
        expires_at=inv.expires_at,
        submitted_at=inv.submitted_at,
        status=_norm_status(inv.status),  # type: ignore[arg-type]
        questions=[
            QuestionnaireQuestionSchema(
                id=q.id,
                category=q.category,  # type: ignore[arg-type]
                question_type=q.question_type,  # type: ignore[arg-type]
                prompt=q.prompt,
                helper_text=q.helper_text,
                required=q.required,
                linked_requirement_id=q.linked_requirement_id,
                options=[
                    QuestionOptionSchema(
                        id=opt.id,
                        label=opt.label,
                        value=opt.value,
                        is_special=opt.is_special,
                    )
                    for opt in q.options
                ],
            )
            for q in inv.questions
        ],
        feature_priorities=[
            FeaturePrioritySchema(
                id=fp.id,
                requirement_id=fp.requirement_id,
                feature_title=fp.feature_title,
                feature_description=fp.feature_description,
                suggested_priority=fp.suggested_priority,  # type: ignore[arg-type]
                client_priority=fp.client_priority,  # type: ignore[arg-type]
                client_note=fp.client_note,
                origin=fp.origin,  # type: ignore[arg-type]
            )
            for fp in inv.feature_priorities
        ],
        existing_responses=inv_summary.responses,
        existing_budget_preference=inv_summary.budget_preference,
    )


@router.post("/client-portal/{token}/save-draft", response_model=ClientPortalDraftSaveResponse)
def save_portal_draft(
    token: str,
    payload: ClientPortalDraftSaveRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ClientPortalDraftSaveResponse:
    portal_submit_limiter.check(f"draft:{get_client_ip(request)}:{token[:8]}")
    inv = _resolve_invitation(db, token)
    _verify_access_and_otp(db, inv, payload.access_code, payload.otp_code)

    now_iso = _iso(_now_dt())
    inv.responses.clear()
    db.flush()

    valid_q_ids = {q.id for q in inv.questions}
    answered_count = 0
    for resp in payload.responses:
        if resp.question_id not in valid_q_ids:
            continue
        if resp.selected_options or (resp.text_answer and resp.text_answer.strip()):
            answered_count += 1
        inv.responses.append(
            ClientResponseRecord(
                id=_uid("cr"),
                invitation_id=inv.id,
                question_id=resp.question_id,
                selected_options_json=resp.selected_options,
                other_text=resp.other_text.strip() if resp.other_text else None,
                text_answer=resp.text_answer.strip() if resp.text_answer else None,
                answered_at=now_iso,
            )
        )

    fp_by_id = {fp.id: fp for fp in inv.feature_priorities}
    for fp_sub in payload.feature_priorities:
        fp_rec = fp_by_id.get(fp_sub.id)
        if fp_rec:
            fp_rec.client_priority = fp_sub.client_priority
            fp_rec.client_note = fp_sub.client_note.strip() if fp_sub.client_note else None

    if payload.budget_preference is not None:
        if inv.budget_preference is not None:
            db.delete(inv.budget_preference)
            db.flush()
        inv.budget_preference = BudgetPreferenceRecord(
            id=_uid("bp"),
            invitation_id=inv.id,
            approximate_budget=payload.budget_preference.approximate_budget,
            budget_flexibility=payload.budget_preference.budget_flexibility,
            preferred_timeline=payload.budget_preference.preferred_timeline,
            willing_to_phase=payload.budget_preference.willing_to_phase,
            essential_over_optional=payload.budget_preference.essential_over_optional,
            additional_notes=payload.budget_preference.additional_notes,
            mismatch_warnings_json=[],
            updated_at=now_iso,
        )

    _add_audit(
        inv,
        event_type="draft_saved",
        actor="client",
        detail=f"Client saved progress ({answered_count} questions answered).",
    )
    db.commit()

    return ClientPortalDraftSaveResponse(
        saved=True,
        saved_at=now_iso,
        answered_questions=answered_count,
    )


@router.post("/client-portal/{token}/submit", response_model=ClientPortalSubmitResponse)
def submit_client_questionnaire(
    token: str,
    payload: ClientPortalSubmitRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ClientPortalSubmitResponse:
    portal_submit_limiter.check(f"submit:{get_client_ip(request)}:{token[:8]}")
    inv = _resolve_invitation(db, token)
    _verify_access_and_otp(db, inv, payload.access_code, payload.otp_code)

    brief = db.get(BriefRecord, inv.brief_id)
    if brief is None:
        raise BriefNotFoundError(inv.brief_id)

    now_iso = _iso(_now_dt())

    inv.responses.clear()
    db.flush()

    valid_q_ids = {q.id for q in inv.questions}
    answered_count = 0
    for resp in payload.responses:
        if resp.question_id not in valid_q_ids:
            continue
        if resp.selected_options or (resp.text_answer and resp.text_answer.strip()):
            answered_count += 1
        inv.responses.append(
            ClientResponseRecord(
                id=_uid("cr"),
                invitation_id=inv.id,
                question_id=resp.question_id,
                selected_options_json=resp.selected_options,
                other_text=resp.other_text.strip() if resp.other_text else None,
                text_answer=resp.text_answer.strip() if resp.text_answer else None,
                answered_at=now_iso,
            )
        )

    fp_by_id = {fp.id: fp for fp in inv.feature_priorities}
    for fp_sub in payload.feature_priorities:
        fp_rec = fp_by_id.get(fp_sub.id)
        if fp_rec:
            fp_rec.client_priority = fp_sub.client_priority
            fp_rec.client_note = fp_sub.client_note.strip() if fp_sub.client_note else None

    for add_f in payload.additional_features:
        inv.feature_priorities.append(
            FeaturePriorityRecord(
                id=_uid("fp"),
                invitation_id=inv.id,
                position=len(inv.feature_priorities),
                requirement_id=None,
                feature_title=add_f.feature_title.strip(),
                feature_description=add_f.feature_description.strip() or "Client-suggested feature.",
                suggested_priority=add_f.client_priority,
                client_priority=add_f.client_priority,
                client_note=add_f.client_note.strip() if add_f.client_note else None,
                origin="client_added",
            )
        )

    reanalyzer = ReanalysisService()
    _updated_brief, mismatch_warnings = reanalyzer.apply_submission_and_reanalyze(
        brief_record=brief,
        invitation=inv,
        payload=payload,
        mode=payload.mode,
    )

    if inv.budget_preference is not None:
        db.delete(inv.budget_preference)
        db.flush()

    inv.budget_preference = BudgetPreferenceRecord(
        id=_uid("bp"),
        invitation_id=inv.id,
        approximate_budget=payload.budget_preference.approximate_budget,
        budget_flexibility=payload.budget_preference.budget_flexibility,
        preferred_timeline=payload.budget_preference.preferred_timeline,
        willing_to_phase=payload.budget_preference.willing_to_phase,
        essential_over_optional=payload.budget_preference.essential_over_optional,
        additional_notes=payload.budget_preference.additional_notes,
        mismatch_warnings_json=mismatch_warnings,
        updated_at=now_iso,
    )

    # One-time submission enforcement: mark invitation as Used
    inv.status = "used"
    inv.submitted_at = now_iso
    inv.developer_review_status = "pending_review"
    if inv.questionnaire is not None:
        inv.questionnaire.status = "submitted"
        inv.questionnaire.submitted_at = now_iso
    _add_audit(
        inv,
        event_type="submitted",
        actor="client",
        detail=f"One-time questionnaire submitted ({answered_count} answers, {len(mismatch_warnings)} mismatch warnings). Brief reanalyzed.",
    )
    db.commit()

    return ClientPortalSubmitResponse(
        submitted=True,
        submitted_at=now_iso,
        project_name=brief.name,
        answered_questions=answered_count,
        mismatch_warnings=mismatch_warnings,
        message="Thank you! Your responses have been securely saved and your project brief has been updated.",
    )
