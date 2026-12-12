import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Crosshair,
  Droplets,
  MapPin,
  Pencil,
  Search,
  Umbrella,
  Wind,
  X,
} from 'lucide-react';
import { getWeatherTheme } from '@/lib/weatherTheme';
import { useMap } from '@/stores/map';

export interface CustomHomeLocation {
  label: string;
  lat: number;
  lon: number;
}

interface Props {
  coords: { lat: number; lon: number };
  hasGps: boolean;
  locationLabel: string;
  customLocation: CustomHomeLocation | null;
  onSetCustomLocation: (loc: CustomHomeLocation | null) => void;
  onDetectGps: () => void;
}

interface CozyWeather {
  tempC: number;
  feelsLikeC: number;
  maxC: number | null;
  minC: number | null;
  humidity: number | null;
  windKmh: number;
  rainPct: number | null;
  code: number;
  isDay: boolean;
  localHour: number;
}

interface PlaceHit {
  label: string;
  area: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  distance_km: number | null;
}

export function HomeWeatherCard({
  coords,
  hasGps,
  locationLabel,
  customLocation,
  onSetCustomLocation,
  onDetectGps,
}: Props) {
  const [weather, setWeather] = useState<CozyWeather | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [editingArea, setEditingArea] = useState(false);
  const [areaQuery, setAreaQuery] = useState('');
  const [areaSearching, setAreaSearching] = useState(false);
  const [areaMatches, setAreaMatches] = useState<PlaceHit[]>([]);
  const [areaErr, setAreaErr] = useState<string | null>(null);

  const activeTarget = useMemo(() => {
    if (customLocation) {
      return { lat: customLocation.lat, lon: customLocation.lon, label: customLocation.label };
    }
    return {
      lat: coords.lat,
      lon: coords.lon,
      label: locationLabel || (hasGps ? 'Your Live GPS' : 'Kakinada, Andhra Pradesh'),
    };
  }, [customLocation, coords.lat, coords.lon, locationLabel, hasGps]);

  useEffect(() => {
    let active = true;
    const cacheKey = `locate_u:cozy_weather_v2:${activeTarget.lat.toFixed(4)},${activeTarget.lon.toFixed(4)}`;

    async function load() {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { ts: number; data: CozyWeather };
          if (Date.now() - parsed.ts < 5 * 60 * 1000) {
            if (active) {
              setWeather(parsed.data);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        // ignore
      }

      setLoading(true);
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${activeTarget.lat.toFixed(4)}&longitude=${activeTarget.lon.toFixed(4)}` +
          `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
          `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
          `&timezone=auto&forecast_days=1`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('Weather unavailable');
        const d = await res.json();
        const cur = d.current || {};
        const daily = d.daily || {};
        const localTimeStr = String(cur.time || '');
        const parsedHour = localTimeStr.includes('T') ? Number(localTimeStr.split('T')[1].slice(0, 2)) : new Date().getHours();

        const snap: CozyWeather = {
          tempC: Math.round(Number(cur.temperature_2m ?? 28)),
          feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 28)),
          maxC: daily.temperature_2m_max?.[0] != null ? Math.round(Number(daily.temperature_2m_max[0])) : null,
          minC: daily.temperature_2m_min?.[0] != null ? Math.round(Number(daily.temperature_2m_min[0])) : null,
          humidity: cur.relative_humidity_2m != null ? Math.round(Number(cur.relative_humidity_2m)) : null,
          windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
          rainPct: daily.precipitation_probability_max?.[0] != null ? Math.round(Number(daily.precipitation_probability_max[0])) : null,
          code: Number(cur.weather_code ?? 0),
          isDay: cur.is_day !== 0,
          localHour: Number.isFinite(parsedHour) ? parsedHour : new Date().getHours(),
        };

        if (active) {
          setWeather(snap);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: snap }));
          } catch {
            // ignore
          }
        }
      } catch {
        // silent fail - keep fallback sky
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [activeTarget.lat, activeTarget.lon]);

  async function searchExactArea(e: React.FormEvent) {
    e.preventDefault();
    const clean = areaQuery.trim();
    if (clean.length < 2) return;
    setAreaSearching(true);
    setAreaErr(null);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const qs = new URLSearchParams({
        q: clean,
        lat: coords.lat.toFixed(6),
        lon: coords.lon.toFixed(6),
        radius_km: '60',
        limit: '5',
      });
      const res = await fetch(`${apiBase}/fares/places?${qs.toString()}`);
      const data = await res.json();
      const hits: PlaceHit[] = Array.isArray(data?.results) ? data.results : [];
      if (hits.length === 0) {
        setAreaErr('No matching area found. Try adding your city (e.g. Valasapakala, Kakinada).');
      } else {
        setAreaMatches(hits);
      }
    } catch {
      setAreaErr('Could not search location right now.');
    } finally {
      setAreaSearching(false);
    }
  }

  function pickExactArea(hit: PlaceHit) {
    const cleanLabel =
      hit.area && hit.city && hit.area.toLowerCase() !== hit.city.toLowerCase()
        ? `${hit.area}, ${hit.city}`
        : hit.label;
    const pinned = { label: cleanLabel, lat: hit.lat, lon: hit.lon };
    useMap.getState().setPinnedLocation(pinned);
    onSetCustomLocation(pinned);
    setEditingArea(false);
    setAreaQuery('');
    setAreaMatches([]);
    setAreaErr(null);
  }

  const nowHour = weather?.localHour ?? new Date().getHours();
  const isDay = weather?.isDay ?? (nowHour >= 6 && nowHour < 19);
  const theme = getWeatherTheme(weather?.code ?? 1, isDay, nowHour);

  return (
    <section
      aria-label="Live local weather"
      style={{ background: theme.gradient }}
      className="relative overflow-hidden rounded-[26px] border border-white/[0.16] px-4 py-3.5 sm:px-5 sm:py-4 text-white"
    >
      {/* Dynamic Ambient Live-Sky Effects */}
      {theme.effect === 'stars' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'radial-gradient(1.5px 1.5px at 14% 24%, rgba(255,255,255,0.9), transparent), radial-gradient(1px 1px at 32% 68%, rgba(255,255,255,0.7), transparent), radial-gradient(1.5px 1.5px at 56% 18%, rgba(255,255,255,0.85), transparent), radial-gradient(1px 1px at 74% 52%, rgba(255,255,255,0.65), transparent), radial-gradient(1.5px 1.5px at 88% 28%, rgba(255,255,255,0.9), transparent), radial-gradient(1px 1px at 92% 76%, rgba(255,255,255,0.6), transparent)',
          }}
        />
      )}
      {theme.effect === 'sun' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(255,244,204,0.95) 0%, rgba(255,210,120,0) 70%)' }}
        />
      )}
      {(theme.effect === 'rain' || theme.effect === 'storm') && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(112deg, transparent 0px, transparent 14px, rgba(255,255,255,0.5) 15px, transparent 16px)',
          }}
        />
      )}
      {(theme.effect === 'clouds' || theme.effect === 'fog') && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -bottom-10 h-36 w-72 rounded-full opacity-25"
          style={{ background: 'radial-gradient(ellipse, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 70%)' }}
        />
      )}

      {/* Compact Single-Row Cozy Content */}
      <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/20 bg-black/20">
            <theme.Icon className="h-5 w-5 text-white" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-2xl sm:text-3xl font-extrabold tracking-[-0.04em] tabular-nums">
                {loading && !weather ? '--' : `${weather?.tempC ?? '--'}\u00B0C`}
              </span>
              <span className="text-xs sm:text-sm font-bold text-white/95">{theme.label}</span>
              <span className="rounded-full border border-white/20 bg-black/20 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                {theme.skyBadge}
              </span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-white/85">
              <span className="inline-flex items-center gap-1 font-semibold truncate max-w-[230px]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{activeTarget.label}</span>
              </span>
              {weather && (
                <>
                  <span className="opacity-60">|</span>
                  <span>Feels {weather.feelsLikeC}&deg;</span>
                  {weather.maxC !== null && weather.minC !== null && (
                    <>
                      <span className="opacity-60">|</span>
                      <span>
                        H {weather.maxC}&deg; / L {weather.minC}&deg;
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Micro metrics + Exact Area toggle + Full Forecast button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {weather && (
            <div className="hidden md:flex items-center gap-2 rounded-full border border-white/15 bg-black/20 px-3 py-1.5 text-[11px] font-semibold text-white/90">
              {weather.humidity !== null && (
                <span className="inline-flex items-center gap-1">
                  <Droplets className="h-3 w-3" /> {weather.humidity}%
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Wind className="h-3 w-3" /> {weather.windKmh} km/h
              </span>
              {weather.rainPct !== null && (
                <span className="inline-flex items-center gap-1">
                  <Umbrella className="h-3 w-3" /> {weather.rainPct}%
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setEditingArea((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/25 bg-black/20 px-3 text-[11px] font-semibold text-white transition hover:bg-black/35"
          >
            {editingArea ? <X className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
            {editingArea ? 'Close' : 'Area'}
          </button>

          <Link
            to="/discover"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3.5 text-[11px] font-bold text-[#081014] transition hover:bg-white/90"
          >
            Full Weather <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Collapsible Exact Area Picker */}
      {editingArea && (
        <div className="relative z-10 mt-3 rounded-2xl border border-white/20 bg-black/35 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/90">
            <span className="font-semibold">Pin your exact locality (e.g. Valasapakala, Kakinada):</span>
            {customLocation && (
              <button
                type="button"
                onClick={() => {
                  onSetCustomLocation(null);
                  setEditingArea(false);
                  onDetectGps();
                }}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <Crosshair className="h-3 w-3" /> Reset to GPS
              </button>
            )}
          </div>
          <form onSubmit={searchExactArea} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/65" />
              <input
                type="text"
                value={areaQuery}
                onChange={(e) => setAreaQuery(e.target.value)}
                placeholder="Type exact area & city..."
                className="h-9 w-full rounded-full border border-white/20 bg-black/30 pl-8 pr-3 text-xs text-white placeholder:text-white/60 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={areaSearching}
              className="h-9 rounded-full bg-white px-4 text-xs font-bold text-[#081014]"
            >
              {areaSearching ? '...' : 'Find'}
            </button>
          </form>
          {areaErr && <p className="text-[11px] text-amber-200">{areaErr}</p>}
          {areaMatches.length > 0 && (
            <div className="flex flex-col gap-1">
              {areaMatches.map((m, i) => (
                <button
                  key={`${m.label}-${i}`}
                  type="button"
                  onClick={() => pickExactArea(m)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-1.5 text-left text-xs text-white hover:bg-black/45"
                >
                  <span className="truncate">{m.label}</span>
                  {m.distance_km !== null && (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-300">{m.distance_km} km</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
