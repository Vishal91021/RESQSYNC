from flask import Blueprint, jsonify
from src.db.connection import get_db

health_bp = Blueprint("health", __name__, url_prefix="/api")


@health_bp.get("/health")
def health_check():
    get_db().execute("SELECT 1").fetchone()
    return jsonify({"status": "ok", "service": "resqsync-api"})
