"""All-India Verified Precision Temple Discovery API.

Priority & Cross-Verification Engine:
1. Google Places API (New) when GOOGLE_MAPS_API_KEY is configured (highest accuracy, ratings, place_id).
2. Free Multi-Source Cross-Verification: Live OpenStreetMap Overpass + Wikipedia GeoSearch + Geoapify (if set),
   with strict non-temple/fake-pin rejection, confidence scoring, and entity-accurate Google Maps navigation URLs.
"""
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

USER_AGENT = "LocateU-India-Temples/3.0 (ramachidvilas@gmail.com)"
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
)

_CACHE: dict[str, tuple[float, Any]] = {}
_CACHE_TTL = 1800.0
_CACHE_MAX = 256

# Non-temple OSM tag values that indicate a mispinned venue rather than a real temple
_BAD_AMENITIES = {
    "school", "college", "university", "hospital", "clinic", "doctors", "pharmacy",
    "bank", "atm", "restaurant", "cafe", "fast_food", "bar", "pub", "fuel", "parking",
    "cinema", "theatre", "marketplace", "bus_station", "toilets", "police", "post_office",
    "community_centre", "events_venue", "library", "nightclub", "car_wash",
}
_BAD_LEISURE = {
    "stadium", "track", "pitch", "sports_centre", "playground", "swimming_pool",
    "fitness_centre", "golf_course", "water_park", "amusement_arcade",
}
_BAD_BUILDINGS = {
    "commercial", "retail", "industrial", "warehouse", "apartments", "hotel",
    "office", "hospital", "school", "college", "stadium", "supermarket", "kiosk",
    "garage", "parking", "residential", "house",
}
_BAD_TOURISM = {"hotel", "motel", "hostel", "guest_house", "apartment", "resort"}

_BAD_ADDR_KEYWORDS = (
    "sports stadium", "stadium", "track,", "race track", "multiplex", "shopping mall",
    "gold buyer", "jeweller", "showroom", "petrol", "hospital", "nursing home",
    "diagnostic", "pharmacy", "cinema", "supermarket", "car service", "service center",
    "apartments", "enclave", "residency", "lodge", "bus stand", "railway station",
)

_BAD_NAME_KEYWORDS = (
    "junction", "circle", "colony", "layout", "apartments", "towers", "plaza",
    "enclave", "residency", "hospital", "clinic", "medical", "pharmacy", "jewellers",
    "gold", "traders", "enterprises", "travels", "motors", "bakery", "hotel", "lodge",
    "mess", "tiffin", "restaurant", "cafe", "school", "college", "university", "hostel",
    "diagnostic", "laboratory", "supermarket", "store", "mart", "shop", "agency",
    "builders", "infra", "function hall", "kalyana mandapam", "cinema", "multiplex",
    "stadium", "ground", "bus stop", "bus stand", "petrol", "bunk", "atm", "bank",
    "real estate", "garments", "textiles", "silks", "hardware", "electronics",
)

_GENERIC_ONLY_NAMES = {
    "temple", "hindu temple", "mandir", "gudi", "kovil", "koil", "alayam",
    "devalayam", "shrine", "place of worship", "worship", "tmple", "templ",
}

_TYPO_PATTERNS = (
    (re.compile(r"\btmple\b", re.I), "Temple"),
    (re.compile(r"\btample\b", re.I), "Temple"),
    (re.compile(r"\btempl\b", re.I), "Temple"),
    (re.compile(r"\btempel\b", re.I), "Temple"),
    (re.compile(r"\bmndir\b", re.I), "Mandir"),
)


def _geoapify_key() -> str:
    try:
        key = (getattr(get_settings(), "GEOAPIFY_API_KEY", "") or "").strip()
        if key:
            return key
    except Exception:
        pass
    return (os.getenv("GEOAPIFY_API_KEY") or "").strip()


