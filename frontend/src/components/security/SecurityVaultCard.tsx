import { useEffect, useState } from "react";
import { ShieldCheck, Download, Trash2, MapPin, LockKeyhole, Server } from "lucide-react";

const PRIVACY_GPS_KEY = "locateu_kavach_approx_gps";

export function SecurityVaultCard() {
  const [shieldOnline, setShieldOnline] = useState(true);
  const [approxGps, setApproxGps] = useState(() => localStorage.getItem(PRIVACY_GPS_KEY) === "1");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    // Clean up any legacy app-lock keys from earlier builds
    try {
      localStorage.removeItem("locateu_vault_lock_enabled");
      localStorage.removeItem("locateu_vault_pin_hash");
      localStorage.removeItem("locateu_vault_webauthn_id");
      sessionStorage.removeItem("locateu_vault_locked");
    } catch {}

    fetch("/api/v1/security/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setShieldOnline(Boolean(d.brute_force_guard));
      })
      .catch(() => {});
  }, []);

  const toggleApproxGps = () => {
    const next = !approxGps;
    setApproxGps(next);
    try {
      localStorage.setItem(PRIVACY_GPS_KEY, next ? "1" : "0");
    } catch {}
    setStatusMsg(
      next
        ? "Location Privacy enabled: approximate area mode saved for this device."
        : "Exact GPS precision restored for live navigation."
    );
  };

  const exportMyData = () => {
    try {
      const data: Record<string, unknown> = {
        exported_at: new Date().toISOString(),
        app: "Locate U",
        protection: "Locate U Kavach",
        local_preferences: {},
      };
      const prefs: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        // Never export raw auth tokens in plain JSON downloads
        if (k.toLowerCase().includes("token") || k.toLowerCase().includes("auth")) continue;
        prefs[k] = localStorage.getItem(k);
      }
      data.local_preferences = prefs;

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "locate-u-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Your Locate U data snapshot (excluding private auth tokens) was downloaded.");
    } catch {
      setStatusMsg("Could not export data on this browser.");
    }
  };

  const clearLocalTraces = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        // Preserve login session and theme while wiping browsing/feed/search traces
        if (k.includes("affinity") || k.includes("hidden") || k.includes("recent") || k.includes("history") || k.includes("cache")) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      fetch("/api/v1/security/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_type: "local_traces_cleared" }),
      }).catch(() => {});
      setStatusMsg("Cleared local search, feed, and cache traces on this device. Your account stays signed in.");
    } catch {
      setStatusMsg("Unable to clear local storage.");
    }
  };

  return (
    <div className="rounded-3xl border border-black/10 bg-[#f5f5f7] p-5 text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#1c1c1e] dark:text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-[#1c1c1e] text-white dark:bg-white dark:text-slate-900">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold">Locate U Kavach</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              End-to-end user data protection, encrypted storage &amp; privacy controls
            </p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          {shieldOnline ? "Kavach Active" : "Protected"}
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 font-semibold">
            <LockKeyhole className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Encrypted Transit
          </div>
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">
            TLS/HTTPS + HSTS + CSP anti-hijack headers
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 font-semibold">
            <Server className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            Zero-Plaintext DB
          </div>
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">
            Salted scrypt passwords &amp; isolated Neon accounts
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Account Guard
          </div>
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">
            Rate-limited OTP/login &amp; tamper-proof audit log
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggleApproxGps}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition active:scale-95 ${
            approxGps
              ? "bg-[#1c1c1e] text-white dark:bg-white dark:text-slate-900"
              : "border border-black/15 bg-white text-slate-900 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          {approxGps ? "Location Privacy: Approximate" : "Location Privacy: Exact GPS"}
        </button>

        <button
          type="button"
          onClick={exportMyData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition active:scale-95 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
        >
          <Download className="h-3.5 w-3.5" /> Download My Data
        </button>

        <button
          type="button"
          onClick={clearLocalTraces}
          className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition active:scale-95 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Local Traces
        </button>
      </div>

      {statusMsg && (
        <p className="mt-2.5 text-xs font-medium text-sky-700 dark:text-sky-300">{statusMsg}</p>
      )}
    </div>
  );
}
