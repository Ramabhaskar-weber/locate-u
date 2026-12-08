import { FareScamGuardCard } from '@/components/security/FareScamGuardCard';
import { LiveRideCoPilot } from '@/components/transport/LiveRideCoPilot';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Car,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  TrainFront,
  Zap,
  Clock,
  Award,
  Plane,
  Crosshair,
  CheckCircle2,
  Smartphone,
  Copy,
  Check,
  ArrowUpDown,
  AlertCircle,
  Map as MapIcon,
  Moon,
} from 'lucide-react';
import { Badge, Card, Glass, Segmented } from '@/components/ui';
import { useMap } from '@/stores/map';
import { useGeolocation, copyText } from '@/hooks';
import { api } from '@/lib/api';
import { haversineKm } from '@/lib/geo';
import { toast } from '@/stores/toast';
import {
  AIRLINE_SERVICES,
  AIRPORT_HUBS,
  BUS_SERVICES,
  METRO_SYSTEMS,
  PRESET_LOCATIONS,
  RAIL_SERVICES,
} from '@/lib/transport';

type TransportTab = 'rides' | 'flights' | 'metro' | 'trains' | 'buses';

interface PlaceMatch {
  label: string;
  area: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  distance_km: number | null;
}

function resolveKnownPlaceCoords(query: string): { lat: number; lon: number } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const p of PRESET_LOCATIONS) {
    if (p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase().split(' ')[0])) {
      return { lat: p.lat, lon: p.lon };
    }
  }
  for (const a of AIRPORT_HUBS) {
    if (a.name.toLowerCase().includes(q) || a.code.toLowerCase() === q) {
      return { lat: a.lat, lon: a.lon };
    }
  }
  return null;
}

