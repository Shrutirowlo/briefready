from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import create_app
from app.models import ClientInvitationRecord, FreelancerRecord, QuestionnaireRecord, SessionRecord
from app.rate_limit import (
    auth_limiter,
    portal_auth_limiter,
    portal_read_limiter,
    portal_submit_limiter,
)


@pytest.fixture()
def app_and_session(tmp_path):
    auth_limiter.reset()
    portal_read_limiter.reset()
    portal_auth_limiter.reset()
    portal_submit_limiter.reset()

    db_file = tmp_path / "test_auth_isolation.db"
    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return app, TestingSessionLocal


def test_complete_two_system_workflow_and_cross_account_isolation(app_and_session):
    app, TestingSessionLocal = app_and_session

    with TestClient(app) as freelancer_a, TestClient(app) as freelancer_b, TestClient(app) as client_browser:
        # 0. Unauthenticated access to workspace endpoints is denied
        assert freelancer_a.get("/api/briefs").status_code == 401
        assert freelancer_a.get("/api/auth/me").status_code == 401
        assert freelancer_a.get("/api/invitations").status_code == 401

        # 1. Freelancer A registers
        reg_a = freelancer_a.post(
            "/api/auth/register",
            json={
                "fullName": "Elena Vance",
                "email": "elena@vance.studio",
                "password": "VancePassword2027!",
                "confirmPassword": "VancePassword2027!",
                "studioName": "Vance Product Studio",
            },
        )
        assert reg_a.status_code == 201
        auth_a = reg_a.json()
        assert auth_a["authenticated"] is True
        assert auth_a["freelancer"]["email"] == "elena@vance.studio"
        assert auth_a["profile"]["studioName"] == "Vance Product Studio"

        # Verify password is NOT stored in plaintext in SQLite
        with TestingSessionLocal() as db:
            rec = db.scalars(select(FreelancerRecord).where(FreelancerRecord.email == "elena@vance.studio")).first()
            assert rec is not None
            assert rec.password_hash.startswith("scrypt$")
            assert "VancePassword2027!" not in rec.password_hash

        # CSRF protection check on mutating endpoint without X-CSRF-Token
        bad_csrf = freelancer_a.put(
            "/api/profile",
            json={"fullName": "Elena Vance", "professionalTitle": "Principal Architect"},
        )
        assert bad_csrf.status_code == 403

        freelancer_a.headers.update({"X-CSRF-Token": auth_a["csrfToken"]})

        # 2. Freelancer A edits My Profile
        prof_res = freelancer_a.put(
            "/api/profile",
            json={
                "fullName": "Elena Vance",
                "professionalTitle": "Principal Product Architect",
                "bio": "Building crisp B2B SaaS systems for fintech founders.",
                "skills": ["FastAPI", "TypeScript", "Product Discovery"],
                "studioName": "Vance Product Studio",
                "portfolioUrl": "https://vance.studio",
                "contactInfo": "+1-555-0148 | San Francisco, CA",
                "preferredAnalysisMode": "auto",
                "strictEvidenceCheck": True,
            },
        )
        assert prof_res.status_code == 200
        assert prof_res.json()["profile"]["professionalTitle"] == "Principal Product Architect"
        assert "FastAPI" in prof_res.json()["profile"]["skills"]

        # 3. Freelancer A creates a project brief
        brief_res = freelancer_a.post(
            "/api/briefs/analyze",
            json={
                "name": "LedgerPulse Client Onboarding",
                "clientName": "LedgerPulse Finance",
                "rawClientRequest": (
                    "Accountants must sign in with email and password, upload monthly tax PDFs, "
                    "and track filing progress before Q2 2027. Maybe automated invoice reminders too."
                ),
                "mode": "demo",
            },
        )
        assert brief_res.status_code == 201
        brief_id = brief_res.json()["id"]

        # 4. Freelancer A logs out, verifies session cleared, and logs in again
        logout_res = freelancer_a.post("/api/auth/logout")
        assert logout_res.status_code == 200
        assert freelancer_a.get("/api/briefs").status_code == 401

        login_res = freelancer_a.post(
            "/api/auth/login",
            json={
                "email": "elena@vance.studio",
                "password": "VancePassword2027!",
                "rememberMe": False,
            },
        )
        assert login_res.status_code == 200
        freelancer_a.headers.update({"X-CSRF-Token": login_res.json()["csrfToken"]})
        assert len(freelancer_a.get("/api/briefs").json()) == 1

        # 5. Freelancer A generates a client invitation
        inv_res = freelancer_a.post(
            f"/api/briefs/{brief_id}/invitations",
            json={
                "clientEmail": "ops@ledgerpulse.io",
                "expiresInDays": 10,
                "requireEmailOtp": False,
                "mode": "demo",
            },
        )
        assert inv_res.status_code == 201
        token = inv_res.json()["invitationToken"]
        code = inv_res.json()["accessCode"]
        inv_id = inv_res.json()["invitation"]["id"]

        # Verify Questionnaire record was persisted cleanly
        with TestingSessionLocal() as db:
            qnr = db.scalars(select(QuestionnaireRecord).where(QuestionnaireRecord.invitation_id == inv_id)).first()
            assert qnr is not None
            assert qnr.status == "pending"

        # 6. Cross-account isolation: Freelancer B registers & cannot see or mutate Freelancer A's resources
        reg_b = freelancer_b.post(
            "/api/auth/register",
            json={
                "fullName": "Marcus Holt",
                "email": "marcus@holt.dev",
                "password": "HoltPassword2027!",
                "confirmPassword": "HoltPassword2027!",
            },
        )
        assert reg_b.status_code == 201
        freelancer_b.headers.update({"X-CSRF-Token": reg_b.json()["csrfToken"]})

        assert freelancer_b.get("/api/briefs").json() == []
        assert freelancer_b.get("/api/invitations").json() == []
        assert freelancer_b.get(f"/api/briefs/{brief_id}").status_code == 403
        assert freelancer_b.delete(f"/api/briefs/{brief_id}").status_code == 403
        assert freelancer_b.post(
            f"/api/briefs/{brief_id}/invitations",
            json={"expiresInDays": 7, "mode": "demo"},
        ).status_code == 403
        assert freelancer_b.post(f"/api/briefs/{brief_id}/invitations/{inv_id}/revoke").status_code == 403
        assert freelancer_b.post(
            f"/api/briefs/{brief_id}/invitations/{inv_id}/review",
            json={"reviewStatus": "approved", "approveUpdates": True},
        ).status_code == 403

        # 7. Client Portal access using isolated browser session (no freelancer login required!)
        meta = client_browser.get(f"/api/client-portal/{token}")
        assert meta.status_code == 200
        assert meta.json()["projectName"] == "LedgerPulse Client Onboarding"
        assert "elena@vance.studio" not in meta.text

        # Wrong code fails
        assert client_browser.post(
            f"/api/client-portal/{token}/verify",
            json={"accessCode": "BAD123"},
        ).status_code == 401

        # Correct code verifies & returns questionnaire
        verify_res = client_browser.post(
            f"/api/client-portal/{token}/verify",
            json={"accessCode": code},
        )
        assert verify_res.status_code == 200
        portal_data = verify_res.json()
        assert len(portal_data["questions"]) >= 4

        # Client submits responses & feature priorities
        answers = [
            {
                "questionId": q["id"],
                "selectedOptions": [q["options"][0]["value"]] if q["options"] else [],
                "textAnswer": "Automated PDF upload and Friday reminder digest.",
            }
            for q in portal_data["questions"]
        ]
        priorities = [
            {"id": fp["id"], "clientPriority": "must_have", "clientNote": "Critical for tax season"}
            for fp in portal_data["featurePriorities"]
        ]
        sub_res = client_browser.post(
            f"/api/client-portal/{token}/submit",
            json={
                "accessCode": code,
                "responses": answers,
                "featurePriorities": priorities,
                "additionalFeatures": [],
                "budgetPreference": {
                    "approximateBudget": "$10,000 - $25,000",
                    "budgetFlexibility": "somewhat_flexible",
                    "preferredTimeline": "2 - 3 months",
                    "willingToPhase": "yes",
                    "essentialOverOptional": "yes",
                },
                "mode": "demo",
            },
        )
        assert sub_res.status_code == 200
        assert sub_res.json()["submitted"] is True

        # Invitation cannot be reused
        reuse = client_browser.get(f"/api/client-portal/{token}")
        assert reuse.status_code == 409
        assert reuse.json()["error"] == "invitation_used"

        # 8. Freelancer A views responses, sees updated evidence & approves final brief
        inv_list = freelancer_a.get(f"/api/briefs/{brief_id}/invitations").json()
        assert inv_list[0]["status"] == "used"
        updated_brief = freelancer_a.get(f"/api/briefs/{brief_id}").json()
        assert any(ev["evidenceSource"] == "client_questionnaire" for ev in updated_brief["evidence"])

        approve_res = freelancer_a.post(
            f"/api/briefs/{brief_id}/invitations/{inv_id}/review",
            json={"reviewStatus": "approved", "approveUpdates": True},
        )
        assert approve_res.status_code == 200
        assert approve_res.json()["developerReviewStatus"] == "approved"


