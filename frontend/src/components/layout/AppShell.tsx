import {
  Car,
  ChevronDown,
  ChevronLeft,
  Compass,
  Crosshair,
  Download,
  Home,
  Info,
  LayoutGrid,
  LifeBuoy,
  CloudSun,
  Map as MapIcon,
  MapPin,
  Moon,
  PhoneCall,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Sun,
  SunMoon,
  Sparkles,
  Wallet,
  Languages,
  X,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useGeolocation, useHotkey, useInstallPrompt } from '@/hooks';
import { useAuth } from '@/stores/auth';
import { useMap } from '@/stores/map';
import { useSaved } from '@/stores/saved';
import { useSettings, type Theme } from '@/stores/settings';
import { useProfile } from '@/stores/profile';
import { APP_LANGUAGES, type AppLang, useI18n } from '@/stores/i18n';
import { cn, Kbd } from '../ui';
import { CommandPalette } from './CommandPalette';
import { OfflineBanner, Toaster, UpdatePrompt } from './Feedback';
import { Logo } from './Logo';
import { AutoPageTranslator } from './AutoPageTranslator';
import { TempleIcon, KodandaRamaWatermark } from './TempleVisuals';

interface AreaHit {
  label: string;
  area: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
}

const NAV = [
  { to: '/', key: 'home', label: 'Home', short: 'Home', icon: Home, end: true },
  { to: '/map', key: 'map', label: 'Map', short: 'Map', icon: MapIcon },
  { to: '/temples', key: 'temples', label: 'Temples of India', short: 'Temples', icon: TempleIcon },
  { to: '/transport', key: 'transport', label: 'Transport Hub', short: 'Rides', icon: Car },
  { to: '/language', key: 'language', label: 'Language Assistant', short: 'Language', icon: Languages },
  { to: '/discover', key: 'discover', label: 'Weather & Discovery', short: 'Weather', icon: CloudSun },
  { to: '/explore', key: 'explore', label: 'Travel Guide & AI', short: 'Guide AI', icon: Sparkles },
  { to: '/planner', key: 'wallet', label: 'Wallet & Trips', short: 'Wallet', icon: Wallet },
  { to: '/india', key: 'india', label: 'India Explorer', short: 'India', icon: Compass },
  { to: '/saved', key: 'saved', label: 'Saved Places', short: 'Saved', icon: Star },
  { to: '/settings', key: 'settings', label: 'Settings & Profile', short: 'Settings', icon: Settings },
  { to: '/support', key: 'support', label: 'Help & Support', short: 'Support', icon: LifeBuoy },
  { to: '/about', key: 'about', label: 'Data & About', short: 'About', icon: Info },
];

const DOCK_LINKS = [
  { to: '/', key: 'home', label: 'Home', icon: Home, end: true },
  { to: '/map', key: 'map', label: 'Map', icon: MapIcon },
  { to: '/temples', key: 'templesShort', label: 'Temples', icon: TempleIcon },
];

const ROOT_TAB_PATHS = new Set(['/', '/map', '/temples']);

