from flask import Blueprint, jsonify
from src.db.connection import get_db
from src.middleware.auth import role_required
from src.services.event_bus import event_bus
from src.utils.validators import (
    clean_str,
    get_json_object,
    now_utc,
    validate_finite_float,
    validate_non_negative_int,
)

shelters_bp = Blueprint("shelters", __name__, url_prefix="/api/shelters")
VALID_SHELTER_STATUSES = ("open", "full", "closed")


@shelters_bp.get("")
def list_shelters():
    rows = get_db().execute(
        """
        SELECT * FROM shelters
        ORDER BY
            CASE status WHEN 'open' THEN 0 WHEN 'full' THEN 1 ELSE 2 END ASC,
            name ASC
        """
    ).fetchall()
    return jsonify({"shelters": [dict(r) for r in rows]})


@shelters_bp.post("")
@role_required("admin", "dispatcher", "Coordinator", "Organization / Resource Manager")
def create_shelter():
    data = get_json_object()
    name = clean_str(data.get("name"), "name")
    address = clean_str(data.get("address"), "address")
    resources_summary = clean_str(data.get("resources_summary"), "resources_summary")
    contact_phone = clean_str(data.get("contact_phone"), "contact_phone")
    status = (clean_str(data.get("status"), "status") or "open").lower()

    if "latitude" not in data or "longitude" not in data or "capacity_total" not in data:
        return jsonify({"error": "Valid coordinates and integer capacities are required"}), 400

    latitude = validate_finite_float(data["latitude"], "latitude", -90.0, 90.0)
    longitude = validate_finite_float(data["longitude"], "longitude", -180.0, 180.0)
    capacity_total = validate_non_negative_int(data["capacity_total"], "capacity_total")
    capacity_used = validate_non_negative_int(data.get("capacity_used", 0), "capacity_used")

    if not name:
        return jsonify({"error": "Shelter name is required"}), 400
    if status not in VALID_SHELTER_STATUSES:
        return jsonify({"error": "Invalid shelter status"}), 400
    if capacity_used > capacity_total:
        return jsonify({"error": "Occupied capacity cannot exceed total capacity"}), 400

    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO shelters (
            name, address, latitude, longitude,
            capacity_total, capacity_used, status, resources_summary, contact_phone, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            name,
            address,
            latitude,
            longitude,
            capacity_total,
            capacity_used,
            status,
            resources_summary,
            contact_phone,
            now_utc(),
        ),
    )
    db.commit()
    created = db.execute("SELECT * FROM shelters WHERE id = ?", (cursor.lastrowid,)).fetchone()
    payload = dict(created)
    event_bus.publish("shelter.updated", payload)
    return jsonify({"shelter": payload}), 201


@shelters_bp.route("/<int:shelter_id>", methods=["PUT", "PATCH"])
@role_required("admin", "dispatcher", "responder", "Coordinator", "Organization / Resource Manager")
def update_shelter(shelter_id: int):
    db = get_db()
    shelter = db.execute("SELECT * FROM shelters WHERE id = ?", (shelter_id,)).fetchone()
    if not shelter:
        return jsonify({"error": "Shelter not found"}), 404

    data = get_json_object()
    updates = []
    params = []

    cap_total = (
        validate_non_negative_int(data["capacity_total"], "capacity_total")
        if "capacity_total" in data
        else shelter["capacity_total"]
    )
    cap_used = (
        validate_non_negative_int(data["capacity_used"], "capacity_used")
        if "capacity_used" in data
        else shelter["capacity_used"]
    )

    if cap_used > cap_total:
        return jsonify({"error": "Occupied capacity cannot exceed total capacity"}), 400

    if "name" in data:
        new_name = clean_str(data["name"], "name")
        if not new_name:
            return jsonify({"error": "Shelter name cannot be empty"}), 400
        updates.append("name = ?")
        params.append(new_name)

    if "address" in data:
        updates.append("address = ?")
        params.append(clean_str(data["address"], "address"))

    if "contact_phone" in data:
        updates.append("contact_phone = ?")
        params.append(clean_str(data["contact_phone"], "contact_phone"))

    if "latitude" in data or "longitude" in data:
        lat = validate_finite_float(data.get("latitude", shelter["latitude"]), "latitude", -90.0, 90.0)
        lng = validate_finite_float(data.get("longitude", shelter["longitude"]), "longitude", -180.0, 180.0)
        updates.extend(["latitude = ?", "longitude = ?"])
        params.extend([lat, lng])

    if "capacity_total" in data:
        updates.append("capacity_total = ?")
        params.append(cap_total)

    if "capacity_used" in data:
        updates.append("capacity_used = ?")
        params.append(cap_used)

    if ("capacity_used" in data or "capacity_total" in data) and "status" not in data and shelter["status"] != "closed":
        auto_status = "full" if cap_used >= cap_total and cap_total > 0 else "open"
        updates.append("status = ?")
        params.append(auto_status)

    if "status" in data:
        new_status = clean_str(data["status"], "status").lower()
        if new_status not in VALID_SHELTER_STATUSES:
            return jsonify({"error": "Invalid shelter status"}), 400
        updates.append("status = ?")
        params.append(new_status)

    if "resources_summary" in data:
        updates.append("resources_summary = ?")
        params.append(clean_str(data["resources_summary"], "resources_summary"))

    if not updates:
        return jsonify({"error": "No valid update fields provided"}), 400

    updates.append("updated_at = ?")
    params.append(now_utc())
    params.append(shelter_id)

    db.execute(f"UPDATE shelters SET {', '.join(updates)} WHERE id = ?", params)
    db.commit()
    updated = db.execute("SELECT * FROM shelters WHERE id = ?", (shelter_id,)).fetchone()
    payload = dict(updated)
    event_bus.publish("shelter.updated", payload)
    return jsonify({"shelter": payload})
