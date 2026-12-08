"""All-India Precision Temple Discovery API (Geoapify Places Primary + Streamlined OSM Overpass Fallback)."""
from __future__ import annotations

import asyncio
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.core.config import get_settings

router = APIRouter(prefix="/temples", tags=["temples"])

USER_AGENT = "LocateU-India-Temples/2.1 (ramachidvilas@gmail.com)"
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
)

_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_TTL = 1800.0
_CACHE_MAX = 256


def _geoapify_key() -> str:
    try:
        key = (get_settings().GEOAPIFY_API_KEY or "").strip()
        if key:
            return key
    except Exception:
        pass
    return (os.getenv("GEOAPIFY_API_KEY") or "").strip()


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


def _http_json(url: str, data: bytes | None = None, timeout: float = 14.0) -> Any:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded; charset=utf-8"
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _clean_name(name: str) -> str:
    s = " ".join(str(name or "").split()).strip()
    if not s:
        return ""
    if s.islower() or s.isupper():
        return s.title()
    return s


def _dedupe_key(name: str) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", name.lower())
    stop = {
        "sri", "shri", "shree", "temple", "mandir", "kovil", "koil",
        "alayam", "devalayam", "gudi", "swamy", "swami", "vari", "the",
    }
    tokens = [w for w in s.split() if w not in stop]
    return " ".join(tokens) or s.strip()


def _infer_deity(name: str, raw: dict[str, Any]) -> str:
    text = f"{raw.get('deity', '')} {name}".lower()
    if any(k in text for k in ("shiva", "siva", "mahadev", "eswara", "eshwara", "iswara", "linga", "mallikarjuna", "viswanath", "vishwanath", "kaleswara", "bhimeswara", "someshwara", "nataraja", "kedarnath", "rudra", "neelakanta", "shivalayam", "sivalayam")):
        return "Shiva"
    if any(k in text for k in ("vishnu", "venkateswara", "venkateshwara", "balaji", "rama", "ram ", "ramalayam", "kodandarama", "krishna", "narayana", "narasimha", "satyanarayana", "perumal", "ranganatha", "jagannath", "padmanabha", "govinda", "madhava", "vitthal", "panduranga")):
        return "Vishnu / Rama / Krishna"
    if any(k in text for k in ("devi", "durga", "amma", "ammavaru", "kali", "lakshmi", "saraswati", "meenakshi", "parvati", "shakti", "kamakshi", "bhavani", "chamundi", "poleramma", "nookalamma", "paidithalli", "kanaka", "annapurna", "vaishno", "mariamman", "bhagavathy", "mahalakshmi", "renuka", "ellamma", "pochamma")):
        return "Devi / Shakti"
    if any(k in text for k in ("hanuman", "anjaneya", "maruti", "bajrang", "panchamukhi", "veeranjaneya")):
        return "Hanuman"
    if any(k in text for k in ("ganesh", "ganesha", "vinayaka", "ganapati", "siddhivinayak", "pillaiyar", "vigneshwara")):
        return "Ganesha"
    if any(k in text for k in ("murugan", "subrahmanya", "subramanya", "kartikeya", "ayyappa", "swamy ayyappa", "shanmukha", "velayudha")):
        return "Murugan / Ayyappa"
    if any(k in text for k in ("sai baba", "saibaba", "shirdi", "raghavendra", "dattatreya", "shani", "navagraha", "surya")):
        return "Saints / Navagraha"
    return "Hindu Temple"


