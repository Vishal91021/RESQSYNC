import math
import re
from datetime import datetime, timezone
from flask import request
from src.utils.errors import ValidationError

EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def now_utc() -> str:
    """Return ISO-8601 UTC timestamp string."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_json_object(allow_empty: bool = True) -> dict:
    """Parse Flask JSON request body and ensure it is a JSON object (dict)."""
    if not request.data or not request.data.strip():
        return {} if allow_empty else _raise_validation("Request body must be a JSON object")
    data = request.get_json(silent=True)
    if data is None:
        raise ValidationError("Malformed JSON in request body")
    if not isinstance(data, dict):
        raise ValidationError("Request body must be a JSON object")
    return data


def _raise_validation(msg: str):
    raise ValidationError(msg)


def clean_str(value, label: str = "field", allow_none: bool = True) -> str:
    if value is None:
        if allow_none:
            return ""
        raise ValidationError(f"{label} must be a string")
    if not isinstance(value, str):
        raise ValidationError(f"{label} must be a string")
    return value.strip()


def require_str(data: dict, key: str, label: str | None = None, min_len: int = 1) -> str:
    field_label = label or key
    val = clean_str(data.get(key), field_label, allow_none=True)
    if len(val) < min_len:
        raise ValidationError(f"{field_label} is required")
    return val


def validate_email(raw_email) -> str:
    email = clean_str(raw_email, "email", allow_none=True).lower()
    if not email or not EMAIL_REGEX.match(email):
        raise ValidationError("A valid email address is required")
    return email


def validate_int(value, label: str = "value", min_val: int | None = None, max_val: int | None = None) -> int:
    if isinstance(value, bool):
        raise ValidationError(f"{label} must be an integer")
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"{label} must be an integer") from exc
    if min_val is not None and parsed < min_val:
        raise ValidationError(f"{label} must be at least {min_val}")
    if max_val is not None and parsed > max_val:
        raise ValidationError(f"{label} must be at most {max_val}")
    return parsed


def validate_positive_int(value, label: str = "value") -> int:
    return validate_int(value, label=label, min_val=1)


def validate_non_negative_int(value, label: str = "value") -> int:
    return validate_int(value, label=label, min_val=0)


def validate_finite_float(
    value, label: str = "value", min_val: float | None = None, max_val: float | None = None
) -> float:
    if isinstance(value, bool):
        raise ValidationError(f"{label} must be a number")
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"{label} must be a valid number") from exc
    if not math.isfinite(parsed):
        raise ValidationError(f"{label} must be a finite number")
    if min_val is not None and parsed < min_val:
        raise ValidationError(f"{label} must be >= {min_val}")
    if max_val is not None and parsed > max_val:
        raise ValidationError(f"{label} must be <= {max_val}")
    return parsed


def validate_choice(raw, allowed: dict[str, str], label: str) -> str:
    key = clean_str(raw, label, allow_none=True).lower()
    if key not in allowed:
        raise ValidationError(
            f"Invalid {label}. Must be one of: {', '.join(allowed.values())}"
        )
    return allowed[key]
