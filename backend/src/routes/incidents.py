from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.services.dispatch_service import get_recommended_units
from src.services.event_bus import event_bus
from src.utils.validators import clean_str, get_json_object, now_utc, validate_finite_float

incidents_bp = Blueprint("incidents", __name__, url_prefix="/api/incidents")

CANONICAL_CATEGORIES = {
    "fire": "Fire",
    "flood": "Flood",
    "earthquake": "Earthquake",
    "building collapse": "Building Collapse",
    "building_collapse": "Building Collapse",
    "accident": "Accident",
    "medical": "medical",
    "rescue": "rescue",
    "hazmat": "hazmat",
    "infrastructure": "infrastructure",
}

CANONICAL_PRIORITIES = {
    "critical": ("Critical", "critical"),
    "high": ("High", "high"),
    "medium": ("Medium", "medium"),
    "low": ("Low", "low"),
}

CANONICAL_VERIFICATION = {
    "new": "New",
    "under review": "Under Review",
    "under_review": "Under Review",
    "verified": "Verified",
    "duplicate": "Duplicate",
}

VALID_STATUSES = ("reported", "triaged", "dispatched", "on_scene", "resolved")
DEFAULT_LATITUDE = 12.9716
DEFAULT_LONGITUDE = 77.5946


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _normalize_category(raw) -> str | None:
    if not isinstance(raw, str):
        return None
    return CANONICAL_CATEGORIES.get(raw.strip().lower())


def _normalize_priority(raw) -> tuple[str, str] | None:
    if not isinstance(raw, str):
        return None
    return CANONICAL_PRIORITIES.get(raw.strip().lower())


def _normalize_verification(raw) -> str | None:
    if not isinstance(raw, str):
        return None
    return CANONICAL_VERIFICATION.get(raw.strip().lower())


def _serialize_incident(row, active_dispatches: int | None = None) -> dict:
    item = dict(row)
    item["location"] = item.get("address", "")
    if active_dispatches is not None:
        item["active_dispatch_count"] = active_dispatches
    return item


def _check_mutation_role(user: dict | None):
    """If an authenticated user is attached, block read-only roles from modifying incidents."""
    if user and user.get("role") in ("citizen", "Viewer"):
        return jsonify({"error": "Insufficient permissions for incident modification"}), 403
    return None


@incidents_bp.get("")
def list_incidents():
    status = request.args.get("status")
    severity = request.args.get("severity")
    priority = request.args.get("priority")
    verification_status = request.args.get("verification_status")
    category = request.args.get("category")
    search = (request.args.get("q") or "").strip().lower()

    clauses = []
    params = []

    if status and status != "all":
        if status == "active":
            clauses.append("i.status != 'resolved'")
        else:
            clauses.append("i.status = ?")
            params.append(status)

    prio_param = priority or severity
    if prio_param and prio_param.lower() != "all":
        norm_prio = _normalize_priority(prio_param)
        if norm_prio:
            clauses.append("i.severity = ?")
            params.append(norm_prio[1])

    if verification_status and verification_status.lower() != "all":
        norm_ver = _normalize_verification(verification_status)
        if norm_ver:
            clauses.append("i.verification_status = ?")
            params.append(norm_ver)

    if category and category.lower() != "all":
        norm_cat = _normalize_category(category)
        if norm_cat:
            clauses.append("LOWER(i.category) = LOWER(?)")
            params.append(norm_cat)

    if search:
        clauses.append(
            "("
            "LOWER(i.title) LIKE ? OR "
            "LOWER(i.address) LIKE ? OR "
            "LOWER(i.description) LIKE ? OR "
            "LOWER(i.reported_needs) LIKE ?"
            ")"
        )
        pattern = f"%{search}%"
        params.extend([pattern, pattern, pattern, pattern])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
        SELECT i.*,
               COUNT(CASE WHEN d.status != 'cleared' THEN 1 END) AS active_dispatch_count
        FROM incidents i
        LEFT JOIN dispatches d ON d.incident_id = i.id
        {where_sql}
        GROUP BY i.id
        ORDER BY
            CASE i.status WHEN 'resolved' THEN 1 ELSE 0 END ASC,
            CASE i.severity
                WHEN 'critical' THEN 0
                WHEN 'high' THEN 1
                WHEN 'medium' THEN 2
                ELSE 3
            END ASC,
            i.created_at DESC,
            i.id DESC
    """
    rows = get_db().execute(sql, params).fetchall()
    return jsonify({"incidents": [_serialize_incident(r) for r in rows]})


@incidents_bp.post("")
def create_incident():
    user = load_current_user()
    data = get_json_object()

    title = clean_str(data.get("title"), "title")
    description = clean_str(data.get("description"), "description")
    raw_loc = data["location"] if "location" in data else data.get("address")
    location = clean_str(raw_loc, "location")
    reported_needs = clean_str(data.get("reported_needs"), "reported_needs")
    caller_name = clean_str(data.get("caller_name"), "caller_name") or (
        user["name"] if user else "Operations Intake"
    )
    caller_phone = clean_str(data.get("caller_phone"), "caller_phone")

    category = _normalize_category(data.get("category") or "Fire")
    prio_pair = _normalize_priority(data.get("priority") or data.get("severity") or "Medium")
    verification_status = _normalize_verification(data.get("verification_status") or "New")

    raw_lat = data.get("latitude", DEFAULT_LATITUDE)
    raw_lng = data.get("longitude", DEFAULT_LONGITUDE)
    latitude = validate_finite_float(
        DEFAULT_LATITUDE if raw_lat in ("", None) else raw_lat, "latitude", -90.0, 90.0
    )
    longitude = validate_finite_float(
        DEFAULT_LONGITUDE if raw_lng in ("", None) else raw_lng, "longitude", -180.0, 180.0
    )

    if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
        return jsonify({"error": "Coordinates out of valid range"}), 400
    if not title:
        return jsonify({"error": "Incident title is required"}), 400
    if not category:
        return jsonify({
            "error": "Invalid category. Supported: Fire, Flood, Earthquake, Building Collapse, Accident"
        }), 400
    if not prio_pair:
        return jsonify({"error": "Invalid priority. Must be Critical, High, Medium, or Low"}), 400
    if not verification_status:
        return jsonify({
            "error": "Invalid verification_status. Must be New, Under Review, Verified, or Duplicate"
        }), 400

    priority_label, severity_slug = prio_pair
    now = _now_utc()
    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO incidents (
            title, description, category, severity, priority, verification_status, reported_needs,
            status, latitude, longitude, address, caller_name, caller_phone,
            reported_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'reported', ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            title,
            description,
            category,
            severity_slug,
            priority_label,
            verification_status,
            reported_needs,
            latitude,
            longitude,
            location,
            caller_name,
            caller_phone,
            user["id"] if user else None,
            now,
            now,
        ),
    )
    incident_id = cursor.lastrowid

    db.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, 'incident_reported', ?, ?)
        """,
        (
            incident_id,
            user["id"] if user else None,
            caller_name,
            f"Reported {priority_label} {category} incident ({verification_status}).",
            now,
        ),
    )
    db.commit()

    created = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    payload = _serialize_incident(created, 0)
    event_bus.publish("incident.created", payload)
    return jsonify({"incident": payload}), 201


