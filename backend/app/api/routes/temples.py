"""All-India Precision Temple Discovery API (Every City, Town & Village via OSM Overpass + Nominatim)."""
from __future__ import annotations

import asyncio
import json
import math
import time
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/temples", tags=["temples"])

USER_AGENT = "LocateU-India-Temples/2.0 (ramachidvilas@gmail.com)"
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
)

_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_TTL = 900.0
_CACHE_MAX = 128


def _cache_get(key: str) -> Any | None:
    item = _CACHE.get(key)
    if not item:
        return None
    ts, val = item
    if time.time() - ts > _CACHE_TTL:
        _CACHE.pop(key, None)
        return None
    return val


def _cache_set(key: str, val: Any) -> None:
    if len(_CACHE) >= _CACHE_MAX:
        oldest = min(_CACHE.items(), key=lambda kv: kv[1][0])[0]
        _CACHE.pop(oldest, None)
    _CACHE[key] = (time.time(), val)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(min(1.0, math.sqrt(a))), 3)


def _http_json(url: str, data: bytes | None = None, timeout: float = 12.0) -> Any:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded; charset=utf-8"
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _infer_deity(name: str, tags: dict[str, str]) -> str:
    raw = f"{tags.get('deity', '')} {name}".lower()
    if any(k in raw for k in ("shiva", "siva", "mahadev", "eswara", "eshwara", "iswara", "linga", "mallikarjuna", "viswanath", "vishwanath", "kaleswara", "bhimeswara", "someshwara", "nataraja", "kedarnath", "rudra", "neelakanta")):
        return "Shiva"
    if any(k in raw for k in ("vishnu", "venkateswara", "venkateshwara", "balaji", "rama", "ram ", "ramalayam", "kodandarama", "krishna", "narayana", "narasimha", "satyanarayana", "perumal", "ranganatha", "jagannath", "padmanabha", "govinda", "madhava", "vitthal", "panduranga")):
        return "Vishnu / Rama / Krishna"
    if any(k in raw for k in ("devi", "durga", "amma", "ammavaru", "kali", "lakshmi", "saraswati", "meenakshi", "parvati", "shakti", "kamakshi", "bhavani", "chamundi", "poleramma", "nookalamma", "paidithalli", "kanaka", "annapurna", "vaishno", "mariamman", "bhagavathy")):
        return "Devi / Shakti"
    if any(k in raw for k in ("hanuman", "anjaneya", "maruti", "bajrang", "panchamukhi", "veeranjaneya")):
        return "Hanuman"
    if any(k in raw for k in ("ganesh", "ganesha", "vinayaka", "ganapati", "siddhivinayak", "pillaiyar", "vigneshwara")):
        return "Ganesha"
    if any(k in raw for k in ("murugan", "subrahmanya", "subramanya", "kartikeya", "ayyappa", "swamy ayyappa", "shanmukha", "velayudha")):
        return "Murugan / Ayyappa"
    if any(k in raw for k in ("sai baba", "saibaba", "shirdi", "raghavendra", "dattatreya", "shani", "navagraha", "surya")):
        return "Saints / Navagraha"
    return "Hindu Temple"


def _build_address(tags: dict[str, str], fallback: str) -> str:
    parts: list[str] = []
    for k in ("addr:street", "addr:suburb", "addr:hamlet", "addr:village", "addr:town", "addr:city", "addr:district", "addr:state"):
        v = (tags.get(k) or "").strip()
        if v and v not in parts:
            parts.append(v)
    return ", ".join(parts) if parts else fallback


def _local_name(tags: dict[str, str], primary: str) -> str:
    for k in ("name:te", "name:hi", "name:ta", "name:kn", "name:ml", "name:mr", "name:bn", "name:gu", "name:or", "int_name"):
        v = (tags.get(k) or "").strip()
        if v and v.lower() != primary.lower():
            return v
    raw_name = (tags.get("name") or "").strip()
    if raw_name and raw_name.lower() != primary.lower():
        return raw_name
    return ""


