import sqlite3
from src.models.base import BaseModel
from src.utils.validators import clean_str, now_utc, require_str, validate_positive_int


class ActivityLogModel(BaseModel):
    @classmethod
    def record(
        cls,
        db: sqlite3.Connection,
        *,
        entity_type: str,
        action: str,
        details: str = "",
        entity_id: int | None = None,
        actor_id: int | None = None,
        actor_name: str = "System",
        commit: bool = True,
    ) -> dict:
        now = now_utc()
        cursor = db.execute(
            """
            INSERT INTO activity_logs (entity_type, entity_id, actor_id, actor_name, action, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (entity_type, entity_id, actor_id, actor_name, action, details, now),
        )
        if commit:
            db.commit()
        row = db.execute("SELECT * FROM activity_logs WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return dict(row)

    @classmethod
    def list_all(
        cls,
        db: sqlite3.Connection,
        entity_type: str | None = None,
        entity_id: int | None = None,
        search: str = "",
        limit: int = 50,
    ) -> list[dict]:
        clauses = []
        params = []
        if entity_type and entity_type.lower() != "all":
            clauses.append("LOWER(entity_type) = LOWER(?)")
            params.append(entity_type.strip())
        if entity_id is not None:
            clauses.append("entity_id = ?")
            params.append(entity_id)
        if search.strip():
            clauses.append("(LOWER(action) LIKE ? OR LOWER(details) LIKE ? OR LOWER(actor_name) LIKE ?)")
            pat = f"%{search.strip().lower()}%"
            params.extend([pat, pat, pat])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        safe_limit = max(1, min(int(limit), 200))
        params.append(safe_limit)
        rows = db.execute(
            f"""
            SELECT *
            FROM activity_logs
            {where_sql}
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """,
            params,
        ).fetchall()
        return cls.to_list(rows)

    @classmethod
    def create_from_payload(cls, db: sqlite3.Connection, data: dict, actor: dict | None = None) -> dict:
        entity_type = require_str(data, "entity_type", "entity_type").lower()
        action = require_str(data, "action", "action")
        details = clean_str(data.get("details"), "details")
        raw_entity_id = data.get("entity_id")
        entity_id = (
            validate_positive_int(raw_entity_id, "entity_id")
            if raw_entity_id not in (None, "")
            else None
        )
        actor_name = actor["name"] if actor else (clean_str(data.get("actor_name"), "actor_name") or "System")
        return cls.record(
            db,
            entity_type=entity_type,
            entity_id=entity_id,
            actor_id=actor["id"] if actor else None,
            actor_name=actor_name,
            action=action,
            details=details,
            commit=True,
        )
