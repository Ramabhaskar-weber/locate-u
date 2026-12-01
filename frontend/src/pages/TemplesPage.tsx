import { Car, Crosshair, MapPin, Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card } from '@/components/ui';
import { useGeolocation } from '@/hooks';
import { useOpenOnMap } from '@/hooks/useOpenOnMap';
import { api } from '@/lib/api';
import { formatDistance, haversineKm } from '@/lib/geo';
import { useMap } from '@/stores/map';

interface TempleItem {
  name: string;
  location: string;
  state: string;
  lat: number;
  lon: number;
  deity: string;
  timings: string;
  photo?: string;
}

const FEATURED_TEMPLES: TempleItem[] = [
  {
    name: 'Sri Venkateswara Temple (Tirumala)',
    location: 'Tirupati',
    state: 'Andhra Pradesh',
    lat: 13.6833,
    lon: 79.3472,
    deity: 'Lord Venkateswara (Balaji)',
    timings: '3:00 AM – 11:30 PM',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Tirumala_090615.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
  },
  {
    name: 'Arunachaleswarar Temple (Arunachalam)',
    location: 'Tiruvannamalai',
    state: 'Tamil Nadu',
    lat: 12.2319,
    lon: 79.0677,
    deity: 'Lord Shiva (Agni Lingam)',
    timings: '5:30 AM – 9:30 PM',
    photo: 'https://www.tamilnadutourism.com/uploads/attractions/banners/bd546c5c-204a-4b5a-8287-9da6b45b5679.webp',
  },
  {
    name: 'Meenakshi Amman Temple',
    location: 'Madurai',
    state: 'Tamil Nadu',
    lat: 9.9195,
    lon: 78.1193,
    deity: 'Goddess Meenakshi & Sundareswarar',
    timings: '5:00 AM – 12:30 PM, 4:00 PM – 9:30 PM',
    photo: 'https://i.natgeofe.com/n/b9e9b8d1-fa08-4b90-96bb-310cace03847/meenakshi-amman-temple-india.jpg',
  },
  {
    name: 'Shri Kedarnath Temple',
    location: 'Rudraprayag',
    state: 'Uttarakhand',
    lat: 30.7352,
    lon: 79.0669,
    deity: 'Lord Shiva (Jyotirlinga)',
    timings: '4:00 AM – 9:00 PM (May – Nov)',
    photo: 'https://badrinath-kedarnath.gov.in/Assets/image/k3.jpg',
  },
];

const ICONIC_INDIA_TEMPLES: TempleItem[] = [
  { name: 'Annavaram Satyanarayana Swamy Temple', location: 'Annavaram, Kakinada', state: 'Andhra Pradesh', lat: 17.2816, lon: 82.4017, deity: 'Lord Satyanarayana', timings: '5:00 AM – 9:00 PM' },
  { name: 'Kanaka Durga Temple', location: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5153, lon: 80.6061, deity: 'Goddess Kanaka Durga', timings: '4:00 AM – 10:00 PM' },
  { name: 'Simhachalam Varaha Lakshmi Narasimha', location: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.7664, lon: 83.2505, deity: 'Lord Narasimha', timings: '6:30 AM – 9:00 PM' },
  { name: 'Srisailam Mallikarjuna Jyotirlinga', location: 'Srisailam', state: 'Andhra Pradesh', lat: 16.0735, lon: 78.8687, deity: 'Lord Shiva & Bhramaramba', timings: '4:30 AM – 10:00 PM' },
  { name: 'Draksharamam Bheemeswara Temple', location: 'Draksharamam', state: 'Andhra Pradesh', lat: 16.7933, lon: 82.0622, deity: 'Lord Shiva (Pancharama)', timings: '6:00 AM – 8:30 PM' },
  { name: 'Kashi Vishwanath Temple', location: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3109, lon: 83.0107, deity: 'Lord Shiva (Jyotirlinga)', timings: '3:00 AM – 11:00 PM' },
  { name: 'Brihadeeswarar Big Temple', location: 'Thanjavur', state: 'Tamil Nadu', lat: 10.7828, lon: 79.1318, deity: 'Lord Shiva (UNESCO)', timings: '6:00 AM – 8:30 PM' },
  { name: 'Sri Jagannath Temple', location: 'Puri', state: 'Odisha', lat: 19.8049, lon: 85.8179, deity: 'Lord Jagannath', timings: '5:00 AM – 11:00 PM' },
  { name: 'Somnath Jyotirlinga Temple', location: 'Veraval', state: 'Gujarat', lat: 20.8880, lon: 70.4012, deity: 'Lord Shiva', timings: '6:00 AM – 9:30 PM' },
  { name: 'Ramanathaswamy Temple', location: 'Rameswaram', state: 'Tamil Nadu', lat: 9.2881, lon: 79.3174, deity: 'Lord Shiva', timings: '5:00 AM – 9:00 PM' },
  { name: 'Sri Harmandir Sahib (Golden Temple)', location: 'Amritsar', state: 'Punjab', lat: 31.6200, lon: 74.8765, deity: 'Guru Granth Sahib', timings: 'Open 24 Hours' },
  { name: 'Vaishno Devi Bhawan', location: 'Katra', state: 'Jammu & Kashmir', lat: 33.0308, lon: 74.9490, deity: 'Mata Vaishno Devi', timings: 'Open 24 Hours' },
];

