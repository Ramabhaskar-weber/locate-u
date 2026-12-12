"""Locate U Crowd Street Fare Anchor API (Area, Landmark, City/Town & State in Neon PostgreSQL)."""
from __future__ import annotations

import statistics
import uuid
from datetime import datetime, timezone
import asyncio
import json
import math
import os
import time
import urllib.parse
import urllib.request
from typing import Any, Literal
from app.core.config import get_settings

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.db.session import get_db

router = APIRouter(prefix="/fares", tags=["street fares"])

_TABLE_READY = False

BASE_RATES: dict[str, tuple[int, float, float]] = {
    "bike": (20, 7.5, 11.5),
    "auto": (30, 14.0, 20.0),
    "cab": (55, 16.5, 23.5),
}


def _ensure_table(db: Session) -> None:
    global _TABLE_READY
    if _TABLE_READY:
        return
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS street_fare_reports (
                id VARCHAR(40) PRIMARY KEY,
                city VARCHAR(80) NOT NULL DEFAULT '',
                area VARCHAR(100) NOT NULL DEFAULT '',
                state VARCHAR(80) NOT NULL DEFAULT '',
                vehicle_type VARCHAR(20) NOT NULL,
                distance_km DOUBLE PRECISION NOT NULL,
                paid_inr INTEGER NOT NULL,
                route_hint VARCHAR(140) NOT NULL DEFAULT '',
                is_night BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
    )
    db.commit()

    # Safely migrate existing Neon / SQLite tables to include area and state columns
    try:
        cols = {c["name"] for c in inspect(db.get_bind()).get_columns("street_fare_reports")}
        if "area" not in cols:
            db.execute(text("ALTER TABLE street_fare_reports ADD COLUMN area VARCHAR(100) NOT NULL DEFAULT ''"))
        if "state" not in cols:
            db.execute(text("ALTER TABLE street_fare_reports ADD COLUMN state VARCHAR(80) NOT NULL DEFAULT ''"))
        db.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_street_fares_city_veh "
                "ON street_fare_reports (city, vehicle_type)"
            )
        )
        db.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_street_fares_area_veh "
                "ON street_fare_reports (area, vehicle_type)"
            )
        )
        db.commit()
    except Exception:
        db.rollback()

    _TABLE_READY = True


def _clean_text(raw: str, max_len: int = 80) -> str:
    return " ".join(str(raw or "").split()).strip(" ,.-")[:max_len]


def _split_place_query(place: str, area: str, city: str, state: str) -> tuple[str, str, str, str]:
    a = _clean_text(area, 100)
    c = _clean_text(city, 80)
    s = _clean_text(state, 80)
    p = _clean_text(place, 140)
    if p and not (a or c or s):
        parts = [_clean_text(x, 100) for x in p.split(",") if _clean_text(x, 100)]
        if len(parts) >= 3:
            a, c, s = parts[0], parts[1], parts[-1]
        elif len(parts) == 2:
            a, c = parts[0], parts[1]
        elif len(parts) == 1:
            a = parts[0]
            c = parts[0]
    display = ", ".join(dict.fromkeys(x for x in (a, c, s) if x)) or p or "India"
    return a, c, s, display


class StreetFareIn(BaseModel):
    area: str = Field(default="", max_length=100)
    city: str = Field(default="", max_length=80)
    state: str = Field(default="", max_length=80)
    vehicle_type: Literal["auto", "bike", "cab"] = "auto"
    distance_km: float = Field(..., ge=0.1, le=150.0)
    paid_inr: int = Field(..., ge=10, le=15000)
    route_hint: str = Field(default="", max_length=120)
    is_night: bool = False


