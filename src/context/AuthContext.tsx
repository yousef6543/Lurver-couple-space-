import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, hasFirestoreDb, youtubeGoogleProvider } from '../firebase';
import { upsertUserProfile } from '../services/musicRoomFirestore';

export interface AppSessionUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isGuest: boolean;
}

interface GuestSession {
  user: AppSessionUser;
  token: string;
}

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedYouTubeAccessToken: string | null = null;
let cachedAccessTokenUid: string | null = null;

function mapFirebaseUser(fbUser: User): AppSessionUser {
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName,
    email: fbUser.email,
    photoURL: fbUser.photoURL,
    isGuest: false,
  };
}

interface AuthContextValue {
  user: AppSessionUser | null;
  isGuest: boolean;
  loading: boolean;
  authError: string | null;
  youtubeAccessToken: string | null;
  signInWithGoogle: () => Promise<AppSessionUser | null>;
  continueAsGuest: (displayName?: string) => Promise<AppSessionUser | null>;
  connectYouTubeLibrary: () => Promise<string | null>;
  clearYouTubeAccessToken: () => void;
  logout: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [guestSession, setGuestSession] = useState<GuestSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [youtubeAccessToken, setYoutubeAccessToken] = useState<string | null>(null);

  const guestSessionRef = useRef<GuestSession | null>(null);
  guestSessionRef.current = guestSession;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setLoading(false);
      if (fbUser) {
        // Real Google sign-in replaces any guest session
        setGuestSession(null);
        if (cachedAccessTokenUid === fbUser.uid && cachedYouTubeAccessToken) {
          setYoutubeAccessToken(cachedYouTubeAccessToken);
        } else {
          cachedYouTubeAccessToken = null;
          cachedAccessTokenUid = null;
          setYoutubeAccessToken(null);
        }
        if (hasFirestoreDb) {
          const theme = (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light') as
            | 'light'
            | 'dark';
          void upsertUserProfile(mapFirebaseUser(fbUser), theme).catch((err) => {
            console.warn('User profile sync skipped:', err);
          });
        }
      } else {
        cachedYouTubeAccessToken = null;
        cachedAccessTokenUid = null;
        setYoutubeAccessToken(null);
      }
    });
    return () => unsub();
  }, []);

  const user: AppSessionUser | null = firebaseUser
    ? mapFirebaseUser(firebaseUser)
    : guestSession?.user || null;

  const formatPopupError = (err: unknown, requestingYouTube: boolean): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    if (code === 'auth/popup-closed-by-user') {
      return 'Google sign-in popup was closed before finishing.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Browser blocked the Google sign-in popup. Allow popups for this site and retry.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not yet allowlisted in Firebase Auth Authorized Domains.';
    }
    if (requestingYouTube || msg.toLowerCase().includes('access_denied')) {
      return 'Google blocked personal YouTube library access because this OAuth app is still in Testing mode. You can still use Music Home, Search, and Public Playlist URLs without connecting your personal library — or add your email under Google Cloud Console → Test users.';
    }
    return msg || 'Google sign-in failed.';
  };

  const signInWithGoogle = useCallback(async (): Promise<AppSessionUser | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      setGuestSession(null);
      return mapFirebaseUser(result.user);
    } catch (err: unknown) {
      setAuthError(formatPopupError(err, false));
      return null;
    }
  }, []);

  const continueAsGuest = useCallback(async (displayName?: string): Promise<AppSessionUser | null> => {
    setAuthError(null);
    try {
      const resp = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayName?.trim() || 'Guest' }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.token || !data?.user?.uid) {
        setAuthError(data?.error || 'Could not start guest session.');
        return null;
      }
      const nextSession: GuestSession = {
        token: String(data.token),
        user: {
          uid: String(data.user.uid),
          displayName: String(data.user.displayName || 'Guest'),
          email: null,
          photoURL: null,
          isGuest: true,
        },
      };
      setGuestSession(nextSession);
      return nextSession.user;
    } catch {
      setAuthError('Could not connect to the Music Room server for guest mode.');
      return null;
    }
  }, []);

  const connectYouTubeLibrary = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, youtubeGoogleProvider);
      setGuestSession(null);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      cachedYouTubeAccessToken = token;
      cachedAccessTokenUid = token ? result.user.uid : null;
      setYoutubeAccessToken(token);
      return token;
    } catch (err: unknown) {
      setAuthError(formatPopupError(err, true));
      return null;
    }
  }, []);

  const clearYouTubeAccessToken = useCallback(() => {
    cachedYouTubeAccessToken = null;
    cachedAccessTokenUid = null;
    setYoutubeAccessToken(null);
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    cachedYouTubeAccessToken = null;
    cachedAccessTokenUid = null;
    setYoutubeAccessToken(null);
    setGuestSession(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (auth.currentUser) {
      return auth.currentUser.getIdToken(forceRefresh);
    }
    if (guestSessionRef.current?.token) {
      return guestSessionRef.current.token;
    }
    return null;
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isGuest: Boolean(user?.isGuest),
        loading,
        authError,
        youtubeAccessToken,
        signInWithGoogle,
        continueAsGuest,
        connectYouTubeLibrary,
        clearYouTubeAccessToken,
        logout,
        getIdToken,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
