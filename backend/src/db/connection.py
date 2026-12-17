import sqlite3
from pathlib import Path
from flask import current_app, g

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def create_connection(db_path: str) -> sqlite3.Connection:
    """Open a configured SQLite connection with WAL mode and foreign keys enabled."""
    db_file = Path(db_path)
    db_file.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_file), timeout=5.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    current_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
    if str(current_mode).lower() != "wal":
        conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def get_db() -> sqlite3.Connection:
    """Return the per-request SQLite connection stored on Flask's g context."""
    if "db" not in g:
        g.db = create_connection(current_app.config["DATABASE_PATH"])
    return g.db


def close_db(error=None) -> None:
    """Roll back any uncommitted transaction and close the per-request SQLite connection."""
    db = g.pop("db", None)
    if db is not None:
        if error is not None or db.in_transaction:
            db.rollback()
        db.close()


def _migrate_incidents_table(conn: sqlite3.Connection) -> None:
    """Ensure existing SQLite databases gain new incident management columns/constraints."""
    columns = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(incidents)").fetchall()
    }
    needed_new_table = False

    table_sql_row = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='incidents'"
    ).fetchone()
    table_sql = table_sql_row["sql"] if table_sql_row else ""

    if (
        "priority" not in columns
        or "verification_status" not in columns
        or "reported_needs" not in columns
        or "'Earthquake'" not in table_sql
    ):
        needed_new_table = True

    if not needed_new_table:
        return

    conn.execute("PRAGMA foreign_keys = OFF;")
    conn.executescript(
        """
        CREATE TABLE incidents_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL CHECK (
                category IN (
                    'Fire', 'Flood', 'Earthquake', 'Building Collapse', 'Accident',
                    'medical', 'fire', 'flood', 'rescue', 'hazmat', 'infrastructure'
                )
            ),
            severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
            priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
            verification_status TEXT NOT NULL DEFAULT 'New' CHECK (
                verification_status IN ('New', 'Under Review', 'Verified', 'Duplicate')
            ),
            reported_needs TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'triaged', 'dispatched', 'on_scene', 'resolved')),
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            address TEXT NOT NULL DEFAULT '',
            caller_name TEXT NOT NULL DEFAULT '',
            caller_phone TEXT NOT NULL DEFAULT '',
            reported_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            resolved_at TEXT
        );

        INSERT INTO incidents_new (
            id, title, description, category, severity, priority, verification_status, reported_needs,
            status, latitude, longitude, address, caller_name, caller_phone,
            reported_by, created_at, updated_at, resolved_at
        )
        SELECT
            id, title, description, category, severity,
            CASE severity
                WHEN 'critical' THEN 'Critical'
                WHEN 'high' THEN 'High'
                WHEN 'low' THEN 'Low'
                ELSE 'Medium'
            END,
            CASE status
                WHEN 'reported' THEN 'New'
                WHEN 'triaged' THEN 'Under Review'
                ELSE 'Verified'
            END,
            '',
            status, latitude, longitude, address, caller_name, caller_phone,
            reported_by, created_at, updated_at, resolved_at
        FROM incidents;

        DROP TABLE incidents;
        ALTER TABLE incidents_new RENAME TO incidents;
        CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
        CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents(severity);
        CREATE INDEX IF NOT EXISTS idx_incidents_verification ON incidents(verification_status);
        CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON incidents(created_at DESC);
        """
    )
    conn.execute("PRAGMA foreign_keys = ON;")


def _migrate_resources_table(conn: sqlite3.Connection) -> None:
    """Add latitude, longitude, and organization_id columns to resources if missing."""
    columns = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(resources)").fetchall()
    }
    if "latitude" not in columns:
        conn.execute("ALTER TABLE resources ADD COLUMN latitude REAL NOT NULL DEFAULT 12.9716;")
    if "longitude" not in columns:
        conn.execute("ALTER TABLE resources ADD COLUMN longitude REAL NOT NULL DEFAULT 77.5946;")
    if "organization_id" not in columns:
        conn.execute("ALTER TABLE resources ADD COLUMN organization_id INTEGER;")


def _migrate_teams_and_users(conn: sqlite3.Connection) -> None:
    """Ensure legacy rescue_teams and users tables support new relational columns."""
    team_cols = {row["name"] for row in conn.execute("PRAGMA table_info(rescue_teams)").fetchall()}
    if "organization_id" not in team_cols:
        conn.execute("ALTER TABLE rescue_teams ADD COLUMN organization_id INTEGER;")

    user_sql_row = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='users'"
    ).fetchone()
    user_sql = user_sql_row["sql"] if user_sql_row else ""
    user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}

    if "'Coordinator'" not in user_sql or "organization_id" not in user_cols or "is_active" not in user_cols:
        conn.execute("PRAGMA foreign_keys = OFF;")
        conn.executescript(
            """
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (
                    role IN (
                        'Coordinator',
                        'Organization / Resource Manager',
                        'Viewer',
                        'admin',
                        'dispatcher',
                        'responder',
                        'citizen'
                    )
                ),
                organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
                is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            );
            INSERT INTO users_new (id, name, email, password_hash, role, created_at)
            SELECT id, name, email, password_hash, role, created_at FROM users;
            DROP TABLE users;
            ALTER TABLE users_new RENAME TO users;
            CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
            """
        )
        conn.execute("PRAGMA foreign_keys = ON;")

    updated_user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "token_version" not in updated_user_cols:
        conn.execute("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;")


def init_db(db_path: str) -> None:
    """Initialize database schema idempotently and migrate legacy columns if present."""
    conn = create_connection(db_path)
    try:
        schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
        conn.executescript(schema_sql)
        _migrate_incidents_table(conn)
        _migrate_resources_table(conn)
        _migrate_teams_and_users(conn)
        conn.commit()
    finally:
        conn.close()
