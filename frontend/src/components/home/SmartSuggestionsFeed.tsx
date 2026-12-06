import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Heart,
  X,
  MapPin,
  Car,
  Compass,
  Info,
  Megaphone,
  Check,
} from 'lucide-react';
import { Badge } from '@/components/ui';
import { useOpenOnMap } from '@/hooks/useOpenOnMap';
import { formatDistance, haversineKm } from '@/lib/geo';
import { useMap } from '@/stores/map';
import { useSaved } from '@/stores/saved';
import { useSettings } from '@/stores/settings';

type FeedCategory = 'temple' | 'food' | 'stay' | 'ride' | 'partner';
type FilterTab = 'all' | 'temple' | 'food_stay' | 'ride' | 'partner';

interface SuggestionItem {
  id: string;
  title: string;
  subtitle: string;
  category: FeedCategory;
  sponsored?: boolean;
  partnerName?: string;
  offerTag?: string;
  lat: number;
  lon: number;
  region: string;
  ctaLabel: string;
  ctaType: 'map' | 'ride' | 'temples' | 'explore';
  bestHours: [number, number];
}

const FEED_CATALOG: SuggestionItem[] = [
  {
    id: 'sug-annavaram-darshan',
    title: 'Annavaram Sri Satyanarayana Swamy Temple',
    subtitle: 'Hilltop Ratnagiri shrine with peaceful morning & evening archana.',
    category: 'temple',
    lat: 17.2836,
    lon: 82.4044,
    region: 'Kakinada District, AP',
    ctaLabel: 'View Temple',
    ctaType: 'temples',
    bestHours: [5, 11],
  },
  {
    id: 'sug-subbayya-gari',
    title: 'Subbayya Gari Hotel ? Iconic Andhra Meals',
    subtitle: 'Famous traditional banana-leaf vegetarian thali loved by travelers.',
    category: 'food',
    lat: 16.9661,
    lon: 82.2389,
    region: 'Kakinada, AP',
    ctaLabel: 'Pin on Map',
    ctaType: 'map',
    bestHours: [11, 15],
  },
  {
    id: 'sug-coringa-boat',
    title: 'Coringa Mangrove Boardwalk & Boat Ride',
    subtitle: "India's second-largest mangrove forest, ideal for golden-hour walks.",
    category: 'ride',
    lat: 16.8242,
    lon: 82.3401,
    region: 'East Godavari, AP',
    ctaLabel: 'Book Ride',
    ctaType: 'ride',
    bestHours: [15, 19],
  },
  {
    id: 'sug-partner-yatra-stay',
    title: 'Coastal Heritage Stays ? Up to 20% Off Yatra Bookings',
    subtitle: 'Verified family-friendly AC rooms near Kakinada & Rajahmundry transit.',
    category: 'partner',
    sponsored: true,
    partnerName: 'Locate U Partner Stays',
    offerTag: '20% Off ? Verified',
    lat: 16.9891,
    lon: 82.2475,
    region: 'Coastal Andhra',
    ctaLabel: 'Explore Stays',
    ctaType: 'explore',
    bestHours: [0, 23],
  },
  {
    id: 'sug-draksharamam',
    title: 'Draksharamam Bhimeswara Pancharama Kshetram',
    subtitle: 'Ancient Chola-era Shiva temple with 14th-century inscriptions.',
    category: 'temple',
    lat: 16.7931,
    lon: 82.0631,
    region: 'Konaseema, AP',
    ctaLabel: 'View Temple',
    ctaType: 'temples',
    bestHours: [6, 20],
  },
  {
    id: 'sug-partner-airport-cab',
    title: 'Rajahmundry Airport Express Cab & Auto Pass',
    subtitle: 'Pre-estimated Rapido, Ola & Uber fares with live GPS pickup.',
    category: 'partner',
    sponsored: true,
    partnerName: 'Smart Mobility Partner',
    offerTag: 'Zero Surge Est.',
    lat: 17.1104,
    lon: 81.8182,
    region: 'Rajahmundry Airport (RJA)',
    ctaLabel: 'Check Fares',
    ctaType: 'ride',
    bestHours: [0, 23],
  },
  {
    id: 'sug-kanaka-durga',
    title: 'Kanaka Durga Temple, Indrakeeladri',
    subtitle: 'Sacred Shakti Peetha overlooking the Krishna River.',
    category: 'temple',
    lat: 16.5153,
    lon: 80.6059,
    region: 'Vijayawada, AP',
    ctaLabel: 'View Temple',
    ctaType: 'temples',
    bestHours: [5, 21],
  },
  {
    id: 'sug-stay-konaseema',
    title: 'Konaseema Backwater Eco Cottages',
    subtitle: 'Quiet coconut-grove stays along the Godavari canals.',
    category: 'stay',
    lat: 16.5787,
    lon: 82.0056,
    region: 'Amalapuram, AP',
    ctaLabel: 'Pin on Map',
    ctaType: 'map',
    bestHours: [16, 23],
  },
];

