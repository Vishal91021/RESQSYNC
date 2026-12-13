import math
import sqlite3
from datetime import datetime, timezone

CATEGORY_UNIT_AFFINITY = {
    "Fire": {"fire_engine": 0, "rescue_squad": 1, "ambulance": 2, "drone": 3},
    "Flood": {"rescue_squad": 0, "drone": 1, "ambulance": 2, "police": 3},
    "Earthquake": {"fire_engine": 0, "rescue_squad": 1, "ambulance": 2, "drone": 3},
    "Building Collapse": {"rescue_squad": 0, "fire_engine": 1, "ambulance": 2, "drone": 3},
    "Accident": {"ambulance": 0, "police": 1, "rescue_squad": 2, "fire_engine": 3},
    "medical": {"ambulance": 0, "rescue_squad": 1, "drone": 2},
    "fire": {"fire_engine": 0, "rescue_squad": 1, "ambulance": 2, "drone": 3},
    "flood": {"rescue_squad": 0, "drone": 1, "ambulance": 2, "police": 3},
    "rescue": {"rescue_squad": 0, "fire_engine": 1, "ambulance": 2, "drone": 3},
    "hazmat": {"fire_engine": 0, "rescue_squad": 1, "drone": 2, "police": 3},
    "infrastructure": {"rescue_squad": 0, "police": 1, "fire_engine": 2, "drone": 3},
}

