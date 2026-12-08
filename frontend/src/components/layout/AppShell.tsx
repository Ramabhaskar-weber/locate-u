import {
  Car,
  Compass,
  Home,
  Info,
  LifeBuoy,
  CloudSun,
  Map as MapIcon,
  Moon,
  Search,
  Settings,
  Star,
  Sun,
  SunMoon,
  Sparkles,
  Wallet,
  Languages,
  Menu,
  X,
  User as UserIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useHotkey } from '@/hooks';
import { useAuth } from '@/stores/auth';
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

const NAV = [
  { to: '/', key: 'home', label: 'Home', icon: Home, end: true },
  { to: '/map', key: 'map', label: 'Map', short: 'Map', icon: MapIcon },
  { to: '/temples', key: 'temples', label: 'Temples of India', short: 'Temples', icon: TempleIcon },
  { to: '/transport', key: 'transport', label: 'Transport Hub', short: 'Rides', icon: Car },
  { to: '/language', key: 'language', label: 'Language Assistant', short: 'Language', icon: Languages },
  { to: '/discover', key: 'discover', label: 'Weather & Discovery', short: 'Discover', icon: CloudSun },
  { to: '/explore', key: 'explore', label: 'Travel Guide & AI', short: 'Guide', icon: Sparkles },
  { to: '/planner', key: 'wallet', label: 'Wallet & Trips', short: 'Wallet', icon: Wallet },
  { to: '/india', key: 'india', label: 'India Explorer', short: 'India', icon: Compass },
  { to: '/saved', key: 'saved', label: 'Saved Places', short: 'Saved', icon: Star },
  { to: '/settings', key: 'settings', label: 'Settings & Profile', short: 'Profile', icon: Settings },
  { to: '/support', key: 'support', label: 'Help & Support', short: 'Support', icon: LifeBuoy },
  { to: '/about', key: 'about', label: 'Data & About', short: 'About', icon: Info },
];

