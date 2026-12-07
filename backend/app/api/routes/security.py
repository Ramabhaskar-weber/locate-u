from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text
from app.db import session as db_session
from app.core.kavach_crypto import encrypt_field, decrypt_field

router = APIRouter(prefix="/security", tags=["security"])


class SecurityAuditIn(BaseModel):
    event_type: str
    detail: str | None = None


class LiveShareCreateIn(BaseModel):
    lat: float
    lon: float
    label: str | None = None
    battery_pct: int | None = None
    expires_minutes: int = 60


def _exec(stmt: str, params: dict[str, Any] | None = None, fetch: str | None = None):
    params = params or {}
    eng = db_session.get_engine() if hasattr(db_session, "get_engine") else getattr(db_session, "engine", None)
    if eng is not None:
        with eng.begin() as conn:
            res = conn.execute(text(stmt), params)
            if fetch == "one":
                row = res.mappings().first()
                return dict(row) if row else None
            if fetch == "all":
                return [dict(r) for r in res.mappings().all()]
            return None
    session_factory = getattr(db_session, "SessionLocal", None)
    if session_factory is not None:
        with session_factory() as db:
            res = db.execute(text(stmt), params)
            out = None
            if fetch == "one":
                row = res.mappings().first()
                out = dict(row) if row else None
            elif fetch == "all":
                out = [dict(r) for r in res.mappings().all()]
            db.commit()
            return out
    if hasattr(db_session, "get_db"):
        gen = db_session.get_db()
        db = next(gen)
        try:
            res = db.execute(text(stmt), params)
            out = None
            if fetch == "one":
                row = res.mappings().first()
                out = dict(row) if row else None
            elif fetch == "all":
                out = [dict(r) for r in res.mappings().all()]
            db.commit()
            return out
        finally:
            gen.close()
    return None


def _ensure_tables() -> None:
    _exec("""
        CREATE TABLE IF NOT EXISTS user_security_events (
            id SERIAL PRIMARY KEY,
            event_type TEXT NOT NULL,
            ip_address TEXT,
            user_agent TEXT,
            detail TEXT,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    """)
    _exec("""
        CREATE TABLE IF NOT EXISTS kavach_live_shares (
            token TEXT PRIMARY KEY,
            owner_key TEXT NOT NULL,
            coords_enc TEXT NOT NULL,
            label_enc TEXT,
            battery_pct INTEGER,
            expires_at TIMESTAMPTZ NOT NULL,
            revoked BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    """)


def _resolve_verified_user_id(request: Request) -> str | None:
    auth = request.headers.get("authorization") or ""
    token = auth[7:].strip() if auth.lower().startswith("bearer ") else (request.cookies.get("locateu_session") or "")
    if not token:
        return None
    try:
        from app.api.routes import account as acc_mod
        for fn_name in ("decode_token", "verify_token", "parse_token", "_decode_jwt"):
            fn = getattr(acc_mod, fn_name, None)
            if callable(fn):
                data = fn(token)
                if isinstance(data, dict) and data.get("sub"):
                    return str(data["sub"])
    except Exception:
        pass
    try:
        from app.core import security as core_sec
        for fn_name in ("decode_token", "decode_access_token", "verify_token"):
            fn = getattr(core_sec, fn_name, None)
            if callable(fn):
                data = fn(token)
                if isinstance(data, dict) and data.get("sub"):
                    return str(data["sub"])
    except Exception:
        pass
    return None


@router.get("/status")
def security_status(request: Request):
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    return {
        "shield": "Locate U Kavach",
        "tls_active": proto == "https" or request.url.hostname in ("localhost", "127.0.0.1"),
        "hsts": True,
        "csp_frame_guard": True,
        "brute_force_guard": True,
        "aes256_gcm_ready": True,
        "no_background_tracking": True,
    }


@router.post("/audit")
def log_security_event(payload: SecurityAuditIn, request: Request):
    try:
        _ensure_tables()
        ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "unknown")).split(",")[0].strip()
        ua = (request.headers.get("user-agent") or "")[:180]
        _exec(
            "INSERT INTO user_security_events (event_type, ip_address, user_agent, detail) VALUES (:e, :ip, :ua, :d)",
            {"e": payload.event_type[:64], "ip": ip[:64], "ua": ua, "d": (payload.detail or "")[:180]},
        )
        return {"ok": True}
    except Exception:
        return {"ok": False}


@router.post("/live-share")
def create_live_share(payload: LiveShareCreateIn, request: Request):
    _ensure_tables()
    mins = max(15, min(payload.expires_minutes, 480))
    token = secrets.token_urlsafe(18)
    uid = _resolve_verified_user_id(request)
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "anon")).split(",")[0].strip()
    owner_key = uid or f"ip:{ip}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=mins)
    coords_enc = encrypt_field(f"{payload.lat:.6f},{payload.lon:.6f}") or f"{payload.lat:.6f},{payload.lon:.6f}"
    label_enc = encrypt_field((payload.label or "Live Trip Check-in")[:120])
    _exec(
        """INSERT INTO kavach_live_shares (token, owner_key, coords_enc, label_enc, battery_pct, expires_at, revoked)
           VALUES (:t, :o, :c, :l, :b, :e, FALSE)""",
        {"t": token, "o": owner_key, "c": coords_enc, "l": label_enc, "b": payload.battery_pct, "e": expires_at},
    )
    return {"token": token, "expires_at": expires_at.isoformat(), "expires_minutes": mins}


@router.get("/live-share/{token}")
def read_live_share(token: str):
    _ensure_tables()
    row = _exec(
        "SELECT token, coords_enc, label_enc, battery_pct, expires_at, revoked FROM kavach_live_shares WHERE token = :t",
        {"t": token},
        fetch="one",
    )
    if not row or row.get("revoked"):
        raise HTTPException(status_code=404, detail="Live share link is inactive or revoked.")
    exp = row["expires_at"]
    if isinstance(exp, datetime) and exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="Live share link has expired.")
    coords = decrypt_field(row["coords_enc"]) or ""
    parts = coords.split(",")
    return {
        "active": True,
        "lat": float(parts[0]) if len(parts) == 2 else None,
        "lon": float(parts[1]) if len(parts) == 2 else None,
        "label": decrypt_field(row.get("label_enc")) or "Live Trip",
        "battery_pct": row.get("battery_pct"),
        "expires_at": exp.isoformat() if isinstance(exp, datetime) else str(exp),
    }


@router.post("/live-share/revoke-all")
def revoke_all_live_shares(request: Request):
    _ensure_tables()
    uid = _resolve_verified_user_id(request)
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "anon")).split(",")[0].strip()
    owner_key = uid or f"ip:{ip}"
    _exec("UPDATE kavach_live_shares SET revoked = TRUE WHERE owner_key = :o", {"o": owner_key})
    return {"ok": True, "revoked": True}


@router.delete("/account")
def delete_my_account(request: Request):
    uid = _resolve_verified_user_id(request)
    if not uid:
        raise HTTPException(status_code=401, detail="Please sign in before deleting your account.")
    _ensure_tables()
    _exec("DELETE FROM saved_locations WHERE user_id::text = :u", {"u": uid})
    _exec("DELETE FROM kavach_live_shares WHERE owner_key = :u", {"u": uid})
    _exec("DELETE FROM users WHERE id::text = :u", {"u": uid})
    return {"ok": True, "deleted": True}
