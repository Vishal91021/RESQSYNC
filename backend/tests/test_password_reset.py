from unittest.mock import MagicMock, patch
from src.db.connection import create_connection
from conftest import login_as


def _mock_smtp_sending(monkeypatch):
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=10, context=None):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            return (250, b"ok")

        def starttls(self, context=None):
            return (220, b"ready")

        def login(self, user, password):
            return (235, b"auth ok")

        def send_message(self, msg):
            sent_messages.append(
                {
                    "to": msg["To"],
                    "from": msg["From"],
                    "subject": msg["Subject"],
                    "body": msg.get_content(),
                }
            )

    monkeypatch.setattr("smtplib.SMTP", FakeSMTP)
    monkeypatch.setattr("smtplib.SMTP_SSL", FakeSMTP)
    return sent_messages


def _extract_otp(email_body: str) -> str:
    for token in email_body.split():
        cleaned = token.strip(".,:")
        if len(cleaned) == 6 and cleaned.isdigit():
            return cleaned
    raise AssertionError(f"6-digit OTP not found in email body: {email_body}")


def _configure_smtp(app):
    app.config["SMTP_HOST"] = "smtp.example.test"
    app.config["SMTP_PORT"] = 587
    app.config["SMTP_EMAIL"] = "noreply@resqsync.test"
    app.config["SMTP_PASSWORD"] = "smtp-super-secret-password"
    app.config["SMTP_FROM_NAME"] = "RESQSYNC"


def test_1_and_2_valid_vs_unregistered_email_generic_response_and_hashed_otp(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)

    # Test 1: valid registered email
    r1 = client.post(
        "/api/auth/forgot-password",
        json={"email": "dispatcher@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.60.0.1"},
    )
    assert r1.status_code == 200
    assert len(sent) == 1
    otp = _extract_otp(sent[0]["body"])

    conn = create_connection(app.config["DATABASE_PATH"])
    try:
        row = conn.execute(
            "SELECT * FROM password_reset_otps WHERE email = ? ORDER BY id DESC LIMIT 1",
            ("dispatcher@resqsync.org",),
        ).fetchone()
        logs = conn.execute("SELECT action, details FROM activity_logs WHERE entity_type = 'auth'").fetchall()
    finally:
        conn.close()

    assert row is not None
    assert row["otp_hash"] != otp  # Never store plaintext OTP
    assert len(row["otp_hash"]) == 64
    for l in logs:
        assert otp not in l["details"]
        assert "smtp-super-secret-password" not in l["details"]

    # Test 2: unregistered email gets identical generic HTTP 200 response & sends no email
    r2 = client.post(
        "/api/auth/forgot-password",
        json={"email": "unregistered.user@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.60.0.2"},
    )
    assert r2.status_code == 200
    assert r2.get_json() == r1.get_json()
    assert len(sent) == 1


def test_3_4_and_6_otp_verification_correct_incorrect_and_reuse_blocked(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)

    client.post(
        "/api/auth/forgot-password",
        json={"email": "responder@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.61.0.1"},
    )
    otp = _extract_otp(sent[-1]["body"])

    # Test 4: wrong OTP fails
    bad = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "responder@resqsync.org", "otp": "000000" if otp != "000000" else "111111"},
        environ_base={"REMOTE_ADDR": "10.61.0.1"},
    )
    assert bad.status_code == 400
    assert "reset_token" not in bad.get_json()

    # Test 3: correct OTP succeeds and returns reset_token
    ok = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "responder@resqsync.org", "otp": otp},
        environ_base={"REMOTE_ADDR": "10.61.0.1"},
    )
    assert ok.status_code == 200
    reset_token = ok.get_json()["reset_token"]
    assert reset_token

    # Test 6: reusing same OTP immediately is blocked (single-use / replay prevention)
    reuse_otp = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "responder@resqsync.org", "otp": otp},
        environ_base={"REMOTE_ADDR": "10.61.0.1"},
    )
    assert reuse_otp.status_code == 400


def test_5_expired_otp_rejected_after_5_minutes(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)
    t0 = 1_850_000_000.0

    with patch("src.services.password_reset_service.current_timestamp", return_value=t0):
        res = client.post(
            "/api/auth/forgot-password",
            json={"email": "responder2@resqsync.org"},
            environ_base={"REMOTE_ADDR": "10.62.0.1"},
        )
        assert res.status_code == 200
        otp = _extract_otp(sent[-1]["body"])

    with patch("src.services.password_reset_service.current_timestamp", return_value=t0 + 301.0):
        expired = client.post(
            "/api/auth/verify-reset-otp",
            json={"email": "responder2@resqsync.org", "otp": otp},
            environ_base={"REMOTE_ADDR": "10.62.0.1"},
        )
        assert expired.status_code == 400


