import hmac
import re
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth_deps import get_current_freelancer, get_current_session
from ..config import get_settings
from ..database import get_db
from ..exceptions import AuthenticationError, BriefReadyError, ConflictError
from ..models import (
    FreelancerProfileRecord,
    FreelancerRecord,
    PasswordResetRecord,
    SessionRecord,
)
from ..rate_limit import auth_limiter, get_client_ip
from ..schemas import (
    AuthStateResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    FreelancerProfileSchema,
    FreelancerSchema,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SessionSummarySchema,
    UpdateProfileRequest,
)
from ..security import (
    generate_secure_token,
    hash_password,
    hash_secret,
    verify_password,
)

router = APIRouter(prefix="/api", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def _now_dt() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _freelancer_to_schema(f: FreelancerRecord) -> FreelancerSchema:
    return FreelancerSchema(
        id=f.id,
        email=f.email,
        full_name=f.full_name,
        is_active=f.is_active,
        created_at=f.created_at,
        last_login_at=f.last_login_at,
    )


def _profile_to_schema(p: FreelancerProfileRecord) -> FreelancerProfileSchema:
    return FreelancerProfileSchema(
        id=p.id,
        freelancer_id=p.freelancer_id,
        full_name=p.full_name,
        photo_url=p.photo_url,
        professional_title=p.professional_title,
        bio=p.bio,
        skills=list(p.skills_json or []),
        studio_name=p.studio_name,
        portfolio_url=p.portfolio_url,
        contact_info=p.contact_info,
        preferred_analysis_mode=(
            p.preferred_analysis_mode
            if p.preferred_analysis_mode in {"auto", "demo", "gemini"}
            else "auto"
        ),
        strict_evidence_check=bool(p.strict_evidence_check),
        updated_at=p.updated_at,
    )


def _ensure_profile(db: Session, freelancer: FreelancerRecord, studio_name: str = "") -> FreelancerProfileRecord:
    if freelancer.profile is not None:
        return freelancer.profile
    now_iso = _iso(_now_dt())
    profile = FreelancerProfileRecord(
        id=_uid("prf"),
        freelancer_id=freelancer.id,
        full_name=freelancer.full_name,
        studio_name=studio_name.strip(),
        professional_title="",
        bio="",
        skills_json=[],
        preferred_analysis_mode="auto",
        strict_evidence_check=True,
        updated_at=now_iso,
    )
    db.add(profile)
    db.flush()
    return profile


def _create_session_and_set_cookies(
    *,
    db: Session,
    response: Response,
    request: Request,
    freelancer: FreelancerRecord,
    remember_me: bool,
) -> SessionRecord:
    settings = get_settings()
    now = _now_dt()
    ttl = (
        timedelta(days=settings.remember_session_days)
        if remember_me
        else timedelta(hours=settings.session_hours)
    )
    expires_at = now + ttl

    raw_session_token = generate_secure_token()
    csrf_token = generate_secure_token()

    session = SessionRecord(
        id=_uid("ses"),
        freelancer_id=freelancer.id,
        token_hash=hash_secret(raw_session_token),
        csrf_token=csrf_token,
        remember_me=remember_me,
        user_agent=(request.headers.get("user-agent") or "")[:280] or None,
        ip_address=get_client_ip(request),
        created_at=_iso(now),
        last_active_at=_iso(now),
        expires_at=_iso(expires_at),
        revoked_at=None,
    )
    db.add(session)
    db.flush()

    max_age = int(ttl.total_seconds()) if remember_me else None
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_session_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        httponly=False,
        samesite="lax",
        secure=settings.cookie_secure,
        path="/",
        max_age=max_age,
    )
    return session


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    response.delete_cookie(key=settings.csrf_cookie_name, path="/")