def _google_maps_key() -> str:
    try:
        key = (getattr(get_settings(), "GOOGLE_MAPS_API_KEY", "") or "").strip()
        if key:
            return key
    except Exception:
        pass
    return (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()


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


def _http_json(
    url: str,
    data: bytes | None = None,
    timeout: float = 14.0,
    extra_headers: dict[str, str] | None = None,
    method: str | None = None,
) -> Any:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if data is not None and not (extra_headers and "Content-Type" in extra_headers):
        headers["Content-Type"] = "application/x-www-form-urlencoded; charset=utf-8"
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _clean_name(name: str) -> str:
    s = " ".join(str(name or "").split()).strip()
    if not s:
        return ""
    if s.islower() or s.isupper():
        return s.title()
    return s


def _has_typo(name: str) -> bool:
    return any(pat.search(name) for pat, _ in _TYPO_PATTERNS)


def _fix_typos(name: str) -> str:
    fixed = name
    for pat, repl in _TYPO_PATTERNS:
        fixed = pat.sub(repl, fixed)
    return fixed


def _dedupe_key(name: str) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", _fix_typos(name).lower())
    stop = {
        "sri", "shri", "shree", "temple", "mandir", "kovil", "koil",
        "alayam", "devalayam", "gudi", "swamy", "swami", "vari", "the", "of",
    }
    tokens = [w for w in s.split() if w not in stop]
    return " ".join(tokens) or s.strip()


def _infer_deity(name: str, raw: dict[str, Any]) -> str:
    text = f"{raw.get('deity', '')} {name}".lower()
    if any(k in text for k in ("shiva", "siva", "mahadev", "eswara", "eshwara", "iswara", "linga", "mallikarjuna", "viswanath", "vishwanath", "kaleswara", "bhimeswara", "someshwara", "nataraja", "kedarnath", "rudra", "neelakanta", "shivalayam", "sivalayam")):
        return "Shiva"
    if any(k in text for k in ("vishnu", "venkateswara", "venkateshwara", "balaji", "rama", "ram ", "ramalayam", "kodandarama", "krishna", "narayana", "narasimha", "satyanarayana", "perumal", "ranganatha", "jagannath", "padmanabha", "govinda", "madhava", "vitthal", "panduranga")):
        return "Vishnu / Rama / Krishna"
    if any(k in text for k in ("devi", "durga", "amma", "ammavaru", "kali", "lakshmi", "saraswati", "meenakshi", "parvati", "shakti", "kamakshi", "bhavani", "chamundi", "poleramma", "nookalamma", "paidithalli", "kanaka", "annapurna", "vaishno", "mariamman", "bhagavathy", "mahalakshmi", "renuka", "ellamma", "pochamma", "sattemma", "talupulamma")):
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
    rel = str(raw.get("religion") or "").strip().lower()
    if rel and rel != "hindu":
        return False

    lname = _fix_typos(name).lower()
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

    if any(k in lname for k in _BAD_NAME_KEYWORDS):
        return False

    if rel == "hindu" or any("hinduism" in c for c in cats):
        return True
    if str(raw.get("historic") or "").lower() == "temple" or str(raw.get("building") or "").lower() == "temple":
        return True

    hindu_hints = (
        "temple", "mandir", "kovil", "koil", "alayam", "devalayam", "gudi",
        "shivalayam", "sivalayam", "ramalayam", "ammavaru", "devi", "durga",
        "kali", "lakshmi", "saraswati", "shiva", "siva", "mahadev", "rama",
        "krishna", "vishnu", "venkateswara", "venkateshwara", "balaji",
        "hanuman", "anjaneya", "ganesh", "ganesha", "vinayaka", "ganapati",
        "narasimha", "subrahmanya", "subramanya", "murugan", "ayyappa",
        "sai baba", "saibaba", "dattatreya", "raghavendra", "shani",
        "navagraha", "surya", "peetham", "kshetram", "ashram", "matha",
        "mutt", "bhairava", "poleramma", "nookalamma", "satyanarayana",
        "perumal", "ranganatha", "meenakshi", "kamakshi", "chamundi",
        "mariamman", "bhagavathy", "eswara", "eshwara", "iswara", "linga",
    )
    return any(k in lname for k in hindu_hints)


def _is_suspicious_location(name: str, address: str, raw: dict[str, Any]) -> bool:
    """Reject mispinned OSM/Geoapify points on tracks, stadiums, shops, roads, or commercial buildings."""
    has_wiki = bool(raw.get("wikidata") or raw.get("wikipedia"))
    is_explicit_temple_building = (
        str(raw.get("building") or "").lower() == "temple"
        or str(raw.get("historic") or "").lower() == "temple"
    )

    if raw.get("shop") or raw.get("office") or raw.get("highway") or raw.get("railway"):
        return True
    if str(raw.get("amenity") or "").lower() in _BAD_AMENITIES:
        return True
    if str(raw.get("leisure") or "").lower() in _BAD_LEISURE:
        return True
    if str(raw.get("tourism") or "").lower() in _BAD_TOURISM:
        return True
    if str(raw.get("building") or "").lower() in _BAD_BUILDINGS and not has_wiki:
        return True

    lname = _fix_typos(name).lower().strip()
    if len(lname) < 4 or lname in _GENERIC_ONLY_NAMES:
        return True
    if any(k in lname for k in _BAD_NAME_KEYWORDS) and not has_wiki:
        return True

    laddr = (address or "").lower()
    if not has_wiki and not is_explicit_temple_building:
        if any(k in laddr for k in _BAD_ADDR_KEYWORDS):
            return True

    return False


def _extract_nav_locality(address: str, fallback_label: str) -> str:
    """Extract clean city/town/state tokens for Google Maps entity lookup (drops noisy street/track prefixes)."""
    raw_text = address or fallback_label or ""
    parts = [p.strip() for p in raw_text.split(",") if p.strip()]
    cleaned: list[str] = []
    skip_words = (
        "track", "stadium", "main road", "road", "street", "lane", "rd", "nh ",
        "sh ", "near ", "opposite ", "opp ", "plot ", "door ", "flat ", "block ",
    )
    for p in parts:
        lp = p.lower()
        # Skip pure postal codes
        if re.fullmatch(r"[0-9\s-]{5,8}", lp):
            continue
        if any(lp.startswith(sw) or f" {sw}" in lp for sw in skip_words):
            continue
        # Strip trailing postal codes like "Nagamalli Thota - 533003"
        p_clean = re.sub(r"\s*[-,]?\s*\b\d{6}\b", "", p).strip()
        p_clean = re.sub(r"\b(Rural|Urban)\b", "", p_clean, flags=re.I).strip()
        if p_clean and p_clean.lower() not in [c.lower() for c in cleaned]:
            cleaned.append(p_clean)
    if not cleaned and fallback_label:
        return fallback_label
    # Keep last 3 meaningful administrative tokens (e.g. Area/City, State, India)
    tail = cleaned[-3:] if len(cleaned) > 3 else cleaned
    if tail and tail[-1].lower() != "india":
        tail.append("India")
    return ", ".join(tail)


def _build_google_maps_urls(
    name: str,
    address: str,
    place_label: str,
    lat: float,
    lon: float,
    google_place_id: str = "",
) -> tuple[str, str]:
    """Build entity-accurate Google Maps direction URL so Navigate opens the real temple, not a nearby junction."""
    pin_url = f"https://www.google.com/maps/search/?api=1&query={lat:.6f},{lon:.6f}"
    if google_place_id:
        qs = urllib.parse.urlencode({
            "api": "1",
            "destination": name,
            "destination_place_id": google_place_id,
            "travelmode": "driving",
        })
        return f"https://www.google.com/maps/dir/?{qs}", pin_url

    locality = _extract_nav_locality(address, place_label)
    nav_dest = f"{name}, {locality}" if locality else name
    qs = urllib.parse.urlencode({
        "api": "1",
        "destination": nav_dest,
        "travelmode": "driving",
    })
    return f"https://www.google.com/maps/dir/?{qs}", pin_url


def _local_name(raw: dict[str, Any], primary: str) -> str:
    for k in ("name:te", "name:hi", "name:ta", "name:kn", "name:ml", "name:mr", "name:bn", "name:gu", "name:or", "int_name"):
        v = str(raw.get(k) or "").strip()
        if v and v.lower() != primary.lower():
            return v
    raw_name = str(raw.get("name") or "").strip()
    if raw_name and raw_name.lower() != primary.lower() and _fix_typos(raw_name).lower() != primary.lower():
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


def _query_google_places_temples(lat: float, lon: float, radius_km: float, place_label: str) -> list[dict[str, Any]]:
    """Highest-accuracy source when GOOGLE_MAPS_API_KEY (Places API New) is configured."""
    gkey = _google_maps_key()
    if not gkey:
        return []

    radius_m = float(min(max(radius_km, 0.5), 35.0) * 1000.0)
    ck = f"gpl:{lat:.3f},{lon:.3f},{int(radius_m)}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    body = json.dumps({
        "includedTypes": ["hindu_temple"],
        "maxResultCount": 20,
        "rankPreference": "DISTANCE",
        "locationRestriction": {
            "circle": {
                "center": {"latitude": lat, "longitude": lon},
                "radius": radius_m,
            }
        },
    }).encode("utf-8")

    try:
        data = _http_json(
            "https://places.googleapis.com/v1/places:searchNearby",
            data=body,
            timeout=10.0,
            extra_headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": gkey,
                "X-Goog-FieldMask": (
                    "places.id,places.displayName,places.formattedAddress,"
                    "places.location,places.rating,places.userRatingCount,"
                    "places.businessStatus,places.googleMapsUri,places.websiteUri"
                ),
            },
            method="POST",
        )
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    for p in data.get("places") or []:
        status = str(p.get("businessStatus") or "OPERATIONAL")
        if status != "OPERATIONAL":
            continue
        loc = p.get("location") or {}
        tlat, tlon = loc.get("latitude"), loc.get("longitude")
        if tlat is None or tlon is None:
            continue
        name = _clean_name((p.get("displayName") or {}).get("text") or "")
        if not name or not _is_hindu_temple(name, ["hinduism"], {"religion": "hindu"}):
            continue
        address = str(p.get("formattedAddress") or place_label).strip()
        pid = str(p.get("id") or "").strip()
        rating = p.get("rating")
        reviews = p.get("userRatingCount") or 0
        conf = 96 if reviews >= 10 else (88 if reviews >= 1 else 78)
        g_dir_url, g_pin_url = _build_google_maps_urls(name, address, place_label, float(tlat), float(tlon), pid)
        out.append({
            "id": f"gpl-{pid or len(out)}",
            "name": name,
            "local_name": "",
            "deity": _infer_deity(name, {}),
            "lat": round(float(tlat), 6),
            "lon": round(float(tlon), 6),
            "distance_km": _haversine_km(lat, lon, float(tlat), float(tlon)),
            "address": address,
            "precision": "Google Verified",
            "verified": True,
            "confidence": conf,
            "rating": float(rating) if rating is not None else None,
            "review_count": int(reviews) if reviews else None,
            "google_place_id": pid,
            "google_maps_url": g_dir_url,
            "google_maps_pin_url": str(p.get("googleMapsUri") or g_pin_url),
            "opening_hours": "",
            "website": str(p.get("websiteUri") or "").strip(),
            "wikipedia": "",
            "osm_url": str(p.get("googleMapsUri") or g_pin_url),
        })

    out.sort(key=lambda x: x["distance_km"])
    if out:
        _cache_set(ck, out)
    return out


