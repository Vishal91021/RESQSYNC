from conftest import login_as


def test_organizations_crud_and_validation(client):
    list_res = client.get("/api/organizations")
    assert list_res.status_code == 200
    assert len(list_res.get_json()["organizations"]) == 5

    create_res = client.post(
        "/api/organizations",
        json={
            "name": "Coastal Aid Foundation",
            "org_type": "NGO",
            "contact_email": "ops@coastalaid.example",
            "contact_phone": "+91-80-2221-9900",
            "headquarters": "Sector 8 Dock",
            "status": "Active",
        },
    )
    assert create_res.status_code == 201
    org = create_res.get_json()["organization"]
    assert org["name"] == "Coastal Aid Foundation"

    # Duplicate organization rejected with 409
    dup_res = client.post(
        "/api/organizations",
        json={"name": "Coastal Aid Foundation", "org_type": "NGO"},
    )
    assert dup_res.status_code == 409

    # Update organization
    upd_res = client.put(
        f"/api/organizations/{org['id']}",
        json={"status": "Standby", "headquarters": "Sector 9 Annex"},
    )
    assert upd_res.status_code == 200
    assert upd_res.get_json()["organization"]["status"] == "Standby"

    # Delete organization
    del_res = client.delete(f"/api/organizations/{org['id']}")
    assert del_res.status_code == 200


def test_users_and_roles_rbac_management(client):
    roles_res = client.get("/api/roles")
    assert roles_res.status_code == 200
    role_names = [r["role"] for r in roles_res.get_json()["roles"]]
    assert "Coordinator" in role_names
    assert "Organization / Resource Manager" in role_names
    assert "Viewer" in role_names

    # Unauthenticated user list rejected (401)
    assert client.get("/api/users").status_code == 401

    # Citizen role rejected (403)
    citizen_token = login_as(client, "citizen@resqsync.org")
    assert (
        client.get("/api/users", headers={"Authorization": f"Bearer {citizen_token}"}).status_code
        == 403
    )

    # Admin can create a Coordinator linked to organization #1
    admin_token = login_as(client, "admin@resqsync.org")
    headers = {"Authorization": f"Bearer {admin_token}"}
    create_user = client.post(
        "/api/users",
        json={
            "name": "Jordan Lee",
            "email": "jordan.coord@resqsync.example",
            "password": "Password123",
            "role": "Coordinator",
            "organization_id": 1,
        },
        headers=headers,
    )
    assert create_user.status_code == 201
    created = create_user.get_json()["user"]
    assert created["role"] == "Coordinator"
    assert created["organization_name"] == "Metro Health Corps"

    # Newly created Coordinator can log in and query /api/users
    coord_token = login_as(client, "jordan.coord@resqsync.example", "Password123")
    users_res = client.get("/api/users", headers={"Authorization": f"Bearer {coord_token}"})
    assert users_res.status_code == 200

    # Admin disables Jordan -> login returns 403
    disable_res = client.patch(
        f"/api/users/{created['id']}",
        json={"is_active": False},
        headers=headers,
    )
    assert disable_res.status_code == 200
    assert disable_res.get_json()["user"]["is_active"] == 0

    disabled_login = client.post(
        "/api/auth/login",
        json={"email": "jordan.coord@resqsync.example", "password": "Password123"},
    )
    assert disabled_login.status_code == 403


def test_incident_needs_allocations_activity_logs_and_cors(client):
    # Incident needs CRUD
    list_needs = client.get("/api/incidents/1/needs")
    assert list_needs.status_code == 200
    assert len(list_needs.get_json()["needs"]) >= 1

    create_need = client.post(
        "/api/incidents/1/needs",
        json={
            "resource_type": "Power & Generators",
            "item_name": "Floodlight Towers",
            "quantity_needed": 3,
            "unit": "towers",
            "urgency": "High",
        },
    )
    assert create_need.status_code == 201
    need = create_need.get_json()["need"]
    assert need["status"] == "Open"

    patch_need = client.patch(
        f"/api/incident-needs/{need['id']}",
        json={"status": "Fulfilled"},
    )
    assert patch_need.status_code == 200
    assert patch_need.get_json()["need"]["status"] == "Fulfilled"

    del_need = client.delete(f"/api/incident-needs/{need['id']}")
    assert del_need.status_code == 200

    # Allocation suggestions & decisions API
    sugg = client.get("/api/allocations/suggestions?incident_id=3&required_quantity=5")
    assert sugg.status_code == 200
    assert sugg.get_json()["status"] == "Match Available"

    # Activity logs API
    logs_res = client.get("/api/activity-logs?limit=20")
    assert logs_res.status_code == 200
    assert len(logs_res.get_json()["logs"]) >= 4

    # CORS preflight check
    cors_res = client.options(
        "/api/incidents",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert cors_res.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
