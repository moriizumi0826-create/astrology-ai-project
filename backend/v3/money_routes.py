"""V3 boundary shared by both annual endpoints and the member money view."""
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, StrictBool, StrictInt

from backend.app import main as legacy
from backend.app.schemas import ReadingRequest
from backend.app.services import yearly_forecast_service as yearly
from . import money_forecast as calc, profiles
from .access import AccessSnapshot, require_paid_access
from .rate_limit import check_request_limit

router = APIRouter()
RELOAD = "予報が更新されました。ページを再読み込みしてください。"


class Confirmation(BaseModel):
    money_version: str | None = None
    time_confirmed: StrictBool = False
    profile_revision: StrictInt | None = None


class ForecastRequest(Confirmation):
    model_config = ConfigDict(extra="forbid")
    date: date
    view: Literal["daily", "monthly", "annual"]


class YearRequest(ReadingRequest, Confirmation):
    pass


async def authorize(request: Request, access: AccessSnapshot = Depends(require_paid_access)):
    if not access.capabilities.stellar_forecast:
        raise HTTPException(403, "星の見通しの利用資格が必要です。")
    # Run before Pydantic discards extra fields or rejects an old request.
    raw = await request.json() if await request.body() else {}
    version = raw.get("money_version") if isinstance(raw, dict) else None
    if version != (calc.VERSION if calc.enabled() else None):
        raise HTTPException(409, RELOAD)
    return access


def saved_profile(request):
    if not hasattr(request.state, "supabase_subject"):
        return None
    owner = (request.state.supabase_subject, request.state.supabase_token)
    return profiles.load(request, owner)["saved"]


def birth_key(b):
    local = datetime.fromisoformat(f"{b.birth_date}T{b.birth_time}")
    return (local - timedelta(hours=b.timezone_offset), b.latitude, b.longitude)


def resolve(request, payload, requested=None):
    saved = saved_profile(request)
    if not saved or not saved.get("profile"):
        return None, "profile_missing"
    raw = saved["profile"]
    if not raw.get("birth_time") or raw.get("birth_time_unknown"):
        return None, "time_unknown"
    try:
        birth = legacy._yearly_birth_input(ReadingRequest.model_validate(raw))
    except ValueError:
        return None, "time_unknown"
    if not payload.time_confirmed:
        return None, "confirmation_required"
    if (payload.profile_revision is None or payload.profile_revision != saved.get("revision")
            or requested and (requested.birth_time_unknown or birth_key(requested) != birth_key(birth))):
        return None, "profile_mismatch"
    try:
        return calc.birth_chart(birth), "ok"
    except (ValueError, calc.swe.Error):
        return None, "time_unknown"


@router.post("/money/forecast")
def outlook(payload: ForecastRequest, request: Request, access=Depends(authorize)):
    if not calc.enabled():
        raise HTTPException(404)
    check_request_limit(request, "year" if payload.view == "annual" else "month", access.user_id)
    end = calc.end_exclusive(calc.today()) - timedelta(days=1)
    last_year = max(2027, end.year)
    if not 1900 <= payload.date.year <= last_year:
        raise HTTPException(422, "対象期間外です。")
    chart, status = resolve(request, payload)
    tag, table = calc.master()
    result = dict(money_version=calc.VERSION, money_master=tag, money_status=status)
    if chart:
        result.update(calc.period(chart, payload.date, payload.view, table),
                      first_year=1900, last_year=last_year)
    return result


def annual_response(request, payload, year, scope=None, day_date=None, month=None):
    if not calc.enabled():
        if scope:
            return legacy.create_yearly_forecast_detail(payload, year, scope, day_date, month)
        return legacy.create_yearly_forecast(payload, year)
    try:
        requested = legacy._yearly_birth_input(payload)
        chart, status = resolve(request, payload, requested)
        base = yearly.generate_yearly_forecast(requested, year, exclude_money=True)
        forecast = calc.merge_year(base, year, chart, status)
        if not scope:
            result = yearly.build_yearly_forecast_summary(forecast)
        else:
            result = yearly.build_yearly_forecast_detail(
                forecast, scope=scope, year=year, month=month,
                day_date=day_date.isoformat() if day_date else None)
            for key in yearly.YEARLY_FORECAST_SUMMARY_KEYS:
                if key.startswith("money_"):
                    result[key] = forecast[key]
            for aspect in result.get("annual_category_aspects", []):
                for key, value in aspect.items():
                    if key.startswith("genre_") and isinstance(value, dict):
                        aspect[key] = {k: v for k, v in value.items() if k != "money"}
        version = legacy._master_version_payload()["masterVersion"]
        result.update(masterVersion=version, master_version=version)
        return result
    except (ValueError, FileNotFoundError):
        raise HTTPException(400, "出生情報と対象期間を確認してください。") from None


@router.post("/yearly-forecast", dependencies=[Depends(authorize)])
def summary(payload: YearRequest, request: Request, year: int = Query(2026, ge=1900, le=2027)):
    return annual_response(request, payload, year)


@router.post("/yearly-forecast/detail", dependencies=[Depends(authorize)])
def detail(payload: YearRequest, request: Request, scope: Literal["day", "month", "annual"],
           year: int = Query(2026, ge=1900, le=2027), day_date: date | None = Query(None, alias="date"),
           month: int | None = Query(None, ge=1, le=12)):
    return annual_response(request, payload, year, scope, day_date, month)
