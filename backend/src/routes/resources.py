from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.services.event_bus import event_bus
from src.services.matching_service import (
    DEFAULT_RESOURCE_LAT,
    DEFAULT_RESOURCE_LNG,
    match_resources_for_incident,
)
from src.utils.validators import (
    clean_str,
    get_json_object,
    validate_finite_float,
    validate_non_negative_int,
    validate_positive_int,
)

resources_bp = Blueprint("resources", __name__, url_prefix="/api/resources")

CANONICAL_AVAILABILITY = {
    "available": "Available",
    "assigned": "Assigned",
    "unavailable": "Unavailable",
}


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _normalize_availability(raw) -> str | None:
    if not isinstance(raw, str):
        return None
    return CANONICAL_AVAILABILITY.get(raw.strip().lower())


def _check_mutation_role(user: dict | None):
    if user and user.get("role") in ("citizen", "Viewer"):
        return jsonify({"error": "Insufficient permissions for resource modification"}), 403
    return None


@resources_bp.get("")
def list_resources():
    availability = request.args.get("availability")
    resource_type = request.args.get("resource_type")
    search = (request.args.get("q") or "").strip().lower()

    clauses = []
    params = []

    if availability and availability.lower() != "all":
        norm_avail = _normalize_availability(availability)
        if norm_avail:
            clauses.append("availability = ?")
            params.append(norm_avail)

    if resource_type and resource_type.lower() != "all":
        clauses.append("LOWER(resource_type) = LOWER(?)")
        params.append(resource_type.strip())

    if search:
        clauses.append(
            "("
            "LOWER(name) LIKE ? OR "
            "LOWER(resource_type) LIKE ? OR "
            "LOWER(location) LIKE ? OR "
            "LOWER(organization) LIKE ?"
            ")"
        )
        pattern = f"%{search}%"
        params.extend([pattern, pattern, pattern, pattern])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
        SELECT *
        FROM resources
        {where_sql}
        ORDER BY
            CASE availability
                WHEN 'Available' THEN 0
                WHEN 'Assigned' THEN 1
                ELSE 2
            END ASC,
            updated_at DESC,
            id DESC
    """
    rows = get_db().execute(sql, params).fetchall()
    return jsonify({"resources": [dict(r) for r in rows]})


@resources_bp.post("")
def create_resource():
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    data = get_json_object()
    name = clean_str(data.get("name"), "name")
    resource_type = clean_str(data.get("resource_type"), "resource_type")
    location = clean_str(data.get("location"), "location")
    organization = clean_str(data.get("organization"), "organization")
    availability = _normalize_availability(data.get("availability") or "Available")

    quantity = validate_non_negative_int(data.get("quantity", 0), "quantity")
    latitude = validate_finite_float(
        DEFAULT_RESOURCE_LAT if data.get("latitude") in ("", None) else data.get("latitude"),
        "latitude",
        -90.0,
        90.0,
    )
    longitude = validate_finite_float(
        DEFAULT_RESOURCE_LNG if data.get("longitude") in ("", None) else data.get("longitude"),
        "longitude",
        -180.0,
        180.0,
    )

    if not resource_type:
        return jsonify({"error": "Resource type is required"}), 400
    if not name:
        name = resource_type
    if quantity < 0:
        return jsonify({"error": "Quantity cannot be negative"}), 400
    if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
        return jsonify({"error": "Coordinates out of valid range"}), 400
    if not location:
        return jsonify({"error": "Location is required"}), 400
    if not organization:
        return jsonify({"error": "Organization is required"}), 400
    if not availability:
        return jsonify({
            "error": "Invalid availability. Must be Available, Assigned, or Unavailable"
        }), 400

    now = _now_utc()
    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO resources (
            name, resource_type, quantity, location, latitude, longitude, organization, availability, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (name, resource_type, quantity, location, latitude, longitude, organization, availability, now, now),
    )
    db.commit()

    created = db.execute("SELECT * FROM resources WHERE id = ?", (cursor.lastrowid,)).fetchone()
    payload = dict(created)
    event_bus.publish("resource.updated", payload)
    return jsonify({"resource": payload}), 201


@resources_bp.route("/<int:resource_id>", methods=["PUT", "PATCH"])
def update_resource(resource_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    existing = db.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone()
    if not existing:
        return jsonify({"error": "Resource not found"}), 404

    data = get_json_object()
    updates = []
    params = []

    if "name" in data:
        new_name = clean_str(data["name"], "name")
        if not new_name:
            return jsonify({"error": "Resource name cannot be empty"}), 400
        updates.append("name = ?")
        params.append(new_name)

    if "resource_type" in data:
        new_type = clean_str(data["resource_type"], "resource_type")
        if not new_type:
            return jsonify({"error": "Resource type cannot be empty"}), 400
        updates.append("resource_type = ?")
        params.append(new_type)

    if "quantity" in data:
        qty = validate_non_negative_int(data["quantity"], "quantity")
        updates.append("quantity = ?")
        params.append(qty)

    if "location" in data:
        new_loc = clean_str(data["location"], "location")
        if not new_loc:
            return jsonify({"error": "Location cannot be empty"}), 400
        updates.append("location = ?")
        params.append(new_loc)

    if "organization" in data:
        new_org = clean_str(data["organization"], "organization")
        if not new_org:
            return jsonify({"error": "Organization cannot be empty"}), 400
        updates.append("organization = ?")
        params.append(new_org)

    if "availability" in data:
        norm_avail = _normalize_availability(data["availability"])
        if not norm_avail:
            return jsonify({
                "error": "Invalid availability. Must be Available, Assigned, or Unavailable"
            }), 400
        updates.append("availability = ?")
        params.append(norm_avail)

    if "latitude" in data and "longitude" in data:
        lat = validate_finite_float(data["latitude"], "latitude", -90.0, 90.0)
        lng = validate_finite_float(data["longitude"], "longitude", -180.0, 180.0)
        updates.extend(["latitude = ?", "longitude = ?"])
        params.extend([lat, lng])

    if not updates:
        return jsonify({"error": "No valid update fields provided"}), 400

    updates.append("updated_at = ?")
    params.append(_now_utc())
    params.append(resource_id)

    db.execute(f"UPDATE resources SET {', '.join(updates)} WHERE id = ?", params)
    db.commit()

    updated = db.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone()
    payload = dict(updated)
    event_bus.publish("resource.updated", payload)
    return jsonify({"resource": payload})


@resources_bp.delete("/<int:resource_id>")
def delete_resource(resource_id: int):
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    db = get_db()
    existing = db.execute("SELECT id FROM resources WHERE id = ?", (resource_id,)).fetchone()
    if not existing:
        return jsonify({"error": "Resource not found"}), 404

    db.execute("DELETE FROM resources WHERE id = ?", (resource_id,))
    db.commit()
    event_bus.publish("resource.deleted", {"id": resource_id})
    return jsonify({"deleted_id": resource_id, "message": "Resource deleted successfully"})


@resources_bp.get("/match")
def match_resources_endpoint():
    """Advisory read-only endpoint returning ranked resource suggestions for an incident."""
    incident_id_raw = request.args.get("incident_id")
    req_qty_raw = request.args.get("required_quantity", "1")

    try:
        incident_id = int(incident_id_raw)
        required_quantity = int(req_qty_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid integer incident_id and required_quantity are required"}), 400

    if required_quantity < 1:
        return jsonify({"error": "required_quantity must be at least 1"}), 400

    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    result = match_resources_for_incident(db, incident, required_quantity=required_quantity)
    return jsonify(result)


VALID_DECISION_TYPES = (
    "reallocated",
    "marked_unavailable",
    "selected",
    "no_match_acknowledged",
    "deferred",
)


@resources_bp.get("/decisions")
def list_decisions():
    incident_id = request.args.get("incident_id")
    db = get_db()
    if incident_id:
        try:
            inc_id = int(incident_id)
        except ValueError:
            return jsonify({"error": "Invalid incident_id"}), 400
        rows = db.execute(
            """
            SELECT d.*, i.title AS incident_title
            FROM coordinator_decisions d
            JOIN incidents i ON i.id = d.incident_id
            WHERE d.incident_id = ?
            ORDER BY d.created_at DESC, d.id DESC
            """,
            (inc_id,),
        ).fetchall()
    else:
        rows = db.execute(
            """
            SELECT d.*, i.title AS incident_title
            FROM coordinator_decisions d
            JOIN incidents i ON i.id = d.incident_id
            ORDER BY d.created_at DESC, d.id DESC
            LIMIT 30
            """
        ).fetchall()
    return jsonify({"decisions": [dict(r) for r in rows]})


@resources_bp.post("/decisions")
def record_coordinator_decision():
    """
    Record a human coordinator decision (e.g. marking a resource unavailable or selecting an
    advisory suggestion) and immediately recalculate advisory recommendations.
    Never dispatches emergency teams autonomously.
    """
    user = load_current_user()
    role_err = _check_mutation_role(user)
    if role_err:
        return role_err

    data = get_json_object()
    incident_id = validate_positive_int(data.get("incident_id"), "incident_id")
    required_quantity = validate_positive_int(data.get("required_quantity", 1), "required_quantity")

    decision_type = clean_str(data.get("decision_type"), "decision_type").lower()
    if decision_type not in VALID_DECISION_TYPES:
        return jsonify({
            "error": f"Invalid decision_type. Must be one of: {', '.join(VALID_DECISION_TYPES)}"
        }), 400

    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    resource_id = data.get("resource_id")
    resource_row = None
    resource_name = clean_str(data.get("resource_name"), "resource_name")
    if resource_id is not None:
        resource_id = validate_positive_int(resource_id, "resource_id")
        resource_row = db.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone()
        if not resource_row:
            return jsonify({"error": "Resource not found"}), 404
        resource_name = resource_row["name"]

    now = _now_utc()
    new_availability = data.get("new_availability")
    if decision_type == "marked_unavailable" and not new_availability:
        new_availability = "Unavailable"

    updated_resource = None
    if new_availability is not None:
        if resource_row is None:
            return jsonify({"error": "resource_id is required when updating resource availability"}), 400
        norm_avail = _normalize_availability(new_availability)
        if not norm_avail:
            return jsonify({"error": "Invalid new_availability value"}), 400
        db.execute(
            "UPDATE resources SET availability = ?, updated_at = ? WHERE id = ?",
            (norm_avail, now, resource_row["id"]),
        )
        updated_resource = dict(
            db.execute("SELECT * FROM resources WHERE id = ?", (resource_row["id"],)).fetchone()
        )

    # Recalculate matching after any resource availability change
    recalculated = match_resources_for_incident(db, incident, required_quantity=required_quantity)
    top_rec = (
        recalculated["recommendations"][0]["resource"]["name"]
        if recalculated["recommendations"]
        else "No Match Available"
    )

    actor_name = clean_str(data.get("actor_name"), "actor_name") or (
        user["name"] if user else "Coordinator"
    )
    notes = clean_str(data.get("notes"), "notes")
    if not notes:
        if decision_type == "marked_unavailable":
            notes = f"Marked {resource_name} Unavailable; recalculated next match: {top_rec}."
        elif decision_type == "selected":
            notes = f"Coordinator recorded advisory selection of {resource_name}."
        elif decision_type == "no_match_acknowledged":
            notes = "Coordinator acknowledged No Match Available."
        else:
            notes = f"Coordinator logged decision ({decision_type})."

    cursor = db.execute(
        """
        INSERT INTO coordinator_decisions (
            incident_id, resource_id, resource_name, decision_type,
            actor_name, notes, recalculated_top_resource, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            incident_id,
            resource_row["id"] if resource_row else None,
            resource_name,
            decision_type,
            actor_name,
            notes,
            top_rec,
            now,
        ),
    )

    db.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, 'coordinator_decision', ?, ?)
        """,
        (incident_id, user["id"] if user else None, actor_name, notes, now),
    )
    db.commit()

    decision_row = db.execute(
        """
        SELECT d.*, i.title AS incident_title
        FROM coordinator_decisions d
        JOIN incidents i ON i.id = d.incident_id
        WHERE d.id = ?
        """,
        (cursor.lastrowid,),
    ).fetchone()
    decision_payload = dict(decision_row)

    if updated_resource:
        event_bus.publish("resource.updated", updated_resource)
    event_bus.publish("decision.recorded", decision_payload)

    return jsonify({
        "decision": decision_payload,
        "matching": recalculated,
    }), 201
