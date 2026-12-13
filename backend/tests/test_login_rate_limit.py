from unittest.mock import patch
from app import create_app
from config import TestConfig
from src.db.connection import create_connection
from src.db.seed import seed_database


def _post_login(client, email, password, remote_addr="10.20.30.40", headers=None):
    return client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
        environ_base={"REMOTE_ADDR": remote_addr},
        headers=headers or {},
    )


def test_1_correct_credentials_allow_login(client):
    res = _post_login(client, "dispatcher@resqsync.org", "resqsync123")
    assert res.status_code == 200
    body = res.get_json()
    assert body["token"]
    assert body["user"]["role"] == "dispatcher"


def test_2_incorrect_password_increments_failed_attempts_and_logs_safely(app, client):
    secret_attempt = "WrongSecretPass!999"
    res1 = _post_login(client, "dispatcher@resqsync.org", secret_attempt)
    assert res1.status_code == 401
    assert res1.get_json()["error"] == "Invalid email or password"

    res2 = _post_login(client, "dispatcher@resqsync.org", secret_attempt)
    assert res2.status_code == 401

    conn = create_connection(app.config["DATABASE_PATH"])
    try:
        acct_cnt = conn.execute(
            "SELECT COUNT(*) AS c FROM login_attempt_events WHERE scope = 'account' AND identifier = ?",
            ("dispatcher@resqsync.org",),
        ).fetchone()["c"]
        ip_cnt = conn.execute(
            "SELECT COUNT(*) AS c FROM login_attempt_events WHERE scope = 'ip' AND identifier = ?",
            ("10.20.30.40",),
        ).fetchone()["c"]
        logs = conn.execute(
            "SELECT action, details, entity_id FROM activity_logs WHERE entity_type = 'auth' ORDER BY id DESC LIMIT 5"
        ).fetchall()
    finally:
        conn.close()

    assert acct_cnt == 2
    assert ip_cnt == 2
    assert any(row["action"] == "login_failed" for row in logs)
    for row in logs:
        assert secret_attempt not in row["details"]
        assert "dispatcher@resqsync.org" not in row["details"]  # masked in shared logs
        assert row["entity_id"] is None


def test_3_block_after_10_failed_attempts_even_for_valid_password_and_unknown_email(client):
    # 10 failed attempts on existing account (spread across different IPs so account limit isolates cleanly)
    for i in range(10):
        res = _post_login(client, "dispatcher@resqsync.org", "wrong-pass", remote_addr=f"10.0.1.{i + 1}")
        assert res.status_code == 401

    # 11th attempt with CORRECT password must be blocked with 429
    blocked = _post_login(client, "dispatcher@resqsync.org", "resqsync123", remote_addr="10.0.1.99")
    assert blocked.status_code == 429
    assert blocked.get_json()["error"] == "Too many failed login attempts. Please try again after 15 minutes."
    assert int(blocked.headers["Retry-After"]) > 0

    # Non-existent email must behave identically so attackers cannot enumerate emails
    for i in range(10):
        res = _post_login(client, "nobody@resqsync.org", "wrong-pass", remote_addr=f"10.0.2.{i + 1}")
        assert res.status_code == 401
        assert res.get_json()["error"] == "Invalid email or password"

    unknown_blocked = _post_login(client, "nobody@resqsync.org", "wrong-pass", remote_addr="10.0.2.99")
    assert unknown_blocked.status_code == 429
    assert unknown_blocked.get_json()["error"] == "Too many failed login attempts. Please try again after 15 minutes."


def test_4_login_recovers_after_15_minute_lock_and_rolling_window_expires(client):
    t0 = 1_800_000_000.0
    # Rolling window check: 9 failures at t0 do not lock after 15m+1s passes
    with patch("src.services.login_rate_limiter.current_timestamp", return_value=t0):
        for i in range(9):
            assert _post_login(client, "dispatcher@resqsync.org", "wrong-pass", remote_addr=f"10.1.0.{i}").status_code == 401

    with patch("src.services.login_rate_limiter.current_timestamp", return_value=t0 + 901.0):
        # First failure after 15-min window only brings count to 1, NOT locked
        assert _post_login(client, "dispatcher@resqsync.org", "wrong-pass", remote_addr="10.1.0.20").status_code == 401
        assert _post_login(client, "dispatcher@resqsync.org", "resqsync123", remote_addr="10.1.0.21").status_code == 200

    # Full 10-failure lockout at t1 -> locked during 15 mins -> unlocked after 15m+1s
    t1 = t0 + 2_000.0
    with patch("src.services.login_rate_limiter.current_timestamp", return_value=t1):
        for i in range(10):
            assert _post_login(client, "dispatcher@resqsync.org", "wrong-pass", remote_addr=f"10.2.0.{i}").status_code == 401
        assert _post_login(client, "dispatcher@resqsync.org", "resqsync123", remote_addr="10.2.0.50").status_code == 429

    # Still locked at +899s
    with patch("src.services.login_rate_limiter.current_timestamp", return_value=t1 + 899.0):
        assert _post_login(client, "dispatcher@resqsync.org", "resqsync123", remote_addr="10.2.0.51").status_code == 429

    # Unlocks cleanly at +901s
    with patch("src.services.login_rate_limiter.current_timestamp", return_value=t1 + 901.0):
        ok = _post_login(client, "dispatcher@resqsync.org", "resqsync123", remote_addr="10.2.0.52")
        assert ok.status_code == 200


