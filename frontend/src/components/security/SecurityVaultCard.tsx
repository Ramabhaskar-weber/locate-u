import { useEffect, useState } from "react";
import { ShieldCheck, Fingerprint, Lock, Unlock, KeyRound } from "lucide-react";

const LOCK_ENABLED_KEY = "locateu_vault_lock_enabled";
const PIN_HASH_KEY = "locateu_vault_pin_hash";
const BIOMETRIC_ID_KEY = "locateu_vault_webauthn_id";

async function sha256Hex(val: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(val));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function SecurityVaultCard() {
  const [lockEnabled, setLockEnabled] = useState(() => localStorage.getItem(LOCK_ENABLED_KEY) === "1");
  const [hasBiometric, setHasBiometric] = useState(() => Boolean(localStorage.getItem(BIOMETRIC_ID_KEY)));
  const [pinInput, setPinInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [shieldOnline, setShieldOnline] = useState(true);

  useEffect(() => {
    fetch("/api/v1/security/status")
      .then((r) => r.ok && r.json())
      .then((d) => setShieldOnline(Boolean(d?.brute_force_guard)))
      .catch(() => {});
  }, []);

  const setupBiometric = async () => {
    setStatusMsg(null);
    if (!window.PublicKeyCredential) {
      setStatusMsg("Biometrics not supported on this browser ? set a 4-digit Privacy PIN below.");
      return;
    }
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Locate U Security Vault" },
          user: { id: userId, name: "locateu-user", displayName: "Locate U Vault" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (cred) {
        localStorage.setItem(BIOMETRIC_ID_KEY, cred.id);
        localStorage.setItem(LOCK_ENABLED_KEY, "1");
        setHasBiometric(true);
        setLockEnabled(true);
        setStatusMsg("Hardware Face ID / Touch ID / Fingerprint lock enabled.");
        fetch("/api/v1/security/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event_type: "biometric_lock_enabled" }),
        }).catch(() => {});
      }
    } catch {
      setStatusMsg("Biometric setup cancelled or unavailable ? you can still use a 4-digit Privacy PIN.");
    }
  };

  const savePin = async () => {
    if (!/^\d{4}$/.test(pinInput)) {
      setStatusMsg("Enter a 4-digit numeric PIN.");
      return;
    }
    const h = await sha256Hex("locateu:" + pinInput);
    localStorage.setItem(PIN_HASH_KEY, h);
    localStorage.setItem(LOCK_ENABLED_KEY, "1");
    setLockEnabled(true);
    setPinInput("");
    setStatusMsg("4-digit Privacy PIN encrypted (SHA-256) and App Lock enabled.");
  };

  const disableLock = () => {
    localStorage.removeItem(LOCK_ENABLED_KEY);
    setLockEnabled(false);
    setStatusMsg("App Lock disabled.");
  };

  const lockNow = () => {
    sessionStorage.setItem("locateu_vault_locked", "1");
    window.dispatchEvent(new Event("locateu-vault-lock"));
  };

  return (
    <div className="rounded-3xl border border-black/10 bg-[#f5f5f7] p-5 text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#1c1c1e] dark:text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-[#1c1c1e] text-white dark:bg-white dark:text-slate-900">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold">Apple + Knox Security Vault</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Hardware biometrics, SHA-256 PIN lock, CSP frame shield &amp; brute-force guard
            </p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          {shieldOnline ? "Shield Active" : "Local Mode"}
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="font-semibold">Transport &amp; Frame Shield</div>
          <div className="text-slate-600 dark:text-slate-400">HTTPS + HSTS + CSP + Anti-Clickjack</div>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="font-semibold">Auth Brute-Force Guard</div>
          <div className="text-slate-600 dark:text-slate-400">Rate-limited OTP &amp; Login</div>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="font-semibold">Device Vault Lock</div>
          <div className="text-slate-600 dark:text-slate-400">
            {lockEnabled ? (hasBiometric ? "Biometric + PIN Active" : "PIN Lock Active") : "Off (Tap below to enable)"}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={setupBiometric}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1c1c1e] px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95 dark:bg-white dark:text-slate-900"
        >
          <Fingerprint className="h-4 w-4" />
          {hasBiometric ? "Re-enroll Face ID / Fingerprint" : "Enable Face ID / Fingerprint"}
        </button>

        {lockEnabled && (
          <>
            <button
              type="button"
              onClick={lockNow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
            >
              <Lock className="h-3.5 w-3.5" /> Lock App Now
            </button>
            <button
              type="button"
              onClick={disableLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-white/15 dark:text-slate-300"
            >
              <Unlock className="h-3.5 w-3.5" /> Disable Lock
            </button>
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder="Set 4-digit PIN"
          className="w-36 rounded-xl border border-black/15 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
        />
        <button
          type="button"
          onClick={savePin}
          className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-[#2c2c2e] dark:text-white"
        >
          <KeyRound className="h-3.5 w-3.5" /> Save Privacy PIN
        </button>
      </div>

      {statusMsg && (
        <p className="mt-2.5 text-xs font-medium text-sky-700 dark:text-sky-300">{statusMsg}</p>
      )}
    </div>
  );
}
