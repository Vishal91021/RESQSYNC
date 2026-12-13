import re
import sqlite3
from datetime import datetime, timezone
from src.services.dispatch_service import haversine_km

DEFAULT_RESOURCE_LAT = 12.9716
DEFAULT_RESOURCE_LNG = 77.5946

CATEGORY_RESOURCE_AFFINITY = {
    "Fire": {
        "primary": {"Rescue Equipment", "Medical Supplies", "Power & Generators", "Communications"},
        "secondary": {"Transport Vehicles", "Food & Water"},
    },
    "Flood": {
        "primary": {"Rescue Equipment", "Food & Water", "Shelter Kits", "Power & Generators"},
        "secondary": {"Medical Supplies", "Communications", "Transport Vehicles"},
    },
    "Earthquake": {
        "primary": {"Rescue Equipment", "Medical Supplies", "Shelter Kits", "Power & Generators", "Communications"},
        "secondary": {"Food & Water", "Transport Vehicles"},
    },
    "Building Collapse": {
        "primary": {"Rescue Equipment", "Medical Supplies", "Power & Generators", "Communications"},
        "secondary": {"Transport Vehicles", "Shelter Kits"},
    },
    "Accident": {
        "primary": {"Medical Supplies", "Rescue Equipment", "Transport Vehicles"},
        "secondary": {"Communications", "Power & Generators"},
    },
    "medical": {
        "primary": {"Medical Supplies", "Transport Vehicles"},
        "secondary": {"Power & Generators", "Communications"},
    },
    "fire": {
        "primary": {"Rescue Equipment", "Medical Supplies", "Power & Generators"},
        "secondary": {"Communications", "Transport Vehicles"},
    },
    "flood": {
        "primary": {"Rescue Equipment", "Food & Water", "Shelter Kits"},
        "secondary": {"Medical Supplies", "Power & Generators"},
    },
    "rescue": {
        "primary": {"Rescue Equipment", "Medical Supplies"},
        "secondary": {"Power & Generators", "Communications"},
    },
    "hazmat": {
        "primary": {"Rescue Equipment", "Medical Supplies", "Communications"},
        "secondary": {"Power & Generators"},
    },
    "infrastructure": {
        "primary": {"Power & Generators", "Rescue Equipment", "Communications"},
        "secondary": {"Transport Vehicles", "Food & Water"},
    },
}

STOPWORDS = {
    "the", "and", "for", "with", "near", "from", "into", "area", "sector",
    "unit", "units", "team", "teams", "need", "needs", "required",
}


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {w for w in words if len(w) >= 3 and w not in STOPWORDS}


