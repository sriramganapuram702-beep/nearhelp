import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { LanguageCode, UserSessionData } from '../types';
import { api, loadUserScopedState, saveUserScopedState } from '../lib/api';

interface ActiveLocation {
  city: string;
  locality: string;
  pin_code: string;
  lat: number | null;
  lng: number | null;
  radius_km: number;
}

interface AuthContextValue {
  user: UserSessionData | null;
  loading: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  location: ActiveLocation;
  setLocation: (loc: Partial<ActiveLocation>) => void;
  detectBrowserLocation: () => Promise<boolean>;
  refreshUser: () => Promise<void>;
  setSessionUser: (user: UserSessionData, sessionToken?: string) => void;
  logout: () => Promise<void>;
  syncProfilePartial: (patch: Record<string, unknown>) => Promise<UserSessionData | null>;
}

const DEFAULT_LOCATION: ActiveLocation = {
  city: 'Hyderabad',
  locality: 'Madhapur',
  pin_code: '500081',
  lat: 17.4483,
  lng: 78.3915,
  radius_km: 15,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('nearhelp_lang');
    return saved === 'te' || saved === 'hi' ? saved : 'en';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('nearhelp_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [location, setLocationState] = useState<ActiveLocation>(() => {
    try {
      const saved = localStorage.getItem('nearhelp_active_location');
      return saved ? { ...DEFAULT_LOCATION, ...JSON.parse(saved) } : DEFAULT_LOCATION;
    } catch {
      return DEFAULT_LOCATION;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('nearhelp_theme', theme);
  }, [theme]);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      localStorage.setItem('nearhelp_lang', lang);
      if (user) {
        api.syncProfilePost({ preferred_language: lang }).catch(() => {});
      }
    },
    [user]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setLocation = useCallback((patch: Partial<ActiveLocation>) => {
    setLocationState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('nearhelp_active_location', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const detectBrowserLocation = useCallback(async (): Promise<boolean> => {
    if (!navigator.geolocation) return false;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            city: '',
            locality: 'Current GPS Location',
            pin_code: '',
          });
          resolve(true);
        },
        () => resolve(false),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }, [setLocation]);

  const applyUserHydration = useCallback((u: UserSessionData) => {
    setUser(u);
    if (u.preferred_language && (u.preferred_language === 'en' || u.preferred_language === 'te' || u.preferred_language === 'hi')) {
      setLanguageState(u.preferred_language);
    }
    // Dual-tier fallback persistence scoped strictly by user.id
    saveUserScopedState(u.id, 'profile_snapshot', u);
    if (u.customer_profile?.city) {
      setLocationState((prev) => ({
        ...prev,
        city: u.customer_profile?.city || prev.city,
        locality: u.customer_profile?.locality || prev.locality,
        pin_code: u.customer_profile?.pin_code || prev.pin_code,
        lat: u.customer_profile?.latitude ?? prev.lat,
        lng: u.customer_profile?.longitude ?? prev.lng,
        radius_km: u.customer_profile?.search_radius_km || prev.radius_km,
      }));
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.me();
      if (res.authenticated && res.user) {
        applyUserHydration(res.user);
      } else {
        setUser(null);
      }
    } catch {
      // Fallback hydration from localStorage if offline/transiently unreachable
      const cachedId = localStorage.getItem('nearhelp_last_user_id');
      if (cachedId) {
        const snap = loadUserScopedState<UserSessionData | null>(cachedId, 'profile_snapshot', null);
        if (snap) setUser(snap);
      }
    } finally {
      setLoading(false);
    }
  }, [applyUserHydration]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setSessionUser = useCallback(
    (u: UserSessionData, sessionToken?: string) => {
      if (sessionToken) {
        localStorage.setItem('nearhelp_session_token', sessionToken);
      }
      localStorage.setItem('nearhelp_last_user_id', String(u.id));
      applyUserHydration(u);
    },
    [applyUserHydration]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    localStorage.removeItem('nearhelp_session_token');
    localStorage.removeItem('nearhelp_last_user_id');
    setUser(null);
  }, []);

  const syncProfilePartial = useCallback(
    async (patch: Record<string, unknown>): Promise<UserSessionData | null> => {
      if (!user) return null;
      const res = await api.syncProfilePost(patch);
      applyUserHydration(res.user);
      return res.user;
    },
    [user, applyUserHydration]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        language,
        setLanguage,
        theme,
        toggleTheme,
        location,
        setLocation,
        detectBrowserLocation,
        refreshUser,
        setSessionUser,
        logout,
        syncProfilePartial,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
