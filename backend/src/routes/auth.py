from flask import Blueprint, g, jsonify, make_response
from werkzeug.security import check_password_hash, generate_password_hash
from src.db.connection import get_db
from src.middleware.auth import (
    auth_required,
    create_access_token,
    extract_bearer_token,
    load_current_user,
    revoke_token,
)
from src.models.activity_log import ActivityLogModel
from src.services.login_rate_limiter import (
    LOCKOUT_ERROR_MESSAGE,
    check_login_allowed,
    get_client_ip,
    record_blocked_attempt,
    record_failed_attempt,
    reset_account_attempts,
)
from src.services.password_reset_service import (
    complete_password_reset,
    request_password_reset_otp,
    verify_password_reset_otp,
)
from src.utils.validators import clean_str, get_json_object, validate_email

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# Precomputed once so unknown-email login attempts perform comparable hash work.
_DUMMY_PASSWORD_HASH = generate_password_hash("resqsync-constant-time-pad")

SELF_REGISTER_ROLES = {
    "coordinator": "Coordinator",
    "organization / resource manager": "Organization / Resource Manager",
    "viewer": "Viewer",
    "citizen": "citizen",
}


@auth_bp.post("/register")
def register():
    data = get_json_object()
    name = clean_str(data.get("name"), "name")
    email = validate_email(data.get("email"))
    password = data.get("password")
    requested_role = clean_str(data.get("role"), "role")

    if not name or not isinstance(password, str) or len(password) < 6:
        return jsonify({"error": "Name, valid email, and password (min 6 chars) are required"}), 400

    db = get_db()
    existing = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        return jsonify({"error": "Email is already registered"}), 409

    # Allow standard UI roles while blocking privileged self-escalation (admin/dispatcher/responder)
    role = SELF_REGISTER_ROLES.get(requested_role.lower(), "citizen")
    cursor = db.execute(
        "INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)",
        (name, email, generate_password_hash(password), role),
    )
    user_id = cursor.lastrowid
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=user_id,
        actor_id=user_id,
        actor_name=name,
        action="user_registered",
        details=f"Registered account {email} ({role}).",
        commit=False,
    )
    db.commit()

    user = db.execute(
        "SELECT id, name, email, role, organization_id, is_active, created_at FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    token = create_access_token(user)
    return jsonify({"token": token, "user": dict(user)}), 201


@auth_bp.post("/login")
def login():
    data = get_json_object()
    email = clean_str(data.get("email"), "email").lower()
    password = data.get("password")

    if not email or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required"}), 400

    db = get_db()
    client_ip = get_client_ip()
    allowed, retry_after, block_reason = check_login_allowed(db, email=email, ip_address=client_ip)
    if not allowed:
        record_blocked_attempt(
            db,
            email=email,
            ip_address=client_ip,
            reason=block_reason or "rate_limit",
            retry_after=retry_after,
        )
        resp = make_response(jsonify({"error": LOCKOUT_ERROR_MESSAGE}), 429)
        resp.headers["Retry-After"] = str(retry_after)
        return resp

    user = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not user:
        check_password_hash(_DUMMY_PASSWORD_HASH, password)
        record_failed_attempt(db, email=email, ip_address=client_ip)
        return jsonify({"error": "Invalid email or password"}), 401
    if not check_password_hash(user["password_hash"], password):
        record_failed_attempt(db, email=email, ip_address=client_ip)
        return jsonify({"error": "Invalid email or password"}), 401
    if not user["is_active"]:
        return jsonify({"error": "Account is disabled"}), 403

    reset_account_attempts(db, email=email)
    token = create_access_token(user)
    ActivityLogModel.record(
        db,
        entity_type="auth",
        entity_id=user["id"],
        actor_id=user["id"],
        actor_name=user["name"],
        action="user_logged_in",
        details=f"Signed in as {user['role']}.",
    )
    user_data = {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "organization_id": user["organization_id"],
        "is_active": user["is_active"],
        "created_at": user["created_at"],
    }
    return jsonify({"token": token, "user": user_data})


@auth_bp.post("/logout")
def logout():
    user = load_current_user()
    revoke_token(extract_bearer_token())
    if user:
        ActivityLogModel.record(
            get_db(),
            entity_type="auth",
            entity_id=user["id"],
            actor_id=user["id"],
            actor_name=user["name"],
            action="user_logged_out",
            details=f"Signed out ({user['role']}).",
        )
    return jsonify({"message": "Logged out successfully"})


@auth_bp.get("/me")
@auth_required
def me():
    return jsonify({"user": g.current_user})


@auth_bp.post("/forgot-password")
def forgot_password():
    data = get_json_object()
    email = validate_email(data.get("email"))
    ok, status_code, retry_after, message = request_password_reset_otp(
        get_db(),
        email=email,
        ip_address=get_client_ip(),
        is_resend=False,
    )
    if not ok:
        resp = make_response(jsonify({"error": message}), status_code)
        if retry_after > 0:
            resp.headers["Retry-After"] = str(retry_after)
        return resp
    return jsonify({"message": message}), status_code


@auth_bp.post("/resend-reset-otp")
def resend_reset_otp():
    data = get_json_object()
    email = validate_email(data.get("email"))
    ok, status_code, retry_after, message = request_password_reset_otp(
        get_db(),
        email=email,
        ip_address=get_client_ip(),
        is_resend=True,
    )
    if not ok:
        resp = make_response(jsonify({"error": message}), status_code)
        if retry_after > 0:
            resp.headers["Retry-After"] = str(retry_after)
        return resp
    return jsonify({"message": message}), status_code


@auth_bp.post("/verify-reset-otp")
def verify_reset_otp():
    data = get_json_object()
    email = validate_email(data.get("email"))
    otp = clean_str(data.get("otp"), "otp")
    ok, status_code, retry_after, payload = verify_password_reset_otp(
        get_db(),
        email=email,
        otp_code=otp,
        ip_address=get_client_ip(),
    )
    if not ok:
        resp = make_response(jsonify(payload), status_code)
        if retry_after > 0:
            resp.headers["Retry-After"] = str(retry_after)
        return resp
    return jsonify(payload), status_code


@auth_bp.post("/reset-password")
def reset_password():
    data = get_json_object()
    email = validate_email(data.get("email"))
    reset_token = clean_str(data.get("reset_token"), "reset_token")
    new_password = data.get("new_password")
    confirm_password = data.get("confirm_password")
    _ok, status_code, payload = complete_password_reset(
        get_db(),
        email=email,
        reset_token=reset_token,
        new_password=new_password,
        confirm_password=confirm_password,
        ip_address=get_client_ip(),
    )
    return jsonify(payload), status_code
