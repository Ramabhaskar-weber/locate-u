import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  Compass,
  Crosshair,
  Droplets,
  Eye,
  Gauge,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { LiveWeatherScene } from './LiveWeatherScene';
import { useMap } from '@/stores/map';
import { aqiInfo, getWeatherTheme, travelAdvice, uvInfo, windCompass } from '@/lib/weatherTheme';

interface Props {
  destination: { name: string; state: string; lat: number; lon: number };
  userOrigin: { lat: number; lon: number };
  hasGps: boolean;
  onDetectGps: () => void;
}

interface HourlyPoint {
  timeIso: string;
  hourLabel: string;
  hourNum: number;
  tempC: number;
  code: number;
  rainPct: number;
  isDay: boolean;
}

interface DailyPoint {
  date: string;
  dayLabel: string;
  code: number;
  maxC: number;
  minC: number;
  rainPct: number;
  windMax: number;
  uvMax: number | null;
  sunrise: string;
  sunset: string;
}

interface FullWeatherData {
  tempC: number;
  feelsLikeC: number;
  humidity: number | null;
  dewPointC: number | null;
  windKmh: number;
  windGustKmh: number | null;
  windDirDeg: number | null;
  pressureHpa: number | null;
  cloudCoverPct: number | null;
  visibilityKm: number | null;
  code: number;
  isDay: boolean;
  localHour: number;
  localTimeLabel: string;
  uvNow: number | null;
  sunrise: string;
  sunset: string;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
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

function fmtClock(iso: string): string {
  if (!iso || !iso.includes('T')) return '--';
  const [hStr, mStr] = iso.split('T')[1].slice(0, 5).split(':');
  const h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${ampm}`;
}

function fmtHourShort(iso: string, idx: number): string {
  if (idx === 0) return 'Now';
  if (!iso || !iso.includes('T')) return '';
  const h = Number(iso.split('T')[1].slice(0, 2));
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${ampm}`;
}

function fmtDay(iso: string, idx: number): string {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  try {
    return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

export function DiscoveryWeatherHub({ destination, userOrigin, hasGps, onDetectGps }: Props) {
  const mapUser = useMap((s) => s.user);
  const savedHomeArea = useMap((s) => s.pinnedLocation);
  const setSavedHomeArea = useMap((s) => s.setPinnedLocation);
  const [sourceMode, setSourceMode] = useState<'dest' | 'home' | 'custom'>(savedHomeArea || hasGps ? 'home' : 'dest');
  const [customSpot, setCustomSpot] = useState<{ label: string; lat: number; lon: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [saveAsExactHome, setSaveAsExactHome] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [searchHits, setSearchHits] = useState<PlaceHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  const [data, setData] = useState<FullWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Only switch to destination when user actually picks a NEW destination after initial render
  const prevDestKey = useRef(`${destination.lat.toFixed(4)},${destination.lon.toFixed(4)},${destination.name}`);
  useEffect(() => {
    const nextKey = `${destination.lat.toFixed(4)},${destination.lon.toFixed(4)},${destination.name}`;
    if (nextKey !== prevDestKey.current) {
      prevDestKey.current = nextKey;
      setSourceMode('dest');
    }
  }, [destination.lat, destination.lon, destination.name]);

  const activeTarget = useMemo(() => {
    if (sourceMode === 'custom' && customSpot) return customSpot;
    if (sourceMode === 'home') {
      if (savedHomeArea) return savedHomeArea;
      return {
        label: mapUser?.areaName || (hasGps ? 'My Live GPS Location' : 'Kakinada, Andhra Pradesh'),
        lat: userOrigin.lat,
        lon: userOrigin.lon,
      };
    }
    return {
      label: destination.state ? `${destination.name}, ${destination.state}` : destination.name,
      lat: destination.lat,
      lon: destination.lon,
    };
  }, [sourceMode, customSpot, savedHomeArea, mapUser?.areaName, hasGps, userOrigin.lat, userOrigin.lon, destination]);

  const isCoarseDesktopGps =
    sourceMode === 'home' && !savedHomeArea && mapUser != null && mapUser.accuracy > 250;

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      setError(null);
      try {
        const forecastUrl =
          `https://api.open-meteo.com/v1/forecast?latitude=${activeTarget.lat.toFixed(4)}&longitude=${activeTarget.lon.toFixed(4)}` +
          `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
          `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,weather_code,visibility,uv_index,is_day` +
          `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max` +
          `&timezone=auto&forecast_days=7`;

        const aqiUrl =
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${activeTarget.lat.toFixed(4)}&longitude=${activeTarget.lon.toFixed(4)}` +
          `&current=us_aqi,pm2_5,pm10,ozone&timezone=auto`;

        const [fRes, aRes] = await Promise.allSettled([fetch(forecastUrl, { cache: 'no-store' }), fetch(aqiUrl, { cache: 'no-store' })]);
        if (fRes.status !== 'fulfilled' || !fRes.value.ok) {
          throw new Error('Could not reach live weather server. Check your connection.');
        }
        const fJson = await fRes.value.json();
        const aJson = aRes.status === 'fulfilled' && aRes.value.ok ? await aRes.value.json() : null;

        const cur = fJson.current || {};
        const hourlyObj = fJson.hourly || {};
        const dailyObj = fJson.daily || {};
        const aqiCur = aJson?.current || {};

        const curTime = String(cur.time || '');
        const localHour = curTime.includes('T') ? Number(curTime.split('T')[1].slice(0, 2)) : new Date().getHours();

        // Find current hour index inside hourly array
        const hTimes: string[] = Array.isArray(hourlyObj.time) ? hourlyObj.time : [];
        const curPrefix = curTime.slice(0, 13);
        let startIdx = hTimes.findIndex((t) => t.startsWith(curPrefix));
        if (startIdx < 0) startIdx = 0;

        const hourly: HourlyPoint[] = hTimes.slice(startIdx, startIdx + 24).map((t, idx) => {
          const i = startIdx + idx;
          const hNum = t.includes('T') ? Number(t.split('T')[1].slice(0, 2)) : idx % 24;
          return {
            timeIso: t,
            hourLabel: fmtHourShort(t, idx),
            hourNum: hNum,
            tempC: Math.round(Number(hourlyObj.temperature_2m?.[i] ?? cur.temperature_2m ?? 28)),
            code: Number(hourlyObj.weather_code?.[i] ?? cur.weather_code ?? 0),
            rainPct: Math.round(Number(hourlyObj.precipitation_probability?.[i] ?? 0)),
            isDay: hourlyObj.is_day?.[i] !== 0,
          };
        });

        const dTimes: string[] = Array.isArray(dailyObj.time) ? dailyObj.time : [];
        const daily: DailyPoint[] = dTimes.slice(0, 7).map((dt, i) => ({
          date: dt,
          dayLabel: fmtDay(dt, i),
          code: Number(dailyObj.weather_code?.[i] ?? 0),
          maxC: Math.round(Number(dailyObj.temperature_2m_max?.[i] ?? 30)),
          minC: Math.round(Number(dailyObj.temperature_2m_min?.[i] ?? 22)),
          rainPct: Math.round(Number(dailyObj.precipitation_probability_max?.[i] ?? 0)),
          windMax: Math.round(Number(dailyObj.wind_speed_10m_max?.[i] ?? 0)),
          uvMax: dailyObj.uv_index_max?.[i] != null ? Number(Number(dailyObj.uv_index_max[i]).toFixed(1)) : null,
          sunrise: fmtClock(String(dailyObj.sunrise?.[i] || '')),
          sunset: fmtClock(String(dailyObj.sunset?.[i] || '')),
        }));

        const visMeters = hourlyObj.visibility?.[startIdx];
        const dewVal = hourlyObj.dew_point_2m?.[startIdx];
        const uvVal = hourlyObj.uv_index?.[startIdx];

        const parsed: FullWeatherData = {
          tempC: Math.round(Number(cur.temperature_2m ?? 28)),
          feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 28)),
          humidity: cur.relative_humidity_2m != null ? Math.round(Number(cur.relative_humidity_2m)) : null,
          dewPointC: dewVal != null ? Math.round(Number(dewVal)) : null,
          windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
          windGustKmh: cur.wind_gusts_10m != null ? Math.round(Number(cur.wind_gusts_10m)) : null,
          windDirDeg: cur.wind_direction_10m != null ? Number(cur.wind_direction_10m) : null,
          pressureHpa: cur.surface_pressure != null ? Math.round(Number(cur.surface_pressure)) : null,
          cloudCoverPct: cur.cloud_cover != null ? Math.round(Number(cur.cloud_cover)) : null,
          visibilityKm: visMeters != null ? Number((Number(visMeters) / 1000).toFixed(1)) : null,
          code: Number(cur.weather_code ?? 0),
          isDay: cur.is_day !== 0,
          localHour: Number.isFinite(localHour) ? localHour : new Date().getHours(),
          localTimeLabel: fmtClock(curTime),
          uvNow: uvVal != null ? Number(Number(uvVal).toFixed(1)) : daily[0]?.uvMax ?? null,
          sunrise: daily[0]?.sunrise || '--',
          sunset: daily[0]?.sunset || '--',
          hourly,
          daily,
          aqi: aqiCur.us_aqi != null ? Math.round(Number(aqiCur.us_aqi)) : null,
          pm25: aqiCur.pm2_5 != null ? Number(Number(aqiCur.pm2_5).toFixed(1)) : null,
          pm10: aqiCur.pm10 != null ? Number(Number(aqiCur.pm10).toFixed(1)) : null,
          ozone: aqiCur.ozone != null ? Math.round(Number(aqiCur.ozone)) : null,
        };

        if (active) setData(parsed);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load weather forecast.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAll();
    return () => {
      active = false;
    };
  }, [activeTarget.lat, activeTarget.lon, refreshTick]);

  async function searchCustomPlace(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (q.length < 2) return;
    setSearching(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const qs = new URLSearchParams({
        q,
        lat: userOrigin.lat.toFixed(6),
        lon: userOrigin.lon.toFixed(6),
        radius_km: '60',
        limit: '5',
      });
      setSearchErr(null);
      const res = await fetch(`${apiBase}/fares/places?${qs.toString()}`);
      const json = await res.json();
      const hits: PlaceHit[] = Array.isArray(json?.results) ? json.results : [];
      setSearchHits(hits);
      if (hits.length === 0) {
        setSearchErr('No exact match found. Try adding your city (e.g. Valasapakala, Kakinada).');
      }
    } catch {
      setSearchHits([]);
      setSearchErr('Could not search areas right now.');
    } finally {
      setSearching(false);
    }
  }

  const nowHour = data?.localHour ?? new Date().getHours();
  const isDay = data?.isDay ?? (nowHour >= 6 && nowHour < 19);
  const theme = getWeatherTheme(data?.code ?? 1, isDay, nowHour);
  const advice = data
    ? travelAdvice(data.tempC, data.feelsLikeC, data.daily[0]?.rainPct ?? null, data.code)
    : null;
  const aqiMeta = aqiInfo(data?.aqi ?? null);
  const uvMeta = uvInfo(data?.uvNow ?? null);

  const weekMin = useMemo(() => {
    if (!data?.daily.length) return 15;
    return Math.min(...data.daily.map((d) => d.minC));
  }, [data]);
  const weekMax = useMemo(() => {
    if (!data?.daily.length) return 40;
    return Math.max(...data.daily.map((d) => d.maxC));
  }, [data]);

  return (
    <Card className="p-0 overflow-hidden">
      {/* 1. DYNAMIC LIVE-SKY HERO BANNER */}
      <div className="relative overflow-hidden p-5 sm:p-7 text-white min-h-[270px]">
        <LiveWeatherScene code={data?.code ?? 0} isDay={isDay} localHour={nowHour} />
        {theme.effect === 'stars' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-65"
            style={{
              backgroundImage:
                'radial-gradient(1.5px 1.5px at 12% 22%, rgba(255,255,255,0.9), transparent), radial-gradient(1px 1px at 28% 72%, rgba(255,255,255,0.7), transparent), radial-gradient(1.5px 1.5px at 48% 16%, rgba(255,255,255,0.9), transparent), radial-gradient(1px 1px at 66% 42%, rgba(255,255,255,0.65), transparent), radial-gradient(1.5px 1.5px at 84% 24%, rgba(255,255,255,0.9), transparent), radial-gradient(1px 1px at 90% 70%, rgba(255,255,255,0.65), transparent)',
            }}
          />
        )}
        {theme.effect === 'sun' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full opacity-35"
            style={{ background: 'radial-gradient(circle, rgba(255,245,200,0.95) 0%, rgba(255,200,110,0) 70%)' }}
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

        <div className="relative z-10 space-y-5">
          {/* Top Bar: Mode Switcher + Search Area + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSourceMode('dest')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  sourceMode === 'dest'
                    ? 'bg-white text-[#081014]'
                    : 'border border-white/25 bg-black/20 text-white hover:bg-black/35'
                }`}
              >
                Destination Weather
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('home');
                  if (!savedHomeArea && !hasGps) onDetectGps();
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  sourceMode === 'home'
                    ? 'bg-white text-[#081014]'
                    : 'border border-white/25 bg-black/20 text-white hover:bg-black/35'
                }`}
              >
                <Crosshair className="h-3 w-3" /> {savedHomeArea ? savedHomeArea.label : (mapUser?.areaName || 'My Location')}
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/20 px-3 py-1 text-xs font-semibold text-white hover:bg-black/35"
              >
                <Search className="h-3 w-3" /> Check Any Area
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[11px] font-semibold">
                {theme.skyBadge}
              </span>
              <button
                type="button"
                onClick={() => setRefreshTick((n) => n + 1)}
                disabled={loading}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-white/25 bg-black/20 px-3 text-xs font-semibold text-white hover:bg-black/35"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>

          {/* Choose Exact Area / Village / City Search */}
          {searchOpen && (
            <div className="rounded-2xl border border-white/20 bg-black/45 p-3.5 space-y-2.5">
              <form onSubmit={searchCustomPlace} className="flex gap-2">
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Type your exact area, village, or town (e.g. Valasapakala, Kakinada)..."
                  className="h-9 flex-1 rounded-full border border-white/20 bg-black/30 px-4 text-xs text-white placeholder:text-white/65 outline-none"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="h-9 rounded-full bg-white px-4 text-xs font-bold text-[#081014]"
                >
                  {searching ? '...' : 'Search'}
                </button>
              </form>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/85">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveAsExactHome}
                    onChange={(e) => setSaveAsExactHome(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  <span>Save as My Exact Area (syncs Weather, Home &amp; Temples)</span>
                </label>
                {savedHomeArea && (
                  <button
                    type="button"
                    onClick={() => {
                      setSavedHomeArea(null);
                      setSourceMode('home');
                      setSearchOpen(false);
                      onDetectGps();
                    }}
                    className="rounded-full border border-white/25 bg-black/30 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/20"
                  >
                    Reset to Live GPS
                  </button>
                )}
              </div>
              {searchErr && <p className="text-[11px] text-amber-200">{searchErr}</p>}
              {searchHits.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {searchHits.map((h, i) => {
                    const cleanLabel =
                      h.area && h.city && h.area.toLowerCase() !== h.city.toLowerCase()
                        ? `${h.area}, ${h.city}`
                        : h.label;
                    return (
                      <button
                        key={`${h.label}-${i}`}
                        type="button"
                        onClick={() => {
                          const picked = { label: cleanLabel, lat: h.lat, lon: h.lon };
                          if (saveAsExactHome) {
                            setSavedHomeArea(picked);
                            setSourceMode('home');
                          } else {
                            setCustomSpot(picked);
                            setSourceMode('custom');
                          }
                          setSearchOpen(false);
                          setSearchHits([]);
                          setSearchText('');
                          setSearchErr(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/35 px-3 py-1 text-xs font-medium text-white hover:bg-white hover:text-[#081014]"
                      >
                        <Check className="h-3 w-3" />
                        {h.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Main Big Weather Readout */}
          <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-white/90">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>{activeTarget.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSaveAsExactHome(true);
                    setSearchOpen(true);
                  }}
                  className="ml-1 rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white hover:text-[#081014] transition"
                >
                  Choose area
                </button>
                {data?.localTimeLabel && (
                  <>
                    <span className="opacity-60">|</span>
                    <Clock className="h-3 w-3" />
                    <span>Updated {data.localTimeLabel}</span>
                  </>
                )}
              </div>
              {isCoarseDesktopGps && (
                <p className="text-[11px] font-medium text-amber-200/95">
                  Wi-Fi GPS approx (+/-{Math.round(mapUser?.accuracy || 0)}m) on desktop - click Choose area above to lock your exact neighborhood.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <div className="grid h-16 w-16 place-items-center rounded-3xl border border-white/20 bg-black/20">
                  <theme.Icon className="h-8 w-8 text-white" />
                </div>
                <div>
                  <div className="text-5xl sm:text-6xl font-extrabold tracking-[-0.04em] tabular-nums leading-none">
                    {loading && !data ? '--' : `${data?.tempC ?? '--'}\u00B0C`}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-white/95">
                    <span>{theme.label}</span>
                    {data && (
                      <>
                        <span className="opacity-60">|</span>
                        <span className="font-normal text-white/85">Feels like {data.feelsLikeC}&deg;C</span>
                        {data.daily[0] && (
                          <>
                            <span className="opacity-60">|</span>
                            <span className="font-normal text-white/85">
                              H {data.daily[0].maxC}&deg; / L {data.daily[0].minC}&deg;
                            </span>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Sunrise/Sunset + Smart Advice Box */}
            <div className="lg:col-span-5 rounded-[24px] border border-white/20 bg-black/25 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sunrise className="h-4 w-4 text-amber-300" /> Sunrise: {data?.sunrise ?? '--'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sunset className="h-4 w-4 text-orange-300" /> Sunset: {data?.sunset ?? '--'}
                </span>
              </div>
              {advice && (
                <div className="border-t border-white/15 pt-2.5 space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-white">
                    {advice.title}
                  </div>
                  <p className="text-xs leading-relaxed text-white/85">{advice.tip}</p>
                  <div className="text-[11px] font-semibold text-emerald-300">
                    Best Outdoor / Temple Window: {advice.bestWindow}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. DEEP WEATHER & AIR QUALITY PANELS (Locate U UI Matte Cards) */}
      <div className="p-5 sm:p-6 space-y-6">
        {error && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-[22px] bg-black/[0.06] dark:bg-white/[0.06]" />
            ))}
          </div>
        ) : data ? (
          <>
            {/* 6 Deep Atmospheric & Air Quality Metric Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {/* Air Quality (Live AQI) */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Air Quality (AQI)</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${aqiMeta.pillClass}`}>
                    {aqiMeta.label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">{data.aqi ?? '--'}</span>
                  <span className="text-[11px] text-muted">
                    PM2.5: {data.pm25 ?? '--'} | PM10: {data.pm10 ?? '--'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">{aqiMeta.advice}</p>
              </div>

              {/* UV Index */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Sun className="h-3.5 w-3.5" /> UV Index
                  </span>
                  <Badge tone={data.uvNow != null && data.uvNow >= 6 ? 'amber' : 'green'}>{uvMeta.label}</Badge>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">{data.uvNow ?? '--'}</span>
                  {data.daily[0]?.uvMax != null && (
                    <span className="text-[11px] text-muted">Today peak: {data.daily[0].uvMax}</span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-muted">{uvMeta.advice}</p>
              </div>

              {/* Humidity & Dew Point */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Droplets className="h-3.5 w-3.5" /> Humidity &amp; Comfort
                  </span>
                  <Thermometer className="h-3.5 w-3.5 text-muted" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    {data.humidity !== null ? `${data.humidity}%` : '--'}
                  </span>
                  <span className="text-[11px] text-muted">
                    Dew point: {data.dewPointC !== null ? `${data.dewPointC}\u00B0C` : '--'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {data.humidity !== null && data.humidity >= 75
                    ? 'High coastal humidity - feels warmer outdoors.'
                    : data.humidity !== null && data.humidity <= 35
                    ? 'Dry air - keep drinking water regularly.'
                    : 'Comfortable humidity balance.'}
                </p>
              </div>

              {/* Wind & Gusts */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Wind className="h-3.5 w-3.5" /> Wind &amp; Gusts
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold">
                    <Compass className="h-3.5 w-3.5" /> {windCompass(data.windDirDeg)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">{data.windKmh} km/h</span>
                  {data.windGustKmh !== null && (
                    <span className="text-[11px] text-muted">Gusts {data.windGustKmh} km/h</span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {data.windKmh >= 30 ? 'Breezy winds - ride carefully on open highways.' : 'Calm to light breeze.'}
                </p>
              </div>

              {/* Visibility & Cloud Cover */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Eye className="h-3.5 w-3.5" /> Visibility &amp; Clouds
                  </span>
                  <Cloud className="h-3.5 w-3.5 text-muted" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    {data.visibilityKm !== null ? `${data.visibilityKm} km` : '--'}
                  </span>
                  <span className="text-[11px] text-muted">
                    Clouds: {data.cloudCoverPct !== null ? `${data.cloudCoverPct}%` : '--'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {data.visibilityKm !== null && data.visibilityKm < 4
                    ? 'Reduced visibility - use headlights on highways.'
                    : 'Clear road and sightseeing visibility.'}
                </p>
              </div>

              {/* Atmospheric Pressure & Rain Chance */}
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Gauge className="h-3.5 w-3.5" /> Pressure &amp; Rain
                  </span>
                  <Umbrella className="h-3.5 w-3.5 text-muted" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    {data.pressureHpa !== null ? `${data.pressureHpa} hPa` : '--'}
                  </span>
                  <span className="text-[11px] text-muted">
                    Today rain: {data.daily[0]?.rainPct ?? 0}%
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {data.pressureHpa !== null && data.pressureHpa < 1005
                    ? 'Low pressure - watch for shifting winds or showers.'
                    : 'Steady atmospheric pressure.'}
                </p>
              </div>
            </div>

            {/* 3. NEXT 24 HOURS HOURLY FORECAST */}
            {data.hourly.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold tracking-tight">Next 24 Hours (Hourly Forecast)</h3>
                  <span className="text-[11px] text-muted">Scroll horizontally -&gt;</span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-2 scroll-thin">
                  {data.hourly.map((h, i) => {
                    const meta = getWeatherTheme(h.code, h.isDay, h.hourNum);
                    return (
                      <div
                        key={h.timeIso}
                        className={`flex min-w-[78px] shrink-0 flex-col items-center rounded-[20px] border p-3 text-center ${
                          i === 0
                            ? 'border-[#0b141a] bg-[#0b141a] text-white dark:border-white dark:bg-white dark:text-[#081014]'
                            : 'border-black/[0.08] bg-[#f1f3f6] dark:border-white/[0.1] dark:bg-[#111c22]'
                        }`}
                      >
                        <span className={`text-[11px] font-bold ${i === 0 ? '' : 'text-muted'}`}>{h.hourLabel}</span>
                        <meta.Icon className="my-2 h-5 w-5" />
                        <span className="text-sm font-extrabold tabular-nums">{h.tempC}&deg;</span>
                        <span className={`mt-1 text-[10px] font-semibold ${i === 0 ? 'opacity-80' : 'text-sky-600 dark:text-sky-400'}`}>
                          {h.rainPct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. 7-DAY EXTENDED OUTLOOK */}
            {data.daily.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-extrabold tracking-tight">7-Day Extended Forecast</h3>
                <div className="space-y-2">
                  {data.daily.map((day) => {
                    const meta = getWeatherTheme(day.code, true, 12);
                    const span = Math.max(weekMax - weekMin, 1);
                    const leftPct = Math.max(0, Math.min(85, ((day.minC - weekMin) / span) * 100));
                    const widthPct = Math.max(12, Math.min(100 - leftPct, ((day.maxC - day.minC) / span) * 100));

                    return (
                      <div
                        key={day.date}
                        className="grid grid-cols-12 items-center gap-2 rounded-[18px] border border-black/[0.08] bg-[#f1f3f6] px-3.5 py-2.5 text-xs dark:border-white/[0.1] dark:bg-[#111c22]"
                      >
                        <div className="col-span-4 sm:col-span-3 font-bold truncate">{day.dayLabel}</div>
                        <div className="col-span-3 sm:col-span-3 flex items-center gap-2 min-w-0">
                          <meta.Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate text-[11px] text-muted hidden sm:inline">{meta.label}</span>
                          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">{day.rainPct}%</span>
                        </div>
                        <div className="col-span-5 sm:col-span-4 flex items-center gap-2">
                          <span className="w-7 text-right font-semibold text-muted tabular-nums">{day.minC}&deg;</span>
                          <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                            <div
                              className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-500 to-amber-500"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          </div>
                          <span className="w-7 font-extrabold tabular-nums">{day.maxC}&deg;</span>
                        </div>
                        <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-1 text-[11px] text-muted">
                          <Wind className="h-3 w-3" /> {day.windMax} km/h
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </Card>
  );
}
