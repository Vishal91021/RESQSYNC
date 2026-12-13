import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


class Config:
    SECRET_KEY = os.environ.get("RESQSYNC_SECRET_KEY", "resqsync-dev-secret-change-in-prod")
    JWT_EXPIRATION_HOURS = int(os.environ.get("RESQSYNC_JWT_HOURS", "24"))
    DATABASE_PATH = os.environ.get(
        "RESQSYNC_DB_PATH",
        str(BASE_DIR / "instance" / "resqsync.db"),
    )
    AUTO_SEED = os.environ.get("RESQSYNC_AUTO_SEED", "true").lower() == "true"
    CORS_ORIGINS = os.environ.get("RESQSYNC_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    LOGIN_ACCOUNT_MAX_ATTEMPTS = int(os.environ.get("RESQSYNC_LOGIN_ACCOUNT_MAX_ATTEMPTS", "10"))
    LOGIN_IP_MAX_ATTEMPTS = int(os.environ.get("RESQSYNC_LOGIN_IP_MAX_ATTEMPTS", "20"))
    LOGIN_WINDOW_SECONDS = int(os.environ.get("RESQSYNC_LOGIN_WINDOW_SECONDS", "900"))
    LOGIN_LOCKOUT_SECONDS = int(os.environ.get("RESQSYNC_LOGIN_LOCKOUT_SECONDS", "900"))
    TRUSTED_PROXY_COUNT = int(os.environ.get("RESQSYNC_TRUSTED_PROXY_COUNT", "0"))


class TestConfig(Config):
    TESTING = True
    SECRET_KEY = "test-secret-key"
    AUTO_SEED = False
