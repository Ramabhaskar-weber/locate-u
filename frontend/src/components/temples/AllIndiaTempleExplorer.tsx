import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Car,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Globe2,
  History,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Stamp,
  Volume2,
  Square,
  Clock,
} from 'lucide-react';
import { Badge, Button, Card, Spinner } from '@/components/ui';
import { formatDistance } from '@/lib/geo';

export interface DiscoveredTemple {
  id: string;
  name: string;
  local_name: string;
  deity: string;
  lat: number;
  lon: number;
  distance_km: number;
  address: string;
  precision: string;
  verified?: boolean;
  confidence?: number;
  rating?: number | null;
  review_count?: number | null;
  google_place_id?: string;
  google_maps_url?: string;
  google_maps_pin_url?: string;
  opening_hours: string;
  website: string;
  wikipedia: string;
  osm_url: string;
}

interface DiscoverResponse {
  ok: boolean;
  center: { lat: number; lon: number; label: string };
  radius_km: number;
  source: string;
  total_found: number;
  verified_count?: number;
  filtered_out_count?: number;
  temples: DiscoveredTemple[];
}

interface PassportEntry {
  id: string;
  name: string;
  address: string;
  deity: string;
  lat: number;
  lon: number;
  status: 'visited' | 'wishlist';
  updatedAt: string;
}

interface Props {
  userCoords: { lat: number; lon: number } | null;
  standingAddress: string;
  onLocateGps: () => void;
  onOpenMap: (name: string, lat: number, lon: number, address: string) => void;
  onBookRide: (mode: 'bike' | 'auto' | 'car', name: string, lat: number, lon: number) => void;
  onAskAi: (name: string, placeHint: string) => void;
}

const PASSPORT_KEY = 'locate_u:yatra_passport_v1';

const QUICK_PLACES = [
  'Kakinada',
  'Annavaram',
  'Draksharamam',
  'Tirupati',
  'Varanasi',
  'Madurai',
  'Ayodhya',
  'Rishikesh',
  'Hampi',
  'Ujjain',
  'Puri',
  'Kanchipuram',
];

const RADIUS_OPTIONS = [2, 5, 10, 20, 30];

const DEITY_FILTERS = [
  { key: 'all', label: 'All Deities' },
  { key: 'shiva', label: 'Shiva' },
  { key: 'vishnu', label: 'Vishnu / Rama' },
  { key: 'devi', label: 'Devi / Shakti' },
  { key: 'hanuman', label: 'Hanuman' },
  { key: 'ganesha', label: 'Ganesha' },
  { key: 'murugan', label: 'Murugan / Ayyappa' },
];

const OFFICIAL_PORTALS = [
  { name: 'Tirumala Tirupati (TTD)', place: 'Andhra Pradesh', url: 'https://ttdevasthanams.ap.gov.in/', note: 'Official darshan, laddu & accommodation portal' },
  { name: 'Shri Kashi Vishwanath', place: 'Varanasi, UP', url: 'https://shrikashivishwanath.org/', note: 'Official Sugam Darshan & Aarti booking' },
  { name: 'Shri Ram Janmabhoomi', place: 'Ayodhya, UP', url: 'https://srjbtkshetra.org/', note: 'Official free Aarti & Sugam Darshan pass' },
  { name: 'Somnath Temple Trust', place: 'Gujarat', url: 'https://somnath.org/', note: 'Official pooja, guest house & live darshan' },
  { name: 'Mata Vaishno Devi Board', place: 'Katra, J&K', url: 'https://online.maavaishnodevi.org/', note: 'Official Yatra RFID registration & helicopter' },
  { name: 'Siddhivinayak Temple', place: 'Mumbai, MH', url: 'https://www.siddhivinayak.org/', note: 'Official QR darshan & pooja services' },
];

