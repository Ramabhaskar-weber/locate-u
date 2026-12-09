import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface WeatherMeta {
  label: string;
  Icon: LucideIcon;
  skyBadge: string;
  gradient: string;
  effect: 'sun' | 'stars' | 'rain' | 'storm' | 'fog' | 'clouds';
}

export type TimePhase = 'dawn' | 'morning' | 'afternoon' | 'sunset' | 'night';

export function getTimePhase(hour: number, isDay?: boolean): TimePhase {
  if (isDay === false && (hour >= 19 || hour < 5)) return 'night';
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 19.5) return 'sunset';
  return 'night';
}

export function getWeatherTheme(code: number, isDay = true, localHour?: number): WeatherMeta {
  const hour = typeof localHour === 'number' ? localHour : new Date().getHours();
  const phase = getTimePhase(hour, isDay);
  const night = phase === 'night' || !isDay;

  // Severe / Precipitation overrides
  if (code >= 95) {
    return {
      label: 'Thunderstorm',
      Icon: CloudLightning,
      skyBadge: 'Storm Sky',
      gradient: 'linear-gradient(135deg, #0b1020 0%, #1e1b4b 52%, #3b2667 100%)',
      effect: 'storm',
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      label: code >= 65 || code === 82 ? 'Heavy Rain' : 'Rain Showers',
      Icon: CloudRain,
      skyBadge: night ? 'Rainy Night' : 'Rainy Sky',
      gradient: night
        ? 'linear-gradient(135deg, #09111a 0%, #162938 55%, #1f3b4d 100%)'
        : 'linear-gradient(135deg, #162836 0%, #24465c 55%, #37617a 100%)',
      effect: 'rain',
    };
  }
  if (code >= 51 && code <= 57) {
    return {
      label: 'Light Drizzle',
      Icon: CloudDrizzle,
      skyBadge: night ? 'Misty Rain' : 'Drizzle Sky',
      gradient: night
        ? 'linear-gradient(135deg, #0d1722 0%, #1e3142 55%, #2b4459 100%)'
        : 'linear-gradient(135deg, #243b4a 0%, #3a5a6e 55%, #51768c 100%)',
      effect: 'rain',
    };
  }
  if (code === 45 || code === 48) {
    return {
      label: 'Misty / Foggy',
      Icon: CloudFog,
      skyBadge: 'Hazy Mist',
      gradient: night
        ? 'linear-gradient(135deg, #121a24 0%, #243240 55%, #364758 100%)'
        : 'linear-gradient(135deg, #334155 0%, #4e6076 55%, #6b7d91 100%)',
      effect: 'fog',
    };
  }
  if (code === 3) {
    return {
      label: 'Overcast',
      Icon: Cloud,
      skyBadge: night ? 'Cloudy Night' : 'Cloudy Sky',
      gradient: night
        ? 'linear-gradient(135deg, #0d1520 0%, #1c2838 55%, #2a394c 100%)'
        : 'linear-gradient(135deg, #27384c 0%, #3e536b 55%, #556c85 100%)',
      effect: 'clouds',
    };
  }

  const isPartly = code === 1 || code === 2;
  const label = isPartly ? 'Partly Cloudy' : night ? 'Clear Night' : 'Clear Sky';
  const Icon = isPartly ? (night ? CloudMoon : CloudSun) : night ? Moon : Sun;

  if (phase === 'dawn') {
    return {
      label,
      Icon,
      skyBadge: 'Dawn Sky',
      gradient: 'linear-gradient(135deg, #1b2540 0%, #5c3a5e 52%, #c97b53 100%)',
      effect: isPartly ? 'clouds' : 'sun',
    };
  }
  if (phase === 'morning') {
    return {
      label,
      Icon,
      skyBadge: 'Morning Sky',
      gradient: 'linear-gradient(135deg, #0d3b66 0%, #0e639c 55%, #2d9cdb 100%)',
      effect: isPartly ? 'clouds' : 'sun',
    };
  }
  if (phase === 'afternoon') {
    return {
      label,
      Icon,
      skyBadge: 'Afternoon Sky',
      gradient: 'linear-gradient(135deg, #0b3559 0%, #0969a8 52%, #1d90c7 100%)',
      effect: isPartly ? 'clouds' : 'sun',
    };
  }
  if (phase === 'sunset') {
    return {
      label,
      Icon,
      skyBadge: 'Golden Sunset',
      gradient: 'linear-gradient(135deg, #1c193b 0%, #7a2e4d 52%, #d9753b 100%)',
      effect: 'sun',
    };
  }

  return {
    label,
    Icon,
    skyBadge: 'Starry Night',
    gradient: 'linear-gradient(135deg, #050a14 0%, #0f1c33 52%, #1b2d4d 100%)',
    effect: 'stars',
  };
}

