from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import role_required
from src.services.event_bus import event_bus
from src.utils.validators import (
    clean_str,
    get_json_object,
    now_utc,
    validate_finite_float,
    validate_positive_int,
)

units_bp = Blueprint("units", __name__, url_prefix="/api/units")

VALID_UNIT_TYPES = ("ambulance", "fire_engine", "rescue_squad", "police", "drone")
VALID_UNIT_STATUSES = ("available", "dispatched", "on_scene", "offline")


@units_bp.get("")
def list_units():
    status = request.args.get("status")
    unit_type = request.args.get("unit_type")

    clauses = []
    params = []
    if status and status != "all":
        clauses.append("u.status = ?")
        params.append(status)
    if unit_type and unit_type != "all":
        clauses.append("u.unit_type = ?")
        params.append(unit_type)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
        SELECT u.*,
               d.id AS active_dispatch_id,
               d.incident_id AS active_incident_id,
               i.title AS active_incident_title
        FROM responder_units u
        LEFT JOIN dispatches d ON d.unit_id = u.id AND d.status != 'cleared'
        LEFT JOIN incidents i ON i.id = d.incident_id
        {where_sql}
        ORDER BY
            CASE u.status
                WHEN 'available' THEN 0
                WHEN 'dispatched' THEN 1
                WHEN 'on_scene' THEN 2
                ELSE 3
            END ASC,
            u.callsign ASC
    """
    rows = get_db().execute(sql, params).fetchall()
    return jsonify({"units": [dict(r) for r in rows]})


@units_bp.post("")
@role_required("admin", "dispatcher", "Coordinator")
def create_unit():
    data = get_json_object()
    callsign = clean_str(data.get("callsign"), "callsign").upper()
    unit_type = clean_str(data.get("unit_type"), "unit_type").lower()
    status = (clean_str(data.get("status"), "status") or "available").lower()
    raw_cap = data.get("capacity", 4)
    capacity = validate_positive_int(4 if raw_cap is None else raw_cap, "capacity")

    if "latitude" not in data or "longitude" not in data:
        return jsonify({"error": "Valid latitude and longitude are required"}), 400
    latitude = validate_finite_float(data["latitude"], "latitude", -90.0, 90.0)
    longitude = validate_finite_float(data["longitude"], "longitude", -180.0, 180.0)

    if not callsign:
        return jsonify({"error": "Callsign is required"}), 400
    if unit_type not in VALID_UNIT_TYPES:
        return jsonify({"error": f"Invalid unit_type. Must be one of: {', '.join(VALID_UNIT_TYPES)}"}), 400
    if status not in VALID_UNIT_STATUSES:
        return jsonify({"error": f"Invalid status. Must be one of: {', '.join(VALID_UNIT_STATUSES)}"}), 400

    db = get_db()
    if db.execute("SELECT id FROM responder_units WHERE callsign = ?", (callsign,)).fetchone():
        return jsonify({"error": f"Callsign {callsign} already exists"}), 409

    now = now_utc()
    cursor = db.execute(
        """
        INSERT INTO responder_units (callsign, unit_type, status, latitude, longitude, capacity, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (callsign, unit_type, status, latitude, longitude, capacity, now),
    )
    db.commit()

    created = db.execute("SELECT * FROM responder_units WHERE id = ?", (cursor.lastrowid,)).fetchone()
    payload = dict(created)
    event_bus.publish("unit.updated", payload)
    return jsonify({"unit": payload}), 201


@units_bp.route("/<int:unit_id>", methods=["PUT", "PATCH"])
@role_required("admin", "dispatcher", "responder", "Coordinator", "Organization / Resource Manager")
def update_unit(unit_id: int):
    db = get_db()
    unit = db.execute("SELECT * FROM responder_units WHERE id = ?", (unit_id,)).fetchone()
    if not unit:
        return jsonify({"error": "Responder unit not found"}), 404

    data = get_json_object()
    updates = []
    params = []

    if "callsign" in data:
        new_callsign = clean_str(data["callsign"], "callsign").upper()
        if not new_callsign:
            return jsonify({"error": "Callsign cannot be empty"}), 400
        dup = db.execute(
            "SELECT id FROM responder_units WHERE callsign = ? AND id != ?",
            (new_callsign, unit_id),
        ).fetchone()
        if dup:
            return jsonify({"error": f"Callsign {new_callsign} already exists"}), 409
        updates.append("callsign = ?")
        params.append(new_callsign)

    if "unit_type" in data:
        new_type = clean_str(data["unit_type"], "unit_type").lower()
        if new_type not in VALID_UNIT_TYPES:
            return jsonify({"error": f"Invalid unit_type. Must be one of: {', '.join(VALID_UNIT_TYPES)}"}), 400
        updates.append("unit_type = ?")
        params.append(new_type)

    if "status" in data:
        new_status = clean_str(data["status"], "status").lower()
        if new_status not in VALID_UNIT_STATUSES:
            return jsonify({"error": f"Invalid status. Must be one of: {', '.join(VALID_UNIT_STATUSES)}"}), 400
        updates.append("status = ?")
        params.append(new_status)

    if "latitude" in data or "longitude" in data:
        lat = validate_finite_float(
            data.get("latitude", unit["latitude"]), "latitude", -90.0, 90.0
        )
        lon = validate_finite_float(
            data.get("longitude", unit["longitude"]), "longitude", -180.0, 180.0
        )
        updates.extend(["latitude = ?", "longitude = ?"])
        params.extend([lat, lon])

    if "capacity" in data:
        cap = validate_positive_int(data["capacity"], "capacity")
        updates.append("capacity = ?")
        params.append(cap)

    if not updates:
        return jsonify({"error": "No valid update fields provided"}), 400

    updates.append("updated_at = ?")
    params.append(now_utc())
    params.append(unit_id)

    db.execute(f"UPDATE responder_units SET {', '.join(updates)} WHERE id = ?", params)
    db.commit()

    updated = db.execute("SELECT * FROM responder_units WHERE id = ?", (unit_id,)).fetchone()
    payload = dict(updated)
    event_bus.publish("unit.updated", payload)
    return jsonify({"unit": payload})
