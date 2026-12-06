import { useEffect, useState } from "react";
import { ShieldCheck, Fingerprint, Lock } from "lucide-react";

const LOCK_ENABLED_KEY = "locateu_vault_lock_enabled";
const PIN_HASH_KEY = "locateu_vault_pin_hash";
const BIOMETRIC_ID_KEY = "locateu_vault_webauthn_id";

async function sha256Hex(val: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(val));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function SecurityLockOverlay() {
  const [locked, setLocked] = useState(() => {
    const enabled = localStorage.getItem(LOCK_ENABLED_KEY) === "1";
    const hasCred = Boolean(localStorage.getItem(PIN_HASH_KEY) || localStorage.getItem(BIOMETRIC_ID_KEY));
    return enabled && hasCred && sessionStorage.getItem("locateu_vault_unlocked") !== "1";
  });
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const onLock = () => {
      sessionStorage.removeItem("locateu_vault_unlocked");
      setLocked(true);
    };
    window.addEventListener("locateu-vault-lock", onLock);
    return () => window.removeEventListener("locateu-vault-lock", onLock);
  }, []);

  if (!locked) return null;

  const hasBio = Boolean(localStorage.getItem(BIOMETRIC_ID_KEY));
  const hasPin = Boolean(localStorage.getItem(PIN_HASH_KEY));

  const unlock = () => {
    sessionStorage.setItem("locateu_vault_unlocked", "1");
    sessionStorage.removeItem("locateu_vault_locked");
    setLocked(false);
    setPin("");
    setError("");
  };

  const tryBiometric = async () => {
    setError("");
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const assertion = await navigator.credentials.get({
        publicKey: { challenge, userVerification: "required", timeout: 60000 },
      });
      if (assertion) unlock();
    } catch {
      setError("Biometric verification cancelled. Use your Privacy PIN.");
    }
  };

  const tryPin = async () => {
    const saved = localStorage.getItem(PIN_HASH_KEY);
    if (!saved) return;
    const h = await sha256Hex("locateu:" + pin);
    if (h === saved) unlock();
    else setError("Incorrect PIN.");
  };

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/85 p-4 backdrop-blur-2xl">
      <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#1c1c1e] p-6 text-center text-white shadow-2xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-900">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold">Locate U Kavach Locked</h2>
        <p className="mt-1 text-xs text-slate-400">
          Protected by Locate U Kavach Hardware &amp; PIN Shield
        </p>

        {hasBio && (
          <button
            type="button"
            onClick={tryBiometric}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-2.5 text-sm font-bold text-slate-900"
          >
            <Fingerprint className="h-4 w-4" /> Unlock with Face ID / Fingerprint
          </button>
        )}

        {hasPin && (
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onKeyDown={(e) => e.key === "Enter" && tryPin()}
              placeholder="4-digit PIN"
              className="flex-1 rounded-2xl border border-white/15 bg-[#2c2c2e] px-3 py-2 text-center text-sm tracking-widest text-white"
            />
            <button
              type="button"
              onClick={tryPin}
              className="rounded-2xl bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              Unlock
            </button>
          </div>
        )}

        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        <div className="mt-4 flex items-center justify-center gap-1 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Hardware-backed local verification
        </div>
      </div>
    </div>
  );
}
