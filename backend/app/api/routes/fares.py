"""Locate U Crowd Street Fare Anchor API (Area, Landmark, City/Town & State in Neon PostgreSQL)."""
from __future__ import annotations

import statistics
import uuid
from datetime import datetime, timezone
from typing import Literal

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
    distance_km: float = Field(..., ge=0.3, le=150.0)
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
    distance_km: float = Query(5.0, ge=0.3, le=150.0),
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