const MOBILE_NAV = [
  { to: '/', key: 'home', label: 'Home', icon: Home, end: true },
  { to: '/map', key: 'map', label: 'Map', icon: MapIcon },
  { to: '/temples', key: 'templesShort', label: 'Temples', icon: TempleIcon },
  { to: '/explore', key: 'guide', label: 'Guide', icon: Sparkles },
  { to: '/transport', key: 'rides', label: 'Rides', icon: Car },
];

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
        'surface-hover inline-flex items-center gap-3 rounded-full text-sm font-medium',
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
  const loc = useLocation();
  const fullBleed = loc.pathname.startsWith('/map');
  const savedCount = useSaved((s) => s.items.length);
  const user = useAuth((s) => s.user);
  const { profile } = useProfile();
  const { lang, setLang, t } = useI18n();

  useHotkey('k', () => setPaletteOpen(true), { meta: true });
  useHotkey('/', (e) => {
    e.preventDefault();
    setPaletteOpen(true);
  });

  const displayName = user?.display_name || profile.name || 'Traveler';
  const avatarUrl = profile.avatarUrl || (user as any)?.avatar_url || null;

  return (
    <div className="flex min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden bg-[#eceef1] text-[#0b141a] dark:bg-[#081014] dark:text-[#f4f7f9]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[3000] focus:rounded-full focus:bg-[#0b141a] focus:px-4 focus:py-2 focus:text-white dark:focus:bg-white dark:focus:text-[#081014]"
      >
        Skip to content
      </a>

      {loc.pathname.startsWith('/temples') && <KodandaRamaWatermark />}

      {/* Desktop Locate U UI Matte Sidebar */}
      <aside className="sticky top-0 hidden h-[100dvh] w-[264px] shrink-0 p-3.5 lg:block">
        <nav
          aria-label="Main"
          className="flex h-full flex-col rounded-[28px] border border-black/[0.09] bg-[#e4e7eb] p-3.5 overflow-y-auto scroll-thin dark:border-white/[0.11] dark:bg-[#0e171c]"
        >
          <div className="px-2 pb-4 pt-1.5">
            <Logo />
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="mb-3.5 flex h-10 shrink-0 items-center gap-2 rounded-full border border-black/[0.1] bg-[#f8f9fa] px-3.5 text-left text-sm text-muted transition hover:border-black/[0.2] dark:border-white/[0.12] dark:bg-[#081014] dark:hover:border-white/[0.22]"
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
                        ? 'bg-[#0b141a] text-white font-semibold dark:bg-white dark:text-[#081014]'
                        : 'text-[#3f4e57] hover:bg-black/[0.05] hover:text-[#0b141a] dark:text-[#8b9ca6] dark:hover:bg-white/[0.06] dark:hover:text-[#f4f7f9]',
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
            <div className="flex items-center justify-between gap-2 rounded-full border border-black/[0.08] bg-[#f8f9fa] px-3.5 py-1.5 dark:border-white/[0.1] dark:bg-[#081014]">
              <span className="text-xs font-medium text-muted truncate">{t('appLanguage', 'Language')}</span>
              <select
                aria-label="App Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as AppLang)}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer"
              >
                {APP_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#0e171c] text-white">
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
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0b141a] text-xs font-bold text-white dark:bg-white dark:text-[#081014]">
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

      <div className="flex min-w-0 flex-1 flex-col max-w-full overflow-x-hidden">
        <OfflineBanner />
        {!fullBleed && (
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-[#eceef1] px-3 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] dark:bg-[#081014] lg:hidden">
            <div className="flex h-12 flex-1 items-center justify-between rounded-full border border-black/[0.09] bg-[#f8f9fa] pl-4 pr-1.5 dark:border-white/[0.11] dark:bg-[#0e171c]">
              <Logo compact />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  aria-label="Search"
                  className="surface-hover grid h-9 w-9 place-items-center rounded-full"
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>
                <select
                  aria-label="App Language"
                  value={lang}
                  onChange={(e) => setLang(e.target.value as AppLang)}
                  className="h-8 rounded-full border border-black/[0.1] bg-transparent px-2.5 text-[11px] font-semibold outline-none dark:border-white/[0.14]"
                >
                  {APP_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#0e171c] text-white">
                      {l.short}
                    </option>
                  ))}
                </select>
                <ThemeToggle compact />
                <NavLink
                  to="/settings"
                  aria-label="Account & Settings"
                  className="surface-hover grid h-9 w-9 place-items-center rounded-full"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-6 w-6 rounded-full object-cover ring-1 ring-black/15 dark:ring-white/20"
                    />
                  ) : (
                    <UserIcon className="h-[18px] w-[18px]" />
                  )}
                </NavLink>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  className="surface-hover grid h-9 w-9 place-items-center rounded-full"
                >
                  {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </header>
        )}

        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-[1200] bg-black/55 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <nav
              aria-label="Mobile menu"
              className="absolute right-3 top-[max(4rem,env(safe-area-inset-top))] w-72 max-w-[calc(100vw-1.5rem)] rounded-[28px] border border-black/[0.1] bg-[#f8f9fa] p-4 dark:border-white/[0.12] dark:bg-[#0e171c]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between border-b border-black/[0.08] pb-3 dark:border-white/[0.1]">
                <NavLink
                  to="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 min-w-0"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-black/15 dark:ring-white/20"
                    />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#0b141a] text-xs font-bold text-white dark:bg-white dark:text-[#081014]">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{displayName}</div>
                    <div className="text-[11px] text-muted font-medium">
                      Tap to edit profile -&gt;
                    </div>
                  </div>
                </NavLink>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-full p-1.5 text-muted hover:text-[#0b141a] dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ul className="space-y-1 max-h-[65dvh] overflow-y-auto pr-1">
                {NAV.map((n) => (
                  <li key={n.to}>
                    <NavLink
                      to={n.to}
                      end={n.end}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex h-10 items-center gap-3 rounded-full px-3.5 text-xs font-semibold transition-colors',
                          isActive
                            ? 'bg-[#0b141a] text-white dark:bg-white dark:text-[#081014]'
                            : 'text-[#3f4e57] hover:bg-black/[0.05] dark:text-[#8b9ca6] dark:hover:bg-white/[0.06]',
                        )
                      }
                    >
                      <n.icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1 truncate">{t((n as any).key ?? n.label, n.label)}</span>
                      {n.to === '/saved' && savedCount > 0 && (
                        <span className="rounded-full bg-black/10 px-2 py-0.5 text-[10px] dark:bg-white/15">
                          {savedCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        )}

        <main
          id="main"
          className={cn(
            'flex-1 w-full max-w-full overflow-x-hidden',
            fullBleed
              ? 'relative'
              : 'px-3 pb-24 pt-2 sm:px-6 lg:px-8 lg:pb-10 lg:pt-6',
          )}
        >
          <AutoPageTranslator />
          {children}
        </main>
      </div>

      {/* Locate U UI Minimal Docked Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-[1100] border-t border-black/[0.09] bg-[#f8f9fa] pb-[max(0.45rem,var(--safe-bottom))] pt-1.5 dark:border-white/[0.11] dark:bg-[#081014] lg:hidden pointer-events-auto"
      >
        <ul className="mx-auto flex w-full max-w-lg items-center justify-around px-1">
          {MOBILE_NAV.map((n) => (
            <li key={n.to} className="flex-1 text-center min-w-0">
              <NavLink
                to={n.to}
                end={n.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex h-12 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] transition-colors px-1',
                    isActive
                      ? 'font-bold text-[#0b141a] dark:text-white'
                      : 'font-medium text-[#647580] hover:text-[#0b141a] dark:text-[#7d8f99] dark:hover:text-white',
                  )
                }
              >
                <n.icon className="h-[19px] w-[19px] shrink-0" />
                <span className="truncate max-w-[58px] leading-none">{t((n as any).key ?? n.label, n.label)}</span>
              </NavLink>
            </li>
          ))}
          <li className="flex-1 text-center min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={cn(
                'flex h-12 w-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] transition-colors px-1',
                mobileMenuOpen
                  ? 'font-bold text-[#0b141a] dark:text-white'
                  : 'font-medium text-[#647580] hover:text-[#0b141a] dark:text-[#7d8f99] dark:hover:text-white',
              )}
            >
              <Menu className="h-[19px] w-[19px] shrink-0" />
              <span className="truncate max-w-[58px] leading-none">{t('more', 'More')}</span>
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