def _query_wikipedia_temples(lat: float, lon: float, radius_km: float, place_label: str) -> list[dict[str, Any]]:
    """Free Wikipedia GeoSearch for notable, real verified temples."""
    radius_m = int(min(max(radius_km, 1.0), 10.0) * 1000)
    ck = f"wiki:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    qs = urllib.parse.urlencode({
        "action": "query",
        "list": "geosearch",
        "gscoord": f"{lat:.5f}|{lon:.5f}",
        "gsradius": str(radius_m),
        "gslimit": "50",
        "format": "json",
    })
    try:
        data = _http_json(f"https://en.wikipedia.org/w/api.php?{qs}", timeout=8.0)
        rows = (data.get("query") or {}).get("geosearch") or []
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    temple_words = ("temple", "mandir", "kovil", "devalayam", "alayam", "kshetram", "peetham", "shrine", "matha", "shivalayam", "swamy", "swami")
    for r in rows:
        title = _clean_name(r.get("title") or "")
        if not title:
            continue
        if not any(w in title.lower() for w in temple_words):
            continue
        if not _is_hindu_temple(title, [], {}):
            continue
        tlat, tlon = float(r["lat"]), float(r["lon"])
        wiki_url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
        g_dir_url, g_pin_url = _build_google_maps_urls(title, place_label, place_label, tlat, tlon)
        out.append({
            "id": f"wiki-{r.get('pageid')}",
            "name": title,
            "local_name": "",
            "deity": _infer_deity(title, {}),
            "lat": round(tlat, 6),
            "lon": round(tlon, 6),
            "distance_km": _haversine_km(lat, lon, tlat, tlon),
            "address": place_label,
            "precision": "Verified Landmark",
            "verified": True,
            "confidence": 94,
            "rating": None,
            "review_count": None,
            "google_place_id": "",
            "google_maps_url": g_dir_url,
            "google_maps_pin_url": g_pin_url,
            "opening_hours": "",
            "website": "",
            "wikipedia": wiki_url,
            "osm_url": wiki_url,
            "_source": "wikipedia",
        })

    _cache_set(ck, out)
    return out


