"""Preview features beyond Stage 1, all using free key-less providers."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.providers import extras
from app.services.cache import cache_get, cache_key, cache_set

router = APIRouter(tags=["preview: weather, wikipedia, nearby"])
LAT = Annotated[float, Query(ge=-90, le=90)]
LON = Annotated[float, Query(ge=-180, le=180)]
LANG = Annotated[str, Query(pattern=r"^[a-z]{2}$")]


def _require(flag: bool, name: str) -> None:
    if not flag:
        raise HTTPException(404, f"{name} is disabled on this server")


async def _cached(db: Session, provider: str, params: dict, ttl: timedelta, fn):
    key = cache_key(provider, params)
    hit = cache_get(db, key)
    if hit:
        return {"data": hit[0], "cached": True, "fetched_at": hit[1].isoformat()}
    data = await fn()
    cache_set(db, key, provider, data, ttl)
    return {"data": data, "cached": False, "fetched_at": datetime.now(timezone.utc).isoformat()}


@router.get("/weather")
async def weather(lat: LAT, lon: LON, db: Session = Depends(get_db)):
    _require(get_settings().FEATURE_WEATHER, "Weather")
    la, lo = round(lat, 2), round(lon, 2)
    return await _cached(db, "open-meteo", {"lat": la, "lon": lo}, timedelta(minutes=30),
                         lambda: extras.weather(la, lo))


@router.get("/wiki/nearby")
async def wiki_nearby(lat: LAT, lon: LON, lang: LANG = "en",
                      radius: Annotated[int, Query(ge=100, le=10000)] = 10000, db: Session = Depends(get_db)):
    _require(get_settings().FEATURE_WIKIPEDIA, "Wikipedia")
    la, lo = round(lat, 3), round(lon, 3)
    return await _cached(db, "wikipedia:nearby", {"lat": la, "lon": lo, "lang": lang, "r": radius},
                         timedelta(days=7), lambda: extras.wiki_nearby(la, lo, lang, radius))


@router.get("/wiki/summary")
async def wiki_summary(title: Annotated[str, Query(min_length=1, max_length=200)], lang: LANG = "en",
                       db: Session = Depends(get_db)):
    _require(get_settings().FEATURE_WIKIPEDIA, "Wikipedia")
    return await _cached(db, "wikipedia:summary", {"t": title, "lang": lang}, timedelta(days=7),
                         lambda: extras.wiki_summary(title, lang))


@router.get("/nearby")
async def nearby(lat: LAT, lon: LON, category: Annotated[str, Query(max_length=20)],
                 radius: Annotated[int, Query(ge=100, le=5000)] = 2000, db: Session = Depends(get_db)):
    _require(get_settings().FEATURE_NEARBY, "Nearby search")
    if category not in extras.NEARBY_CATEGORIES:
        raise HTTPException(422, f"Unknown category. Use one of: {', '.join(extras.NEARBY_CATEGORIES)}")
    la, lo = round(lat, 3), round(lon, 3)
    res = await _cached(db, "overpass", {"lat": la, "lon": lo, "c": category, "r": radius}, timedelta(days=1),
                        lambda: extras.nearby(la, lo, category, radius))
    res["attribution"] = "© OpenStreetMap contributors (ODbL) via Overpass API"
    res["category"] = {"id": category, "label": extras.NEARBY_CATEGORIES[category]["label"]}
    return res


from pydantic import BaseModel, Field as PydField
import httpx

class AiChatMessage(BaseModel):
    sender: str
    text: str

class AiChatIn(BaseModel):
    message: str = PydField(default="", max_length=2000)
    history: list[AiChatMessage] = []
    lat: float | None = None
    lon: float | None = None
    attachment_base64: str | None = None
    attachment_mime: str | None = None
    attachment_name: str | None = None

@router.post("/ai/chat")
async def ai_chat(body: AiChatIn):
    import os
    settings = get_settings()
    sys_prompt = (
        "You are Locate U AI, the smart assistant inside the Locate U India Travel Companion app. "
        f"User GPS: {body.lat}, {body.lon}. "
        "Continue naturally from the conversation history. When relevant, append 1-3 action tags on their own lines at the very end:\n"
        "[[OPEN:/transport?dest=PLACE_NAME]] - Book Uber, Ola, or Rapido ride\n"
        "[[OPEN:/map?q=PLACE_NAME]] - View place on Map\n"
        "[[OPEN:/discover]] - Weather, 6-mode Routes, Hotels, Food & Offline Mode\n"
        "[[OPEN:/language]] - Telugu/Hindi Translator\n"
        "[[OPEN:/planner]] - Travel Wallet & Group Trip Room\n"
        "[[EXPENSE:Title|AmountNumber|Transport]] - Whenever a ticket or hotel bill with an INR/Rs amount is uploaded, include this so the user can add it to their Travel Wallet in 1 tap (use Transport, Stay, or Food)."
    )

    gemini_err = "no_key"
    gem_key = (settings.GEMINI_API_KEY or os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")).strip()
    if gem_key:
        gemini_err = "request_failed"
        contents = []
        for m in body.history[-8:]:
            role = "user" if m.sender == "user" else "model"
            contents.append({"role": role, "parts": [{"text": m.text}]})
        user_parts: list[dict] = [{"text": body.message or "Please read and summarize this travel ticket, hotel bill, or photo clearly (PNR, timings, seats, total amount, and helpful tips)."}]
        if body.attachment_base64 and body.attachment_mime:
            raw_b64 = body.attachment_base64.split(",", 1)[-1].strip()
            if raw_b64:
                user_parts.append({"inlineData": {"mimeType": body.attachment_mime, "data": raw_b64}})
        contents.append({"role": "user", "parts": user_parts})

        candidate_models = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                mr = await client.get(f"https://generativelanguage.googleapis.com/v1beta/models?key={gem_key}")
                if mr.status_code == 200:
                    for item in mr.json().get("models", []):
                        name = item.get("name", "").replace("models/", "")
                        methods = item.get("supportedGenerationMethods", [])
                        if "generateContent" in methods and "flash" in name and name not in candidate_models:
                            if "preview" not in name and "exp" not in name and "3.7" not in name: candidate_models.append(name)
                else:
                    gemini_err = f"models:{mr.status_code}"
        except Exception:
            pass

        for model in candidate_models[:8]:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gem_key}"
            try:
                async with httpx.AsyncClient(timeout=20.0) as client:
                    r = await client.post(url, json={"systemInstruction": {"parts": [{"text": sys_prompt}]}, "contents": contents})
                    if r.status_code == 200:
                        data = r.json()
                        txt = data["candidates"][0]["content"]["parts"][0]["text"]
                        return {"reply": txt, "provider": model}
                    gemini_err = f"{model}:{r.status_code}"
            except Exception as exc:
                gemini_err = f"{model}:{type(exc).__name__}"

    if settings.GROQ_API_KEY:
        msgs = [{"role": "system", "content": sys_prompt}]
        for m in body.history[-8:]:
            msgs.append({"role": "user" if m.sender == "user" else "assistant", "content": m.text})
        msgs.append({"role": "user", "content": body.message})
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                r = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json={"model": "llama-3.3-70b-versatile", "messages": msgs, "temperature": 0.6},
                )
                if r.status_code == 200:
                    data = r.json()
                    return {"reply": data["choices"][0]["message"]["content"], "provider": "groq"}
        except Exception:
            pass

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            ddg = await client.get("https://api.duckduckgo.com/", params={"q": body.message, "format": "json", "no_html": 1})
            if ddg.status_code == 200:
                d = ddg.json()
                ans = d.get("AbstractText") or d.get("Answer")
                if ans:
                    return {"reply": ans, "provider": "duckduckgo"}
    except Exception:
        pass

    return {"reply": "", "provider": "local-fallback", "reason": gemini_err}



