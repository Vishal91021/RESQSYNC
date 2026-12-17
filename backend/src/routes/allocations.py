from flask import Blueprint, g, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user, role_required
from src.models.activity_log import ActivityLogModel
from src.routes.resources import (
    list_decisions as resources_list_decisions,
    match_resources_endpoint,
    record_coordinator_decision as resources_record_decision,
)
from src.services.event_bus import event_bus
from src.services.matching_service import match_resources_for_incident
from src.utils.errors import ForbiddenError
from src.utils.validators import clean_str, get_json_object, now_utc, validate_positive_int

allocations_bp = Blueprint("allocations", __name__, url_prefix="/api/allocations")


def _fetch_allocation_row(db, allocation_id: int) -> dict | None:
    row = db.execute(
        """
        SELECT a.*,
               i.title AS incident_title,
               r.name AS resource_name,
               r.resource_type,
               r.quantity AS resource_quantity,
               r.availability AS resource_availability
        FROM allocations a
        JOIN incidents i ON i.id = a.incident_id
        LEFT JOIN resources r ON r.id = a.resource_id
        WHERE a.id = ?
        """,
        (allocation_id,),
    ).fetchone()
    return dict(row) if row else None


@allocations_bp.get("")
def list_allocations():
    incident_id_raw = request.args.get("incident_id")
    status = request.args.get("status")
    clauses = []
    params = []

    if incident_id_raw is not None:
        try:
            inc_id = int(incident_id_raw)
        except ValueError:
            return jsonify({"error": "incident_id must be an integer"}), 400
        clauses.append("a.incident_id = ?")
        params.append(inc_id)

    if status and status.lower() != "all":
        clauses.append("LOWER(a.status) = LOWER(?)")
        params.append(status.strip())

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = get_db().execute(
        f"""
        SELECT a.*,
               i.title AS incident_title,
               r.name AS resource_name,
               r.resource_type,
               r.quantity AS resource_quantity,
               r.availability AS resource_availability
        FROM allocations a
        JOIN incidents i ON i.id = a.incident_id
        LEFT JOIN resources r ON r.id = a.resource_id
        {where_sql}
        ORDER BY a.allocated_at DESC, a.id DESC
        """,
        params,
    ).fetchall()
    return jsonify({"allocations": [dict(r) for r in rows]})


