import { useState } from 'react';
import {
  Compass, Volume2, Mic, RotateCcw, Wallet, Paperclip, X, FileText,
  PhoneCall,
  Utensils,
  Hotel,
  Bot,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  Search,
  Droplet,
  Fuel,
  Car,
  Crosshair,
  CheckCircle2,
  MapPin,
  Clock
} from 'lucide-react';
import { Card, Glass, Segmented } from '@/components/ui';
import { useMap } from '@/stores/map';
import { useProfile } from '@/stores/profile';
import { toast } from '@/stores/toast';
import { useNavigate } from 'react-router-dom';
import { useGeolocation } from '@/hooks';
import { api } from '@/lib/api';
import { formatDistance, haversineKm } from '@/lib/geo';
import {
  ATTRACTIONS,
  FOOD_SPOTS,
  STAYS,
  PUBLIC_UTILITIES,
  EMERGENCY_CONTACTS
} from '@/lib/travelEngine';

type HubTab = 'attractions' | 'food' | 'stays' | 'utilities' | 'ai' | 'sos';
type UtilityFilter = 'all' | 'toilets' | 'petrol' | 'hospitals' | 'water' | 'atm' | 'police';

function formatChatInline(text: string) {
  return text.split('\n').map((line, li) => {
    const cleanLine = line.replace(/^#{1,3}\s+/, '');
    const parts = cleanLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={li} className="block mb-1 last:mb-0">
        {parts.map((part, pi) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={pi} className="font-semibold text-slate-900 dark:text-white">{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={pi} className="rounded bg-black/[0.06] dark:bg-white/10 px-1 py-0.5 text-[11px]">{part.slice(1, -1)}</code>;
          }
          return <span key={pi}>{part}</span>;
        })}
      </span>
    );
  });
}
export default function ExploreHubPage() {
  const user = useMap((s) => s.user);
  const geo = useGeolocation();
  const [tab, setTab] = useState<HubTab>('attractions');
  const [search, setSearch] = useState('');
  const [utilityFilter, setUtilityFilter] = useState<UtilityFilter>('all');
  
  const [aiDays, setAiDays] = useState<'1' | '3' | 'weekend'>('3');
  const [chatInput, setChatInput] = useState('');
  const [listeningMic, setListeningMic] = useState(false);

  const saveChat = (msgs: Array<{ sender: 'user' | 'ai'; text: string }>) => {
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(msgs.slice(-30))); } catch {}
    return msgs;
  };

  const startVoiceInput = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { toast('Voice input works best in Chrome/Android', { tone: 'info' }); return; }
    const rec = new SR();
    rec.lang = 'en-IN';
    setListeningMic(true);
    rec.onresult = (ev: any) => {
      const txt = ev.results?.[0]?.[0]?.transcript || '';
      if (txt) setChatInput((prev) => (prev ? prev + ' ' + txt : txt));
      setListeningMic(false);
    };
    rec.onerror = (err: any) => { setListeningMic(false); toast('Mic error: ' + (err?.error || 'Allow microphone permission in browser'), { tone: 'error' }); };
    rec.onend = () => setListeningMic(false);
    toast('Listening... speak now', { tone: 'info' }); rec.start();
  };
  const [chatLoading, setChatLoading] = useState(false);
  const [chatAttachment, setChatAttachment] = useState<{ name: string; mime: string; dataUrl: string } | null>(null);

  const handleChatFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      alert('Please choose an image or PDF under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setChatAttachment({
        name: file.name,
        mime: file.type || 'image/jpeg',
        dataUrl: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };
  const [livePlaces, setLivePlaces] = useState<Array<{ name: string; display_name: string; lat: number; lon: number; kind?: string }>>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveQueryLabel, setLiveQueryLabel] = useState('');

  const runLiveSearch = async (queryText: string, categoryHint: string) => {
    const clean = queryText.trim();
    if (!clean) return;
    setLiveLoading(true);
    setLiveQueryLabel(clean);
    const fullQ = clean.toLowerCase().includes(categoryHint) || categoryHint === 'all' ? clean : `${categoryHint} ${clean}`;
    let found: Array<{ name: string; display_name: string; lat: number; lon: number; kind?: string }> = [];
    try {
      const res = await api.search(fullQ, { country: 'in' });
      found = (res?.data?.results || []).map((r: any) => ({
        name: r.name || r.display_name?.split(',')[0] || clean,
        display_name: r.display_name || '',
        lat: r.lat,
        lon: r.lon,
        kind: categoryHint,
      }));
    } catch { /* fallback below */ }
    if (found.length === 0) {
      try {
        const ph = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(fullQ + ' India')}&limit=8`).then((r) => r.json());
        found = (ph?.features || []).filter((f: any) => f?.geometry?.coordinates).map((f: any) => {
          const pr = f.properties || {};
          return {
            name: pr.name || pr.street || clean,
            display_name: [pr.name, pr.street, pr.city || pr.town || pr.village, pr.state, pr.country].filter(Boolean).join(', '),
            lat: f.geometry.coordinates[1],
            lon: f.geometry.coordinates[0],
            kind: pr.osm_value || categoryHint,
          };
        });
      } catch { /* ignore */ }
    }
    setLivePlaces(found);
    setLiveLoading(false);
  };

  const runLiveNearby = async (category: string) => {
    const lat = user?.lat ?? 16.9891;
    const lon = user?.lon ?? 82.2475;
    setLiveLoading(true);
    setLiveQueryLabel(`Nearby ${category} (5 km)`);
    try {
      const res = await api.nearby(lat, lon, category, 5000);
      const items = (res?.data?.items || []).map((it: any) => ({
        name: it.name || category,
        display_name: it.address || `${it.category || category} near your location`,
        lat: it.lat,
        lon: it.lon,
        kind: it.category || category,
      }));
      setLivePlaces(items);
    } catch {
      setLivePlaces([]);
    } finally {
      setLiveLoading(false);
    }
  };
  const CHAT_KEY = 'locate_u:ai_chat_history:v1';
  const navigate = useNavigate();
  const addExpense = useProfile((st) => st.addExpense);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'user' | 'ai'; text: string }>>(() => { try { const raw = localStorage.getItem(CHAT_KEY); if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed) && parsed.length) return parsed; } } catch {} return [
    { sender: 'ai', text: 'Namaste! I am your Locate U AI Travel Assistant. Ask me about must-see tourist spots, famous local foods, best seasons to visit, or festival timings anywhere in India!' }
  ]; });

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!chatInput.trim() && !chatAttachment) || chatLoading) return;
    const q = chatInput.trim() || 'Analyze this attached ticket / bill / photo and extract all key details.';
    const activeAtt = chatAttachment;
    setChatAttachment(null);
    setChatMessages((prev) => saveChat([...prev, { sender: 'user' as const, text: activeAtt ? ("[Attached: " + activeAtt.name + "]\n" + q) : q }]));
    setChatInput('');
    setChatLoading(true);

    const origin = user || { lat: 16.9891, lon: 82.2475 };
    try {
      const aiRes = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, history: chatMessages.slice(-8), lat: origin.lat, lon: origin.lon, attachment_base64: activeAtt?.dataUrl, attachment_mime: activeAtt?.mime, attachment_name: activeAtt?.name }),
      }).then((r) => (r.ok ? r.json() : null));
      if (aiRes?.reply && aiRes.provider !== 'local-fallback') {
        setChatMessages((prev) => saveChat([...prev, { sender: 'ai' as const, text: aiRes.reply }]));
        setChatLoading(false);
        return;
      }
    } catch { /* fallback below */ }
    const cleaned = q
      .replace(/^(where is|where are|find|show me|locate|how to reach|tell me about|what is|best places in|food in|hotels in)\s+/i, '')
      .trim() || q;

    let placeHit: { name: string; display_name: string; lat: number; lon: number } | null = null;
    let wikiSummary = '';
    let weatherLine = '';

    try {
      const res = await api.search(cleaned, { country: 'in' });
      const r0 = res?.data?.results?.[0];
      if (r0) placeHit = { name: r0.name || cleaned, display_name: r0.display_name || '', lat: r0.lat, lon: r0.lon };
    } catch { /* fallback */ }

    if (!placeHit) {
      try {
        const ph = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(cleaned + ' India')}&limit=3`).then((r) => r.json());
        const f0 = ph?.features?.[0];
        if (f0?.geometry?.coordinates) {
          const pr = f0.properties || {};
          placeHit = {
            name: pr.name || cleaned,
            display_name: [pr.name, pr.street, pr.city || pr.town || pr.village, pr.state, pr.country].filter(Boolean).join(', '),
            lat: f0.geometry.coordinates[1],
            lon: f0.geometry.coordinates[0],
          };
        }
      } catch { /* ignore */ }
    }

    if (placeHit) {
      try {
        const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${placeHit.lat}&longitude=${placeHit.lon}&current=temperature_2m,wind_speed_10m`).then((r) => r.json());
        if (w?.current) weatherLine = `🌤️ Current Weather: ${Math.round(w.current.temperature_2m)}°C (Wind ${Math.round(w.current.wind_speed_10m)} km/h)`;
      } catch { /* ignore */ }
    }

    try {
      const wk = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleaned)}`).then((r) => r.ok ? r.json() : null);
      if (wk?.extract) wikiSummary = wk.extract.slice(0, 260) + (wk.extract.length > 260 ? '...' : '');
    } catch { /* ignore */ }

    let reply = '';
    if (placeHit) {
      const dist = formatDistance(haversineKm(origin, { lat: placeHit.lat, lon: placeHit.lon }));
      reply = [
        `📍 ${placeHit.name} (${dist} from your location)`,
        `Address: ${placeHit.display_name}`,
        weatherLine,
        wikiSummary ? `ℹ️ About: ${wikiSummary}` : '',
        `🗺️ Map: https://locate-u.onrender.com/map?lat=${placeHit.lat}&lon=${placeHit.lon}&z=16&name=${encodeURIComponent(placeHit.name)}`,
        `🚕 Ride: https://locate-u.onrender.com/transport?dest=${encodeURIComponent(placeHit.name)}&lat=${placeHit.lat}&lon=${placeHit.lon}`,
      ].filter(Boolean).join('\n');
    } else if (wikiSummary) {
      reply = `${wikiSummary}\n\nTip: Include a city or landmark name (e.g. "where is SRMT Mall Kakinada") for exact coordinates & ride links!`;
    } else {
      reply = `I couldn't find an exact match for "${q}". Try adding the city or area name (e.g. "SRMT Mall Kakinada", "Bhimavaram food courts", or "hotels near Tirupati").`;
    }

    setChatMessages((prev) => saveChat([...prev, { sender: 'ai' as const, text: reply }]));
    setChatLoading(false);
  };

  const filteredAttractions = ATTRACTIONS.filter(
    (a) => a.name.toLowerCase().includes(search.toLowerCase()) || a.district.toLowerCase().includes(search.toLowerCase()) || a.state.toLowerCase().includes(search.toLowerCase())
  );
  const filteredFood = FOOD_SPOTS.filter(
    (f) => f.name.toLowerCase().includes(search.toLowerCase()) || f.city.toLowerCase().includes(search.toLowerCase()) || f.specialty.toLowerCase().includes(search.toLowerCase())
  );
  const filteredStays = STAYS.filter(
    (s) => s.name.toLowerCase().includes(search.toLowerCase()) || s.location.toLowerCase().includes(search.toLowerCase())
  );
  const filteredUtilities = PUBLIC_UTILITIES.filter((u) => {
    const matchesCategory = utilityFilter === 'all' || u.category === utilityFilter;
    const matchesSearch = u.name.toLowerCase().includes(search.toLowerCase()) || u.address.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Glass className="p-6 sm:p-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-600 dark:text-brand-300">
              <Sparkles className="h-3.5 w-3.5" /> All-in-One Travel Companion
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Travel & Tourist Guide
            </h1>
            <p className="mt-1 text-sm text-muted sm:text-base">
              Discover iconic tourist attractions, local food, verified stays, public utilities & AI trip itineraries.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-1">
            {user ? (
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="font-semibold">GPS Location Active</div>
                  <div className="font-mono text-[11px] opacity-80">{user.lat.toFixed(4)}°N, {user.lon.toFixed(4)}°E</div>
                </div>
              </div>
            ) : (
              <button
                onClick={() => geo.locate()}
                disabled={geo.status === 'locating'}
                className="flex items-center gap-2 rounded-2xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 active:scale-95"
              >
                <Crosshair className={`h-4 w-4 ${geo.status === 'locating' ? 'animate-spin' : ''}`} />
                <span>{geo.status === 'locating' ? 'Finding GPS...' : 'Detect Exact Live Location'}</span>
              </button>
            )}
          </div>
        </div>
      </Glass>

      <div className="flex justify-center overflow-x-auto pb-2">
        <Segmented
          label="Explore tabs"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'attractions', label: 'Attractions', icon: <Compass className="h-4 w-4" /> },
            { value: 'food', label: 'Food & Dining', icon: <Utensils className="h-4 w-4" /> },
            { value: 'stays', label: 'Stays & Hotels', icon: <Hotel className="h-4 w-4" /> },
            { value: 'utilities', label: 'Public Utilities', icon: <Droplet className="h-4 w-4" /> },
            { value: 'ai', label: 'AI Trip Planner', icon: <Bot className="h-4 w-4" /> },
            { value: 'sos', label: 'Emergency SOS', icon: <ShieldAlert className="h-4 w-4" /> },
          ]}
        />
      </div>

      {tab === 'attractions' && (
        <Card title="Famous Attractions & Heritage Spots" subtitle="Curated destinations across Andhra Pradesh and India." icon={<Compass className="h-5 w-5" />}>
          <div className="mb-4">
            <input
              type="text"
              placeholder="Search by monument, beach, or district (e.g. Kakinada, Hampi, Hyderabad)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-2xl border border-black/10 bg-black/[0.02] py-2.5 px-4 text-sm focus:border-brand-500 focus:outline-none dark:border-white/10 dark:bg-white/[0.04]"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {filteredAttractions.map((a) => (
              <div key={a.id} className="flex flex-col justify-between rounded-3xl border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">{a.category} · {a.district}</span>
                      <h3 className="text-base font-bold">{a.name}</h3>
                    </div>
                    <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-medium dark:bg-white/10">{a.bestTime}</span>
                  </div>
                  <p className="mt-2 text-xs text-muted leading-relaxed">{a.description}</p>
                </div>
                <div className="mt-4 pt-3 border-t hairline flex items-center justify-between text-xs font-medium">
                  <span className="text-emerald-600 dark:text-emerald-400">✨ {a.famousFor}</span>
                  <a href={`/transport?dest=${encodeURIComponent(a.name + ', ' + a.district)}`} className="text-brand-600 hover:underline dark:text-brand-300">
                    Ride here (1-Click) →
                  </a>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'food' && (
        <Card title="Food Discovery System" subtitle="Famous regional dining, Andhra messes, iconic sweets & cafes." icon={<Utensils className="h-5 w-5" />}>
          <div className="mb-4">
            <input
              type="text"
              placeholder="Filter food by name or city (e.g. Subbayya, Kaja, Biryani, Idli)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-2xl border border-black/10 bg-black/[0.02] py-2 px-4 text-xs focus:outline-none dark:border-white/10 dark:bg-white/[0.04]"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFood.map((f) => (
              <div key={f.id} className="flex flex-col justify-between rounded-3xl border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-brand-600/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600 dark:text-brand-300">{f.type}</span>
                    <span className="text-xs font-bold text-muted">{f.priceRange}</span>
                  </div>
                  <h3 className="mt-2 font-bold text-base">{f.name}</h3>
                  <p className="text-xs text-muted font-medium">{f.city}</p>
                  <p className="mt-2 text-xs text-muted leading-relaxed">{f.specialty}</p>
                </div>

                <a
                  href={`/transport?dest=${encodeURIComponent(f.name + ', ' + f.city)}`}
                  className="mt-4 flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-xs font-semibold text-white hover:bg-brand-700 transition"
                >
                  <Car className="h-3.5 w-3.5" />
                  <span>Compare & Ride Here</span>
                </a>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'stays' && (
        <Card title="Stay & Accommodation Explorer" subtitle="Verified budget lodges, government beach resorts & homestays." icon={<Hotel className="h-5 w-5" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            {filteredStays.map((s) => (
              <div key={s.id} className="flex flex-col justify-between rounded-3xl border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-brand-600 dark:text-brand-400">{s.type}</span>
                    <span className="font-extrabold text-sm">{s.pricePerNight}</span>
                  </div>
                  <h3 className="mt-1 font-bold text-base">{s.name}</h3>
                  <p className="text-xs text-muted">{s.location}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {s.amenities.map((am) => (
                      <span key={am} className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] text-muted dark:bg-white/10">✓ {am}</span>
                    ))}
                  </div>
                </div>
                <div className="mt-5 flex gap-2">
                  <a href={s.bookingUrl} target="_blank" rel="noopener noreferrer" className="flex-1 flex h-8 items-center justify-center gap-1 rounded-xl bg-brand-600 text-xs font-semibold text-white hover:bg-brand-700">
                    <span>Book Stay</span> <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href={`/transport?dest=${encodeURIComponent(s.name + ', ' + s.location)}`} className="flex-1 flex h-8 items-center justify-center gap-1 rounded-xl bg-black/5 text-xs font-semibold hover:bg-black/10 dark:bg-white/10">
                    <Car className="h-3 w-3" /> <span>Ride Here</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'utilities' && (
        <Card title="Public Utility Finder" subtitle="Clean public restrooms, fuel/EV stations, 24/7 hospitals, ATMs and clean water points." icon={<Droplet className="h-5 w-5" />}>
          <div className="mb-4 flex flex-wrap gap-2">
            <button onClick={() => setUtilityFilter('all')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'all' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>All Facilities</button>
            <button onClick={() => setUtilityFilter('toilets')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'toilets' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>🚻 Clean Toilets</button>
            <button onClick={() => setUtilityFilter('petrol')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'petrol' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>⛽ Fuel & EV</button>
            <button onClick={() => setUtilityFilter('hospitals')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'hospitals' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>🏥 24/7 Hospitals</button>
            <button onClick={() => setUtilityFilter('water')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'water' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>💧 RO Water ATMs</button>
            <button onClick={() => setUtilityFilter('atm')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'atm' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>🏧 ATMs</button>
            <button onClick={() => setUtilityFilter('police')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${utilityFilter === 'police' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>🚓 Police Assistance</button>
          </div>

          <div className="mb-4">
            <input
              type="text"
              placeholder="Search utility by name or location (e.g. Swachh Bharat, GGH, Indian Oil, SBI)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-2xl border border-black/10 bg-black/[0.02] py-2 px-4 text-xs focus:outline-none dark:border-white/10 dark:bg-white/[0.04]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredUtilities.map((u) => (
              <div key={u.id} className="flex flex-col justify-between rounded-3xl border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                        {u.category.toUpperCase()} · {u.city}
                      </span>
                      <h4 className="font-bold text-base mt-0.5">{u.name}</h4>
                      <p className="text-xs text-muted flex items-center gap-1 mt-1">
                        <MapPin className="h-3 w-3" /> {u.address}
                      </p>
                    </div>
                    {u.rating && (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {u.rating}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center gap-2 text-xs text-muted">
                    <Clock className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                    <span>{u.timings}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {u.facilities.map((fac) => (
                      <span key={fac} className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] text-muted dark:bg-white/10">
                        ✓ {fac}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t hairline flex gap-2">
                  <a
                    href={`/transport?dest=${encodeURIComponent(u.name + ', ' + u.address)}`}
                    className="flex-1 flex h-8 items-center justify-center gap-1 rounded-xl bg-brand-600 text-[11px] font-semibold text-slate-900 dark:text-white hover:bg-brand-700 transition"
                  >
                    <Car className="h-3 w-3" /> <span>Ride Here</span>
                  </a>
                  <a
                    href={`/map?q=${encodeURIComponent(u.name + ' ' + u.city)}`}
                    className="flex h-8 px-3 items-center justify-center rounded-xl bg-black/5 text-[11px] font-semibold hover:bg-black/10 dark:bg-white/10"
                  >
                    <span>Map ↗</span>
                  </a>
                  {u.phone && (
                    <a
                      href={`tel:${u.phone}`}
                      className="flex h-8 px-3 items-center justify-center gap-1 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <PhoneCall className="h-3 w-3" /> <span>Call</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'ai' && (
        <div className="space-y-6">
          <Card title="AI Travel Itinerary Generator" subtitle="Generate personalized schedules based on your travel length." icon={<Bot className="h-5 w-5" />}>
            <div className="flex flex-wrap gap-2 mb-4">
              <button onClick={() => setAiDays('1')} className={`px-4 py-2 rounded-2xl text-xs font-semibold ${aiDays === '1' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>1-Day Express</button>
              <button onClick={() => setAiDays('3')} className={`px-4 py-2 rounded-2xl text-xs font-semibold ${aiDays === '3' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>3-Day Deep Dive</button>
              <button onClick={() => setAiDays('weekend')} className={`px-4 py-2 rounded-2xl text-xs font-semibold ${aiDays === 'weekend' ? 'bg-brand-600 text-slate-900 dark:text-white' : 'bg-black/5 dark:bg-white/10'}`}>Weekend Getaway</button>
            </div>
            
            <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.04] space-y-3">
              <h4 className="font-bold text-sm text-brand-600 dark:text-brand-400">✨ Generated Itinerary ({aiDays === '1' ? '1 Day' : aiDays === '3' ? '3 Days' : 'Weekend'}):</h4>
              <ul className="space-y-2 text-xs text-muted">
                <li>• <strong>Morning (8:30 AM):</strong> Breakfast at traditional tiffin stall, followed by Coringa Mangrove Sanctuary boat safari.</li>
                <li>• <strong>Afternoon (1:00 PM):</strong> Authentic banana leaf Andhra bhojanam at Subbayya Gari Hotel.</li>
                <li>• <strong>Evening (4:30 PM):</strong> Coastal breeze and sunset walk at Uppada Beach with a visit to traditional silk weavers.</li>
                <li>• <strong>Night (8:00 PM):</strong> Hot Gottam Kaja sweets from Kotaiah shop and night stroll.</li>
              </ul>
            </div>
          </Card>

          <Card title="AI Travel Assistant (Live Chat)" subtitle="Ask any question or upload train/bus tickets, hotel bills, or landmark photos." icon={<Sparkles className="h-5 w-5" />}>
            <div className="max-h-80 overflow-y-auto space-y-3 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.04]">
              {chatMessages.map((m, i) => {
                const openMatches = Array.from(m.text.matchAll(/\[\[OPEN:([^\]]+)\]\]/g)).map((x) => x[1]);
                const expMatches = Array.from(m.text.matchAll(/\[\[EXPENSE:([^|\]]+)\|([0-9.]+)\|([^\]]+)\]\]/g));
                const cleanText = m.text.replace(/\[\[(OPEN|EXPENSE):[^\]]+\]\]/g, '').trim();
                const labelFor = (path: string) =>
                  path.startsWith('/transport') ? '🚕 Book Ride'
                  : path.startsWith('/map') ? '🗺️ Open Map'
                  : path.startsWith('/discover') ? '🌤️ Weather & Discovery'
                  : path.startsWith('/language') ? '🗣️ Translate Phrases'
                  : path.startsWith('/planner') ? '💼 Wallet & Trips'
                  : 'Open Feature';
                return (
                  <div key={i} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${m.sender === 'user' ? 'bg-brand-600 text-slate-900 dark:text-white shadow-md' : 'bg-black/5 dark:bg-white/10 whitespace-pre-wrap border border-black/10 dark:border-white/10'}`}>
                      {cleanText}
                    </div>
                    {m.sender === 'ai' && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {openMatches.map((route, idx) => (
                          <button key={idx} type="button" onClick={() => navigate(route)} className="rounded-xl bg-cyan-500/20 border border-cyan-400/30 px-2.5 py-1 text-[11px] font-semibold text-cyan-900 dark:text-cyan-200 hover:bg-cyan-500/30 transition">
                            {labelFor(route)}
                          </button>
                        ))}
                        {expMatches.map((em, idx) => (
                          <button
                            key={'e' + idx}
                            type="button"
                            onClick={() => {
                              const cat = (['Transport','Food','Stay','Shopping','Sightseeing','Misc'].includes(em[3].trim()) ? em[3].trim() : 'Misc') as any;
                              addExpense({ title: em[1].trim(), amount: Number(em[2]) || 0, category: cat, paidBy: 'Self' });
                              toast(`Added ₹${em[2]} (${em[1].trim()}) to Travel Wallet!`, { tone: 'success' });
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-500/30 transition"
                          >
                            <Wallet className="h-3 w-3" /> Add ₹{em[2]} to Wallet
                          </button>
                        ))}
                        <button type="button" onClick={() => speakPhrase(cleanText.slice(0, 300), 'en-IN')} className="inline-flex items-center gap-1 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-1 text-[10px] text-muted hover:text-white transition" title="Read aloud">
                          <Volume2 className="h-3 w-3" /> Speak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-3 rounded-2xl border border-cyan-400/25 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-900 dark:text-cyan-200 shadow-sm">
                    <Sparkles className="h-4 w-4 text-cyan-400 animate-spin" />
                    <span className="font-medium">Locate U AI is analyzing</span>
                    <span className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-bounce" />
                    </span>
                  </div>
                </div>
              )}
            </div>

            {chatAttachment && (
              <div className="mt-2.5 inline-flex items-center gap-2 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs">
                {chatAttachment.mime.startsWith('image/') ? (
                  <img src={chatAttachment.dataUrl} alt="Upload preview" className="h-7 w-7 rounded-lg object-cover" />
                ) : (
                  <FileText className="h-4 w-4 text-cyan-800 dark:text-cyan-300" />
                )}
                <span className="max-w-[200px] truncate font-medium text-cyan-900 dark:text-cyan-200">{chatAttachment.name}</span>
                <button type="button" onClick={() => setChatAttachment(null)} className="rounded-full p-0.5 hover:bg-white/10" aria-label="Remove attachment">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {['Plan 2-day trip near me', 'Best food spots nearby', 'Check weather & alerts', 'Telugu phrases for auto'].map((chip) => (
                <button key={chip} type="button" onClick={() => setChatInput(chip)} className="rounded-full bg-black/[0.06] dark:bg-white/10 px-2.5 py-1 text-[11px] text-slate-800 dark:text-slate-200 hover:bg-white/20 transition">
                  {chip}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const init = [{ sender: 'ai' as const, text: 'Started a fresh chat! Ask me anything or upload a ticket, bill, or photo.' }];
                  setChatMessages(saveChat(init));
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-full bg-black/[0.06] dark:bg-white/10 px-2.5 py-1 text-[11px] text-amber-800 dark:text-amber-300 hover:bg-white/20 transition"
              >
                <RotateCcw className="h-3 w-3" /> New Chat
              </button>
            </div>
            <form onSubmit={handleSendChat} className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={startVoiceInput}
                title="Voice input"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${listeningMic ? 'border-red-400 bg-red-500/20 text-red-300 animate-pulse' : 'border-black/10 dark:border-white/15 bg-black/[0.06] dark:bg-white/10 text-cyan-800 dark:text-cyan-300 hover:bg-white/20'}`}
              >
                <Mic className="h-4 w-4" />
              </button>
              <label
                title="Upload train/bus ticket, hotel bill, PDF, or photo"
                className="flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20 transition"
              >
                <Paperclip className="h-4 w-4 text-cyan-300" />
                <span className="hidden sm:inline">Ticket / Photo</span>
                <input type="file" accept="image/*,.pdf" onChange={handleChatFile} className="hidden" />
              </label>
              <input
                type="text"
                placeholder="Ask anything or upload a ticket, hotel bill, or photo..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 h-10 rounded-2xl border border-black/10 bg-black/[0.02] px-4 text-xs focus:outline-none dark:border-white/10 dark:bg-white/[0.04]"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="h-10 rounded-2xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60 transition"
              >
                {chatLoading ? 'Thinking...' : 'Send'}
              </button>
            </form>
          </Card>
        </div>
      )}

      {tab === 'sos' && (
        <Card title="Emergency SOS & Tourist Safety Bar" subtitle="One-tap direct calling for all official emergency services across India." icon={<ShieldAlert className="h-5 w-5" />}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EMERGENCY_CONTACTS.map((em) => (
              <div key={em.number} className="flex flex-col justify-between rounded-3xl border border-red-500/20 bg-red-500/[0.03] p-5 dark:border-red-400/20 dark:bg-red-500/[0.06]">
                <div>
                  <span className="text-2xl font-black text-red-600 dark:text-red-400">{em.number}</span>
                  <h4 className="mt-1 font-bold text-sm">{em.label}</h4>
                  <p className="mt-1 text-xs text-muted">{em.desc}</p>
                </div>
                <a href={`tel:${em.number}`} className="mt-4 flex h-9 items-center justify-center gap-2 rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-700">
                  <PhoneCall className="h-3.5 w-3.5" /> Call {em.number} Now
                </a>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}















