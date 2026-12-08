"""Locate U Crowd Street Fare Anchor API ('What Locals Actually Paid' in Neon PostgreSQL)."""
from __future__ import annotations

import statistics
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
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
                city VARCHAR(80) NOT NULL,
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
    db.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_street_fares_city_veh "
            "ON street_fare_reports (city, vehicle_type)"
        )
    )
    db.commit()
    _TABLE_READY = True


class StreetFareIn(BaseModel):
    city: str = Field(..., min_length=2, max_length=80)
    vehicle_type: Literal["auto", "bike", "cab"] = "auto"
    distance_km: float = Field(..., ge=0.3, le=150.0)
    paid_inr: int = Field(..., ge=10, le=15000)
    route_hint: str = Field(default="", max_length=120)
    is_night: bool = False


def _clean_city(raw: str) -> str:
    clean = " ".join(raw.split()).strip(" ,.-")
    return clean[:80] if clean else "India"


def _compute_summary(
    db: Session,
    city: str,
    vehicle_type: str,
    distance_km: float,
) -> dict:
    _ensure_table(db)
    city_clean = _clean_city(city)

    city_rows = db.execute(
        text(
            """
            SELECT id, city, vehicle_type, distance_km, paid_inr, route_hint, is_night, created_at
            FROM street_fare_reports
            WHERE LOWER(city) = LOWER(:city) AND vehicle_type = :veh
            ORDER BY created_at DESC
            LIMIT 60
            """
        ),
        {"city": city_clean, "veh": vehicle_type},
    ).mappings().all()

    scope = "city"
    rows = list(city_rows)
    if len(rows) < 2:
        all_rows = db.execute(
            text(
                """
                SELECT id, city, vehicle_type, distance_km, paid_inr, route_hint, is_night, created_at
                FROM street_fare_reports
                WHERE vehicle_type = :veh
                ORDER BY created_at DESC
                LIMIT 60
                """
            ),
            {"veh": vehicle_type},
        ).mappings().all()
        if all_rows:
            rows = list(all_rows)
            scope = "city_plus_india" if city_rows else "india"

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
    for r in rows[:8]:
        created = r["created_at"]
        created_iso = created.isoformat() if hasattr(created, "isoformat") else str(created)
        recent.append(
            {
                "id": r["id"],
                "city": r["city"],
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
        "city": city_clean,
        "vehicle_type": vehicle_type,
        "distance_km": round(distance_km, 1),
        "sample_count": len(rows),
        "city_sample_count": len(city_rows),
        "scope": scope if rows else "baseline",
        "median_per_km": median_per_km,
        "fair_min_inr": fair_min,
        "fair_max_inr": fair_max,
        "recent": recent,
    }


@router.get("/street")
def get_street_fares(
    city: str = Query("Kakinada", max_length=80),
    vehicle_type: Literal["auto", "bike", "cab"] = Query("auto"),
    distance_km: float = Query(5.0, ge=0.5, le=150.0),
    db: Session = Depends(get_db),
):
    return _compute_summary(db, city, vehicle_type, distance_km)


@router.post("/street", status_code=201)
def report_street_fare(body: StreetFareIn, db: Session = Depends(get_db)):
    _ensure_table(db)
    per_km = body.paid_inr / max(body.distance_km, 0.5)
    if per_km < 2.0 or per_km > 250.0:
        raise HTTPException(
            422,
            "Please enter a realistic Indian fare and distance (Rs. 2 to Rs. 250 per km).",
        )

    city_clean = _clean_city(body.city)
    route_clean = " ".join(body.route_hint.split()).strip()[:120]
    rid = f"fr_{uuid.uuid4().hex[:14]}"
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    db.execute(
        text(
            """
            INSERT INTO street_fare_reports
                (id, city, vehicle_type, distance_km, paid_inr, route_hint, is_night, created_at)
            VALUES
                (:id, :city, :veh, :dist, :paid, :hint, :night, :at)
            """
        ),
        {
            "id": rid,
            "city": city_clean,
            "veh": body.vehicle_type,
            "dist": round(float(body.distance_km), 2),
            "paid": int(body.paid_inr),
            "hint": route_clean,
            "night": bool(body.is_night),
            "at": now,
        },
    )
    db.commit()

    summary = _compute_summary(db, city_clean, body.vehicle_type, body.distance_km)
    summary["recorded_id"] = rid
    return summary