@allocations_bp.post("")
@role_required("admin", "dispatcher", "Coordinator", "Organization / Resource Manager")
def create_allocation():
    data = get_json_object()
    incident_id = validate_positive_int(data.get("incident_id"), "incident_id")
    resource_id = validate_positive_int(data.get("resource_id"), "resource_id")
    quantity_allocated = validate_positive_int(data.get("quantity_allocated", 1), "quantity_allocated")
    notes = clean_str(data.get("notes"), "notes")

    db = get_db()
    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404
    if incident["status"] == "resolved":
        return jsonify({"error": "Cannot allocate resources to a resolved incident"}), 400

    resource = db.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone()
    if not resource:
        return jsonify({"error": "Resource not found"}), 404
    if resource["availability"] != "Available":
        return jsonify({"error": f"Resource {resource['name']} is currently {resource['availability']}"}), 409

    existing_active = db.execute(
        """
        SELECT id FROM allocations
        WHERE incident_id = ? AND resource_id = ? AND status IN ('Proposed', 'Approved', 'Active')
        """,
        (incident_id, resource_id),
    ).fetchone()
    if existing_active:
        return jsonify({"error": f"Resource {resource['name']} is already allocated to this incident"}), 409

    current_qty = int(resource["quantity"] or 0)
    if quantity_allocated > current_qty:
        return jsonify({
            "error": f"Insufficient stock for {resource['name']}: requested {quantity_allocated}, available {current_qty}"
        }), 400

    new_qty = current_qty - quantity_allocated
    new_availability = "Assigned" if new_qty == 0 else resource["availability"]
    now = now_utc()
    actor = g.current_user

    cursor = db.execute(
        """
        INSERT INTO allocations (
            incident_id, resource_id, quantity_allocated, status, allocated_by, notes, allocated_at
        ) VALUES (?, ?, ?, 'Active', ?, ?, ?)
        """,
        (incident_id, resource_id, quantity_allocated, actor["id"], notes, now),
    )
    allocation_id = cursor.lastrowid

    db.execute(
        "UPDATE resources SET quantity = ?, availability = ?, updated_at = ? WHERE id = ?",
        (new_qty, new_availability, now, resource_id),
    )
    log_detail = notes or f"Allocated {quantity_allocated} units of {resource['name']} to Incident #{incident_id}."
    ActivityLogModel.record(
        db,
        entity_type="allocation",
        entity_id=allocation_id,
        actor_id=actor["id"],
        actor_name=actor["name"],
        action="resource_allocated",
        details=log_detail,
        commit=False,
    )
    db.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, 'resource_allocated', ?, ?)
        """,
        (incident_id, actor["id"], actor["name"], log_detail, now),
    )
    db.commit()

    allocation_payload = _fetch_allocation_row(db, allocation_id)
    resource_payload = dict(db.execute("SELECT * FROM resources WHERE id = ?", (resource_id,)).fetchone())
    event_bus.publish("resource.updated", resource_payload)
    event_bus.publish("decision.recorded", {"incident_id": incident_id, "decision_type": "selected"})
    return jsonify({"allocation": allocation_payload, "resource": resource_payload}), 201


@allocations_bp.route("/<int:allocation_id>", methods=["PUT", "PATCH"])
@role_required("admin", "dispatcher", "Coordinator", "Organization / Resource Manager")
def update_allocation(allocation_id: int):
    db = get_db()
    existing = db.execute("SELECT * FROM allocations WHERE id = ?", (allocation_id,)).fetchone()
    if not existing:
        return jsonify({"error": "Allocation record not found"}), 404

    data = get_json_object()
    new_status = clean_str(data.get("status"), "status")
    allowed = ("Proposed", "Approved", "Active", "Released", "Cancelled")
    if new_status not in allowed:
        return jsonify({"error": f"Invalid allocation status. Must be one of: {', '.join(allowed)}"}), 400

    now = now_utc()
    actor = g.current_user
    updated_resource = None

    if existing["status"] in ("Active", "Approved") and new_status in ("Released", "Cancelled"):
        if existing["resource_id"] is not None:
            res_row = db.execute("SELECT * FROM resources WHERE id = ?", (existing["resource_id"],)).fetchone()
            if res_row:
                restored_qty = int(res_row["quantity"] or 0) + int(existing["quantity_allocated"] or 0)
                restored_avail = "Available" if res_row["availability"] == "Assigned" else res_row["availability"]
                db.execute(
                    "UPDATE resources SET quantity = ?, availability = ?, updated_at = ? WHERE id = ?",
                    (restored_qty, restored_avail, now, res_row["id"]),
                )
                updated_resource = dict(db.execute("SELECT * FROM resources WHERE id = ?", (res_row["id"],)).fetchone())
        db.execute(
            "UPDATE allocations SET status = ?, released_at = COALESCE(released_at, ?) WHERE id = ?",
            (new_status, now, allocation_id),
        )
        ActivityLogModel.record(
            db,
            entity_type="allocation",
            entity_id=allocation_id,
            actor_id=actor["id"],
            actor_name=actor["name"],
            action="resource_released",
            details=f"{new_status} allocation #{allocation_id} ({existing['quantity_allocated']} units) for Incident #{existing['incident_id']}.",
            commit=False,
        )
        db.execute(
            """
            INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
            VALUES (?, ?, ?, 'resource_released', ?, ?)
            """,
            (
                existing["incident_id"],
                actor["id"],
                actor["name"],
                f"{new_status} allocation #{allocation_id} ({existing['quantity_allocated']} units).",
                now,
            ),
        )
    else:
        db.execute("UPDATE allocations SET status = ? WHERE id = ?", (new_status, allocation_id))

    db.commit()
    if updated_resource:
        event_bus.publish("resource.updated", updated_resource)
    return jsonify({"allocation": _fetch_allocation_row(db, allocation_id), "resource": updated_resource})


@allocations_bp.post("/<int:allocation_id>/reallocate")
@role_required("admin", "dispatcher", "Coordinator", "Organization / Resource Manager")
def reallocate_allocation(allocation_id: int):
    db = get_db()
    prev_alloc = db.execute("SELECT * FROM allocations WHERE id = ?", (allocation_id,)).fetchone()
    if not prev_alloc:
        return jsonify({"error": "Allocation record not found"}), 404
    if prev_alloc["status"] not in ("Active", "Approved", "Proposed"):
        return jsonify({"error": f"Allocation #{allocation_id} is already {prev_alloc['status']}"}), 409

    data = get_json_object()
    new_resource_id = validate_positive_int(data.get("new_resource_id"), "new_resource_id")
    quantity_needed = validate_positive_int(
        data.get("quantity_allocated", prev_alloc["quantity_allocated"]), "quantity_allocated"
    )
    mark_prev_unavailable = bool(data.get("mark_previous_unavailable", True))
    notes = clean_str(data.get("notes"), "notes")

    if prev_alloc["resource_id"] == new_resource_id:
        return jsonify({"error": "New resource must differ from the currently allocated resource"}), 400

    incident = db.execute("SELECT * FROM incidents WHERE id = ?", (prev_alloc["incident_id"],)).fetchone()
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    new_res = db.execute("SELECT * FROM resources WHERE id = ?", (new_resource_id,)).fetchone()
    if not new_res:
        return jsonify({"error": "Replacement resource not found"}), 404
    if new_res["availability"] != "Available":
        return jsonify({"error": f"Replacement resource {new_res['name']} is currently {new_res['availability']}"}), 409

    dup_active = db.execute(
        """
        SELECT id FROM allocations
        WHERE incident_id = ? AND resource_id = ? AND id != ? AND status IN ('Proposed', 'Approved', 'Active')
        """,
        (prev_alloc["incident_id"], new_resource_id, allocation_id),
    ).fetchone()
    if dup_active:
        return jsonify({"error": f"Resource {new_res['name']} is already actively allocated to this incident"}), 409

    available_stock = int(new_res["quantity"] or 0)
    if quantity_needed > available_stock:
        return jsonify({
            "error": f"Insufficient stock for {new_res['name']}: requested {quantity_needed}, available {available_stock}"
        }), 400

    now = now_utc()
    actor = g.current_user
    prev_res_row = (
        db.execute("SELECT * FROM resources WHERE id = ?", (prev_alloc["resource_id"],)).fetchone()
        if prev_alloc["resource_id"] is not None
        else None
    )

    if prev_res_row:
        if mark_prev_unavailable:
            db.execute(
                "UPDATE resources SET availability = 'Unavailable', updated_at = ? WHERE id = ?",
                (now, prev_res_row["id"]),
            )
        else:
            restored_qty = int(prev_res_row["quantity"] or 0) + int(prev_alloc["quantity_allocated"] or 0)
            restored_avail = "Available" if prev_res_row["availability"] == "Assigned" else prev_res_row["availability"]
            db.execute(
                "UPDATE resources SET quantity = ?, availability = ?, updated_at = ? WHERE id = ?",
                (restored_qty, restored_avail, now, prev_res_row["id"]),
            )

    db.execute(
        "UPDATE allocations SET status = 'Released', released_at = ? WHERE id = ?",
        (now, allocation_id),
    )

    new_qty = available_stock - quantity_needed
    new_avail = "Assigned" if new_qty == 0 else new_res["availability"]
    db.execute(
        "UPDATE resources SET quantity = ?, availability = ?, updated_at = ? WHERE id = ?",
        (new_qty, new_avail, now, new_resource_id),
    )

    new_alloc_note = notes or f"Reallocated from allocation #{allocation_id} to {new_res['name']}."
    cursor = db.execute(
        """
        INSERT INTO allocations (
            incident_id, resource_id, quantity_allocated, status, allocated_by, notes, allocated_at
        ) VALUES (?, ?, ?, 'Active', ?, ?, ?)
        """,
        (prev_alloc["incident_id"], new_resource_id, quantity_needed, actor["id"], new_alloc_note, now),
    )
    new_allocation_id = cursor.lastrowid

    recalculated = match_resources_for_incident(db, incident, required_quantity=quantity_needed)
    top_rec = (
        recalculated["recommendations"][0]["resource"]["name"]
        if recalculated["recommendations"]
        else "No Match Available"
    )
    prev_name = prev_res_row["name"] if prev_res_row else "Previous resource"
    decision_note = notes or f"Reallocated {quantity_needed} units from {prev_name} to {new_res['name']}."

    db.execute(
        """
        INSERT INTO coordinator_decisions (
            incident_id, resource_id, resource_name, decision_type,
            actor_name, notes, recalculated_top_resource, created_at
        ) VALUES (?, ?, ?, 'reallocated', ?, ?, ?, ?)
        """,
        (prev_alloc["incident_id"], new_resource_id, new_res["name"], actor["name"], decision_note, top_rec, now),
    )
    ActivityLogModel.record(
        db,
        entity_type="allocation",
        entity_id=new_allocation_id,
        actor_id=actor["id"],
        actor_name=actor["name"],
        action="resource_reallocated",
        details=decision_note,
        commit=False,
    )
    db.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, 'resource_reallocated', ?, ?)
        """,
        (prev_alloc["incident_id"], actor["id"], actor["name"], decision_note, now),
    )
    db.commit()

    new_res_updated = dict(db.execute("SELECT * FROM resources WHERE id = ?", (new_resource_id,)).fetchone())
    event_bus.publish("resource.updated", new_res_updated)
    event_bus.publish("decision.recorded", {"incident_id": prev_alloc["incident_id"], "decision_type": "reallocated"})

    return jsonify({
        "previous_allocation": _fetch_allocation_row(db, allocation_id),
        "new_allocation": _fetch_allocation_row(db, new_allocation_id),
        "matching": recalculated,
    })


@allocations_bp.get("/suggestions")
def allocation_suggestions():
    """REST endpoint for rule-based advisory resource allocation suggestions."""
    return match_resources_endpoint()


@allocations_bp.get("/decisions")
def get_allocation_decisions():
    return resources_list_decisions()


@allocations_bp.post("/decisions")
def post_allocation_decision():
    user = load_current_user()
    if user and user.get("role") in ("citizen", "Viewer"):
        raise ForbiddenError("Insufficient permissions for coordinator decisions")
    return resources_record_decision()