def _compute_summary(
    db: Session,
    place: str,
    area: str,
    city: str,
    state: str,
    vehicle_type: str,
    distance_km: float,
) -> dict:
    _ensure_table(db)
    a_clean, c_clean, s_clean, display_label = _split_place_query(place, area, city, state)

    select_cols = (
        "SELECT id, area, city, state, vehicle_type, distance_km, paid_inr, route_hint, is_night, created_at "
        "FROM street_fare_reports "
    )

    rows = []
    scope = "baseline"
    matched_label = display_label

    # 1. Try Exact / Partial Area or Landmark match first
    if len(a_clean) >= 2:
        area_rows = db.execute(
            text(
                select_cols
                + "WHERE vehicle_type = :veh "
                + "AND (LOWER(area) LIKE :pat OR LOWER(route_hint) LIKE :pat) "
                + "ORDER BY created_at DESC LIMIT 60"
            ),
            {"veh": vehicle_type, "pat": f"%{a_clean.lower()}%"},
        ).mappings().all()
        if area_rows:
            rows = list(area_rows)
            scope = "area"
            matched_label = a_clean

    # 2. If fewer than 2 area logs, widen to City / Town
    city_rows = []
    if len(rows) < 2 and len(c_clean) >= 2:
        city_rows = db.execute(
            text(
                select_cols
                + "WHERE vehicle_type = :veh "
                + "AND (LOWER(city) LIKE :pat OR LOWER(area) LIKE :pat OR LOWER(route_hint) LIKE :pat) "
                + "ORDER BY created_at DESC LIMIT 60"
            ),
            {"veh": vehicle_type, "pat": f"%{c_clean.lower()}%"},
        ).mappings().all()
        if city_rows:
            seen = {r["id"] for r in rows}
            for r in city_rows:
                if r["id"] not in seen:
                    rows.append(r)
                    seen.add(r["id"])
            if scope != "area":
                scope = "city"
                matched_label = c_clean

    # 3. If still fewer than 2 logs, widen to State
    if len(rows) < 2 and len(s_clean) >= 2:
        state_rows = db.execute(
            text(
                select_cols
                + "WHERE vehicle_type = :veh "
                + "AND LOWER(state) LIKE :pat "
                + "ORDER BY created_at DESC LIMIT 60"
            ),
            {"veh": vehicle_type, "pat": f"%{s_clean.lower()}%"},
        ).mappings().all()
        if state_rows:
            seen = {r["id"] for r in rows}
            for r in state_rows:
                if r["id"] not in seen:
                    rows.append(r)
                    seen.add(r["id"])
            if scope == "baseline":
                scope = "state"
                matched_label = s_clean

    # 4. Fallback to All-India crowd logs
    if not rows:
        all_rows = db.execute(
            text(
                select_cols
                + "WHERE vehicle_type = :veh "
                + "ORDER BY created_at DESC LIMIT 60"
            ),
            {"veh": vehicle_type},
        ).mappings().all()
        if all_rows:
            rows = list(all_rows)
            scope = "india"
            matched_label = "All India"

    base, low_km, high_km = BASE_RATES.get(vehicle_type, BASE_RATES["auto"])
    baseline_low = round(base + distance_km * low_km)
    baseline_high = round(base + distance_km * high_km)

    per_km_vals = [
        float(r["paid_inr"]) / max(float(r["distance_km"]), 0.5)
        for r in rows
        if float(r["distance_km"]) > 0
    ]

    if per_km_vals:
        median_per_km = round(statistics.median(per_km_vals), 1)
        crowd_est = max(base, round(median_per_km * distance_km))
        fair_min = max(15, round(crowd_est * 0.88))
        fair_max = round(crowd_est * 1.15)
    else:
        median_per_km = round((low_km + high_km) / 2, 1)
        fair_min = baseline_low
        fair_max = baseline_high

    recent = []
    for r in rows[:10]:
        created = r["created_at"]
        created_iso = created.isoformat() if hasattr(created, "isoformat") else str(created)
        loc_parts = [x for x in (r.get("area") or "", r.get("city") or "", r.get("state") or "") if x]
        recent.append(
            {
                "id": r["id"],
                "area": r.get("area") or "",
                "city": r.get("city") or "",
                "state": r.get("state") or "",
                "location_label": ", ".join(dict.fromkeys(loc_parts)) or "India",
                "vehicle_type": r["vehicle_type"],
                "distance_km": round(float(r["distance_km"]), 1),
                "paid_inr": int(r["paid_inr"]),
                "per_km": round(float(r["paid_inr"]) / max(float(r["distance_km"]), 0.5), 1),
                "route_hint": r["route_hint"] or "",
                "is_night": bool(r["is_night"]),
                "created_at": created_iso,
            }
        )

    return {
        "ok": True,
        "area": a_clean,
        "city": c_clean,
        "state": s_clean,
        "matched_label": matched_label,
        "display_label": display_label,
        "vehicle_type": vehicle_type,
        "distance_km": round(distance_km, 1),
        "sample_count": len(rows),
        "city_sample_count": len(city_rows),
        "scope": scope,
        "median_per_km": median_per_km,
        "fair_min_inr": fair_min,
        "fair_max_inr": fair_max,
        "recent": recent,
    }


