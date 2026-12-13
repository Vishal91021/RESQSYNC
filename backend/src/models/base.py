import sqlite3


class BaseModel:
    """Shared SQLite row serialization helpers."""

    @staticmethod
    def to_list(rows: list[sqlite3.Row]) -> list[dict]:
        return [dict(r) for r in rows]

    @staticmethod
    def to_dict(row: sqlite3.Row | None) -> dict | None:
        return dict(row) if row is not None else None
