from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.models.activity_log import ActivityLogModel
from src.models.organization import OrganizationModel
from src.services.event_bus import event_bus
from src.utils.errors import ForbiddenError
from src.utils.validators import get_json_object

organizations_bp = Blueprint("organizations", __name__, url_prefix="/api/organizations")


def _require_operator(user: dict | None) -> None:
    if user and user.get("role") in ("citizen", "Viewer"):
        raise ForbiddenError("Insufficient permissions for organization management")


@organizations_bp.get("")
def list_organizations():
    org_type = request.args.get("org_type")
    status = request.args.get("status")
    search = request.args.get("q") or ""
    orgs = OrganizationModel.list_all(get_db(), org_type=org_type, status=status, search=search)
    return jsonify({"organizations": orgs})


@organizations_bp.get("/<int:org_id>")
def get_organization(org_id: int):
    org = OrganizationModel.get_by_id(get_db(), org_id)
    return jsonify({"organization": org})


@organizations_bp.post("")
def create_organization():
    user = load_current_user()
    _require_operator(user)

    data = get_json_object()
    db = get_db()
    org = OrganizationModel.create(db, data)
    ActivityLogModel.record(
        db,
        entity_type="organization",
        entity_id=org["id"],
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="organization_created",
        details=f"Registered {org['name']} ({org['org_type']}).",
    )
    event_bus.publish("organization.updated", org)
    return jsonify({"organization": org}), 201


@organizations_bp.route("/<int:org_id>", methods=["PUT", "PATCH"])
def update_organization(org_id: int):
    user = load_current_user()
    _require_operator(user)

    data = get_json_object()
    db = get_db()
    org = OrganizationModel.update(db, org_id, data)
    ActivityLogModel.record(
        db,
        entity_type="organization",
        entity_id=org["id"],
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="organization_updated",
        details=f"Updated organization {org['name']}.",
    )
    event_bus.publish("organization.updated", org)
    return jsonify({"organization": org})


@organizations_bp.delete("/<int:org_id>")
def delete_organization(org_id: int):
    user = load_current_user()
    _require_operator(user)

    db = get_db()
    deleted_id = OrganizationModel.delete(db, org_id)
    ActivityLogModel.record(
        db,
        entity_type="organization",
        entity_id=deleted_id,
        actor_id=user["id"] if user else None,
        actor_name=user["name"] if user else "Operations Desk",
        action="organization_deleted",
        details=f"Deleted organization #{deleted_id}.",
    )
    return jsonify({"deleted_id": deleted_id, "message": "Organization deleted successfully"})
