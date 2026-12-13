from flask import Blueprint, jsonify
from src.db.connection import get_db

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/analytics")


@analytics_bp.get("/summary")
def analytics_summary():
    db = get_db()

    counts = db.execute(
        """
        SELECT
            COUNT(*) AS total_incidents,
            COUNT(CASE WHEN status != 'resolved' THEN 1 END) AS active_incidents,
            COUNT(CASE WHEN status != 'resolved' AND severity = 'critical' THEN 1 END) AS critical_active,
            COUNT(CASE WHEN status = 'reported' THEN 1 END) AS awaiting_triage,
            COUNT(CASE WHEN status = 'resolved' THEN 1 END) AS resolved_incidents
        FROM incidents
        """
    ).fetchone()

    by_severity = db.execute(
        """
        SELECT severity, COUNT(*) AS count
        FROM incidents
        WHERE status != 'resolved'
        GROUP BY severity
        """
    ).fetchall()

    by_category = db.execute(
        """
        SELECT category, COUNT(*) AS count
        FROM incidents
        GROUP BY category
        ORDER BY count DESC
        """
    ).fetchall()

    unit_stats = db.execute(
        """
        SELECT
            COUNT(*) AS total_units,
            COUNT(CASE WHEN status = 'available' THEN 1 END) AS available_units,
            COUNT(CASE WHEN status IN ('dispatched', 'on_scene') THEN 1 END) AS deployed_units,
            COUNT(CASE WHEN status = 'offline' THEN 1 END) AS offline_units
        FROM responder_units
        """
    ).fetchone()

    shelter_stats = db.execute(
        """
        SELECT
            COUNT(*) AS total_shelters,
            COUNT(CASE WHEN status = 'open' THEN 1 END) AS open_shelters,
            COALESCE(SUM(CASE WHEN status != 'closed' THEN capacity_total ELSE 0 END), 0) AS total_capacity,
            COALESCE(SUM(CASE WHEN status != 'closed' THEN capacity_used ELSE 0 END), 0) AS used_capacity
        FROM shelters
        """
    ).fetchone()

    avg_arrival = db.execute(
        """
        SELECT ROUND(AVG((julianday(arrived_at) - julianday(assigned_at)) * 1440.0), 1) AS avg_minutes
        FROM dispatches
        WHERE arrived_at IS NOT NULL
        """
    ).fetchone()

    recent_logs = db.execute(
        """
        SELECT l.*, i.title AS incident_title, i.severity
        FROM incident_logs l
        JOIN incidents i ON i.id = l.incident_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT 12
        """
    ).fetchall()

    return jsonify({
        "summary": {
            **dict(counts),
            **dict(unit_stats),
            **dict(shelter_stats),
            "avg_response_minutes": avg_arrival["avg_minutes"] if avg_arrival and avg_arrival["avg_minutes"] is not None else 0.0,
        },
        "by_severity": [dict(r) for r in by_severity],
        "by_category": [dict(r) for r in by_category],
        "recent_logs": [dict(r) for r in recent_logs],
    })