export function windCompass(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return '';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export function aqiInfo(aqi: number | null): { label: string; advice: string; pillClass: string } {
  if (aqi === null) {
    return { label: 'N/A', advice: 'Air quality reading unavailable.', pillClass: 'bg-black/10 text-muted' };
  }
  if (aqi <= 50) {
    return { label: 'Good', advice: 'Clean fresh air, great for outdoor walks.', pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
  }
  if (aqi <= 100) {
    return { label: 'Moderate', advice: 'Acceptable air quality for most travelers.', pillClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
  }
  if (aqi <= 150) {
    return { label: 'Sensitive', advice: 'Sensitive groups should limit long outdoor exertion.', pillClass: 'bg-orange-500/15 text-orange-800 dark:text-orange-300' };
  }
  return { label: 'Poor', advice: 'Consider wearing a mask on busy roads and limiting outdoor time.', pillClass: 'bg-red-500/15 text-red-700 dark:text-red-300' };
}

export function uvInfo(uv: number | null): { label: string; advice: string } {
  if (uv === null) return { label: '--', advice: 'UV index unavailable.' };
  if (uv < 3) return { label: 'Low', advice: 'Minimal sun protection needed.' };
  if (uv < 6) return { label: 'Moderate', advice: 'Sunglasses and light sunscreen recommended.' };
  if (uv < 8) return { label: 'High', advice: 'Wear sunglasses, cap, and SPF 30+ outdoors.' };
  return { label: 'Very High', advice: 'Avoid midday direct sun (12-3 PM); hydrate frequently.' };
}

export function travelAdvice(tempC: number, feelsLikeC: number, rainPct: number | null, code: number): { title: string; tip: string; bestWindow: string } {
  if (code >= 95) {
    return {
      title: 'Storm Alert',
      tip: 'Thunderstorms active nearby. Avoid two-wheelers, book a covered cab, and stay indoors until lightning clears.',
      bestWindow: 'Wait until storm passes',
    };
  }
  if ((rainPct !== null && rainPct >= 50) || (code >= 51 && code <= 82)) {
    return {
      title: 'Rain Gear Needed',
      tip: 'Carry an umbrella or light rain jacket, prefer cabs/covered autos, and allow extra travel time.',
      bestWindow: 'Check hourly breaks below',
    };
  }
  if (tempC >= 36 || feelsLikeC >= 39) {
    return {
      title: 'Warm / High Heat',
      tip: 'Carry water, wear breathable cotton, and schedule temple darshan or sightseeing early morning or evening.',
      bestWindow: '6:00 AM - 9:30 AM & after 5:30 PM',
    };
  }
  if (tempC <= 16) {
    return {
      title: 'Cool & Crisp',
      tip: 'Pack a light jacket or shawl for early morning temple visits and breezy evening rides.',
      bestWindow: '9:00 AM - 5:00 PM',
    };
  }
  return {
    title: 'Ideal Travel Weather',
    tip: 'Pleasant conditions for temple visits, coastal walks, street food exploring, and two-wheeler rides.',
    bestWindow: 'All day (especially sunrise & sunset)',
  };
}