@router.get("/street")
def get_street_fares(
    place: str = Query("", max_length=140),
    area: str = Query("", max_length=100),
    city: str = Query("", max_length=80),
    state: str = Query("", max_length=80),
    vehicle_type: Literal["auto", "bike", "cab"] = Query("auto"),
    distance_km: float = Query(5.0, ge=0.1, le=150.0),
    db: Session = Depends(get_db),
):
    return _compute_summary(db, place, area, city, state, vehicle_type, distance_km)


@router.post("/street", status_code=201)
def report_street_fare(body: StreetFareIn, db: Session = Depends(get_db)):
    _ensure_table(db)
    per_km = body.paid_inr / max(body.distance_km, 0.5)
    if per_km < 2.0 or per_km > 250.0:
        raise HTTPException(
            422,
            "Please enter a realistic Indian fare and distance (Rs. 2 to Rs. 250 per km).",
        )

    area_clean = _clean_text(body.area, 100)
    city_clean = _clean_text(body.city, 80)
    state_clean = _clean_text(body.state, 80)

    if max(len(area_clean), len(city_clean), len(state_clean)) < 2:
        raise HTTPException(
            422,
            "Please enter an Area/Landmark, City/Town, or State (at least 2 characters).",
        )

    if not city_clean and area_clean:
        # If user entered "Bhanugudi, Kakinada" in area box, split cleanly
        parts = [_clean_text(x, 80) for x in area_clean.split(",") if _clean_text(x, 80)]
        if len(parts) >= 2:
            area_clean, city_clean = parts[0], parts[1]
            if len(parts) >= 3 and not state_clean:
                state_clean = parts[2]
        else:
            city_clean = area_clean

    route_clean = _clean_text(body.route_hint, 120)
    rid = f"fr_{uuid.uuid4().hex[:14]}"
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    db.execute(
        text(
            """
            INSERT INTO street_fare_reports
                (id, area, city, state, vehicle_type, distance_km, paid_inr, route_hint, is_night, created_at)
            VALUES
                (:id, :area, :city, :state, :veh, :dist, :paid, :hint, :night, :at)
            """
        ),
        {
            "id": rid,
            "area": area_clean,
            "city": city_clean,
            "state": state_clean,
            "veh": body.vehicle_type,
            "dist": round(float(body.distance_km), 2),
            "paid": int(body.paid_inr),
            "hint": route_clean,
            "night": bool(body.is_night),
            "at": now,
        },
    )
    db.commit()

    summary = _compute_summary(db, "", area_clean, city_clean, state_clean, body.vehicle_type, body.distance_km)
    summary["recorded_id"] = rid
    return summary


# ==============================================================================
# GPS-PROXIMITY LOCAL-FIRST PLACE SEARCH (Geoapify Primary + Bounded OSM Backup)
# ==============================================================================
_PLACE_USER_AGENT = "LocateU-Transport-Places/2.2 (ramachidvilas@gmail.com)"
_PLACE_CACHE: dict[str, tuple[float, Any]] = {}
_PLACE_CACHE_TTL = 900.0
_PLACE_CACHE_MAX = 256


