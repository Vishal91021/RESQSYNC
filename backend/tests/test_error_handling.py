from conftest import login_as


def test_malformed_and_wrong_type_inputs_return_400_not_500(client):
    admin_token = login_as(client, "admin@resqsync.org")
    hdr = {"Authorization": f"Bearer {admin_token}"}

    # Optional nullable string fields normalize cleanly instead of throwing 500 AttributeError
    nullable_loc = client.patch("/api/incidents/1", json={"location": None}, headers=hdr)
    assert nullable_loc.status_code == 200

    cases = [
        client.post("/api/auth/register", json=["not-an-object"]),
        client.post("/api/auth/login", data="{bad-json", content_type="application/json"),
        client.post("/api/incidents", json={"title": 123, "latitude": 12, "longitude": 77}),
        client.post("/api/incidents", json={"title": "Test", "latitude": "nan", "longitude": 77}),
        client.patch("/api/incidents/1", json={"status": 123}, headers=hdr),
        client.patch("/api/incidents/1", json={"location": 123}, headers=hdr),
        client.post(
            "/api/units",
            json={"callsign": "X1", "unit_type": "ambulance", "latitude": 12, "longitude": 77, "capacity": "abc"},
            headers=hdr,
        ),
        client.patch("/api/shelters/1", json={"capacity_used": "abc"}, headers=hdr),
        client.patch("/api/shelters/1", json={"capacity_used": None}, headers=hdr),
        client.post("/api/users", json=["bad"], headers=hdr),
        client.patch("/api/users/1", json={"name": 123}, headers=hdr),
        client.post("/api/organizations", json={"name": 123, "org_type": "NGO"}, headers=hdr),
        client.post(
            "/api/resources",
            json={"name": 123, "resource_type": "Medical Supplies", "quantity": 5, "location": "A", "organization": "B"},
            headers=hdr,
        ),
        client.post(
            "/api/teams",
            json={"team_name": 123, "organization": "O", "capability": "C", "current_location": "L"},
            headers=hdr,
        ),
        client.post(
            "/api/incident-needs",
            json={"incident_id": 1, "resource_type": "Medical Supplies", "item_name": 123, "quantity_needed": 2},
            headers=hdr,
        ),
        client.post("/api/activity-logs", json={"entity_type": "incident", "action": "test", "entity_id": "abc"}),
        client.post("/api/resources/decisions", json={"incident_id": 1, "decision_type": "deferred", "notes": 123}),
    ]

    for resp in cases:
        assert resp.status_code == 400, f"Expected 400, got {resp.status_code} ({resp.get_data(as_text=True)})"
        assert "error" in resp.get_json()