export default function TemplesPage() {
  const navigate = useNavigate();
  const openOnMap = useOpenOnMap();
  const mapUser = useMap((s) => s.user);
  const geo = useGeolocation();

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [liveTemples, setLiveTemples] = useState<Array<{ name: string; address: string; lat: number; lon: number }>>([]);

  const origin = mapUser || { lat: 16.9891, lon: 82.2475 };

  const searchAllIndiaTemples = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    const fullQ = q.toLowerCase().includes('temple') || q.toLowerCase().includes('mandir') ? q : `${q} temple`;
    try {
      const res = await api.search(fullQ, { country: 'in', limit: 12 } as any);
      const items = (res?.data?.results || []).map((r: any) => ({
        name: r.name || q,
        address: r.display_name || 'India',
        lat: r.lat,
        lon: r.lon,
      }));
      setLiveTemples(items);
    } catch {
      setLiveTemples([]);
    } finally {
      setSearching(false);
    }
  };

  const findNearbyTemples = async () => {
    setSearching(true);
    let lat = origin.lat;
    let lon = origin.lon;
    const pos = await geo.locate();
    if (pos) {
      lat = pos.coords.latitude;
      lon = pos.coords.longitude;
    }
    try {
      const res = await api.nearby(lat, lon, 'temple', 8000);
      const items = (res?.data?.items || []).map((it: any) => ({
        name: it.name || 'Nearby Temple',
        address: it.address || 'Temple near your live GPS',
        lat: it.lat,
        lon: it.lon,
      }));
      setLiveTemples(items);
    } catch {
      setLiveTemples([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12 pt-2 w-full overflow-x-hidden">
      <header>
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 border border-amber-400/30 px-3 py-1 text-xs font-semibold text-amber-300 mb-2">
          <Sparkles className="h-3.5 w-3.5" />
          Sacred India · Every Temple Across India
        </div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Temples of India</h1>
        <p className="mt-1 text-sm text-muted">
          Explore India&apos;s most famous shrines or search any village, town, or city temple across India.
        </p>
      </header>

      {/* Live Search Every Temple in India */}
      <Card title="Find Any Temple in India" subtitle="Search by temple name, city, or village—or locate temples near your GPS" icon={<Search className="h-5 w-5" />}>
        <form onSubmit={searchAllIndiaTemples} className="flex flex-col sm:flex-row gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any temple (e.g. Tirupati, Arunachalam, Bhadrachalam, Kakinada temple)..."
            className="flex-1 rounded-2xl border hairline bg-white/10 px-4 py-2.5 text-xs sm:text-sm outline-none"
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="primary" loading={searching} icon={<Search className="h-3.5 w-3.5" />}>
              Search Temples
            </Button>
            <Button type="button" size="sm" variant="glass" onClick={findNearbyTemples} icon={<Crosshair className="h-3.5 w-3.5 text-emerald-400" />}>
              Nearby GPS
            </Button>
          </div>
        </form>

        {liveTemples.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {liveTemples.map((t, i) => (
              <div key={i} className="flex flex-col justify-between rounded-2xl border hairline bg-white/[0.04] p-3.5 text-xs">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm">{t.name}</h3>
                    <Badge tone="amber">{formatDistance(haversineKm(origin, { lat: t.lat, lon: t.lon }))}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-muted line-clamp-2">{t.address}</p>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="glass" className="flex-1" icon={<MapPin className="h-3.5 w-3.5" />} onClick={() => openOnMap({ kind: 'search', lat: t.lat, lon: t.lon, name: t.name, address: t.address, zoom: 16 })}>
                    Map
                  </Button>
                  <Button size="sm" variant="primary" className="flex-1" icon={<Car className="h-3.5 w-3.5" />} onClick={() => navigate(`/transport?dest=${encodeURIComponent(t.name)}&lat=${t.lat}&lon=${t.lon}`)}>
                    Book Ride
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 4 Featured Sacred Shrines (Real Photos) */}
      <div className="grid gap-4 sm:grid-cols-2">
        {FEATURED_TEMPLES.map((t) => (
          <div key={t.name} className="glass overflow-hidden rounded-3xl border hairline flex flex-col">
            <div className="relative h-52 w-full bg-slate-900">
              <img src={t.photo} alt={t.name} loading="lazy" className="h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">{t.location}, {t.state}</span>
                <h2 className="text-lg font-bold text-white">{t.name}</h2>
              </div>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
              <div className="space-y-1 text-muted">
                <div><strong>Deity:</strong> {t.deity}</div>
                <div><strong>Timings:</strong> {t.timings} · <strong>Distance:</strong> {formatDistance(haversineKm(origin, { lat: t.lat, lon: t.lon }))}</div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="glass" className="flex-1" icon={<MapPin className="h-3.5 w-3.5" />} onClick={() => openOnMap({ kind: 'search', lat: t.lat, lon: t.lon, name: t.name, address: `${t.location}, ${t.state}`, zoom: 15 })}>
                  View on Map
                </Button>
                <Button size="sm" variant="primary" className="flex-1" icon={<Car className="h-3.5 w-3.5" />} onClick={() => navigate(`/transport?dest=${encodeURIComponent(t.name)}&lat=${t.lat}&lon=${t.lon}`)}>
                  Book Ride
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* More Famous Temples Across India */}
      <Card title="Top Pilgrimage &amp; Heritage Temples Across India" subtitle="1-tap map directions and ride booking">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ICONIC_INDIA_TEMPLES.map((t) => (
            <div key={t.name} className="flex flex-col justify-between rounded-2xl border hairline bg-white/[0.03] p-4 text-xs">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-300">{t.state}</span>
                  <span className="text-[11px] text-cyan-300">{formatDistance(haversineKm(origin, { lat: t.lat, lon: t.lon }))}</span>
                </div>
                <h3 className="mt-1 font-bold text-sm">{t.name}</h3>
                <p className="text-[11px] text-muted mt-0.5">{t.location} · {t.deity}</p>
                <p className="text-[11px] text-muted mt-0.5">Timings: {t.timings}</p>
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="glass" className="flex-1" onClick={() => openOnMap({ kind: 'search', lat: t.lat, lon: t.lon, name: t.name, address: `${t.location}, ${t.state}`, zoom: 15 })}>
                  Map
                </Button>
                <Button size="sm" variant="primary" className="flex-1" onClick={() => navigate(`/transport?dest=${encodeURIComponent(t.name)}&lat=${t.lat}&lon=${t.lon}`)}>
                  Ride
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
