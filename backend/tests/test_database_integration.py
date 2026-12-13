from src.db.connection import create_connection, init_db


REQUIRED_TABLES = {
    "users",
    "organizations",
    "incidents",
    "incident_needs",
    "resources",
    "responder_units",
    "rescue_teams",
    "shelters",
    "dispatches",
    "allocations",
    "coordinator_decisions",
    "incident_logs",
    "activity_logs",
}


def test_required_tables_and_pragmas_present(app):
    db_path = app.config["DATABASE_PATH"]
    conn = create_connection(db_path)
    try:
        fk_enabled = conn.execute("PRAGMA foreign_keys;").fetchone()[0]
        assert fk_enabled == 1

        tables = {
            r["name"]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchall()
        }
        assert REQUIRED_TABLES.issubset(tables)
    finally:
        conn.close()


def test_init_db_is_non_destructive_to_existing_records(app):
    db_path = app.config["DATABASE_PATH"]
    conn = create_connection(db_path)
    try:
        before_counts = {
            t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
            for t in REQUIRED_TABLES
        }
    finally:
        conn.close()

    # Re-running init_db must preserve every existing record
    init_db(db_path)

    conn = create_connection(db_path)
    try:
        after_counts = {
            t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
            for t in REQUIRED_TABLES
        }
    finally:
        conn.close()

    assert after_counts == before_counts
