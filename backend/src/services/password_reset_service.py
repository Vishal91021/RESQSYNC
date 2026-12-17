import hashlib
import hmac
import math
import re
import secrets
import sqlite3
import time
from flask import current_app
from werkzeug.security import generate_password_hash
from src.models.activity_log import ActivityLogModel
from src.services.email_service import send_reset_otp_email
from src.services.login_rate_limiter import mask_identifier

GENERIC_OTP_SENT_MESSAGE = (
    "If an account is registered with that email address, a 6-digit verification code has been sent."
)
OTP_CODE_PATTERN = re.compile(r"^\d{6}$")


def current_timestamp() -> float:
    """Return current Unix epoch seconds (isolated for deterministic expiry tests)."""
    return time.time()


def _ensure_reset_tables(db: sqlite3.Connection) -> None:
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS password_reset_otps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            email TEXT NOT NULL,
            otp_hash TEXT NOT NULL,
            reset_token_hash TEXT,
            expires_at REAL NOT NULL,
            reset_token_expires_at REAL,
            attempts INTEGER NOT NULL DEFAULT 0,
            max_attempts INTEGER NOT NULL DEFAULT 5,
            is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
            is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1)),
            invalidated INTEGER NOT NULL DEFAULT 0 CHECK (invalidated IN (0, 1)),
            created_at REAL NOT NULL,
            used_at REAL
        )
        """
    )
    db.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_pwd_reset_email_active
        ON password_reset_otps(email, invalidated, is_used, created_at DESC)
        """
    )
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS otp_rate_limit_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scope TEXT NOT NULL CHECK (scope IN ('otp_send_email', 'otp_send_ip', 'otp_verify_email', 'otp_verify_ip')),
            identifier TEXT NOT NULL,
            attempted_at REAL NOT NULL
        )
        """
    )
    db.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_otp_rate_lookup
        ON otp_rate_limit_events(scope, identifier, attempted_at DESC)
        """
    )


def _hash_value(purpose: str, email: str, value: str) -> str:
    secret_key = str(current_app.config.get("SECRET_KEY") or "resqsync-dev-secret").encode("utf-8")
    payload = f"{purpose}:{email.lower()}:{value}".encode("utf-8")
    return hmac.new(secret_key, payload, hashlib.sha256).hexdigest()


def _limits() -> dict[str, int]:
    return {
        "otp_ttl": max(60, int(current_app.config.get("OTP_EXPIRATION_SECONDS", 300))),
        "reset_token_ttl": max(60, int(current_app.config.get("RESET_TOKEN_EXPIRATION_SECONDS", 600))),
        "max_otp_attempts": max(1, int(current_app.config.get("OTP_MAX_VERIFY_ATTEMPTS", 5))),
        "send_email_max": max(1, int(current_app.config.get("OTP_SEND_EMAIL_MAX", 3))),
        "send_ip_max": max(1, int(current_app.config.get("OTP_SEND_IP_MAX", 10))),
        "verify_email_max": max(1, int(current_app.config.get("OTP_VERIFY_EMAIL_MAX", 10))),
        "verify_ip_max": max(1, int(current_app.config.get("OTP_VERIFY_IP_MAX", 20))),
        "rate_window": max(60, int(current_app.config.get("OTP_RATE_WINDOW_SECONDS", 900))),
    }


def _check_rate_limit(
    db: sqlite3.Connection,
    *,
    email_scope: str,
    ip_scope: str,
    email: str,
    ip_address: str,
    email_max: int,
    ip_max: int,
    window_seconds: int,
    now: float,
) -> tuple[bool, int]:
    cutoff = now - window_seconds
    db.execute("DELETE FROM otp_rate_limit_events WHERE attempted_at < ?", (cutoff,))

    email_rows = db.execute(
        """
        SELECT attempted_at FROM otp_rate_limit_events
        WHERE scope = ? AND identifier = ? AND attempted_at >= ?
        ORDER BY attempted_at ASC
        """,
        (email_scope, email, cutoff),
    ).fetchall()
    if len(email_rows) >= email_max:
        oldest = float(email_rows[0]["attempted_at"])
        retry_after = max(1, int(math.ceil((oldest + window_seconds) - now)))
        return False, retry_after

    ip_rows = db.execute(
        """
        SELECT attempted_at FROM otp_rate_limit_events
        WHERE scope = ? AND identifier = ? AND attempted_at >= ?
        ORDER BY attempted_at ASC
        """,
        (ip_scope, ip_address, cutoff),
    ).fetchall()
    if len(ip_rows) >= ip_max:
        oldest = float(ip_rows[0]["attempted_at"])
        retry_after = max(1, int(math.ceil((oldest + window_seconds) - now)))
        return False, retry_after

    return True, 0