def _is_hindu_temple(name: str, cats: list[str], raw: dict[str, Any]) -> bool:
    if any("hinduism" in c for c in cats):
        return True
    rel = str(raw.get("religion") or "").strip().lower()
    if rel == "hindu":
        return True
    if rel and rel != "hindu":
        return False
    lname = name.lower()
    non_hindu = (
        "mosque", "masjid", "church", "chapel", "cathedral", "dargah", "eidgah",
        "idgah", "madrasa", "imambara", "gurudwara", "gurdwara", "baptist",
        "catholic", "pentecostal", "lutheran", "methodist", "adventist",
        "jehovah", "cemetery", "burial", "graveyard", "synagogue", "jamia",
        "jama ", "shia ", "sunni ", "calvary", "bethel", "zion ", "gospel",
        "christ", "jesus", "st. ", "holy cross", "csi ", "rcm ", "church of",
        "kingdom hall", "assemblies of god", "buddhist", "monastery", "jain ",
    )
    if any(k in lname for k in non_hindu):
        return False
    if str(raw.get("historic") or "").lower() == "temple" or str(raw.get("building") or "").lower() == "temple":
        return True
    hindu_hints = (
        "temple", "mandir", "kovil", "koil", "alayam", "devalayam", "gudi",
        "shivalayam", "sivalayam", "ramalayam", "ammavaru", "amma", "devi", "durga",
        "kali", "lakshmi", "saraswati", "shiva", "siva", "mahadev", "rama",
        "krishna", "vishnu", "venkateswara", "venkateshwara", "balaji",
        "hanuman", "anjaneya", "ganesh", "ganesha", "vinayaka", "ganapati",
        "narasimha", "subrahmanya", "subramanya", "murugan", "ayyappa",
        "sai baba", "saibaba", "dattatreya", "raghavendra", "shani",
        "navagraha", "surya", "swamy", "swami", "peetham", "kshetram",
        "ashram", "matha", "mutt", "nandi", "bhairava", "poleramma",
        "nookalamma", "kanaka", "satyanarayana", "perumal", "ranganatha",
        "meenakshi", "kamakshi", "chamundi", "mariamman", "bhagavathy",
        "eswara", "eshwara", "iswara", "linga",
    )
    return any(k in lname for k in hindu_hints)


def _local_name(raw: dict[str, Any], primary: str) -> str:
    for k in ("name:te", "name:hi", "name:ta", "name:kn", "name:ml", "name:mr", "name:bn", "name:gu", "name:or", "int_name"):
        v = str(raw.get(k) or "").strip()
        if v and v.lower() != primary.lower():
            return v
    raw_name = str(raw.get("name") or "").strip()
    if raw_name and raw_name.lower() != primary.lower():
        return raw_name
    return ""


def _build_osm_address(tags: dict[str, Any], fallback: str) -> str:
    parts: list[str] = []
    for k in ("addr:street", "addr:suburb", "addr:hamlet", "addr:village", "addr:town", "addr:city", "addr:district", "addr:state"):
        v = str(tags.get(k) or "").strip()
        if v and v not in parts:
            parts.append(v)
    return ", ".join(parts) if parts else fallback


def _geocode_india_place(place: str) -> tuple[float, float, str]:
    ck = f"geo:{place.lower().strip()}"
    cached = _cache_get(ck)
    if cached:
        return cached

    api_key = _geoapify_key()
    if api_key:
        try:
            qs = urllib.parse.urlencode({
                "text": place,
                "filter": "countrycode:in",
                "limit": "1",
                "apiKey": api_key,
            })
            data = _http_json(f"https://api.geoapify.com/v1/geocode/search?{qs}", timeout=10.0)
            feats = data.get("features") or []
            if feats:
                f = feats[0]
                props = f.get("properties") or {}
                coords = (f.get("geometry") or {}).get("coordinates") or []
                glon = float(props.get("lon", coords[0]))
                glat = float(props.get("lat", coords[1]))
                label = str(props.get("formatted") or place)
                res = (glat, glon, label)
                _cache_set(ck, res)
                return res
        except Exception:
            pass

    qs = urllib.parse.urlencode({
        "q": place,
        "format": "jsonv2",
        "countrycodes": "in",
        "limit": "1",
        "addressdetails": "1",
    })
    rows = _http_json(f"https://nominatim.openstreetmap.org/search?{qs}", timeout=10.0)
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

    api_key = _geoapify_key()
    if api_key:
        try:
            qs = urllib.parse.urlencode({"lat": f"{lat:.6f}", "lon": f"{lon:.6f}", "apiKey": api_key})
            data = _http_json(f"https://api.geoapify.com/v1/geocode/reverse?{qs}", timeout=8.0)
            feats = data.get("features") or []
            if feats:
                props = feats[0].get("properties") or {}
                bits = [props.get(k) for k in ("village", "suburb", "town", "city", "county", "state_district", "state") if props.get(k)]
                label = ", ".join(dict.fromkeys(str(b) for b in bits[:3])) or str(props.get("formatted") or "")
                if label:
                    _cache_set(ck, label)
                    return label
        except Exception:
            pass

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