def _geocode_india_place(place: str) -> tuple[float, float, str]:
    ck = f"geo:{place.lower().strip()}"
    cached = _cache_get(ck)
    if cached:
        return cached
    qs = urllib.parse.urlencode({
        "q": place,
        "format": "jsonv2",
        "countrycodes": "in",
        "limit": "1",
        "addressdetails": "1",
    })
    url = f"https://nominatim.openstreetmap.org/search?{qs}"
    rows = _http_json(url, timeout=10.0)
    if not rows:
        raise HTTPException(404, f"Could not locate '{place}' in India. Try adding the district or state name.")
    top = rows[0]
    res = (float(top["lat"]), float(top["lon"]), str(top.get("display_name") or place))
    _cache_set(ck, res)
    return res


def _reverse_india_place(lat: float, lon: float) -> str:
    ck = f"rev:{lat:.3f},{lon:.3f}"
    cached = _cache_get(ck)
    if cached:
        return cached
    try:
        qs = urllib.parse.urlencode({"lat": f"{lat:.6f}", "lon": f"{lon:.6f}", "format": "jsonv2", "zoom": "14"})
        data = _http_json(f"https://nominatim.openstreetmap.org/reverse?{qs}", timeout=8.0)
        addr = data.get("address") or {}
        bits = [addr.get(k) for k in ("village", "hamlet", "town", "city", "suburb", "county", "state_district", "state") if addr.get(k)]
        label = ", ".join(dict.fromkeys(bits[:3])) or data.get("display_name") or f"{lat:.4f} N, {lon:.4f} E"
    except Exception:
        label = f"{lat:.4f} N, {lon:.4f} E"
    _cache_set(ck, label)
    return label


