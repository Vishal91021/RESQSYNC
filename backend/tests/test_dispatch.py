from conftest import login_as


def test_recommended_units_and_atomic_dispatch_lifecycle(client):
    dispatcher_token = login_as(client, "dispatcher@resqsync.org")
    headers = {"Authorization": f"Bearer {dispatcher_token}"}

    # Incident 5 is Earthquake ("Seismic Tremor Cracks — Logistics Depot") in status 'reported'
    rec_res = client.get("/api/incidents/5/recommended-units")
    assert rec_res.status_code == 200
    units = rec_res.get_json()["units"]
    assert len(units) > 0
    # Available fire_engine (FIRE-202) should be prioritized
    assert units[0]["unit_type"] == "fire_engine"
    chosen_unit_id = units[0]["id"]

    # Dispatch unit
    disp_res = client.post(
        "/api/dispatches",
        json={"incident_id": 5, "unit_id": chosen_unit_id},
        headers=headers,
    )
    assert disp_res.status_code == 201
    dispatch = disp_res.get_json()["dispatch"]
    assert dispatch["status"] == "en_route"

    # Double-dispatching the same unit must conflict (409)
    dup_res = client.post(
        "/api/dispatches",
        json={"incident_id": 6, "unit_id": chosen_unit_id},
        headers=headers,
    )
    assert dup_res.status_code == 409

    # Mark arrived -> incident advances to on_scene
    arr_res = client.patch(
        f"/api/dispatches/{dispatch['id']}",
        json={"status": "arrived"},
        headers=headers,
    )
    assert arr_res.status_code == 200
    assert arr_res.get_json()["dispatch"]["status"] == "arrived"

    inc_res = client.get("/api/incidents/5")
    assert inc_res.get_json()["incident"]["status"] == "on_scene"

    # Resolving incident clears dispatch & releases unit back to available
    res_inc = client.patch(
        "/api/incidents/5",
        json={"status": "resolved"},
        headers=headers,
    )
    assert res_inc.status_code == 200
    assert res_inc.get_json()["incident"]["status"] == "resolved"

    units_after = client.get("/api/units").get_json()["units"]
    released = next(u for u in units_after if u["id"] == chosen_unit_id)
    assert released["status"] == "available"