def _dedupe_and_sort(raw_list: list[dict[str, Any]], max_radius_km: float) -> list[dict[str, Any]]:
    within = [x for x in raw_list if x["distance_km"] <= max_radius_km + 0.15]
    within.sort(key=lambda x: (-x.get("_score", 0), x["distance_km"]))

    deduped: list[dict[str, Any]] = []
    for item in within:
        k1 = _dedupe_key(item["name"])
        is_dup = False
        for kept in deduped:
            if _haversine_km(item["lat"], item["lon"], kept["lat"], kept["lon"]) < 0.085:
                k2 = _dedupe_key(kept["name"])
                if k1 == k2 or (k1 and k2 and (k1 in k2 or k2 in k1)):
                    is_dup = True
                    break
        if not is_dup:
            item.pop("_score", None)
            deduped.append(item)

    deduped.sort(key=lambda x: x["distance_km"])
    return deduped


def _query_geoapify_temples(lat: float, lon: float, radius_km: float, place_label: str) -> list[dict[str, Any]]:
    api_key = _geoapify_key()
    if not api_key:
        return []

    radius_m = int(min(max(radius_km, 0.5), 35.0) * 1000)
    ck = f"gpy:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    qs = urllib.parse.urlencode({
        "categories": "religion.place_of_worship.hinduism,religion.place_of_worship",
        "filter": f"circle:{lon:.6f},{lat:.6f},{radius_m}",
        "bias": f"proximity:{lon:.6f},{lat:.6f}",
        "limit": "160",
        "apiKey": api_key,
    })
    url = f"https://api.geoapify.com/v2/places?{qs}"
    data = _http_json(url, timeout=14.0)
    features = data.get("features") or []

    items: list[dict[str, Any]] = []
    for idx, f in enumerate(features):
        props = f.get("properties") or {}
        coords = (f.get("geometry") or {}).get("coordinates") or []
        tlat = props.get("lat") if props.get("lat") is not None else (coords[1] if len(coords) >= 2 else None)
        tlon = props.get("lon") if props.get("lon") is not None else (coords[0] if len(coords) >= 2 else None)
        if tlat is None or tlon is None:
            continue
        tlat_f = float(tlat)
        tlon_f = float(tlon)

        raw = (props.get("datasource") or {}).get("raw") or {}
        cats = [str(c).lower() for c in (props.get("categories") or [])]

        primary = _clean_name(
            props.get("name")
            or raw.get("name:en")
            or raw.get("name")
            or (f"{raw.get('deity')} Temple" if raw.get("deity") else "")
        )
        if not primary:
            continue
        if not _is_hindu_temple(primary, cats, raw):
            continue

        addr_parts = [
            props.get("address_line2"),
            props.get("suburb"),
            props.get("village"),
            props.get("town"),
            props.get("city"),
            props.get("state"),
        ]
        address = str(props.get("formatted") or "").strip()
        if not address:
            address = ", ".join(dict.fromkeys(str(p).strip() for p in addr_parts if p)) or place_label
        if address.lower().startswith(primary.lower() + ","):
            address = address[len(primary) + 1:].strip()

        osm_type = str(raw.get("osm_type") or "").lower()
        osm_id = raw.get("osm_id")
        if osm_type == "w":
            osm_url = f"https://www.openstreetmap.org/way/{osm_id}"
            precision = "Exact Building Pin"
        elif osm_type == "r":
            osm_url = f"https://www.openstreetmap.org/relation/{osm_id}"
            precision = "Exact Complex Pin"
        elif osm_id:
            osm_url = f"https://www.openstreetmap.org/node/{osm_id}"
            precision = "Exact Sanctum Pin"
        else:
            osm_url = f"https://www.openstreetmap.org/?mlat={tlat_f:.6f}&mlon={tlon_f:.6f}#map=18/{tlat_f:.6f}/{tlon_f:.6f}"
            precision = "Geoapify Exact Pin"

        dist_km = _haversine_km(lat, lon, tlat_f, tlon_f)
        items.append({
            "id": str(props.get("place_id") or f"gpy-{idx}-{tlat_f:.5f}-{tlon_f:.5f}"),
            "name": primary,
            "local_name": _local_name(raw, primary),
            "deity": _infer_deity(primary, raw),
            "lat": round(tlat_f, 6),
            "lon": round(tlon_f, 6),
            "distance_km": dist_km,
            "address": address,
            "precision": precision,
            "opening_hours": str(raw.get("opening_hours") or "").strip(),
            "website": str(raw.get("website") or raw.get("contact:website") or "").strip(),
            "wikipedia": str(raw.get("wikipedia") or "").strip(),
            "osm_url": osm_url,
            "_score": (3 if "hinduism" in " ".join(cats) else 1) + (2 if osm_type in ("w", "r") else 1) + len(raw),
        })

    cleaned = _dedupe_and_sort(items, radius_km)
    _cache_set(ck, cleaned)
    return cleaned


