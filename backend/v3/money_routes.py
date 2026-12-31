"""V3 boundary shared by both annual endpoints and the member money view."""
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, StrictInt

from backend.app import main as legacy
from backend.app.schemas import ReadingRequest
from backend.app.services import yearly_forecast_service as yearly
from . import love_outlook, money_forecast as calc, profiles
from .access import PROFILE_MODE, AccessSnapshot, require_paid_access
from .rate_limit import check_request_limit
from .forecast_snapshots import reuse_forecast

router = APIRouter()
RELOAD = "予報が更新されました。ページを再読み込みしてください。"


class ProfileContract(BaseModel):
    money_version: str | None = None
    money_profile_mode: str | None = None
    profile_revision: StrictInt | None = None


class ForecastRequest(ProfileContract):
    model_config = ConfigDict(extra="forbid")
    date: date
    view: Literal["daily", "monthly", "annual"]


class YearRequest(ReadingRequest, ProfileContract):
    love_version: str | None = None


async def authorize(request: Request, access: AccessSnapshot = Depends(require_paid_access)):
    if not access.capabilities.stellar_forecast:
        raise HTTPException(403, "星の見通しの利用資格が必要です。")
    # Run before Pydantic discards extra fields or rejects an old request.
    raw = await request.json() if await request.body() else {}
    version = raw.get("money_version") if isinstance(raw, dict) else None
    mode = raw.get("money_profile_mode") if isinstance(raw, dict) else None
    if version != access.money_version or mode != access.money_profile_mode:
        raise HTTPException(409, RELOAD)
    if isinstance(raw, dict) and "time_confirmed" in raw:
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
    return resolve_saved(saved_profile(request), payload, requested)


def resolve_saved(saved, payload, requested):
    if not saved or not saved.get("profile"):
        return None, "profile_missing"
    raw = saved["profile"]
    if payload.profile_revision is None or payload.profile_revision != saved.get("revision"):
        return None, "profile_mismatch"
    source = raw.get("birth_time_source")
    if source == "temporary":
        return None, "time_temporary"
    if raw.get("birth_time_unknown") or source == "unknown":
        return None, "time_unknown"
    if not raw.get("birth_time"):
        return None, "time_missing"
    if source not in (None, "actual"):
        return None, "time_invalid"
    try:
        birth = legacy._yearly_birth_input(ReadingRequest.model_validate(raw))
    except ValueError:
        return None, "time_invalid"
    if requested and (requested.birth_time_unknown or birth_key(requested) != birth_key(birth)):
        return None, "profile_mismatch"
    try:
        return calc.birth_chart(birth), "ok"
    except (ValueError, calc.swe.Error):
        return None, "calculation_failed"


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
    result = dict(money_version=calc.VERSION, money_master=tag, money_status=status,
                  money_profile_mode=PROFILE_MODE, profile_revision=payload.profile_revision if chart else None)
    if not chart:
        return result

    def generate():
        return dict(result, **calc.period(chart, payload.date, payload.view, table),
                    first_year=1900, last_year=last_year)

    return reuse_forecast(request, access, payload, ("money", tag, tuple(map(str, chart.natal)), chart.wheel.cusps, last_year), generate)


def _money_aspects(periods):
    """Apply the original genre list threshold here, without sending any scores."""
    rows = []
    for item in periods:
        if "money" not in (item.get("genre_applicability") or {}).get("genres", []):
            continue
        pair = (item.get("genre_score_components") or {}).get("money") or {}
        if not any(isinstance(v, (int, float)) and 55 <= v <= 100
                   for v in (pair.get("positive"), pair.get("negative"))):
            continue
        text = ((item.get("genre_descriptions") or {}).get("money") or "").strip()
        row = {
            **{k: item[k] for k in ("key", "t_planet", "n_planet", "aspect_angle", "start_date", "end_date")},
            "description": text if text and text != "-" else item.get("description") or "",
        }
        if item.get("motion_periods"):
            # Keep the money response free of scoring data and other genres.
            row["motion_periods"] = [
                dict(start_date=p["start_date"], end_date=p["end_date"], retrograde=p["retrograde"],
                     description=p["description"] if p["retrograde"] or text in ("", "-") else text)
                for p in item["motion_periods"]
            ]
        rows.append(row)
    return rows


def _without_money(aspect):
    # Never mutate nested genre data shared with the cached forecast.
    clean = dict(aspect)
    for key, value in aspect.items():
        if key.startswith("genre_") and isinstance(value, dict):
            clean[key] = {k: [g for g in v if g != "money"] if isinstance(v, list) else v
                          for k, v in value.items() if k != "money"}
    return clean


def love_birth(saved, status, requested, payload):
    if (not saved or not saved.get("profile") or status in ("profile_mismatch", "time_invalid")
            or payload.love_version != love_outlook.VERSION):
        raise HTTPException(409, RELOAD)
    raw = saved["profile"]
    if status in ("time_unknown", "time_missing", "time_temporary"):
        raw = dict(raw, birth_time=None, birth_time_unknown=True, birth_time_fold=None)
    profile = ReadingRequest.model_validate(raw)
    birth = legacy._yearly_birth_input(profile)
    if (birth.birth_time_unknown != requested.birth_time_unknown or
            birth.birth_date != requested.birth_date or birth.birth_time != requested.birth_time or
            (birth.latitude, birth.longitude, birth.timezone_offset) !=
            (requested.latitude, requested.longitude, requested.timezone_offset) or
            profile.timezone_name != payload.timezone_name):
        raise HTTPException(409, RELOAD)
    return birth, profile.timezone_name


