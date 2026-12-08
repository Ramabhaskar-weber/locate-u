import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Gauge,
  Lock,
  Maximize2,
  Mic,
  Navigation,
  PhoneCall,
  Play,
  Share2,
  ShieldCheck,
  Square,
  Users,
  Volume2,
  X,
  Compass,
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
  onJumpTab: (tab: 'flights' | 'trains' | 'buses' | 'metro') => void;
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
  onJumpTab,
}: Props) {
  const [mode, setMode] = useState<'meter' | 'driver' | 'split'>('meter');

  // --- TAB 1: Live GPS Meter & Detour Watch ---
  const [watching, setWatching] = useState(false);
  const [trackedKm, setTrackedKm] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [vehicleRate, setVehicleRate] = useState<'auto' | 'bike' | 'cab'>('auto');
  const [livePos, setLivePos] = useState<{ lat: number; lon: number } | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [detourAlert, setDetourAlert] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPosRef = useRef<{ lat: number; lon: number } | null>(null);
  const minDistToDestRef = useRef<number>(expectedKm);

  // --- TAB 2: Driver Handshake, Voice Bargain & On-Device Proof ---
  const [driverLang, setDriverLang] = useState<DriverLang>('te');
  const [targetFare, setTargetFare] = useState<number>(suggestedAutoFare);
  const [plateInput, setPlateInput] = useState('');
  const [showDriverCard, setShowDriverCard] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [lockedReceipt, setLockedReceipt] = useState<LockedReceipt | null>(() => loadReceipt());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // --- On-Device 10s Voice Confirmation Clip (Never Uploaded) ---
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [voiceProofUrl, setVoiceProofUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // --- TAB 3: Group Split & Multi-Modal Chain ---
  const [riders, setRiders] = useState(3);
  const [splitTotal, setSplitTotal] = useState<number>(suggestedAutoFare);
  const [copiedSplit, setCopiedSplit] = useState(false);

  useEffect(() => {
    setTargetFare(vehicleRate === 'cab' ? suggestedCabFare : suggestedAutoFare);
    setSplitTotal(vehicleRate === 'cab' ? suggestedCabFare : suggestedAutoFare);
  }, [suggestedAutoFare, suggestedCabFare, vehicleRate]);

  // Auto-clear stale receipt when destination changes so old fares never confuse the user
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
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (voiceProofUrl) {
        URL.revokeObjectURL(voiceProofUrl);
      }
    };
  }, [voiceProofUrl]);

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

  function shareLiveTripWhatsApp() {
    const pos = livePos || origin;
    const plateStr = lockedReceipt?.plate ? ` | Vehicle: ${lockedReceipt.plate}` : '';
    const fareStr = lockedReceipt?.agreedFare ? ` | Confirmed Fare: Rs. ${lockedReceipt.agreedFare}` : '';
    const msg =
      `Locate U Live Ride Watch\n` +
      `Destination: ${dest.name}\n` +
      `Tracked: ${trackedKm.toFixed(2)} km / Est. ${expectedKm} km${plateStr}${fareStr}\n` +
      `Live GPS: https://www.google.com/maps?q=${pos.lat.toFixed(6)},${pos.lon.toFixed(6)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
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
      // ignore storage quota errors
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
        if (elapsed >= 10) {
          stopVoiceRecording();
        }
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
            <Badge tone="neutral">Works for Street Autos, Cabs &amp; App Rides</Badge>
          </div>
          <h2 className="text-xl font-extrabold tracking-[-0.03em]">
            Locate U Live Ride Co-Pilot
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            Real-time GPS meter &amp; detour detector for unmetered autos, plus a 3-second Driver Tap-OK &amp; 10s Voice Proof pass.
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
            <Gauge className="h-3.5 w-3.5" /> Live Meter &amp; Detour Watch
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
            <Volume2 className="h-3.5 w-3.5" /> Driver Proof &amp; Voice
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
            <Users className="h-3.5 w-3.5" /> Split &amp; Trip Chain
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE GPS METER & DETOUR WATCH */}
      {mode === 'meter' && (
        <div className="space-y-4">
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
              <Button variant="secondary" size="md" onClick={shareLiveTripWhatsApp} icon={<Share2 className="h-4 w-4" />}>
                Share Live Trip
              </Button>
              <a
                href="tel:112"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e5484d]/40 bg-[#e5484d]/10 px-4 text-xs font-bold text-[#d13438] hover:bg-[#e5484d] hover:text-white transition dark:text-[#ff7b7f]"
              >
                <PhoneCall className="h-3.5 w-3.5" /> SOS 112
              </a>
            </div>
          </div>

          {detourAlert && (
            <div className="flex items-start gap-2.5 rounded-[22px] border border-red-500/40 bg-red-500/10 p-4 text-xs font-semibold text-red-700 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{detourAlert}</span>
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

      {/* TAB 2: DRIVER PROOF HANDSHAKE & 10s ON-DEVICE VOICE CLIP */}
      {mode === 'driver' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left: Voice Bargain & Full-Screen Driver Handshake Card */}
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
              <Button
                variant="primary"
                size="md"
                onClick={() => setShowDriverCard(true)}
                icon={<Maximize2 className="h-4 w-4" />}
              >
                Show Driver &amp; Tap OK
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={speakToDriver}
                icon={speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              >
                {speaking ? 'Stop Audio' : `Speak (${activeLangObj.label})`}
              </Button>
            </div>
          </div>

          {/* Right: Simple 3-Second Proof (Driver Tap OK + 10s Private Voice Proof) */}
          <div className="rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-5 space-y-4 dark:border-white/[0.1] dark:bg-[#111c22]">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Lock className="h-4 w-4" /> 2. Real Driver Proof (3 Seconds)
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Step 1: Set fare. Step 2: Let driver tap OK on the big card OR record a 10-second on-device voice confirmation.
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

            {recordError && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{recordError}</p>
            )}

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

      {/* TAB 3: GROUP SPLIT & MULTI-MODAL DOOR-TO-DOOR CHAIN */}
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

      {/* GIANT GLARE-FREE FULL-SCREEN SHOW DRIVER & TAP-OK HANDSHAKE MODAL */}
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
    </Card>
  );
}
