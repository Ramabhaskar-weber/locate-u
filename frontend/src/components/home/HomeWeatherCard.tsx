import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  MapPin,
  RefreshCw,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';

interface Props {
  coords: { lat: number; lon: number };
  hasGps: boolean;
  locationLabel: string;
  onDetectGps: () => void;
}

interface DailyPoint {
  date: string;
  code: number;
  maxC: number;
  minC: number;
  rainPct: number;
}

interface WeatherSnapshot {
  tempC: number;
  feelsLikeC: number;
  humidity: number | null;
  windKmh: number;
  rainPct: number | null;
  code: number;
  isDay: boolean;
  daily: DailyPoint[];
  updatedAt: string;
}

const QUICK_WEATHER_CITIES = [
  { id: 'gps', label: 'My Location', lat: 0, lon: 0 },
  { id: 'kakinada', label: 'Kakinada', lat: 16.9891, lon: 82.2475 },
  { id: 'hyderabad', label: 'Hyderabad', lat: 17.385, lon: 78.4867 },
  { id: 'tirupati', label: 'Tirupati', lat: 13.6288, lon: 79.4192 },
  { id: 'bengaluru', label: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { id: 'varanasi', label: 'Varanasi', lat: 25.3176, lon: 82.9739 },
];

function decodeWmo(code: number, isDay = true) {
  if (code === 0) return { label: isDay ? 'Clear Sky' : 'Clear Night', Icon: Sun };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', Icon: CloudSun };
  if (code === 3) return { label: 'Overcast', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Misty / Foggy', Icon: CloudFog };
  if (code >= 51 && code <= 57) return { label: 'Light Drizzle', Icon: CloudDrizzle };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain Showers', Icon: CloudRain };
  if (code >= 95) return { label: 'Thunderstorm', Icon: CloudLightning };
  return { label: 'Fair Weather', Icon: CloudSun };
}

function getTravelAdvisory(w: WeatherSnapshot): { title: string; tip: string; tone: 'green' | 'amber' | 'red' } {
  if (w.code >= 95) {
    return {
      title: 'Storm Alert',
      tip: 'Thunderstorms nearby. Avoid two-wheelers, book a covered cab, and stay indoors until it clears.',
      tone: 'red',
    };
  }
  if ((w.rainPct !== null && w.rainPct >= 50) || (w.code >= 51 && w.code <= 82)) {
    return {
      title: 'Rain Expected',
      tip: 'Carry an umbrella and prefer cabs or covered autos. Expect slower city traffic.',
      tone: 'amber',
    };
  }
  if (w.tempC >= 37 || w.feelsLikeC >= 40) {
    return {
      title: 'High Heat Advisory',
      tip: 'Stay hydrated and plan outdoor temple visits or walks before 10 AM or after 5 PM.',
      tone: 'amber',
    };
  }
  if (w.tempC <= 16) {
    return {
      title: 'Cool Weather',
      tip: 'Carry a light layer for early morning rides or evening temple visits.',
      tone: 'green',
    };
  }
  return {
    title: 'Great Travel Weather',
    tip: 'Comfortable conditions for sightseeing, street walks, and open-air temple visits.',
    tone: 'green',
  };
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  try {
    const d = new Date(`${isoDate}T00:00:00`);
    return d.toLocaleDateString('en-IN', { weekday: 'short' });
  } catch {
    return isoDate;
  }
}

export function HomeWeatherCard({ coords, hasGps, locationLabel, onDetectGps }: Props) {
  const [selectedCityId, setSelectedCityId] = useState<string>('gps');
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const activeTarget = useMemo(() => {
    const preset = QUICK_WEATHER_CITIES.find((c) => c.id === selectedCityId);
    if (preset && preset.id !== 'gps') {
      return { lat: preset.lat, lon: preset.lon, label: preset.label };
    }
    return {
      lat: coords.lat,
      lon: coords.lon,
      label: locationLabel || (hasGps ? 'Your Live Location' : 'Kakinada, Andhra Pradesh'),
    };
  }, [selectedCityId, coords.lat, coords.lon, locationLabel, hasGps]);

  useEffect(() => {
    let active = true;
    const cacheKey = `locate_u:weather_v2:${activeTarget.lat.toFixed(2)},${activeTarget.lon.toFixed(2)}`;

    async function loadWeather() {
      if (refreshTick === 0) {
        try {
          const cachedRaw = sessionStorage.getItem(cacheKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw) as { ts: number; data: WeatherSnapshot };
            if (Date.now() - parsed.ts < 15 * 60 * 1000) {
              if (active) {
                setWeather(parsed.data);
                setLoading(false);
                setError(null);
              }
              return;
            }
          }
        } catch {
          // ignore storage errors
        }
      }

      setLoading(true);
      setError(null);

      try {
        // 1. Primary rich forecast (Open-Meteo live weather + 3-day outlook)
        const omUrl =
          `https://api.open-meteo.com/v1/forecast?latitude=${activeTarget.lat.toFixed(4)}&longitude=${activeTarget.lon.toFixed(4)}` +
          `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
          `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
          `&timezone=auto&forecast_days=4`;

        let snap: WeatherSnapshot | null = null;
        try {
          const omRes = await fetch(omUrl);
          if (omRes.ok) {
            const d = await omRes.json();
            const cur = d.current || {};
            const dailyObj = d.daily || {};
            const dates: string[] = Array.isArray(dailyObj.time) ? dailyObj.time : [];
            const daily: DailyPoint[] = dates.slice(0, 3).map((dt, i) => ({
              date: dt,
              code: Number(dailyObj.weather_code?.[i] ?? 0),
              maxC: Math.round(Number(dailyObj.temperature_2m_max?.[i] ?? cur.temperature_2m ?? 30)),
              minC: Math.round(Number(dailyObj.temperature_2m_min?.[i] ?? cur.temperature_2m ?? 22)),
              rainPct: Math.round(Number(dailyObj.precipitation_probability_max?.[i] ?? 0)),
            }));
            snap = {
              tempC: Math.round(Number(cur.temperature_2m ?? 30)),
              feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 30)),
              humidity: cur.relative_humidity_2m != null ? Math.round(Number(cur.relative_humidity_2m)) : null,
              windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
              rainPct: daily[0]?.rainPct ?? null,
              code: Number(cur.weather_code ?? 0),
              isDay: cur.is_day !== 0,
              daily,
              updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
          }
        } catch {
          // fallback to Locate U backend /api/v1/weather
        }

        // 2. Fallback to Locate U backend cached /api/v1/weather endpoint
        if (!snap) {
          const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
          const beRes = await fetch(`${apiBase}/weather?lat=${activeTarget.lat.toFixed(2)}&lon=${activeTarget.lon.toFixed(2)}`);
          if (!beRes.ok) throw new Error('Weather service temporarily unavailable');
          const beJson = await beRes.json();
          const d = beJson?.data ?? beJson ?? {};
          const cur = d.current ?? d.current_weather ?? d;
          const tempVal = Number(cur.temperature_2m ?? cur.temperature ?? cur.temp_c ?? cur.temp ?? 30);
          snap = {
            tempC: Math.round(tempVal),
            feelsLikeC: Math.round(Number(cur.apparent_temperature ?? cur.feels_like_c ?? tempVal)),
            humidity: cur.relative_humidity_2m != null ? Math.round(Number(cur.relative_humidity_2m)) : (cur.humidity != null ? Math.round(Number(cur.humidity)) : null),
            windKmh: Math.round(Number(cur.wind_speed_10m ?? cur.windspeed ?? cur.wind_kmh ?? 0)),
            rainPct: null,
            code: Number(cur.weather_code ?? cur.weathercode ?? 0),
            isDay: cur.is_day !== 0,
            daily: [],
            updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
        }

        if (active && snap) {
          setWeather(snap);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: snap }));
          } catch {
            // ignore
          }
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Unable to load live weather.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadWeather();
    return () => {
      active = false;
    };
  }, [activeTarget.lat, activeTarget.lon, refreshTick]);

  const wmo = weather ? decodeWmo(weather.code, weather.isDay) : null;
  const advisory = weather ? getTravelAdvisory(weather) : null;

  return (
    <Card className="p-5 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-black/[0.08] bg-[#eef1f4] text-[#0b141a] dark:border-white/[0.1] dark:bg-[#081014] dark:text-[#f4f7f9]">
            {wmo ? <wmo.Icon className="h-5 w-5" /> : <CloudSun className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold tracking-[-0.025em]">Live Local Weather</h2>
              {advisory && <Badge tone={advisory.tone}>{advisory.title}</Badge>}
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{activeTarget.label}</span>
              {weather?.updatedAt && <span className="shrink-0">- Updated {weather.updatedAt}</span>}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!hasGps && selectedCityId === 'gps' && (
            <button
              type="button"
              onClick={onDetectGps}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.12] px-3 text-xs font-semibold hover:bg-black/[0.04] dark:border-white/[0.14] dark:hover:bg-white/[0.06]"
            >
              <Crosshair className="h-3.5 w-3.5" /> Use My GPS
            </button>
          )}
          <button
            type="button"
            onClick={() => setRefreshTick((n) => n + 1)}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.12] px-3 text-xs font-semibold hover:bg-black/[0.04] dark:border-white/[0.14] dark:hover:bg-white/[0.06]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <Link
            to="/discover"
            className="inline-flex h-8 items-center rounded-full bg-[#0b141a] px-3.5 text-xs font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
          >
            Full Forecast
          </Link>
        </div>
      </div>

      {/* Quick City Switcher */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_WEATHER_CITIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCityId(c.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              selectedCityId === c.id
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'border border-black/[0.1] bg-[#f1f3f6] text-muted hover:text-[#0b141a] dark:border-white/[0.12] dark:bg-[#111c22] dark:hover:text-white'
            }`}
          >
            {c.id === 'gps' ? (hasGps ? 'My GPS' : 'Local Default') : c.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          {error}
        </div>
      ) : loading && !weather ? (
        <div className="grid gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-[22px] bg-black/[0.06] dark:bg-white/[0.06]" />
          ))}
        </div>
      ) : weather && wmo ? (
        <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
          {/* Current Weather Main Readout */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-4xl font-extrabold tracking-[-0.04em] tabular-nums">
                  {weather.tempC}&deg;C
                </div>
                <div className="mt-0.5 text-sm font-bold">{wmo.label}</div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                  <Thermometer className="h-3.5 w-3.5" /> Feels like {weather.feelsLikeC}&deg;C
                </div>
              </div>
              <div className="grid h-14 w-14 place-items-center rounded-3xl border border-black/[0.08] bg-[#f8f9fa] dark:border-white/[0.1] dark:bg-[#081014]">
                <wmo.Icon className="h-7 w-7" />
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-black/[0.08] pt-3 text-xs dark:border-white/[0.1]">
              <div>
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <Droplets className="h-3 w-3" /> Humidity
                </div>
                <div className="mt-0.5 font-bold">{weather.humidity !== null ? `${weather.humidity}%` : '--'}</div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <Wind className="h-3 w-3" /> Wind
                </div>
                <div className="mt-0.5 font-bold">{weather.windKmh} km/h</div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <Umbrella className="h-3 w-3" /> Rain
                </div>
                <div className="mt-0.5 font-bold">{weather.rainPct !== null ? `${weather.rainPct}%` : '--'}</div>
              </div>
            </div>
          </div>

          {/* 3-Day Forecast + Smart Travel Tip */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3">
            {weather.daily.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5">
                {weather.daily.map((day, i) => {
                  const info = decodeWmo(day.code, true);
                  return (
                    <div
                      key={day.date}
                      className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3 text-center dark:border-white/[0.1] dark:bg-[#111c22]"
                    >
                      <div className="text-[11px] font-bold">{formatDayLabel(day.date, i)}</div>
                      <div className="my-1.5 flex justify-center">
                        <info.Icon className="h-5 w-5" />
                      </div>
                      <div className="text-xs font-extrabold tabular-nums">
                        {day.maxC}&deg; <span className="font-medium text-muted">/ {day.minC}&deg;</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted">{day.rainPct}% rain</div>
                    </div>
                  );
                })}
              </div>
            )}

            {advisory && (
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] px-4 py-3 text-xs dark:border-white/[0.1] dark:bg-[#111c22]">
                <span className="font-bold">Travel Tip: </span>
                <span className="text-muted">{advisory.tip}</span>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
