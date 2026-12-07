import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api, setAuthToken } from '@/lib/api';
import type { User } from '@/lib/schemas';

interface OtpVerifyInput {
  email?: string;
  phone_number?: string;
  country_code?: string;
  otp_code: string;
  purpose?: string;
  display_name?: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  expiresAt: number | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, display_name: string) => Promise<void>;
  verifyOtpLogin: (body: OtpVerifyInput) => Promise<void>;
  logout: () => void;
  hydrate: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      expiresAt: null,
      login: async (email, password) => {
        const r = await api.login({ email, password });
        setAuthToken(r.access_token);
        set({ token: r.access_token, user: r.user, expiresAt: Date.now() + r.expires_in * 1000 });
      },
      register: async (email, password, display_name) => {
        const r = await api.register({ email, password, display_name });
        setAuthToken(r.access_token);
        set({ token: r.access_token, user: r.user, expiresAt: Date.now() + r.expires_in * 1000 });
      },
      verifyOtpLogin: async (body) => {
        const r = await api.verifyOtp(body);
        setAuthToken(r.access_token);
        set({ token: r.access_token, user: r.user, expiresAt: Date.now() + r.expires_in * 1000 });
      },
      logout: () => {
  // kavach_logout_wipe: clear cached profile & location traces while preserving theme
  try {
    const keep = new Set(["locateu_surface_style", "theme", "locate-u-theme", "locate_u:settings"]);
    const toDrop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && !keep.has(k)) toDrop.push(k);
    }
    toDrop.forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch {}

        setAuthToken(null);
        set({ token: null, user: null, expiresAt: null });
      },
      hydrate: () => {
        const { token, expiresAt } = get();
        if (token && expiresAt && expiresAt > Date.now()) setAuthToken(token);
        else if (token) get().logout();
      },
    }),
    { name: 'locate-u-auth', storage: createJSONStorage(() => localStorage) },
  ),
);