def _gpy_key() -> str:
    try:
        key = (get_settings().GEOAPIFY_API_KEY or "").strip()
        if key:
            return key
    except Exception:
        pass
    return (os.getenv("GEOAPIFY_API_KEY") or "").strip()


def _pcache_get(key: str) -> Any | None:
    item = _PLACE_CACHE.get(key)
    if not item:
        return None
    ts, val = item
    if time.time() - ts > _PLACE_CACHE_TTL:
        _PLACE_CACHE.pop(key, None)
        return None
    return val


def _pcache_set(key: str, val: Any) -> None:
    if len(_PLACE_CACHE) >= _PLACE_CACHE_MAX:
        oldest = min(_PLACE_CACHE.items(), key=lambda kv: kv[1][0])[0]
        _PLACE_CACHE.pop(oldest, None)
    _PLACE_CACHE[key] = (time.time(), val)


def _dist_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(min(1.0, math.sqrt(a))), 2)


def _fetch_json(url: str, timeout: float = 8.0) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": _PLACE_USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _geoapify_search(
    q: str,
    lat: float | None,
    lon: float | None,
    radius_km: float | None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    api_key = _gpy_key()
    if not api_key:
        return []
    params: dict[str, str] = {
        "text": q,
        "limit": str(limit),
        "apiKey": api_key,
    }
    if lat is not None and lon is not None:
        params["bias"] = f"proximity:{lon:.6f},{lat:.6f}"
        if radius_km is not None:
            params["filter"] = f"circle:{lon:.6f},{lat:.6f},{int(radius_km * 1000)}"
        else:
            params["filter"] = "countrycode:in"
    else:
        params["filter"] = "countrycode:in"

    url = f"https://api.geoapify.com/v1/geocode/autocomplete?{urllib.parse.urlencode(params)}"
    try:
        data = _fetch_json(url, timeout=8.0)
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    for f in data.get("features") or []:
        props = f.get("properties") or {}
        coords = (f.get("geometry") or {}).get("coordinates") or []
        plat = props.get("lat") if props.get("lat") is not None else (coords[1] if len(coords) >= 2 else None)
        plon = props.get("lon") if props.get("lon") is not None else (coords[0] if len(coords) >= 2 else None)
        if plat is None or plon is None:
            continue
        plat_f, plon_f = float(plat), float(plon)
        name = _clean_text(props.get("name") or props.get("address_line1") or "", 100)
        area = _clean_text(
            props.get("suburb") or props.get("neighbourhood") or props.get("district") or props.get("street") or name,
            100,
        )
        city = _clean_text(
            props.get("city") or props.get("town") or props.get("village") or props.get("county") or "",
            80,
        )
        state = _clean_text(props.get("state") or "", 80)

        parts: list[str] = []
        for p in (name, area, city):
            if p and all(p.lower() != x.lower() for x in parts):
                parts.append(p)
        if not parts and props.get("formatted"):
            parts = [_clean_text(x, 80) for x in str(props["formatted"]).split(",")[:3] if _clean_text(x, 80)]
        label = ", ".join(parts[:3])
        if not label:
            continue

        dist = _dist_km(lat, lon, plat_f, plon_f) if (lat is not None and lon is not None) else None
        out.append(
            {
                "label": label,
                "area": area or name,
                "city": city,
                "state": state,
                "lat": round(plat_f, 6),
                "lon": round(plon_f, 6),
                "distance_km": dist,
            }
        )
    return out