function buildProviderLinks(
  dest: { lat: number; lon: number },
  origin: { lat: number; lon: number },
  destName: string,
  originName: string,
) {
  const dLat = dest.lat.toFixed(6);
  const dLon = dest.lon.toFixed(6);
  const oLat = origin.lat.toFixed(6);
  const oLon = origin.lon.toFixed(6);
  const encDest = encodeURIComponent(destName || 'Destination');
  const encOrig = encodeURIComponent(originName || 'Pickup Location');

  return {
    uber: {
      webUrl: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${oLat}&pickup[longitude]=${oLon}&pickup[nickname]=${encOrig}&dropoff[latitude]=${dLat}&dropoff[longitude]=${dLon}&dropoff[nickname]=${encDest}`,
      limitationNote: 'Official Uber Universal Link: pre-fills exact pickup & drop coordinates on app and web.',
    },
    ola: {
      webUrl: `https://book.olacabs.com/?serviceType=p2p&lat=${oLat}&lng=${oLon}&pickup_name=${encOrig}&drop_lat=${dLat}&drop_lng=${dLon}&drop_name=${encDest}&utm_source=locate_u`,
      limitationNote: 'Official Ola Web Dispatcher: pre-fills pickup & drop coordinates in Ola Cabs.',
    },
    rapido: {
      webUrl: 'https://www.rapido.bike/',
      appDeepLink: `rapido://open?pickup_lat=${oLat}&pickup_lng=${oLon}&pickup_name=${encOrig}&drop_lat=${dLat}&drop_lng=${dLon}&drop_name=${encDest}`,
      androidIntent: `intent://open?pickup_lat=${oLat}&pickup_lng=${oLon}&drop_lat=${dLat}&drop_lng=${dLon}&drop_name=${encDest}#Intent;scheme=rapido;package=com.rapido.passenger;S.browser_fallback_url=https%3A%2F%2Fwww.rapido.bike%2F;end`,
      limitationNote: 'Opens Rapido app directly on mobile; destination & GPS are copied to your clipboard.',
    },
    nammayatri: {
      webUrl: 'https://www.nammayatri.in/',
      androidIntent: 'intent://open#Intent;package=in.juspay.nammayatri;S.browser_fallback_url=https%3A%2F%2Fwww.nammayatri.in%2F;end',
      limitationNote: 'Zero-commission ONDC auto & cab platform (Bengaluru, Hyderabad, Chennai, Delhi, Kochi). Destination copied.',
    },
    indrive: {
      webUrl: 'https://indrive.com/en-in',
      intercityUrl: 'https://intercity.indrive.com/',
      limitationNote: 'Offer your own fair fare for city or intercity rides; destination & GPS copied to clipboard.',
    },
    gmapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${oLat},${oLon}&destination=${dLat},${dLon}&travelmode=driving`,
  };
}

export default function TransportPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useMap((s) => s.user);
  const geo = useGeolocation();

  const initialDest = searchParams.get('dest') || searchParams.get('destName') || 'Subbayya Gari Hotel, Kakinada';
  const initialLat = searchParams.get('lat') ? parseFloat(searchParams.get('lat')!) : null;
  const initialLon = searchParams.get('lon') ? parseFloat(searchParams.get('lon')!) : null;

  const [useCustomPickup, setUseCustomPickup] = useState(false);
  const [pickupInput, setPickupInput] = useState('Kakinada Town Railway Station');
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lon: number }>({
    lat: 16.9602,
    lon: 82.241,
  });

  const [destInput, setDestInput] = useState(initialDest);
  const [destCoords, setDestCoords] = useState<{ lat: number; lon: number } | null>(
    initialLat && initialLon ? { lat: initialLat, lon: initialLon } : { lat: 16.9891, lon: 82.2475 },
  );
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [searchingPickup, setSearchingPickup] = useState(false);
  const [destSuggestions, setDestSuggestions] = useState<PlaceMatch[]>([]);
  const [destScope, setDestScope] = useState<'nearby' | 'india'>('nearby');
  const [pickupSuggestions, setPickupSuggestions] = useState<PlaceMatch[]>([]);
  const [destAreaHint, setDestAreaHint] = useState<string>('');
  const [destCityHint, setDestCityHint] = useState<string>('');
  const [destStateHint, setDestStateHint] = useState<string>('');
  const [gpsPlace, setGpsPlace] = useState<{ area: string; city: string; state: string; label: string } | null>(null);
  const destTypedRef = useRef(false);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [tab, setTab] = useState<TransportTab>('rides');
  const [dynamicPresets, setDynamicPresets] = useState<{ id: string; name: string; lat: number; lon: number }[]>([]);
  const [metroSearch, setMetroSearch] = useState('');

  const isNightHours = useMemo(() => {
    const h = new Date().getHours();
    return h >= 23 || h < 5;
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .nearest(user.lat, user.lon, 5)
      .then((res) => {
        if (!active || !Array.isArray(res)) return;
        const mapped = res.map((p: any, idx: number) => ({
          id: String(p.id || idx),
          name: p.state_name ? `${p.name}, ${p.state_name}` : p.name,
          lat: p.lat,
          lon: p.lon,
        }));
        if (mapped.length > 0) setDynamicPresets(mapped);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const q = searchParams.get('dest') || searchParams.get('destName');
    const lat = searchParams.get('lat');
    const lon = searchParams.get('lon');
    if (q) {
      setDestInput(q);
      if (lat && lon && !Number.isNaN(parseFloat(lat)) && !Number.isNaN(parseFloat(lon))) {
        setDestCoords({ lat: parseFloat(lat), lon: parseFloat(lon) });
      } else {
        const known = resolveKnownPlaceCoords(q);
        if (known) setDestCoords(known);
      }
      setTab('rides');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    fetch(`${apiBase}/fares/reverse-city?lat=${user.lat.toFixed(6)}&lon=${user.lon.toFixed(6)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || !d.ok) return;
        setGpsPlace({
          area: d.area || '',
          city: d.city || '',
          state: d.state || '',
          label: d.label || d.city || '',
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  const activeOrigin = useMemo(() => {
    if (!useCustomPickup && user) {
      return { lat: user.lat, lon: user.lon, name: gpsPlace?.label ? `My Live GPS (${gpsPlace.label})` : 'My Live GPS Location' };
    }
    if (useCustomPickup) {
      return { lat: pickupCoords.lat, lon: pickupCoords.lon, name: pickupInput || 'Custom Pickup' };
    }
    return { lat: 16.9602, lon: 82.241, name: 'Kakinada Town Station (City-Center Fallback)' };
  }, [useCustomPickup, user, pickupCoords, pickupInput, gpsPlace]);

  const activeDest = useMemo(() => {
    if (destCoords) return destCoords;
    const known = resolveKnownPlaceCoords(destInput);
    if (known) return known;
    return { lat: 16.9891, lon: 82.2475 };
  }, [destCoords, destInput]);

  const lookupIndiaArea = async (rawQuery: string, biasLat?: number, biasLon?: number) => {
    const clean = rawQuery.trim();
    if (clean.length < 2) return { scope: 'nearby' as const, results: [] as PlaceMatch[] };

    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    const refLat = biasLat ?? activeOrigin.lat;
    const refLon = biasLon ?? activeOrigin.lon;

    try {
      const qs = new URLSearchParams({
        q: clean,
        lat: refLat.toFixed(6),
        lon: refLon.toFixed(6),
        radius_km: '50',
        limit: '6',
      });
      const res = await fetch(`${apiBase}/fares/places?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.results) && data.results.length > 0) {
          return {
            scope: (data.scope === 'nearby' ? 'nearby' : 'india') as 'nearby' | 'india',
            results: data.results as PlaceMatch[],
          };
        }
      }
    } catch {
      // fallback below
    }

    // Fallback to built-in India dataset if backend search fails
    try {
      const indiaRes = await api.indiaSearch(clean, 5);
      const mapped: PlaceMatch[] = indiaRes.map((r) => ({
        label: r.state_name ? `${r.name}, ${r.state_name}` : r.name,
        area: r.name,
        city: r.name,
        state: r.state_name || '',
        lat: r.lat,
        lon: r.lon,
        distance_km: parseFloat(haversineKm({ lat: refLat, lon: refLon }, { lat: r.lat, lon: r.lon }).toFixed(1)),
      }));
      mapped.sort((a, b) => (a.distance_km ?? 99999) - (b.distance_km ?? 99999));
      return { scope: 'india' as const, results: mapped };
    } catch {
      return { scope: 'india' as const, results: [] as PlaceMatch[] };
    }
  };

  // Debounced live nearby auto-suggest while typing destination
  useEffect(() => {
    if (!destTypedRef.current) return;
    const clean = destInput.trim();
    if (clean.length < 3) {
      setDestSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const { scope, results } = await lookupIndiaArea(clean);
      setDestScope(scope);
      setDestSuggestions(results);
    }, 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destInput, activeOrigin.lat, activeOrigin.lon]);

  const applyDestMatch = (m: PlaceMatch) => {
    destTypedRef.current = false;
    setDestInput(m.label);
    setDestCoords({ lat: m.lat, lon: m.lon });
    setDestAreaHint(m.area || m.label.split(',')[0].trim());
    setDestCityHint(m.city || gpsPlace?.city || '');
    setDestStateHint(m.state || gpsPlace?.state || '');
    setDestSuggestions([]);
  };

  const handleLookupPickup = async () => {
    const clean = pickupInput.trim();
    if (!clean) return;
    setSearchingPickup(true);
    try {
      const { results } = await lookupIndiaArea(clean, user?.lat ?? activeOrigin.lat, user?.lon ?? activeOrigin.lon);
      if (results.length > 0) {
        setPickupCoords({ lat: results[0].lat, lon: results[0].lon });
        setPickupInput(results[0].label);
        setPickupSuggestions(results.slice(0, 5));
        toast(`Pickup locked: ${results[0].label}`, { tone: 'success' });
      } else {
        toast('Area not found - try adding town or city name.', { tone: 'info' });
      }
    } finally {
      setSearchingPickup(false);
    }
  };

  const handleLookupDestination = async () => {
    const clean = destInput.trim();
    if (!clean) return;
    setSearchingPlace(true);
    try {
      const { scope, results } = await lookupIndiaArea(clean);
      if (results.length > 0) {
        destTypedRef.current = false;
        setDestScope(scope);
        setDestCoords({ lat: results[0].lat, lon: results[0].lon });
        setDestInput(results[0].label);
        setDestAreaHint(results[0].area || results[0].label.split(',')[0].trim());
        setDestCityHint(results[0].city || gpsPlace?.city || '');
        setDestStateHint(results[0].state || gpsPlace?.state || '');
        setDestSuggestions(results.slice(0, 5));
        toast(
          scope === 'nearby'
            ? `Nearby match locked: ${results[0].label}`
            : `Locked: ${results[0].label}`,
          { tone: 'success' },
        );
        return;
      }
      const preset = resolveKnownPlaceCoords(clean);
      if (preset) {
        setDestCoords(preset);
        toast(`Coordinates locked for ${clean}`, { tone: 'success' });
      } else {
        toast('Place not found - try adding your town or city name.', { tone: 'info' });
      }
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleSwapPickupAndDest = () => {
    const oldOrigin = { ...activeOrigin };
    const oldDest = { ...activeDest };
    const oldDestName = destInput;
    setUseCustomPickup(true);
    setPickupInput(oldDestName || 'Swapped Pickup');
    setPickupCoords({ lat: oldDest.lat, lon: oldDest.lon });
    setDestInput(oldOrigin.name);
    setDestCoords({ lat: oldOrigin.lat, lon: oldOrigin.lon });
  };

  const distanceKm = useMemo(() => {
    const raw = haversineKm(activeOrigin, activeDest);
    return Math.max(1.2, parseFloat((raw * 1.25).toFixed(1)));
  }, [activeOrigin, activeDest]);

  const links = useMemo(
    () => buildProviderLinks(activeDest, activeOrigin, destInput, activeOrigin.name),
    [activeDest, activeOrigin, destInput],
  );

  const nightFactor = isNightHours ? 1.25 : 1.0;

  const comparison = useMemo(() => {
    const d = Math.min(distanceKm, 150);
    return [
      {
        id: 'rapido-bike',
        name: 'Rapido Bike Taxi',
        provider: 'rapido' as const,
        vehicle: '1 Pillion Rider - Fastest in Traffic',
        estimatedPrice: Math.round((20 + d * 8.5) * nightFactor),
        etaMins: Math.max(3, Math.round(d * 2.1)),
        badge: 'Lowest Fare - App Deep Link',
        webUrl: links.rapido.webUrl,
        appDeepLink: links.rapido.appDeepLink,
        androidIntent: links.rapido.androidIntent,
        supportsWebAutoFill: false,
        limitationNote: links.rapido.limitationNote,
      },
      {
        id: 'namma-yatri',
        name: 'Namma Yatri Auto (ONDC)',
        provider: 'nammayatri' as const,
        vehicle: 'Zero-Commission Direct to Driver',
        estimatedPrice: Math.round((28 + d * 12.8) * nightFactor),
        etaMins: Math.max(4, Math.round(d * 2.5)),
        badge: '0% Commission - Direct UPI',
        webUrl: links.nammayatri.webUrl,
        appDeepLink: links.nammayatri.webUrl,
        androidIntent: links.nammayatri.androidIntent,
        supportsWebAutoFill: false,
        limitationNote: links.nammayatri.limitationNote,
      },
      {
        id: 'uber-auto',
        name: 'Uber Auto / Moto',
        provider: 'uber' as const,
        vehicle: 'Up to 3 Passengers - Upfront Fare',
        estimatedPrice: Math.round((30 + d * 13.5) * nightFactor),
        etaMins: Math.max(4, Math.round(d * 2.6)),
        badge: 'Full Auto-Fill (App + Web)',
        webUrl: links.uber.webUrl,
        appDeepLink: links.uber.webUrl,
        androidIntent: links.uber.webUrl,
        supportsWebAutoFill: true,
        limitationNote: links.uber.limitationNote,
      },
      {
        id: 'ola-auto',
        name: 'Ola Auto',
        provider: 'ola' as const,
        vehicle: 'Up to 3 Passengers - Doorstep Pickup',
        estimatedPrice: Math.round((32 + d * 13.5) * nightFactor),
        etaMins: Math.max(4, Math.round(d * 2.7)),
        badge: 'Full Auto-Fill (App + Web)',
        webUrl: links.ola.webUrl,
        appDeepLink: links.ola.webUrl,
        androidIntent: links.ola.webUrl,
        supportsWebAutoFill: true,
        limitationNote: links.ola.limitationNote,
      },
      {
        id: 'indrive-bid',
        name: distanceKm > 40 ? 'inDrive Intercity Cab' : 'inDrive (Offer Your Fare)',
        provider: 'indrive' as const,
        vehicle: distanceKm > 40 ? 'Door-to-Door City to City Cab' : 'Bid Your Own Fair Price',
        estimatedPrice: Math.round((48 + d * 15.2) * nightFactor),
        etaMins: Math.max(5, Math.round(d * 2.8)),
        badge: 'Bid Your Fare',
        webUrl: distanceKm > 40 ? links.indrive.intercityUrl : links.indrive.webUrl,
        appDeepLink: distanceKm > 40 ? links.indrive.intercityUrl : links.indrive.webUrl,
        androidIntent: distanceKm > 40 ? links.indrive.intercityUrl : links.indrive.webUrl,
        supportsWebAutoFill: false,
        limitationNote: links.indrive.limitationNote,
      },
      {
        id: 'uber-go',
        name: 'Uber Go / Ola Mini (AC)',
        provider: 'uber' as const,
        vehicle: 'AC Compact Cab - 4 Seats',
        estimatedPrice: Math.round((56 + d * 17.2) * nightFactor),
        etaMins: Math.max(5, Math.round(d * 2.9)),
        badge: 'Full Auto-Fill (App + Web)',
        webUrl: links.uber.webUrl,
        appDeepLink: links.uber.webUrl,
        androidIntent: links.uber.webUrl,
        supportsWebAutoFill: true,
        limitationNote: links.uber.limitationNote,
      },
    ].sort((a, b) => a.estimatedPrice - b.estimatedPrice);
  }, [distanceKm, links, nightFactor]);

  const suggestedAutoFare = Math.round((30 + Math.min(distanceKm, 150) * 14) * nightFactor);
  const suggestedCabFare = Math.round((56 + Math.min(distanceKm, 150) * 17.5) * nightFactor);

  const handleLaunchRideService = async (opt: (typeof comparison)[number]) => {
    const summaryText = `${destInput} (${activeDest.lat.toFixed(5)}, ${activeDest.lon.toFixed(5)})`;
    await copyText(summaryText);

    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);

    if (opt.provider === 'uber' || opt.provider === 'ola') {
      toast(`Opening ${opt.name} with Pickup & Destination coordinates pre-filled.`, { tone: 'success' });
      window.open(opt.webUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (opt.provider === 'rapido' || opt.provider === 'nammayatri') {
      if (isAndroid) {
        window.location.href = opt.androidIntent;
        return;
      }
      if (isIOS && opt.provider === 'rapido') {
        window.location.href = opt.appDeepLink;
        return;
      }
    }

    toast(`Destination "${summaryText}" copied! Opening ${opt.name}...`, { tone: 'info' });
    window.open(opt.webUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyRouteDetails = async () => {
    const text = `Pickup: ${activeOrigin.name} (${activeOrigin.lat.toFixed(5)}, ${activeOrigin.lon.toFixed(5)}) -> Drop: ${destInput} (${activeDest.lat.toFixed(5)}, ${activeDest.lon.toFixed(5)})`;
    if (await copyText(text)) {
      setCopiedCoords(true);
      toast('Pickup & Destination coordinates copied', { tone: 'success' });
      setTimeout(() => setCopiedCoords(false), 2000);
    }
  };

  const filteredMetros = METRO_SYSTEMS.filter(
    (m) =>
      m.city.toLowerCase().includes(metroSearch.toLowerCase()) ||
      m.name.toLowerCase().includes(metroSearch.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12 w-full max-w-full overflow-x-hidden">
      <Glass className="relative overflow-hidden p-5 sm:p-8">
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#f1f3f6] px-3 py-1 text-xs font-semibold dark:border-white/[0.12] dark:bg-[#111c22]">
                <Zap className="h-3.5 w-3.5" /> Live Ride Co-Pilot &amp; Universal Transfer
              </span>
              {isNightHours && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <Moon className="h-3.5 w-3.5" /> Night Rate Active (+25% est.)
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">Smart Transport Hub</h1>
            <p className="mt-1 text-sm text-muted sm:text-[15px] max-w-2xl">
              Compare Rapido, Namma Yatri, Uber, Ola, and inDrive with live GPS coordinates, guard unmetered street autos with a live detour meter, and lock agreed fares before boarding.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:items-end">
            {user && !useCustomPickup ? (
              <div className="flex items-center gap-2.5 rounded-[22px] border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="font-bold">Live GPS Pickup Locked</div>
                  <div className="font-mono text-[11px] opacity-85">
                    {user.lat.toFixed(4)} N, {user.lon.toFixed(4)} E
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setUseCustomPickup(false);
                  geo.locate();
                }}
                disabled={geo.status === 'locating'}
                className="flex h-10 items-center gap-2 rounded-full bg-[#0b141a] px-5 text-xs font-semibold text-white transition hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
              >
                <Crosshair className={`h-4 w-4 ${geo.status === 'locating' ? 'animate-spin' : ''}`} />
                <span>{geo.status === 'locating' ? 'Acquiring GPS...' : 'Use Live GPS Pickup'}</span>
              </button>
            )}
          </div>
        </div>
      </Glass>

      {!user && !useCustomPickup && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[24px] border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <span className="font-bold">
                Using City-Center Fallback Pickup (Kakinada Town Station - 16.9602 N, 82.2410 E):
              </span>{' '}
              <span>
                Tap "Use Live GPS Pickup" above for exact coordinates, or edit your pickup manually below.
              </span>
            </div>
          </div>
          {geo.error && <span className="font-semibold text-red-600 shrink-0">{geo.error}</span>}
        </div>
      )}

      <div className="flex justify-start sm:justify-center overflow-x-auto pb-1">
        <Segmented
          label="Transport category"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'rides', label: 'Smart Cab & Auto Booking', icon: <Car className="h-4 w-4" /> },
            { value: 'flights', label: 'Flights & Airports', icon: <Plane className="h-4 w-4" /> },
            { value: 'metro', label: 'City Metros', icon: <TrainFront className="h-4 w-4" /> },
            { value: 'trains', label: 'Railways (IRCTC)', icon: <Compass className="h-4 w-4" /> },
            { value: 'buses', label: 'State Buses', icon: <Navigation className="h-4 w-4" /> },
          ]}
        />
      </div>

      {tab === 'rides' && (
        <div className="space-y-6">
          <Card
            title="1. Pickup & Destination Coordinates"
            subtitle="Both locations are resolved to exact WGS84 coordinates before launching your ride service or Co-Pilot."
            icon={<MapPin className="h-5 w-5" />}
            action={
              <button
                type="button"
                onClick={handleCopyRouteDetails}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.12] px-3.5 text-xs font-semibold hover:bg-black/[0.04] dark:border-white/[0.14] dark:hover:bg-white/[0.06]"
              >
                {copiedCoords ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCoords ? 'Copied' : 'Copy Route'}</span>
              </button>
            }
          >
            <div className="grid gap-4 lg:grid-cols-11 lg:items-center">
              <div className="lg:col-span-5 rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Pickup Location
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseCustomPickup((v) => !v)}
                    className="text-xs font-semibold underline"
                  >
                    {useCustomPickup ? 'Use Live GPS Instead' : 'Edit Pickup Manually'}
                  </button>
                </div>

                {!useCustomPickup ? (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">{activeOrigin.name}</div>
                      <div className="font-mono text-xs text-muted mt-0.5">
                        Lat: {activeOrigin.lat.toFixed(5)}, Lon: {activeOrigin.lon.toFixed(5)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => geo.locate()}
                      className="rounded-full border border-black/[0.12] px-3 py-1.5 text-xs font-semibold dark:border-white/[0.14]"
                    >
                      Refresh GPS
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={pickupInput}
                        onChange={(e) => {
                          setPickupInput(e.target.value);
                          const match = resolveKnownPlaceCoords(e.target.value);
                          if (match) setPickupCoords(match);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && handleLookupPickup()}
                        placeholder="Area, landmark, town, city, or state..."
                        className="h-10 flex-1 rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold focus:outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                      />
                      <button
                        type="button"
                        onClick={handleLookupPickup}
                        disabled={searchingPickup}
                        className="rounded-full bg-[#0b141a] px-4 text-xs font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014]"
                      >
                        {searchingPickup ? '...' : 'Locate'}
                      </button>
                    </div>
                    {pickupSuggestions.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {pickupSuggestions.map((s, i) => (
                          <button
                            key={`${s.label}-${i}`}
                            type="button"
                            onClick={() => {
                              setPickupInput(s.label);
                              setPickupCoords({ lat: s.lat, lon: s.lon });
                              setPickupSuggestions([]);
                            }}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-black/[0.1] bg-[#f8f9fa] px-3 py-1.5 text-left text-[11px] font-medium hover:border-black/30 dark:border-white/[0.12] dark:bg-[#081014]"
                          >
                            <span className="truncate">{s.label}</span>
                            {s.distance_km !== null && (
                              <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                {s.distance_km} km
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="font-mono text-[11px] text-muted">
                      Coordinates: {activeOrigin.lat.toFixed(5)}, {activeOrigin.lon.toFixed(5)}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-center lg:col-span-1">
                <button
                  type="button"
                  onClick={handleSwapPickupAndDest}
                  title="Swap Pickup and Destination"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.14] bg-[#f8f9fa] transition hover:bg-[#0b141a] hover:text-white dark:border-white/[0.16] dark:bg-[#081014] dark:hover:bg-white dark:hover:text-[#081014]"
                >
                  <ArrowUpDown className="h-4 w-4" />
                </button>
              </div>

              <div className="lg:col-span-5 rounded-[24px] border border-black/[0.12] bg-[#f1f3f6] p-4 dark:border-white/[0.14] dark:bg-[#111c22]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Destination Location
                  </span>
                  <span className="font-mono text-[11px] text-muted">~{distanceKm} km road est.</span>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                    <input
                      type="text"
                      value={destInput}
                      onChange={(e) => {
                        destTypedRef.current = true;
                        setDestInput(e.target.value);
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && handleLookupDestination()}
                      placeholder="Area, mall, temple, village, town, city, or state..."
                      className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] pl-9 pr-3 text-xs font-semibold focus:outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleLookupDestination}
                    disabled={searchingPlace}
                    className="rounded-full bg-[#0b141a] px-4 text-xs font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
                  >
                    {searchingPlace ? '...' : 'Locate'}
                  </button>
                </div>

                {destSuggestions.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted px-1">
                      <span>
                        {destScope === 'nearby'
                          ? `Nearby Matches (${gpsPlace?.city || 'Near Your GPS'})`
                          : 'India Matches (Sorted Nearest First)'}
                      </span>
                      <button type="button" onClick={() => setDestSuggestions([])} className="underline">
                        Hide
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {destSuggestions.map((s, i) => (
                        <button
                          key={`${s.label}-${i}`}
                          type="button"
                          onClick={() => applyDestMatch(s)}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-black/[0.1] bg-[#f8f9fa] px-3.5 py-2 text-left text-xs font-medium hover:border-black/30 dark:border-white/[0.12] dark:bg-[#081014] dark:hover:border-white/30"
                        >
                          <span className="truncate">{s.label}</span>
                          {s.distance_km !== null && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                s.distance_km <= 50
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-black/[0.06] text-muted dark:bg-white/[0.08]'
                              }`}
                            >
                              {s.distance_km} km
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-muted">
                  <span>
                    Lat: {activeDest.lat.toFixed(5)}, Lon: {activeDest.lon.toFixed(5)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/map?lat=${activeDest.lat.toFixed(5)}&lon=${activeDest.lon.toFixed(5)}&z=15&name=${encodeURIComponent(destInput)}`,
                      )
                    }
                    className="font-sans font-semibold underline"
                  >
                    Pin on Map -&gt;
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t hairline">
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-muted">
                Quick-Select Popular Destinations:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(dynamicPresets.length > 0 ? dynamicPresets : PRESET_LOCATIONS).map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => {
                      destTypedRef.current = false;
                      setDestInput(place.name);
                      setDestCoords({ lat: place.lat, lon: place.lon });
                      setDestSuggestions([]);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      destInput === place.name
                        ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                        : 'border border-black/[0.1] bg-[#f1f3f6] hover:border-black/25 dark:border-white/[0.12] dark:bg-[#111c22]'
                    }`}
                  >
                    {place.name}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* NEW: Locate U Exclusive Live Ride Co-Pilot */}
          <LiveRideCoPilot
            origin={activeOrigin}
            dest={{ lat: activeDest.lat, lon: activeDest.lon, name: destInput }}
            expectedKm={distanceKm}
            suggestedAutoFare={suggestedAutoFare}
            suggestedCabFare={suggestedCabFare}
            cityHint={(destInput.includes(',') ? destInput.split(',').pop() : destInput.split(' ')[0])?.trim() || 'Kakinada'}
            onJumpTab={(nextTab) => setTab(nextTab)}
            onJumpToApps={() => document.getElementById('ride-apps-section')?.scrollIntoView({ behavior: 'smooth' })}
          />

          <div id="ride-apps-section">
          <Card
            title="2. Compare & Launch All-India Ride Apps"
            subtitle="Tap any provider to transfer your exact coordinates or open zero-commission & fare-bid options."
            icon={<Car className="h-5 w-5" />}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {comparison.map((opt, idx) => {
                const isCheapest = idx === 0;
                return (
                  <div
                    key={opt.id}
                    className={`relative flex flex-col justify-between rounded-[24px] border p-5 transition ${
                      isCheapest
                        ? 'border-emerald-500/50 bg-emerald-500/[0.06]'
                        : 'border-black/[0.08] bg-[#f1f3f6] dark:border-white/[0.1] dark:bg-[#111c22]'
                    }`}
                  >
                    {isCheapest && (
                      <div className="absolute -top-2.5 right-4 flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        <Award className="h-3 w-3" /> Lowest Estimated Fare
                      </div>
                    )}

                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Badge tone={opt.supportsWebAutoFill ? 'green' : 'amber'}>{opt.badge}</Badge>
                          <h3 className="mt-2 text-base font-bold">{opt.name}</h3>
                          <p className="text-xs text-muted">{opt.vehicle}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-xl font-extrabold">Rs. {opt.estimatedPrice}</span>
                          <span className="block text-[10px] text-muted">est. fare</span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-3 text-xs text-muted">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock className="h-3.5 w-3.5" /> ~{opt.etaMins} mins
                        </span>
                        <span>|</span>
                        <span>~{distanceKm} km</span>
                      </div>

                      <p className="mt-2.5 text-[11px] text-muted leading-relaxed">{opt.limitationNote}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t hairline">
                      <button
                        type="button"
                        onClick={() => handleLaunchRideService(opt)}
                        className={`w-full flex h-10 items-center justify-center gap-2 rounded-full text-xs font-semibold transition ${
                          isCheapest
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-[#0b141a] text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>Open {opt.name.split(' ')[0]}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-xs">
                <span className="font-bold">Universal Route Fallback:</span> Open turn-by-turn directions from{' '}
                <strong>{activeOrigin.name}</strong> to <strong>{destInput}</strong> in Google Maps.
              </div>
              <a
                href={links.gmapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex h-10 items-center gap-2 rounded-full bg-[#0b141a] px-5 text-xs font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
              >
                <MapIcon className="h-4 w-4" />
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </Card>
          </div>
        </div>
      )}

      {tab === 'flights' && (
        <div className="space-y-6">
          <Card title="Airlines & Air Ticket Booking" icon={<Plane className="h-5 w-5" />}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {AIRLINE_SERVICES.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 dark:border-white/[0.1] dark:bg-[#111c22]"
                >
                  <div>
                    <h4 className="font-bold text-base">{a.name}</h4>
                    <p className="mt-1 text-xs text-muted">{a.description}</p>
                  </div>
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#0b141a] text-xs font-semibold text-white dark:bg-white dark:text-[#081014]"
                  >
                    <span>Search Flights</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'metro' && (
        <Card title="Indian City Metro Networks" icon={<TrainFront className="h-5 w-5" />}>
          <div className="mb-4">
            <input
              type="text"
              value={metroSearch}
              onChange={(e) => setMetroSearch(e.target.value)}
              placeholder="Filter metro by city..."
              className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs outline-none dark:border-white/[0.14] dark:bg-[#081014]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMetros.map((m) => (
              <div
                key={m.city}
                className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
              >
                <div>
                  <Badge tone="brand">{m.city}</Badge>
                  <h4 className="mt-1.5 font-bold text-sm">{m.name}</h4>
                  <p className="mt-1 text-xs text-muted">{m.lines}</p>
                </div>
                <a
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#0b141a] text-xs font-semibold text-white dark:bg-white dark:text-[#081014]"
                >
                  <span>Official Metro Portal</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'trains' && (
        <Card title="Indian Railways (IRCTC) Services" icon={<Compass className="h-5 w-5" />}>
          <div className="grid gap-3 sm:grid-cols-2">
            {RAIL_SERVICES.map((r) => (
              <div
                key={r.name}
                className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
              >
                <div>
                  <h4 className="font-bold text-sm">{r.name}</h4>
                  <p className="mt-1 text-xs text-muted">{r.description}</p>
                </div>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#0b141a] text-xs font-semibold text-white dark:bg-white dark:text-[#081014]"
                >
                  <span>Open Service</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'buses' && (
        <Card title="State RTC & Intercity Bus Portals" icon={<Navigation className="h-5 w-5" />}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BUS_SERVICES.map((b) => (
              <div
                key={b.name}
                className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
              >
                <div>
                  <Badge tone="neutral">{b.region}</Badge>
                  <h4 className="mt-1.5 font-bold text-sm">{b.name}</h4>
                  <p className="mt-1 text-xs text-muted">{b.description}</p>
                </div>
                <a
                  href={b.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#0b141a] text-xs font-semibold text-white dark:bg-white dark:text-[#081014]"
                >
                  <span>Book Bus Tickets</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        </Card>
      )}

      <FareScamGuardCard />
    </div>
  );
}