def _score_osm_temple(
    name: str,
    raw: dict[str, Any],
    cats: list[str],
    is_way_or_rel: bool,
    from_live_overpass: bool,
) -> int:
    score = 0
    rel = str(raw.get("religion") or "").strip().lower()
    amenity = str(raw.get("amenity") or "").strip().lower()
    bldg = str(raw.get("building") or "").strip().lower()
    hist = str(raw.get("historic") or "").strip().lower()

    if amenity == "place_of_worship" and rel == "hindu":
        score += 48
    elif any("hinduism" in c for c in cats) or rel == "hindu":
        score += 40
    elif bldg == "temple" or hist == "temple":
        score += 42
    else:
        score += 24

    if bldg == "temple" or hist == "temple":
        score += 18
    elif is_way_or_rel and (rel == "hindu" or any("hinduism" in c for c in cats)):
        score += 12

    if raw.get("wikidata") or raw.get("wikipedia"):
        score += 25
    if raw.get("deity"):
        score += 10
    if any(raw.get(k) for k in ("name:te", "name:hi", "name:ta", "name:kn", "name:ml", "name:mr", "name:bn")):
        score += 10
    if raw.get("opening_hours") or raw.get("website") or raw.get("contact:website") or raw.get("operator"):
        score += 10
    if any(raw.get(k) for k in ("addr:street", "addr:village", "addr:city", "addr:suburb")):
        score += 6
    if from_live_overpass:
        score += 8

    # Strong penalty for misspelled or suspiciously short unverified names
    if _has_typo(name):
        score -= 28
    words = [w for w in re.sub(r"[^a-zA-Z\s]", " ", name).split() if len(w) > 1]
    if len(words) < 2 and not (raw.get("wikidata") or raw.get("wikipedia") or bldg == "temple"):
        score -= 10

    return max(0, min(100, score))


