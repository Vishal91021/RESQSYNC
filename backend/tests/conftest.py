import sys
from pathlib import Path
import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import create_app
from config import TestConfig
from src.db.seed import seed_database


@pytest.fixture()
def app(tmp_path):
    db_file = tmp_path / "test_resqsync.db"

    class LocalTestConfig(TestConfig):
        DATABASE_PATH = str(db_file)
        AUTO_SEED = False

    application = create_app(LocalTestConfig)
    seed_database(str(db_file))
    yield application


@pytest.fixture()
def client(app):
    return app.test_client()


def login_as(client, email: str, password: str = "resqsync123") -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.get_json()["token"]