def test_7_resend_invalidates_prior_otp_and_enforces_send_rate_limit(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)
    email = "citizen@resqsync.org"

    assert client.post("/api/auth/forgot-password", json={"email": email}, environ_base={"REMOTE_ADDR": "10.63.0.1"}).status_code == 200
    otp_1 = _extract_otp(sent[-1]["body"])

    assert client.post("/api/auth/resend-reset-otp", json={"email": email}, environ_base={"REMOTE_ADDR": "10.63.0.1"}).status_code == 200
    otp_2 = _extract_otp(sent[-1]["body"])

    assert client.post("/api/auth/resend-reset-otp", json={"email": email}, environ_base={"REMOTE_ADDR": "10.63.0.1"}).status_code == 200
    otp_3 = _extract_otp(sent[-1]["body"])

    # 4th send/resend within rolling window must return 429
    throttled = client.post("/api/auth/resend-reset-otp", json={"email": email}, environ_base={"REMOTE_ADDR": "10.63.0.1"})
    assert throttled.status_code == 429

    # Previous OTPs must be invalidated; only latest otp_3 works
    if otp_1 != otp_3:
        assert client.post(
            "/api/auth/verify-reset-otp",
            json={"email": email, "otp": otp_1},
            environ_base={"REMOTE_ADDR": "10.63.0.2"},
        ).status_code == 400
    if otp_2 != otp_3:
        assert client.post(
            "/api/auth/verify-reset-otp",
            json={"email": email, "otp": otp_2},
            environ_base={"REMOTE_ADDR": "10.63.0.2"},
        ).status_code == 400

    assert client.post(
        "/api/auth/verify-reset-otp",
        json={"email": email, "otp": otp_3},
        environ_base={"REMOTE_ADDR": "10.63.0.2"},
    ).status_code == 200


def test_8_otp_brute_force_attempts_blocked(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)

    client.post(
        "/api/auth/forgot-password",
        json={"email": "admin@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.64.0.1"},
    )
    real_otp = _extract_otp(sent[-1]["body"])
    wrong_otp = "123456" if real_otp != "123456" else "654321"

    for attempt in range(4):
        res = client.post(
            "/api/auth/verify-reset-otp",
            json={"email": "admin@resqsync.org", "otp": wrong_otp},
            environ_base={"REMOTE_ADDR": f"10.64.1.{attempt + 1}"},
        )
        assert res.status_code == 400

    # 5th incorrect attempt invalidates OTP and returns 429
    fifth = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "admin@resqsync.org", "otp": wrong_otp},
        environ_base={"REMOTE_ADDR": "10.64.1.9"},
    )
    assert fifth.status_code == 429

    # Real OTP no longer works after brute-force invalidation
    after_bf = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "admin@resqsync.org", "otp": real_otp},
        environ_base={"REMOTE_ADDR": "10.64.1.10"},
    )
    assert after_bf.status_code == 400


def test_9_10_11_12_13_and_14_reset_policy_session_invalidation_and_login_roles(app, client, monkeypatch):
    _configure_smtp(app)
    sent = _mock_smtp_sending(monkeypatch)

    # Register a Coordinator user and capture an active session token before reset
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Coord Reset User",
            "email": "coord.reset@resqsync.org",
            "password": "OldPassword1",
            "role": "Coordinator",
        },
        environ_base={"REMOTE_ADDR": "10.65.0.1"},
    )
    assert reg.status_code == 201
    old_session_token = reg.get_json()["token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_session_token}"}).status_code == 200

    client.post(
        "/api/auth/forgot-password",
        json={"email": "coord.reset@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.65.0.1"},
    )
    otp = _extract_otp(sent[-1]["body"])
    verify_res = client.post(
        "/api/auth/verify-reset-otp",
        json={"email": "coord.reset@resqsync.org", "otp": otp},
        environ_base={"REMOTE_ADDR": "10.65.0.1"},
    )
    assert verify_res.status_code == 200
    reset_token = verify_res.get_json()["reset_token"]

    # Test 9: Password mismatch
    mismatch = client.post(
        "/api/auth/reset-password",
        json={
            "email": "coord.reset@resqsync.org",
            "reset_token": reset_token,
            "new_password": "NewStrongPass9",
            "confirm_password": "DifferentPass9",
        },
    )
    assert mismatch.status_code == 400

    # Test 10: Weak password
    for weak in ("12345", "password", "12345678", "short1"):
        weak_res = client.post(
            "/api/auth/reset-password",
            json={
                "email": "coord.reset@resqsync.org",
                "reset_token": reset_token,
                "new_password": weak,
                "confirm_password": weak,
            },
        )
        assert weak_res.status_code == 400

    # Test 11: Successful password reset
    reset_ok = client.post(
        "/api/auth/reset-password",
        json={
            "email": "coord.reset@resqsync.org",
            "reset_token": reset_token,
            "new_password": "NewStrongPass9",
            "confirm_password": "NewStrongPass9",
        },
        environ_base={"REMOTE_ADDR": "10.65.0.1"},
    )
    assert reset_ok.status_code == 200

    # Test 6 (reset_token replay blocked): Reusing reset_token fails
    replay_token = client.post(
        "/api/auth/reset-password",
        json={
            "email": "coord.reset@resqsync.org",
            "reset_token": reset_token,
            "new_password": "AnotherStrong9",
            "confirm_password": "AnotherStrong9",
        },
    )
    assert replay_token.status_code == 400

    # Pre-reset JWT session must be invalidated immediately
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_session_token}"}).status_code == 401

    # Test 13: Old password must no longer work
    old_pw_login = client.post(
        "/api/auth/login",
        json={"email": "coord.reset@resqsync.org", "password": "OldPassword1"},
        environ_base={"REMOTE_ADDR": "10.65.0.2"},
    )
    assert old_pw_login.status_code == 401

    # Test 12 & 14: Login with new password works and preserves Coordinator role & RBAC
    new_pw_login = client.post(
        "/api/auth/login",
        json={"email": "coord.reset@resqsync.org", "password": "NewStrongPass9"},
        environ_base={"REMOTE_ADDR": "10.65.0.3"},
    )
    assert new_pw_login.status_code == 200
    body = new_pw_login.get_json()
    assert body["user"]["role"] == "Coordinator"
    assert client.get("/api/users", headers={"Authorization": f"Bearer {body['token']}"}).status_code == 200

    # Existing role-based accounts remain untouched & working
    admin_tok = login_as(client, "admin@resqsync.org")
    assert client.get("/api/users", headers={"Authorization": f"Bearer {admin_tok}"}).status_code == 200


