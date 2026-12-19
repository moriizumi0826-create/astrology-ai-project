"""Run locally with python -m backend.tests.outlook_fixture. No credentials or databases."""
import os
from datetime import datetime, timezone, timedelta

from fastapi import Depends, FastAPI, Request

from backend.v3 import money, money_routes, routes
from backend.v3.access import AccessContext, get_access_context, get_access_snapshot
from backend.v3.rate_limit import SlidingWindowLimiter

PROFILE = dict(full_name="テスト", birth_date="1990-06-15", birth_time="12:00",
               birthplace="東京都", latitude=35.68944, longitude=139.69167,
               timezone_name="Asia/Tokyo", timezone_offset=9, birth_time_unknown=False)


def fixture(monkeypatch=None):
    app = FastAPI()
    app.state.v3_rate_limiter = SlidingWindowLimiter()
    app.include_router(money.router)
    app.include_router(routes.router)

    @app.middleware("http")
    async def headers(request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    def identity(request: Request):
        role = request.headers.get("x-fixture", "anonymous")
        if role == "anonymous":
            return AccessContext()
        until = datetime.now(timezone.utc) + timedelta(days=-1 if role == "expired" else 1)
        return AccessContext("supabase:fixture", "active" if role == "expired" else role, until)

    app.dependency_overrides[get_access_context] = identity

    @app.get("/api/v3/calendar-notes")
    def no_notes():
        return {"notes": []}

    @app.get("/api/v3/auth/config")
    def config():
        return {"mode": "local_test"}

    @app.get("/api/v3/session")
    def session(access=Depends(get_access_snapshot)):
        return access

    def saved(request: Request):
        mode = request.headers.get("x-profile")
        if mode == "missing":
            return None
        return dict(profile=dict(PROFILE, birth_time_unknown=mode == "unknown"),
                    revision=2 if mode == "updated" else 1)

    @app.get("/api/v3/profile")
    def profile(request: Request):
        return {"saved": saved(request)}

    if monkeypatch is None:
        money_routes.saved_profile = saved
    else:
        monkeypatch.setattr(money_routes, "saved_profile", saved)
    return app


if __name__ == "__main__":
    import uvicorn
    os.environ.setdefault("V3_MONEY_OUTLOOK", "money-outlook-2")
    uvicorn.run(fixture(), host="127.0.0.1", port=18193, access_log=False)