def _query_overpass_live(lat: float, lon: float, radius_km: float, place_label: str) -> tuple[list[dict[str, Any]], bool, int]:
    """Query live OpenStreetMap Overpass for real Hindu temples with full tag inspection."""
    radius_m = int(min(max(radius_km, 0.5), 35.0) * 1000)
    ck = f"ovp3:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    ql = (
        "[out:json][timeout:16];("
        f'nwr["amenity"="place_of_worship"]["religion"="hindu"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'nwr["building"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        f'nwr["historic"="temple"](around:{radius_m},{lat:.6f},{lon:.6f});'
        ");out center tags 200;"
    )
    payload = urllib.parse.urlencode({"data": ql}).encode("utf-8")

    elements: list[dict[str, Any]] = []
    succeeded = False
    for mirror in OVERPASS_MIRRORS:
        try:
            data = _http_json(mirror, data=payload, timeout=17.0)
            elements = data.get("elements") or []
            succeeded = True
            break
        except Exception:
            continue

    items: list[dict[str, Any]] = []
    rejected = 0
    for el in elements:
        tags = el.get("tags") or {}
        is_way_or_rel = el.get("type") != "node"
        if not is_way_or_rel:
            tlat, tlon = el.get("lat"), el.get("lon")
        else:
            center = el.get("center") or {}
            tlat, tlon = center.get("lat"), center.get("lon")
        if tlat is None or tlon is None:
            continue
        tlat_f, tlon_f = float(tlat), float(tlon)
        raw_name = _clean_name(
            tags.get("name:en")
            or tags.get("name")
            or (f"{tags.get('deity')} Temple" if tags.get("deity") else "")
        )
        if not raw_name:
            rejected += 1
            continue
        address = _build_osm_address(tags, place_label)
        if not _is_hindu_temple(raw_name, [], tags) or _is_suspicious_location(raw_name, address, tags):
            rejected += 1
            continue

        conf = _score_osm_temple(raw_name, tags, [], is_way_or_rel, from_live_overpass=True)
        if conf < 48:
            rejected += 1
            continue

        display_name = _fix_typos(raw_name)
        g_dir_url, g_pin_url = _build_google_maps_urls(display_name, address, place_label, tlat_f, tlon_f)
        items.append({
            "id": f"osm-{el.get('type', 'node')}-{el.get('id')}",
            "name": display_name,
            "local_name": _local_name(tags, display_name),
            "deity": _infer_deity(display_name, tags),
            "lat": round(tlat_f, 6),
            "lon": round(tlon_f, 6),
            "distance_km": _haversine_km(lat, lon, tlat_f, tlon_f),
            "address": address,
            "precision": "Verified Temple" if conf >= 65 else "Community Shrine",
            "verified": conf >= 65,
            "confidence": conf,
            "rating": None,
            "review_count": None,
            "google_place_id": "",
            "google_maps_url": g_dir_url,
            "google_maps_pin_url": g_pin_url,
            "opening_hours": str(tags.get("opening_hours") or "").strip(),
            "website": str(tags.get("website") or tags.get("contact:website") or "").strip(),
            "wikipedia": str(tags.get("wikipedia") or "").strip(),
            "osm_url": f"https://www.openstreetmap.org/{el.get('type', 'node')}/{el.get('id')}",
            "_source": "overpass",
        })

    res = (items, succeeded, rejected)
    if succeeded:
        _cache_set(ck, res)
    return res