const AFFINITY_KEY = 'locate_u:meta_affinity_v1';
const HIDDEN_KEY = 'locate_u:meta_hidden_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function SmartSuggestionsFeed() {
  const navigate = useNavigate();
  const openOnMap = useOpenOnMap();
  const mapUser = useMap((s) => s.user);
  const savedItems = useSaved((s) => s.items);
  const units = useSettings((s) => s.units);

  const [tab, setTab] = useState<FilterTab>('all');
  const [affinity, setAffinity] = useState<Record<string, number>>(() => readJson(AFFINITY_KEY, {}));
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => readJson(HIDDEN_KEY, []));
  const [whyOpenId, setWhyOpenId] = useState<string | null>(null);

  const origin = mapUser || { lat: 16.9891, lon: 82.2475 };
  const currentHour = new Date().getHours();

  const boostCategory = (cat: FeedCategory, id: string) => {
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setAffinity((prev) => {
      const next = { ...prev, [cat]: (prev[cat] || 0) + 1 };
      try {
        localStorage.setItem(AFFINITY_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage quota */
      }
      return next;
    });
  };

  const hideItem = (id: string) => {
    setHiddenIds((prev) => {
      const next = Array.from(new Set([...prev, id]));
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const ranked = useMemo(() => {
    return FEED_CATALOG.filter((item) => !hiddenIds.includes(item.id))
      .filter((item) => {
        if (tab === 'all') return true;
        if (tab === 'temple') return item.category === 'temple';
        if (tab === 'food_stay') return item.category === 'food' || item.category === 'stay';
        if (tab === 'ride') return item.category === 'ride';
        return item.category === 'partner' || Boolean(item.sponsored);
      })
      .map((item) => {
        const distKm = haversineKm(origin, { lat: item.lat, lon: item.lon });
        const proximityScore = Math.max(0, 45 - Math.min(distKm, 450) / 10);
        const [startH, endH] = item.bestHours;
        const inWindow = currentHour >= startH && currentHour <= endH;
        const timeScore = inWindow ? 22 : 6;
        const interestScore = (affinity[item.category] || 0) * 18;
        const savedBonus = savedItems.length > 0 && item.category === 'temple' ? 10 : 0;
        const sponsorBoost = item.sponsored ? 8 : 0;
        const score = proximityScore + timeScore + interestScore + savedBonus + sponsorBoost;

        const reason = item.sponsored
          ? `Relevant near ${item.region} ? Verified Partner`
          : (affinity[item.category] || 0) > 0
            ? `Because you liked ${item.category} suggestions`
            : inWindow
              ? 'Great timing for this hour near your GPS'
              : `Popular ${formatDistance(distKm, units)} from you`;

        return { ...item, distKm, score, reason };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [origin, currentHour, tab, affinity, hiddenIds, savedItems.length, units]);

  const handleAction = (item: SuggestionItem) => {
    boostCategory(item.category, item.id);
    if (item.ctaType === 'temples') {
      navigate('/temples');
    } else if (item.ctaType === 'ride') {
      navigate(`/transport?dest=${encodeURIComponent(item.title)}&lat=${item.lat}&lon=${item.lon}`);
    } else if (item.ctaType === 'explore') {
      navigate('/explore');
    } else {
      openOnMap({
        kind: 'search',
        lat: item.lat,
        lon: item.lon,
        name: item.title,
        address: item.region,
        zoom: 14,
      });
    }
  };

  return (
    <section
      data-smart-feed="true"
      aria-label="Personalized Suggestions and Partner Offers"
      className="rounded-4xl border border-black/10 bg-[#f5f5f7] p-5 sm:p-6 text-slate-900 shadow-sm transition-all duration-300 dark:border-white/10 dark:bg-[#1c1c1e] dark:text-white"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-2xl bg-[#1c1c1e] text-white shadow-sm dark:bg-white dark:text-slate-900">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              For You &amp; Smart Offers
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Ranked live from your GPS, time of day, and interests ? like or hide cards to tune your feed.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'For You'],
              ['temple', 'Temples'],
              ['food_stay', 'Food & Stays'],
              ['ride', 'Rides'],
              ['partner', 'Sponsored'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                tab === key
                  ? 'bg-[#1c1c1e] text-white shadow-sm dark:bg-white dark:text-slate-900'
                  : 'bg-black/[0.06] text-slate-700 hover:bg-black/[0.11] dark:bg-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.14]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-black/15 p-6 text-center text-xs text-slate-600 dark:border-white/15 dark:text-slate-400">
          All cards in this filter were hidden.{' '}
          <button
            type="button"
            onClick={() => {
              setHiddenIds([]);
              localStorage.removeItem(HIDDEN_KEY);
            }}
            className="font-bold text-slate-900 underline dark:text-white"
          >
            Reset feed
          </button>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ranked.map((item) => {
            const isLiked = Boolean(likedIds[item.id]);
            return (
              <div
                key={item.id}
                className="group relative flex flex-col justify-between rounded-3xl border border-black/10 bg-white p-4 text-slate-900 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-[#2c2c2e] dark:text-white"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.sponsored ? (
                        <Badge tone="amber">
                          <span className="inline-flex items-center gap-1 text-amber-900 dark:text-amber-200">
                            <Megaphone className="h-3 w-3" /> Sponsored
                          </span>
                        </Badge>
                      ) : (
                        <Badge tone="blue">
                          <span className="text-sky-900 dark:text-sky-200">{item.category.toUpperCase()}</span>
                        </Badge>
                      )}
                      {item.offerTag && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                          {item.offerTag}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Why am I seeing this?"
                        onClick={() => setWhyOpenId(whyOpenId === item.id ? null : item.id)}
                        className="grid h-7 w-7 place-items-center rounded-full text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Hide suggestion"
                        onClick={() => hideItem(item.id)}
                        className="grid h-7 w-7 place-items-center rounded-full text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {whyOpenId === item.id && (
                    <div className="mt-2 rounded-2xl bg-black/[0.05] px-3 py-2 text-[11px] text-slate-700 dark:bg-white/10 dark:text-slate-200">
                      {item.reason}
                    </div>
                  )}

                  <h3 className="mt-2.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 dark:text-slate-300">
                    {item.subtitle}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t hairline">
                  <div className="mb-2.5 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatDistance(item.distKm, units)} away
                    </span>
                    <span className="truncate max-w-[140px]">{item.region}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAction(item)}
                      className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#1c1c1e] px-3 text-xs font-bold text-white transition hover:bg-black active:scale-[0.98] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                    >
                      {item.ctaType === 'ride' ? (
                        <Car className="h-3.5 w-3.5" />
                      ) : item.ctaType === 'map' ? (
                        <MapPin className="h-3.5 w-3.5" />
                      ) : (
                        <Compass className="h-3.5 w-3.5" />
                      )}
                      {item.ctaLabel}
                    </button>

                    <button
                      type="button"
                      onClick={() => boostCategory(item.category, item.id)}
                      aria-label="More like this"
                      className={`flex h-8 items-center gap-1 rounded-2xl border px-2.5 text-xs font-semibold transition ${
                        isLiked
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                          : 'border-black/10 bg-black/[0.04] text-slate-700 hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.08] dark:text-slate-200'
                      }`}
                    >
                      {isLiked ? <Check className="h-3.5 w-3.5" /> : <Heart className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
