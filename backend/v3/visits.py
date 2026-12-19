"""Anonymous daily and session counts. No account, URL, referrer or IP is persisted."""
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, StrictBool, UUID4, model_validator

from backend.v3.deployment import require_allowed_origin
from backend.v3.rate_limit import check_request_limit

router = APIRouter(prefix="/api/v3")


class Visit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    visitor_id: UUID4


@router.post("/visits")
def record_visit(payload: Visit, request: Request):
    return _record(request, "v3_record_visit", {"p_visitor_id": str(payload.visitor_id)})


class Flow(Visit):
    session_id: UUID4
    source: Literal["note", "google", "sns", "other", "unknown"]
    article: Literal["note_01", "note_02", "note_03", "note_04", "note_05", "x_05"] | None
    reached: StrictBool

    @model_validator(mode="after")
    def check_article(self):
        if self.article and self.source != ("sns" if self.article == "x_05" else "note"):
            raise ValueError("Invalid article source")
        return self


@router.post("/flows")
def record_flow(payload: Flow, request: Request):
    return _record(request, "v3_record_flow", {
        "p_visitor_id": str(payload.visitor_id), "p_session_id": str(payload.session_id),
        "p_source": payload.source, "p_article": payload.article, "p_reached": payload.reached,
    })


def _record(request: Request, rpc: str, params: dict):
    require_allowed_origin(request)
    check_request_limit(request, "flow" if rpc == "v3_record_flow" else "visit")
    if request.app.state.v3_environment != "production":
        return {"recorded": False}
    store = getattr(getattr(request.app.state, "billing", None), "store", None)
    if not store or not store.configured:
        raise HTTPException(503, "Access counter unavailable")
    try:
        store.request("POST", f"rpc/{rpc}", json=params)
    except HTTPException:
        raise HTTPException(503, "Access counter unavailable") from None
    return {"recorded": True}
