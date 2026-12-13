import math
import sqlite3
import time
from flask import current_app, request
from src.models.activity_log import ActivityLogModel

LOCKOUT_ERROR_MESSAGE = "Too many failed login attempts. Please try again after 15 minutes."


def current_timestamp() -> float:
    """Return current Unix epoch seconds for persistent rate-limit tracking."""
    return time.time()


def _ensure_tables(db: sqlite3.Connection) -> None:
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS login_attempt_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scope TEXT NOT NULL CHECK (scope IN ('account', 'ip')),
            identifier TEXT NOT NULL,
            attempted_at REAL NOT NULL
        )
        """
    )
    db.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup
        ON login_attempt_events(scope, identifier, attempted_at DESC)
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS login_lockouts (
            scope TEXT NOT NULL CHECK (scope IN ('account', 'ip')),
            identifier TEXT NOT NULL,
            locked_until REAL NOT NULL,
            updated_at REAL NOT NULL,
            PRIMARY KEY (scope, identifier)
        )
        """
    )


def _get_limits() -> dict[str, int]:
    return {
        "account_max": max(1, int(current_app.config.get("LOGIN_ACCOUNT_MAX_ATTEMPTS", 10))),
        "ip_max": max(1, int(current_app.config.get("LOGIN_IP_MAX_ATTEMPTS", 20))),
        "window_seconds": max(1, int(current_app.config.get("LOGIN_WINDOW_SECONDS", 900))),
        "lockout_seconds": max(1, int(current_app.config.get("LOGIN_LOCKOUT_SECONDS", 900))),
    }


def mask_identifier(email: str) -> str:
    """Partially mask email addresses before writing to shared audit logs or warnings."""
    cleaned = (email or "").strip().lower()
    if "@" not in cleaned:
        return (cleaned[:2] + "***") if cleaned else "unknown"
    local, domain = cleaned.split("@", 1)
    prefix = local[:2] if len(local) >= 2 else local[:1]
    return f"{prefix}***@{domain}"


def get_client_ip() -> str:
    """Return client IP from request.remote_addr (ProxyFix handles X-Forwarded-For only when configured)."""
    return (request.remote_addr or "unknown").strip() or "unknown"


def _prune_expired(db: sqlite3.Connection, now: float, window_seconds: int) -> None:
    cutoff = now - window_seconds
    db.execute("DELETE FROM login_attempt_events WHERE attempted_at < ?", (cutoff,))
    expired_locks = db.execute(
        "SELECT scope, identifier FROM login_lockouts WHERE locked_until <= ?",
        (now,),
    ).fetchall()
    if expired_locks:
        for row in expired_locks:
            db.execute(
                "DELETE FROM login_attempt_events WHERE scope = ? AND identifier = ? AND attempted_at <= ?",
                (row["scope"], row["identifier"], now),
            )
        db.execute("DELETE FROM login_lockouts WHERE locked_until <= ?", (now,))


def check_login_allowed(
    db: sqlite3.Connection,
    *,
    email: str,
    ip_address: str,
    now: float | None = None,
) -> tuple[bool, int, str | None]:
    """Check whether a login attempt for (email, ip_address) is permitted."""
    _ensure_tables(db)
    ts = current_timestamp() if now is None else now
    limits = _get_limits()

    _prune_expired(db, ts, limits["window_seconds"])
    db.commit()

    account_lock = db.execute(
        "SELECT locked_until FROM login_lockouts WHERE scope = 'account' AND identifier = ? AND locked_until > ?",
        (email, ts),
    ).fetchone()
    ip_lock = db.execute(
        "SELECT locked_until FROM login_lockouts WHERE scope = 'ip' AND identifier = ? AND locked_until > ?",
        (ip_address, ts),
    ).fetchone()

    if account_lock or ip_lock:
        max_until = max(
            float(account_lock["locked_until"]) if account_lock else 0.0,
            float(ip_lock["locked_until"]) if ip_lock else 0.0,
        )
        retry_after = max(1, int(math.ceil(max_until - ts)))
        reason = "ip" if ip_lock and not account_lock else ("account_and_ip" if ip_lock and account_lock else "account")
        return False, retry_after, reason

    cutoff = ts - limits["window_seconds"]
    acct_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM login_attempt_events WHERE scope = 'account' AND identifier = ? AND attempted_at >= ?",
        (email, cutoff),
    ).fetchone()["cnt"]
    if acct_count >= limits["account_max"]:
        locked_until = ts + limits["lockout_seconds"]
        db.execute(
            "INSERT OR REPLACE INTO login_lockouts (scope, identifier, locked_until, updated_at) VALUES ('account', ?, ?, ?)",
            (email, locked_until, ts),
        )
        db.commit()
        return False, limits["lockout_seconds"], "account"

    ip_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM login_attempt_events WHERE scope = 'ip' AND identifier = ? AND attempted_at >= ?",
        (ip_address, cutoff),
    ).fetchone()["cnt"]
    if ip_count >= limits["ip_max"]:
        locked_until = ts + limits["lockout_seconds"]
        db.execute(
            "INSERT OR REPLACE INTO login_lockouts (scope, identifier, locked_until, updated_at) VALUES ('ip', ?, ?, ?)",
            (ip_address, locked_until, ts),
        )
        db.commit()
        return False, limits["lockout_seconds"], "ip"

    return True, 0, None


