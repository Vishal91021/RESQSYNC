from conftest import login_as


def test_resource_crud_and_filtering(client):
    # Verify seeded resources exist
    initial = client.get("/api/resources")
    assert initial.status_code == 200
    assert len(initial.get_json()["resources"]) == 6

    # Create resource
    create_res = client.post(
        "/api/resources",
        json={
            "name": "Solar Floodlight Towers",
            "resource_type": "Power & Generators",
            "quantity": 10,
            "location": "Sector 3 Staging Hub",
            "organization": "Metro Engineering Relief",
            "availability": "Available",
        },
    )
    assert create_res.status_code == 201
    created = create_res.get_json()["resource"]
    assert created["resource_type"] == "Power & Generators"
    assert created["quantity"] == 10
    assert created["availability"] == "Available"
    assert created["updated_at"]

    # Search & filter
    filtered = client.get("/api/resources?availability=Available&q=Solar")
    assert filtered.status_code == 200
    assert any(r["id"] == created["id"] for r in filtered.get_json()["resources"])

    # Edit resource
    edit_res = client.put(
        f"/api/resources/{created['id']}",
        json={
            "quantity": 6,
            "location": "Sector 4 Harbor Underpass",
            "organization": "Harbor Response Corps",
            "availability": "Assigned",
        },
    )
    assert edit_res.status_code == 200
    updated = edit_res.get_json()["resource"]
    assert updated["quantity"] == 6
    assert updated["location"] == "Sector 4 Harbor Underpass"
    assert updated["organization"] == "Harbor Response Corps"
    assert updated["availability"] == "Assigned"

    # Delete resource
    del_res = client.delete(f"/api/resources/{created['id']}")
    assert del_res.status_code == 200
    assert del_res.get_json()["deleted_id"] == created["id"]

    after_del = client.get("/api/resources?q=Solar")
    assert len(after_del.get_json()["resources"]) == 0


def test_resource_validation_and_citizen_block(client):
    bad_qty = client.post(
        "/api/resources",
        json={
            "name": "Bad Kit",
            "resource_type": "Medical Supplies",
            "quantity": -5,
            "location": "Depot",
            "organization": "Org",
        },
    )
    assert bad_qty.status_code == 400

    citizen_token = login_as(client, "citizen@resqsync.org")
    blocked = client.delete(
        "/api/resources/1",
        headers={"Authorization": f"Bearer {citizen_token}"},
    )
    assert blocked.status_code == 403
