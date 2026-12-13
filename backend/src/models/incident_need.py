import sqlite3
from src.models.base import BaseModel
from src.utils.errors import NotFoundError
from src.utils.validators import clean_str, now_utc, require_str, validate_choice, validate_positive_int

NEED_URGENCIES = {
    "critical": "Critical",
    "high": "High",
    "medium": "Medium",
    "low": "Low",
}

NEED_STATUSES = {
    "open": "Open",
    "partially fulfilled": "Partially Fulfilled",
    "partially_fulfilled": "Partially Fulfilled",
    "fulfilled": "Fulfilled",
}


class IncidentNeedModel(BaseModel):
    @classmethod
    def list_all(
        cls,
        db: sqlite3.Connection,
        incident_id: int | None = None,
        status: str | None = None,
        urgency: str | None = None,
    ) -> list[dict]:
        clauses = []
        params = []
        if incident_id is not None:
            clauses.append("n.incident_id = ?")
            params.append(incident_id)
        if status and status.lower() != "all":
            clauses.append("n.status = ?")
            params.append(validate_choice(status, NEED_STATUSES, "status"))
        if urgency and urgency.lower() != "all":
            clauses.append("n.urgency = ?")
            params.append(validate_choice(urgency, NEED_URGENCIES, "urgency"))

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = db.execute(
            f"""
            SELECT n.*, i.title AS incident_title
            FROM incident_needs n
            JOIN incidents i ON i.id = n.incident_id
            {where_sql}
            ORDER BY
                CASE n.status WHEN 'Open' THEN 0 WHEN 'Partially Fulfilled' THEN 1 ELSE 2 END ASC,
                CASE n.urgency WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END ASC,
                n.id DESC
            """,
            params,
        ).fetchall()
        return cls.to_list(rows)

    @classmethod
    def get_by_id(cls, db: sqlite3.Connection, need_id: int) -> dict:
        row = db.execute(
            """
            SELECT n.*, i.title AS incident_title
            FROM incident_needs n
            JOIN incidents i ON i.id = n.incident_id
            WHERE n.id = ?
            """,
            (need_id,),
        ).fetchone()
        if not row:
            raise NotFoundError("Incident need not found")
        return dict(row)

    @classmethod
    def _sync_incident_reported_needs(cls, db: sqlite3.Connection, incident_id: int) -> None:
        rows = db.execute(
            "SELECT item_name, quantity_needed, unit FROM incident_needs WHERE incident_id = ? AND status != 'Fulfilled'",
            (incident_id,),
        ).fetchall()
        if rows:
            summary = ", ".join(f"{r['quantity_needed']} {r['unit']} {r['item_name']}" for r in rows)
            db.execute(
                "UPDATE incidents SET reported_needs = ?, updated_at = ? WHERE id = ?",
                (summary, now_utc(), incident_id),
            )

    @classmethod
    def create(cls, db: sqlite3.Connection, data: dict) -> dict:
        incident_id = validate_positive_int(data.get("incident_id"), "incident_id")
        if not db.execute("SELECT id FROM incidents WHERE id = ?", (incident_id,)).fetchone():
            raise NotFoundError("Incident not found")

        resource_type = require_str(data, "resource_type", "resource_type")
        item_name = require_str(data, "item_name", "item_name")
        quantity_needed = validate_positive_int(data.get("quantity_needed", 1), "quantity_needed")
        unit = clean_str(data.get("unit"), "unit") or "units"
        urgency = validate_choice(data.get("urgency") or "High", NEED_URGENCIES, "urgency")
        status = validate_choice(data.get("status") or "Open", NEED_STATUSES, "status")
        notes = clean_str(data.get("notes"), "notes")

        now = now_utc()
        cursor = db.execute(
            """
            INSERT INTO incident_needs (
                incident_id, resource_type, item_name, quantity_needed, unit, urgency, status, notes, updated_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (incident_id, resource_type, item_name, quantity_needed, unit, urgency, status, notes, now, now),
        )
        cls._sync_incident_reported_needs(db, incident_id)
        db.commit()
        return cls.get_by_id(db, cursor.lastrowid)

    @classmethod
    def update(cls, db: sqlite3.Connection, need_id: int, data: dict) -> dict:
        existing = cls.get_by_id(db, need_id)
        updates = []
        params = []

        if "resource_type" in data:
            updates.append("resource_type = ?")
            params.append(require_str(data, "resource_type", "resource_type"))
        if "item_name" in data:
            updates.append("item_name = ?")
            params.append(require_str(data, "item_name", "item_name"))
        if "quantity_needed" in data:
            updates.append("quantity_needed = ?")
            params.append(validate_positive_int(data["quantity_needed"], "quantity_needed"))
        if "unit" in data:
            updates.append("unit = ?")
            params.append(clean_str(data["unit"], "unit") or "units")
        if "urgency" in data:
            updates.append("urgency = ?")
            params.append(validate_choice(data["urgency"], NEED_URGENCIES, "urgency"))
        if "status" in data:
            updates.append("status = ?")
            params.append(validate_choice(data["status"], NEED_STATUSES, "status"))
        if "notes" in data:
            updates.append("notes = ?")
            params.append(clean_str(data["notes"], "notes"))

        if not updates:
            return existing

        updates.append("updated_at = ?")
        params.append(now_utc())
        params.append(need_id)
        db.execute(f"UPDATE incident_needs SET {', '.join(updates)} WHERE id = ?", params)
        cls._sync_incident_reported_needs(db, existing["incident_id"])
        db.commit()
        return cls.get_by_id(db, need_id)

    @classmethod
    def delete(cls, db: sqlite3.Connection, need_id: int) -> dict:
        existing = cls.get_by_id(db, need_id)
        db.execute("DELETE FROM incident_needs WHERE id = ?", (need_id,))
        cls._sync_incident_reported_needs(db, existing["incident_id"])
        db.commit()
        return existing
