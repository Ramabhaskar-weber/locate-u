import { Crosshair, Map as MapIcon, Navigation } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Circle, CircleMarker, MapContainer, TileLayer, useMap as useLeafletMap } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { useGeolocation } from '@/hooks';
import { api } from '@/lib/api';
import { useMap } from '@/stores/map';

function RecenterMiniMap({ lat, lon, zoom }: { lat: number; lon: number; zoom: number }) {
  const map = useLeafletMap();
  useEffect(() => {
    map.setView([lat, lon], zoom, { animate: true });
  }, [lat, lon, zoom, map]);
  return null;
}

export function HomeLiveMapCard() {
  const navigate = useNavigate();
  const geo = useGeolocation();
  const mapUser = useMap((s) => s.user);
  const [liveAddress, setLiveAddress] = useState('');

  const lat = mapUser?.lat ?? 16.9891;
  const lon = mapUser?.lon ?? 82.2475;
  const zoom = mapUser ? 16 : 13;

  useEffect(() => {
    if (!mapUser) return;
    let cancelled = false;
    api.reverse(mapUser.lat, mapUser.lon, { zoom: 18 })
      .then((res) => {
        if (!cancelled && res?.data?.result?.display_name) {
          setLiveAddress(res.data.result.display_name);
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [mapUser?.lat, mapUser?.lon]);

  return (
    <div className="rounded-3xl border border-black/10 dark:border-white/15 bg-black/[0.06] dark:bg-white/10 p-4 sm:p-5 backdrop-blur-xl shadow-xl space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
          <Navigation className="h-4 w-4" /> Your Live Location Map
        </span>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${mapUser ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300' : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'}`}>
          {mapUser ? `● GPS ±${Math.round(mapUser.accuracy || 20)}m` : 'Tap Detect GPS'}
        </span>
      </div>

      <div className="relative h-52 w-full overflow-hidden rounded-2xl border border-black/10 dark:border-white/15 bg-slate-900">
        <MapContainer center={[lat, lon]} zoom={zoom} zoomControl={false} attributionControl={false} className="h-full w-full z-0">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <RecenterMiniMap lat={lat} lon={lon} zoom={zoom} />
          {mapUser?.accuracy && (
            <Circle center={[lat, lon]} radius={Math.min(mapUser.accuracy, 400)} pathOptions={{ color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.15, weight: 1 }} />
          )}
          <CircleMarker center={[lat, lon]} radius={8} pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }} />
        </MapContainer>
        <div className="pointer-events-none absolute bottom-2 left-2 right-2 rounded-xl bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-white backdrop-blur-md border border-black/10 dark:border-white/10 truncate">
          {mapUser ? (liveAddress || `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E`) : 'Showing default area — tap Detect GPS for your exact pin'}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => geo.locate({ watch: true })}
          disabled={geo.status === 'locating'}
          className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-white text-slate-950 text-xs font-bold hover:bg-slate-100 transition"
        >
          <Crosshair className={`h-3.5 w-3.5 ${geo.status === 'locating' ? 'animate-spin' : ''}`} />
          {geo.status === 'locating' ? 'Locating...' : mapUser ? 'Refresh Live GPS' : 'Detect Live GPS'}
        </button>
        <button
          type="button"
          onClick={() => navigate('/map')}
          className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-slate-900 dark:text-white text-xs font-bold hover:bg-brand-500 transition"
        >
          <MapIcon className="h-3.5 w-3.5" /> Open Full Map
        </button>
      </div>
    </div>
  );
}
