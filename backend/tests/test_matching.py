def test_advisory_resource_matching_excludes_unavailable_and_insufficient(client):
    # Incident 3 is Flood ("Flash Flooding at Harbor Underpass") with Verified High urgency
    res = client.get("/api/resources/match?incident_id=3&required_quantity=5")
    assert res.status_code == 200
    data = res.get_json()

    assert data["advisory_only"] is True
    assert data["status"] == "Match Available"
    assert data["excluded_summary"]["unavailable_or_assigned"] == 3  # 2 Assigned, 1 Unavailable

    recs = data["recommendations"]
    assert len(recs) >= 2
    # Every recommendation must strictly be Available and have quantity >= 5
    for item in recs:
        assert item["resource"]["availability"] == "Available"
        assert item["resource"]["quantity"] >= 5
        assert len(item["criteria"]) == 6
        assert sum(c["score"] for c in item["criteria"]) == item["total_score"]

    # Swift-Water Rescue Boats (qty 7, Rescue Equipment) should rank #1 for Flood
    assert recs[0]["resource"]["name"] == "Swift-Water Rescue Boats"
    assert recs[0]["rank"] == 1


def test_no_match_available_when_quantity_insufficient(client):
    res = client.get("/api/resources/match?incident_id=1&required_quantity=999")
    assert res.status_code == 200
    data = res.get_json()

    assert data["status"] == "No Match Available"
    assert data["recommendations"] == []
    assert data["excluded_summary"]["insufficient_quantity"] >= 1


def test_coordinator_urgency_and_advisory_read_only(client):
    # Compare Incident 1 (Verified Critical) vs Incident 5 (New High) urgency score
    ver_res = client.get("/api/resources/match?incident_id=1&required_quantity=1").get_json()
    new_res = client.get("/api/resources/match?incident_id=5&required_quantity=1").get_json()

    ver_urgency = next(
        c for c in ver_res["recommendations"][0]["criteria"] if c["key"] == "urgency"
    )
    new_urgency = next(
        c for c in new_res["recommendations"][0]["criteria"] if c["key"] == "urgency"
    )
    assert ver_urgency["score"] > new_urgency["score"]

    # Matching must never alter resource availability or dispatch records
    resources_after = client.get("/api/resources").get_json()["resources"]
    assert all(
        r["availability"] == "Available"
        for r in resources_after
        if r["name"] == "Trauma Medical Kits"
    )
    dispatches_after = client.get("/api/dispatches").get_json()["dispatches"]
    assert len(dispatches_after) == 3  # Only initial seeded active dispatches