def _query_overpass(lat: float, lon: float, radius_km: float) -> tuple[list[dict[str, Any]], str]:
    radius_m = int(min(max(radius_km, 0.5), 35.0) * 1000)
    ck = f"ovp:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    ql = (
        "[out:json][timeout:14];("
        f'node["amenity"="place_of_worship"]["religion"="hindu"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'way["amenity"="place_of_worship"]["religion"="hindu"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'relation["amenity"="place_of_worship"]["religion"="hindu"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'node["historic"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'way["historic"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'node["building"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'way["building"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        ");out center tags;"
    )
    payload = urllib.parse.urlencode({"data": ql}).encode("utf-8")

    for mirror in OVERPASS_MIRRORS:
        try:
            data = _http_json(mirror, data=payload, timeout=13.0)
            elements = data.get("elements") or []
            result = (elements, "OpenStreetMap Live Geospatial Index")
            _cache_set(ck, result)
            return result
        except Exception:
            continue
    return ([], "fallback")


def _fallback_nominatim(lat: float, lon: float, radius_km: float, place_label: str) -> list[dict[str, Any]]:
    delta = max(radius_km / 111.0, 0.04)
    viewbox = f"{lon - delta:.5f},{lat + delta:.5f},{lon + delta:.5f},{lat - delta:.5f}"
    city_hint = place_label.split(",")[0].strip() if place_label else ""
    qs = urllib.parse.urlencode({
        "q": f"temple {city_hint}".strip(),
        "format": "jsonv2",
        "countrycodes": "in",
        "viewbox": viewbox,
        "bounded": "1",
        "limit": "40",
        "addressdetails": "1",
    })
    try:
        rows = _http_json(f"https://nominatim.openstreetmap.org/search?{qs}", timeout=10.0)
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    for r in rows:
        tlat = float(r["lat"])
        tlon = float(r["lon"])
        name = (r.get("name") or (r.get("display_name") or "").split(",")[0]).strip()
        if not name:
            continue
        out.append({
            "id": f"nom-{r.get('place_id')}",
            "name": name,
            "local_name": "",
            "deity": _infer_deity(name, {}),
            "lat": round(tlat, 6),
            "lon": round(tlon, 6),
            "distance_km": _haversine_km(lat, lon, tlat, tlon),
            "address": str(r.get("display_name") or place_label),
            "precision": "Verified Place Pin",
            "opening_hours": "",
            "website": "",
            "wikipedia": "",
            "osm_url": f"https://www.openstreetmap.org/?mlat={tlat:.6f}&mlon={tlon:.6f}#map=18/{tlat:.6f}/{tlon:.6f}",
        })
    return out


def _normalize_elements(elements: list[dict[str, Any]], lat: float, lon: float, place_label: str) -> list[dict[str, Any]]:
    raw_list: list[dict[str, Any]] = []
    for el in elements:
        tags = el.get("tags") or {}
        if el.get("type") == "node":
            tlat = el.get("lat")
            tlon = el.get("lon")
            precision = "Exact Sanctum Pin"
        else:
            center = el.get("center") or {}
            tlat = center.get("lat")
            tlon = center.get("lon")
            precision = "Exact Building Center"
        if tlat is None or tlon is None:
            continue
        tlat_f = float(tlat)
        tlon_f = float(tlon)

        primary = (tags.get("name:en") or tags.get("name") or "").strip()
        if not primary:
            deity_tag = (tags.get("deity") or "").strip()
            if deity_tag:
                primary = f"{deity_tag.title()} Temple"
            else:
                continue

        deity = _infer_deity(primary, tags)
        raw_list.append({
            "id": f"{el.get('type', 'node')}-{el.get('id')}",
            "name": primary,
            "local_name": _local_name(tags, primary),
            "deity": deity,
            "lat": round(tlat_f, 6),
            "lon": round(tlon_f, 6),
            "distance_km": _haversine_km(lat, lon, tlat_f, tlon_f),
            "address": _build_address(tags, place_label),
            "precision": precision,
            "opening_hours": (tags.get("opening_hours") or "").strip(),
            "website": (tags.get("website") or tags.get("contact:website") or "").strip(),
            "wikipedia": (tags.get("wikipedia") or "").strip(),
            "osm_url": f"https://www.openstreetmap.org/{el.get('type', 'node')}/{el.get('id')}",
            "_score": (2 if el.get("type") != "node" else 1) + len(tags),
        })

    # Deduplicate same temple mapped as both node and building way within 35 meters
    raw_list.sort(key=lambda x: (-x["_score"], x["distance_km"]))
    deduped: list[dict[str, Any]] = []
    for item in raw_list:
        norm = item["name"].lower().replace("temple", "").replace("mandir", "").replace("kovil", "").strip()
        is_dup = False
        for kept in deduped:
            if _haversine_km(item["lat"], item["lon"], kept["lat"], kept["lon"]) < 0.035:
                knorm = kept["name"].lower().replace("temple", "").replace("mandir", "").replace("kovil", "").strip()
                if norm == knorm or (norm and knorm and (norm in knorm or knorm in norm)):
                    is_dup = True
                    break
        if not is_dup:
            item.pop("_score", None)
            deduped.append(item)

    deduped.sort(key=lambda x: x["distance_km"])
    return deduped


@router.get("/discover")
async def discover_temples(
    place: str = Query("", max_length=120, description="Any Indian village, town, mandal, district, or city"),
    lat: float | None = Query(None, ge=5.0, le=38.5),
    lon: float | None = Query(None, ge=67.0, le=98.5),
    radius_km: float = Query(8.0, ge=0.5, le=35.0),
    q: str = Query("", max_length=80),
    deity: str = Query("", max_length=40),
    limit: int = Query(100, ge=1, le=200),
):
    place_clean = place.strip()
    if place_clean:
        center_lat, center_lon, resolved_name = await asyncio.to_thread(_geocode_india_place, place_clean)
    elif lat is not None and lon is not None:
        center_lat, center_lon = lat, lon
        resolved_name = await asyncio.to_thread(_reverse_india_place, lat, lon)
    else:
        raise HTTPException(422, "Provide either a village/town/city name (place) or GPS coordinates (lat, lon).")

    elements, source = await asyncio.to_thread(_query_overpass, center_lat, center_lon, radius_km)
    if elements:
        temples = _normalize_elements(elements, center_lat, center_lon, resolved_name)
    else:
        temples = await asyncio.to_thread(_fallback_nominatim, center_lat, center_lon, radius_km, resolved_name)
        source = "OpenStreetMap Nominatim Index"

    if q.strip():
        needle = q.strip().lower()
        temples = [
            t for t in temples
            if needle in t["name"].lower()
            or needle in t["local_name"].lower()
            or needle in t["deity"].lower()
            or needle in t["address"].lower()
        ]

    if deity.strip() and deity.strip().lower() != "all":
        dneedle = deity.strip().lower()
        temples = [t for t in temples if dneedle in t["deity"].lower()]

    return {
        "ok": True,
        "center": {
            "lat": round(center_lat, 6),
            "lon": round(center_lon, 6),
            "label": resolved_name,
        },
        "radius_km": radius_km,
        "source": source,
        "total_found": len(temples),
        "temples": temples[:limit],
    }
