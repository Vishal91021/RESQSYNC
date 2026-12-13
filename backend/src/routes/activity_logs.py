from flask import Blueprint, jsonify, request
from src.db.connection import get_db
from src.middleware.auth import load_current_user
from src.models.activity_log import ActivityLogModel
from src.utils.validators import get_json_object

activity_logs_bp = Blueprint("activity_logs", __name__, url_prefix="/api/activity-logs")


@activity_logs_bp.get("")
def list_activity_logs():
    entity_type = request.args.get("entity_type")
    entity_id_raw = request.args.get("entity_id")
    search = request.args.get("q") or ""
    limit_raw = request.args.get("limit", "50")

    entity_id = None
    if entity_id_raw is not None:
        try:
            entity_id = int(entity_id_raw)
        except ValueError:
            return jsonify({"error": "entity_id must be an integer"}), 400

    try:
        limit = int(limit_raw)
    except ValueError:
        return jsonify({"error": "limit must be an integer"}), 400

    logs = ActivityLogModel.list_all(
        get_db(),
        entity_type=entity_type,
        entity_id=entity_id,
        search=search,
        limit=limit,
    )
    return jsonify({"logs": logs})


@activity_logs_bp.post("")
def create_activity_log():
    user = load_current_user()
    if user and user.get("role") in ("citizen", "Viewer"):
        return jsonify({"error": "Insufficient permissions for activity log creation"}), 403
    data = get_json_object()
    entry = ActivityLogModel.create_from_payload(get_db(), data, actor=user)
    return jsonify({"log": entry}), 201
