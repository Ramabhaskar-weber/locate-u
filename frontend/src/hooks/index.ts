import { useCallback, useEffect, useRef, useState } from 'react';
import { useMap } from '@/stores/map';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return;
    const h = () => setM(mq.matches);
    h();
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [q]);
  return m;
}


async function resolveLiveAreaName(lat: number, lon: number): Promise<{ areaName: string; fullAddress: string } | null> {
  // 1) Try Locate U backend reverse-city
  try {
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
    const r = await fetch(`${apiBase}/fares/reverse-city?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`);
    if (r.ok) {
      const d = await r.json();
      const area = d?.area || d?.locality || '';
      const city = d?.city || d?.state || '';
      const label = d?.label || [area, city].filter(Boolean).join(', ');
      if (label) return { areaName: label, fullAddress: label };
    }
  } catch {}

  // 2) Fast free client-side fallback (BigDataCloud - exact Indian town/village/mandal)
  try {
    const r = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(6)}&longitude=${lon.toFixed(6)}&localityLanguage=en`
    );
    if (r.ok) {
      const d = await r.json();
      const parts = [d.locality, d.city && d.city !== d.locality ? d.city : '', d.principalSubdivision].filter(Boolean);
      if (parts.length) {
        const shortName = parts.slice(0, 2).join(', ');
        return { areaName: shortName, fullAddress: parts.join(', ') };
      }
    }
  } catch {}

  return null;
}

export type GeoStatus = 'idle' | 'prompt' | 'locating' | 'granted' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

/**
 * Current location — requested only on an explicit user action. Coordinates
 * stay in memory on this device and are never sent anywhere unless the user
 * chooses an action that needs them (e.g. reverse geocoding, nearby search).
 */
export function useGeolocation() {
  const setUser = useMap((s) => s.setUser);
  const setUserArea = useMap((s) => s.setUserArea);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const lastGeoKey = useRef<string>('');

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unsupported');
      return;
    }
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => {
        if (p.state === 'denied') setStatus('denied');
        else if (p.state === 'prompt') setStatus('prompt');
        p.onchange = () => setStatus(p.state === 'denied' ? 'denied' : p.state === 'granted' ? 'granted' : 'prompt');
      })
      .catch(() => undefined);
    return () => {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  const syncPosition = useCallback(
    (pos: GeolocationPosition) => {
      const { latitude: lat, longitude: lon, accuracy } = pos.coords;
      setStatus('granted');
      setUser({ lat, lon, accuracy, at: pos.timestamp });
      const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
      if (key !== lastGeoKey.current) {
        lastGeoKey.current = key;
        resolveLiveAreaName(lat, lon).then((res) => {
          if (res?.areaName) setUserArea(res.areaName, res.fullAddress);
        });
      }
    },
    [setUser, setUserArea],
  );

  const locate = useCallback(
    (opts: { watch?: boolean } = {}) =>
      new Promise<GeolocationPosition | null>((resolve) => {
        if (!('geolocation' in navigator)) {
          setStatus('unsupported');
          setError('This browser does not support location services.');
          resolve(null);
          return;
        }
        setStatus('locating');
        setError(null);
        const fail = (e: GeolocationPositionError) => {
          const map: Record<number, [GeoStatus, string]> = {
            1: ['denied', 'Location permission was denied. You can enable it in your browser site settings.'],
            2: ['unavailable', 'Your position could not be determined. Check that location services are on.'],
            3: ['timeout', 'Finding your location took too long. Try again, ideally outdoors or with Wi-Fi on.'],
          };
          const [st, msg] = map[e.code] ?? ['unavailable', e.message];
          setStatus(st);
          setError(msg);
          resolve(null);
        };
        const o = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };

        if (opts.watch) {
          if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
          let resolved = false;
          watchId.current = navigator.geolocation.watchPosition(
            (pos) => {
              syncPosition(pos);
              if (!resolved) {
                resolved = true;
                resolve(pos);
              }
            },
            fail,
            o,
          );
          return;
        }

        // Brief high-accuracy refinement (up to 4.5s) so coarse Wi-Fi fixes tighten to real GPS
        let bestPos: GeolocationPosition | null = null;
        let settled = false;
        let tempWatch: number | null = null;
        const finish = (pos: GeolocationPosition | null) => {
          if (settled) return;
          settled = true;
          if (tempWatch != null) navigator.geolocation.clearWatch(tempWatch);
          resolve(pos);
        };
        const timer = window.setTimeout(() => finish(bestPos), 4500);
        tempWatch = navigator.geolocation.watchPosition(
          (pos) => {
            if (!bestPos || pos.coords.accuracy <= bestPos.coords.accuracy) {
              bestPos = pos;
              syncPosition(pos);
            }
            if (pos.coords.accuracy <= 50) {
              window.clearTimeout(timer);
              finish(pos);
            }
          },
          (err) => {
            window.clearTimeout(timer);
            if (bestPos) finish(bestPos);
            else fail(err);
          },
          o,
        );
      }),
    [syncPosition],
  );

  const stop = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  return { status, error, locate, stop };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function useInstallPrompt() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches,
  );
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    const done = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', h);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', h);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  const install = useCallback(async () => {
    if (!evt) return false;
    await evt.prompt();
    const r = await evt.userChoice;
    setEvt(null);
    return r.outcome === 'accepted';
  }, [evt]);
  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
  return { canInstall: !!evt, installed, install, isIOS };
}

export function useHotkey(key: string, fn: (e: KeyboardEvent) => void, opts: { meta?: boolean } = {}) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (opts.meta) {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === key) {
          e.preventDefault();
          ref.current(e);
        }
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === key) {
        ref.current(e);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [key, opts.meta]);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

