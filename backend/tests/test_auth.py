from conftest import login_as


def test_register_and_login_flow(client):
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Test Citizen",
            "email": "newcitizen@example.com",
            "password": "securepassword",
        },
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data["user"]["role"] == "citizen"
    assert data["token"]

    me_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {data['token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.get_json()["user"]["email"] == "newcitizen@example.com"


def test_role_enforcement_blocks_citizen_from_dispatch(client):
    citizen_token = login_as(client, "citizen@resqsync.org")
    res = client.post(
        "/api/dispatches",
        json={"incident_id": 1, "unit_id": 2},
        headers={"Authorization": f"Bearer {citizen_token}"},
    )
    assert res.status_code == 403


def test_invalid_login_rejected(client):
    res = client.post(
        "/api/auth/login",
        json={"email": "dispatcher@resqsync.org", "password": "wrong-password"},
    )
    assert res.status_code == 401
