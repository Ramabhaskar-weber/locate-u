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

  const toggle = () => {
    const next: SurfaceStyle = surface === "normal" ? "glass" : "normal";
    setSurface(next);
    window.dispatchEvent(new CustomEvent("locateu-surface-change", { detail: next }));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between Apple Normal and Apple Glass look"
      title="Switch between Apple Normal (Light Grey) and Apple Glass look"
      className="fixed bottom-20 right-4 z-50 md:bottom-5 md:right-5 inline-flex items-center gap-2 rounded-full border border-black/15 dark:border-white/15 bg-[#f5f5f7] dark:bg-[#1c1c1e] px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white shadow-lg transition-transform active:scale-95 hover:shadow-xl"
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${
          surface === "glass"
            ? "bg-sky-400 ring-2 ring-sky-400/30"
            : "bg-slate-700 dark:bg-slate-300"
        }`}
      />
      <span>{surface === "normal" ? "Apple Normal" : "Apple Glass"}</span>
      <span className="rounded-full bg-black/[0.07] dark:bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
        {surface === "normal" ? "Switch to Glass" : "Switch to Normal"}
      </span>
    </button>
  );
}