def test_5_successful_login_resets_account_failed_attempts(app, client):
    for i in range(9):
        res = _post_login(client, "responder@resqsync.org", "wrong-pass", remote_addr=f"10.3.0.{i}")
        assert res.status_code == 401

    ok = _post_login(client, "responder@resqsync.org", "resqsync123", remote_addr="10.3.0.99")
    assert ok.status_code == 200

    conn = create_connection(app.config["DATABASE_PATH"])
    try:
        cnt = conn.execute(
            "SELECT COUNT(*) AS c FROM login_attempt_events WHERE scope = 'account' AND identifier = ?",
            ("responder@resqsync.org",),
        ).fetchone()["c"]
    finally:
        conn.close()
    assert cnt == 0

    # Can endure another 9 failed attempts before locking on the 10th
    for i in range(9):
        res = _post_login(client, "responder@resqsync.org", "wrong-pass", remote_addr=f"10.3.1.{i}")
        assert res.status_code == 401
    assert _post_login(client, "responder@resqsync.org", "resqsync123", remote_addr="10.3.1.99").status_code == 200


def test_6_ip_rate_limit_blocks_username_spraying_and_ignores_spoofed_xff(tmp_path, client):
    attacker_ip = "198.51.100.77"
    # Even changing username AND spoofing X-Forwarded-For on every request must still hit IP block!
    for i in range(20):
        res = _post_login(
            client,
            f"spray_{i}@example.org",
            "wrong-pass",
            remote_addr=attacker_ip,
            headers={"X-Forwarded-For": f"203.0.113.{i + 1}"},
        )
        assert res.status_code == 401

    blocked = _post_login(
        client,
        "dispatcher@resqsync.org",
        "resqsync123",
        remote_addr=attacker_ip,
        headers={"X-Forwarded-For": "203.0.113.250"},
    )
    assert blocked.status_code == 429
    assert blocked.get_json()["error"] == "Too many failed login attempts. Please try again after 15 minutes."

    # Verify ProxyFix only trusts X-Forwarded-For when TRUSTED_PROXY_COUNT > 0
    proxy_db = tmp_path / "proxy_test.db"

    class ProxyConfig(TestConfig):
        DATABASE_PATH = str(proxy_db)
        AUTO_SEED = False
        TRUSTED_PROXY_COUNT = 1

    proxy_app = create_app(ProxyConfig)
    seed_database(str(proxy_db))
    proxy_client = proxy_app.test_client()

    # Fail 20 times as client 203.0.113.10 behind trusted proxy 127.0.0.1
    for i in range(20):
        res = _post_login(
            proxy_client,
            f"p_spray_{i}@example.org",
            "wrong",
            remote_addr="127.0.0.1",
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert res.status_code == 401

    assert (
        _post_login(
            proxy_client,
            "dispatcher@resqsync.org",
            "resqsync123",
            remote_addr="127.0.0.1",
            headers={"X-Forwarded-For": "203.0.113.10"},
        ).status_code
        == 429
    )
    # Different legitimate user behind the same proxy still allowed
    assert (
        _post_login(
            proxy_client,
            "dispatcher@resqsync.org",
            "resqsync123",
            remote_addr="127.0.0.1",
            headers={"X-Forwarded-For": "203.0.113.11"},
        ).status_code
        == 200
    )


def test_7_rate_limit_persists_across_app_restarts(tmp_path):
    db_file = tmp_path / "restart_persist.db"

    class RestartConfig(TestConfig):
        DATABASE_PATH = str(db_file)
        AUTO_SEED = False

    app_1 = create_app(RestartConfig)
    seed_database(str(db_file))
    client_1 = app_1.test_client()

    for i in range(10):
        res = _post_login(client_1, "citizen@resqsync.org", "badpass", remote_addr=f"10.9.0.{i}")
        assert res.status_code == 401

    # Simulate complete server shutdown & restart with fresh app instance pointing at same SQLite file
    del client_1
    del app_1

    app_2 = create_app(RestartConfig)
    client_2 = app_2.test_client()
    blocked_after_restart = _post_login(
        client_2,
        "citizen@resqsync.org",
        "resqsync123",
        remote_addr="10.9.0.250",
    )
    assert blocked_after_restart.status_code == 429
    assert (
        blocked_after_restart.get_json()["error"]
        == "Too many failed login attempts. Please try again after 15 minutes."
    )


def test_8_registration_and_role_based_login_remain_working(client):
    tokens_by_role = {}
    for role_name, idx in [
        ("Coordinator", 1),
        ("Organization / Resource Manager", 2),
        ("Viewer", 3),
    ]:
        reg = client.post(
            "/api/auth/register",
            json={
                "name": f"Role User {idx}",
                "email": f"roleuser{idx}@example.org",
                "password": "Password123",
                "role": role_name,
            },
            environ_base={"REMOTE_ADDR": f"10.50.0.{idx}"},
        )
        assert reg.status_code == 201
        assert reg.get_json()["user"]["role"] == role_name

        login = _post_login(
            client,
            f"roleuser{idx}@example.org",
            "Password123",
            remote_addr=f"10.50.0.{idx}",
        )
        assert login.status_code == 200
        assert login.get_json()["user"]["role"] == role_name
        tokens_by_role[role_name] = login.get_json()["token"]

    # RBAC check: Viewer cannot create dispatch, Coordinator can access /api/users
    assert (
        client.post(
            "/api/dispatches",
            json={"incident_id": 1, "unit_id": 2},
            headers={"Authorization": f"Bearer {tokens_by_role['Viewer']}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/users",
            headers={"Authorization": f"Bearer {tokens_by_role['Coordinator']}"},
        ).status_code
        == 200
    )
