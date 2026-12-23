"""Short-lived, private response snapshots after V3 authorization.

Only the final, filtered JSON goes into this store. It is independent of the
shared three-genre calculation cache. A lost snapshot is an ordinary miss.
"""
from collections import OrderedDict
from datetime import datetime, timezone
from hashlib import sha256
from threading import Lock
from time import monotonic
from zoneinfo import ZoneInfo
import json
import zlib

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response

from backend.app import main as legacy


class ForecastSnapshots:
    def __init__(self, *, budget=12 * 1024 * 1024, ttl=300, clock=monotonic):
        self.budget = budget
        self.ttl = ttl
        self.clock = clock
        self.lock = Lock()
        self.entries = OrderedDict()
        self.size = 0

    def _drop(self, key):
        self.size -= len(self.entries.pop(key)[1])

    def expire(self):
        with self.lock:
            now = self.clock()
            for old, (until, _) in list(self.entries.items()):
                if now >= until:
                    self._drop(old)

    def get(self, key):
        with self.lock:
            if key in self.entries and self.clock() >= self.entries[key][0]:
                self._drop(key)
            if key not in self.entries:
                return None
            self.entries.move_to_end(key)
            packed = self.entries[key][1]
        return zlib.decompress(packed)

    def put(self, key, started, body):
        packed = zlib.compress(body, level=1)
        if len(packed) > self.budget // 4:
            return
        until = started + self.ttl
        with self.lock:
            if until <= self.clock():
                return
            if key in self.entries:
                if self.entries[key][0] > until:
                    return
                self._drop(key)
            while self.size + len(packed) > self.budget or len(self.entries) >= 128:
                self._drop(next(iter(self.entries)))
            self.entries[key] = (until, packed)
            self.size += len(packed)


def snapshot_key(access, payload, scope, version, now):
    # Include the complete validated request, never tokens or raw URLs.
    zone = ZoneInfo(getattr(payload, "display_timezone_name", None) or "Asia/Tokyo")
    local = now.astimezone(zone)
    identity = (access.user_id, access.access_source, access.money_version,
                access.money_profile_mode, access.capabilities.model_dump(mode="json"))
    values = (identity, payload.model_dump(mode="json"), scope, version,
              local.date().isoformat(), local.strftime("%z"),
              now.astimezone(ZoneInfo("Asia/Tokyo")).date().isoformat())
    return sha256(json.dumps(values, sort_keys=True, separators=(",", ":")).encode()).digest()


def reuse_forecast(request, access, payload, scope, calculate):
    if not (access.user_id and access.state == "paid" and access.capabilities.stellar_forecast):
        return calculate()
    # One store per app process. No persistent member data or public HTTP caching.
    store = getattr(request.app.state, "forecast_snapshots", None)
    if store is None:
        return calculate()
    started = store.clock()
    version = legacy._master_version_payload()["masterVersion"]
    key = snapshot_key(access, payload, scope, version, datetime.now(timezone.utc))
    data = None if "true" in request.query_params.getlist("fresh") else store.get(key)
    hit = data is not None
    if not hit:
        result = calculate()
        content = result.model_dump(mode="json") if hasattr(result, "model_dump") else jsonable_encoder(result)
        if (content.get("money_status", "ok") != "ok"
                or content.get("masterVersion", version) != version):
            return result
        data = JSONResponse(content).body
        store.put(key, started, data)
    return Response(data, media_type="application/json",
                    headers={"Cache-Control": "no-store", "X-Forecast-Cache": "hit" if hit else "miss"})
