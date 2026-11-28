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
import type {
  AccountHealthPrivacy,
  PairStatusPayload,
  PublicAccountProfile,
  UserGender,
} from '../utils/pairingLogic';

export interface AppSessionUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isGuest: boolean;
  provider?: 'password' | 'google';
}

interface PasswordSession {
  token: string;
  profile: PublicAccountProfile;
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
    provider: 'google',
  };
}

function mapAccountProfileToSessionUser(profile: PublicAccountProfile): AppSessionUser {
  return {
    uid: profile.uid,
    displayName: profile.displayName,
    email: profile.email,
    photoURL: profile.photoURL,
    isGuest: false,
    provider: profile.provider,
  };
}

export interface AccountProfilePatch {
  displayName?: string;
  gender?: UserGender;
  currency?: string;
  preferences?: Partial<AccountHealthPrivacy>;
}

interface AuthContextValue {
  user: AppSessionUser | null;
  accountProfile: PublicAccountProfile | null;
  pairStatus: PairStatusPayload | null;
  canAccessCancerCare: boolean;
  pairingDismissedForSession: boolean;
  isGuest: boolean;
  loading: boolean;
  authError: string | null;
  youtubeAccessToken: string | null;
  signInWithGoogle: () => Promise<AppSessionUser | null>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (
    displayName: string,
    email: string,
    password: string,
    gender?: UserGender,
    currency?: string
  ) => Promise<boolean>;
  updateAccountProfile: (patch: AccountProfilePatch) => Promise<{ ok: boolean; error?: string }>;
  pairWithPartner: (codeOrEmail: string) => Promise<{ ok: boolean; error?: string }>;
  unpairPartner: () => Promise<{ ok: boolean; error?: string }>;
  refreshPairStatus: () => Promise<void>;
  applyLivePairUpdate: (profile: PublicAccountProfile, nextPairStatus: PairStatusPayload) => void;
  dismissPairingForSession: () => void;
  reopenPairingScreen: () => void;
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
  const [firebaseInitDone, setFirebaseInitDone] = useState(false);
  const [passwordSession, setPasswordSession] = useState<PasswordSession | null>(null);
  const [accountProfile, setAccountProfile] = useState<PublicAccountProfile | null>(null);
  const [pairStatus, setPairStatus] = useState<PairStatusPayload | null>(null);
  const [hydratingAccount, setHydratingAccount] = useState(false);
  const [pairingDismissedForSession, setPairingDismissedForSession] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [youtubeAccessToken, setYoutubeAccessToken] = useState<string | null>(null);

  const passwordSessionRef = useRef<PasswordSession | null>(null);
  passwordSessionRef.current = passwordSession;

