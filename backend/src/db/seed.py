from datetime import datetime, timedelta, timezone
from werkzeug.security import generate_password_hash
from src.db.connection import create_connection


def _utc_offset(minutes_ago: int) -> str:
    dt = datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _seed_organizations_if_empty(conn) -> bool:
    existing = conn.execute("SELECT COUNT(*) FROM organizations").fetchone()[0]
    if existing > 0:
        return False

    orgs = [
        ("Metro Health Corps", "Medical", "dispatch@metrohealth.example", "+91-80-2221-1001", "Cubbon Medical Annex", "Active"),
        ("Municipal Fire Directorate", "Fire & Rescue", "ops@firedept.example", "+91-80-2221-1002", "Peenya North Yard", "Active"),
        ("Harbor Rescue Volunteers", "Volunteer", "team@harborrescue.example", "+91-80-2221-1003", "Dairy Circle Bay", "Active"),
        ("Civic Power Grid Unit", "Utility", "grid@civicpower.example", "+91-80-2221-1004", "Yeshwanthpur Yard", "Active"),
        ("Relief Water Alliance", "NGO", "relief@wateralliance.example", "+91-80-2221-1005", "HAL Staging Zone", "Active"),
    ]
    conn.executemany(
        """
        INSERT INTO organizations (name, org_type, contact_email, contact_phone, headquarters, status)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        orgs,
    )
    return True


def _seed_incident_needs_if_empty(conn) -> bool:
    existing = conn.execute("SELECT COUNT(*) FROM incident_needs").fetchone()[0]
    if existing > 0:
        return False

    inc_rows = conn.execute("SELECT id, title FROM incidents ORDER BY id ASC").fetchall()
    if not inc_rows:
        return False

    by_title = {r["title"]: r["id"] for r in inc_rows}
    needs = []
    if "Multi-Vehicle Collision on Outer Ring Rd" in by_title:
        needs.append((by_title["Multi-Vehicle Collision on Outer Ring Rd"], "Medical Supplies", "Trauma Medical Kits", 6, "kits", "Critical", "Open", "Immediate roadside stabilization"))
    if "Warehouse Electrical Fire — North Yard" in by_title:
        needs.append((by_title["Warehouse Electrical Fire — North Yard"], "Power & Generators", "Mobile Diesel Generators (50kVA)", 2, "units", "High", "Open", "Perimeter lighting & cooling pumps"))
    if "Flash Flooding at Harbor Underpass" in by_title:
        needs.append((by_title["Flash Flooding at Harbor Underpass"], "Rescue Equipment", "Swift-Water Rescue Boats", 3, "boats", "High", "Open", "Commuter extraction from flooded tunnel"))
    if "Partial Scaffolding & Masonry Collapse" in by_title:
        needs.append((by_title["Partial Scaffolding & Masonry Collapse"], "Rescue Equipment", "Hydraulic Shoring & Extraction Gear", 4, "sets", "High", "Open", "Facade stabilization"))
    if "Seismic Tremor Cracks — Logistics Depot" in by_title:
        needs.append((by_title["Seismic Tremor Cracks — Logistics Depot"], "Medical Supplies", "Trauma Medical Kits", 4, "kits", "Medium", "Open", "Standby triage post"))

    if needs:
        conn.executemany(
            """
            INSERT INTO incident_needs (
                incident_id, resource_type, item_name, quantity_needed, unit, urgency, status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            needs,
        )
        return True
    return False


def _seed_activity_logs_if_empty(conn) -> bool:
    existing = conn.execute("SELECT COUNT(*) FROM activity_logs").fetchone()[0]
    if existing > 0:
        return False

    entries = [
        ("system", None, None, "System", "seed_initialized", "RESQSYNC platform baseline tables initialized.", _utc_offset(60)),
        ("organization", 1, None, "System", "organization_registered", "Registered Metro Health Corps as active Medical partner.", _utc_offset(50)),
        ("incident", 1, None, "Rohan Mehta", "incident_reported", "Reported Multi-Vehicle Collision on Outer Ring Rd.", _utc_offset(48)),
        ("resource", 1, None, "Metro Health Corps", "resource_verified", "Verified 46 Trauma Medical Kits available at Cubbon Staging Annex.", _utc_offset(14)),
    ]
    conn.executemany(
        """
        INSERT INTO activity_logs (entity_type, entity_id, actor_id, actor_name, action, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        entries,
    )
    return True


def _seed_resources_if_empty(conn) -> bool:
    existing = conn.execute("SELECT COUNT(*) FROM resources").fetchone()[0]
    if existing > 0:
        return False

    resources = [
        ("Trauma Medical Kits", "Medical Supplies", 46, "Cubbon Staging Annex", 12.9665, 77.5865, "Metro Health Corps", "Available", _utc_offset(14), _utc_offset(120)),
        ("Swift-Water Rescue Boats", "Rescue Equipment", 7, "Dairy Circle Logistics Bay", 12.9412, 77.6115, "Harbor Rescue Volunteers", "Available", _utc_offset(22), _utc_offset(180)),
        ("Mobile Diesel Generators (50kVA)", "Power & Generators", 12, "Yeshwanthpur Municipal Yard", 12.9895, 77.5642, "Civic Power Grid Unit", "Assigned", _utc_offset(8), _utc_offset(200)),
        ("Potable Water Tankers (5000L)", "Food & Water", 5, "HAL Old Airport Staging Zone", 12.9692, 77.6518, "Relief Water Alliance", "Available", _utc_offset(35), _utc_offset(240)),
        ("Portable Satellite Comms Kits", "Communications", 9, "Central Command HQ", 12.9716, 77.5946, "Emergency Comms Network", "Assigned", _utc_offset(19), _utc_offset(300)),
        ("Modular Family Shelter Tents", "Shelter Kits", 0, "Whitefield Reserve Depot", 12.9852, 77.7362, "Civic Housing Relief", "Unavailable", _utc_offset(95), _utc_offset(400)),
    ]
    conn.executemany(
        """
        INSERT INTO resources (
            name, resource_type, quantity, location, latitude, longitude, organization, availability, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        resources,
    )
    return True


def _seed_teams_if_empty(conn) -> bool:
    existing = conn.execute("SELECT COUNT(*) FROM rescue_teams").fetchone()[0]
    if existing > 0:
        return False

    teams = [
        ("Alpha Swift-Water Squad", "Harbor Rescue Volunteers", "Swift-Water Rescue", "Koramangala 4th Block Staging", "Assigned", _utc_offset(12), _utc_offset(180)),
        ("Metro Fire & Hazmat Unit 2", "Municipal Fire Directorate", "Fire Suppression", "Peenya Industrial North Yard", "Assigned", _utc_offset(18), _utc_offset(240)),
        ("Rapid Trauma Response Alpha", "Metro Health Corps", "Trauma & Medical", "Cubbon Medical Annex", "Available", _utc_offset(6), _utc_offset(210)),
        ("Civic Urban Extraction Team", "National Disaster Response Wing", "Urban Search & Rescue", "Indiranagar Civic Hub", "Available", _utc_offset(25), _utc_offset(300)),
        ("North Grid Structural Shoring", "Civic Engineering Corps", "Structural Shoring", "Yeshwanthpur Municipal Yard", "Available", _utc_offset(34), _utc_offset(280)),
        ("Recon Drone Flight 04", "Emergency Comms Network", "Aerial Recon & Comms", "Central Command HQ", "Unavailable", _utc_offset(85), _utc_offset(360)),
    ]
    conn.executemany(
        """
        INSERT INTO rescue_teams (
            team_name, organization, capability, current_location, status, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        teams,
    )
    return True


def seed_database(db_path: str) -> bool:
    """Populate initial realistic emergency coordination data if the database is empty."""
    conn = create_connection(db_path)
    try:
        existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_users > 0:
            changed = any([
                _seed_organizations_if_empty(conn),
                _seed_resources_if_empty(conn),
                _seed_teams_if_empty(conn),
                _seed_incident_needs_if_empty(conn),
                _seed_activity_logs_if_empty(conn),
            ])
            if changed:
                conn.commit()
            return changed

        _seed_organizations_if_empty(conn)

        pw_hash = generate_password_hash("resqsync123")
        users = [
            ("Cmdr. Aarav Rao", "admin@resqsync.org", pw_hash, "admin"),
            ("Elena Vance (Dispatch)", "dispatcher@resqsync.org", pw_hash, "dispatcher"),
            ("Capt. Vikram Nair", "responder@resqsync.org", pw_hash, "responder"),
            ("Lt. Maya Lin", "responder2@resqsync.org", pw_hash, "responder"),
            ("Priya Sharma", "citizen@resqsync.org", pw_hash, "citizen"),
        ]
        conn.executemany(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
            users,
        )

        user_rows = conn.execute("SELECT id, email, name FROM users").fetchall()
        user_by_email = {r["email"]: r for r in user_rows}
        dispatcher = user_by_email["dispatcher@resqsync.org"]
        responder1 = user_by_email["responder@resqsync.org"]
        responder2 = user_by_email["responder2@resqsync.org"]
        citizen = user_by_email["citizen@resqsync.org"]

        units = [
            ("MED-101", "ambulance", "on_scene", 12.9765, 77.5993, 2, responder1["id"]),
            ("MED-102", "ambulance", "available", 12.9352, 77.6245, 2, None),
            ("FIRE-201", "fire_engine", "dispatched", 12.9891, 77.5712, 6, responder2["id"]),
            ("FIRE-202", "fire_engine", "available", 12.9592, 77.6974, 6, None),
            ("RESQ-301", "rescue_squad", "available", 12.9610, 77.6387, 8, None),
            ("RESQ-302", "rescue_squad", "dispatched", 12.9279, 77.6271, 8, None),
            ("POL-401", "police", "available", 12.9784, 77.6408, 4, None),
            ("DRN-501", "drone", "available", 12.9716, 77.5946, 1, None),
        ]
        conn.executemany(
            """
            INSERT INTO responder_units
                (callsign, unit_type, status, latitude, longitude, capacity, leader_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            units,
        )

        incidents = [
            (
                "Multi-Vehicle Collision on Outer Ring Rd",
                "Three-car pileup blocking eastbound lanes near junction; two trapped passengers reported conscious.",
                "Accident",
                "critical",
                "Critical",
                "Verified",
                "2 Trauma Ambulances, Hydraulic Extrication Kit",
                "on_scene",
                12.9762,
                77.5998,
                "MG Road & Cubbon Park Junction, Sector 1",
                "Rohan Mehta",
                "+91-98450-11223",
                citizen["id"],
                _utc_offset(48),
                _utc_offset(12),
                None,
            ),
            (
                "Warehouse Electrical Fire — North Yard",
                "Heavy smoke billowing from packaging facility; adjacent chemical storage drum bay requires cooling perimeter.",
                "Fire",
                "critical",
                "Critical",
                "Verified",
                "2 Fire Engines, Thermal Drone, Foam Suppression",
                "dispatched",
                12.9956,
                77.5521,
                "Peenya Industrial Area Phase 2",
                "Kiran Gowda",
                "+91-98801-44510",
                None,
                _utc_offset(32),
                _utc_offset(18),
                None,
            ),
            (
                "Flash Flooding at Harbor Underpass",
                "Stormwater surge 1.4m deep; stranded commuter van requires swift-water extraction.",
                "Flood",
                "high",
                "High",
                "Verified",
                "Swift-Water Rescue Boat, High-Volume Pump, Blankets",
                "dispatched",
                12.9344,
                77.6198,
                "Koramangala 4th Block Underpass",
                "Ananya Iyer",
                "+91-99002-77890",
                citizen["id"],
                _utc_offset(25),
                _utc_offset(10),
                None,
            ),
            (
                "Partial Scaffolding & Masonry Collapse",
                "Outer facade support buckled during high winds; pedestrian walkway cordoned off pending structural shoring.",
                "Building Collapse",
                "high",
                "High",
                "Under Review",
                "Urban Search & Rescue Squad, Acoustic Sensors, Cranes",
                "triaged",
                12.9718,
                77.6412,
                "Indiranagar 100 Feet Road",
                "Civic Structural Desk",
                "+91-80-2222-1912",
                None,
                _utc_offset(19),
                _utc_offset(15),
                None,
            ),
            (
                "Seismic Tremor Cracks — Logistics Depot",
                "4.1 magnitude localized tremor sensor alert; night-shift staff evacuated to assembly point for inspection.",
                "Earthquake",
                "high",
                "High",
                "New",
                "Structural Inspection Team, Fire Standby, Medical Triage",
                "reported",
                12.9538,
                77.5372,
                "Mysore Road Logistics Park",
                "Facility Safety Desk",
                "+91-97410-33219",
                None,
                _utc_offset(11),
                _utc_offset(11),
                None,
            ),
            (
                "Commercial Kitchen Grease Fire — Tech Tower",
                "Localized hood suppression activated; floor evacuation underway.",
                "Fire",
                "medium",
                "Medium",
                "New",
                "1 Fire Engine, Smoke Ventilation Fan",
                "reported",
                12.9275,
                77.6815,
                "Sarjapur Outer Ring Tech Corridor",
                "Security Desk",
                "+91-96112-88901",
                None,
                _utc_offset(7),
                _utc_offset(7),
                None,
            ),
            (
                "Duplicate Call — Harbor Underpass Surge",
                "Secondary commuter report matching active flood extraction at Koramangala underpass.",
                "Flood",
                "low",
                "Low",
                "Duplicate",
                "Merged with primary underpass response",
                "triaged",
                12.9507,
                77.5848,
                "Koramangala South Approach",
                "Commuter Hotline",
                "+91-98455-61029",
                None,
                _utc_offset(22),
                _utc_offset(20),
                None,
            ),
            (
                "Two-Wheeler Skid & Barrier Impact",
                "Minor roadway collision cleared; rider treated on site and traffic lane reopened.",
                "Accident",
                "medium",
                "Medium",
                "Verified",
                "First-Aid Kit, Traffic Cones",
                "resolved",
                13.0068,
                77.5695,
                "Malleshwaram 8th Cross",
                "Ward Volunteer",
                "+91-94480-19283",
                None,
                _utc_offset(150),
                _utc_offset(65),
                _utc_offset(65),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO incidents (
                title, description, category, severity, priority, verification_status, reported_needs,
                status, latitude, longitude, address, caller_name, caller_phone,
                reported_by, created_at, updated_at, resolved_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            incidents,
        )

        unit_by_callsign = {
            r["callsign"]: r["id"]
            for r in conn.execute("SELECT id, callsign FROM responder_units").fetchall()
        }
        inc_rows = conn.execute("SELECT id, title FROM incidents ORDER BY id").fetchall()
        inc_by_title = {r["title"]: r["id"] for r in inc_rows}

        dispatches = [
            (
                inc_by_title["Multi-Vehicle Collision on Outer Ring Rd"],
                unit_by_callsign["MED-101"],
                dispatcher["id"],
                "arrived",
                1.4,
                4,
                _utc_offset(44),
                _utc_offset(36),
                None,
            ),
            (
                inc_by_title["Warehouse Electrical Fire — North Yard"],
                unit_by_callsign["FIRE-201"],
                dispatcher["id"],
                "en_route",
                2.2,
                6,
                _utc_offset(28),
                None,
                None,
            ),
            (
                inc_by_title["Flash Flooding at Harbor Underpass"],
                unit_by_callsign["RESQ-302"],
                dispatcher["id"],
                "en_route",
                1.1,
                4,
                _utc_offset(20),
                None,
                None,
            ),
            (
                inc_by_title["Two-Wheeler Skid & Barrier Impact"],
                unit_by_callsign["RESQ-301"],
                dispatcher["id"],
                "cleared",
                6.8,
                14,
                _utc_offset(145),
                _utc_offset(131),
                _utc_offset(65),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO dispatches (
                incident_id, unit_id, assigned_by, status,
                distance_km, eta_minutes, assigned_at, arrived_at, cleared_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            dispatches,
        )

        shelters = [
            (
                "Kanteerava Indoor Relief Hub",
                "Kasturba Road, Sampangi Rama Nagar",
                12.9699,
                77.5933,
                450,
                112,
                "open",
                "Medical cots, potable water, backup solar genset, trauma kit",
                "+91-80-2221-5500",
            ),
            (
                "Koramangala Community Safe Zone",
                "80 Feet Road, Koramangala 4th Block",
                12.9369,
                77.6285,
                220,
                185,
                "open",
                "Dry rations, blankets, mobile charging bank, first-aid station",
                "+91-80-2553-4100",
            ),
            (
                "Indiranagar Civic Triage Center",
                "CMH Road, Indiranagar",
                12.9786,
                77.6371,
                160,
                160,
                "full",
                "Emergency triage beds, oxygen concentrators, pediatric supplies",
                "+91-80-2525-8811",
            ),
            (
                "Yeshwanthpur Transit Shelter",
                "Tumkur Road, Yeshwanthpur",
                13.0235,
                77.5504,
                300,
                64,
                "open",
                "Water tankers, blankets, decontamination showers",
                "+91-80-2337-9040",
            ),
            (
                "Whitefield Relief Annex",
                "ITPL Main Road, Whitefield",
                12.9852,
                77.7362,
                280,
                0,
                "closed",
                "Standby reserve facility — awaiting activation",
                "+91-80-2845-3320",
            ),
        ]
        conn.executemany(
            """
            INSERT INTO shelters (
                name, address, latitude, longitude,
                capacity_total, capacity_used, status, resources_summary, contact_phone
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            shelters,
        )

        logs = [
            (
                inc_by_title["Multi-Vehicle Collision on Outer Ring Rd"],
                citizen["id"],
                citizen["name"],
                "incident_reported",
                "Initial emergency call received with GPS coordinates.",
                _utc_offset(48),
            ),
            (
                inc_by_title["Multi-Vehicle Collision on Outer Ring Rd"],
                dispatcher["id"],
                dispatcher["name"],
                "unit_dispatched",
                "Dispatched MED-101 (1.4 km away, ETA 4 min).",
                _utc_offset(44),
            ),
            (
                inc_by_title["Multi-Vehicle Collision on Outer Ring Rd"],
                responder1["id"],
                responder1["name"],
                "arrived_on_scene",
                "MED-101 arrived on scene and initiated trauma triage.",
                _utc_offset(36),
            ),
            (
                inc_by_title["Warehouse Electrical Fire — North Yard"],
                dispatcher["id"],
                dispatcher["name"],
                "unit_dispatched",
                "Dispatched FIRE-201 to establish cooling perimeter.",
                _utc_offset(28),
            ),
            (
                inc_by_title["Flash Flooding at Harbor Underpass"],
                dispatcher["id"],
                dispatcher["name"],
                "unit_dispatched",
                "Dispatched RESQ-302 with swift-water extraction gear.",
                _utc_offset(20),
            ),
            (
                inc_by_title["Two-Wheeler Skid & Barrier Impact"],
                dispatcher["id"],
                dispatcher["name"],
                "incident_resolved",
                "Roadway reopened; RESQ-301 cleared back to available pool.",
                _utc_offset(65),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO incident_logs (
                incident_id, actor_id, actor_name, action, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            logs,
        )

        _seed_resources_if_empty(conn)
        _seed_teams_if_empty(conn)
        _seed_incident_needs_if_empty(conn)
        _seed_activity_logs_if_empty(conn)
        conn.commit()
        return True
    finally:
        conn.close()
