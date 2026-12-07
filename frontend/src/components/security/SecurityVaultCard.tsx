import { useEffect, useState } from "react";
import { ShieldCheck, Download, Trash2, MapPin, LockKeyhole, Server, FileLock2, UserX } from "lucide-react";
import { encryptLocalNote, decryptLocalNote } from "./kavachCrypto";

const PRIVACY_GPS_KEY = "locateu_kavach_approx_gps";
const ENCRYPTED_NOTE_KEY = "locateu_kavach_private_note_enc";

export function SecurityVaultCard() {
  const [shieldOnline, setShieldOnline] = useState(true);
  const [approxGps, setApproxGps] = useState(() => localStorage.getItem(PRIVACY_GPS_KEY) === "1");
  const [noteText, setNoteText] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [hasEncryptedNote, setHasEncryptedNote] = useState(() => Boolean(localStorage.getItem(ENCRYPTED_NOTE_KEY)));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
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
    localStorage.setItem(PRIVACY_GPS_KEY, next ? "1" : "0");
    setStatusMsg(
      next
        ? "Location Privacy enabled: approximate area mode saved for this device."
        : "Exact GPS precision restored for live navigation."
    );
  };

  const saveEncryptedNote = async () => {
    if (!noteText.trim() || passphrase.length < 4) {
      setStatusMsg("Enter a private note and a passphrase (4+ chars) to encrypt locally with AES-256-GCM.");
      return;
    }
    try {
      const cipher = await encryptLocalNote(noteText, passphrase);
      localStorage.setItem(ENCRYPTED_NOTE_KEY, cipher);
      setHasEncryptedNote(true);
      setNoteText("");
      setStatusMsg("Private note encrypted on your device (AES-256-GCM). Server never sees raw text.");
    } catch {
      setStatusMsg("Web Crypto encryption failed on this browser.");
    }
  };

  const unlockEncryptedNote = async () => {
    const cipher = localStorage.getItem(ENCRYPTED_NOTE_KEY);
    if (!cipher || !passphrase) {
      setStatusMsg("Enter your passphrase to decrypt your private note.");
      return;
    }
    try {
      const plain = await decryptLocalNote(cipher, passphrase);
      setNoteText(plain);
      setStatusMsg("Decrypted locally on your device.");
    } catch {
      setStatusMsg("Incorrect passphrase - unable to decrypt.");
    }
  };

  const exportMyData = () => {
    try {
      const prefs: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.toLowerCase().includes("token") || k.toLowerCase().includes("auth")) continue;
        prefs[k] = localStorage.getItem(k);
      }
      const blob = new Blob(
        [JSON.stringify({ exported_at: new Date().toISOString(), app: "Locate U", protection: "Locate U Kavach", local_preferences: prefs }, null, 2)],
        { type: "application/json" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "locate-u-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Your Locate U data snapshot (excluding private auth tokens) was downloaded.");
    } catch {
      setStatusMsg("Could not export data.");
    }
  };

  const clearLocalTraces = () => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.includes("affinity") || k.includes("hidden") || k.includes("recent") || k.includes("history") || k.includes("cache"))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    setStatusMsg("Cleared local search, feed, and cache traces on this device.");
  };

  const deleteAccountAndAllData = async () => {
    if (!window.confirm("Permanently delete your Locate U account, saved places, and live shares from PostgreSQL and wipe this device?")) {
      return;
    }
    try {
      let token = "";
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const val = localStorage.getItem(k) || "";
        if (val.includes("access_token") || val.includes("token")) {
          try {
            const parsed = JSON.parse(val);
            token = parsed?.state?.token || parsed?.token || parsed?.access_token || "";
          } catch {}
        }
      }
      const res = await fetch("/api/v1/security/account", {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        localStorage.clear();
        sessionStorage.clear();
        setStatusMsg("Account & all data permanently deleted. Reloading...");
        setTimeout(() => window.location.reload(), 1200);
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMsg(err.detail || "Sign in first to delete your cloud account.");
      }
    } catch {
      setStatusMsg("Network error while deleting account.");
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
              End-to-end user data protection, AES-256-GCM encryption &amp; data ownership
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
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">TLS/HTTPS + HSTS + CSP anti-hijack</div>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 font-semibold">
            <Server className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            AES-256-GCM &amp; scrypt
          </div>
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">Encrypted shares &amp; salted Neon accounts</div>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Zero Background GPS
          </div>
          <div className="mt-0.5 text-slate-600 dark:text-slate-400">GPS runs only when you open map/SOS</div>
        </div>
      </div>

      {/* Client-Side Web Crypto Encrypted Private Travel Notes */}
      <div className="mt-4 rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <FileLock2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          Private Travel Notes (Client-Side AES-256-GCM Vault)
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          Store hotel room numbers or locker codes encrypted locally on your device. Never sent to our server.
        </p>
        <textarea
          rows={2}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Hotel room #, PNR, locker code..."
          className="mt-2 w-full rounded-xl border border-black/15 bg-[#f5f5f7] p-2 text-xs dark:border-white/15 dark:bg-[#1c1c1e]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Vault passphrase"
            className="w-40 rounded-xl border border-black/15 bg-[#f5f5f7] px-3 py-1.5 text-xs dark:border-white/15 dark:bg-[#1c1c1e]"
          />
          <button
            type="button"
            onClick={saveEncryptedNote}
            className="rounded-xl bg-[#1c1c1e] px-3 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-900"
          >
            Encrypt &amp; Save Locally
          </button>
          {hasEncryptedNote && (
            <button
              type="button"
              onClick={unlockEncryptedNote}
              className="rounded-xl border border-black/15 px-3 py-1.5 text-xs font-semibold dark:border-white/15"
            >
              Decrypt Note
            </button>
          )}
        </div>
      </div>

      {/* Data Ownership Controls */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggleApproxGps}
          className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#2c2c2e]"
        >
          <MapPin className="h-3.5 w-3.5" />
          {approxGps ? "Location Privacy: Approximate" : "Location Privacy: Exact GPS"}
        </button>

        <button
          type="button"
          onClick={exportMyData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#2c2c2e]"
        >
          <Download className="h-3.5 w-3.5" /> Download My Data
        </button>

        <button
          type="button"
          onClick={clearLocalTraces}
          className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#2c2c2e]"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Local Traces
        </button>

        <button
          type="button"
          onClick={deleteAccountAndAllData}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
        >
          <UserX className="h-3.5 w-3.5" /> Delete My Account &amp; All Data
        </button>
      </div>

      {statusMsg && <p className="mt-2.5 text-xs font-medium text-sky-700 dark:text-sky-300">{statusMsg}</p>}
    </div>
  );
}