@incidents_bp.get("/<int:incident_id>")
def get_incident(incident_id: int):
    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    dispatches = db.execute(
        """
        SELECT d.*, u.callsign, u.unit_type, u.status AS unit_status,
               u.latitude AS unit_latitude, u.longitude AS unit_longitude
        FROM dispatches d
        JOIN responder_units u ON u.id = d.unit_id
        WHERE d.incident_id = ?
        ORDER BY d.assigned_at DESC
        """,
        (incident_id,),
    ).fetchall()

    logs = db.execute(
        """
        SELECT * FROM incident_logs
        WHERE incident_id = ?
        ORDER BY created_at DESC, id DESC
        """,
        (incident_id,),
    ).fetchall()

    return jsonify({
        "incident": _serialize_incident(incident),
        "dispatches": [dict(d) for d in dispatches],
        "logs": [dict(l) for l in logs],
    })


@incidents_bp.route("/<int:incident_id>", methods=["PATCH", "PUT"])
def update_incident(incident_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    data = get_json_object()
    updates = []
    params = []
    log_notes = []

    if "title" in data:
        new_title = clean_str(data["title"], "title")
        if not new_title:
            return jsonify({"error": "Incident title cannot be empty"}), 400
        if new_title != incident["title"]:
            updates.append("title = ?")
            params.append(new_title)
            log_notes.append(f"Title updated to '{new_title}'.")

    if "category" in data:
        norm_cat = _normalize_category(data["category"])
        if not norm_cat:
            return jsonify({"error": "Invalid category"}), 400
        if norm_cat != incident["category"]:
            updates.append("category = ?")
            params.append(norm_cat)
            log_notes.append(f"Category changed to {norm_cat}.")

    if "location" in data or "address" in data:
        raw_loc = data["location"] if "location" in data else data.get("address")
        new_loc = clean_str(raw_loc, "location")
        if new_loc != incident["address"]:
            updates.append("address = ?")
            params.append(new_loc)
            log_notes.append("Location updated.")

    if "description" in data:
        new_desc = clean_str(data["description"], "description")
        if new_desc != incident["description"]:
            updates.append("description = ?")
            params.append(new_desc)

    if "reported_needs" in data:
        new_needs = clean_str(data["reported_needs"], "reported_needs")
        if new_needs != incident["reported_needs"]:
            updates.append("reported_needs = ?")
            params.append(new_needs)
            log_notes.append("Reported needs updated.")

    if "priority" in data or "severity" in data:
        prio_pair = _normalize_priority(data.get("priority") or data.get("severity"))
        if not prio_pair:
            return jsonify({"error": "Invalid priority/severity value"}), 400
        priority_label, severity_slug = prio_pair
        if severity_slug != incident["severity"] or priority_label != incident["priority"]:
            updates.extend(["priority = ?", "severity = ?"])
            params.extend([priority_label, severity_slug])
            log_notes.append(f"Priority set to {priority_label}.")

    if "verification_status" in data:
        norm_ver = _normalize_verification(data["verification_status"])
        if not norm_ver:
            return jsonify({
                "error": "Invalid verification_status. Must be New, Under Review, Verified, or Duplicate"
            }), 400
        if norm_ver != incident["verification_status"]:
            updates.append("verification_status = ?")
            params.append(norm_ver)
            log_notes.append(f"Verification changed to {norm_ver}.")

    if "latitude" in data and "longitude" in data:
        lat = validate_finite_float(data["latitude"], "latitude", -90.0, 90.0)
        lng = validate_finite_float(data["longitude"], "longitude", -180.0, 180.0)
        updates.extend(["latitude = ?", "longitude = ?"])
        params.extend([lat, lng])

    if "status" in data:
        new_status = clean_str(data["status"], "status").lower()
        if new_status not in VALID_STATUSES:
            return jsonify({"error": f"Invalid status. Must be one of: {', '.join(VALID_STATUSES)}"}), 400
        if new_status != incident["status"]:
            updates.append("status = ?")
            params.append(new_status)
            log_notes.append(f"Status changed from {incident['status']} to {new_status}.")
            if new_status == "resolved":
                updates.append("resolved_at = ?")
                params.append(now_utc())
            elif incident["status"] == "resolved":
                updates.append("resolved_at = NULL")

    custom_note = clean_str(data.get("note"), "note")
    if not updates and not custom_note:
        return jsonify({"error": "No valid update fields provided"}), 400

    now = _now_utc()
    if updates:
        updates.append("updated_at = ?")
        params.append(now)
        params.append(incident_id)
        db.execute(f"UPDATE incidents SET {', '.join(updates)} WHERE id = ?", params)

    if clean_str(data.get("status"), "status").lower() == "resolved":
        active_dispatches = db.execute(
            "SELECT id, unit_id FROM dispatches WHERE incident_id = ? AND status != 'cleared'",
            (incident_id,),
        ).fetchall()
        for disp in active_dispatches:
            db.execute(
                "UPDATE dispatches SET status = 'cleared', cleared_at = ? WHERE id = ?",
                (now, disp["id"]),
            )
            other_active = db.execute(
                "SELECT COUNT(*) FROM dispatches WHERE unit_id = ? AND id != ? AND status != 'cleared'",
                (disp["unit_id"], disp["id"]),
            ).fetchone()[0]
            if other_active == 0:
                db.execute(
                    "UPDATE responder_units SET status = 'available', updated_at = ? WHERE id = ?",
                    (now, disp["unit_id"]),
                )

    note_text = " ".join(log_notes + ([custom_note] if custom_note else [])).strip()
    if note_text:
        db.execute(
            """
            INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
            VALUES (?, ?, ?, 'incident_updated', ?, ?)
            """,
            (
                incident_id,
                user["id"] if user else None,
                user["name"] if user else "Incident Management Desk",
                note_text,
                now,
            ),
        )

    db.commit()
    updated = db.execute(
        """
        SELECT i.*,
               COUNT(CASE WHEN d.status != 'cleared' THEN 1 END) AS active_dispatch_count
        FROM incidents i
        LEFT JOIN dispatches d ON d.incident_id = i.id
        WHERE i.id = ?
        GROUP BY i.id
        """,
        (incident_id,),
    ).fetchone()
    payload = _serialize_incident(updated)
    event_bus.publish("incident.updated", payload)
    if clean_str(data.get("status"), "status").lower() == "resolved":
        event_bus.publish("unit.updated", {"incident_id": incident_id})
    return jsonify({"incident": payload})


@incidents_bp.delete("/<int:incident_id>")
def delete_incident(incident_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    now = _now_utc()
    active_dispatches = db.execute(
        "SELECT id, unit_id FROM dispatches WHERE incident_id = ? AND status != 'cleared'",
        (incident_id,),
    ).fetchall()

    db.execute("DELETE FROM incidents WHERE id = ?", (incident_id,))

    # Release any units that were exclusively assigned to the deleted incident
    for disp in active_dispatches:
        other_active = db.execute(
            "SELECT COUNT(*) FROM dispatches WHERE unit_id = ? AND status != 'cleared'",
            (disp["unit_id"],),
        ).fetchone()[0]
        if other_active == 0:
            db.execute(
                "UPDATE responder_units SET status = 'available', updated_at = ? WHERE id = ?",
                (now, disp["unit_id"]),
            )

    db.commit()
    event_bus.publish("incident.deleted", {"id": incident_id})
    if active_dispatches:
        event_bus.publish("unit.updated", {"deleted_incident_id": incident_id})
    return jsonify({"deleted_id": incident_id, "message": "Incident deleted successfully"})


@incidents_bp.get("/<int:incident_id>/recommended-units")
def recommended_units(incident_id: int):
    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    units = get_recommended_units(db, incident)
    return jsonify({"incident_id": incident_id, "units": units})