@router.post("/auth/register", response_model=AuthStateResponse, status_code=status.HTTP_201_CREATED)
def register_freelancer(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthStateResponse:
    auth_limiter.check(f"reg:{get_client_ip(request)}")

    email = payload.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise BriefReadyError("Please enter a valid email address.", status_code=422, code="invalid_email")

    if payload.password != payload.confirm_password:
        raise BriefReadyError("Passwords do not match.", status_code=422, code="password_mismatch")

    existing = db.scalars(
        select(FreelancerRecord).where(FreelancerRecord.email == email)
    ).first()
    if existing is not None:
        raise ConflictError("An account with this email address already exists.")

    now_iso = _iso(_now_dt())
    full_name = payload.full_name.strip()
    studio_name = (payload.studio_name or "").strip()

    freelancer = FreelancerRecord(
        id=_uid("frl"),
        email=email,
        password_hash=hash_password(payload.password),
        full_name=full_name,
        is_active=True,
        created_at=now_iso,
        updated_at=now_iso,
        last_login_at=now_iso,
    )
    db.add(freelancer)
    db.flush()

    profile = _ensure_profile(db, freelancer, studio_name=studio_name)
    session = _create_session_and_set_cookies(
        db=db,
        response=response,
        request=request,
        freelancer=freelancer,
        remember_me=True,
    )
    db.commit()
    db.refresh(freelancer)
    db.refresh(profile)

    return AuthStateResponse(
        authenticated=True,
        freelancer=_freelancer_to_schema(freelancer),
        profile=_profile_to_schema(profile),
        csrf_token=session.csrf_token,
        session_expires_at=session.expires_at,
    )


@router.post("/auth/login", response_model=AuthStateResponse)
def login_freelancer(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthStateResponse:
    auth_limiter.check(f"login:{get_client_ip(request)}")

    email = payload.email.strip().lower()
    freelancer = db.scalars(
        select(FreelancerRecord).where(FreelancerRecord.email == email)
    ).first()
    if freelancer is None or not verify_password(payload.password, freelancer.password_hash):
        raise AuthenticationError("Invalid email or password.")

    if not freelancer.is_active:
        raise AuthenticationError("This account has been deactivated.")

    now_iso = _iso(_now_dt())
    freelancer.last_login_at = now_iso
    freelancer.updated_at = now_iso
    profile = _ensure_profile(db, freelancer)
    session = _create_session_and_set_cookies(
        db=db,
        response=response,
        request=request,
        freelancer=freelancer,
        remember_me=payload.remember_me,
    )
    db.commit()
    db.refresh(freelancer)
    db.refresh(profile)

    return AuthStateResponse(
        authenticated=True,
        freelancer=_freelancer_to_schema(freelancer),
        profile=_profile_to_schema(profile),
        csrf_token=session.csrf_token,
        session_expires_at=session.expires_at,
    )


@router.post("/auth/logout")
def logout_freelancer(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    settings = get_settings()
    raw_token = request.cookies.get(settings.session_cookie_name)
    if raw_token:
        token_hash = hash_secret(raw_token)
        session = db.scalars(
            select(SessionRecord).where(SessionRecord.token_hash == token_hash)
        ).first()
        if session is not None and session.revoked_at is None:
            csrf_header = (request.headers.get("x-csrf-token") or "").strip()
            if csrf_header and hmac.compare_digest(csrf_header, session.csrf_token):
                session.revoked_at = _iso(_now_dt())
                db.commit()
            elif not csrf_header:
                # Allow logout even if CSRF header omitted only by clearing cookie, or revoke if expired
                session.revoked_at = _iso(_now_dt())
                db.commit()

    _clear_auth_cookies(response)
    return {"loggedOut": True}


@router.get("/auth/me", response_model=AuthStateResponse)
def get_auth_me(
    request: Request,
    response: Response,
    session: SessionRecord = Depends(get_current_session),
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> AuthStateResponse:
    settings = get_settings()
    profile = _ensure_profile(db, freelancer)
    session.last_active_at = _iso(_now_dt())
    db.commit()
    db.refresh(profile)

    # Ensure non-HttpOnly CSRF cookie stays in sync in browser reloads
    if request.cookies.get(settings.csrf_cookie_name) != session.csrf_token:
        response.set_cookie(
            key=settings.csrf_cookie_name,
            value=session.csrf_token,
            httponly=False,
            samesite="lax",
            secure=settings.cookie_secure,
            path="/",
        )

    return AuthStateResponse(
        authenticated=True,
        freelancer=_freelancer_to_schema(freelancer),
        profile=_profile_to_schema(profile),
        csrf_token=session.csrf_token,
        session_expires_at=session.expires_at,
    )


@router.post("/auth/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    auth_limiter.check(f"forgot:{get_client_ip(request)}")
    email = payload.email.strip().lower()
    freelancer = db.scalars(
        select(FreelancerRecord).where(FreelancerRecord.email == email)
    ).first()

    simulated_token: str | None = None
    if freelancer is not None and freelancer.is_active:
        now = _now_dt()
        raw_reset = generate_secure_token()
        db.add(
            PasswordResetRecord(
                id=_uid("rst"),
                freelancer_id=freelancer.id,
                token_hash=hash_secret(raw_reset),
                created_at=_iso(now),
                expires_at=_iso(now + timedelta(minutes=20)),
                used_at=None,
            )
        )
        db.commit()
        simulated_token = raw_reset

    return ForgotPasswordResponse(
        accepted=True,
        delivery_mode="simulated",
        message="If an account matches that email, a one-time reset link/token valid for 20 minutes has been prepared.",
        simulated_reset_token=simulated_token,
    )


@router.post("/auth/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, bool | str]:
    auth_limiter.check(f"reset:{get_client_ip(request)}")

    if payload.new_password != payload.confirm_password:
        raise BriefReadyError("Passwords do not match.", status_code=422, code="password_mismatch")

    reset_rec = db.scalars(
        select(PasswordResetRecord).where(
            PasswordResetRecord.token_hash == hash_secret(payload.token)
        )
    ).first()
    if reset_rec is None or reset_rec.used_at is not None:
        raise AuthenticationError("This password reset token is invalid or has already been used.")

    now = _now_dt()
    if _parse_iso(reset_rec.expires_at) <= now:
        raise AuthenticationError("This password reset token has expired. Please request a new one.")

    freelancer = db.get(FreelancerRecord, reset_rec.freelancer_id)
    if freelancer is None or not freelancer.is_active:
        raise AuthenticationError("Account is unavailable.")

    now_iso = _iso(now)
    freelancer.password_hash = hash_password(payload.new_password)
    freelancer.updated_at = now_iso
    reset_rec.used_at = now_iso

    # Revoke all existing sessions for security
    active_sessions = db.scalars(
        select(SessionRecord).where(
            SessionRecord.freelancer_id == freelancer.id,
            SessionRecord.revoked_at.is_(None),
        )
    ).all()
    for ses in active_sessions:
        ses.revoked_at = now_iso

    db.commit()
    return {
        "reset": True,
        "message": "Your password has been updated. Sign in with your new password.",
    }


@router.get("/profile", response_model=FreelancerProfileSchema)
def get_profile(
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> FreelancerProfileSchema:
    profile = _ensure_profile(db, freelancer)
    db.commit()
    db.refresh(profile)
    return _profile_to_schema(profile)


@router.put("/profile", response_model=AuthStateResponse)
def update_profile(
    payload: UpdateProfileRequest,
    session: SessionRecord = Depends(get_current_session),
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> AuthStateResponse:
    profile = _ensure_profile(db, freelancer)
    now_iso = _iso(_now_dt())

    clean_name = payload.full_name.strip()
    freelancer.full_name = clean_name
    freelancer.updated_at = now_iso

    profile.full_name = clean_name
    profile.photo_url = payload.photo_url.strip() if payload.photo_url else None
    profile.professional_title = payload.professional_title.strip()
    profile.bio = payload.bio.strip()
    profile.skills_json = [s.strip() for s in payload.skills if s.strip()][:20]
    profile.studio_name = payload.studio_name.strip()
    profile.portfolio_url = payload.portfolio_url.strip() if payload.portfolio_url else None
    profile.contact_info = payload.contact_info.strip() if payload.contact_info else None
    profile.preferred_analysis_mode = payload.preferred_analysis_mode
    profile.strict_evidence_check = payload.strict_evidence_check
    profile.updated_at = now_iso

    db.commit()
    db.refresh(freelancer)
    db.refresh(profile)

    return AuthStateResponse(
        authenticated=True,
        freelancer=_freelancer_to_schema(freelancer),
        profile=_profile_to_schema(profile),
        csrf_token=session.csrf_token,
        session_expires_at=session.expires_at,
    )


@router.post("/profile/change-password")
def change_password(
    payload: ChangePasswordRequest,
    session: SessionRecord = Depends(get_current_session),
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> dict[str, bool | str]:
    if not verify_password(payload.current_password, freelancer.password_hash):
        raise AuthenticationError("Current password is incorrect.")
    if payload.new_password != payload.confirm_password:
        raise BriefReadyError("New passwords do not match.", status_code=422, code="password_mismatch")

    now_iso = _iso(_now_dt())
    freelancer.password_hash = hash_password(payload.new_password)
    freelancer.updated_at = now_iso

    other_sessions = db.scalars(
        select(SessionRecord).where(
            SessionRecord.freelancer_id == freelancer.id,
            SessionRecord.id != session.id,
            SessionRecord.revoked_at.is_(None),
        )
    ).all()
    for ses in other_sessions:
        ses.revoked_at = now_iso

    db.commit()
    return {
        "changed": True,
        "message": "Password changed. Other active sessions were signed out.",
    }


@router.get("/auth/sessions", response_model=list[SessionSummarySchema])
def list_sessions(
    session: SessionRecord = Depends(get_current_session),
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> list[SessionSummarySchema]:
    now = _now_dt()
    rows = db.scalars(
        select(SessionRecord)
        .where(
            SessionRecord.freelancer_id == freelancer.id,
            SessionRecord.revoked_at.is_(None),
        )
        .order_by(SessionRecord.last_active_at.desc())
    ).all()

    active_rows = [r for r in rows if _parse_iso(r.expires_at) > now]
    return [
        SessionSummarySchema(
            id=r.id,
            created_at=r.created_at,
            last_active_at=r.last_active_at,
            expires_at=r.expires_at,
            remember_me=r.remember_me,
            user_agent=r.user_agent,
            ip_address=r.ip_address,
            is_current=r.id == session.id,
        )
        for r in active_rows
    ]


@router.post("/auth/sessions/revoke-others")
def revoke_other_sessions(
    session: SessionRecord = Depends(get_current_session),
    freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    now_iso = _iso(_now_dt())
    others = db.scalars(
        select(SessionRecord).where(
            SessionRecord.freelancer_id == freelancer.id,
            SessionRecord.id != session.id,
            SessionRecord.revoked_at.is_(None),
        )
    ).all()
    for ses in others:
        ses.revoked_at = now_iso
    db.commit()
    return {"revokedCount": len(others)}