def _query_geoapify_temples(lat: float, lon: float, radius_km: float, place_label: str) -> tuple[list[dict[str, Any]], int]:
    api_key = _geoapify_key()
    if not api_key:
        return ([], 0)

    radius_m = int(min(max(radius_km, 0.5), 35.0) * 1000)
    ck = f"gpy3:{lat:.3f},{lon:.3f},{radius_m}"
    cached = _cache_get(ck)
    if cached is not None:
        return cached

    qs = urllib.parse.urlencode({
        "categories": "religion.place_of_worship.hinduism,religion.place_of_worship",
        "filter": f"circle:{lon:.6f},{lat:.6f},{radius_m}",
        "bias": f"proximity:{lon:.6f},{lat:.6f}",
        "limit": "120",
        "apiKey": api_key,
    })
    try:
        data = _http_json(f"https://api.geoapify.com/v2/places?{qs}", timeout=12.0)
        features = data.get("features") or []
    except Exception:
        return ([], 0)

    items: list[dict[str, Any]] = []
    rejected = 0
    for idx, f in enumerate(features):
        props = f.get("properties") or {}
        coords = (f.get("geometry") or {}).get("coordinates") or []
        tlat = props.get("lat") if props.get("lat") is not None else (coords[1] if len(coords) >= 2 else None)
        tlon = props.get("lon") if props.get("lon") is not None else (coords[0] if len(coords) >= 2 else None)
        if tlat is None or tlon is None:
            continue
        tlat_f, tlon_f = float(tlat), float(tlon)
        raw = (props.get("datasource") or {}).get("raw") or {}
        cats = [str(c).lower() for c in (props.get("categories") or [])]

        raw_name = _clean_name(
            props.get("name")
            or raw.get("name:en")
            or raw.get("name")
            or (f"{raw.get('deity')} Temple" if raw.get("deity") else "")
        )
        if not raw_name:
            rejected += 1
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
        if address.lower().startswith(raw_name.lower() + ","):
            address = address[len(raw_name) + 1:].strip()

        if not _is_hindu_temple(raw_name, cats, raw) or _is_suspicious_location(raw_name, address, raw):
            rejected += 1
            continue

        osm_type = str(raw.get("osm_type") or "").lower()
        osm_id = raw.get("osm_id")
        is_way_or_rel = osm_type in ("w", "r")
        conf = _score_osm_temple(raw_name, raw, cats, is_way_or_rel, from_live_overpass=False)
        if conf < 46:
            rejected += 1
            continue

        display_name = _fix_typos(raw_name)
        if osm_type == "w" and osm_id:
            osm_url = f"https://www.openstreetmap.org/way/{osm_id}"
        elif osm_type == "r" and osm_id:
            osm_url = f"https://www.openstreetmap.org/relation/{osm_id}"
        elif osm_id:
            osm_url = f"https://www.openstreetmap.org/node/{osm_id}"
        else:
            osm_url = f"https://www.openstreetmap.org/?mlat={tlat_f:.6f}&mlon={tlon_f:.6f}#map=18/{tlat_f:.6f}/{tlon_f:.6f}"

        g_dir_url, g_pin_url = _build_google_maps_urls(display_name, address, place_label, tlat_f, tlon_f)
        items.append({
            "id": str(props.get("place_id") or f"gpy-{idx}-{tlat_f:.5f}-{tlon_f:.5f}"),
            "name": display_name,
            "local_name": _local_name(raw, display_name),
            "deity": _infer_deity(display_name, raw),
            "lat": round(tlat_f, 6),
            "lon": round(tlon_f, 6),
            "distance_km": _haversine_km(lat, lon, tlat_f, tlon_f),
            "address": address,
            "precision": "Verified Temple" if conf >= 65 else "Community Shrine",
            "verified": conf >= 65,
            "confidence": conf,
            "rating": None,
            "review_count": None,
            "google_place_id": "",
            "google_maps_url": g_dir_url,
            "google_maps_pin_url": g_pin_url,
            "opening_hours": str(raw.get("opening_hours") or "").strip(),
            "website": str(raw.get("website") or raw.get("contact:website") or "").strip(),
            "wikipedia": str(raw.get("wikipedia") or "").strip(),
            "osm_url": osm_url,
            "_source": "geoapify",
        })

    res = (items, rejected)
    _cache_set(ck, res)
    return res


