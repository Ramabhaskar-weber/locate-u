import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18nStore, type AppLang } from '@/stores/i18n';

const origTextMap = new WeakMap<Text, string>();

function loadCache(lang: AppLang): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(`locate-u-tcache-${lang}`) || '{}');
  } catch {
    return {};
  }
}

function saveCache(lang: AppLang, cache: Record<string, string>) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 800) {
      const trimmed: Record<string, string> = {};
      for (const k of keys.slice(-600)) trimmed[k] = cache[k];
      localStorage.setItem(`locate-u-tcache-${lang}`, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(`locate-u-tcache-${lang}`, JSON.stringify(cache));
    }
  } catch {
    // ignore storage quota errors
  }
}

function shouldSkipNode(node: Text): boolean {
  const parent = node.parentElement;
  if (!parent) return true;
  if (parent.closest('script, style, code, pre, svg, select, option, textarea, input, .leaflet-container, [data-no-translate="true"]')) {
    return true;
  }
  const raw = (origTextMap.get(node) ?? node.nodeValue ?? '').trim();
  if (raw.length < 2) return true;
  // Skip pure numbers, coordinates, symbols, or URLs
  if (/^[\d\s.,°′″NSEW:%+\-₹$€£()\/|•·]+$/.test(raw)) return true;
  if (/^https?:\/\//i.test(raw)) return true;
  return false;
}

async function batchTranslate(texts: string[], targetLang: AppLang): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!texts.length || targetLang === 'en') return out;

  const SEP = '\n[[[LU]]]\n';
  for (let i = 0; i < texts.length; i += 20) {
    const chunk = texts.slice(i, i + 20);
    const joined = chunk.join(SEP);
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const translatedJoined = Array.isArray(data?.[0])
          ? data[0].map((seg: unknown[]) => seg?.[0] ?? '').join('')
          : '';
        const parts = translatedJoined.split(/\s*\[\[\[LU\]\]\]\s*/);
        if (parts.length === chunk.length) {
          chunk.forEach((src, idx) => {
            if (parts[idx]?.trim()) out[src] = parts[idx].trim();
          });
          continue;
        }
      }
    } catch {
      // fall through to individual backend/gtx fallback
    }

    // Individual fallback for any split mismatch
    await Promise.all(
      chunk.map(async (src) => {
        try {
          const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(src)}`;
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            const t = Array.isArray(data?.[0]) ? data[0].map((s: unknown[]) => s?.[0] ?? '').join('').trim() : '';
            if (t) out[src] = t;
          }
        } catch {
          // ignore single item failure
        }
      }),
    );
  }
  return out;
}

export function AutoPageTranslator() {
  const lang = useI18nStore((s) => s.lang);
  const { pathname } = useLocation();
  const applyingRef = useRef(false);

  useEffect(() => {
    const root = document.getElementById('main');
    if (!root) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const collectTextNodes = (): Text[] => {
      const nodes: Text[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let cur = walker.nextNode();
      while (cur) {
        const txt = cur as Text;
        if (!shouldSkipNode(txt)) {
          if (!origTextMap.has(txt)) {
            origTextMap.set(txt, txt.nodeValue ?? '');
          }
          nodes.push(txt);
        }
        cur = walker.nextNode();
      }
      return nodes;
    };

    const runTranslation = async () => {
      if (cancelled || applyingRef.current) return;
      const nodes = collectTextNodes();

      if (lang === 'en') {
        applyingRef.current = true;
        for (const n of nodes) {
          const orig = origTextMap.get(n);
          if (orig !== undefined && n.nodeValue !== orig) n.nodeValue = orig;
        }
        applyingRef.current = false;
        return;
      }

      const cache = loadCache(lang);
      const missingSet = new Set<string>();

      applyingRef.current = true;
      for (const n of nodes) {
        const origFull = origTextMap.get(n) ?? n.nodeValue ?? '';
        const trimmed = origFull.trim();
        if (!trimmed) continue;
        const hit = cache[trimmed];
        if (hit) {
          const leading = origFull.match(/^\s*/)?.[0] ?? '';
          const trailing = origFull.match(/\s*$/)?.[0] ?? '';
          const nextVal = `${leading}${hit}${trailing}`;
          if (n.nodeValue !== nextVal) n.nodeValue = nextVal;
        } else {
          missingSet.add(trimmed);
        }
      }
      applyingRef.current = false;

      if (missingSet.size === 0 || cancelled) return;

      const fetched = await batchTranslate(Array.from(missingSet), lang);
      if (cancelled || Object.keys(fetched).length === 0) return;

      const updatedCache = { ...loadCache(lang), ...fetched };
      saveCache(lang, updatedCache);

      applyingRef.current = true;
      for (const n of collectTextNodes()) {
        const origFull = origTextMap.get(n) ?? n.nodeValue ?? '';
        const trimmed = origFull.trim();
        const hit = updatedCache[trimmed];
        if (hit) {
          const leading = origFull.match(/^\s*/)?.[0] ?? '';
          const trailing = origFull.match(/\s*$/)?.[0] ?? '';
          const nextVal = `${leading}${hit}${trailing}`;
          if (n.nodeValue !== nextVal) n.nodeValue = nextVal;
        }
      }
      applyingRef.current = false;
    };

    runTranslation();

    const observer = new MutationObserver(() => {
      if (applyingRef.current || lang === 'en') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        runTranslation();
      }, 150);
    });

    observer.observe(root, { childList: true, subtree: true });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [lang, pathname]);

  return null;
}