def _record_rate_event(db: sqlite3.Connection, *, scope: str, identifier: str, now: float) -> None:
    db.execute(
        "INSERT INTO otp_rate_limit_events (scope, identifier, attempted_at) VALUES (?, ?, ?)",
        (scope, identifier, now),
    )


def validate_password_strength(password: str) -> str | None:
    """Validate minimum password complexity rules."""
    if not isinstance(password, str) or not password:
        return "New password is required."
    if len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must include at least one letter and one number."
    return None


def request_password_reset_otp(
    db: sqlite3.Connection,
    *,
    email: str,
    ip_address: str,
    is_resend: bool = False,
) -> tuple[bool, int, int, str]:
    """Generate and email a single-use 6-digit OTP without disclosing account existence."""
    _ensure_reset_tables(db)
    ts = current_timestamp()
    cfg = _limits()

    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")

    allowed, retry_after = _check_rate_limit(
        db,
        email_scope="otp_send_email",
        ip_scope="otp_send_ip",
        email=email,
        ip_address=ip_address,
        email_max=cfg["send_email_max"],
        ip_max=cfg["send_ip_max"],
        window_seconds=cfg["rate_window"],
        now=ts,
    )
    if not allowed:
        ActivityLogModel.record(
            db,
            entity_type="auth",
            entity_id=None,
            actor_id=None,
            actor_name="Security Monitor",
            action="password_reset_rate_limited",
            details=(
                f"Rate-limited OTP {'resend' if is_resend else 'request'} for "
                f"{mask_identifier(email)} from IP {ip_address}."
            ),
            commit=False,
        )
        db.commit()
        return False, 429, retry_after, "Too many OTP requests. Please try again later."

    # Record before user lookup so unregistered and registered emails behave identically.
    _record_rate_event(db, scope="otp_send_email", identifier=email, now=ts)
    _record_rate_event(db, scope="otp_send_ip", identifier=ip_address, now=ts)

    user = db.execute(
        "SELECT id, name, email, is_active FROM users WHERE email = ?",
        (email,),
    ).fetchone()

    otp_code_to_send = None
    if user and user["is_active"]:
        db.execute(
            """
            UPDATE password_reset_otps
            SET invalidated = 1
            WHERE email = ? AND is_used = 0 AND invalidated = 0
            """,
            (email,),
        )
        otp_code_to_send = f"{secrets.randbelow(1_000_000):06d}"
        otp_hash = _hash_value("otp", email, otp_code_to_send)
        db.execute(
            """
            INSERT INTO password_reset_otps (
                user_id, email, otp_hash, expires_at, attempts, max_attempts,
                is_verified, is_used, invalidated, created_at
            ) VALUES (?, ?, ?, ?, 0, ?, 0, 0, 0, ?)
            """,
            (
                user["id"],
                email,
                otp_hash,
                ts + cfg["otp_ttl"],
                cfg["max_otp_attempts"],
                ts,
            ),
        )
        ActivityLogModel.record(
            db,
            entity_type="auth",
            entity_id=None,
            actor_id=None,
            actor_name="Security Monitor",
            action="password_reset_otp_resent" if is_resend else "password_reset_requested",
            details=f"Issued password reset OTP for {mask_identifier(email)} from IP {ip_address}.",
            commit=False,
        )

    db.commit()

    if otp_code_to_send is not None:
        send_reset_otp_email(
            to_email=email,
            otp_code=otp_code_to_send,
            expires_minutes=max(1, cfg["otp_ttl"] // 60),
        )

    return True, 200, 0, GENERIC_OTP_SENT_MESSAGE


def verify_password_reset_otp(
    db: sqlite3.Connection,
    *,
    email: str,
    otp_code: str,
    ip_address: str,
) -> tuple[bool, int, int, dict]:
    """Verify a 6-digit OTP atomically, enforcing expiration, attempt caps, and single-use."""
    _ensure_reset_tables(db)
    ts = current_timestamp()
    cfg = _limits()

    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")

    allowed, retry_after = _check_rate_limit(
        db,
        email_scope="otp_verify_email",
        ip_scope="otp_verify_ip",
        email=email,
        ip_address=ip_address,
        email_max=cfg["verify_email_max"],
        ip_max=cfg["verify_ip_max"],
        window_seconds=cfg["rate_window"],
        now=ts,
    )
    if not allowed:
        db.commit()
        return (
            False,
            429,
            retry_after,
            {"error": "Too many incorrect OTP attempts. Please try again later."},
        )

    cleaned_otp = (otp_code or "").strip()
    if not OTP_CODE_PATTERN.fullmatch(cleaned_otp):
        _record_rate_event(db, scope="otp_verify_email", identifier=email, now=ts)
        _record_rate_event(db, scope="otp_verify_ip", identifier=ip_address, now=ts)
        db.commit()
        return False, 400, 0, {"error": "Please enter a valid 6-digit OTP."}

    row = db.execute(
        """
        SELECT * FROM password_reset_otps
        WHERE email = ? AND invalidated = 0 AND is_used = 0 AND is_verified = 0
        ORDER BY id DESC
        LIMIT 1
        """,
        (email,),
    ).fetchone()

    if not row or float(row["expires_at"]) <= ts:
        if row and float(row["expires_at"]) <= ts:
            db.execute("UPDATE password_reset_otps SET invalidated = 1 WHERE id = ?", (row["id"],))
        _record_rate_event(db, scope="otp_verify_email", identifier=email, now=ts)
        _record_rate_event(db, scope="otp_verify_ip", identifier=ip_address, now=ts)
        ActivityLogModel.record(
            db,
            entity_type="auth",
            entity_id=None,
            actor_id=None,
            actor_name="Security Monitor",
            action="password_reset_otp_failed",
            details=f"Invalid or expired OTP submission for {mask_identifier(email)} from IP {ip_address}.",
            commit=False,
        )
        db.commit()
        return False, 400, 0, {"error": "Invalid or expired OTP."}

    if int(row["attempts"]) >= int(row["max_attempts"]):
        db.execute("UPDATE password_reset_otps SET invalidated = 1 WHERE id = ?", (row["id"],))
        _record_rate_event(db, scope="otp_verify_email", identifier=email, now=ts)
        _record_rate_event(db, scope="otp_verify_ip", identifier=ip_address, now=ts)
        db.commit()
        return (
            False,
            429,
            cfg["rate_window"],
            {"error": "Maximum OTP verification attempts exceeded. Please request a new OTP."},
        )

    expected_hash = _hash_value("otp", email, cleaned_otp)
    if not hmac.compare_digest(expected_hash, row["otp_hash"]):
        new_attempts = int(row["attempts"]) + 1
        should_invalidate = 1 if new_attempts >= int(row["max_attempts"]) else 0
        db.execute(
            "UPDATE password_reset_otps SET attempts = ?, invalidated = ? WHERE id = ?",
            (new_attempts, should_invalidate, row["id"]),
        )
        _record_rate_event(db, scope="otp_verify_email", identifier=email, now=ts)
        _record_rate_event(db, scope="otp_verify_ip", identifier=ip_address, now=ts)
        ActivityLogModel.record(
            db,
            entity_type="auth",
            entity_id=None,
            actor_id=None,
            actor_name="Security Monitor",
            action="password_reset_otp_failed",
            details=(
                f"Incorrect OTP attempt ({new_attempts}/{row['max_attempts']}) "
                f"for {mask_identifier(email)} from IP {ip_address}."
            ),
            commit=False,
        )
        db.commit()
        if should_invalidate:
            return (
                False,
                429,
                cfg["rate_window"],
                {"error": "Maximum OTP verification attempts exceeded. Please request a new OTP."},
            )
        return False, 400, 0, {"error": "Invalid or expired OTP."}

    raw_reset_token = secrets.token_urlsafe(32)
    token_hash = _hash_value("reset_token", email, raw_reset_token)
    db.execute(
        """
        UPDATE password_reset_otps
        SET is_verified = 1,
            reset_token_hash = ?,
            reset_token_expires_at = ?
        WHERE id = ?
        """,
        (token_hash, ts + cfg["reset_token_ttl"], row["id"]),
    )
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=None,
        actor_id=None,
        actor_name="Security Monitor",
        action="password_reset_otp_verified",
        details=f"Verified password reset OTP for {mask_identifier(email)} from IP {ip_address}.",
        commit=False,
    )
    db.commit()
    return True, 200, 0, {"message": "OTP verified successfully.", "reset_token": raw_reset_token}