def test_15_env_loader_gmail_starttls_and_safe_smtp_error_logging(app, client, tmp_path, monkeypatch, caplog):
    import os
    import smtplib
    from config import load_env_file

    # Verify load_env_file parses comments, quotes, and values cleanly without leaking
    fake_env = tmp_path / ".env"
    fake_env.write_text(
        "\n".join(
            [
                "# SMTP comment",
                "TEST_RESQSYNC_SMTP_HOST=smtp.gmail.com",
                "TEST_RESQSYNC_SMTP_PORT=587",
                "TEST_RESQSYNC_SMTP_PASS='quoted-app-secret'",
            ]
        ),
        encoding="utf-8",
    )
    assert load_env_file(fake_env, override=True) is True
    assert os.environ.pop("TEST_RESQSYNC_SMTP_HOST") == "smtp.gmail.com"
    assert os.environ.pop("TEST_RESQSYNC_SMTP_PORT") == "587"
    assert os.environ.pop("TEST_RESQSYNC_SMTP_PASS") == "quoted-app-secret"

    # Verify Gmail STARTTLS call order (ehlo -> starttls -> ehlo -> login -> send_message)
    events = []

    class TrackingSMTP:
        def __init__(self, host, port, timeout=10):
            events.append(("init", host, port))

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            events.append(("ehlo",))

        def starttls(self, context=None):
            events.append(("starttls", context is not None))

        def login(self, user, password):
            events.append(("login", user))

        def send_message(self, msg):
            events.append(("send_message", msg["To"]))

    app.config["SMTP_HOST"] = "smtp.gmail.com"
    app.config["SMTP_PORT"] = 587
    app.config["SMTP_EMAIL"] = "sender@gmail.com"
    app.config["SMTP_PASSWORD"] = "secret-app-password-xyz"
    app.config["SMTP_FROM_NAME"] = "RESQSYNC"

    monkeypatch.setattr("smtplib.SMTP", TrackingSMTP)
    r_ok = client.post(
        "/api/auth/forgot-password",
        json={"email": "dispatcher@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.66.0.1"},
    )
    assert r_ok.status_code == 200
    assert events == [
        ("init", "smtp.gmail.com", 587),
        ("ehlo",),
        ("starttls", True),
        ("ehlo",),
        ("login", "sender@gmail.com"),
        ("send_message", "dispatcher@resqsync.org"),
    ]

    # Verify SMTPAuthenticationError logs safely without exposing password or traceback secret
    class FailingAuthSMTP(TrackingSMTP):
        def login(self, user, password):
            raise smtplib.SMTPAuthenticationError(535, b"5.7.8 Username and Password not accepted")

    monkeypatch.setattr("smtplib.SMTP", FailingAuthSMTP)
    caplog.clear()
    r_fail = client.post(
        "/api/auth/forgot-password",
        json={"email": "dispatcher@resqsync.org"},
        environ_base={"REMOTE_ADDR": "10.66.0.2"},
    )
    assert r_fail.status_code == 200  # Anti-enumeration generic response preserved
    assert "secret-app-password-xyz" not in caplog.text
    assert "SMTP authentication failed (code=535)" in caplog.text
