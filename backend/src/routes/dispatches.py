from flask import Blueprint, g, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import role_required
from src.services.dispatch_service import assign_unit_to_incident, transition_dispatch_status
from src.services.event_bus import event_bus
from src.utils.validators import clean_str, get_json_object, validate_positive_int

dispatches_bp = Blueprint("dispatches", __name__, url_prefix="/api/dispatches")


@dispatches_bp.get("")
def list_dispatches():
    active_only = request.args.get("active", "true").lower() == "true"
    where_clause = "WHERE d.status != 'cleared'" if active_only else ""
    rows = get_db().execute(
        f"""
        SELECT d.*,
               u.callsign, u.unit_type, u.status AS unit_status,
               u.latitude AS unit_latitude, u.longitude AS unit_longitude,
               i.title AS incident_title, i.severity AS incident_severity,
               i.latitude AS incident_latitude, i.longitude AS incident_longitude
        FROM dispatches d
        JOIN responder_units u ON u.id = d.unit_id
        JOIN incidents i ON i.id = d.incident_id
        {where_clause}
        ORDER BY d.assigned_at DESC
        """
    ).fetchall()
    return jsonify({"dispatches": [dict(r) for r in rows]})


@dispatches_bp.post("")
@role_required("admin", "dispatcher", "Coordinator")
def create_dispatch():
    data = get_json_object()
    incident_id = validate_positive_int(data.get("incident_id"), "incident_id")
    unit_id = validate_positive_int(data.get("unit_id"), "unit_id")

    dispatch, error, status_code = assign_unit_to_incident(
        get_db(), incident_id, unit_id, g.current_user
    )
    if error:
        return jsonify({"error": error}), status_code

    event_bus.publish("dispatch.created", dispatch)
    return jsonify({"dispatch": dispatch}), status_code


@dispatches_bp.route("/<int:dispatch_id>", methods=["PUT", "PATCH"])
@role_required("admin", "dispatcher", "responder", "Coordinator")
def update_dispatch(dispatch_id: int):
    data = get_json_object()
    new_status = clean_str(data.get("status"), "status").lower()
    if not new_status:
        return jsonify({"error": "status is required"}), 400

    dispatch, error, status_code = transition_dispatch_status(
        get_db(), dispatch_id, new_status, g.current_user
    )
    if error:
        return jsonify({"error": error}), status_code

    event_bus.publish("dispatch.updated", dispatch)
    return jsonify({"dispatch": dispatch}), status_code
