import { KavachStatusBar } from '@/components/security/KavachSafetyHub';
import { SmartSuggestionsFeed } from '@/components/home/SmartSuggestionsFeed';
import { HomeWeatherCard, type CustomHomeLocation } from '@/components/home/HomeWeatherCard';
import { HomeLiveMapCard } from '@/components/map/HomeLiveMapCard';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bookmark,
  Car,
  CheckCircle2,
  CloudSun,
  Compass,
  Crosshair,
  Hotel,
  Landmark,
  Languages,
  Map as MapIcon,
  MapPin,
  Mountain,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trees,
  Utensils,
  Wallet,
  Waves,
} from 'lucide-react';
import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card } from '@/components/ui';
import { useGeolocation } from '@/hooks';
import { useOpenOnMap } from '@/hooks/useOpenOnMap';
import { api } from '@/lib/api';
import { listHistory } from '@/lib/db';
import { timeAgo } from '@/lib/format';
import { haversineKm, formatDistance } from '@/lib/geo';
import { useSaved } from '@/stores/saved';
import { useProfile } from '@/stores/profile';
import { useAuth } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { useMap } from '@/stores/map';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const DISCOVERY_PLACES = [
  {
    id: 'coringa-wildlife',
    name: 'Coringa Wildlife Sanctuary',
    category: 'destination',
    subCategory: 'Eco-Tourism & Mangroves',
    region: 'Kakinada, Andhra Pradesh',
    description: 'India second-largest mangrove forest featuring a 2.6 km wooden boardwalk and boat safaris.',
    rating: 4.8,
    lat: 16.8924,
    lon: 82.2858,
    Icon: Trees,
  },
  {
    id: 'araku-valley',
    name: 'Araku Valley & Borra Caves',
    category: 'destination',
    subCategory: 'Hill Station & Heritage',
    region: 'Eastern Ghats, Andhra Pradesh',
    description: 'Misty coffee plantations, waterfalls, and million-year-old stalactite caves.',
    rating: 4.9,
    lat: 18.3273,
    lon: 82.8775,
    Icon: Mountain,
  },
  {
    id: 'uppada-beach',
    name: 'Uppada Golden Beach',
    category: 'destination',
    subCategory: 'Coastal Drive & Silk Town',
    region: 'East Godavari, Andhra Pradesh',
    description: 'Wide sandy shoreline famous for sunrise views and UNESCO-recognized Jamdani handloom sarees.',
    rating: 4.6,
    lat: 17.0862,
    lon: 82.3275,
    Icon: Waves,
  },
  {
    id: 'subbayya-hotel',
    name: 'Subbayya Gari Hotel (Original)',
    category: 'restaurant',
    subCategory: 'Traditional Andhra Bhojanam',
    region: 'Rama Rao Peta, Kakinada',
    description: 'Legendary 1950s banana-leaf feast serving 30+ authentic vegetarian Andhra delicacies.',
    rating: 4.7,
    lat: 16.9891,
    lon: 82.2475,
    Icon: Utensils,
  },
  {
    id: 'grt-grand-kakinada',
    name: 'Grand Kakinada by GRT Hotels',
    category: 'hotel',
    subCategory: '4-Star Business & Leisure Hotel',
    region: 'Cinema Road, Kakinada',
    description: 'Upscale full-service hotel featuring swimming pool, rooftop dining, and spa.',
    rating: 4.6,
    lat: 16.9685,
    lon: 82.2351,
    Icon: Hotel,
  },
  {
    id: 'draksharamam-temple',
    name: 'Draksharamam Bhimeswara Temple',
    category: 'attraction',
    subCategory: 'Pancharama Kshetram',
    region: 'Draksharamam, Konaseema',
    description: '9th-century Eastern Chalukyan architectural marvel with ancient inscriptions.',
    rating: 4.9,
    lat: 16.7933,
    lon: 82.0622,
    Icon: Landmark,
  },
];

