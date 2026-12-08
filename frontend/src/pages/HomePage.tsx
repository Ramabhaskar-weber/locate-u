import { KavachStatusBar } from '@/components/security/KavachSafetyHub';
import { SmartSuggestionsFeed } from '@/components/home/SmartSuggestionsFeed';
import { HomeLiveMapCard } from '@/components/map/HomeLiveMapCard';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Compass,
  Crosshair,
  Map as MapIcon,
  MapPin,
  Search,
  Car,
  Utensils,
  Bot,
  Sparkles,
  Languages,
  Settings,
  Hotel,
  Navigation,
  CheckCircle2,
  Star,
  Trees,
  Mountain,
  Waves,
  Landmark,
} from 'lucide-react';
import { useState, useMemo } from 'react';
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

const QUICK_CATEGORIES = [
  { to: '/india', label: 'Explore Destinations', sub: '28 States & 8 UTs', icon: Compass },
  { to: '/map', label: 'Live Maps', sub: 'OpenStreetMap & GPS', icon: MapIcon },
  { to: '/explore?tab=stays', label: 'Hotels', sub: 'Resorts & Homestays', icon: Hotel },
  { to: '/explore?tab=food', label: 'Restaurants', sub: 'Local Mess & Dining', icon: Utensils },
  { to: '/transport', label: 'Transport', sub: 'Rapido, Ola & Uber', icon: Car },
  { to: '/explore', label: 'Travel Guide', sub: 'Itineraries & Events', icon: Bot },
  { to: '/language', label: 'Language Assistant', sub: 'Telugu & Hindi Speech', icon: Languages },
  { to: '/settings', label: 'My Account', sub: 'Profile & Phone Login', icon: Settings },
];

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const openOnMap = useOpenOnMap();
  const geo = useGeolocation();
  const mapUser = useMap((s) => s.user);
  const saved = useSaved((s) => s.items);
  const { profile } = useProfile();
  const authUser = useAuth((s) => s.user);
  const units = useSettings((s) => s.units);

  const activeUserName = authUser?.display_name || profile.name || 'Traveler';
  const activeOrigin = mapUser || { lat: 16.9891, lon: 82.2475 };

  const coverage = useQuery({
    queryKey: ['india-coverage'],
    queryFn: () => api.coverage(),
    staleTime: 60_000,
  });
  const c = coverage.data?.data;

  const historyQuery = useQuery({
    queryKey: ['recent-history'],
    queryFn: () => listHistory(4),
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
    <div className="mx-auto max-w-6xl space-y-6 pb-12 w-full max-w-full overflow-x-hidden">
      <KavachStatusBar />

      {/* Locate U UI Matte Hero Card */}
      <section className="relative overflow-hidden rounded-[32px] border border-white/[0.11] bg-[#0e171c] p-6 sm:p-10 text-[#f4f7f9]">
        <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#081014] px-3.5 py-1.5 text-xs font-semibold text-[#f4f7f9]">
                <Sparkles className="h-3.5 w-3.5 text-[#8b9ca6]" />
                {greeting()}, {activeUserName}
              </span>

              {mapUser ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Live GPS ({mapUser.lat.toFixed(3)} N, {mapUser.lon.toFixed(3)} E)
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

            <h1 className="text-3xl font-extrabold tracking-[-0.035em] sm:text-5xl leading-[1.08] text-white">
              Discover Places, Stays &{' '}
              <span className="text-[#8b9ca6]">Smart Rides Across India</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#8b9ca6] sm:text-[15px]">
              Search destinations, iconic restaurants, hotels, and nearby essentials - then pre-fill your ride on Rapido, Ola, or Uber or translate live with local drivers.
            </p>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col gap-2 sm:flex-row sm:items-center rounded-[28px] sm:rounded-full border border-white/[0.14] bg-[#081014] p-2 sm:pl-5"
            >
              <div className="flex flex-1 items-center gap-2.5 px-2 sm:px-0">
                <Search className="h-4 w-4 shrink-0 text-[#8b9ca6]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search places, restaurants, hotels, or coordinates..."
                  className="h-10 min-w-0 flex-1 bg-transparent text-sm sm:text-[15px] text-white placeholder:text-[#647580] outline-none"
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

      {/* Locate U UI Quick Categories */}
      <section aria-label="Quick-access service categories">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {QUICK_CATEGORIES.map((cat) => (
            <Link
              key={cat.to}
              to={cat.to}
              className="group flex flex-col items-center rounded-[24px] border border-black/[0.09] bg-[#f8f9fa] p-4 text-center transition-colors hover:border-black/[0.2] dark:border-white/[0.1] dark:bg-[#0e171c] dark:hover:border-white/[0.22]"
            >
              <div className="grid h-11 w-11 place-items-center rounded-2xl border border-black/[0.08] bg-[#eef1f4] text-[#0b141a] dark:border-white/[0.1] dark:bg-[#081014] dark:text-[#f4f7f9]">
                <cat.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-xs font-bold leading-tight tracking-[-0.015em]">{cat.label}</h3>
              <p className="mt-1 text-[10px] text-muted line-clamp-1">{cat.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      <SmartSuggestionsFeed />

      <Card
        icon={<Navigation className="h-5 w-5" />}
        title="Explore Nearby Destinations, Food & Stays"
        subtitle={
          mapUser
            ? `Sorted by live distance from your GPS (${mapUser.lat.toFixed(3)} N, ${mapUser.lon.toFixed(3)} E)`
            : 'Sorted around Kakinada center - tap Detect Current Location above for live GPS distance'
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enrichedPlaces.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-[24px] border border-black/[0.08] bg-[#f1f3f6] p-4 dark:border-white/[0.1] dark:bg-[#111c22]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-black/[0.08] bg-[#f8f9fa] text-[#0b141a] dark:border-white/[0.1] dark:bg-[#081014] dark:text-[#f4f7f9]">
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
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#0b141a] text-xs font-semibold text-white transition hover:bg-[#16242e] dark:bg-white dark:text-[#081014] dark:hover:bg-[#e6ecf0]"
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
          <Card title="Recently Viewed Places" subtitle="Your local activity history">
            {recentPlaces.length === 0 ? (
              <p className="text-xs text-muted">Search or pin a place on the map to see it here.</p>
            ) : (
              <div className="space-y-2.5">
                {recentPlaces.map((h) => (
                  <div key={h.id} className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 text-xs dark:border-white/[0.09]">
                    <span className="font-semibold truncate">{h.label}</span>
                    <span className="text-muted">{timeAgo(new Date(h.at).getTime())}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="India Dataset Coverage" subtitle="Verified offline-ready regional dataset">
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="text-xl font-extrabold tracking-tight">{c?.states ?? 28}</div>
                <div className="mt-0.5 text-muted">States</div>
              </div>
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="text-xl font-extrabold tracking-tight">{c?.union_territories ?? 8}</div>
                <div className="mt-0.5 text-muted">Union Territories</div>
              </div>
              <div className="rounded-[22px] border border-black/[0.08] bg-[#f1f3f6] p-3.5 dark:border-white/[0.1] dark:bg-[#111c22]">
                <div className="text-xl font-extrabold tracking-tight">{saved.length}</div>
                <div className="mt-0.5 text-muted">Saved Places</div>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
