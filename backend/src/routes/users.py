from flask import Blueprint, g, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import role_required
from src.models.activity_log import ActivityLogModel
from src.models.user import ROLE_PERMISSIONS, UserModel
from src.utils.errors import ValidationError
from src.utils.validators import get_json_object

users_bp = Blueprint("users", __name__, url_prefix="/api")


@users_bp.get("/roles")
def list_roles():
    return jsonify({"roles": ROLE_PERMISSIONS})


@users_bp.get("/users")
@role_required("admin", "Coordinator", "dispatcher")
def list_users():
    role = request.args.get("role")
    search = request.args.get("q") or ""
    users = UserModel.list_all(get_db(), role=role, search=search)
    return jsonify({"users": users})


@users_bp.get("/users/<int:user_id>")
@role_required("admin", "Coordinator", "dispatcher")
def get_user(user_id: int):
    user = UserModel.get_by_id(get_db(), user_id)
    return jsonify({"user": user})


@users_bp.post("/users")
@role_required("admin", "Coordinator")
def create_user():
    data = get_json_object()
    db = get_db()
    created = UserModel.create(db, data, allow_privileged_role=True)
    ActivityLogModel.record(
        db,
        entity_type="user",
        entity_id=created["id"],
        actor_id=g.current_user["id"],
        actor_name=g.current_user["name"],
        action="user_created",
        details=f"Created user {created['email']} with role {created['role']}.",
    )
    return jsonify({"user": created}), 201


@users_bp.route("/users/<int:user_id>", methods=["PUT", "PATCH"])
@role_required("admin", "Coordinator")
def update_user(user_id: int):
    data = get_json_object()
    db = get_db()
    updated = UserModel.update(db, user_id, data)
    ActivityLogModel.record(
        db,
        entity_type="user",
        entity_id=updated["id"],
        actor_id=g.current_user["id"],
        actor_name=g.current_user["name"],
        action="user_updated",
        details=f"Updated user {updated['email']} (role: {updated['role']}).",
    )
    return jsonify({"user": updated})


@users_bp.delete("/users/<int:user_id>")
@role_required("admin", "Coordinator")
def delete_user(user_id: int):
    if g.current_user["id"] == user_id:
        raise ValidationError("Cannot delete your own active account")
    db = get_db()
    deleted_id = UserModel.delete(db, user_id)
    ActivityLogModel.record(
        db,
        entity_type="user",
        entity_id=deleted_id,
        actor_id=g.current_user["id"],
        actor_name=g.current_user["name"],
        action="user_deleted",
        details=f"Deleted user #{deleted_id}.",
    )
    return jsonify({"deleted_id": deleted_id, "message": "User deleted successfully"})
