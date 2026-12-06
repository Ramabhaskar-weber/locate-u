"""World search and reverse geocoding (Nominatim, cached + throttled)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import District, State
from app.db.session import get_db
from app.providers.base import ProviderError
from app.providers.geocoding import get_geocoder
from app.schemas import NearestPlace, PlaceOut, ReverseResponse, SearchResponse
from app.services import india
from app.services.cache import cache_get, cache_key, cache_set

router = APIRouter(prefix="/geocode", tags=["geocoding"])

LANG_RE = r"^[a-z]{2}(-[A-Za-z]{2})?$"


async def _photon_search(q: str, limit: int):
    import httpx
    async with httpx.AsyncClient(timeout=8.0) as client:
        pr = await client.get("https://photon.komoot.io/api/", params={"q": q, "limit": limit})
        if pr.status_code != 200:
            return []
        feats = pr.json().get("features", [])
        out = []
        for i, f in enumerate(feats):
            coords = f.get("geometry", {}).get("coordinates")
            props = f.get("properties", {})
            if coords and len(coords) >= 2:
                dn = ", ".join([str(x) for x in [props.get("name"), props.get("street"), props.get("city") or props.get("town") or props.get("village"), props.get("state"), props.get("country")] if x])
                out.append({
                    "id": str(props.get("osm_id") or f"ph_{i}"),
                    "name": props.get("name") or dn.split(",")[0] or q,
                    "display_name": dn or q,
                    "lat": float(coords[1]),
                    "lon": float(coords[0]),
                    "category": props.get("osm_key") or "place",
                    "type": props.get("osm_value") or "place",
                    "importance": 0.5,
                    "source": "photon",
                })
        return out

@router.get("/search", response_model=SearchResponse)
async def search(
    q: Annotated[str, Query(min_length=2, max_length=200, description="Free-text place query (explicit submit only)")],
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
    lang: Annotated[str, Query(pattern=LANG_RE)] = "en",
    country: Annotated[str | None, Query(pattern=r"^[a-z]{2}(,[a-z]{2})*$")] = None,
    db: Session = Depends(get_db),
):
    query = " ".join(q.split())
    params = {"q": query.lower(), "limit": limit, "lang": lang, "country": country}
    key = cache_key("nominatim:search", params)
    hit = cache_get(db, key)
    if hit and hit[0]:
        payload, created = hit
        return SearchResponse(query=query, results=payload, cached=True, fetched_at=created, provider="nominatim")
    geoapify_key = (getattr(get_settings(), "GEOAPIFY_API_KEY", "") or "").strip()
    if geoapify_key:
        try:
            import httpx
            gparams = {"text": query, "limit": limit, "apiKey": geoapify_key}
            if country:
                gparams["filter"] = f"countrycode:{country}"
            async with httpx.AsyncClient(timeout=8.0) as client:
                gr = await client.get("https://api.geoapify.com/v1/geocode/search", params=gparams)
                if gr.status_code == 200:
                    feats = gr.json().get("features", [])
                    results = []
                    for i, f in enumerate(feats):
                        props = f.get("properties", {})
                        lat_v = props.get("lat")
                        lon_v = props.get("lon")
                        if lat_v is not None and lon_v is not None:
                            results.append({
                                "id": str(props.get("place_id") or f"ga_{i}"),
                                "name": props.get("name") or props.get("address_line1") or query,
                                "display_name": props.get("formatted") or query,
                                "lat": float(lat_v),
                                "lon": float(lon_v),
                                "category": props.get("category") or "place",
                                "type": props.get("result_type") or "place",
                                "importance": float(props.get("rank", {}).get("importance", 0.7)),
                                "source": "geoapify",
                            })
        except Exception:
            results = []
    else:
        results = []
    if not results:
        results = await get_geocoder().search(query, limit=limit, lang=lang, countrycodes=country, viewbox=None)
    gkey = (get_settings().GOOGLE_MAPS_API_KEY or "").strip()
    if not results and gkey:
        try:
            import httpx
            async with httpx.AsyncClient(timeout=8.0) as client:
                gr = await client.get("https://maps.googleapis.com/maps/api/geocode/json", params={"address": query, "region": "in", "key": gkey})
                if gr.status_code == 200:
                    for i, g in enumerate(gr.json().get("results", [])[:limit]):
                        loc = g.get("geometry", {}).get("location", {})
                        if "lat" in loc and "lng" in loc:
                            results.append({
                                "id": g.get("place_id", f"gm_{i}"),
                                "name": g.get("formatted_address", query).split(",")[0],
                                "display_name": g.get("formatted_address", query),
                                "lat": float(loc["lat"]),
                                "lon": float(loc["lng"]),
                                "category": "place",
                                "type": (g.get("types") or ["place"])[0],
                                "importance": 0.9,
                                "source": "google",
                            })
        except Exception:
            pass
    if not results:
        words = query.split()
        sub_queries = [query]
        if len(words) >= 3:
            sub_queries.append(" ".join(words[-3:]))
            sub_queries.append(" ".join(words[-2:]))
            sub_queries.append(f"{words[0]} {words[-1]}")
        for sq in sub_queries:
            try:
                results = await _photon_search(sq, limit)
                if results:
                    break
            except Exception:
                pass
    if results:
        cache_set(db, key, "nominatim:search", results, timedelta(days=get_settings().GEOCODE_CACHE_DAYS))
    return SearchResponse(query=query, results=results, cached=False,
                          fetched_at=datetime.now(timezone.utc), provider="nominatim")


@router.get("/reverse", response_model=ReverseResponse)
async def reverse(
    lat: Annotated[float, Query(ge=-90, le=90)],
    lon: Annotated[float, Query(ge=-180, le=180)],
    zoom: Annotated[int, Query(ge=3, le=18)] = 16,
    lang: Annotated[str, Query(pattern=LANG_RE)] = "en",
    db: Session = Depends(get_db),
):
    # Round to ~11 m for the cache key only; coordinates are not logged or stored per user.
    params = {"lat": round(lat, 4), "lon": round(lon, 4), "zoom": zoom, "lang": lang}
    key = cache_key("nominatim:reverse", params)
    near = _nearest(db, lat, lon)
    hit = cache_get(db, key)
    if hit:
        payload, created = hit
        return ReverseResponse(lat=lat, lon=lon, result=payload or None, nearest_india_places=near, cached=True,
                               fetched_at=created, provider="nominatim")
    try:
        result = await get_geocoder().reverse(params["lat"], params["lon"], zoom=zoom, lang=lang)
    except ProviderError:
        if near:  # local dataset still answers "where is this?" inside India
            return ReverseResponse(lat=lat, lon=lon, result=None, nearest_india_places=near, cached=False,
                                   fetched_at=datetime.now(timezone.utc), provider="local-fallback")
        raise
    cache_set(db, key, "nominatim:reverse", result or {}, timedelta(days=get_settings().GEOCODE_CACHE_DAYS))
    return ReverseResponse(lat=lat, lon=lon, result=result, nearest_india_places=near, cached=False,
                           fetched_at=datetime.now(timezone.utc), provider="nominatim")


def _nearest(db: Session, lat: float, lon: float) -> list[NearestPlace]:
    out = []
    for place, dist in india.nearest(db, lat, lon, limit=3, max_km=60):
        d = db.get(District, place.district_id)
        s = db.get(State, place.state_code)
        out.append(NearestPlace(place=PlaceOut.model_validate(place), district=d.name if d else None,
                                state=s.name if s else None, distance_km=round(dist, 2)))
    return out




