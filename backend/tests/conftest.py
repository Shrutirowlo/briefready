import os

os.environ.setdefault("DISABLE_SQLALCHEMY_CEXT", "1")
# Tests must never wait on the anti-enumeration response padding.
os.environ["FORGOT_PASSWORD_MIN_RESPONSE_MS"] = "0"
# Tests must never use a production-like environment or dev previews unless a test opts in explicitly.
os.environ["APP_ENV"] = "test"
os.environ["DEV_OTP_PREVIEW"] = "false"

from unittest.mock import patch  # noqa: E402

import pytest  # noqa: E402

from app.config import Settings  # noqa: E402


@pytest.fixture(autouse=True)
def _never_send_real_email():
    """
    backend/.env may contain real SMTP credentials. Unless a test patches email settings itself (inner
    patches take precedence), email delivery is disabled so the suite can never send real mail.
    """
    with patch("app.services.email_service.get_settings", return_value=Settings(_env_file=None, smtp_host="")):
        yield