def test_forgot_password_session_expiry_and_failed_attempt_lockout(app_and_session):
    app, TestingSessionLocal = app_and_session

    with TestClient(app) as tc:
        reg = tc.post(
            "/api/auth/register",
            json={
                "fullName": "Devon Brooks",
                "email": "devon@brooks.io",
                "password": "InitialPass99!",
                "confirmPassword": "InitialPass99!",
            },
        )
        assert reg.status_code == 201
        tc.headers.update({"X-CSRF-Token": reg.json()["csrfToken"]})

        brief = tc.post(
            "/api/briefs/analyze",
            json={
                "name": "Lockout Security Test",
                "clientName": "Acme Corp",
                "rawClientRequest": "Users sign in and submit weekly expenses.",
                "mode": "demo",
            },
        ).json()
        inv = tc.post(f"/api/briefs/{brief['id']}/invitations", json={"expiresInDays": 7, "mode": "demo"}).json()
        token = inv["invitationToken"]
        inv_id = inv["invitation"]["id"]

        # 5 wrong attempts trigger temporary lockout
        for _ in range(4):
            r = tc.post(f"/api/client-portal/{token}/verify", json={"accessCode": "WRONG1"})
            assert r.status_code == 401
        locked = tc.post(f"/api/client-portal/{token}/verify", json={"accessCode": "WRONG1"})
        assert locked.status_code == 429

        # Forgot password -> reset password -> old session invalidated -> login with new password
        forgot = tc.post("/api/auth/forgot-password", json={"email": "devon@brooks.io"})
        assert forgot.status_code == 200
        reset_token = forgot.json()["simulatedResetToken"]
        assert reset_token is not None

        reset = tc.post(
            "/api/auth/reset-password",
            json={
                "token": reset_token,
                "newPassword": "UpdatedPass2027!",
                "confirmPassword": "UpdatedPass2027!",
            },
        )
        assert reset.status_code == 200
        assert tc.get("/api/auth/me").status_code == 401

        # Re-login with new password
        relogin = tc.post(
            "/api/auth/login",
            json={"email": "devon@brooks.io", "password": "UpdatedPass2027!", "rememberMe": False},
        )
        assert relogin.status_code == 200

        # Expired session is rejected
        with TestingSessionLocal() as db:
            ses = db.scalars(select(SessionRecord).where(SessionRecord.revoked_at.is_(None))).first()
            assert ses is not None
            ses.expires_at = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat().replace("+00:00", "Z")
            inv_rec = db.get(ClientInvitationRecord, inv_id)
            assert inv_rec is not None
            db.commit()

        assert tc.get("/api/auth/me").status_code == 401