def _query_overpass_fast(lat: float, lon: float, radius_km: float, place_label: str) -> list[dict[str, Any]]:
    radius_m = int(min(max(radius_km, 0.5), 35.0) * 1000)
    ck = f"ovp2:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    ql = (
        "[out:json][timeout:18];("
        f'nwr["amenity"="place_of_worship"]["religion"="hindu"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'nwr["historic"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        ");out center tags 200;"
    )
    payload = urllib.parse.urlencode({"data": ql}).encode("utf-8")

    elements: list[dict[str, Any]] = []
    for mirror in OVERPASS_MIRRORS:
        try:
            data = _http_json(mirror, data=payload, timeout=19.0)
            elements = data.get("elements") or []
            if elements:
                break
        except Exception:
            continue

    items: list[dict[str, Any]] = []
    for el in elements:
        tags = el.get("tags") or {}
        if el.get("type") == "node":
            tlat, tlon = el.get("lat"), el.get("lon")
            precision = "Exact Sanctum Pin"
        else:
            center = el.get("center") or {}
            tlat, tlon = center.get("lat"), center.get("lon")
            precision = "Exact Building Pin"
        if tlat is None or tlon is None:
            continue
        tlat_f, tlon_f = float(tlat), float(tlon)
        primary = _clean_name(tags.get("name:en") or tags.get("name") or (f"{tags.get('deity')} Temple" if tags.get("deity") else ""))
        if not primary:
            continue

        items.append({
            "id": f"{el.get('type', 'node')}-{el.get('id')}",
            "name": primary,
            "local_name": _local_name(tags, primary),
            "deity": _infer_deity(primary, tags),
            "lat": round(tlat_f, 6),
            "lon": round(tlon_f, 6),
            "distance_km": _haversine_km(lat, lon, tlat_f, tlon_f),
            "address": _build_osm_address(tags, place_label),
            "precision": precision,
            "opening_hours": str(tags.get("opening_hours") or "").strip(),
            "website": str(tags.get("website") or tags.get("contact:website") or "").strip(),
            "wikipedia": str(tags.get("wikipedia") or "").strip(),
            "osm_url": f"https://www.openstreetmap.org/{el.get('type', 'node')}/{el.get('id')}",
            "_score": (2 if el.get("type") != "node" else 1) + len(tags),
        })

    cleaned = _dedupe_and_sort(items, radius_km)
    if cleaned:
        _cache_set(ck, cleaned)
    return cleaned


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
        tlat, tlon = float(r["lat"]), float(r["lon"])
        name = _clean_name(r.get("name") or (r.get("display_name") or "").split(",")[0])
        if not name or not _is_hindu_temple(name, [], {}):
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
            "_score": 1,
        })
    return _dedupe_and_sort(out, radius_km)


@router.get("/discover")
async def discover_temples(
    place: str = Query("", max_length=120, description="Any Indian village, town, mandal, district, or city"),
    lat: float | None = Query(None, ge=5.0, le=38.5),
    lon: float | None = Query(None, ge=67.0, le=98.5),
    radius_km: float = Query(8.0, ge=0.5, le=35.0),
    q: str = Query("", max_length=80),
    deity: str = Query("", max_length=40),
    limit: int = Query(120, ge=1, le=200),
):
    place_clean = place.strip()
    if place_clean:
        center_lat, center_lon, resolved_name = await asyncio.to_thread(_geocode_india_place, place_clean)
    elif lat is not None and lon is not None:
        center_lat, center_lon = lat, lon
        resolved_name = await asyncio.to_thread(_reverse_india_place, lat, lon)
    else:
        raise HTTPException(422, "Provide either a village/town/city name (place) or GPS coordinates (lat, lon).")

    temples: list[dict[str, Any]] = []
    source = "Geoapify Precision Index"

    if _geoapify_key():
        try:
            temples = await asyncio.to_thread(_query_geoapify_temples, center_lat, center_lon, radius_km, resolved_name)
        except Exception:
            temples = []

    if not temples:
        temples = await asyncio.to_thread(_query_overpass_fast, center_lat, center_lon, radius_km, resolved_name)
        source = "OpenStreetMap Live Geospatial Index"

    if not temples:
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