const DISTRICT_EXPLORE_CARDS = [
  {
    to: '/temples',
    label: 'Temples',
    sub: 'Temples of India',
    icon: Landmark,
    glow: 'radial-gradient(circle at 50% 0%, rgba(244, 114, 64, 0.34) 0%, transparent 72%)',
    iconBg: 'bg-orange-500/20 text-orange-600 dark:text-orange-300 border-orange-500/30',
  },
  {
    to: '/map',
    label: 'Live Map',
    sub: 'GPS & Pins',
    icon: MapIcon,
    glow: 'radial-gradient(circle at 50% 0%, rgba(114, 96, 255, 0.36) 0%, transparent 72%)',
    iconBg: 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  {
    to: '/transport',
    label: 'Rides',
    sub: 'Auto, Bike & Cab',
    icon: Car,
    glow: 'radial-gradient(circle at 50% 0%, rgba(234, 179, 8, 0.32) 0%, transparent 72%)',
    iconBg: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  {
    to: '/discover',
    label: 'Weather',
    sub: 'Sky & AQI',
    icon: CloudSun,
    glow: 'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.32) 0%, transparent 72%)',
    iconBg: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  {
    to: '/explore',
    label: 'Guide AI',
    sub: 'Food & Stays',
    icon: Sparkles,
    glow: 'radial-gradient(circle at 50% 0%, rgba(192, 132, 252, 0.32) 0%, transparent 72%)',
    iconBg: 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  {
    to: '/language',
    label: 'Voice',
    sub: 'Telugu & Hindi',
    icon: Languages,
    glow: 'radial-gradient(circle at 50% 0%, rgba(52, 211, 153, 0.3) 0%, transparent 72%)',
    iconBg: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
];

const SPOTLIGHT_CARDS = [
  {
    id: 'temples-radar',
    to: '/temples',
    badge: 'Verified Radar',
    eyebrow: 'SACRED BHARAT',
    title: 'Temples of India',
    subtitle: 'Cross-verified temples across all 28 states, towns, and villages with deity filters.',
    cta: 'Open Radar',
    Icon: Landmark,
    bg: 'radial-gradient(120% 90% at 50% 100%, rgba(194, 108, 36, 0.72) 0%, rgba(44, 24, 14, 0.94) 55%, #120d0a 100%)',
  },
  {
    id: 'kavach-shield',
    to: '/settings',
    badge: '24x7 Safety',
    eyebrow: 'TRAVELER PROTECTION',
    title: 'Locate U Kavach',
    subtitle: 'One-tap 112/1363/1091 SOS, Safe Arrival timer, live-share kill switch & encrypted notes.',
    cta: 'Open Kavach',
    Icon: ShieldCheck,
    bg: 'radial-gradient(120% 90% at 50% 100%, rgba(99, 78, 232, 0.72) 0%, rgba(26, 22, 58, 0.94) 55%, #0e0e18 100%)',
  },
  {
    id: 'fare-guard',
    to: '/transport',
    badge: 'Zero Overcharge',
    eyebrow: 'SMART TRANSPORT HUB',
    title: 'Fair Fare & Scam Guard',
    subtitle: 'Check honest Rs./km auto, bike & cab estimates and city safety tips before boarding.',
    cta: 'Check Fares',
    Icon: Car,
    bg: 'radial-gradient(120% 90% at 50% 100%, rgba(16, 156, 118, 0.68) 0%, rgba(14, 42, 38, 0.94) 55%, #0a1414 100%)',
  },
  {
    id: 'explore-india',
    to: '/india',
    badge: '28 States, 8 UTs',
    eyebrow: 'ALL-INDIA ATLAS',
    title: 'Explore Incredible India',
    subtitle: 'Offline-ready regional explorer for heritage circuits, beaches, hills & local cuisine.',
    cta: 'Browse States',
    Icon: Compass,
    bg: 'radial-gradient(120% 90% at 50% 100%, rgba(217, 70, 95, 0.68) 0%, rgba(48, 16, 28, 0.94) 55%, #140b10 100%)',
  },
];

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [gpsLocationLabel, setGpsLocationLabel] = useState<string>('');
  const customLocation = useMap((s) => s.pinnedLocation);
  const setGlobalPinnedLocation = useMap((s) => s.setPinnedLocation);
  const handleSetCustomLocation = (loc: CustomHomeLocation | null) => {
    setGlobalPinnedLocation(loc);
  };
  const navigate = useNavigate();
  const openOnMap = useOpenOnMap();
  const geo = useGeolocation();
  const mapUser = useMap((s) => s.user);
  useEffect(() => {
    if (mapUser?.areaName) setGpsLocationLabel(mapUser.areaName);
  }, [mapUser?.areaName]);
  const saved = useSaved((s) => s.items);
  const { profile } = useProfile();
  const authUser = useAuth((s) => s.user);
  const units = useSettings((s) => s.units);

  const activeUserName = authUser?.display_name || profile.name || 'Traveler';
  const activeOrigin = customLocation
    ? { lat: customLocation.lat, lon: customLocation.lon }
    : mapUser || { lat: 16.9891, lon: 82.2475 };

  useEffect(() => {
    if (!mapUser) return;
    let active = true;
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    fetch(`${apiBase}/fares/reverse-city?lat=${mapUser.lat.toFixed(6)}&lon=${mapUser.lon.toFixed(6)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.ok) return;
        const label = d.label || [d.area, d.city].filter(Boolean).join(', ') || '';
        if (label) setGpsLocationLabel(label);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mapUser]);

  const coverage = useQuery({
    queryKey: ['india-coverage'],
    queryFn: () => api.coverage(),
    staleTime: 60_000,
  });
  const c = coverage.data?.data;

  const historyQuery = useQuery({
    queryKey: ['recent-history'],
    queryFn: () => listHistory(5),
    staleTime: 10_000,
  });
  const recentPlaces = historyQuery.data ?? [];

  const enrichedPlaces = useMemo(() => {
    return DISCOVERY_PLACES.map((item) => ({
      ...item,
      distKm: haversineKm(activeOrigin, { lat: item.lat, lon: item.lon }),
    })).sort((a, b) => a.distKm - b.distKm);
  }, [activeOrigin]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    navigate(`/map?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 lg:space-y-6 pb-8 overflow-x-clip">
      <KavachStatusBar />

      {/* Mobile Compact District-Style Search Bar (< 1024px) */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex items-center gap-2 rounded-full border border-black/[0.1] bg-[#f5f5f7] px-3.5 py-1.5 dark:border-white/[0.12] dark:bg-[#151620] lg:hidden"
      >
        <Search className="h-4 w-4 shrink-0 text-muted" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search temples, places, rides, food..."
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1c1c1e] text-white active:scale-95 transition dark:bg-white dark:text-[#0b0b10]"
          aria-label="Search"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {/* Desktop Matte Hero Card (>= 1024px) */}
      <section className="relative hidden overflow-hidden rounded-[32px] border border-white/[0.11] bg-[#12131b] p-8 xl:p-10 text-[#f4f7f9] lg:block">
        <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0b0b10] px-3.5 py-1.5 text-xs font-semibold text-[#f4f7f9]">
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                {greeting()}, {activeUserName}
              </span>

              {mapUser || customLocation ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {customLocation
                    ? `Location - ${customLocation.label}`
                    : gpsLocationLabel
                    ? `Live GPS - ${gpsLocationLabel}`
                    : `Live GPS (${mapUser?.lat.toFixed(3)} N, ${mapUser?.lon.toFixed(3)} E)`}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => geo.locate()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.16] bg-transparent px-3.5 py-1.5 text-xs font-semibold text-[#d0d9df] transition hover:bg-white/[0.06] hover:text-white"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Detect Current Location
                </button>
              )}
            </div>

            <h1 className="text-4xl font-extrabold tracking-[-0.035em] xl:text-5xl leading-[1.08] text-white">
              Discover Places, Temples &amp;{' '}
              <span className="text-[#9aa3b5]">Smart Rides Across India</span>
            </h1>

            <p className="max-w-xl text-[15px] leading-relaxed text-[#9aa3b5]">
              Check live weather, scan every village or city temple with verified pins, guard street auto fares, or pre-fill rides on Rapido, Ola, Uber, and Namma Yatri.
            </p>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-row items-center gap-2 rounded-full border border-white/[0.14] bg-[#0b0b10] p-2 pl-5"
            >
              <div className="flex flex-1 items-center gap-2.5">
                <Search className="h-4 w-4 shrink-0 text-[#9aa3b5]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search any area, temple, restaurant, hotel, or city..."
                  className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-[#6b7280] outline-none"
                />
              </div>
              <Button
                type="submit"
                size="md"
                className="rounded-full !bg-white !text-[#081014] hover:!bg-[#e6ecf0] font-semibold px-6"
                icon={<ArrowRight className="h-4 w-4" />}
              >
                Explore
              </Button>
            </form>
          </div>

          <div className="lg:col-span-5">
            <HomeLiveMapCard />
          </div>
        </div>
      </section>

      {/* District-Style "Explore" 3-Column Tinted Grid */}
      <section aria-label="Explore Locate U" className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[20px] sm:text-2xl font-extrabold tracking-[-0.03em]">Explore</h2>
          <div className="flex items-center gap-1.5 lg:hidden">
            <Link
              to="/india"
              className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-[#f5f5f7] px-2.5 py-1 text-[11px] font-semibold dark:border-white/[0.1] dark:bg-[#151620]"
            >
              <Compass className="h-3 w-3" /> India
            </Link>
            <Link
              to="/planner"
              className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-[#f5f5f7] px-2.5 py-1 text-[11px] font-semibold dark:border-white/[0.1] dark:bg-[#151620]"
            >
              <Wallet className="h-3 w-3" /> Wallet
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-6">
          {DISTRICT_EXPLORE_CARDS.map((cat) => (
            <Link
              key={cat.to}
              to={cat.to}
              style={{ backgroundImage: cat.glow }}
              className="group relative flex flex-col items-center justify-center overflow-hidden rounded-[22px] border border-black/[0.08] bg-[#f5f5f7] px-2 py-4 text-center active:scale-[0.96] transition dark:border-white/[0.09] dark:bg-[#14151e]"
            >
              <div
                className={`grid h-11 w-11 place-items-center rounded-2xl border ${cat.iconBg}`}
              >
                <cat.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-2.5 text-[13px] font-bold leading-tight tracking-[-0.015em]">
                {cat.label}
              </h3>
              <p className="mt-0.5 text-[10px] text-muted line-clamp-1 hidden sm:block">
                {cat.sub}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* District-Style "In the spotlight" Horizontal Peek Carousel */}
      <section aria-label="In the spotlight" className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[20px] sm:text-2xl font-extrabold tracking-[-0.03em]">
            In the spotlight
          </h2>
          <span className="text-[11px] font-medium text-muted lg:hidden">Swipe -&gt;</span>
        </div>

        <div className="-mx-3.5 flex gap-3.5 overflow-x-auto px-3.5 pb-1 snap-x snap-mandatory no-scrollbar lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {SPOTLIGHT_CARDS.map((card) => (
            <Link
              key={card.id}
              to={card.to}
              style={{ background: card.bg }}
              className="group relative flex min-h-[255px] w-[78vw] max-w-[288px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[26px] border border-white/[0.14] p-4.5 p-5 text-white active:scale-[0.98] transition lg:w-auto lg:max-w-none"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full border border-white/20 bg-black/40 px-3 py-1 text-[11px] font-bold text-white">
                  {card.badge}
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-white/10 text-white">
                  <card.Icon className="h-4 w-4" />
                </span>
              </div>

              <div className="my-4 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">
                  {card.eyebrow}
                </div>
                <h3 className="text-xl font-extrabold leading-tight tracking-[-0.03em] text-white">
                  {card.title}
                </h3>
                <p className="text-xs leading-relaxed text-white/80 line-clamp-3">
                  {card.subtitle}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-white/15 pt-3 text-xs font-bold text-white">
                <span>{card.cta}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Live Local Weather */}
      <HomeWeatherCard
        coords={activeOrigin}
        hasGps={!!mapUser}
        locationLabel={gpsLocationLabel}
        customLocation={customLocation}
        onSetCustomLocation={handleSetCustomLocation}
        onDetectGps={() => geo.locate()}
      />

      {/* Mobile Live Map Preview Card */}
      <div className="lg:hidden">
        <HomeLiveMapCard />
      </div>

      {/* Quick Pinned Saved Places */}
      {saved.length > 0 && (
        <Card
          icon={<Bookmark className="h-5 w-5" />}
          title="Your Saved Places"
          subtitle="Synced offline & ready for 1-tap map pin or ride booking"
          action={
            <Link
              to="/saved"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-black/[0.12] px-3 text-xs font-semibold hover:bg-black/[0.04] dark:border-white/[0.14] dark:hover:bg-white/[0.06]"
            >
              View All ({saved.length})
            </Link>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {saved.slice(0, 4).map((place) => {
              const dist = haversineKm(activeOrigin, { lat: place.lat, lon: place.lon });
              return (
                <div
                  key={place.id}
                  className="flex flex-col justify-between rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#14151e]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-bold leading-snug line-clamp-1">{place.name}</h3>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-muted">
                        {formatDistance(dist, units)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted line-clamp-1">
                      {place.address || `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`}
                    </p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        openOnMap({
                          kind: 'saved',
                          lat: place.lat,
                          lon: place.lon,
                          name: place.name,
                          address: place.address || '',
                          zoom: 15,
                        })
                      }
                      className="flex h-8 items-center justify-center gap-1 rounded-full border border-black/[0.14] text-[11px] font-semibold hover:bg-black/[0.04] dark:border-white/[0.16] dark:hover:bg-white/[0.06]"
                    >
                      <MapPin className="h-3 w-3" /> Pin
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/transport?dest=${encodeURIComponent(place.name)}&lat=${place.lat}&lon=${place.lon}`)
                      }
                      className="flex h-8 items-center justify-center gap-1 rounded-full bg-[#1c1c1e] text-[11px] font-semibold text-white dark:bg-white dark:text-[#081014]"
                    >
                      <Car className="h-3 w-3" /> Ride
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <SmartSuggestionsFeed />

      <Card
        icon={<Navigation className="h-5 w-5" />}
        title="Explore Nearby Destinations, Food & Stays"
        subtitle={
          customLocation
            ? `Sorted by distance from ${customLocation.label}`
            : mapUser
            ? `Sorted by live distance from ${gpsLocationLabel || `${mapUser.lat.toFixed(3)} N, ${mapUser.lon.toFixed(3)} E`}`
            : 'Sorted around Kakinada center - tap your location at top for live GPS distance'
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enrichedPlaces.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#14151e]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-black/[0.08] bg-[#f8f9fa] text-[#0b141a] dark:border-white/[0.1] dark:bg-[#0b0b10] dark:text-[#f4f7f9]">
                      <item.Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        {item.subCategory}
                      </span>
                      <h3 className="text-sm font-bold tracking-[-0.015em]">{item.name}</h3>
                    </div>
                  </div>
                  <Badge tone="amber" className="shrink-0">
                    <Star className="h-3 w-3 fill-current" /> {item.rating}
                  </Badge>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">{item.description}</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                  <span className="font-semibold text-[#0b141a] dark:text-[#f4f7f9]">
                    {formatDistance(item.distKm, units)} away
                  </span>
                  <span>{item.region}</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-black/[0.08] pt-3 dark:border-white/[0.1]">
                <button
                  type="button"
                  onClick={() =>
                    openOnMap({
                      kind: 'search',
                      lat: item.lat,
                      lon: item.lon,
                      name: item.name,
                      address: item.region,
                      zoom: 14,
                    })
                  }
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-black/[0.14] bg-transparent text-xs font-semibold text-[#0b141a] transition hover:bg-black/[0.04] dark:border-white/[0.16] dark:text-[#f4f7f9] dark:hover:bg-white/[0.06]"
                >
                  <MapPin className="h-3.5 w-3.5" /> Map Pin
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/transport?dest=${encodeURIComponent(item.name)}&lat=${item.lat}&lon=${item.lon}`)
                  }
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#1c1c1e] text-xs font-semibold text-white transition hover:bg-[#2c2c30] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
                >
                  <Car className="h-3.5 w-3.5" /> Book Ride
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {(recentPlaces.length > 0 || saved.length > 0 || c) && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Recently Viewed Places" subtitle="Tap any place to re-open on the map">
            {recentPlaces.length === 0 ? (
              <p className="text-xs text-muted">Search or pin a place on the map to see it here.</p>
            ) : (
              <div className="space-y-2">
                {recentPlaces.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => navigate(`/map?q=${encodeURIComponent(h.label)}`)}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl border border-black/[0.06] bg-[#f1f3f6] px-3.5 py-2.5 text-left text-xs transition hover:border-black/20 dark:border-white/[0.08] dark:bg-[#14151e] dark:hover:border-white/25"
                  >
                    <span className="font-semibold truncate">{h.label}</span>
                    <span className="shrink-0 text-[11px] text-muted">{timeAgo(new Date(h.at).getTime())}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title="India Dataset Coverage" subtitle="Verified offline-ready regional dataset">
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#14151e]">
                <div className="text-xl font-extrabold tracking-tight">{c?.states ?? 28}</div>
                <div className="mt-0.5 text-muted">States</div>
              </div>
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#14151e]">
                <div className="text-xl font-extrabold tracking-tight">{c?.union_territories ?? 8}</div>
                <div className="mt-0.5 text-muted">Union Territories</div>
              </div>
              <Link
                to="/saved"
                className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 transition hover:border-black/25 dark:border-white/[0.1] dark:bg-[#14151e] dark:hover:border-white/25"
              >
                <div className="text-xl font-extrabold tracking-tight">{saved.length}</div>
                <div className="mt-0.5 text-muted">Saved Places</div>
              </Link>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