const VISITOR_PHRASES = [
  {
    id: 'queue',
    en: 'Where is the official darshan queue?',
    te: '\u0c05\u0c27\u0c3f\u0c15\u0c3e\u0c30\u0c3f\u0c15 \u0c26\u0c30\u0c4d\u0c36\u0c28\u0c02 \u0c15\u0c4d\u0c2f\u0c42 \u0c0e\u0c15\u0c4d\u0c15\u0c21 \u0c09\u0c02\u0c26\u0c3f?',
    hi: '\u0906\u0927\u093f\u0915\u093e\u0930\u093f\u0915 \u0926\u0930\u094d\u0936\u0928 \u0915\u0940 \u0932\u093e\u0907\u0928 \u0915\u0939\u093e\u0902 \u0939\u0948?',
    ta: '\u0b85\u0ba4\u0bbf\u0b95\u0bbe\u0bb0\u0baa\u0bcd\u0baa\u0bc2\u0bb0\u0bcd\u0bb5 \u0ba4\u0bb0\u0bbf\u0b9a\u0ba9 \u0bb5\u0bb0\u0bbf\u0b9a\u0bc8 \u0b8e\u0b99\u0bcd\u0b95\u0bc7 \u0b89\u0bb3\u0bcd\u0bb3\u0ba4\u0bc1?',
  },
  {
    id: 'footwear',
    en: 'Where is the footwear and phone locker counter?',
    te: '\u0c1a\u0c46\u0c2a\u0c4d\u0c2a\u0c41\u0c32\u0c41 \u0c2e\u0c30\u0c3f\u0c2f\u0c41 \u0c2b\u0c4b\u0c28\u0c4d \u0c32\u0c3e\u0c15\u0c30\u0c4d \u0c15\u0c4c\u0c02\u0c1f\u0c30\u0c4d \u0c0e\u0c15\u0c4d\u0c15\u0c21 \u0c09\u0c02\u0c26\u0c3f?',
    hi: '\u091a\u092a\u094d\u092a\u0932 \u0914\u0930 \u092b\u094b\u0928 \u0932\u0949\u0915\u0930 \u0915\u093e\u0909\u0902\u091f\u0930 \u0915\u0939\u093e\u0902 \u0939\u0948?',
    ta: '\u0b95\u0bbe\u0bb2\u0ba3\u0bbf \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd \u0bae\u0bca\u0baa\u0bc8\u0bb2\u0bcd \u0bb2\u0bbe\u0b95\u0bcd\u0b95\u0bb0\u0bcd \u0b8e\u0b99\u0bcd\u0b95\u0bc7 \u0b89\u0bb3\u0bcd\u0bb3\u0ba4\u0bc1?',
  },
  {
    id: 'photo',
    en: 'Is photography allowed in this area?',
    te: '\u0c08 \u0c2a\u0c4d\u0c30\u0c3e\u0c02\u0c24\u0c02\u0c32\u0c4b \u0c2b\u0c4b\u0c1f\u0c4b\u0c32\u0c41 \u0c24\u0c40\u0c2f\u0c35\u0c1a\u0c4d\u0c1a\u0c3e?',
    hi: '\u0915\u094d\u092f\u093e \u092f\u0939\u093e\u0902 \u092b\u094b\u091f\u094b \u0932\u0947\u0928\u093e \u0905\u0928\u0941\u092e\u0924 \u0939\u0948?',
    ta: '\u0b87\u0b99\u0bcd\u0b95\u0bc7 \u0baa\u0bc1\u0b95\u0bc8\u0baa\u0bcd\u0baa\u0b9f\u0bae\u0bcd \u0b8e\u0b9f\u0bc1\u0b95\u0bcd\u0b95 \u0b85\u0ba9\u0bc1\u0bae\u0ba4\u0bbf \u0b89\u0ba3\u0bcd\u0b9f\u0bbe?',
  },
  {
    id: 'prasadam',
    en: 'Where can I collect temple prasadam?',
    te: '\u0c06\u0c32\u0c2f \u0c2a\u0c4d\u0c30\u0c38\u0c3e\u0c26\u0c02 \u0c0e\u0c15\u0c4d\u0c15\u0c21 \u0c26\u0c4a\u0c30\u0c41\u0c15\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f?',
    hi: '\u092e\u0902\u0926\u093f\u0930 \u0915\u093e \u092a\u094d\u0930\u0938\u093e\u0926 \u0915\u0939\u093e\u0902 \u092e\u093f\u0932\u0924\u093e \u0939\u0948?',
    ta: '\u0b95\u0bcb\u0baf\u0bbf\u0bb2\u0bcd \u0baa\u0bbf\u0bb0\u0b9a\u0bbe\u0ba4\u0bae\u0bcd \u0b8e\u0b99\u0bcd\u0b95\u0bc7 \u0b95\u0bbf\u0b9f\u0bc8\u0b95\u0bcd\u0b95\u0bc1\u0bae\u0bcd?',
  },
  {
    id: 'gopuram',
    en: 'Please take me to the main temple entrance.',
    te: '\u0c26\u0c2f\u0c1a\u0c47\u0c38\u0c3f \u0c28\u0c28\u0c4d\u0c28\u0c41 \u0c2a\u0c4d\u0c30\u0c27\u0c3e\u0c28 \u0c06\u0c32\u0c2f \u0c17\u0c4b\u0c2a\u0c41\u0c30\u0c02 \u0c26\u0c17\u0c4d\u0c17\u0c30\u0c15\u0c41 \u0c24\u0c40\u0c38\u0c41\u0c15\u0c46\u0c33\u0c4d\u0c33\u0c02\u0c21\u0c3f.',
    hi: '\u0915\u0943\u092a\u092f\u093e \u092e\u0941\u091d\u0947 \u092e\u0941\u0916\u094d\u092f \u092e\u0902\u0926\u093f\u0930 \u0926\u094d\u0935\u093e\u0930 \u0924\u0915 \u0932\u0947 \u091a\u0932\u0947\u0902\u0964',
    ta: '\u0ba4\u0baf\u0bb5\u0bc1\u0b9a\u0bc6\u0baf\u0bcd\u0ba4\u0bc1 \u0b8e\u0ba9\u0bcd\u0ba9\u0bc8 \u0baa\u0bbf\u0bb0\u0ba4\u0bbe\u0ba9 \u0b95\u0bcb\u0baf\u0bbf\u0bb2\u0bcd \u0bb5\u0bbe\u0baf\u0bbf\u0bb2\u0bc1\u0b95\u0bcd\u0b95\u0bc1 \u0b85\u0bb4\u0bc8\u0ba4\u0bcd\u0ba4\u0bc1\u0b9a\u0bcd \u0b9a\u0bc6\u0bb2\u0bcd\u0bb2\u0bc1\u0b99\u0bcd\u0b95\u0bb3\u0bcd.',
  },
];

function loadPassport(): PassportEntry[] {
  try {
    const raw = localStorage.getItem(PASSPORT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function AllIndiaTempleExplorer({
  userCoords,
  standingAddress,
  onLocateGps,
  onOpenMap,
  onBookRide,
  onAskAi,
}: Props) {
  const [panel, setPanel] = useState<'radar' | 'global' | 'passport'>('radar');
  const [placeInput, setPlaceInput] = useState('');
  const [scanMode, setScanMode] = useState<'place' | 'gps'>('place');
  const [radiusKm, setRadiusKm] = useState<number>(8);
  const [deityFilter, setDeityFilter] = useState<string>('all');
  const [nameFilter, setNameFilter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiscoverResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [passport, setPassport] = useState<PassportEntry[]>(() => loadPassport());
  const [phraseLang, setPhraseLang] = useState<'en' | 'te' | 'hi' | 'ta'>('te');
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [copiedPassport, setCopiedPassport] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PASSPORT_KEY, JSON.stringify(passport));
    } catch {
      // ignore quota errors
    }
  }, [passport]);

  const passportMap = useMemo(() => {
    const m = new Map<string, PassportEntry>();
    for (const entry of passport) m.set(entry.id, entry);
    return m;
  }, [passport]);

  const visitedCount = useMemo(() => passport.filter((p) => p.status === 'visited').length, [passport]);
  const wishlistCount = useMemo(() => passport.filter((p) => p.status === 'wishlist').length, [passport]);

  function toggleStamp(t: { id: string; name: string; address: string; deity: string; lat: number; lon: number }, status: 'visited' | 'wishlist') {
    setPassport((prev) => {
      const existing = prev.find((p) => p.id === t.id);
      if (existing && existing.status === status) {
        return prev.filter((p) => p.id !== t.id);
      }
      const next: PassportEntry = {
        id: t.id,
        name: t.name,
        address: t.address,
        deity: t.deity,
        lat: t.lat,
        lon: t.lon,
        status,
        updatedAt: new Date().toISOString(),
      };
      return [next, ...prev.filter((p) => p.id !== t.id)];
    });
  }

  async function runDiscover(opts: { place?: string; useGps?: boolean; forceFreshGps?: boolean; radius?: number }) {
    const r = opts.radius ?? radiusKm;
    const placeStr = (opts.place ?? placeInput).trim();
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';

    const params = new URLSearchParams();
    params.set('radius_km', String(r));
    params.set('limit', '120');

    if (opts.useGps) {
      let coords = userCoords;
      if ((opts.forceFreshGps || !coords) && typeof navigator !== 'undefined' && navigator.geolocation) {
        setLocatingGps(true);
        setError(null);
        onLocateGps();
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 12000,
              maximumAge: 0,
            });
          });
          coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          setGpsAccuracyM(Math.round(pos.coords.accuracy || 0));
        } catch {
          if (!coords) {
            setLocatingGps(false);
            setError('Could not lock GPS. Allow location access or type your city/village name above.');
            return;
          }
        } finally {
          setLocatingGps(false);
        }
      }
      if (!coords) {
        setError('GPS unavailable on this browser. Type your town, mandal, or city above.');
        return;
      }
      setScanMode('gps');
      setPlaceInput('');
      params.set('lat', String(coords.lat));
      params.set('lon', String(coords.lon));
    } else if (placeStr) {
      setScanMode('place');
      setGpsAccuracyM(null);
      params.set('place', placeStr);
    } else if (userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lon', String(userCoords.lon));
    } else {
      params.set('place', 'Kakinada, Andhra Pradesh');
      setPlaceInput('Kakinada, Andhra Pradesh');
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/temples/discover?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.detail || data?.error?.message || 'Could not load temples for this area.');
      }
      setResult(data as DiscoverResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach temple discovery service.');
    } finally {
      setLoading(false);
    }
  }

  // Auto-discover once around live GPS or default Kakinada when component mounts
  useEffect(() => {
    if (!result && !loading) {
      if (userCoords) {
        runDiscover({ useGps: true, radius: 8 });
      } else {
        setPlaceInput('Kakinada');
        runDiscover({ place: 'Kakinada, Andhra Pradesh', radius: 8 });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verifiedAvailable = useMemo(
    () => (result?.temples ?? []).filter((t) => t.verified !== false).length,
    [result],
  );

  const filteredTemples = useMemo(() => {
    const items = result?.temples ?? [];
    const q = nameFilter.trim().toLowerCase();
    const applyVerified = verifiedOnly && verifiedAvailable > 0;
    return items.filter((t) => {
      if (applyVerified && t.verified === false) return false;
      if (deityFilter !== 'all' && !t.deity.toLowerCase().includes(deityFilter)) return false;
      if (q) {
        const hay = `${t.name} ${t.local_name} ${t.deity} ${t.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, deityFilter, nameFilter, verifiedOnly, verifiedAvailable]);

  function copyCoords(id: string, lat: number, lon: number) {
    const text = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  function stopPhrase() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeakingKey(null);
  }

  function speakPhrase(id: string, text: string, lang: 'en' | 'te' | 'hi' | 'ta') {
    const key = `${id}-${lang}`;
    if (speakingKey === key) {
      stopPhrase();
      return;
    }
    stopPhrase();
    setSpeakingKey(key);
    const codeMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN' };
    const langCode = codeMap[lang];
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    const url = `${apiBase}/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(langCode)}&rate=-10%25`;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => setSpeakingKey(null);
    audio.onerror = () => {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = langCode;
        u.onend = () => setSpeakingKey(null);
        u.onerror = () => setSpeakingKey(null);
        window.speechSynthesis.speak(u);
      } else {
        setSpeakingKey(null);
      }
    };
    audio.play().catch(() => {
      audio.onerror?.(new Event('error'));
    });
  }

  function sharePassport() {
    const lines = [
      `Locate U - My India Temple Yatra Passport (${visitedCount} Visited, ${wishlistCount} Wishlist)`,
      ...passport.map((p, i) => `${i + 1}. [${p.status.toUpperCase()}] ${p.name} (${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}) - ${p.address}`),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => undefined);
    setCopiedPassport(true);
    setTimeout(() => setCopiedPassport(false), 2000);
  }

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      {/* Header & Locate U UI Mode Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge tone="green">Cross-Verified Real Temples</Badge>
            <Badge tone="neutral">All 28 States, 8 UTs &amp; Villages</Badge>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em]">
            All-India Precision Temple Radar &amp; Global Guide
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Find every temple in any Indian city, town, mandal, or village with exact sanctum coordinates, visitor rules, and voice assistance.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-[24px] sm:rounded-full border border-black/[0.09] bg-[#eef1f4] p-1 dark:border-white/[0.11] dark:bg-[#081014]">
          <button
            type="button"
            onClick={() => setPanel('radar')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              panel === 'radar'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" /> Every Village &amp; City
          </button>
          <button
            type="button"
            onClick={() => setPanel('global')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              panel === 'global'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" /> Global Visitor Guide
          </button>
          <button
            type="button"
            onClick={() => setPanel('passport')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              panel === 'passport'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <Stamp className="h-3.5 w-3.5" /> Yatra Passport ({passport.length})
          </button>
        </div>
      </div>

      {/* PANEL 1: EVERY CITY, TOWN & VILLAGE PRECISION RADAR */}
      {panel === 'radar' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runDiscover({ place: placeInput, radius: radiusKm });
            }}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={placeInput}
                onChange={(e) => setPlaceInput(e.target.value)}
                placeholder="Type any village, town, mandal, or city in India (e.g. Pithapuram, Annavaram, Madurai, Varanasi)..."
                className="h-11 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] pl-11 pr-4 text-sm text-[#0b141a] outline-none placeholder:text-muted focus:border-[#0b141a] dark:border-white/[0.14] dark:bg-[#081014] dark:text-[#f4f7f9] dark:focus:border-white/50"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" size="md" loading={loading} icon={<Search className="h-4 w-4" />}>
                Scan Temples
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={locatingGps}
                onClick={() => runDiscover({ useGps: true, forceFreshGps: true, radius: radiusKm })}
                icon={<LocateFixed className="h-4 w-4" />}
              >
                {locatingGps ? 'Locking GPS...' : 'Near My Exact GPS'}
              </Button>
            </div>
          </form>

          {/* Quick Village/City Presets + Radius */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted mr-1">Quick Scan:</span>
              {QUICK_PLACES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    setPlaceInput(city);
                    runDiscover({ place: `${city}, India`, radius: radiusKm });
                  }}
                  className="rounded-full border border-black/[0.1] bg-[#f1f3f6] px-3 py-1 text-xs font-medium text-[#0b141a] transition hover:border-black/25 dark:border-white/[0.12] dark:bg-[#111c22] dark:text-[#f4f7f9] dark:hover:border-white/30"
                >
                  {city}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Radius:</span>
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRadiusKm(r);
                    if (scanMode === 'gps' && userCoords) {
                      runDiscover({ useGps: true, radius: r });
                    } else {
                      runDiscover({ place: placeInput || result?.center?.label || 'Kakinada, Andhra Pradesh', radius: r });
                    }
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    radiusKm === r
                      ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                      : 'border border-black/[0.1] text-muted hover:text-[#0b141a] dark:border-white/[0.12] dark:hover:text-white'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>

          {/* Deity & Name Sub-Filter */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t border-black/[0.08] pt-3.5 dark:border-white/[0.1]">
            <div className="flex flex-wrap gap-1.5">
              {DEITY_FILTERS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDeityFilter(d.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    deityFilter === d.key
                      ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                      : 'border border-black/[0.1] bg-transparent text-muted hover:text-[#0b141a] dark:border-white/[0.12] dark:hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                  verifiedOnly
                    ? 'bg-emerald-600 text-white'
                    : 'border border-black/[0.12] text-muted hover:text-[#0b141a] dark:border-white/[0.14] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {verifiedOnly ? 'Verified Only' : 'All Real Pins'}
              </button>
              <input
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                placeholder="Filter results by temple name..."
                className="h-9 flex-1 sm:w-52 rounded-full border border-black/[0.1] bg-[#f8f9fa] px-3.5 text-xs outline-none placeholder:text-muted dark:border-white/[0.12] dark:bg-[#081014]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2.5">
              <Spinner label="Scanning exact sanctum and temple building pins across OpenStreetMap..." />
              <p className="text-xs text-muted">Checking cities, towns, and village shrines within {radiusKm} km</p>
            </div>
          ) : result ? (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] bg-[#f1f3f6] px-4 py-2.5 text-xs dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="min-w-0 space-y-0.5">
                  <div>
                    <span className="font-bold">{filteredTemples.length} verified temples</span>
                    <span className="text-muted"> within {result.radius_km} km of </span>
                    <span className="font-semibold">{result.center.label}</span>
                    <span className="ml-2 font-mono text-[11px] text-muted">
                      ({result.center.lat.toFixed(5)} N, {result.center.lon.toFixed(5)} E)
                    </span>
                  </div>
                  {(gpsAccuracyM !== null || (result.filtered_out_count ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      {gpsAccuracyM !== null && (
                        <span className={gpsAccuracyM > 250 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-emerald-700 dark:text-emerald-400 font-medium'}>
                          {gpsAccuracyM > 250
                            ? `Desktop/Wi-Fi GPS approx (+/-${gpsAccuracyM}m) - type your area for exact results`
                            : `High-Accuracy GPS lock (+/-${gpsAccuracyM}m)`}
                        </span>
                      )}
                      {(result.filtered_out_count ?? 0) > 0 && (
                        <span>
                          {result.filtered_out_count} unverified/mispinned entries hidden
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <Badge tone="green">{result.source}</Badge>
              </div>

              {filteredTemples.length === 0 ? (
                <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-8 text-center text-sm text-muted dark:border-white/[0.1] dark:bg-[#111c22]">
                  No temples matched that filter in this radius. Try expanding the radius to 20 km or 30 km, or clear the deity filter.
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 max-h-[620px] overflow-y-auto pr-1 scroll-thin">
                  {filteredTemples.map((t) => {
                    const stamp = passportMap.get(t.id);
                    const isVisited = stamp?.status === 'visited';
                    const isWish = stamp?.status === 'wishlist';
                    return (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold leading-snug tracking-[-0.015em] break-words">
                                {t.name}
                              </h3>
                              {t.local_name && (
                                <p className="text-xs text-muted truncate">{t.local_name}</p>
                              )}
                            </div>
                            <span className="shrink-0 rounded-full border border-black/[0.1] bg-[#f8f9fa] px-2.5 py-0.5 text-[11px] font-bold tabular-nums dark:border-white/[0.12] dark:bg-[#081014]">
                              {formatDistance(t.distance_km)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="brand">{t.deity}</Badge>
                            <Badge tone="green">{t.precision}</Badge>
                          </div>

                          <p className="text-xs text-muted line-clamp-2">{t.address}</p>

                          {t.opening_hours && (
                            <p className="flex items-center gap-1 text-[11px] text-muted">
                              <Clock className="h-3 w-3 shrink-0" /> {t.opening_hours}
                            </p>
                          )}

                          {/* Exact 6-decimal GPS Pill + Copy */}
                          <div className="flex items-center justify-between gap-2 rounded-full border border-black/[0.08] bg-[#f8f9fa] px-3 py-1 text-[11px] font-mono dark:border-white/[0.1] dark:bg-[#081014]">
                            <span className="truncate">
                              {t.lat.toFixed(6)} N, {t.lon.toFixed(6)} E
                            </span>
                            <button
                              type="button"
                              onClick={() => copyCoords(t.id, t.lat, t.lon)}
                              className="inline-flex items-center gap-1 font-sans font-semibold text-muted hover:text-[#0b141a] dark:hover:text-white"
                            >
                              {copiedId === t.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                              {copiedId === t.id ? 'Copied' : 'GPS'}
                            </button>
                          </div>
                        </div>

                        <div className="mt-3.5 space-y-2 border-t border-black/[0.08] pt-3 dark:border-white/[0.1]">
                          {/* Yatra Stamp Row */}
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleStamp(t, 'visited')}
                              className={`flex h-8 items-center justify-center gap-1 rounded-full text-[11px] font-semibold transition ${
                                isVisited
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-black/[0.12] text-muted hover:text-[#0b141a] dark:border-white/[0.14] dark:hover:text-white'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> {isVisited ? 'Visited' : 'Mark Visited'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleStamp(t, 'wishlist')}
                              className={`flex h-8 items-center justify-center gap-1 rounded-full text-[11px] font-semibold transition ${
                                isWish
                                  ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                                  : 'border border-black/[0.12] text-muted hover:text-[#0b141a] dark:border-white/[0.14] dark:hover:text-white'
                              }`}
                            >
                              {isWish ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                              {isWish ? 'In Yatra Plan' : 'Want to Visit'}
                            </button>
                          </div>

                          {/* Exact Map / Directions / Ride / AI Story */}
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenMap(t.name, t.lat, t.lon, t.address)}
                              className="flex h-8 items-center justify-center gap-1 rounded-full bg-[#0b141a] text-[11px] font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
                            >
                              <Compass className="h-3.5 w-3.5" /> Exact Pin
                            </button>
                            <a
                              href={
                                t.google_maps_url ||
                                `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${t.name}, ${t.address}`)}&travelmode=driving`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="flex h-8 items-center justify-center gap-1 rounded-full border border-black/[0.14] text-[11px] font-semibold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]"
                            >
                              <Navigation className="h-3.5 w-3.5" /> Navigate
                            </a>
                            <button
                              type="button"
                              onClick={() => onBookRide('auto', t.name, t.lat, t.lon)}
                              className="flex h-8 items-center justify-center gap-1 rounded-full border border-black/[0.14] text-[11px] font-semibold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]"
                            >
                              <Car className="h-3.5 w-3.5" /> Book Ride
                            </button>
                            <button
                              type="button"
                              onClick={() => onAskAi(t.name, t.address)}
                              className="flex h-8 items-center justify-center gap-1 rounded-full border border-black/[0.14] text-[11px] font-semibold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]"
                            >
                              <History className="h-3.5 w-3.5" /> History &amp; AI
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* PANEL 2: GLOBAL & FIRST-TIME VISITOR COMPANION */}
      {panel === 'global' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 space-y-2 dark:border-white/[0.1] dark:bg-[#111c22]">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Globe2 className="h-4 w-4" /> International &amp; Non-Hindu Entry
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                <strong>95%+ of Indian temples welcome visitors of every country and faith</strong> (including Meenakshi Amman outer halls, Brihadeeswarar, Hampi, Khajuraho, Konark, Golden Temple, Akshardham, Srisailam, and Tirumala with a standard faith declaration form).
              </p>
              <p className="text-xs text-muted leading-relaxed">
                <strong>Sanctum-Restricted Shrines:</strong> Puri Jagannath, Lingaraj (Bhubaneswar), and Padmanabhaswamy inner sanctum are strictly for Hindus. Non-Hindu visitors can admire the architecture from designated viewing platforms (like Raghunandan Library opposite Puri).
              </p>
            </div>

            <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 space-y-2 dark:border-white/[0.1] dark:bg-[#111c22]">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> Dress Code &amp; Temple Etiquette
              </h3>
              <ul className="space-y-1.5 text-xs text-muted list-disc pl-4">
                <li><strong>Modest attire:</strong> Shoulders and knees covered. Avoid shorts, sleeveless tops, or torn jeans.</li>
                <li><strong>South India special rule:</strong> Major shrines like Tirumala, Guruvayur, and Padmanabhaswamy require traditional wear (dhoti/mundu or kurta for men; saree/salwar for women) - affordable wraps are sold outside the gate.</li>
                <li><strong>Footwear &amp; Phones:</strong> Leave shoes at the official shoe stand (Rs. 5-20). Phones are restricted inside inner sanctums at Tirumala, Kashi, Ayodhya, and Meenakshi.</li>
                <li><strong>Pradakshina:</strong> Walk clockwise around the inner shrine; accept Prasadam with your right hand.</li>
              </ul>
            </div>

            <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 space-y-2 dark:border-white/[0.1] dark:bg-[#111c22]">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Tout &amp; Fake VIP Ticket Guard
              </h3>
              <ul className="space-y-1.5 text-xs text-muted list-disc pl-4">
                <li><strong>Never buy darshan tickets from street agents</strong> or unofficial websites charging inflated "VIP" fees.</li>
                <li>Always verify official government/trust portals below and carry a valid ID (Passport for international guests, Voter ID/DL for Indian guests).</li>
                <li><strong>India Tourist Helpline:</strong> Call <a href="tel:1363" className="underline font-bold">1363</a> (24x7 multilingual support) or <a href="tel:112" className="underline font-bold">112</a> in any emergency.</li>
              </ul>
            </div>
          </div>

          {/* Official Booking Portals */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold">Verified Official Temple Booking Portals</h3>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {OFFICIAL_PORTALS.map((p) => (
                <a
                  key={p.name}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start justify-between gap-2 rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 transition hover:border-black/25 dark:border-white/[0.1] dark:bg-[#111c22] dark:hover:border-white/25"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{p.name}</div>
                    <div className="text-[11px] text-muted">{p.place}</div>
                    <div className="mt-1 text-[11px] text-muted">{p.note}</div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-muted" />
                </a>
              ))}
            </div>
          </div>

          {/* At-the-Temple Voice Phrasebook */}
          <div className="space-y-3 border-t border-black/[0.08] pt-4 dark:border-white/[0.1]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">At-the-Temple Voice Phrasebook (One-Tap Audio)</h3>
                <p className="text-xs text-muted">Tap any phrase to play loud local speech for temple staff, locker counters, or auto drivers.</p>
              </div>
              <div className="flex gap-1.5">
                {(['en', 'te', 'hi', 'ta'] as const).map((lc) => (
                  <button
                    key={lc}
                    type="button"
                    onClick={() => setPhraseLang(lc)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      phraseLang === lc
                        ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                        : 'border border-black/[0.12] text-muted dark:border-white/[0.14]'
                    }`}
                  >
                    {lc === 'en' ? 'English' : lc === 'te' ? 'Telugu' : lc === 'hi' ? 'Hindi' : 'Tamil'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {VISITOR_PHRASES.map((ph) => {
                const spoken = ph[phraseLang];
                const isPlaying = speakingKey === `${ph.id}-${phraseLang}`;
                return (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => speakPhrase(ph.id, spoken, phraseLang)}
                    className="flex items-start justify-between gap-3 rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 text-left transition hover:border-black/25 dark:border-white/[0.1] dark:bg-[#111c22] dark:hover:border-white/25"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">{ph.en}</div>
                      {phraseLang !== 'en' && (
                        <div className="mt-1 text-xs text-muted">{spoken}</div>
                      )}
                    </div>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${isPlaying ? 'bg-emerald-600 text-white' : 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'}`}>
                      {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PANEL 3: PERSONAL YATRA PASSPORT */}
      {panel === 'passport' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Temples Visited</div>
              <div className="mt-1 text-2xl font-extrabold">{visitedCount}</div>
            </div>
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Want to Visit</div>
              <div className="mt-1 text-2xl font-extrabold">{wishlistCount}</div>
            </div>
            <div className="flex items-center justify-between rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Offline Saved</div>
                <div className="mt-0.5 text-xs text-muted">Stored privately on device</div>
              </div>
              <Button size="sm" variant="primary" onClick={sharePassport} disabled={passport.length === 0}>
                {copiedPassport ? 'Copied!' : 'Copy Yatra Log'}
              </Button>
            </div>
          </div>

          {passport.length === 0 ? (
            <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-8 text-center text-sm text-muted dark:border-white/[0.1] dark:bg-[#111c22]">
              Your Yatra Passport is empty. Scan any Indian village, town, or city in the radar tab and tap <strong>Mark Visited</strong> or <strong>Want to Visit</strong> to collect temple stamps!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {passport.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <Badge tone={entry.status === 'visited' ? 'green' : 'brand'}>
                        {entry.status === 'visited' ? 'Visited Stamp' : 'Yatra Wishlist'}
                      </Badge>
                      <span className="text-[10px] font-mono text-muted">
                        {entry.lat.toFixed(4)}, {entry.lon.toFixed(4)}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold">{entry.name}</h3>
                    <p className="mt-1 text-xs text-muted line-clamp-2">{entry.address}</p>
                  </div>
                  <div className="mt-3 flex gap-2 border-t border-black/[0.08] pt-3 dark:border-white/[0.1]">
                    <button
                      type="button"
                      onClick={() => onOpenMap(entry.name, entry.lat, entry.lon, entry.address)}
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-[#0b141a] text-xs font-semibold text-white dark:bg-white dark:text-[#081014]"
                    >
                      <Compass className="h-3.5 w-3.5" /> Map Pin
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStamp(entry, entry.status)}
                      className="flex h-8 items-center justify-center rounded-full border border-black/[0.14] px-3 text-xs font-semibold text-muted hover:text-red-500 dark:border-white/[0.16]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
