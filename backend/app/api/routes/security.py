from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import text
from app.db import session as db_session

router = APIRouter(prefix="/security", tags=["security"])


class SecurityAuditIn(BaseModel):
    event_type: str
    detail: str | None = None


def _run_sql(stmt: str, params: dict | None = None) -> None:
    params = params or {}
    eng = db_session.get_engine() if hasattr(db_session, "get_engine") else getattr(db_session, "engine", None)
    if eng is not None:
        with eng.begin() as conn:
            conn.execute(text(stmt), params)
        return
    session_factory = getattr(db_session, "SessionLocal", None)
    if session_factory is not None:
        with session_factory() as db:
            db.execute(text(stmt), params)
            db.commit()
        return
    if hasattr(db_session, "get_db"):
        gen = db_session.get_db()
        db = next(gen)
        try:
            db.execute(text(stmt), params)
            db.commit()
        finally:
            gen.close()


def _ensure_audit_table() -> None:
    _run_sql("""
        CREATE TABLE IF NOT EXISTS user_security_events (
            id SERIAL PRIMARY KEY,
            event_type TEXT NOT NULL,
            ip_address TEXT,
            user_agent TEXT,
            detail TEXT,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    """)


@router.get("/status")
def security_status(request: Request):
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    return {
        "shield": "Apple + Knox Grade",
        "tls_active": proto == "https" or request.url.hostname in ("localhost", "127.0.0.1"),
        "hsts": True,
        "csp_frame_guard": True,
        "brute_force_guard": True,
        "biometric_webauthn_supported": True,
    }


@router.post("/audit")
def log_security_event(payload: SecurityAuditIn, request: Request):
    try:
        _ensure_audit_table()
        ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "unknown")).split(",")[0].strip()
        ua = (request.headers.get("user-agent") or "")[:180]
        _run_sql(
            "INSERT INTO user_security_events (event_type, ip_address, user_agent, detail) VALUES (:e, :ip, :ua, :d)",
            {"e": payload.event_type[:64], "ip": ip[:64], "ua": ua, "d": (payload.detail or "")[:180]},
        )
        return {"ok": True}
    except Exception:
        return {"ok": False}
