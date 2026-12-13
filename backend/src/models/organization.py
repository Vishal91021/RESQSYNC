import sqlite3
from src.models.base import BaseModel
from src.utils.errors import ConflictError, NotFoundError
from src.utils.validators import clean_str, now_utc, require_str, validate_choice

ORG_TYPES = {
    "government": "Government",
    "ngo": "NGO",
    "medical": "Medical",
    "fire & rescue": "Fire & Rescue",
    "volunteer": "Volunteer",
    "utility": "Utility",
    "logistics": "Logistics",
}

ORG_STATUSES = {
    "active": "Active",
    "standby": "Standby",
    "inactive": "Inactive",
}


class OrganizationModel(BaseModel):
    @classmethod
    def list_all(cls, db: sqlite3.Connection, org_type: str | None = None, status: str | None = None, search: str = "") -> list[dict]:
        clauses = []
        params = []
        if org_type and org_type.lower() != "all":
            norm_type = validate_choice(org_type, ORG_TYPES, "org_type")
            clauses.append("org_type = ?")
            params.append(norm_type)
        if status and status.lower() != "all":
            norm_status = validate_choice(status, ORG_STATUSES, "status")
            clauses.append("status = ?")
            params.append(norm_status)
        if search.strip():
            clauses.append("(LOWER(name) LIKE ? OR LOWER(headquarters) LIKE ? OR LOWER(org_type) LIKE ?)")
            pat = f"%{search.strip().lower()}%"
            params.extend([pat, pat, pat])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = db.execute(
            f"SELECT * FROM organizations {where_sql} ORDER BY name ASC",
            params,
        ).fetchall()
        return cls.to_list(rows)

    @classmethod
    def get_by_id(cls, db: sqlite3.Connection, org_id: int) -> dict:
        row = db.execute("SELECT * FROM organizations WHERE id = ?", (org_id,)).fetchone()
        if not row:
            raise NotFoundError("Organization not found")
        return dict(row)

    @classmethod
    def create(cls, db: sqlite3.Connection, data: dict) -> dict:
        name = require_str(data, "name", "Organization name")
        org_type = validate_choice(data.get("org_type") or "NGO", ORG_TYPES, "org_type")
        status = validate_choice(data.get("status") or "Active", ORG_STATUSES, "status")
        contact_email = clean_str(data.get("contact_email"), "contact_email").lower()
        contact_phone = clean_str(data.get("contact_phone"), "contact_phone")
        headquarters = clean_str(data.get("headquarters"), "headquarters")

        if db.execute("SELECT id FROM organizations WHERE LOWER(name) = LOWER(?)", (name,)).fetchone():
            raise ConflictError(f"Organization '{name}' already exists")

        now = now_utc()
        cursor = db.execute(
            """
            INSERT INTO organizations (
                name, org_type, contact_email, contact_phone, headquarters, status, updated_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (name, org_type, contact_email, contact_phone, headquarters, status, now, now),
        )
        db.commit()
        return cls.get_by_id(db, cursor.lastrowid)

    @classmethod
    def update(cls, db: sqlite3.Connection, org_id: int, data: dict) -> dict:
        existing = cls.get_by_id(db, org_id)
        updates = []
        params = []

        if "name" in data:
            new_name = require_str(data, "name", "Organization name")
            dup = db.execute(
                "SELECT id FROM organizations WHERE LOWER(name) = LOWER(?) AND id != ?",
                (new_name, org_id),
            ).fetchone()
            if dup:
                raise ConflictError(f"Organization '{new_name}' already exists")
            updates.append("name = ?")
            params.append(new_name)

        if "org_type" in data:
            updates.append("org_type = ?")
            params.append(validate_choice(data["org_type"], ORG_TYPES, "org_type"))

        if "status" in data:
            updates.append("status = ?")
            params.append(validate_choice(data["status"], ORG_STATUSES, "status"))

        for field in ("contact_email", "contact_phone", "headquarters"):
            if field in data:
                updates.append(f"{field} = ?")
                params.append(clean_str(data[field], field))

        if not updates:
            return existing

        updates.append("updated_at = ?")
        params.append(now_utc())
        params.append(org_id)
        db.execute(f"UPDATE organizations SET {', '.join(updates)} WHERE id = ?", params)
        db.commit()
        return cls.get_by_id(db, org_id)

    @classmethod
    def delete(cls, db: sqlite3.Connection, org_id: int) -> int:
        cls.get_by_id(db, org_id)
        db.execute("DELETE FROM organizations WHERE id = ?", (org_id,))
        db.commit()
        return org_id
