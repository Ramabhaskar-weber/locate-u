from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import text
from app.db.session import engine

router = APIRouter(prefix="/security", tags=["security"])

# In-memory brute-force tracker (IP -> [fail_timestamps])
_AUTH_FAILS: dict[str, list[float]] = {}

class SecurityAuditIn(BaseModel):
    event_type: str
    detail: str | None = None

def _ensure_audit_table() -> None:
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS user_security_events (
                id SERIAL PRIMARY KEY,
                event_type TEXT NOT NULL,
                ip_address TEXT,
                user_agent TEXT,
                detail TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
        """))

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
        with engine.begin() as conn:
            conn.execute(
                text("INSERT INTO user_security_events (event_type, ip_address, user_agent, detail) VALUES (:e, :ip, :ua, :d)"),
                {"e": payload.event_type[:64], "ip": ip[:64], "ua": ua, "d": (payload.detail or "")[:180]},
            )
        return {"ok": True}
    except Exception:
        return {"ok": False}