UNIT_AVG_SPEED_KMH = {
    "ambulance": 42.0,
    "fire_engine": 36.0,
    "rescue_squad": 38.0,
    "police": 46.0,
    "drone": 65.0,
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 coordinates."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r * c, 2)


def estimate_eta_minutes(distance_km: float, unit_type: str) -> int:
    speed = UNIT_AVG_SPEED_KMH.get(unit_type, 38.0)
    minutes = (distance_km / speed) * 60.0
    return max(2, int(round(minutes)))


def get_recommended_units(conn: sqlite3.Connection, incident_row: sqlite3.Row) -> list[dict]:
    """Return all available units ranked by category suitability and Haversine distance."""
    affinity_map = CATEGORY_UNIT_AFFINITY.get(incident_row["category"], {})
    rows = conn.execute(
        """
        SELECT id, callsign, unit_type, status, latitude, longitude, capacity, leader_user_id, updated_at
        FROM responder_units
        WHERE status = 'available'
        """
    ).fetchall()

    recommendations = []
    for row in rows:
        dist = haversine_km(
            incident_row["latitude"],
            incident_row["longitude"],
            row["latitude"],
            row["longitude"],
        )
        eta = estimate_eta_minutes(dist, row["unit_type"])
        affinity_rank = affinity_map.get(row["unit_type"], 5)
        item = dict(row)
        item["distance_km"] = dist
        item["eta_minutes"] = eta
        item["recommended"] = affinity_rank == 0
        item["_sort_key"] = (affinity_rank, dist)
        recommendations.append(item)

    recommendations.sort(key=lambda x: x["_sort_key"])
    for item in recommendations:
        item.pop("_sort_key", None)
    return recommendations


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def assign_unit_to_incident(
    conn: sqlite3.Connection,
    incident_id: int,
    unit_id: int,
    actor: dict,
) -> tuple[dict | None, str | None, int]:
    """Atomically dispatch an available unit to an active incident."""
    incident = conn.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    if not incident:
        return None, "Incident not found", 404
    if incident["status"] == "resolved":
        return None, "Cannot dispatch units to a resolved incident", 400

    unit = conn.execute("SELECT * FROM responder_units WHERE id = ?", (unit_id,)).fetchone()
    if not unit:
        return None, "Responder unit not found", 404
    if unit["status"] != "available":
        return None, f"Unit {unit['callsign']} is currently {unit['status']}", 409

    existing = conn.execute(
        """
        SELECT id FROM dispatches
        WHERE incident_id = ? AND unit_id = ? AND status != 'cleared'
        """,
        (incident_id, unit_id),
    ).fetchone()
    if existing:
        return None, f"Unit {unit['callsign']} is already assigned to this incident", 409

    dist = haversine_km(
        incident["latitude"], incident["longitude"], unit["latitude"], unit["longitude"]
    )
    eta = estimate_eta_minutes(dist, unit["unit_type"])
    now = _now_utc()

    cursor = conn.execute(
        """
        INSERT INTO dispatches (
            incident_id, unit_id, assigned_by, status, distance_km, eta_minutes, assigned_at
        ) VALUES (?, ?, ?, 'en_route', ?, ?, ?)
        """,
        (incident_id, unit_id, actor["id"], dist, eta, now),
    )
    dispatch_id = cursor.lastrowid

    conn.execute(
        "UPDATE responder_units SET status = 'dispatched', updated_at = ? WHERE id = ?",
        (now, unit_id),
    )

    if incident["status"] in ("reported", "triaged"):
        conn.execute(
            "UPDATE incidents SET status = 'dispatched', updated_at = ? WHERE id = ?",
            (now, incident_id),
        )

    conn.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, 'unit_dispatched', ?, ?)
        """,
        (
            incident_id,
            actor["id"],
            actor["name"],
            f"Dispatched {unit['callsign']} ({dist} km away, ETA {eta} min).",
            now,
        ),
    )
    conn.commit()

    dispatch = conn.execute(
        """
        SELECT d.*, u.callsign, u.unit_type, u.latitude AS unit_latitude, u.longitude AS unit_longitude,
               i.title AS incident_title, i.latitude AS incident_latitude, i.longitude AS incident_longitude
        FROM dispatches d
        JOIN responder_units u ON u.id = d.unit_id
        JOIN incidents i ON i.id = d.incident_id
        WHERE d.id = ?
        """,
        (dispatch_id,),
    ).fetchone()
    return dict(dispatch), None, 201


def transition_dispatch_status(
    conn: sqlite3.Connection,
    dispatch_id: int,
    new_status: str,
    actor: dict,
) -> tuple[dict | None, str | None, int]:
    """Update dispatch lifecycle status (en_route -> arrived -> cleared) and sync unit/incident state."""
    valid_statuses = ("assigned", "en_route", "arrived", "cleared")
    if new_status not in valid_statuses:
        return None, f"Invalid dispatch status. Must be one of: {', '.join(valid_statuses)}", 400

    dispatch = conn.execute(
        """
        SELECT d.*, u.callsign
        FROM dispatches d
        JOIN responder_units u ON u.id = d.unit_id
        WHERE d.id = ?
        """,
        (dispatch_id,),
    ).fetchone()
    if not dispatch:
        return None, "Dispatch record not found", 404

    now = _now_utc()
    if new_status == "arrived":
        conn.execute(
            "UPDATE dispatches SET status = 'arrived', arrived_at = COALESCE(arrived_at, ?) WHERE id = ?",
            (now, dispatch_id),
        )
        conn.execute(
            "UPDATE responder_units SET status = 'on_scene', updated_at = ? WHERE id = ?",
            (now, dispatch["unit_id"]),
        )
        conn.execute(
            """
            UPDATE incidents
            SET status = CASE WHEN status IN ('reported', 'triaged', 'dispatched') THEN 'on_scene' ELSE status END,
                updated_at = ?
            WHERE id = ?
            """,
            (now, dispatch["incident_id"]),
        )
        log_action = "unit_arrived"
        log_note = f"{dispatch['callsign']} arrived on scene."
    elif new_status == "cleared":
        conn.execute(
            "UPDATE dispatches SET status = 'cleared', cleared_at = COALESCE(cleared_at, ?) WHERE id = ?",
            (now, dispatch_id),
        )
        other_active = conn.execute(
            """
            SELECT COUNT(*) FROM dispatches
            WHERE unit_id = ? AND id != ? AND status != 'cleared'
            """,
            (dispatch["unit_id"], dispatch_id),
        ).fetchone()[0]
        if other_active == 0:
            conn.execute(
                "UPDATE responder_units SET status = 'available', updated_at = ? WHERE id = ?",
                (now, dispatch["unit_id"]),
            )
        log_action = "unit_cleared"
        log_note = f"{dispatch['callsign']} cleared from incident."
    else:
        conn.execute(
            "UPDATE dispatches SET status = ? WHERE id = ?",
            (new_status, dispatch_id),
        )
        conn.execute(
            "UPDATE responder_units SET status = 'dispatched', updated_at = ? WHERE id = ?",
            (now, dispatch["unit_id"]),
        )
        log_action = "dispatch_updated"
        log_note = f"{dispatch['callsign']} status updated to {new_status}."

    conn.execute(
        """
        INSERT INTO incident_logs (incident_id, actor_id, actor_name, action, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (dispatch["incident_id"], actor["id"], actor["name"], log_action, log_note, now),
    )
    conn.commit()

    updated = conn.execute(
        """
        SELECT d.*, u.callsign, u.unit_type, u.latitude AS unit_latitude, u.longitude AS unit_longitude,
               i.title AS incident_title, i.latitude AS incident_latitude, i.longitude AS incident_longitude
        FROM dispatches d
        JOIN responder_units u ON u.id = d.unit_id
        JOIN incidents i ON i.id = d.incident_id
        WHERE d.id = ?
        """,
        (dispatch_id,),
    ).fetchone()
    return dict(updated), None, 200
