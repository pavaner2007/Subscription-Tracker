import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiClient, TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../api/client';
import type { AuthResponse, UserProfile } from '../types/api';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  displayCurrency: string;
  setDisplayCurrency: (currency: string) => void;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string, defaultCurrency?: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState<UserProfile | null>(() => readStoredUser());
  const [displayCurrency, setDisplayCurrency] = useState<string>(() => readStoredUser()?.defaultCurrency || 'INR');
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((auth: AuthResponse) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, auth.accessToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user));
    setToken(auth.accessToken);
    setUser(auth.user);
    setDisplayCurrency(auth.user.defaultCurrency || 'INR');
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const response = await apiClient.get<UserProfile>('/users/me');
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.data));
    setUser(response.data);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('subtrack:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('subtrack:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    if (!token) {
      setIsInitializing(false);
      return;
    }

    let cancelled = false;
    apiClient
      .get<UserProfile>('/users/me')
      .then((res) => {
        if (!cancelled) {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.data));
          setUser(res.data);
          setDisplayCurrency((prev) => prev || res.data.defaultCurrency || 'INR');
        }
      })
      .catch(() => {
        if (!cancelled) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, logout]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiClient.post<AuthResponse>('/auth/login', { email, password });
      persistSession(response.data);
    },
    [persistSession]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string, defaultCurrency = 'INR') => {
      const response = await apiClient.post<AuthResponse>('/auth/register', {
        fullName,
        email,
        password,
        defaultCurrency,
      });
      persistSession(response.data);
    },
    [persistSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        displayCurrency,
        setDisplayCurrency,
        isAuthenticated: Boolean(token && user),
        isInitializing,
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
