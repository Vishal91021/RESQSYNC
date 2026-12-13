from conftest import login_as


def test_analytics_summary_and_shelter_update(client):
    res = client.get("/api/analytics/summary")
    assert res.status_code == 200
    summary = res.get_json()["summary"]
    assert summary["total_incidents"] == 8
    assert summary["active_incidents"] == 7
    assert summary["total_units"] == 8
    assert summary["total_shelters"] == 5

    dispatcher_token = login_as(client, "dispatcher@resqsync.org")
    shelter_res = client.patch(
        "/api/shelters/1",
        json={"capacity_used": 450},
        headers={"Authorization": f"Bearer {dispatcher_token}"},
    )
    assert shelter_res.status_code == 200
    assert shelter_res.get_json()["shelter"]["status"] == "full"
