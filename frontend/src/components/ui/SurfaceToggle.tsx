import { useEffect, useState } from "react";

type SurfaceStyle = "normal" | "glass";
const STORAGE_KEY = "locateu_surface_style";

export function SurfaceToggle() {
  const [surface, setSurface] = useState<SurfaceStyle>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "glass" ? "glass" : "normal";
    } catch {
      return "normal";
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-surface", surface);
    try {
      localStorage.setItem(STORAGE_KEY, surface);
    } catch {}
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<SurfaceStyle>).detail;
      if (next && next !== surface) setSurface(next);
    };
    window.addEventListener("locateu-surface-change", onSync);
    return () => window.removeEventListener("locateu-surface-change", onSync);
  }, [surface]);

  const choose = (next: SurfaceStyle) => {
    setSurface(next);
    window.dispatchEvent(new CustomEvent("locateu-surface-change", { detail: next }));
  };

  return (
    <div
      className="inline-flex items-center rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/[0.06] p-0.5 text-[11px] font-medium"
      role="group"
      aria-label="Surface style"
      title="Switch between Normal solid cards and Glassy effect"
    >
      <button
        type="button"
        onClick={() => choose("normal")}
        className={`px-2 py-1 rounded-lg transition-all ${
          surface === "normal"
            ? "bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-sm"
            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        }`}
      >
        Normal
      </button>
      <button
        type="button"
        onClick={() => choose("glass")}
        className={`px-2 py-1 rounded-lg transition-all ${
          surface === "glass"
            ? "bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-sm"
            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        }`}
      >
        Glass
      </button>
    </div>
  );
}