def annual_response(request, access, payload, year, scope=None, day_date=None, month=None, *, month_only=False, include_annual=False, day_only=False):
    if not calc.enabled():
        if scope:
            return legacy.create_yearly_forecast_detail(payload, year, scope, day_date, month)
        return legacy.create_yearly_forecast(payload, year)
    try:
        requested = legacy._yearly_birth_input(payload)
        saved = saved_profile(request)
        chart, status = resolve_saved(saved, payload, requested)
        love = (love_birth(saved, status, requested, payload)
                if payload.love_version and scope != "day" else None)

        def generate():
            result = _project(requested, chart, status, payload, year, scope, day_date, month,
                              month_only, include_annual, day_only)
            return love_outlook.attach(result, *love, payload.profile_revision) if love else result

        # Always check the saved profile and the caller's current access first.
        if status != "ok" or not chart:
            return generate()
        tag, _ = calc.master()
        key = ("year", year, scope, day_date.isoformat() if day_date else None, month,
               month_only, include_annual, day_only, tag, chart.wheel.cusps)
        return reuse_forecast(request, access, payload, key, generate)
    except (ValueError, FileNotFoundError, calc.swe.Error):
        raise HTTPException(400, "出生情報と対象期間を確認してください。") from None


def _project(requested, chart, status, payload, year, scope, day_date, month,
             month_only, include_annual, day_only):
    if day_only:
        if scope != "day" or not day_date or day_date.year != year:
            raise ValueError("day outside requested year")
        row, points, cusps = yearly.generate_map_day(requested, day_date)
        tag, table = calc.master()
        cash = calc.daily(chart, day_date, table, reasons=False) if chart else calc.missing(day_date)
        row["scores"] = calc.graph_scores(row["scores"], cash["money"])
        version = legacy._master_version_payload()["masterVersion"]
        return dict(day_only=True, detail_scope="day", detail_date=day_date.isoformat(),
                    yearly_data=[row], natal_points=points, natal_house_cusps=cusps,
                    money_version=calc.VERSION, money_master=tag, money_status=status,
                    money_profile_mode=PROFILE_MODE, profile_revision=payload.profile_revision if chart else None,
                    masterVersion=version, master_version=version)
    partial = month_only and scope == "month" and month is not None
    if partial:
        base = yearly.generate_month_forecast(requested, year, month, money_allowed=bool(chart and status == "ok"))
        forecast = calc.merge_year(base, year, chart, status, only_month=month)
    else:
        base = yearly.generate_yearly_forecast(
            requested, year, exclude_money=True, defer_overviews=scope != "month", overview_month=month,
        )
        forecast = calc.merge_year(base, year, chart, status)
    # Build both projections from the same authorized computation. Do not
    # put money data in the shared engine cache or send unfiltered aspects.
    bundled = include_annual and scope is None
    if bundled:
        scope = "annual"
    if scope is None:
        result = yearly.build_yearly_forecast_summary(forecast)
    else:
        result = yearly.build_yearly_forecast_detail(
            forecast, scope=scope, year=year, month=month,
            day_date=day_date.isoformat() if day_date else None)
        if partial:
            # Allow-list the same graph and map fields as the full summary.
            summary = yearly.build_yearly_forecast_summary(forecast)
            result.update(month_only=True, yearly_data=summary["yearly_data"],
                          natal_points=summary["natal_points"], natal_house_cusps=summary["natal_house_cusps"])
            periods = result["monthly_peak_periods"].pop("money", None)
            if chart and status == "ok" and periods is not None:
                result["monthly_peak_periods"]["money"] = yearly.public_money_periods(periods)
        elif scope == "month" and chart and status == "ok":
            periods = yearly.monthly_money_event_periods(requested, year, month)
            if periods is not None:
                result["monthly_peak_periods"]["money"] = periods
        for key in yearly.YEARLY_FORECAST_SUMMARY_KEYS:
            if key.startswith("money_"):
                result[key] = forecast[key]
        if scope in ("annual", "month") and chart and status == "ok":
            result["money_aspects"] = _money_aspects(result["annual_category_aspects"])
        if "annual_category_aspects" in result:
            result["annual_category_aspects"] = [_without_money(item) for item in result["annual_category_aspects"]]
    if bundled:
        result.update(yearly.build_yearly_forecast_summary(forecast))
        result["detail_loaded"]["annual"] = True
    version = legacy._master_version_payload()["masterVersion"]
    result.update(masterVersion=version, master_version=version, money_profile_mode=PROFILE_MODE,
                  profile_revision=payload.profile_revision if chart else None)
    return result


@router.post("/yearly-forecast")
def summary(payload: YearRequest, request: Request, year: int = Query(2026, ge=1900, le=2027),
            include_annual: bool = False, access=Depends(authorize)):
    return annual_response(request, access, payload, year, include_annual=include_annual)


@router.post("/yearly-forecast/detail")
def detail(payload: YearRequest, request: Request, scope: Literal["day", "month", "annual"],
           year: int = Query(2026, ge=1900, le=2027), day_date: date | None = Query(None, alias="date"),
           month: int | None = Query(None, ge=1, le=12), month_only: bool = False, day_only: bool = False,
           access=Depends(authorize)):
    return annual_response(request, access, payload, year, scope, day_date, month, month_only=month_only, day_only=day_only)