def _nominatim_search(
    q: str,
    lat: float | None,
    lon: float | None,
    radius_km: float | None,
    limit: int = 8,
) -> list[dict[str, Any]]:
    params: dict[str, str] = {
        "q": q,
        "format": "jsonv2",
        "countrycodes": "in",
        "limit": str(limit),
        "addressdetails": "1",
    }
    if lat is not None and lon is not None and radius_km is not None:
        delta_lat = radius_km / 111.0
        delta_lon = radius_km / max(111.0 * math.cos(math.radians(lat)), 30.0)
        params["viewbox"] = f"{lon - delta_lon:.5f},{lat + delta_lat:.5f},{lon + delta_lon:.5f},{lat - delta_lat:.5f}"
        params["bounded"] = "1"

    url = f"https://nominatim.openstreetmap.org/search?{urllib.parse.urlencode(params)}"
    try:
        rows = _fetch_json(url, timeout=8.0)
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    for r in rows or []:
        try:
            plat_f, plon_f = float(r["lat"]), float(r["lon"])
        except Exception:
            continue
        addr = r.get("address") or {}
        name = _clean_text(r.get("name") or (r.get("display_name") or "").split(",")[0], 100)
        area = _clean_text(
            addr.get("suburb") or addr.get("neighbourhood") or addr.get("hamlet") or addr.get("road") or name,
            100,
        )
        city = _clean_text(
            addr.get("city") or addr.get("town") or addr.get("village") or addr.get("state_district") or "",
            80,
        )
        state = _clean_text(addr.get("state") or "", 80)

        parts: list[str] = []
        for p in (name, area, city):
            if p and all(p.lower() != x.lower() for x in parts):
                parts.append(p)
        label = ", ".join(parts[:3]) or _clean_text(r.get("display_name") or q, 120)
        dist = _dist_km(lat, lon, plat_f, plon_f) if (lat is not None and lon is not None) else None
        out.append(
            {
                "label": label,
                "area": area or name,
                "city": city,
                "state": state,
                "lat": round(plat_f, 6),
                "lon": round(plon_f, 6),
                "distance_km": dist,
            }
        )
    return out


def _dedupe_places(items: list[dict[str, Any]], max_km: float | None = None) -> list[dict[str, Any]]:
    filtered = items
    if max_km is not None:
        filtered = [x for x in items if x["distance_km"] is None or x["distance_km"] <= max_km]
    filtered.sort(key=lambda x: x["distance_km"] if x["distance_km"] is not None else 999999.0)

    kept: list[dict[str, Any]] = []
    for item in filtered:
        is_dup = False
        for prev in kept:
            if _dist_km(item["lat"], item["lon"], prev["lat"], prev["lon"]) < 0.12:
                is_dup = True
                break
        if not is_dup:
            kept.append(item)
    return kept


def _search_places_sync(
    q: str,
    lat: float | None,
    lon: float | None,
    radius_km: float,
    limit: int,
) -> dict[str, Any]:
    clean_q = _clean_text(q, 120)
    ck = f"pl:{clean_q.lower()}:{round(lat, 2) if lat is not None else 'x'}:{round(lon, 2) if lon is not None else 'x'}:{int(radius_km)}"
    cached = _pcache_get(ck)
    if cached is not None:
        return cached

    results: list[dict[str, Any]] = []
    scope = "india"

    # PASS 1: Strict local search around live GPS (default 50 km) so local shops/areas win
    if lat is not None and lon is not None:
        local_items = _geoapify_search(clean_q, lat, lon, radius_km, limit=10)
        if len(local_items) < 3:
            local_items.extend(_nominatim_search(clean_q, lat, lon, radius_km, limit=10))
        local_clean = _dedupe_places(local_items, max_km=radius_km + 5.0)
        if local_clean:
            results = local_clean[:limit]
            scope = "nearby"

    # PASS 2: All-India proximity-biased fallback (for intercity/other-state queries)
    if not results:
        india_items = _geoapify_search(clean_q, lat, lon, None, limit=10)
        if not india_items:
            india_items = _nominatim_search(clean_q, lat, lon, None, limit=10)
        results = _dedupe_places(india_items)[:limit]
        scope = "india"

    payload = {"ok": True, "scope": scope, "results": results}
    _pcache_set(ck, payload)
    return payload