def _merge_and_verify(
    overpass_items: list[dict[str, Any]],
    overpass_ok: bool,
    geoapify_items: list[dict[str, Any]],
    wiki_items: list[dict[str, Any]],
    max_radius_km: float,
) -> tuple[list[dict[str, Any]], int]:
    """Cross-verify pins across Live Overpass, Geoapify, and Wikipedia; drop uncorroborated ghosts."""
    extra_rejected = 0

    # Boost Overpass items if Geoapify also has them (and enrich address if Geoapify formatted is cleaner)
    matched_gpy: set[int] = set()
    for ov in overpass_items:
        k1 = _dedupe_key(ov["name"])
        for gi, gp in enumerate(geoapify_items):
            if _haversine_km(ov["lat"], ov["lon"], gp["lat"], gp["lon"]) <= 0.14:
                k2 = _dedupe_key(gp["name"])
                if k1 == k2 or (k1 and k2 and (k1 in k2 or k2 in k1)):
                    matched_gpy.add(gi)
                    ov["confidence"] = min(98, ov["confidence"] + 12)
                    if len(gp["address"]) > len(ov["address"]) and not any(b in gp["address"].lower() for b in _BAD_ADDR_KEYWORDS):
                        ov["address"] = gp["address"]
                    break

    # Penalize Geoapify-only pins if Live Overpass succeeded (prevents stale/deleted OSM spam pins)
    kept_geoapify: list[dict[str, Any]] = []
    for gi, gp in enumerate(geoapify_items):
        if gi in matched_gpy:
            continue
        if overpass_ok:
            gp["confidence"] = max(0, gp["confidence"] - 22)
        if gp["confidence"] < 52:
            extra_rejected += 1
            continue
        kept_geoapify.append(gp)

    combined = list(wiki_items) + list(overpass_items) + kept_geoapify

    # Cross-boost OSM pins that match Wikipedia landmarks
    for item in combined:
        if item.get("_source") == "wikipedia":
            continue
        k1 = _dedupe_key(item["name"])
        for w in wiki_items:
            if _haversine_km(item["lat"], item["lon"], w["lat"], w["lon"]) <= 0.35:
                k2 = _dedupe_key(w["name"])
                if k1 == k2 or (k1 and k2 and (k1 in k2 or k2 in k1)):
                    item["confidence"] = max(item["confidence"], 95)
                    item["verified"] = True
                    item["precision"] = "Verified Landmark"
                    if not item["wikipedia"]:
                        item["wikipedia"] = w["wikipedia"]
                    break

    # Final badge & confidence threshold pass
    within: list[dict[str, Any]] = []
    for x in combined:
        if x["distance_km"] > max_radius_km + 0.15:
            continue
        if x["confidence"] < 52:
            extra_rejected += 1
            continue
        x["verified"] = x["confidence"] >= 65
        if x["precision"] not in ("Google Verified", "Verified Landmark"):
            x["precision"] = "Verified Temple" if x["verified"] else "Community Shrine"
        within.append(x)

    # Deduplicate prioritizing highest confidence first, then closest distance
    within.sort(key=lambda x: (-x["confidence"], x["distance_km"]))
    deduped: list[dict[str, Any]] = []
    for item in within:
        k1 = _dedupe_key(item["name"])
        is_dup = False
        for kept in deduped:
            if _haversine_km(item["lat"], item["lon"], kept["lat"], kept["lon"]) < 0.12:
                k2 = _dedupe_key(kept["name"])
                if k1 == k2 or (k1 and k2 and (k1 in k2 or k2 in k1)):
                    is_dup = True
                    break
        if not is_dup:
            item.pop("_source", None)
            deduped.append(item)

    # Sort verified temples closest-first, then community shrines closest-first
    deduped.sort(key=lambda x: (0 if x["verified"] else 1, x["distance_km"]))
    return deduped, extra_rejected