def record_failed_attempt(
    db: sqlite3.Connection,
    *,
    email: str,
    ip_address: str,
    now: float | None = None,
) -> dict:
    """Persist a failed login attempt for account and IP scopes and trigger lockouts/audit logs."""
    _ensure_tables(db)
    ts = current_timestamp() if now is None else now
    limits = _get_limits()
    cutoff = ts - limits["window_seconds"]

    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")

    _prune_expired(db, ts, limits["window_seconds"])
    db.execute(
        "INSERT INTO login_attempt_events (scope, identifier, attempted_at) VALUES ('account', ?, ?)",
        (email, ts),
    )
    db.execute(
        "INSERT INTO login_attempt_events (scope, identifier, attempted_at) VALUES ('ip', ?, ?)",
        (ip_address, ts),
    )

    account_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM login_attempt_events WHERE scope = 'account' AND identifier = ? AND attempted_at >= ?",
        (email, cutoff),
    ).fetchone()["cnt"]
    ip_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM login_attempt_events WHERE scope = 'ip' AND identifier = ? AND attempted_at >= ?",
        (ip_address, cutoff),
    ).fetchone()["cnt"]

    account_locked = False
    ip_locked = False
    if account_count >= limits["account_max"]:
        db.execute(
            "INSERT OR REPLACE INTO login_lockouts (scope, identifier, locked_until, updated_at) VALUES ('account', ?, ?, ?)",
            (email, ts + limits["lockout_seconds"], ts),
        )
        account_locked = True

    if ip_count >= limits["ip_max"]:
        db.execute(
            "INSERT OR REPLACE INTO login_lockouts (scope, identifier, locked_until, updated_at) VALUES ('ip', ?, ?, ?)",
            (ip_address, ts + limits["lockout_seconds"], ts),
        )
        ip_locked = True

    masked = mask_identifier(email)
    current_app.logger.warning(
        "Failed login attempt identifier=%s ip=%s account_failures=%d/%d ip_failures=%d/%d",
        masked,
        ip_address,
        account_count,
        limits["account_max"],
        ip_count,
        limits["ip_max"],
    )
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=None,
        actor_id=None,
        actor_name="Security Monitor",
        action="login_failed",
        details=(
            f"Failed login attempt for {masked} from IP {ip_address} "
            f"(account {account_count}/{limits['account_max']}, IP {ip_count}/{limits['ip_max']})."
        ),
        commit=False,
    )

    if account_locked or ip_locked:
        scopes = []
        if account_locked:
            scopes.append("account")
        if ip_locked:
            scopes.append("ip")
        scope_label = "+".join(scopes)
        current_app.logger.warning(
            "Login lockout triggered scope=%s identifier=%s ip=%s duration=%ds",
            scope_label,
            masked,
            ip_address,
            limits["lockout_seconds"],
        )
        ActivityLogModel.record(
            db,
            entity_type="auth",
            entity_id=None,
            actor_id=None,
            actor_name="Security Monitor",
            action="login_rate_limited",
            details=(
                f"Temporary {limits['lockout_seconds'] // 60}-minute login lock triggered "
                f"(scope: {scope_label}) for {masked} from IP {ip_address}."
            ),
            commit=False,
        )

    db.commit()
    return {
        "account_count": account_count,
        "ip_count": ip_count,
        "account_locked": account_locked,
        "ip_locked": ip_locked,
    }


def record_blocked_attempt(
    db: sqlite3.Connection,
    *,
    email: str,
    ip_address: str,
    reason: str,
    retry_after: int,
) -> None:
    """Log blocked login attempts cleanly without logging passwords or credentials."""
    _ensure_tables(db)
    masked = mask_identifier(email)
    current_app.logger.warning(
        "Blocked rate-limited login attempt scope=%s identifier=%s ip=%s retry_after=%ds",
        reason,
        masked,
        ip_address,
        retry_after,
    )
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=None,
        actor_id=None,
        actor_name="Security Monitor",
        action="login_blocked",
        details=(
            f"Blocked login attempt ({reason} lockout active, retry after {retry_after}s) "
            f"for {masked} from IP {ip_address}."
        ),
        commit=True,
    )


def reset_account_attempts(db: sqlite3.Connection, *, email: str) -> None:
    """Clear failed login counters and lockouts for the account upon valid login."""
    _ensure_tables(db)
    db.execute(
        "DELETE FROM login_attempt_events WHERE scope = 'account' AND identifier = ?",
        (email,),
    )
    db.execute(
        "DELETE FROM login_lockouts WHERE scope = 'account' AND identifier = ?",
        (email,),
    )
    db.commit()