def _strip_admin_suffix(val: str) -> str:
    s = _clean_text(val, 80)
    for suf in (" District", " Mandal", " Rural", " Urban", " Municipal Corporation"):
        if s.lower().endswith(suf.lower()) and len(s) > len(suf) + 2:
            s = s[: -len(suf)].strip()
    return s


def _reverse_city_sync(lat: float, lon: float) -> dict[str, Any]:
    ck = f"rc3:{lat:.4f},{lon:.4f}"
    cached = _pcache_get(ck)
    if cached is not None:
        return cached

    localities: list[str] = []
    area = ""
    city = ""
    state = ""

    def _add_loc(val: str) -> None:
        v = _strip_admin_suffix(val)
        if not v or len(v) < 2:
            return
        low = v.lower()
        for existing in localities:
            el = existing.lower()
            if low == el or low in el or el in low:
                return
        localities.append(v)

    api_key = _gpy_key()
    if api_key:
        try:
            qs = urllib.parse.urlencode({"lat": f"{lat:.6f}", "lon": f"{lon:.6f}", "apiKey": api_key})
            data = _fetch_json(f"https://api.geoapify.com/v1/geocode/reverse?{qs}", timeout=7.0)
            feats = data.get("features") or []
            if feats:
                p = feats[0].get("properties") or {}
                for k in ("neighbourhood", "hamlet", "village", "suburb", "quarter", "district"):
                    _add_loc(p.get(k) or "")
                area = localities[0] if localities else ""
                city = _strip_admin_suffix(
                    p.get("city")
                    or p.get("town")
                    or p.get("state_district")
                    or p.get("county")
                    or ""
                )
                state = _clean_text(p.get("state") or "", 80)
        except Exception:
            pass

    if len(localities) < 2 or not city:
        try:
            qs = urllib.parse.urlencode({"lat": f"{lat:.6f}", "lon": f"{lon:.6f}", "format": "jsonv2", "zoom": "18", "addressdetails": "1"})
            data = _fetch_json(f"https://nominatim.openstreetmap.org/reverse?{qs}", timeout=7.0)
            a = data.get("address") or {}
            for k in ("neighbourhood", "hamlet", "village", "suburb", "quarter", "residential"):
                _add_loc(a.get(k) or "")
            if not area and localities:
                area = localities[0]
            if not area and a.get("road"):
                area = _clean_text(a.get("road") or "", 80)
            city = city or _strip_admin_suffix(
                a.get("city")
                or a.get("town")
                or a.get("state_district")
                or a.get("county")
                or ""
            )
            state = state or _clean_text(a.get("state") or "", 80)
        except Exception:
            pass

    parts: list[str] = list(localities[:2])
    if city:
        cl = city.lower()
        if all(cl != x.lower() and cl not in x.lower() for x in parts):
            parts.append(city)
    if not parts and area:
        parts.append(area)
    if not parts and state:
        parts.append(state)

    label = ", ".join(parts[:3]) or city or state
    res = {"ok": True, "area": area or (parts[0] if parts else ""), "city": city, "state": state, "label": label}
    _pcache_set(ck, res)
    return res

@router.get("/places")
async def search_transport_places(
    q: str = Query(..., min_length=2, max_length=120),
    lat: float | None = Query(None, ge=5.0, le=38.5),
    lon: float | None = Query(None, ge=67.0, le=98.5),
    radius_km: float = Query(50.0, ge=5.0, le=150.0),
    limit: int = Query(6, ge=1, le=12),
):
    return await asyncio.to_thread(_search_places_sync, q, lat, lon, radius_km, limit)


@router.get("/reverse-city")
async def reverse_transport_city(
    lat: float = Query(..., ge=5.0, le=38.5),
    lon: float = Query(..., ge=67.0, le=98.5),
):
    return await asyncio.to_thread(_reverse_city_sync, lat, lon)
