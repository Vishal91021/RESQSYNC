import uuid
from datetime import datetime, timedelta, timezone
from functools import wraps
import jwt
from flask import current_app, g, request, jsonify
from src.db.connection import get_db


def _ensure_revoked_tokens_table(db) -> None:
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS revoked_tokens (
            jti TEXT PRIMARY KEY,
            expires_at INTEGER NOT NULL DEFAULT 0
        )
        """
    )


def revoke_token(token: str | None) -> None:
    """Persist a JWT ID (jti) in the revocation table until its expiry."""
    if not token:
        return
    try:
        payload = jwt.decode(
            token,
            current_app.config["SECRET_KEY"],
            algorithms=["HS256"],
            options={"verify_exp": False},
        )
        jti = payload.get("jti")
        if not jti:
            return
        exp = int(payload.get("exp") or 0)
        db = get_db()
        _ensure_revoked_tokens_table(db)
        now_ts = int(datetime.now(timezone.utc).timestamp())
        db.execute("DELETE FROM revoked_tokens WHERE expires_at > 0 AND expires_at < ?", (now_ts,))
        db.execute(
            "INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)",
            (str(jti), exp),
        )
        db.commit()
    except (jwt.PyJWTError, ValueError, TypeError):
        return


def create_access_token(user_row) -> str:
    """Create a signed HS256 JWT for an authenticated user."""
    now = datetime.now(timezone.utc)
    exp = now + timedelta(hours=current_app.config["JWT_EXPIRATION_HOURS"])
    token_version = int(user_row["token_version"]) if "token_version" in user_row.keys() else 1
    payload = {
        "sub": str(user_row["id"]),
        "jti": uuid.uuid4().hex,
        "tv": token_version,
        "email": user_row["email"],
        "name": user_row["name"],
        "role": user_row["role"],
        "iat": now,
        "exp": exp,
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return None


def _extract_bearer_token() -> str | None:
    return extract_bearer_token()


def load_current_user():
    """Populate g.current_user from Bearer token if valid; otherwise set to None."""
    g.current_user = None
    token = _extract_bearer_token()
    if not token:
        return None
    try:
        payload = jwt.decode(
            token,
            current_app.config["SECRET_KEY"],
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
        user_id = int(payload["sub"])
        jti = payload.get("jti")
    except (jwt.PyJWTError, KeyError, ValueError):
        return None

    db = get_db()
    if jti:
        _ensure_revoked_tokens_table(db)
        if db.execute("SELECT 1 FROM revoked_tokens WHERE jti = ?", (str(jti),)).fetchone():
            return None

    user = db.execute(
        "SELECT id, name, email, role, organization_id, is_active, token_version, created_at FROM users WHERE id = ? AND is_active = 1",
        (user_id,),
    ).fetchone()
    if user and payload.get("tv") is not None:
        try:
            if int(payload["tv"]) != int(user["token_version"]):
                return None
        except (TypeError, ValueError):
            return None
    g.current_user = dict(user) if user else None
    return g.current_user


def auth_required(fn):
    """Require a valid JWT bearer token on the route."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = load_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        return fn(*args, **kwargs)
    return wrapper


def role_required(*allowed_roles: str):
    """Require an authenticated user whose role is in allowed_roles."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = load_current_user()
            if not user:
                return jsonify({"error": "Authentication required"}), 401
            if user["role"] not in allowed_roles:
                return jsonify({
                    "error": f"Insufficient permissions. Required role: {', '.join(allowed_roles)}"
                }), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator
