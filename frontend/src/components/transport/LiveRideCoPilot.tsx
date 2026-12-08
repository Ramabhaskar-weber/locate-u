import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Gauge,
  IndianRupee,
  Lock,
  MapPin,
  Maximize2,
  Mic,
  Navigation,
  PhoneCall,
  Play,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { haversineKm } from '@/lib/geo';
import { copyText } from '@/hooks';
import { toast } from '@/stores/toast';

interface Props {
  origin: { lat: number; lon: number; name: string };
  dest: { lat: number; lon: number; name: string };
  expectedKm: number;
  suggestedAutoFare: number;
  suggestedCabFare: number;
  areaHint?: string;
  cityHint: string;
  stateHint?: string;
  onJumpTab: (tab: 'flights' | 'trains' | 'buses' | 'metro') => void;
  onJumpToApps: () => void;
}

type DriverLang = 'te' | 'hi' | 'ta' | 'kn' | 'ml' | 'en';

interface LockedReceipt {
  id: string;
  pickup: string;
  dest: string;
  destLat: number;
  destLon: number;
  vehicleType: string;
  agreedFare: number;
  plate: string;
  lockedAt: string;
  driverTappedOk: boolean;
}

interface CrowdFareEntry {
  id: string;
  area?: string;
  city: string;
  state?: string;
  location_label?: string;
  vehicle_type: string;
  distance_km: number;
  paid_inr: number;
  per_km: number;
  route_hint: string;
  is_night: boolean;
  created_at: string;
}

interface CrowdFareSummary {
  area?: string;
  city: string;
  state?: string;
  matched_label?: string;
  display_label?: string;
  vehicle_type: string;
  distance_km: number;
  sample_count: number;
  city_sample_count: number;
  scope: string;
  median_per_km: number;
  fair_min_inr: number;
  fair_max_inr: number;
  recent: CrowdFareEntry[];
}

const RECEIPT_KEY = 'locate_u:locked_ride_receipt_v1';

const DRIVER_LANGS: {
  code: DriverLang;
  label: string;
  tts: string;
  greeting: string;
  askPrefix: string;
  askMid: string;
  askSuffix: string;
  noExtra: string;
  okBtn: string;
}[] = [
  {
    code: 'te',
    label: 'Telugu',
    tts: 'te-IN',
    greeting: '\u0c05\u0c28\u0c4d\u0c28 \u0c28\u0c2e\u0c38\u0c4d\u0c15\u0c3e\u0c30\u0c02.',
    askPrefix: '\u0c26\u0c2f\u0c1a\u0c47\u0c38\u0c3f',
    askMid: '\u0c15\u0c3f \u0c24\u0c40\u0c38\u0c41\u0c15\u0c46\u0c33\u0c4d\u0c24\u0c3e\u0c30\u0c3e?',
    askSuffix: '\u0c30\u0c42\u0c2a\u0c3e\u0c2f\u0c32\u0c41 \u0c38\u0c30\u0c3f\u0c2a\u0c4b\u0c24\u0c41\u0c02\u0c26\u0c3e?',
    noExtra: '\u0c21\u0c4d\u0c30\u0c3e\u0c2a\u0c4d \u0c26\u0c17\u0c4d\u0c17\u0c30 \u0c05\u0c26\u0c28\u0c2a\u0c41 \u0c1a\u0c3e\u0c30\u0c4d\u0c1c\u0c40\u0c32\u0c41 \u0c35\u0c26\u0c4d\u0c26\u0c41.',
    okBtn: 'OK - \u0c38\u0c30\u0c47 (Driver Confirms)',
  },
  {
    code: 'hi',
    label: 'Hindi',
    tts: 'hi-IN',
    greeting: '\u092d\u0948\u092f\u093e \u0928\u092e\u0938\u094d\u0924\u0947.',
    askPrefix: '\u0915\u0943\u092a\u092f\u093e',
    askMid: '\u091a\u0932\u0947\u0902\u0917\u0947 \u0915\u094d\u092f\u093e?',
    askSuffix: '\u0930\u0941\u092a\u092f\u0947 \u0920\u0940\u0915 \u0930\u0939\u0947\u0902\u0917\u0947?',
    noExtra: '\u092a\u0939\u0941\u0902\u091a\u0928\u0947 \u092a\u0930 \u0915\u094b\u0908 \u090f\u0915\u094d\u0938\u094d\u091f\u094d\u0930\u093e \u091a\u093e\u0930\u094d\u091c \u0928\u0939\u0940\u0902.',
    okBtn: 'OK - \u0920\u0940\u0915 \u0939\u0948 (Driver Confirms)',
  },
  {
    code: 'ta',
    label: 'Tamil',
    tts: 'ta-IN',
    greeting: '\u0b85\u0ba3\u0bcd\u0ba3\u0bbe \u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd.',
    askPrefix: '\u0ba4\u0baf\u0bb5\u0bc1\u0b9a\u0bc6\u0baf\u0bcd\u0ba4\u0bc1',
    askMid: '\u0baa\u0bcb\u0b95\u0bb2\u0bbe\u0bae\u0bbe?',
    askSuffix: '\u0bb0\u0bc2\u0baa\u0bbe\u0baf\u0bcd \u0b9a\u0bb0\u0bbf\u0baf\u0bbe?',
    noExtra: '\u0b87\u0bb1\u0b99\u0bcd\u0b95\u0bc1\u0bae\u0bcd\u0baa\u0bcb\u0ba4\u0bc1 \u0b95\u0bc2\u0b9f\u0bc1\u0ba4\u0bb2\u0bcd \u0b95\u0b9f\u0bcd\u0b9f\u0ba3\u0bae\u0bcd \u0bb5\u0bc7\u0ba3\u0bcd\u0b9f\u0bbe\u0bae\u0bcd.',
    okBtn: 'OK - \u0b9a\u0bb0\u0bbf (Driver Confirms)',
  },
  {
    code: 'kn',
    label: 'Kannada',
    tts: 'kn-IN',
    greeting: '\u0c85\u0ca3\u0ccd\u0ca3 \u0ca8\u0cae\u0cb8\u0ccd\u0c95\u0cbe\u0cb0.',
    askPrefix: '\u0ca6\u0caf\u0cb5\u0cbf\u0c9f\u0ccd\u0c9f\u0cc1',
    askMid: '\u0cb9\u0ccb\u0c97\u0ccb\u0ca3\u0cb5\u0cbe?',
    askSuffix: '\u0cb0\u0cc2\u0caa\u0cbe\u0caf\u0cbf \u0cb8\u0cb0\u0cbf\u0ca8\u0cbe?',
    noExtra: '\u0ca1\u0ccd\u0cb0\u0cbe\u0caa\u0ccd \u0cb9\u0ca4\u0ccd\u0ca4\u0cbf\u0cb0 \u0cb9\u0cc6\u0c9a\u0ccd\u0c9a\u0cc1\u0cb5\u0cb0\u0cbf \u0cac\u0cc7\u0ca1.',
    okBtn: 'OK - \u0cb8\u0cb0\u0cbf (Driver Confirms)',
  },
  {
    code: 'ml',
    label: 'Malayalam',
    tts: 'ml-IN',
    greeting: '\u0d1a\u0d47\u0d1f\u0d4d\u0d1f\u0d3e \u0d28\u0d2e\u0d38\u0d4d\u0d15\u0d3e\u0d30\u0d02.',
    askPrefix: '\u0d26\u0d2f\u0d35\u0d3e\u0d2f\u0d3f',
    askMid: '\u0d2a\u0d4b\u0d15\u0d3e\u0d2e\u0d4b?',
    askSuffix: '\u0d30\u0d42\u0d2a \u0d2e\u0d24\u0d3f\u0d2f\u0d4b?',
    noExtra: '\u0d0e\u0d24\u0d4d\u0d24\u0d41\u0d2e\u0d4d\u0d2a\u0d4b\u0d7e \u0d05\u0d27\u0d3f\u0d15 \u0d1a\u0d3e\u0d7c\u0d1c\u0d4d \u0d35\u0d47\u0d23\u0d4d\u0d1f.',
    okBtn: 'OK - \u0d36\u0d30\u0d3f (Driver Confirms)',
  },
  {
    code: 'en',
    label: 'English',
    tts: 'en-IN',
    greeting: 'Hello brother.',
    askPrefix: 'Please take me to',
    askMid: '.',
    askSuffix: 'rupees okay?',
    noExtra: 'No extra charges at drop.',
    okBtn: 'OK - Driver Confirms',
  },
];

function loadReceipt(): LockedReceipt | null {
  try {
    const raw = localStorage.getItem(RECEIPT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function LiveRideCoPilot({
  origin,
  dest,
  expectedKm,
  suggestedAutoFare,
  suggestedCabFare,
  areaHint,
  cityHint,
  stateHint,
  onJumpTab,
  onJumpToApps,
}: Props) {
  const [mode, setMode] = useState<'meter' | 'driver' | 'crowd' | 'split'>('meter');

  // --- TAB 1: Live GPS Meter, Detour Watch & Silent Plate Shield (#1) ---
  const [watching, setWatching] = useState(false);
  const [trackedKm, setTrackedKm] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [vehicleRate, setVehicleRate] = useState<'auto' | 'bike' | 'cab'>('auto');
  const [livePos, setLivePos] = useState<{ lat: number; lon: number } | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [detourAlert, setDetourAlert] = useState<string | null>(null);
  const [plateInput, setPlateInput] = useState('');
  const [platePhotoUrl, setPlatePhotoUrl] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPosRef = useRef<{ lat: number; lon: number } | null>(null);
  const minDistToDestRef = useRef<number>(expectedKm);
  const plateFileRef = useRef<HTMLInputElement | null>(null);

  // --- TAB 2: Driver Proof & Voice ---
  const [driverLang, setDriverLang] = useState<DriverLang>('te');
  const [targetFare, setTargetFare] = useState<number>(suggestedAutoFare);
  const [showDriverCard, setShowDriverCard] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [lockedReceipt, setLockedReceipt] = useState<LockedReceipt | null>(() => loadReceipt());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // --- 10s On-Device Voice Proof ---
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [voiceProofUrl, setVoiceProofUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // --- FEATURE #4: Overcharging & Traffic Police Report Card ---
  const [showReportModal, setShowReportModal] = useState(false);
  const [demandedFare, setDemandedFare] = useState<number>(Math.round(suggestedAutoFare * 1.8));
  const [copiedComplaint, setCopiedComplaint] = useState(false);

  // --- FEATURE #5: What Locals Actually Paid (Neon PostgreSQL) ---
  const [crowdSearch, setCrowdSearch] = useState<string>([areaHint, cityHint, stateHint].filter(Boolean).join(', ') || cityHint || 'Kakinada');
  const [crowdArea, setCrowdArea] = useState<string>(areaHint || '');
  const [crowdCity, setCrowdCity] = useState<string>(cityHint || 'Kakinada');
  const [crowdState, setCrowdState] = useState<string>(stateHint || '');
  const [crowdVehicle, setCrowdVehicle] = useState<'auto' | 'bike' | 'cab'>('auto');
  const [crowdData, setCrowdData] = useState<CrowdFareSummary | null>(null);
  const [crowdLoading, setCrowdLoading] = useState(false);
  const [logPaidInr, setLogPaidInr] = useState<number>(suggestedAutoFare);
  const [logDistKm, setLogDistKm] = useState<number>(expectedKm);
  const [logRouteHint, setLogRouteHint] = useState<string>('');
  const [loggingFare, setLoggingFare] = useState(false);

  // --- TAB 4: Group Split & Multi-Modal Chain ---
  const [riders, setRiders] = useState(3);
  const [splitTotal, setSplitTotal] = useState<number>(suggestedAutoFare);
  const [copiedSplit, setCopiedSplit] = useState(false);

  useEffect(() => {
    const base = vehicleRate === 'cab' ? suggestedCabFare : suggestedAutoFare;
    setTargetFare(base);
    setSplitTotal(base);
    setDemandedFare(Math.round(base * 1.8));
    setLogPaidInr(base);
    setLogDistKm(expectedKm);
  }, [suggestedAutoFare, suggestedCabFare, vehicleRate, expectedKm]);

  useEffect(() => {
    if (cityHint) setCrowdCity(cityHint);
  }, [cityHint]);

  // Auto-clear stale receipt when destination changes
  useEffect(() => {
    if (lockedReceipt && lockedReceipt.dest !== dest.name) {
      setLockedReceipt(null);
      try {
        localStorage.removeItem(RECEIPT_KEY);
      } catch {
        // ignore
      }
      if (voiceProofUrl) {
        URL.revokeObjectURL(voiceProofUrl);
        setVoiceProofUrl(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dest.name]);

  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [watching]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (voiceProofUrl) URL.revokeObjectURL(voiceProofUrl);
      if (platePhotoUrl) URL.revokeObjectURL(platePhotoUrl);
    };
  }, [voiceProofUrl, platePhotoUrl]);

  async function fetchCrowdFares(cityArg = crowdCity, vehArg = crowdVehicle) {
    setCrowdLoading(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const qs = new URLSearchParams({
        city: cityArg.trim() || 'Kakinada',
        vehicle_type: vehArg,
        distance_km: String(Math.max(1, expectedKm)),
      });
      const res = await fetch(`${apiBase}/fares/street?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as CrowdFareSummary;
        setCrowdData(data);
      }
    } catch {
      // silent fallback
    } finally {
      setCrowdLoading(false);
    }
  }

  useEffect(() => {
    if (mode === 'crowd') {
      fetchCrowdFares(crowdSearch, crowdVehicle);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, crowdVehicle, expectedKm]);

  async function submitLocalFare(e: React.FormEvent) {
    e.preventDefault();
    setLoggingFare(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const h = new Date().getHours();
      const res = await fetch(`${apiBase}/fares/street`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: crowdCity.trim() || 'Kakinada',
          vehicle_type: crowdVehicle,
          distance_km: Number(logDistKm) || expectedKm,
          paid_inr: Number(logPaidInr) || suggestedAutoFare,
          route_hint: logRouteHint.trim() || `${origin.name.split(',')[0]} to ${dest.name.split(',')[0]}`,
          is_night: h >= 23 || h < 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.detail || data?.error?.message || 'Could not log fare');
      }
      setCrowdData(data as CrowdFareSummary);
      setLogRouteHint('');
      toast('Saved to Locate U Local Street Fare Index! Thank you for helping travelers.', { tone: 'success' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit fare.', { tone: 'error' });
    } finally {
      setLoggingFare(false);
    }
  }

  const liveMeterFare = useMemo(() => {
    const km = Math.max(trackedKm, 0);
    if (vehicleRate === 'bike') return Math.round(20 + km * 9);
    if (vehicleRate === 'cab') return Math.round(55 + km * 18);
    return Math.round(30 + km * 15);
  }, [trackedKm, vehicleRate]);

  const remainingKm = useMemo(() => {
    if (!livePos) return expectedKm;
    return parseFloat((haversineKm(livePos, dest) * 1.25).toFixed(2));
  }, [livePos, dest, expectedKm]);

  function startWatch() {
    if (!('geolocation' in navigator)) {
      setWatchError('GPS is not supported on this browser.');
      return;
    }
    setWatchError(null);
    setDetourAlert(null);
    setTrackedKm(0);
    setElapsedSec(0);
    lastPosRef.current = { lat: origin.lat, lon: origin.lon };
    minDistToDestRef.current = haversineKm(origin, dest);
    setLivePos({ lat: origin.lat, lon: origin.lon });
    setWatching(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setLivePos(next);
        if (lastPosRef.current) {
          const step = haversineKm(lastPosRef.current, next);
          if (step >= 0.012 && step <= 2.0) {
            setTrackedKm((prev) => {
              const updated = parseFloat((prev + step).toFixed(2));
              const limit = Math.max(expectedKm * 1.28, expectedKm + 1.5);
              if (updated > limit) {
                setDetourAlert(
                  `Detour Alert: Ride distance (${updated.toFixed(1)} km) exceeded expected route (${expectedKm} km). Check live map or share location.`,
                );
              }
              return updated;
            });
            lastPosRef.current = next;
          }
        }
        const distNow = haversineKm(next, dest);
        if (distNow < minDistToDestRef.current) {
          minDistToDestRef.current = distNow;
        } else if (distNow - minDistToDestRef.current > 1.2) {
          setDetourAlert(
            `Off-Route Alert: Moving ${(distNow - minDistToDestRef.current).toFixed(1)} km away from ${dest.name}. Verify route with driver.`,
          );
        }
      },
      (err) => {
        setWatchError(err.message || 'Could not read live GPS.');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 },
    );
  }

  function stopWatch() {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
  }

  function handlePlatePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (platePhotoUrl) URL.revokeObjectURL(platePhotoUrl);
    setPlatePhotoUrl(URL.createObjectURL(file));
    toast('Plate photo saved privately on your phone (never uploaded).', { tone: 'success' });
  }

  function sharePlateAndTripWhatsApp() {
    const pos = livePos || origin;
    const plateVal = (plateInput || lockedReceipt?.plate || '').trim().toUpperCase();
    const plateLine = plateVal ? `Vehicle Number Plate: ${plateVal}\n` : '';
    const fareVal = lockedReceipt?.agreedFare || targetFare;
    const msg =
      `Locate U Kavach - Live Ride Safety Check\n` +
      `${plateLine}` +
      `From: ${origin.name}\n` +
      `To: ${dest.name}\n` +
      `Distance: ${trackedKm > 0 ? `${trackedKm.toFixed(2)} km tracked` : `~${expectedKm} km est.`} | Target Fare: Rs. ${fareVal}\n` +
      `Live GPS: https://www.google.com/maps?q=${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  }

  function openNearestPrepaidStand() {
    const pos = livePos || origin;
    const url = `https://www.google.com/maps/search/prepaid+auto+stand/@${pos.lat.toFixed(5)},${pos.lon.toFixed(5)},14z`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function openNearestPoliceStation() {
    const pos = livePos || origin;
    const url = `https://www.google.com/maps/search/police+station/@${pos.lat.toFixed(5)},${pos.lon.toFixed(5)},14z`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  const complaintText = useMemo(() => {
    const pos = livePos || origin;
    const plateVal = (plateInput || lockedReceipt?.plate || 'NOT ENTERED').trim().toUpperCase();
    return (
      `OVERCHARGING / REFUSAL COMPLAINT (Locate U Kavach)\n` +
      `Time: ${new Date().toLocaleString()}\n` +
      `Vehicle Type & Plate: ${vehicleRate.toUpperCase()} - ${plateVal}\n` +
      `Pickup: ${origin.name} (${origin.lat.toFixed(5)}, ${origin.lon.toFixed(5)})\n` +
      `Drop: ${dest.name} (${dest.lat.toFixed(5)}, ${dest.lon.toFixed(5)})\n` +
      `Current GPS: https://www.google.com/maps?q=${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}\n` +
      `Expected Distance: ${expectedKm} km | GPS Tracked: ${trackedKm.toFixed(2)} km\n` +
      `Fair/Agreed Fare: Rs. ${targetFare} | Demanded Fare: Rs. ${demandedFare}`
    );
  }, [livePos, origin, dest, plateInput, lockedReceipt, vehicleRate, expectedKm, trackedKm, targetFare, demandedFare]);

  async function copyComplaint() {
    if (await copyText(complaintText)) {
      setCopiedComplaint(true);
      toast('Formal complaint report copied!', { tone: 'success' });
      setTimeout(() => setCopiedComplaint(false), 2000);
    }
  }

  const activeLangObj = DRIVER_LANGS.find((l) => l.code === driverLang) || DRIVER_LANGS[0];
  const bargainSentence = `${activeLangObj.greeting} ${activeLangObj.askPrefix} ${dest.name} ${activeLangObj.askMid} ${targetFare} ${activeLangObj.askSuffix} ${activeLangObj.noExtra}`;

  function stopSpeech() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  function speakToDriver() {
    if (speaking) {
      stopSpeech();
      return;
    }
    stopSpeech();
    setSpeaking(true);
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    const url = `${apiBase}/tts?text=${encodeURIComponent(bargainSentence)}&lang=${encodeURIComponent(activeLangObj.tts)}&rate=-10%25`;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => setSpeaking(false);
    audio.onerror = () => {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(bargainSentence);
        u.lang = activeLangObj.tts;
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(u);
      } else {
        setSpeaking(false);
      }
    };
    audio.play().catch(() => audio.onerror?.(new Event('error')));
  }

  function saveConfirmedPass(driverTappedOk: boolean) {
    const rec: LockedReceipt = {
      id: `LU-${Date.now().toString().slice(-6)}`,
      pickup: origin.name,
      dest: dest.name,
      destLat: dest.lat,
      destLon: dest.lon,
      vehicleType: vehicleRate.toUpperCase(),
      agreedFare: Math.max(10, Number(targetFare) || suggestedAutoFare),
      plate: plateInput.trim().toUpperCase(),
      lockedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      driverTappedOk,
    };
    setLockedReceipt(rec);
    try {
      localStorage.setItem(RECEIPT_KEY, JSON.stringify(rec));
    } catch {
      // ignore
    }
    toast(
      driverTappedOk
        ? `Driver confirmed Rs. ${rec.agreedFare} at ${rec.lockedAt}`
        : `Saved Rs. ${rec.agreedFare} ride pass`,
      { tone: 'success' },
    );
  }

  function clearReceipt() {
    setLockedReceipt(null);
    if (voiceProofUrl) {
      URL.revokeObjectURL(voiceProofUrl);
      setVoiceProofUrl(null);
    }
    try {
      localStorage.removeItem(RECEIPT_KEY);
    } catch {
      // ignore
    }
  }

  function stopVoiceRecording() {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }

  async function toggleVoiceProof() {
    if (recording) {
      stopVoiceRecording();
      return;
    }
    setRecordError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordError('Microphone recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (audioChunksRef.current.length > 0) {
          const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
          if (voiceProofUrl) URL.revokeObjectURL(voiceProofUrl);
          setVoiceProofUrl(URL.createObjectURL(blob));
          toast('10s voice proof saved privately on your phone (never uploaded).', { tone: 'success' });
        }
        setRecording(false);
      };

      mr.start();
      setRecording(true);
      setRecordSecs(0);
      let elapsed = 0;
      recordTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordSecs(elapsed);
        if (elapsed >= 10) stopVoiceRecording();
      }, 1000);
    } catch {
      setRecordError('Allow microphone permission to record a 10-second on-device confirmation clip.');
    }
  }

  function shareReceiptWhatsApp(rec: LockedReceipt) {
    const statusLine = rec.driverTappedOk ? 'Driver Tapped OK on Screen' : 'Saved Ride Record';
    const msg =
      `Locate U Ride Proof (${rec.id} - ${statusLine})\n` +
      `From: ${rec.pickup}\n` +
      `To: ${rec.dest} (${rec.destLat.toFixed(5)}, ${rec.destLon.toFixed(5)})\n` +
      `Vehicle: ${rec.vehicleType}${rec.plate ? ` (${rec.plate})` : ''}\n` +
      `Agreed Total Fare: Rs. ${rec.agreedFare} (Confirmed at ${rec.lockedAt})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  }

  const perPerson = Math.ceil((Math.max(10, splitTotal) || 0) / Math.max(1, riders));

  async function copySplitSummary() {
    const text =
      `Locate U Ride Split (${origin.name} -> ${dest.name})\n` +
      `Total Fare: Rs. ${splitTotal} | Travelers: ${riders}\n` +
      `Per Person Share: Rs. ${perPerson}`;
    if (await copyText(text)) {
      setCopiedSplit(true);
      toast('Group split summary copied', { tone: 'success' });
      setTimeout(() => setCopiedSplit(false), 1800);
    }
  }

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge tone="green">Locate U Exclusive</Badge>
            <Badge tone="neutral">Works Even Without Driver Cooperation</Badge>
          </div>
          <h2 className="text-xl font-extrabold tracking-[-0.03em]">
            Locate U Live Ride Co-Pilot
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Silent number-plate shield, live GPS detour meter, real crowd-sourced local fares, driver voice card, and instant overcharge reporting.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-[24px] sm:rounded-full border border-black/[0.09] bg-[#eef1f4] p-1 dark:border-white/[0.11] dark:bg-[#081014]">
          <button
            type="button"
            onClick={() => setMode('meter')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'meter'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" /> Plate Shield &amp; Meter
          </button>
          <button
            type="button"
            onClick={() => setMode('driver')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'driver'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" /> Driver Card &amp; Voice
          </button>
          <button
            type="button"
            onClick={() => setMode('crowd')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'crowd'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <IndianRupee className="h-3.5 w-3.5" /> What Locals Paid
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'split'
                ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                : 'text-muted hover:text-[#0b141a] dark:hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Split &amp; Chain
          </button>
        </div>
      </div>

      {/* UNIVERSAL INSTANT ESCAPE & OVERCHARGE REPORT BAR (FEATURES #3 & #4) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] px-4 py-3 dark:border-white/[0.1] dark:bg-[#111c22]">
        <div className="text-xs">
          <span className="font-bold">Driver refusing fair rate or acting pushy?</span>{' '}
          <span className="text-muted">You never need driver permission to stay safe.</span>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={onJumpToApps}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0b141a] px-3.5 text-[11px] font-semibold text-white hover:bg-[#16242e] dark:bg-white dark:text-[#081014]"
          >
            <Smartphone className="h-3.5 w-3.5" /> Switch to Fixed-Fare App
          </button>
          <button
            type="button"
            onClick={openNearestPrepaidStand}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.14] px-3 text-[11px] font-semibold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]"
          >
            <MapPin className="h-3.5 w-3.5" /> Prepaid Auto Stand
          </button>
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e5484d]/40 bg-[#e5484d]/10 px-3 text-[11px] font-bold text-[#d13438] hover:bg-[#e5484d] hover:text-white transition dark:text-[#ff7b7f]"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Overcharged? Report
          </button>
        </div>
      </div>

      {/* TAB 1: SILENT PLATE SHIELD (#1) + LIVE GPS METER & DETOUR WATCH */}
      {mode === 'meter' && (
        <div className="space-y-4">
          {/* Silent 1-Second Number Plate Shield */}
          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 space-y-3 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" /> Silent Number-Plate Shield (1-Second Deterrent)
                </h3>
                <p className="text-xs text-muted">
                  Snap or type the yellow plate before sitting inside and send it to family. Stops overcharging and detours without asking the driver anything.
                </p>
              </div>
              <Badge tone="neutral">Photo stays on your phone only</Badge>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
              <input
                type="text"
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value)}
                placeholder="Enter Auto / Cab Plate (e.g. AP 05 TU 1234)"
                className="h-10 flex-1 rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-bold uppercase outline-none dark:border-white/[0.14] dark:bg-[#081014]"
              />
              <input
                ref={plateFileRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePlatePhoto}
                className="hidden"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => plateFileRef.current?.click()}
                  icon={<Camera className="h-4 w-4" />}
                >
                  {platePhotoUrl ? 'Retake Plate Photo' : 'Snap Plate Photo'}
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={sharePlateAndTripWhatsApp}
                  icon={<Share2 className="h-4 w-4" />}
                >
                  Send Plate &amp; GPS to Family
                </Button>
              </div>
            </div>

            {platePhotoUrl && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-2.5">
                <img
                  src={platePhotoUrl}
                  alt="Captured vehicle number plate"
                  className="h-14 w-24 rounded-xl object-cover border border-black/10"
                />
                <div className="flex-1 text-xs">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">Plate Photo Captured Privately</div>
                  <div className="text-[11px] text-muted">Stored only in browser memory; cleared when you leave or delete.</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(platePhotoUrl);
                    setPlatePhotoUrl(null);
                  }}
                  className="rounded-full p-2 text-muted hover:text-red-500"
                  aria-label="Delete plate photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Live GPS Meter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted mr-1">Vehicle Meter:</span>
              {(['auto', 'bike', 'cab'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVehicleRate(v)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                    vehicleRate === v
                      ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                      : 'border border-black/[0.12] text-muted dark:border-white/[0.14]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {!watching ? (
                <Button variant="primary" size="md" onClick={startWatch} icon={<Play className="h-4 w-4" />}>
                  Start Live Ride Watch
                </Button>
              ) : (
                <Button variant="danger" size="md" onClick={stopWatch} icon={<Square className="h-4 w-4" />}>
                  Stop Ride Watch
                </Button>
              )}
              <a
                href="tel:112"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e5484d]/40 bg-[#e5484d]/10 px-4 text-xs font-bold text-[#d13438] hover:bg-[#e5484d] hover:text-white transition dark:text-[#ff7b7f]"
              >
                <PhoneCall className="h-3.5 w-3.5" /> SOS 112
              </a>
            </div>
          </div>

          {detourAlert && (
            <div className="flex items-start justify-between gap-3 rounded-[22px] border border-red-500/40 bg-red-500/10 p-4 text-xs font-semibold text-red-700 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{detourAlert}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(true)}
                className="shrink-0 rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold text-white"
              >
                Open Report Card
              </button>
            </div>
          )}

          {watchError && (
            <div className="rounded-[22px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
              {watchError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">GPS Distance Covered</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">{trackedKm.toFixed(2)} km</div>
              <div className="mt-0.5 text-[11px] text-muted">Expected: ~{expectedKm} km</div>
            </div>
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Live Fair Meter</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">Rs. {liveMeterFare}</div>
              <div className="mt-0.5 text-[11px] text-muted">
                {watching ? `Running (${mins}m ${secs}s)` : 'Press Start when ride begins'}
              </div>
            </div>
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Remaining to Drop</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">{remainingKm} km</div>
              <div className="mt-0.5 text-[11px] text-muted truncate">{dest.name}</div>
            </div>
            <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Route Status</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-sm font-bold">
                {detourAlert ? (
                  <span className="text-red-500 flex items-center gap-1"><AlertTriangle className="h-4 w-4" /> Detour Detected</span>
                ) : watching ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1"><ShieldCheck className="h-4 w-4" /> On Safe Route</span>
                ) : (
                  <span className="text-muted">Ready to Guard</span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-muted">Alerts if route stretches over 28%</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DRIVER CARD, VOICE BARGAIN & 10s VOICE PROOF */}
      {mode === 'driver' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div>
              <h3 className="text-sm font-bold">1. Show Driver Card &amp; Speak Price</h3>
              <p className="mt-0.5 text-xs text-muted">
                Play polite local speech or open the big screen so the driver can read your drop point and tap OK.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DRIVER_LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setDriverLang(l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    driverLang === l.code
                      ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                      : 'border border-black/[0.12] text-muted dark:border-white/[0.14]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-black/[0.08] bg-[#f8f9fa] p-3.5 text-xs leading-relaxed dark:border-white/[0.1] dark:bg-[#081014]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted mb-1">Spoken to Driver ({activeLangObj.label})</div>
              <div className="font-semibold text-sm">{bargainSentence}</div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="md" onClick={() => setShowDriverCard(true)} icon={<Maximize2 className="h-4 w-4" />}>
                Show Driver &amp; Tap OK
              </Button>
              <Button variant="secondary" size="md" onClick={speakToDriver} icon={speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}>
                {speaking ? 'Stop Audio' : `Speak (${activeLangObj.label})`}
              </Button>
            </div>
          </div>

          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Lock className="h-4 w-4" /> 2. Real Driver Proof (Optional)
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Let the driver tap OK on the big card OR record a 10-second on-device voice confirmation. If a driver refuses, use the Plate Shield or switch to a fixed-fare app above.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Agreed Fare (Rs.)</label>
                <input
                  type="number"
                  min={10}
                  max={25000}
                  value={targetFare}
                  onChange={(e) => setTargetFare(Number(e.target.value))}
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-sm font-bold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Auto / Cab Plate (Optional)</label>
                <input
                  type="text"
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value)}
                  placeholder="e.g. AP 05 TU 1234"
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold uppercase outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant={recording ? 'danger' : 'primary'}
                size="md"
                onClick={toggleVoiceProof}
                icon={recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              >
                {recording ? `Stop (${10 - recordSecs}s left)` : 'Record 10s Voice Proof'}
              </Button>
              {lockedReceipt && (
                <Button variant="secondary" size="md" onClick={() => shareReceiptWhatsApp(lockedReceipt)} icon={<Share2 className="h-4 w-4" />}>
                  Share to Family
                </Button>
              )}
            </div>

            {recordError && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{recordError}</p>}

            {voiceProofUrl && (
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <span>On-Device Voice Proof (Private, Never Uploaded)</span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(voiceProofUrl);
                      setVoiceProofUrl(null);
                    }}
                    className="text-[11px] underline text-muted"
                  >
                    Delete Clip
                  </button>
                </div>
                <audio controls src={voiceProofUrl} className="h-9 w-full" />
              </div>
            )}

            {lockedReceipt && (
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {lockedReceipt.driverTappedOk ? `Driver Tapped OK #${lockedReceipt.id}` : `Saved Pass #${lockedReceipt.id}`}
                  </span>
                  <button type="button" onClick={clearReceipt} className="text-[11px] underline text-muted">
                    Clear
                  </button>
                </div>
                <div className="font-semibold">
                  Rs. {lockedReceipt.agreedFare} total ({lockedReceipt.vehicleType}
                  {lockedReceipt.plate ? ` - ${lockedReceipt.plate}` : ''}) at {lockedReceipt.lockedAt}
                </div>
                <div className="text-[11px] text-muted truncate">
                  {lockedReceipt.pickup} -&gt; {lockedReceipt.dest}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: WHAT LOCALS ACTUALLY PAID (FEATURE #5 - NEON POSTGRESQL) */}
      {mode === 'crowd' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Real Local Benchmark */}
          <div className="lg:col-span-7 rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Real Street Fare Benchmark (Crowd-Verified)</h3>
                <p className="text-xs text-muted">
                  See what locals and travelers actually paid for ~{expectedKm} km before negotiating.
                </p>
              </div>
              <div className="flex gap-1">
                {(['auto', 'bike', 'cab'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setCrowdVehicle(v)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      crowdVehicle === v
                        ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                        : 'border border-black/[0.12] text-muted dark:border-white/[0.14]'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={crowdSearch}
                onChange={(e) => setCrowdSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchCrowdFares(crowdSearch, crowdVehicle)}
                placeholder="Area, landmark, town, city, or state (e.g. Bhanugudi, Kakinada or D Mart)..."
                className="h-10 flex-1 rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
              />
              <Button variant="primary" size="md" loading={crowdLoading} onClick={() => fetchCrowdFares(crowdSearch, crowdVehicle)}>
                Check Area
              </Button>
            </div>

            {crowdData && (
              <div className="space-y-3">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="rounded-2xl border border-black/[0.08] bg-[#f8f9fa] p-3.5 dark:border-white/[0.1] dark:bg-[#081014]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Fair Street Range</div>
                    <div className="mt-1 text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                      Rs. {crowdData.fair_min_inr} - {crowdData.fair_max_inr}
                    </div>
                    <div className="text-[11px] text-muted">for ~{crowdData.distance_km} km ({crowdData.vehicle_type})</div>
                  </div>
                  <div className="rounded-2xl border border-black/[0.08] bg-[#f8f9fa] p-3.5 dark:border-white/[0.1] dark:bg-[#081014]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Median Rate</div>
                    <div className="mt-1 text-xl font-extrabold">Rs. {crowdData.median_per_km}/km</div>
                    <div className="text-[11px] text-muted truncate">{crowdData.matched_label || crowdData.display_label || crowdData.city}</div>
                  </div>
                  <div className="rounded-2xl border border-black/[0.08] bg-[#f8f9fa] p-3.5 dark:border-white/[0.1] dark:bg-[#081014]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Data Source</div>
                    <div className="mt-1 text-sm font-bold">
                      {crowdData.sample_count > 0 ? `${crowdData.sample_count} Real Logs` : 'Standard Baseline'}
                    </div>
                    <div className="text-[11px] text-muted">
                      {crowdData.scope === 'area'
                        ? `Area match: ${crowdData.matched_label}`
                        : crowdData.scope === 'city'
                        ? `City/Town: ${crowdData.matched_label}`
                        : crowdData.scope === 'state'
                        ? `State: ${crowdData.matched_label}`
                        : crowdData.sample_count > 0
                        ? 'All-India Crowd Avg'
                        : 'Be the first to log!'}
                    </div>
                  </div>
                </div>

                {crowdData.recent.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Recent Verified Rider Logs</div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 scroll-thin">
                      {crowdData.recent.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-black/[0.08] bg-[#f8f9fa] px-3.5 py-2 text-xs dark:border-white/[0.1] dark:bg-[#081014]"
                        >
                          <div className="min-w-0">
                            <span className="font-bold">Rs. {r.paid_inr}</span>
                            <span className="text-muted"> for {r.distance_km} km ({r.vehicle_type}) - {r.location_label || r.city}</span>
                            {r.route_hint && <div className="text-[11px] text-muted truncate">{r.route_hint}</div>}
                          </div>
                          <span className="shrink-0 rounded-full border border-black/[0.1] px-2.5 py-0.5 text-[11px] font-semibold dark:border-white/[0.12]">
                            Rs. {r.per_km}/km
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: 1-Tap Log What I Paid */}
          <form
            onSubmit={submitLocalFare}
            className="lg:col-span-5 rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-3.5 dark:border-white/[0.1] dark:bg-[#111c22]"
          >
            <div>
              <h3 className="text-sm font-bold">Log What You Paid (Help Next Traveler)</h3>
              <p className="mt-0.5 text-xs text-muted">
                Finished a street auto or cab ride? Share the true fare in 5 seconds - saved anonymously to Locate U's live India fare index.
              </p>
            </div>

                        <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted">Area / Locality / Landmark</label>
              <input
                type="text"
                value={crowdArea}
                onChange={(e) => setCrowdArea(e.target.value)}
                placeholder="e.g. Bhanugudi, DMart, SRMT Mall, Madhapur"
                className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">City / Town</label>
                <input
                  type="text"
                  value={crowdCity}
                  onChange={(e) => setCrowdCity(e.target.value)}
                  placeholder="e.g. Kakinada, Vijayawada"
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">State (Optional)</label>
                <input
                  type="text"
                  value={crowdState}
                  onChange={(e) => setCrowdState(e.target.value)}
                  placeholder="e.g. Andhra Pradesh"
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-semibold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
            </div>

<div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Actual Paid (Rs.)</label>
                <input
                  type="number"
                  min={10}
                  max={15000}
                  required
                  value={logPaidInr}
                  onChange={(e) => setLogPaidInr(Number(e.target.value))}
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-sm font-bold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Distance (km)</label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  min={0.1}
                  max={150}
                  required
                  value={logDistKm}
                  onChange={(e) => setLogDistKm(Number(e.target.value))}
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-sm font-bold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted">Route Hint (Optional)</label>
              <input
                type="text"
                value={logRouteHint}
                onChange={(e) => setLogRouteHint(e.target.value)}
                placeholder={`e.g. ${origin.name.split(',')[0]} to ${dest.name.split(',')[0]}`}
                className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-xs font-medium outline-none dark:border-white/[0.14] dark:bg-[#081014]"
              />
            </div>

            <Button type="submit" variant="primary" size="md" loading={loggingFare} className="w-full">
              Submit True Local Fare
            </Button>
          </form>
        </div>
      )}

      {/* TAB 4: GROUP SPLIT & MULTI-MODAL CHAIN */}
      {mode === 'split' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <h3 className="text-sm font-bold">Instant Group Ride Split</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Total Ride Fare (Rs.)</label>
                <input
                  type="number"
                  min={10}
                  value={splitTotal}
                  onChange={(e) => setSplitTotal(Number(e.target.value))}
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f8f9fa] px-4 text-sm font-bold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Passengers ({riders})</label>
                <div className="flex gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRiders(n)}
                      className={`h-10 flex-1 rounded-full text-xs font-bold transition ${
                        riders === n
                          ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                          : 'border border-black/[0.12] text-muted dark:border-white/[0.14]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-black/[0.08] bg-[#f8f9fa] px-4 py-3 dark:border-white/[0.1] dark:bg-[#081014]">
              <div>
                <div className="text-[11px] text-muted">Each Person Pays</div>
                <div className="text-2xl font-extrabold">Rs. {perPerson}</div>
              </div>
              <Button variant="primary" size="sm" onClick={copySplitSummary} icon={copiedSplit ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}>
                {copiedSplit ? 'Copied' : 'Copy Split'}
              </Button>
            </div>
          </div>

          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-3 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Compass className="h-4 w-4" /> Smart Door-to-Door Chain
              </h3>
              <Badge tone={expectedKm > 40 ? 'amber' : 'green'}>
                {expectedKm > 40 ? 'Intercity Trip' : 'Local City Trip'}
              </Badge>
            </div>
            <p className="text-xs text-muted">
              {expectedKm > 40
                ? `Your trip is ~${expectedKm} km. Combine a local auto/bike to the nearest station or airport with intercity transit to save 50-70% vs a direct cab:`
                : `Your trip is ~${expectedKm} km. Direct Bike Taxi, Auto, or Metro is fastest and most affordable:`}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="secondary" onClick={() => onJumpTab('trains')}>IRCTC Trains</Button>
              <Button size="sm" variant="secondary" onClick={() => onJumpTab('buses')}>State Buses</Button>
              <Button size="sm" variant="secondary" onClick={() => onJumpTab('metro')}>City Metros</Button>
              <Button size="sm" variant="secondary" onClick={() => onJumpTab('flights')}>Flights</Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: FULL-SCREEN DRIVER HANDSHAKE CARD */}
      {showDriverCard && (
        <div
          className="fixed inset-0 z-[2200] flex items-center justify-center bg-[#081014] p-5 text-white"
          onClick={() => setShowDriverCard(false)}
        >
          <div
            className="w-full max-w-xl rounded-[32px] border border-white/15 bg-[#0e171c] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-white/15 px-3.5 py-1 text-xs font-semibold text-[#8b9ca6]">
                Locate U Driver Handshake ({activeLangObj.label})
              </span>
              <button
                type="button"
                onClick={() => setShowDriverCard(false)}
                className="rounded-full border border-white/15 p-2 text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-widest text-[#8b9ca6]">Drop Destination</div>
              <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
                {dest.name}
              </div>
              <div className="font-mono text-xs text-[#8b9ca6]">
                GPS: {dest.lat.toFixed(5)} N, {dest.lon.toFixed(5)} E (~{expectedKm} km)
              </div>
            </div>

            <div className="rounded-[24px] border border-white/15 bg-[#081014] p-5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-widest text-[#8b9ca6]">Total Agreed Fare</div>
              <div className="text-4xl font-extrabold text-emerald-400">Rs. {targetFare}</div>
              <div className="text-base font-medium text-white pt-1 leading-relaxed">{bargainSentence}</div>
            </div>

            {lockedReceipt?.driverTappedOk && lockedReceipt.dest === dest.name && lockedReceipt.agreedFare === targetFare ? (
              <div className="flex items-center justify-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-500/20 py-3.5 px-5 text-sm font-extrabold text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                Driver Confirmed Rs. {lockedReceipt.agreedFare} at {lockedReceipt.lockedAt}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => saveConfirmedPass(true)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-emerald-500 text-base font-extrabold text-[#081014] transition hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-5 w-5" />
                {activeLangObj.okBtn} - Rs. {targetFare}
              </button>
            )}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={speakToDriver}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-white text-xs font-bold text-[#081014]"
              >
                <Volume2 className="h-4 w-4" />
                {speaking ? 'Stop Voice' : `Play Voice (${activeLangObj.label})`}
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lon}&travelmode=driving`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/20 px-5 text-xs font-semibold text-white"
              >
                <Navigation className="h-4 w-4" /> Route Map
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: FEATURE #4 - LOCATE U KAVACH TRAFFIC POLICE & OVERCHARGE REPORT CARD */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-[2250] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowReportModal(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[30px] border border-black/[0.12] bg-[#f8f9fa] p-6 space-y-4 dark:border-white/[0.14] dark:bg-[#0e171c]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Badge tone="red">Locate U Kavach Escalation</Badge>
                <h3 className="mt-1.5 text-lg font-extrabold tracking-tight">
                  Traffic Police &amp; Overcharging Report Card
                </h3>
                <p className="text-xs text-muted">
                  Calmly log the vehicle plate and GPS evidence below. Official Indian helplines are 1 tap away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="rounded-full border border-black/[0.12] p-2 text-muted hover:text-[#0b141a] dark:border-white/[0.14] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Vehicle Number Plate</label>
                <input
                  type="text"
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value)}
                  placeholder="e.g. AP 05 TU 1234"
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f1f3f6] px-4 text-xs font-bold uppercase outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">Driver Demanded (Rs.)</label>
                <input
                  type="number"
                  min={10}
                  value={demandedFare}
                  onChange={(e) => setDemandedFare(Number(e.target.value))}
                  className="h-10 w-full rounded-full border border-black/[0.12] bg-[#f1f3f6] px-4 text-sm font-bold outline-none dark:border-white/[0.14] dark:bg-[#081014]"
                />
              </div>
            </div>

            <pre className="whitespace-pre-wrap rounded-2xl border border-black/[0.08] bg-[#f1f3f6] p-3.5 font-mono text-[11px] leading-relaxed dark:border-white/[0.1] dark:bg-[#081014]">
              {complaintText}
            </pre>

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="md" onClick={copyComplaint} icon={copiedComplaint ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}>
                {copiedComplaint ? 'Report Copied' : 'Copy Formal Report'}
              </Button>
              <Button variant="secondary" size="md" onClick={openNearestPoliceStation} icon={<MapPin className="h-4 w-4" />}>
                Nearest Police Station
              </Button>
            </div>

            <div className="space-y-2 border-t border-black/[0.08] pt-3.5 dark:border-white/[0.1]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Official India Helplines (Tap to Call)</div>
              <div className="grid grid-cols-2 gap-2">
                <a href="tel:112" className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#e5484d] text-xs font-bold text-white hover:bg-[#d13438]">
                  <PhoneCall className="h-3.5 w-3.5" /> 112 - Emergency Police
                </a>
                <a href="tel:1095" className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-black/[0.14] text-xs font-bold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]">
                  <PhoneCall className="h-3.5 w-3.5" /> 1095 - Traffic Police
                </a>
                <a href="tel:1073" className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-black/[0.14] text-xs font-bold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]">
                  <PhoneCall className="h-3.5 w-3.5" /> 1073 - Road Helpline
                </a>
                <a href="tel:1363" className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-black/[0.14] text-xs font-bold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]">
                  <PhoneCall className="h-3.5 w-3.5" /> 1363 - Tourist Helpline
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