def _parse_iso_utc(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        cleaned = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def _evaluate_capability(incident: dict, resource: dict) -> tuple[int, str]:
    category = incident.get("category") or ""
    affinity = CATEGORY_RESOURCE_AFFINITY.get(
        category,
        CATEGORY_RESOURCE_AFFINITY.get(category.lower(), {"primary": set(), "secondary": set()}),
    )
    res_type = resource.get("resource_type") or ""
    is_primary = res_type in affinity["primary"]
    is_secondary = res_type in affinity["secondary"]

    needs_tokens = _tokenize(incident.get("reported_needs", ""))
    context_tokens = _tokenize(
        f"{incident.get('title', '')} {incident.get('description', '')}"
    )
    res_tokens = _tokenize(f"{resource.get('name', '')} {res_type}")

    needs_overlap = sorted(needs_tokens & res_tokens)
    context_overlap = sorted(context_tokens & res_tokens)

    if needs_overlap and (is_primary or is_secondary):
        return (
            35,
            f"Matches reported needs ({', '.join(needs_overlap)}) and {category} response protocol ({res_type}).",
        )
    if needs_overlap:
        return (
            30,
            f"Directly matches reported needs ({', '.join(needs_overlap)}) via {res_type}.",
        )
    if is_primary:
        extra = f" (keywords: {', '.join(context_overlap)})" if context_overlap else ""
        return (
            26,
            f"Primary resource type ({res_type}) for {category} incidents{extra}.",
        )
    if is_secondary or context_overlap:
        return (
            15,
            f"Secondary support match ({res_type}) for {category} operations.",
        )
    return 0, f"Resource type ({res_type}) does not match {category} or reported needs."


def _evaluate_distance(distance_km: float) -> tuple[int, str]:
    if distance_km <= 2.0:
        return 15, f"Very close proximity ({distance_km} km from incident)."
    if distance_km <= 5.0:
        return 12, f"Nearby staging location ({distance_km} km away)."
    if distance_km <= 10.0:
        return 9, f"Moderate transit distance ({distance_km} km away)."
    if distance_km <= 20.0:
        return 5, f"Extended sector distance ({distance_km} km away)."
    return 2, f"Distant staging depot ({distance_km} km away)."


def _evaluate_coordinator_urgency(incident: dict) -> tuple[int, str]:
    ver = incident.get("verification_status") or "New"
    prio = incident.get("priority") or (incident.get("severity") or "medium").capitalize()

    if ver == "Duplicate":
        return 1, f"Incident marked Duplicate ({prio} priority) — confirm primary incident before allocation."
    if ver == "Verified" and prio in ("Critical", "High"):
        return 10, f"Coordinator-verified {prio} urgency — highest advisory priority."
    if ver == "Verified":
        return 8, f"Coordinator-verified incident ({prio} priority)."
    if ver == "Under Review":
        return 6, f"Under coordinator review ({prio} priority) — confirm scope prior to allocation."
    return 4, f"Unverified report ({ver}, {prio} priority) — awaiting coordinator verification."


def _evaluate_freshness(updated_at: str | None) -> tuple[int, int, str, str]:
    dt = _parse_iso_utc(updated_at)
    if dt is None:
        return 2, 9999, "Unknown", "Last update timestamp missing or unparseable."

    age_minutes = max(0, int((datetime.now(timezone.utc) - dt).total_seconds() // 60))
    if age_minutes <= 30:
        return 10, age_minutes, "Fresh", f"Updated {age_minutes}m ago (fresh inventory status)."
    if age_minutes <= 120:
        return 8, age_minutes, "Recent", f"Updated {age_minutes}m ago (recent inventory status)."
    if age_minutes <= 1440:
        hours = round(age_minutes / 60.0, 1)
        return 5, age_minutes, "Aging", f"Updated {hours}h ago (aging — confirm stock before dispatch)."
    hours = round(age_minutes / 60.0, 1)
    return 2, age_minutes, "Stale", f"Updated {hours}h ago (stale — verify availability manually)."


def match_resources_for_incident(
    conn: sqlite3.Connection,
    incident_row: sqlite3.Row,
    required_quantity: int = 1,
) -> dict:
    """
    Pure advisory, rule-based resource matching engine.
    Evaluates capability, availability, quantity, distance, coordinator urgency, and freshness.
    Never modifies database state or dispatches emergency teams.
    """
    incident = dict(incident_row)
    req_qty = max(1, int(required_quantity))

    rows = conn.execute("SELECT * FROM resources ORDER BY id ASC").fetchall()

    excluded = {
        "unavailable_or_assigned": 0,
        "insufficient_quantity": 0,
        "capability_mismatch": 0,
    }
    scored = []

    for row in rows:
        res = dict(row)

        # Rule 2 (Hard Gate): Exclude Unavailable or Assigned resources
        if res.get("availability") != "Available":
            excluded["unavailable_or_assigned"] += 1
            continue

        # Rule 3 (Hard Gate): Exclude insufficient quantities
        qty = int(res.get("quantity") or 0)
        if qty < req_qty or qty <= 0:
            excluded["insufficient_quantity"] += 1
            continue

        # Rule 1: Capability match
        cap_score, cap_note = _evaluate_capability(incident, res)
        if cap_score == 0:
            excluded["capability_mismatch"] += 1
            continue

        # Rule 2 score (already verified Available)
        avail_score = 15
        avail_note = "Resource status is Available."

        # Rule 3 score (sufficient quantity + headroom)
        if qty >= req_qty * 2:
            qty_score = 15
            qty_note = f"Quantity {qty} provides >=2x headroom for required {req_qty}."
        else:
            qty_score = 11
            qty_note = f"Quantity {qty} meets required {req_qty}."

        # Rule 4: Distance from incident
        res_lat = float(res.get("latitude") if res.get("latitude") is not None else DEFAULT_RESOURCE_LAT)
        res_lng = float(res.get("longitude") if res.get("longitude") is not None else DEFAULT_RESOURCE_LNG)
        dist_km = haversine_km(
            float(incident["latitude"]),
            float(incident["longitude"]),
            res_lat,
            res_lng,
        )
        dist_score, dist_note = _evaluate_distance(dist_km)

        # Rule 5: Coordinator-reviewed urgency
        urgency_score, urgency_note = _evaluate_coordinator_urgency(incident)

        # Rule 6: Information freshness
        fresh_score, age_minutes, freshness_label, fresh_note = _evaluate_freshness(
            res.get("updated_at")
        )

        total_score = cap_score + avail_score + qty_score + dist_score + urgency_score + fresh_score
        criteria = [
            {"key": "capability", "label": "Capability Match", "score": cap_score, "max_score": 35, "explanation": cap_note},
            {"key": "availability", "label": "Resource Availability", "score": avail_score, "max_score": 15, "explanation": avail_note},
            {"key": "quantity", "label": "Sufficient Quantity", "score": qty_score, "max_score": 15, "explanation": qty_note},
            {"key": "distance", "label": "Distance from Incident", "score": dist_score, "max_score": 15, "explanation": dist_note},
            {"key": "urgency", "label": "Coordinator-Reviewed Urgency", "score": urgency_score, "max_score": 10, "explanation": urgency_note},
            {"key": "freshness", "label": "Information Freshness", "score": fresh_score, "max_score": 10, "explanation": fresh_note},
        ]

        scored.append({
            "resource": res,
            "total_score": total_score,
            "max_score": 100,
            "distance_km": dist_km,
            "age_minutes": age_minutes,
            "freshness_label": freshness_label,
            "criteria": criteria,
            "summary": f"{cap_note} {dist_note} {fresh_note}",
        })

    scored.sort(key=lambda item: (-item["total_score"], item["distance_km"], -item["resource"]["quantity"]))

    for idx, item in enumerate(scored, start=1):
        item["rank"] = idx

    status_label = "Match Available" if scored else "No Match Available"
    return {
        "advisory_only": True,
        "advisory_notice": (
            "Advisory only: recommendations support human coordinators and never autonomously "
            "dispatch emergency teams or allocate resources."
        ),
        "incident": {
            "id": incident["id"],
            "title": incident["title"],
            "category": incident["category"],
            "priority": incident.get("priority") or (incident.get("severity") or "medium").capitalize(),
            "verification_status": incident.get("verification_status") or "New",
            "location": incident.get("address") or "",
            "reported_needs": incident.get("reported_needs") or "",
        },
        "required_quantity": req_qty,
        "status": status_label,
        "recommendations": scored,
        "excluded_summary": excluded,
    }
