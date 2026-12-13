from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.models.activity_log import ActivityLogModel
from src.models.incident_need import IncidentNeedModel
from src.services.event_bus import event_bus
from src.utils.errors import ForbiddenError, ValidationError
from src.utils.validators import get_json_object

incident_needs_bp = Blueprint("incident_needs", __name__, url_prefix="/api")


def _require_operator(user: dict | None) -> None:
    if user and user.get("role") in ("citizen", "Viewer"):
        raise ForbiddenError("Insufficient permissions for incident need modification")


@incident_needs_bp.get("/incident-needs")
def list_all_needs():
    incident_id_raw = request.args.get("incident_id")
    incident_id = None
    if incident_id_raw is not None:
        try:
            incident_id = int(incident_id_raw)
        except ValueError as exc:
            raise ValidationError("incident_id must be an integer") from exc

    needs = IncidentNeedModel.list_all(
        get_db(),
        incident_id=incident_id,
        status=request.args.get("status"),
        urgency=request.args.get("urgency"),
    )
    return jsonify({"needs": needs})


@incident_needs_bp.get("/incidents/<int:incident_id>/needs")
def list_needs_for_incident(incident_id: int):
    needs = IncidentNeedModel.list_all(
        get_db(),
        incident_id=incident_id,
        status=request.args.get("status"),
        urgency=request.args.get("urgency"),
    )
    return jsonify({"incident_id": incident_id, "needs": needs})


@incident_needs_bp.post("/incident-needs")
@incident_needs_bp.post("/incidents/<int:incident_id>/needs")
def create_need(incident_id: int | None = None):
    user = load_current_user()
    _require_operator(user)

    data = dict(get_json_object())
    if incident_id is not None:
        data["incident_id"] = incident_id

    db = get_db()
    need = IncidentNeedModel.create(db, data)
    ActivityLogModel.record(
        db,
        entity_type="incident_need",
        entity_id=need["id"],
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="need_created",
        details=f"Added need {need['quantity_needed']} {need['unit']} {need['item_name']} for Incident #{need['incident_id']}.",
    )
    event_bus.publish("incident.updated", {"id": need["incident_id"]})
    return jsonify({"need": need}), 201


@incident_needs_bp.route("/incident-needs/<int:need_id>", methods=["PUT", "PATCH"])
def update_need(need_id: int):
    user = load_current_user()
    _require_operator(user)

    data = get_json_object()
    db = get_db()
    need = IncidentNeedModel.update(db, need_id, data)
    ActivityLogModel.record(
        db,
        entity_type="incident_need",
        entity_id=need["id"],
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="need_updated",
        details=f"Updated need #{need['id']} ({need['item_name']}, status: {need['status']}).",
    )
    event_bus.publish("incident.updated", {"id": need["incident_id"]})
    return jsonify({"need": need})


@incident_needs_bp.delete("/incident-needs/<int:need_id>")
def delete_need(need_id: int):
    user = load_current_user()
    _require_operator(user)

    db = get_db()
    deleted = IncidentNeedModel.delete(db, need_id)
    ActivityLogModel.record(
        db,
        entity_type="incident_need",
        entity_id=need_id,
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="need_deleted",
        details=f"Removed need #{need_id} ({deleted['item_name']}) from Incident #{deleted['incident_id']}.",
    )
    event_bus.publish("incident.updated", {"id": deleted["incident_id"]})
    return jsonify({"deleted_id": need_id, "message": "Incident need deleted successfully"})
