from conftest import login_as


def test_rescue_team_crud_and_search(client):
    initial = client.get("/api/teams")
    assert initial.status_code == 200
    assert len(initial.get_json()["teams"]) == 6

    # Create team
    create_res = client.post(
        "/api/teams",
        json={
            "team_name": "Delta Canine Search Unit",
            "organization": "Metro Search Alliance",
            "capability": "Urban Search & Rescue",
            "current_location": "Sector 6 Basecamp",
            "status": "Available",
        },
    )
    assert create_res.status_code == 201
    created = create_res.get_json()["team"]
    assert created["team_name"] == "Delta Canine Search Unit"
    assert created["status"] == "Available"
    assert created["updated_at"]

    # Search & filter
    search_res = client.get("/api/teams?status=Available&q=Canine")
    assert search_res.status_code == 200
    assert any(t["id"] == created["id"] for t in search_res.get_json()["teams"])

    # Edit team
    edit_res = client.put(
        f"/api/teams/{created['id']}",
        json={
            "team_name": "Delta Canine Search Unit 1",
            "organization": "Regional Search Corps",
            "capability": "Structural Shoring",
            "current_location": "Sector 9 Collapse Zone",
            "status": "Assigned",
        },
    )
    assert edit_res.status_code == 200
    updated = edit_res.get_json()["team"]
    assert updated["team_name"] == "Delta Canine Search Unit 1"
    assert updated["current_location"] == "Sector 9 Collapse Zone"
    assert updated["status"] == "Assigned"

    # Delete team
    del_res = client.delete(f"/api/teams/{created['id']}")
    assert del_res.status_code == 200
    assert del_res.get_json()["deleted_id"] == created["id"]

    after_del = client.get("/api/teams?q=Canine")
    assert len(after_del.get_json()["teams"]) == 0


def test_rescue_team_validation_and_citizen_block(client):
    bad_req = client.post(
        "/api/teams",
        json={
            "team_name": "",
            "organization": "Org",
            "capability": "Fire Suppression",
            "current_location": "Sector 1",
        },
    )
    assert bad_req.status_code == 400

    citizen_token = login_as(client, "citizen@resqsync.org")
    blocked = client.delete(
        "/api/teams/1",
        headers={"Authorization": f"Bearer {citizen_token}"},
    )
    assert blocked.status_code == 403
