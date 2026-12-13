def test_dynamic_resource_reallocation_demo_scenario(client):
    # Add a secondary suitable Flood resource (Resource B) alongside Swift-Water Rescue Boats (Resource A)
    backup_res = client.post(
        "/api/resources",
        json={
            "name": "High-Volume Dewatering Pumps",
            "resource_type": "Rescue Equipment",
            "quantity": 6,
            "location": "East Relief Depot",
            "latitude": 12.965,
            "longitude": 77.645,
            "organization": "Civic Flood Corps",
            "availability": "Available",
        },
    )
    assert backup_res.status_code == 201
    resource_b_id = backup_res.get_json()["resource"]["id"]

    # Step 1 & 2: Resource A is available and suggested for Incident 3 (Flood)
    initial_match = client.get("/api/resources/match?incident_id=3&required_quantity=5").get_json()
    assert initial_match["status"] == "Match Available"
    top_a = initial_match["recommendations"][0]["resource"]
    assert top_a["name"] == "Swift-Water Rescue Boats"
    resource_a_id = top_a["id"]

    # Step 3, 4, 5 & 7: Coordinator marks Resource A Unavailable -> engine recalculates & suggests Resource B
    realloc_res = client.post(
        "/api/resources/decisions",
        json={
            "incident_id": 3,
            "resource_id": resource_a_id,
            "decision_type": "marked_unavailable",
            "new_availability": "Unavailable",
            "required_quantity": 5,
            "actor_name": "Elena Vance",
            "notes": "Boats diverted to downstream levee breach.",
        },
    )
    assert realloc_res.status_code == 201
    realloc_data = realloc_res.get_json()
    assert realloc_data["decision"]["decision_type"] == "marked_unavailable"
    assert realloc_data["decision"]["recalculated_top_resource"] == "High-Volume Dewatering Pumps"
    assert realloc_data["matching"]["status"] == "Match Available"
    assert realloc_data["matching"]["recommendations"][0]["resource"]["id"] == resource_b_id

    # Exhaust all remaining suitable Flood resources -> Step 6: No Match Available
    current_matching = realloc_data["matching"]
    decisions_count = 1
    while current_matching["recommendations"]:
        next_id = current_matching["recommendations"][0]["resource"]["id"]
        step_res = client.post(
            "/api/resources/decisions",
            json={
                "incident_id": 3,
                "resource_id": next_id,
                "decision_type": "marked_unavailable",
                "required_quantity": 5,
            },
        ).get_json()
        current_matching = step_res["matching"]
        decisions_count += 1
        final_realloc = step_res

    assert final_realloc["matching"]["status"] == "No Match Available"
    assert final_realloc["matching"]["recommendations"] == []
    assert final_realloc["decision"]["recalculated_top_resource"] == "No Match Available"

    # Acknowledge No Match Available & verify all coordinator decisions are recorded
    ack_res = client.post(
        "/api/resources/decisions",
        json={
            "incident_id": 3,
            "decision_type": "no_match_acknowledged",
            "required_quantity": 5,
            "actor_name": "Elena Vance",
            "notes": "Requested mutual-aid pumps from adjacent district.",
        },
    )
    assert ack_res.status_code == 201

    decisions = client.get("/api/resources/decisions?incident_id=3").get_json()["decisions"]
    assert len(decisions) == decisions_count + 1
    assert decisions[0]["decision_type"] == "no_match_acknowledged"

    # Confirm Incident 3 audit log also captured coordinator decisions
    logs = client.get("/api/incidents/3").get_json()["logs"]
    assert any(l["action"] == "coordinator_decision" for l in logs)


def test_matching_refreshes_when_incident_needs_change(client):
    # Incident 5 ("Seismic Tremor Cracks — Logistics Depot", Earthquake)
    before = client.get("/api/resources/match?incident_id=5&required_quantity=1").get_json()
    # Update reported_needs to specifically request Swift-Water Rescue Boats / Rescue Equipment
    client.patch(
        "/api/incidents/5",
        json={"reported_needs": "Swift-Water Rescue Boats and Extrication Gear"},
    )
    after = client.get("/api/resources/match?incident_id=5&required_quantity=1").get_json()
    assert after["recommendations"][0]["resource"]["name"] == "Swift-Water Rescue Boats"
    assert after["incident"]["reported_needs"] == "Swift-Water Rescue Boats and Extrication Gear"
    assert before["recommendations"] != after["recommendations"]
