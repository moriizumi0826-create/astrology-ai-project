from fastapi.testclient import TestClient

from backend.app.main import app


def test_v1_money_potential_score_returns_four_axes_and_pof():
    client = TestClient(app)
    res = client.post(
        "/api/money-potential/score",
        json={
            "day": "1991-02-04",
            "clock": "11:37",
            "latitude": 35.68944,
            "longitude": 139.69167,
            "zone": "Asia/Tokyo",
            "fold": None,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["version"] == "natal-money-3.0"
    assert not data["reason"]
    assert [a["name"] for a in data["axes"]] == ["稼ぎ力", "恵まれ度", "運用力", "キープ力"]
    assert [a["score"] for a in data["axes"]] == [60, 58, 58, 65]
    assert data["reading"]["pof"]["house"] == 9
    assert data["axes"][0]["items"][0]["rows"]


def test_v1_money_potential_score_handles_unknown_clock():
    client = TestClient(app)
    res = client.post(
        "/api/money-potential/score",
        json={"day": "1991-02-04", "clock": None},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["reason"]
    assert len(data["axes"]) == 4