def complete_password_reset(
    db: sqlite3.Connection,
    *,
    email: str,
    reset_token: str,
    new_password: str,
    confirm_password: str,
    ip_address: str,
) -> tuple[bool, int, dict]:
    """Validate reset_token & password policy, update password hash, invalidate OTPs & sessions."""
    _ensure_reset_tables(db)
    ts = current_timestamp()

    if not reset_token or not isinstance(reset_token, str):
        return False, 400, {"error": "Reset verification token is required."}
    if not isinstance(new_password, str) or not isinstance(confirm_password, str):
        return False, 400, {"error": "New password and confirmation are required."}
    if new_password != confirm_password:
        return False, 400, {"error": "Passwords do not match."}

    strength_error = validate_password_strength(new_password)
    if strength_error:
        return False, 400, {"error": strength_error}

    if not db.in_transaction:
        db.execute("BEGIN IMMEDIATE")

    row = db.execute(
        """
        SELECT * FROM password_reset_otps
        WHERE email = ? AND is_verified = 1 AND is_used = 0 AND invalidated = 0
        ORDER BY id DESC
        LIMIT 1
        """,
        (email,),
    ).fetchone()

    if not row or not row["reset_token_hash"] or float(row["reset_token_expires_at"] or 0) <= ts:
        if row:
            db.execute("UPDATE password_reset_otps SET invalidated = 1 WHERE id = ?", (row["id"],))
            db.commit()
        return False, 400, {"error": "Invalid or expired reset session. Please request a new OTP."}

    expected_token_hash = _hash_value("reset_token", email, reset_token.strip())
    if not hmac.compare_digest(expected_token_hash, row["reset_token_hash"]):
        db.commit()
        return False, 400, {"error": "Invalid or expired reset session. Please request a new OTP."}

    user = db.execute(
        "SELECT id, name, role, is_active FROM users WHERE id = ? AND email = ? AND is_active = 1",
        (row["user_id"], email),
    ).fetchone()
    if not user:
        db.execute("UPDATE password_reset_otps SET invalidated = 1 WHERE id = ?", (row["id"],))
        db.commit()
        return False, 400, {"error": "Unable to complete password reset."}

    db.execute(
        """
        UPDATE users
        SET password_hash = ?,
            token_version = COALESCE(token_version, 1) + 1
        WHERE id = ?
        """,
        (generate_password_hash(new_password), user["id"]),
    )
    db.execute(
        """
        UPDATE password_reset_otps
        SET is_used = 1,
            invalidated = 1,
            used_at = COALESCE(used_at, ?)
        WHERE user_id = ? OR email = ?
        """,
        (ts, user["id"], email),
    )
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=user["id"],
        actor_id=user["id"],
        actor_name=user["name"],
        action="password_reset_completed",
        details=f"Password reset completed and active sessions invalidated from IP {ip_address}.",
        commit=False,
    )
    db.commit()
    return True, 200, {"message": "Password Reset Successful. Redirecting to login..."}