  const hydrateGoogleAccountFromServer = useCallback(async (fbUser: User) => {
    setHydratingAccount(true);
    try {
      const token = await fbUser.getIdToken();
      const resp = await fetch('/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          user?: PublicAccountProfile;
          pairStatus?: PairStatusPayload;
        };
        if (data.user) setAccountProfile(data.user);
        if (data.pairStatus) setPairStatus(data.pairStatus);
      }
    } catch {
      // Network hiccup; user stays signed in and pairStatus can refresh
    } finally {
      setHydratingAccount(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseInitDone(true);
      if (fbUser) {
        // Real Google sign-in replaces any in-memory password session
        setPasswordSession(null);
        setPairingDismissedForSession(false);
        if (cachedAccessTokenUid === fbUser.uid && cachedYouTubeAccessToken) {
          setYoutubeAccessToken(cachedYouTubeAccessToken);
        } else {
          cachedYouTubeAccessToken = null;
          cachedAccessTokenUid = null;
          setYoutubeAccessToken(null);
        }
        void hydrateGoogleAccountFromServer(fbUser);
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
        if (!passwordSessionRef.current) {
          setAccountProfile(null);
          setPairStatus(null);
        }
      }
    });
    return () => unsub();
  }, [hydrateGoogleAccountFromServer]);

  const user: AppSessionUser | null = firebaseUser
    ? accountProfile && accountProfile.uid === firebaseUser.uid
      ? mapAccountProfileToSessionUser(accountProfile)
      : mapFirebaseUser(firebaseUser)
    : passwordSession
      ? mapAccountProfileToSessionUser(accountProfile || passwordSession.profile)
      : null;

  const loading = !firebaseInitDone || (Boolean(firebaseUser) && hydratingAccount && !accountProfile);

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
      return 'Google sign-in is not yet allowlisted on this domain. Use Email & Password sign-in below, or add this domain in Firebase Auth Authorized Domains.';
    }
    if (requestingYouTube || msg.toLowerCase().includes('access_denied')) {
      return 'Google blocked personal YouTube library access because this OAuth app is still in Testing mode. You can still use Music Home, Search, and Public Playlist URLs without connecting your personal library.';
    }
    return msg || 'Google sign-in failed.';
  };

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (auth.currentUser) {
      return auth.currentUser.getIdToken(forceRefresh);
    }
    if (passwordSessionRef.current?.token) {
      return passwordSessionRef.current.token;
    }
    return null;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AppSessionUser | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      setPasswordSession(null);
      setPairingDismissedForSession(false);
      await hydrateGoogleAccountFromServer(result.user);
      return mapFirebaseUser(result.user);
    } catch (err: unknown) {
      setAuthError(formatPopupError(err, false));
      return null;
    }
  }, [hydrateGoogleAccountFromServer]);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        token?: string;
        user?: PublicAccountProfile;
        pairStatus?: PairStatusPayload;
        error?: string;
      };
      if (!resp.ok || !data.token || !data.user || !data.pairStatus) {
        setAuthError(data.error || 'Could not sign in. Please check your email and password.');
        return false;
      }
      if (auth.currentUser) {
        await signOut(auth).catch(() => undefined);
      }
      setPasswordSession({ token: data.token, profile: data.user });
      setAccountProfile(data.user);
      setPairStatus(data.pairStatus);
      setPairingDismissedForSession(false);
      return true;
    } catch {
      setAuthError('Could not reach the server. Please try again.');
      return false;
    }
  }, []);

  const registerWithEmail = useCallback(
    async (
      displayName: string,
      email: string,
      password: string,
      gender: UserGender = 'other',
      currency = 'USD'
    ): Promise<boolean> => {
      setAuthError(null);
      try {
        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            displayName: displayName.trim(),
            email: email.trim(),
            password,
            gender,
            currency,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          token?: string;
          user?: PublicAccountProfile;
          pairStatus?: PairStatusPayload;
          error?: string;
        };
        if (!resp.ok || !data.token || !data.user || !data.pairStatus) {
          setAuthError(data.error || 'Could not create your account.');
          return false;
        }
        if (auth.currentUser) {
          await signOut(auth).catch(() => undefined);
        }
        setPasswordSession({ token: data.token, profile: data.user });
        setAccountProfile(data.user);
        setPairStatus(data.pairStatus);
        setPairingDismissedForSession(false);
        return true;
      } catch {
        setAuthError('Could not reach the server. Please try again.');
        return false;
      }
    },
    []
  );

  const updateAccountProfile = useCallback(
    async (patch: AccountProfilePatch): Promise<{ ok: boolean; error?: string }> => {
      const token = await getIdToken().catch(() => null);
      if (!token) return { ok: false, error: 'Please sign in first.' };
      try {
        const resp = await fetch('/api/account/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          user?: PublicAccountProfile;
          pairStatus?: PairStatusPayload;
          error?: string;
        };
        if (!resp.ok || !data.user || !data.pairStatus) {
          return { ok: false, error: data.error || 'Could not update your profile.' };
        }
        setAccountProfile(data.user);
        setPairStatus(data.pairStatus);
        if (passwordSessionRef.current) {
          setPasswordSession({ token: passwordSessionRef.current.token, profile: data.user });
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while updating settings.' };
      }
    },
    [getIdToken]
  );

  const refreshPairStatus = useCallback(async () => {
    const token = await getIdToken().catch(() => null);
    if (!token) return;
    try {
      const resp = await fetch('/api/pair/status', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        user?: PublicAccountProfile;
        pairStatus?: PairStatusPayload;
      };
      if (data.user) setAccountProfile(data.user);
      if (data.pairStatus) setPairStatus(data.pairStatus);
    } catch {
      // Ignore transient network errors
    }
  }, [getIdToken]);

  const pairWithPartner = useCallback(
    async (codeOrEmail: string): Promise<{ ok: boolean; error?: string }> => {
      const token = await getIdToken().catch(() => null);
      if (!token) return { ok: false, error: 'Please sign in first.' };
      try {
        const resp = await fetch('/api/pair/connect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ target: codeOrEmail.trim() }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          user?: PublicAccountProfile;
          pairStatus?: PairStatusPayload;
          error?: string;
        };
        if (!resp.ok || !data.user || !data.pairStatus) {
          return { ok: false, error: data.error || 'Could not link with that account.' };
        }
        setAccountProfile(data.user);
        setPairStatus(data.pairStatus);
        if (passwordSessionRef.current) {
          setPasswordSession({ token: passwordSessionRef.current.token, profile: data.user });
        }
        setPairingDismissedForSession(false);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while pairing. Please try again.' };
      }
    },
    [getIdToken]
  );

  const unpairPartner = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const token = await getIdToken().catch(() => null);
    if (!token) return { ok: false, error: 'Please sign in first.' };
    try {
      const resp = await fetch('/api/pair/unpair', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        user?: PublicAccountProfile;
        pairStatus?: PairStatusPayload;
        error?: string;
      };
      if (!resp.ok || !data.user || !data.pairStatus) {
        return { ok: false, error: data.error || 'Could not unpair right now.' };
      }
      setAccountProfile(data.user);
      setPairStatus(data.pairStatus);
      if (passwordSessionRef.current) {
        setPasswordSession({ token: passwordSessionRef.current.token, profile: data.user });
      }
      setPairingDismissedForSession(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while unpairing.' };
    }
  }, [getIdToken]);

  const applyLivePairUpdate = useCallback(
    (profile: PublicAccountProfile, nextPairStatus: PairStatusPayload) => {
      setAccountProfile(profile);
      setPairStatus(nextPairStatus);
      if (passwordSessionRef.current && passwordSessionRef.current.profile.uid === profile.uid) {
        setPasswordSession({ token: passwordSessionRef.current.token, profile });
      }
    },
    []
  );

  const dismissPairingForSession = useCallback(() => {
    setPairingDismissedForSession(true);
  }, []);

  const reopenPairingScreen = useCallback(() => {
    setPairingDismissedForSession(false);
  }, []);

  // Guest access is disabled for the couple workspace; users must sign in to their own account.
  const continueAsGuest = useCallback(async (): Promise<AppSessionUser | null> => {
    setAuthError('Please sign in or create an account to continue.');
    return null;
  }, []);

  const connectYouTubeLibrary = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, youtubeGoogleProvider);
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
    setPasswordSession(null);
    setAccountProfile(null);
    setPairStatus(null);
    setPairingDismissedForSession(false);
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const canAccessCancerCare = Boolean(accountProfile?.canAccessCancerCare);

  return (
    <AuthContext.Provider
      value={{
        user,
        accountProfile,
        pairStatus,
        canAccessCancerCare,
        pairingDismissedForSession,
        isGuest: false,
        loading,
        authError,
        youtubeAccessToken,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        updateAccountProfile,
        pairWithPartner,
        unpairPartner,
        refreshPairStatus,
        applyLivePairUpdate,
        dismissPairingForSession,
        reopenPairingScreen,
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
