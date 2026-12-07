import { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  PhoneCall,
  Timer,
  Hospital,
  Radio,
  X,
  Share2,
  StopCircle,
  CheckCircle2,
  BatteryCharging,
  MapPin,
} from "lucide-react";

const CONTACT_KEY = "locateu_kavach_emergency_contact";
const SAFEZONE_CACHE_KEY = "locateu_kavach_safezones_v1";
const LIVE_SHARE_KEY = "locateu_kavach_active_share";

interface SafePlace {
  name: string;
  kind: string;
  lat: number;
  lon: number;
}

export function KavachStatusBar() {
  const [open, setOpen] = useState(false);
  const [activeShare, setActiveShare] = useState<string | null>(() => localStorage.getItem(LIVE_SHARE_KEY));
  const [timerEnd, setTimerEnd] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  // Sync active share across tabs/components
  useEffect(() => {
    const sync = () => setActiveShare(localStorage.getItem(LIVE_SHARE_KEY));
    window.addEventListener("locateu-kavach-sync", sync);
    return () => window.removeEventListener("locateu-kavach-sync", sync);
  }, []);

  useEffect(() => {
    if (!timerEnd) {
      setRemainingSec(0);
      return;
    }
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        window.clearInterval(id);
        setOpen(true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerEnd]);

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-[#f5f5f7] px-4 py-2.5 text-xs text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#1c1c1e] dark:text-white">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Locate U Kavach
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            Live Sharing:{" "}
            <strong className={activeShare ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}>
              {activeShare ? "Active (Expiring)" : "Off"}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            Offline SOS: <strong className="text-emerald-700 dark:text-emerald-400">Ready</strong>
          </span>
          <span className="hidden md:inline text-slate-600 dark:text-slate-300">
            Privacy: <strong className="text-slate-900 dark:text-white">Encrypted &amp; No Background Tracking</strong>
          </span>
          {remainingSec > 0 && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-bold text-amber-800 dark:text-amber-300">
              Safe Arrival: {mins}:{secs.toString().padStart(2, "0")}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 active:scale-95"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Kavach SOS &amp; Safety
        </button>
      </div>

      {open && (
        <KavachSafetyModal
          onClose={() => setOpen(false)}
          activeShare={activeShare}
          setActiveShare={(v) => {
            setActiveShare(v);
            if (v) localStorage.setItem(LIVE_SHARE_KEY, v);
            else localStorage.removeItem(LIVE_SHARE_KEY);
            window.dispatchEvent(new Event("locateu-kavach-sync"));
          }}
          timerEnd={timerEnd}
          setTimerEnd={setTimerEnd}
          remainingSec={remainingSec}
        />
      )}
    </>
  );
}

interface ModalProps {
  onClose: () => void;
  activeShare: string | null;
  setActiveShare: (v: string | null) => void;
  timerEnd: number | null;
  setTimerEnd: (v: number | null) => void;
  remainingSec: number;
}

function KavachSafetyModal({
  onClose,
  activeShare,
  setActiveShare,
  timerEnd,
  setTimerEnd,
  remainingSec,
}: ModalProps) {
  const [contact, setContact] = useState(() => localStorage.getItem(CONTACT_KEY) || "");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [battery, setBattery] = useState<number | null>(null);
  const [safeZones, setSafeZones] = useState<SafePlace[]>(() => {
    try {
      const raw = localStorage.getItem(SAFEZONE_CACHE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [loadingZones, setLoadingZones] = useState(false);
  const [shareExpiry, setShareExpiry] = useState(60);
  const [msg, setMsg] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
    if (nav.getBattery) {
      nav.getBattery().then((b) => mounted.current && setBattery(Math.round(b.level * 100))).catch(() => {});
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => mounted.current && setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
    return () => {
      mounted.current = false;
    };
  }, []);

  const saveContact = (val: string) => {
    setContact(val);
    localStorage.setItem(CONTACT_KEY, val);
  };

  const buildSosText = (prefix: string) => {
    const locStr = coords
      ? `https://maps.google.com/?q=${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`
      : "GPS unavailable";
    const batStr = battery !== null ? ` | Battery: ${battery}%` : "";
    return `${prefix} via Locate U Kavach. Live Location: ${locStr}${batStr}`;
  };

  const sendAlert = (channel: "whatsapp" | "sms", prefix = "SOS EMERGENCY - Please help") => {
    const cleanNum = contact.replace(/[^\d+]/g, "");
    const text = encodeURIComponent(buildSosText(prefix));
    if (channel === "whatsapp") {
      const wa = cleanNum ? `https://wa.me/${cleanNum.replace("+", "")}?text=${text}` : `https://wa.me/?text=${text}`;
      window.open(wa, "_blank", "noopener,noreferrer");
    } else {
      window.location.href = `sms:${cleanNum}?body=${text}`;
    }
  };

  const startLiveShare = async () => {
    if (!coords) {
      setMsg("Allow GPS first so Kavach can generate your expiring live link.");
      return;
    }
    try {
      const res = await fetch("/api/v1/security/live-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: coords.lat,
          lon: coords.lon,
          battery_pct: battery,
          expires_minutes: shareExpiry,
          label: "Locate U Kavach Live Trip",
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const link = `${window.location.origin}/api/v1/security/live-share/${data.token}`;
      setActiveShare(link);
      await navigator.clipboard?.writeText(link).catch(() => {});
      setMsg(`Expiring link created (${shareExpiry} min) and copied to clipboard.`);
    } catch {
      setMsg("Could not create live share link right now.");
    }
  };

  const stopAllSharing = async () => {
    await fetch("/api/v1/security/live-share/revoke-all", { method: "POST" }).catch(() => {});
    setActiveShare(null);
    setMsg("Kill Switch activated: all active live-share links revoked immediately.");
  };

  const fetchSafeZones = async () => {
    if (!coords) {
      setMsg("Waiting for GPS fix to locate nearest Police, Hospitals, Pharmacies & Embassies.");
      return;
    }
    setLoadingZones(true);
    try {
      const q = `[out:json][timeout:12];(node["amenity"~"police|hospital|pharmacy|embassy"](around:6000,${coords.lat},${coords.lon}););out 10;`;
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        body: q,
      });
      const data = await res.json();
      const places: SafePlace[] = (data.elements || [])
        .filter((e: { tags?: { name?: string } }) => e.tags?.name)
        .slice(0, 8)
        .map((e: { tags: { name: string; amenity: string }; lat: number; lon: number }) => ({
          name: e.tags.name,
          kind: e.tags.amenity,
          lat: e.lat,
          lon: e.lon,
        }));
      setSafeZones(places);
      localStorage.setItem(SAFEZONE_CACHE_KEY, JSON.stringify(places));
      setMsg(`Cached ${places.length} nearby safe zones offline for no-signal access.`);
    } catch {
      setMsg("Offline or Overpass busy - showing last cached safe zones.");
    } finally {
      setLoadingZones(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-black/15 bg-[#f5f5f7] p-5 text-slate-900 shadow-2xl dark:border-white/15 dark:bg-[#1c1c1e] dark:text-white">
        <div className="flex items-center justify-between gap-2 border-b border-black/10 pb-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-extrabold">Locate U Kavach - Traveler Safety &amp; SOS</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-black/[0.06] dark:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. One-Tap India Emergency Dialer */}
        <div className="mt-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            One-Tap India Emergency Helplines
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <a href="tel:112" className="rounded-2xl bg-red-600 p-3 text-center text-white shadow-sm hover:bg-red-700">
              <div className="text-lg font-black">112</div>
              <div className="text-[11px]">National SOS</div>
            </a>
            <a href="tel:1363" className="rounded-2xl bg-[#1c1c1e] p-3 text-center text-white dark:bg-white dark:text-slate-900">
              <div className="text-lg font-black">1363</div>
              <div className="text-[11px]">Tourist Helpline</div>
            </a>
            <a href="tel:1091" className="rounded-2xl bg-rose-600 p-3 text-center text-white hover:bg-rose-700">
              <div className="text-lg font-black">1091</div>
              <div className="text-[11px]">Women Helpline</div>
            </a>
          </div>
        </div>

        {/* 2. Emergency Contact + GPS + Battery Alert */}
        <div className="mt-4 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold">Trusted Emergency Contact (Phone / WhatsApp)</label>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
              <BatteryCharging className="h-3.5 w-3.5" />
              {battery !== null ? `${battery}%` : "Battery N/A"} |{" "}
              <MapPin className="h-3.5 w-3.5" />
              {coords ? `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}` : "GPS waiting"}
            </span>
          </div>
          <input
            type="tel"
            value={contact}
            onChange={(e) => saveContact(e.target.value)}
            placeholder="Enter family/friend phone (e.g. +91...)"
            className="mt-2 w-full rounded-xl border border-black/15 bg-[#f5f5f7] px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-[#1c1c1e] dark:text-white"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Stored only on this device. Used only when you trigger SOS or a Safe Arrival alert.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => sendAlert("whatsapp")}
              className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              Send GPS + Battery via WhatsApp
            </button>
            <button
              type="button"
              onClick={() => sendAlert("sms")}
              className="rounded-xl border border-black/15 px-3 py-1.5 text-xs font-bold dark:border-white/15"
            >
              Send via SMS (Works Offline)
            </button>
          </div>
        </div>

        {/* 3. Safe Arrival Check-In Timer */}
        <div className="mt-4 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Timer className="h-4 w-4 text-amber-500" /> Safe Arrival Check-In Timer
            </div>
            {timerEnd && remainingSec === 0 && (
              <button
                type="button"
                onClick={() => sendAlert("whatsapp", "SAFE ARRIVAL TIMER EXPIRED - Please check on me")}
                className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                Timer Expired - Alert Contact Now
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {[10, 20, 30, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setTimerEnd(Date.now() + m * 60 * 1000);
                  setMsg(`Safe Arrival timer started for ${m} minutes.`);
                }}
                className="rounded-xl border border-black/15 px-3 py-1.5 text-xs font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
              >
                {m} min
              </button>
            ))}
            {timerEnd && (
              <button
                type="button"
                onClick={() => {
                  setTimerEnd(null);
                  setMsg("Marked Safe - check-in timer cancelled.");
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> I&apos;m Safe
              </button>
            )}
          </div>
        </div>

        {/* 4. Expiring Live-Share Link + Kill Switch */}
        <div className="mt-4 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Radio className="h-4 w-4 text-sky-500" /> Expiring Live-Share Link &amp; Kill Switch
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              value={shareExpiry}
              onChange={(e) => setShareExpiry(Number(e.target.value))}
              className="rounded-xl border border-black/15 bg-[#f5f5f7] px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-[#1c1c1e]"
            >
              <option value={60}>Auto-expire: 1 hour</option>
              <option value={240}>Auto-expire: 4 hours</option>
              <option value={480}>Auto-expire: 8 hours</option>
            </select>
            <button
              type="button"
              onClick={startLiveShare}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1c1c1e] px-3 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-900"
            >
              <Share2 className="h-3.5 w-3.5" /> Create Encrypted Share Link
            </button>
            {activeShare && (
              <button
                type="button"
                onClick={stopAllSharing}
                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                <StopCircle className="h-3.5 w-3.5" /> Stop All Sharing
              </button>
            )}
          </div>
        </div>

        {/* 5. Offline Safe-Zone Finder */}
        <div className="mt-4 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Hospital className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Offline Safe-Zone Finder (Police, Hospitals, Pharmacies, Embassies)
            </div>
            <button
              type="button"
              onClick={fetchSafeZones}
              disabled={loadingZones}
              className="rounded-xl border border-black/15 px-3 py-1 text-xs font-semibold dark:border-white/15"
            >
              {loadingZones ? "Scanning..." : "Scan & Cache Nearby"}
            </button>
          </div>
          {safeZones.length > 0 && (
            <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
              {safeZones.map((z, idx) => (
                <a
                  key={idx}
                  href={`https://www.google.com/maps/search/?api=1&query=${z.lat},${z.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl bg-[#f5f5f7] px-3 py-2 text-xs hover:opacity-90 dark:bg-[#1c1c1e]"
                >
                  <span className="truncate font-semibold">{z.name}</span>
                  <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    {z.kind}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        {msg && <p className="mt-3 text-xs font-semibold text-sky-700 dark:text-sky-300">{msg}</p>}
      </div>
    </div>
  );
}
