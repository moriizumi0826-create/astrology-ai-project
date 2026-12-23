"""Run locally with python -m backend.tests.outlook_fixture. No credentials or databases."""
import os
from datetime import datetime, timezone, timedelta

from pathlib import Path
from fastapi import Depends, FastAPI, Request, HTTPException, Response
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from backend.v3 import money, money_routes, routes
from backend.v3.access import AccessContext, get_access_context, get_access_snapshot
from backend.v3.forecast_snapshots import ForecastSnapshots
from backend.v3.rate_limit import SlidingWindowLimiter

PROFILE = dict(full_name="テスト", birth_date="1990-06-15", birth_time="12:00",
               birthplace="東京都", latitude=35.68944, longitude=139.69167,
               timezone_name="Asia/Tokyo", timezone_offset=9, birth_time_unknown=False)


def fixture(monkeypatch=None):
    app = FastAPI()
    app.state.v3_rate_limiter = SlidingWindowLimiter()
    app.state.forecast_snapshots = ForecastSnapshots()
    app.include_router(money.router)
    app.include_router(routes.router)

    @app.middleware("http")
    async def headers(request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    def role_of(request):
        return request.headers.get("x-fixture", request.cookies.get("demo_role", "anonymous"))

    def identity(request: Request):
        role = role_of(request)
        if role == "anonymous":
            return AccessContext()
        until = datetime.now(timezone.utc) + timedelta(days=-1 if role == "expired" else 1)
        # Parallel browser contexts have separate synthetic accounts and real rate limits.
        identity_key = request.cookies.get("demo_case", "")
        subject = "supabase:fixture" + (":" + identity_key if identity_key.isalnum() and len(identity_key) <= 32 else "")
        return AccessContext(subject, "active" if role == "expired" else role, until)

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
        mode = request.headers.get("x-profile", request.cookies.get("demo_profile"))
        if mode == "missing":
            return None
        profile = dict(PROFILE, birth_time_unknown=mode == "unknown")
        if mode == "example":
            profile.update(birth_date="1998-11-19", birth_time="11:41", birth_time_source="actual")
        if mode == "temporary":
            profile.update(birth_time_source="temporary", birth_time="08:45")
        if mode == "unset":
            profile["birth_time"] = None
        return dict(profile=profile,
                    revision=2 if mode == "updated" else 1)

    @app.get("/api/v3/profile")
    def profile(request: Request):
        if role_of(request) == "anonymous":
            raise HTTPException(401)
        return {"saved": saved(request)}

    if monkeypatch is None:
        money_routes.saved_profile = saved
    else:
        monkeypatch.setattr(money_routes, "saved_profile", saved)
    return app


def browser_fixture():
    """Local-only demo with synthetic roles. No account, provider or persistence."""
    app = fixture()
    assets = Path(__file__).resolve().parents[2] / "frontend/dist/v3"

    @app.middleware("http")
    async def local_only(request, call_next):
        if request.url.hostname not in {"127.0.0.1", "localhost", "testserver"}:
            return Response(status_code=403)
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:")
        return response

    @app.get("/demo/{role}/{profile}")
    def demo(role: str, profile: str):
        if role not in {"anonymous","invite","active","owner","expired","none","unavailable","checking"} or profile not in {
            "example","noon","missing","unknown","temporary","unset","updated"
        }:
            raise HTTPException(404)
        response = RedirectResponse("/index.html#money-forecast?date=2027-01-23")
        response.set_cookie("demo_role", role, httponly=True, samesite="strict")
        response.set_cookie("demo_profile", profile, httponly=True, samesite="strict")
        return response

    @app.post("/api/v3/test-auth/login")
    async def login(request: Request, response: Response):
        if await request.json() != {"login_id":"demo","password":"demo"}:
            raise HTTPException(400, "架空ID・パスワード demo 専用です。")
        response.set_cookie("demo_role","invite",httponly=True,samesite="strict")
        response.set_cookie("demo_profile","example",httponly=True,samesite="strict")
        return get_access_snapshot(AccessContext("supabase:fixture", "invite"))

    @app.post("/api/v3/test-auth/logout")
    def logout(response: Response):
        response.delete_cookie("demo_role")
        response.delete_cookie("demo_profile")
        return {}

    app.mount("/", StaticFiles(directory=assets, html=True), name="local-demo")
    return app


if __name__ == "__main__":
    import uvicorn
    os.environ.setdefault("V3_MONEY_OUTLOOK", "money-outlook-2")
    import sys
    browser = "--browser" in sys.argv
    uvicorn.run(browser_fixture() if browser else fixture(), host="127.0.0.1",
                port=15193 if browser else 18193, access_log=False)
