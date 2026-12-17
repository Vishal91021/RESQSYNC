import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def load_env_file(env_path: Path, *, override: bool = False) -> bool:
    """Load KEY=VALUE pairs from a .env file into os.environ without external dependencies."""
    if not env_path.is_file():
        return False

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].strip()
        if "=" not in line:
            continue
        key, raw_val = line.split("=", 1)
        key = key.strip()
        if not key:
            continue
        val = raw_val.strip()
        if len(val) >= 2 and ((val[0] == val[-1] == '"') or (val[0] == val[-1] == "'")):
            val = val[1:-1]
        if override or key not in os.environ:
            os.environ[key] = val
    return True


load_env_file(BASE_DIR / ".env")
load_env_file(BASE_DIR.parent / ".env")


def _parse_int_env(name: str, default: int) -> int:
    raw = (os.environ.get(name) or "").strip()
    if not raw:
        return default
    return int(raw)


class Config:
    SECRET_KEY = os.environ.get("RESQSYNC_SECRET_KEY", "resqsync-dev-secret-change-in-prod")
    JWT_EXPIRATION_HOURS = _parse_int_env("RESQSYNC_JWT_HOURS", 24)
    DATABASE_PATH = os.environ.get(
        "RESQSYNC_DB_PATH",
        str(BASE_DIR / "instance" / "resqsync.db"),
    )
    AUTO_SEED = os.environ.get("RESQSYNC_AUTO_SEED", "true").lower() == "true"
    CORS_ORIGINS = os.environ.get("RESQSYNC_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    LOGIN_ACCOUNT_MAX_ATTEMPTS = _parse_int_env("RESQSYNC_LOGIN_ACCOUNT_MAX_ATTEMPTS", 10)
    LOGIN_IP_MAX_ATTEMPTS = _parse_int_env("RESQSYNC_LOGIN_IP_MAX_ATTEMPTS", 20)
    LOGIN_WINDOW_SECONDS = _parse_int_env("RESQSYNC_LOGIN_WINDOW_SECONDS", 900)
    LOGIN_LOCKOUT_SECONDS = _parse_int_env("RESQSYNC_LOGIN_LOCKOUT_SECONDS", 900)
    TRUSTED_PROXY_COUNT = _parse_int_env("RESQSYNC_TRUSTED_PROXY_COUNT", 0)
    OTP_EXPIRATION_SECONDS = _parse_int_env("RESQSYNC_OTP_EXPIRATION_SECONDS", 300)
    RESET_TOKEN_EXPIRATION_SECONDS = _parse_int_env("RESQSYNC_RESET_TOKEN_EXPIRATION_SECONDS", 600)
    OTP_MAX_VERIFY_ATTEMPTS = _parse_int_env("RESQSYNC_OTP_MAX_VERIFY_ATTEMPTS", 5)
    OTP_SEND_EMAIL_MAX = _parse_int_env("RESQSYNC_OTP_SEND_EMAIL_MAX", 3)
    OTP_SEND_IP_MAX = _parse_int_env("RESQSYNC_OTP_SEND_IP_MAX", 10)
    OTP_VERIFY_EMAIL_MAX = _parse_int_env("RESQSYNC_OTP_VERIFY_EMAIL_MAX", 10)
    OTP_VERIFY_IP_MAX = _parse_int_env("RESQSYNC_OTP_VERIFY_IP_MAX", 20)
    OTP_RATE_WINDOW_SECONDS = _parse_int_env("RESQSYNC_OTP_RATE_WINDOW_SECONDS", 900)
    SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
    SMTP_PORT = _parse_int_env("SMTP_PORT", 587)
    SMTP_EMAIL = os.environ.get("SMTP_EMAIL", "").strip()
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
    SMTP_FROM_NAME = os.environ.get("SMTP_FROM_NAME", "RESQSYNC").strip() or "RESQSYNC"


class TestConfig(Config):
    TESTING = True
    SECRET_KEY = "test-secret-key"
    AUTO_SEED = False
    SMTP_HOST = ""
    SMTP_EMAIL = ""
    SMTP_PASSWORD = ""
