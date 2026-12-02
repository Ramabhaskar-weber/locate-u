export function TempleIcon({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2v3" />
      <path d="M12 2.2l2.5 1-2.5 1" />
      <path d="M9.5 5h5" />
      <path d="M8 8h8" />
      <path d="M6.5 11h11" />
      <path d="M9.5 5L8 8l-1.5 3L5 13h14l-1.5-2L16 8l-1.5-3" />
      <path d="M6 13v8" />
      <path d="M18 13v8" />
      <path d="M10 21v-4.5a2 2 0 0 1 4 0V21" />
      <path d="M3.5 21h17" />
    </svg>
  );
}

export function TripundraBarBg() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-full select-none bg-gradient-to-r from-[#070b18]/95 via-[#131b3a]/95 to-[#070b18]/95"
    >
      <svg
        viewBox="0 0 360 56"
        preserveAspectRatio="none"
        className="h-full w-full opacity-50"
        fill="none"
      >
        <defs>
          <linearGradient id="tripundraGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.18" />
            <stop offset="25%" stopColor="#fef3c7" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#fbbf24" stopOpacity="1" />
            <stop offset="75%" stopColor="#fef3c7" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.18" />
          </linearGradient>
          <radialGradient id="binduGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="1" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Three Sacred Horizontal Tripundra Lines */}
        <path d="M16 14c108-5 220-5 328 0" stroke="url(#tripundraGold)" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M8 28c115-5 229-5 344 0" stroke="url(#tripundraGold)" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M16 42c108-5 220-5 328 0" stroke="url(#tripundraGold)" strokeWidth="2.8" strokeLinecap="round" />
        {/* Sacred Central Kumkum Bindu */}
        <circle cx="180" cy="26" r="14" fill="url(#binduGlow)" />
        <circle cx="180" cy="26" r="4.5" fill="#ef4444" />
      </svg>
    </div>
  );
}

function KodandaRamaSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 500 560" className={className} fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="ramaSunHalo" cx="50%" cy="38%" r="42%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.85" />
          <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ramaGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="245" cy="215" r="175" fill="url(#ramaSunHalo)" />
      <g fill="#f59e0b" opacity="0.28">
        <path d="M62 385l14-48 8-22 6 22 14 48H62zm22-78v-14m0 0l7 4-7 4" />
        <path d="M396 385l16-54 9-25 9 25 16 54h-50zm25-86v-15m0 0l8 4-8 4" />
      </g>
      <g stroke="#fde68a" strokeWidth="2.5" strokeLinecap="round" opacity="0.9">
        <path d="M196 154l-18-32" />
        <path d="M203 150l-14-35" />
        <path d="M210 148l-10-36" />
        <path d="M192 152l19 10-7 22-17-9z" fill="#d97706" stroke="none" />
      </g>
      <g fill="url(#ramaGold)">
        <circle cx="245" cy="96" r="7.5" />
        <path d="M245 103c-11 0-17 9-17 20 0 11 7 20 17 20s17-9 17-20c0-11-6-20-17-20z" />
        <path d="M229 117c-8 6-11 16-8 25 4-4 8-8 10-14m30-11c8 6 11 16 8 25-4-4-8-8-10-14" opacity="0.85" />
        <path d="M210 156c8-10 22-14 35-14s27 4 35 14l-12 72h-46l-12-72z" />
        <path d="M210 156l-20 48-6 46 11 4 10-40 13-36z" />
        <path d="M278 158l34 42 36 32-7 11-39-27-30-35z" />
        <path d="M224 228h46l18 115-24 98h-15l-4-92-12 92h-15l6-110-48 22c14-26 28-46 44-103z" />
        <path d="M212 268c-32 34-68 56-98 62 24 14 58 14 96-10l2-52z" opacity="0.88" />
      </g>
      <g>
        <path d="M352 62c-16 26-10 58 2 88 12 30 16 58 2 88 14 30 10 58-2 88-12 30-18 62-2 88" stroke="#fde68a" strokeWidth="5.5" strokeLinecap="round" fill="none" />
        <line x1="349" y1="68" x2="349" y2="408" stroke="#fef3c7" strokeWidth="1.6" opacity="0.85" />
      </g>
      <ellipse cx="245" cy="462" rx="135" ry="10" fill="#f59e0b" opacity="0.28" />
    </svg>
  );
}

export function KodandaRamaWatermark() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden select-none">
      <KodandaRamaSvg className="h-[520px] w-[460px] max-w-[92vw] opacity-[0.16]" />
    </div>
  );
}

export function KodandaRamaSidebarBg() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none sticky top-0 z-0 h-0 w-full overflow-visible select-none"
    >
      <div className="flex h-[calc(100dvh-2rem)] w-full items-center justify-center overflow-hidden rounded-4xl bg-gradient-to-b from-[#0b1022]/90 via-[#121833]/90 to-[#090d1a]/95">
        <KodandaRamaSvg className="h-[440px] w-[250px] opacity-[0.26] drop-shadow-[0_0_28px_rgba(251,191,36,0.4)]" />
      </div>
    </div>
  );
}

