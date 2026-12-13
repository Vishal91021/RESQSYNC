from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.services.event_bus import event_bus
from src.utils.validators import clean_str, get_json_object, now_utc

teams_bp = Blueprint("teams", __name__, url_prefix="/api/teams")

CANONICAL_TEAM_STATUS = {
    "available": "Available",
    "assigned": "Assigned",
    "unavailable": "Unavailable",
}


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _normalize_status(raw) -> str | None:
    if not isinstance(raw, str):
        return None
    return CANONICAL_TEAM_STATUS.get(raw.strip().lower())


def _check_mutation_role(user: dict | None):
    if user and user.get("role") in ("citizen", "Viewer"):
        return jsonify({"error": "Insufficient permissions for rescue team modification"}), 403
    return None


@teams_bp.get("")
def list_teams():
    status = request.args.get("status")
    capability = request.args.get("capability")
    search = (request.args.get("q") or "").strip().lower()

    clauses = []
    params = []

    if status and status.lower() != "all":
        norm_status = _normalize_status(status)
        if norm_status:
            clauses.append("status = ?")
            params.append(norm_status)

    if capability and capability.lower() != "all":
        clauses.append("LOWER(capability) = LOWER(?)")
        params.append(capability.strip())

    if search:
        clauses.append(
            "("
            "LOWER(team_name) LIKE ? OR "
            "LOWER(organization) LIKE ? OR "
            "LOWER(capability) LIKE ? OR "
            "LOWER(current_location) LIKE ?"
            ")"
        )
        pattern = f"%{search}%"
        params.extend([pattern, pattern, pattern, pattern])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
        SELECT *
        FROM rescue_teams
        {where_sql}
        ORDER BY
            CASE status
                WHEN 'Available' THEN 0
                WHEN 'Assigned' THEN 1
                ELSE 2
            END ASC,
            updated_at DESC,
            id DESC
    """
    rows = get_db().execute(sql, params).fetchall()
    return jsonify({"teams": [dict(r) for r in rows]})


@teams_bp.post("")
def create_team():
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    data = get_json_object()
    team_name = clean_str(data.get("team_name"), "team_name")
    organization = clean_str(data.get("organization"), "organization")
    capability = clean_str(data.get("capability"), "capability")
    current_location = clean_str(data.get("current_location"), "current_location")
    status = _normalize_status(data.get("status") or "Available")

    if not team_name:
        return jsonify({"error": "Team name is required"}), 400
    if not organization:
        return jsonify({"error": "Organization is required"}), 400
    if not capability:
        return jsonify({"error": "Team capability is required"}), 400
    if not current_location:
        return jsonify({"error": "Current location is required"}), 400
    if not status:
        return jsonify({"error": "Invalid status. Must be Available, Assigned, or Unavailable"}), 400

    now = _now_utc()
    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO rescue_teams (
            team_name, organization, capability, current_location, status, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (team_name, organization, capability, current_location, status, now, now),
    )
    db.commit()

    created = db.execute("SELECT * FROM rescue_teams WHERE id = ?", (cursor.lastrowid,)).fetchone()
    payload = dict(created)
    event_bus.publish("team.updated", payload)
    return jsonify({"team": payload}), 201


@teams_bp.route("/<int:team_id>", methods=["PUT", "PATCH"])
def update_team(team_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    existing = db.execute("SELECT * FROM rescue_teams WHERE id = ?", (team_id,)).fetchone()
    if not existing:
        return jsonify({"error": "Rescue team not found"}), 404

    data = get_json_object()
    updates = []
    params = []

    if "team_name" in data:
        val = clean_str(data["team_name"], "team_name")
        if not val:
            return jsonify({"error": "Team name cannot be empty"}), 400
        updates.append("team_name = ?")
        params.append(val)

    if "organization" in data:
        val = clean_str(data["organization"], "organization")
        if not val:
            return jsonify({"error": "Organization cannot be empty"}), 400
        updates.append("organization = ?")
        params.append(val)

    if "capability" in data:
        val = clean_str(data["capability"], "capability")
        if not val:
            return jsonify({"error": "Team capability cannot be empty"}), 400
        updates.append("capability = ?")
        params.append(val)

    if "current_location" in data:
        val = clean_str(data["current_location"], "current_location")
        if not val:
            return jsonify({"error": "Current location cannot be empty"}), 400
        updates.append("current_location = ?")
        params.append(val)

    if "status" in data:
        norm_status = _normalize_status(data["status"])
        if not norm_status:
            return jsonify({"error": "Invalid status. Must be Available, Assigned, or Unavailable"}), 400
        updates.append("status = ?")
        params.append(norm_status)

    if not updates:
        return jsonify({"error": "No valid update fields provided"}), 400

    updates.append("updated_at = ?")
    params.append(_now_utc())
    params.append(team_id)

    db.execute(f"UPDATE rescue_teams SET {', '.join(updates)} WHERE id = ?", params)
    db.commit()

    updated = db.execute("SELECT * FROM rescue_teams WHERE id = ?", (team_id,)).fetchone()
    payload = dict(updated)
    event_bus.publish("team.updated", payload)
    return jsonify({"team": payload})


@teams_bp.delete("/<int:team_id>")
def delete_team(team_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    existing = db.execute("SELECT id FROM rescue_teams WHERE id = ?", (team_id,)).fetchone()
    if not existing:
        return jsonify({"error": "Rescue team not found"}), 404

    db.execute("DELETE FROM rescue_teams WHERE id = ?", (team_id,))
    db.commit()
    event_bus.publish("team.deleted", {"id": team_id})
    return jsonify({"deleted_id": team_id, "message": "Rescue team deleted successfully"})
