import { createApiClient, type ApiClient, type SessionUser } from '@perisai/shared';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type App = 'client' | 'crew';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: SessionUser | null;
  api: ApiClient;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Replaces the signed-in user after a change (e.g. going on duty). */
  setUser: (user: SessionUser) => void;
  /** Headers for loading protected files, such as handover photos, with <Image>. */
  authHeaders: () => Record<string, string>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Where the session token is kept: the device keychain in the apps, the
 * browser's storage in the web preview (there is no keychain on the web).
 */
const tokenStore =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (key: string) => {
          try {
            return globalThis.localStorage?.getItem(key) ?? null;
          } catch {
            return null;
          }
        },
        setItemAsync: async (key: string, value: string) => {
          try {
            globalThis.localStorage?.setItem(key, value);
          } catch {
            // Private browsing without storage: the session lasts until the page closes.
          }
        },
        deleteItemAsync: async (key: string) => {
          try {
            globalThis.localStorage?.removeItem(key);
          } catch {
            // Nothing stored.
          }
        },
      }
    : SecureStore;

/**
 * Holds the session for a mobile app. The token lives in the device keychain
 * (expo-secure-store), never in plain storage; the web preview uses the
 * browser's storage instead.
 */
export function AuthProvider({
  app,
  apiUrl,
  children,
}: {
  app: App;
  apiUrl: string;
  children: ReactNode;
}) {
  const storageKey = `perisai.${app}.token`;
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);

  const api = useMemo(
    () => createApiClient({ baseUrl: apiUrl, getToken: () => tokenRef.current }),
    [apiUrl],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await tokenStore.getItemAsync(storageKey);
      if (!saved) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      tokenRef.current = saved;
      try {
        const { user: me } = await api.me();
        if (cancelled) return;
        setUser(me);
        setStatus('signedIn');
      } catch (e) {
        // Keep the token if the server is just unreachable; drop it if it was rejected.
        if ((e as { status?: number }).status === 401) {
          tokenRef.current = null;
          await tokenStore.deleteItemAsync(storageKey);
        }
        if (!cancelled) setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, storageKey]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password, app });
      tokenRef.current = res.token;
      await tokenStore.setItemAsync(storageKey, res.token);
      setUser(res.user);
      setStatus('signedIn');
    },
    [api, app, storageKey],
  );

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Signing out locally still works when offline.
    }
    tokenRef.current = null;
    await tokenStore.deleteItemAsync(storageKey);
    setUser(null);
    setStatus('signedOut');
  }, [api, storageKey]);

  const authHeaders = useCallback(
    (): Record<string, string> =>
      tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {},
    [],
  );

  const value = useMemo(
    () => ({ status, user, api, signIn, signOut, setUser, authHeaders }),
    [status, user, api, signIn, signOut, authHeaders],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