@router.get("/discover")
async def discover_temples(
    place: str = Query("", max_length=120, description="Any Indian village, town, mandal, district, or city"),
    lat: float | None = Query(None, ge=5.0, le=38.5),
    lon: float | None = Query(None, ge=67.0, le=98.5),
    radius_km: float = Query(8.0, ge=0.5, le=35.0),
    q: str = Query("", max_length=80),
    deity: str = Query("", max_length=40),
    verified_only: bool = Query(False),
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
    filtered_out = 0
    source = "Cross-Verified Temple Index"

    # 1) Highest accuracy: Google Places API (automatic if GOOGLE_MAPS_API_KEY is configured)
    if _google_maps_key():
        temples = await asyncio.to_thread(_query_google_places_temples, center_lat, center_lon, radius_km, resolved_name)
        if temples:
            source = "Google Places Verified Index"

    # 2) Free High-Accuracy Cross-Verification Engine (Live OSM Overpass + Wikipedia + Geoapify)
    if not temples:
        ovp_task = asyncio.to_thread(_query_overpass_live, center_lat, center_lon, radius_km, resolved_name)
        gpy_task = asyncio.to_thread(_query_geoapify_temples, center_lat, center_lon, radius_km, resolved_name)
        wiki_task = asyncio.to_thread(_query_wikipedia_temples, center_lat, center_lon, radius_km, resolved_name)
        (ovp_items, ovp_ok, ovp_rej), (gpy_items, gpy_rej), wiki_items = await asyncio.gather(ovp_task, gpy_task, wiki_task)

        temples, merge_rej = _merge_and_verify(ovp_items, ovp_ok, gpy_items, wiki_items, radius_km)
        filtered_out = ovp_rej + gpy_rej + merge_rej
        if ovp_ok and wiki_items:
            source = "OSM Live + Wikipedia Verified"
        elif ovp_ok:
            source = "OSM Live Verified Index"
        else:
            source = "Geoapify Filtered Index"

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

    verified_count = sum(1 for t in temples if t.get("verified"))
    if verified_only and verified_count > 0:
        temples = [t for t in temples if t.get("verified")]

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
        "verified_count": verified_count,
        "filtered_out_count": filtered_out,
        "temples": temples[:limit],
    }
