import sqlite3
from werkzeug.security import generate_password_hash
from src.models.base import BaseModel
from src.utils.errors import ConflictError, NotFoundError, ValidationError
from src.utils.validators import clean_str, require_str, validate_choice, validate_email, validate_positive_int

VALID_ROLES = {
    "coordinator": "Coordinator",
    "organization / resource manager": "Organization / Resource Manager",
    "viewer": "Viewer",
    "admin": "admin",
    "dispatcher": "dispatcher",
    "responder": "responder",
    "citizen": "citizen",
}

ROLE_PERMISSIONS = [
    {
        "role": "Coordinator",
        "description": "Manage incidents, triage priorities, review allocation suggestions, and record decisions.",
        "capabilities": ["incidents:crud", "needs:crud", "allocations:decide", "users:read", "logs:read"],
    },
    {
        "role": "Organization / Resource Manager",
        "description": "Manage organization resources, response teams, and safe shelters.",
        "capabilities": ["resources:crud", "teams:crud", "shelters:update", "allocations:view"],
    },
    {
        "role": "Viewer",
        "description": "Read-only access to live tactical maps, incidents, and operational analytics.",
        "capabilities": ["incidents:read", "resources:read", "teams:read", "analytics:read"],
    },
]

PUBLIC_USER_COLUMNS = (
    "u.id, u.name, u.email, u.role, u.organization_id, u.is_active, u.created_at, "
    "o.name AS organization_name"
)


class UserModel(BaseModel):
    @classmethod
    def list_all(cls, db: sqlite3.Connection, role: str | None = None, search: str = "") -> list[dict]:
        clauses = []
        params = []
        if role and role.lower() != "all":
            norm_role = validate_choice(role, VALID_ROLES, "role")
            clauses.append("u.role = ?")
            params.append(norm_role)
        if search.strip():
            clauses.append("(LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ?)")
            pat = f"%{search.strip().lower()}%"
            params.extend([pat, pat])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = db.execute(
            f"""
            SELECT {PUBLIC_USER_COLUMNS}
            FROM users u
            LEFT JOIN organizations o ON o.id = u.organization_id
            {where_sql}
            ORDER BY u.id ASC
            """,
            params,
        ).fetchall()
        return cls.to_list(rows)

    @classmethod
    def get_by_id(cls, db: sqlite3.Connection, user_id: int) -> dict:
        row = db.execute(
            f"""
            SELECT {PUBLIC_USER_COLUMNS}
            FROM users u
            LEFT JOIN organizations o ON o.id = u.organization_id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        if not row:
            raise NotFoundError("User not found")
        return dict(row)

    @classmethod
    def create(cls, db: sqlite3.Connection, data: dict, allow_privileged_role: bool = False) -> dict:
        name = require_str(data, "name", "Name", min_len=2)
        email = validate_email(data.get("email"))
        password = data.get("password")
        if not isinstance(password, str) or len(password) < 6:
            raise ValidationError("Password must be a string of at least 6 characters")

        if allow_privileged_role:
            role = validate_choice(data.get("role") or "Viewer", VALID_ROLES, "role")
        else:
            role = "citizen"

        org_id = data.get("organization_id")
        if org_id is not None:
            try:
                org_id = int(org_id)
            except (TypeError, ValueError) as exc:
                raise ValidationError("Invalid organization_id") from exc
            if not db.execute("SELECT id FROM organizations WHERE id = ?", (org_id,)).fetchone():
                raise NotFoundError("Referenced organization not found")

        if db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise ConflictError("Email is already registered")

        cursor = db.execute(
            """
            INSERT INTO users (name, email, password_hash, role, organization_id, is_active)
            VALUES (?, ?, ?, ?, ?, 1)
            """,
            (name, email, generate_password_hash(password), role, org_id),
        )
        db.commit()
        return cls.get_by_id(db, cursor.lastrowid)

    @classmethod
    def update(cls, db: sqlite3.Connection, user_id: int, data: dict) -> dict:
        existing = cls.get_by_id(db, user_id)
        updates = []
        params = []

        if "name" in data:
            updates.append("name = ?")
            params.append(require_str(data, "name", "Name", min_len=2))

        if "role" in data:
            updates.append("role = ?")
            params.append(validate_choice(data["role"], VALID_ROLES, "role"))

        if "organization_id" in data:
            org_id = data["organization_id"]
            if org_id is not None:
                try:
                    org_id = int(org_id)
                except (TypeError, ValueError) as exc:
                    raise ValidationError("Invalid organization_id") from exc
                if not db.execute("SELECT id FROM organizations WHERE id = ?", (org_id,)).fetchone():
                    raise NotFoundError("Referenced organization not found")
            updates.append("organization_id = ?")
            params.append(org_id)

        if "is_active" in data:
            updates.append("is_active = ?")
            params.append(1 if bool(data["is_active"]) else 0)

        if "password" in data and data["password"] is not None:
            pw = data["password"]
            if not isinstance(pw, str) or len(pw) < 6:
                raise ValidationError("Password must be a string of at least 6 characters")
            updates.append("password_hash = ?")
            params.append(generate_password_hash(pw))

        if not updates:
            return existing

        params.append(user_id)
        db.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
        db.commit()
        return cls.get_by_id(db, user_id)

    @classmethod
    def delete(cls, db: sqlite3.Connection, user_id: int) -> int:
        cls.get_by_id(db, user_id)
        db.execute("DELETE FROM users WHERE id = ?", (user_id,))
        db.commit()
        return user_id
