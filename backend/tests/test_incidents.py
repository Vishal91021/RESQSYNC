from conftest import login_as


def test_create_search_edit_and_delete_incident(client):
    create_res = client.post(
        "/api/incidents",
        json={
            "title": "Apartment Gas Fire",
            "description": "Smoke visible on 3rd floor.",
            "category": "Fire",
            "location": "Sector 9, Oak Avenue",
            "reported_needs": "2 Fire Engines, 1 Ambulance",
            "priority": "Critical",
            "verification_status": "New",
        },
    )
    assert create_res.status_code == 201
    incident = create_res.get_json()["incident"]
    assert incident["category"] == "Fire"
    assert incident["priority"] == "Critical"
    assert incident["verification_status"] == "New"
    assert incident["reported_needs"] == "2 Fire Engines, 1 Ambulance"
    assert incident["location"] == "Sector 9, Oak Avenue"

    # Search and filter by category, priority, verification_status, and q
    list_res = client.get(
        "/api/incidents?category=Fire&priority=Critical&verification_status=New&q=Oak"
    )
    assert list_res.status_code == 200
    items = list_res.get_json()["incidents"]
    assert any(item["id"] == incident["id"] for item in items)

    # Edit incident via PUT
    edit_res = client.put(
        f"/api/incidents/{incident['id']}",
        json={
            "title": "Apartment Gas Fire (Contained)",
            "category": "Building Collapse",
            "location": "Sector 9, Oak Avenue Block B",
            "description": "Structural inspection requested after blaze.",
            "reported_needs": "Rescue Squad, Structural Engineer",
            "priority": "High",
            "verification_status": "Verified",
        },
    )
    assert edit_res.status_code == 200
    updated = edit_res.get_json()["incident"]
    assert updated["title"] == "Apartment Gas Fire (Contained)"
    assert updated["category"] == "Building Collapse"
    assert updated["priority"] == "High"
    assert updated["verification_status"] == "Verified"
    assert updated["reported_needs"] == "Rescue Squad, Structural Engineer"

    # Delete incident
    del_res = client.delete(f"/api/incidents/{incident['id']}")
    assert del_res.status_code == 200
    assert del_res.get_json()["deleted_id"] == incident["id"]

    # Confirm deleted
    get_after = client.get(f"/api/incidents/{incident['id']}")
    assert get_after.status_code == 404


def test_citizen_role_blocked_from_editing_or_deleting_incident(client):
    citizen_token = login_as(client, "citizen@resqsync.org")
    headers = {"Authorization": f"Bearer {citizen_token}"}

    patch_res = client.patch("/api/incidents/1", json={"verification_status": "Verified"}, headers=headers)
    assert patch_res.status_code == 403

    del_res = client.delete("/api/incidents/1", headers=headers)
    assert del_res.status_code == 403

    dispatcher_token = login_as(client, "dispatcher@resqsync.org")
    auth_res = client.patch(
        "/api/incidents/5",
        json={"verification_status": "Under Review", "note": "Verification check started."},
        headers={"Authorization": f"Bearer {dispatcher_token}"},
    )
    assert auth_res.status_code == 200
    assert auth_res.get_json()["incident"]["verification_status"] == "Under Review"