function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/india/')) return 'State Guide';
  if (pathname.startsWith('/privacy')) return 'Privacy & Security';
  const hit = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));
  return hit ? hit.label : 'Locate U';
}

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const next: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : SunMoon;
  const label = `Theme: ${theme}. Switch to ${next[theme]}`;
  return (
    <button
      type="button"
      onClick={() => set({ theme: next[theme] })}
      aria-label={label}
      title={label}
      className={cn(
        'surface-hover inline-flex items-center gap-3 rounded-full text-sm font-medium active:scale-[0.97] transition',
        compact ? 'h-9 w-9 justify-center' : 'h-10 w-full px-3.5',
      )}
    >
      <Icon className="h-[18px] w-[18px]" />
      {!compact && <span className="capitalize">{theme} theme</span>}
    </button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [areaSheetOpen, setAreaSheetOpen] = useState(false);
  const [areaQuery, setAreaQuery] = useState('');
  const [areaSearching, setAreaSearching] = useState(false);
  const [areaHits, setAreaHits] = useState<AreaHit[]>([]);
  const [areaErr, setAreaErr] = useState<string | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const loc = useLocation();
  const navigate = useNavigate();
  const fullBleed = loc.pathname.startsWith('/map');
  const isHome = loc.pathname === '/';
  const isRootTab = ROOT_TAB_PATHS.has(loc.pathname);

  const savedCount = useSaved((s) => s.items.length);
  const user = useAuth((s) => s.user);
  const mapUser = useMap((s) => s.user);
  const pinnedLocation = useMap((s) => s.pinnedLocation);
  const setPinnedLocation = useMap((s) => s.setPinnedLocation);
  const geo = useGeolocation();
  const { profile } = useProfile();
  const { lang, setLang, t } = useI18n();
  const { canInstall, installed, install, isIOS } = useInstallPrompt();

  useHotkey('k', () => setPaletteOpen(true), { meta: true });
  useHotkey('/', (e) => {
    e.preventDefault();
    setPaletteOpen(true);
  });

  useEffect(() => {
    setMobileMenuOpen(false);
    setAreaSheetOpen(false);
    setShowIosGuide(false);
    if (!loc.pathname.startsWith('/map')) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [loc.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen && !areaSheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setAreaSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen, areaSheetOpen]);

  const displayName = user?.display_name || profile.name || 'Traveler';
  const avatarUrl = profile.avatarUrl || (user as any)?.avatar_url || null;
  const pageTitle = getPageTitle(loc.pathname);

  const rawLoc = pinnedLocation?.label || mapUser?.areaName || 'Kakinada, Andhra Pradesh';
  const locParts = rawLoc.split(',').map((s) => s.trim()).filter(Boolean);
  const locPrimary = locParts[0] || 'Kakinada';
  const locSecondary =
    locParts.length > 1
      ? locParts.slice(1).join(', ')
      : pinnedLocation
      ? 'Pinned exact area'
      : mapUser
      ? 'Live GPS active'
      : 'Tap to choose exact area';

  function handleBack() {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  }

  async function searchArea(e: FormEvent) {
    e.preventDefault();
    const q = areaQuery.trim();
    if (q.length < 2) return;
    setAreaSearching(true);
    setAreaErr(null);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const baseLat = mapUser?.lat ?? pinnedLocation?.lat ?? 16.9891;
      const baseLon = mapUser?.lon ?? pinnedLocation?.lon ?? 82.2475;
      const qs = new URLSearchParams({
        q,
        lat: baseLat.toFixed(6),
        lon: baseLon.toFixed(6),
        radius_km: '80',
        limit: '6',
      });
      const res = await fetch(`${apiBase}/fares/places?${qs.toString()}`);
      const json = await res.json();
      const hits: AreaHit[] = Array.isArray(json?.results) ? json.results : [];
      setAreaHits(hits);
      if (hits.length === 0) {
        setAreaErr('No exact area found. Try adding your city (e.g. Valasapakala, Kakinada).');
      }
    } catch {
      setAreaErr('Could not search locations right now.');
    } finally {
      setAreaSearching(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] w-full max-w-[100vw] overflow-x-clip bg-[#e8e8ed] text-[#0b141a] dark:bg-[#0b0b10] dark:text-[#f4f7f9]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[3000] focus:rounded-full focus:bg-[#0b141a] focus:px-4 focus:py-2 focus:text-white dark:focus:bg-white dark:focus:text-[#081014]"
      >
        Skip to content
      </a>

      {loc.pathname.startsWith('/temples') && <KodandaRamaWatermark />}

      {/* Desktop Sidebar (>= 1024px) */}
      <aside className="sticky top-0 hidden h-[100dvh] w-[264px] shrink-0 p-3.5 lg:block">
        <nav
          aria-label="Main"
          className="flex h-full flex-col rounded-[28px] border border-black/[0.09] bg-[#dcdce2] p-3.5 overflow-y-auto scroll-thin dark:border-white/[0.11] dark:bg-[#12131a]"
        >
          <div className="px-2 pb-4 pt-1.5">
            <Logo />
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="mb-3.5 flex h-10 shrink-0 items-center gap-2 rounded-full border border-black/[0.1] bg-[#f8f9fa] px-3.5 text-left text-sm text-muted transition hover:border-black/[0.2] dark:border-white/[0.12] dark:bg-[#0b0b10] dark:hover:border-white/[0.22]"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1">{t('search', 'Search...')}</span>
            <Kbd>Ctrl K</Kbd>
          </button>

          <ul className="space-y-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    cn(
                      'flex h-10 items-center gap-3 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150',
                      isActive
                        ? 'bg-[#1c1c1e] text-white font-semibold dark:bg-white dark:text-[#081014]'
                        : 'text-[#3f4e57] hover:bg-black/[0.05] hover:text-[#0b141a] dark:text-[#98a0b3] dark:hover:bg-white/[0.06] dark:hover:text-[#f4f7f9]',
                    )
                  }
                >
                  <n.icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="flex-1 truncate">{t((n as any).key ?? n.label, n.label)}</span>
                  {n.to === '/saved' && savedCount > 0 && (
                    <span className="rounded-full bg-black/10 px-2 py-0.5 text-[11px] tabular-nums dark:bg-white/15">
                      {savedCount}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="mt-auto space-y-1.5 border-t border-black/[0.09] pt-3.5 dark:border-white/[0.1]">
            <div className="flex items-center justify-between gap-2 rounded-full border border-black/[0.08] bg-[#f8f9fa] px-3.5 py-1.5 dark:border-white/[0.1] dark:bg-[#0b0b10]">
              <span className="text-xs font-medium text-muted truncate">{t('appLanguage', 'Language')}</span>
              <select
                aria-label="App Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as AppLang)}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer"
              >
                {APP_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#12131a] text-white">
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <ThemeToggle />

            <a
              href="tel:112"
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[#e5484d]/35 bg-[#e5484d]/12 text-xs font-bold text-[#d13438] hover:bg-[#e5484d] hover:text-white transition dark:text-[#ff7b7f] dark:hover:text-white"
            >
              SOS 112
            </a>

            <NavLink
              to="/settings"
              className="surface-hover flex h-12 items-center gap-3 rounded-full px-3 text-sm"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-black/15 dark:ring-white/20"
                />
              ) : (
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1c1c1e] text-xs font-bold text-white dark:bg-white dark:text-[#081014]">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold leading-tight">{displayName}</div>
                <div className="truncate text-[11px] text-muted">
                  {user ? 'Account Verified' : 'Settings & Profile'}
                </div>
              </div>
            </NavLink>
          </div>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col max-w-full overflow-x-clip">
        <OfflineBanner />

        {/* District-Inspired Mobile Top Bar (< 1024px) */}
        {!fullBleed && (
          <header className="district-mobile-header sticky top-0 z-30 border-b border-black/[0.06] px-3.5 pb-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] dark:border-white/[0.06] lg:hidden">
            <div className="mx-auto flex min-h-[46px] w-full max-w-2xl items-center justify-between gap-2.5">
              {isHome ? (
                <button
                  type="button"
                  onClick={() => setAreaSheetOpen(true)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left active:opacity-80 transition"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/[0.07] text-[#1c1c1e] dark:bg-white/[0.1] dark:text-white">
                    <MapPin className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[16px] font-extrabold tracking-[-0.025em] leading-tight">
                        {locPrimary}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
                    </div>
                    <div className="truncate text-[11.5px] font-medium text-muted leading-tight mt-0.5">
                      {locSecondary}
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBack}
                    aria-label="Go back"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.07] text-[#1c1c1e] active:scale-95 transition dark:bg-white/[0.1] dark:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="min-w-0">
                    <div className="truncate text-[16px] font-extrabold tracking-[-0.02em] leading-tight">
                      {pageTitle}
                    </div>
                    <div className="truncate text-[11px] text-muted leading-tight">
                      {locPrimary}
                    </div>
                  </div>
                </div>
              )}

              {/* District-style twin circular action buttons */}
              <div className="flex shrink-0 items-center gap-2">
                <NavLink
                  to="/settings"
                  aria-label="Locate U Kavach Safety"
                  title="Locate U Kavach"
                  className="grid h-10 w-10 place-items-center rounded-full border border-indigo-500/35 bg-indigo-500/15 text-indigo-700 active:scale-95 transition dark:border-indigo-400/35 dark:bg-indigo-500/25 dark:text-indigo-200"
                >
                  <ShieldCheck className="h-[19px] w-[19px]" />
                </NavLink>
                <NavLink
                  to="/settings"
                  aria-label="Profile and Settings"
                  className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-black/15 bg-[#1c1c1e] text-white active:scale-95 transition dark:border-white/25 dark:bg-[#1e202c]"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                  ) : (
                    <UserIcon className="h-[18px] w-[18px]" />
                  )}
                </NavLink>
              </div>
            </div>
          </header>
        )}

        {/* District-Style Slide-Up Choose Area Sheet */}
        {areaSheetOpen && (
          <div
            className="fixed inset-0 z-[1350] flex items-end justify-center bg-black/65 lg:hidden"
            onClick={() => setAreaSheetOpen(false)}
          >
            <div
              className="animate-sheet-up w-full max-w-lg rounded-t-[30px] border-t border-black/[0.1] bg-[#f5f5f7] px-4 pt-2.5 pb-[max(1.35rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto scroll-thin dark:border-white/[0.12] dark:bg-[#14151e]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-black/20 dark:bg-white/25" />
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold tracking-[-0.02em]">Choose Your Area</h2>
                  <p className="text-xs text-muted">Syncs exact location across Home, Weather &amp; Temples</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAreaSheetOpen(false)}
                  aria-label="Close area picker"
                  className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPinnedLocation(null);
                  geo.locate();
                  setAreaSheetOpen(false);
                }}
                className="mb-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1c1e] text-xs font-bold text-white active:scale-[0.98] transition dark:bg-white dark:text-[#0b0b10]"
              >
                <Crosshair className="h-4 w-4" />
                Use My Live Satellite GPS
              </button>

              <form onSubmit={searchArea} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    value={areaQuery}
                    onChange={(e) => setAreaQuery(e.target.value)}
                    placeholder="Type area, village, or city (e.g. Valasapakala, Kakinada)"
                    className="h-11 w-full rounded-2xl border border-black/[0.12] bg-white pl-10 pr-3 text-sm outline-none dark:border-white/[0.14] dark:bg-[#0b0b10]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={areaSearching}
                  className="h-11 shrink-0 rounded-2xl bg-indigo-600 px-4 text-xs font-bold text-white active:scale-95 transition"
                >
                  {areaSearching ? '...' : 'Find'}
                </button>
              </form>

              {areaErr && <p className="mt-2.5 text-xs text-amber-600 dark:text-amber-300">{areaErr}</p>}

              {areaHits.length > 0 && (
                <div className="mt-3 space-y-2">
                  {areaHits.map((h, idx) => {
                    const cleanLabel =
                      h.area && h.city && h.area.toLowerCase() !== h.city.toLowerCase()
                        ? `${h.area}, ${h.city}`
                        : h.label;
                    return (
                      <button
                        key={`${h.label}-${idx}`}
                        type="button"
                        onClick={() => {
                          setPinnedLocation({ label: cleanLabel, lat: h.lat, lon: h.lon });
                          setAreaHits([]);
                          setAreaQuery('');
                          setAreaSheetOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-2xl border border-black/[0.08] bg-white px-3.5 py-3 text-left text-xs font-semibold active:scale-[0.99] transition dark:border-white/[0.09] dark:bg-[#1c1d28]"
                      >
                        <MapPin className="h-4 w-4 shrink-0 text-indigo-500" />
                        <span className="truncate">{h.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Native Mobile Slide-Up Bottom Sheet ("All Features" App Drawer) */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-[1300] flex items-end justify-center bg-black/65 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <nav
              aria-label="All Locate U features"
              className="animate-sheet-up w-full max-w-lg rounded-t-[30px] border-t border-black/[0.1] bg-[#f5f5f7] px-4 pt-2.5 pb-[max(1.35rem,env(safe-area-inset-bottom))] max-h-[86dvh] overflow-y-auto scroll-thin dark:border-white/[0.12] dark:bg-[#14151e]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-black/20 dark:bg-white/25" />

              <div className="mb-3.5 flex items-center justify-between gap-2">
                <NavLink
                  to="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-black/[0.07] bg-white p-2.5 active:scale-[0.99] transition dark:border-white/[0.09] dark:bg-[#1c1d28]"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-black/15 dark:ring-white/20"
                    />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#1c1c1e] text-sm font-bold text-white dark:bg-white dark:text-[#0b0b10]">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold leading-tight">{displayName}</div>
                    <div className="truncate text-[11px] text-muted">
                      {user ? 'Verified Account - Settings & Kavach' : 'Profile, Appearance & Locate U Kavach'}
                    </div>
                  </div>
                </NavLink>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close app drawer"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.07] text-[#0b141a] active:scale-95 transition dark:bg-white/[0.1] dark:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!installed && (canInstall || isIOS) && (
                <div className="mb-3.5 rounded-2xl border border-indigo-500/30 bg-[#181926] p-3.5 text-white">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <Download className="h-3.5 w-3.5 text-indigo-300" />
                        Install Locate U App
                      </div>
                      <div className="text-[11px] text-white/75 mt-0.5">
                        Full-screen native feel with instant GPS &amp; offline access
                      </div>
                    </div>
                    {canInstall ? (
                      <button
                        type="button"
                        onClick={() => install()}
                        className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0b0b10] active:scale-95 transition"
                      >
                        Install
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowIosGuide((v) => !v)}
                        className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0b0b10] active:scale-95 transition"
                      >
                        How to Add
                      </button>
                    )}
                  </div>
                  {showIosGuide && isIOS && (
                    <p className="mt-2.5 border-t border-white/15 pt-2 text-[11px] leading-relaxed text-white/85">
                      In Safari, tap <strong>Share</strong> at the bottom, then tap <strong>Add to Home Screen</strong> to launch Locate U full-screen like a native iOS app.
                    </p>
                  )}
                </div>
              )}

              <div className="mb-4 grid grid-cols-3 gap-2">
                <div className="flex h-11 items-center justify-center rounded-2xl border border-black/[0.08] bg-white px-2.5 dark:border-white/[0.1] dark:bg-[#1c1d28]">
                  <select
                    aria-label="App Language"
                    value={lang}
                    onChange={(e) => setLang(e.target.value as AppLang)}
                    className="w-full bg-transparent text-center text-xs font-semibold outline-none"
                  >
                    {APP_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#14151e] text-white">
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex h-11 items-center justify-center rounded-2xl border border-black/[0.08] bg-white px-2 dark:border-white/[0.1] dark:bg-[#1c1d28]">
                  <ThemeToggle compact />
                </div>
                <a
                  href="tel:112"
                  className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-[#e5484d]/35 bg-[#e5484d]/15 text-xs font-bold text-[#c62828] active:scale-95 transition dark:text-[#ff8a80]"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>SOS 112</span>
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {NAV.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    end={n.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[52px] items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs font-semibold active:scale-[0.97] transition',
                        isActive
                          ? 'border-transparent bg-[#1c1c1e] text-white dark:bg-white dark:text-[#0b0b10]'
                          : 'border-black/[0.07] bg-white text-[#1c1c1e] dark:border-white/[0.09] dark:bg-[#1c1d28] dark:text-[#f4f7f9]',
                      )
                    }
                  >
                    <n.icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{t((n as any).key ?? n.label, n.label)}</span>
                    {n.to === '/saved' && savedCount > 0 && (
                      <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] tabular-nums dark:bg-white/15">
                        {savedCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </nav>
          </div>
        )}

        <main
          id="main"
          className={cn(
            'flex-1 w-full max-w-full overflow-x-clip',
            fullBleed
              ? 'relative pb-[calc(5.2rem+var(--safe-bottom))] lg:pb-0'
              : 'px-3.5 pt-3 pb-[calc(6.4rem+var(--safe-bottom))] sm:px-5 lg:px-8 lg:pb-10 lg:pt-6',
          )}
        >
          <AutoPageTranslator />
          {children}
        </main>
      </div>

      {/* District-Style Floating Pill Bottom Navigation Dock (< 1024px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="app-floating-dock pointer-events-none fixed inset-x-0 bottom-0 z-[1100] flex justify-center px-3 pb-[max(0.75rem,var(--safe-bottom))] lg:hidden"
      >
        <ul className="pointer-events-auto grid w-full max-w-[390px] grid-cols-5 items-center gap-0.5 rounded-full border border-black/[0.12] bg-[#f8f9fb] p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.22)] dark:border-white/[0.13] dark:bg-[#1b1c24] dark:shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
          {DOCK_LINKS.map((n) => (
            <li key={n.to} className="min-w-0">
              <NavLink
                to={n.to}
                end={n.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex h-[48px] flex-col items-center justify-center gap-0.5 rounded-full px-1 active:scale-95 transition-all',
                    isActive
                      ? 'bg-[#1c1c1e] text-white dark:bg-[#2d2f3c] dark:text-white'
                      : 'text-[#5b6570] hover:text-[#1c1c1e] dark:text-[#9ea4b4] dark:hover:text-white',
                  )
                }
              >
                <n.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="dock-label truncate max-w-[58px] text-[10px] font-semibold leading-none">
                  {t((n as any).key ?? n.label, n.label)}
                </span>
              </NavLink>
            </li>
          ))}
          <li className="min-w-0">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setPaletteOpen(true);
              }}
              className="flex h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[#5b6570] hover:text-[#1c1c1e] active:scale-95 transition-all dark:text-[#9ea4b4] dark:hover:text-white"
            >
              <Search className="h-[18px] w-[18px] shrink-0" />
              <span className="dock-label truncate max-w-[58px] text-[10px] font-semibold leading-none">
                {t('search', 'Search')}
              </span>
            </button>
          </li>
          <li className="min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              className={cn(
                'flex h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 active:scale-95 transition-all',
                mobileMenuOpen || !isRootTab
                  ? 'bg-[#1c1c1e] text-white dark:bg-[#2d2f3c] dark:text-white'
                  : 'text-[#5b6570] hover:text-[#1c1c1e] dark:text-[#9ea4b4] dark:hover:text-white',
              )}
            >
              <LayoutGrid className="h-[18px] w-[18px] shrink-0" />
              <span className="dock-label truncate max-w-[58px] text-[10px] font-semibold leading-none">
                {t('more', 'Apps')}
              </span>
            </button>
          </li>
        </ul>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Toaster />
      <UpdatePrompt />
    </div>
  );
}
