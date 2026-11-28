import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, hasFirestoreDb, youtubeGoogleProvider } from '../firebase';
import {
  ensureFirestoreUserAccount,
  pairWithPartnerFirestore,
  subscribeUserAndPairFirestore,
  unpairPartnerFirestore,
  updateFirestoreUserProfile,
} from '../services/coupleFirestore';
import { shouldIgnorePairRegression } from '../utils/coupleFirestoreLogic';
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

function readDismissedPairingForUid(uid: string): boolean {
  try {
    return sessionStorage.getItem(`ss-pair-dismissed-${uid}`) === '1';
  } catch {
    return false;
  }
}

function writeDismissedPairingForUid(uid: string | null | undefined, dismissed: boolean) {
  if (!uid) return;
  try {
    if (dismissed) {
      sessionStorage.setItem(`ss-pair-dismissed-${uid}`, '1');
    } else {
      sessionStorage.removeItem(`ss-pair-dismissed-${uid}`);
    }
  } catch {
    // Ignore storage errors
  }
}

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
  useFirestoreSync: boolean;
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
    currency?: string,
    prayersEnabled?: boolean
  ) => Promise<boolean>;
  updateAccountProfile: (patch: AccountProfilePatch) => Promise<{ ok: boolean; error?: string }>;
  pairWithPartner: (codeOrEmail: string) => Promise<{ ok: boolean; error?: string }>;
  unpairPartner: () => Promise<{ ok: boolean; error?: string }>;
  refreshPairStatus: () => Promise<void>;
  applyLivePairUpdate: (
    profile: PublicAccountProfile,
    nextPairStatus: PairStatusPayload,
    source?: 'init' | 'pair_updated' | 'explicit'
  ) => void;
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
  const accountProfileRef = useRef<PublicAccountProfile | null>(null);
  accountProfileRef.current = accountProfile;
  const pairStatusRef = useRef<PairStatusPayload | null>(null);
  pairStatusRef.current = pairStatus;
  const lastFirebaseUidRef = useRef<string | null>(null);

  const useFirestoreSync = Boolean(firebaseUser && hasFirestoreDb);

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
        const uidChanged = lastFirebaseUidRef.current !== fbUser.uid;
        lastFirebaseUidRef.current = fbUser.uid;
        setPasswordSession(null);

        if (uidChanged) {
          setPairingDismissedForSession(readDismissedPairingForUid(fbUser.uid));
        }

        if (cachedAccessTokenUid === fbUser.uid && cachedYouTubeAccessToken) {
          setYoutubeAccessToken(cachedYouTubeAccessToken);
        } else {
          cachedYouTubeAccessToken = null;
          cachedAccessTokenUid = null;
          setYoutubeAccessToken(null);
        }

        if (!hasFirestoreDb) {
          void hydrateGoogleAccountFromServer(fbUser);
        }
      } else {
        lastFirebaseUidRef.current = null;
        cachedYouTubeAccessToken = null;
        cachedAccessTokenUid = null;
        setYoutubeAccessToken(null);
        if (!passwordSessionRef.current) {
          setAccountProfile(null);
          setPairStatus(null);
          setHydratingAccount(false);
        }
      }
    });
    return () => unsub();
  }, [hydrateGoogleAccountFromServer]);

  // Real-time cloud persistence for Google Sign-In accounts via Firestore
  useEffect(() => {
    if (!firebaseUser || !hasFirestoreDb) return;
    let cancelled = false;
    setHydratingAccount(true);

    const theme = (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light') as
      | 'light'
      | 'dark';

    void ensureFirestoreUserAccount(firebaseUser, theme).catch((err) => {
      console.error('Could not initialize cloud account profile:', err);
    });

    const unsub = subscribeUserAndPairFirestore(firebaseUser, {
      onUpdate: (profile, nextPairStatus) => {
        if (cancelled) return;
        setAccountProfile(profile);
        setPairStatus(nextPairStatus);
        setHydratingAccount(false);
      },
      onError: (err) => {
        if (cancelled) return;
        console.error('Cloud pairing sync error:', err);
        setHydratingAccount(false);
      },
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [firebaseUser]);

  const activeProfileForUser = firebaseUser
    ? accountProfile && accountProfile.uid === firebaseUser.uid
      ? accountProfile
      : null
    : passwordSession
      ? accountProfile || passwordSession.profile
      : null;

  const userUid = firebaseUser ? firebaseUser.uid : activeProfileForUser?.uid ?? null;
  const userDisplayName = activeProfileForUser?.displayName ?? firebaseUser?.displayName ?? null;
  const userEmail = activeProfileForUser?.email ?? firebaseUser?.email ?? null;
  const userPhotoURL = activeProfileForUser?.photoURL ?? firebaseUser?.photoURL ?? null;
  const userProvider: 'password' | 'google' | undefined = firebaseUser
    ? 'google'
    : activeProfileForUser?.provider;

  const user: AppSessionUser | null = useMemo(() => {
    if (!userUid) return null;
    return {
      uid: userUid,
      displayName: userDisplayName,
      email: userEmail,
      photoURL: userPhotoURL,
      isGuest: false,
      provider: userProvider,
    };
  }, [userUid, userDisplayName, userEmail, userPhotoURL, userProvider]);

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
      if (!hasFirestoreDb) {
        await hydrateGoogleAccountFromServer(result.user);
      }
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
      setPairingDismissedForSession(readDismissedPairingForUid(data.user.uid));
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
      currency = 'USD',
      prayersEnabled = false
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
            prayersEnabled: Boolean(prayersEnabled),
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
        writeDismissedPairingForUid(data.user.uid, false);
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
      const previousProfile = accountProfileRef.current;
      if (previousProfile && patch.preferences) {
        const optimistic: PublicAccountProfile = {
          ...previousProfile,
          preferences: {
            ...previousProfile.preferences,
            ...patch.preferences,
          },
        };
        setAccountProfile(optimistic);
      }

      if (useFirestoreSync && previousProfile) {
        try {
          const res = await updateFirestoreUserProfile(previousProfile, patch);
          if (!res.ok && patch.preferences) {
            setAccountProfile(previousProfile);
          }
          return res;
        } catch (err) {
          if (patch.preferences) {
            setAccountProfile(previousProfile);
          }
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not save your settings.',
          };
        }
      }

      const token = await getIdToken().catch(() => null);
      if (!token) {
        if (previousProfile && patch.preferences) setAccountProfile(previousProfile);
        return { ok: false, error: 'Please sign in first.' };
      }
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
          if (previousProfile && patch.preferences) setAccountProfile(previousProfile);
          return { ok: false, error: data.error || 'Could not update your profile.' };
        }
        setAccountProfile(data.user);
        setPairStatus(data.pairStatus);
        if (passwordSessionRef.current) {
          setPasswordSession({ token: passwordSessionRef.current.token, profile: data.user });
        }
        return { ok: true };
      } catch {
        if (previousProfile && patch.preferences) setAccountProfile(previousProfile);
        return { ok: false, error: 'Network error while updating settings.' };
      }
    },
    [getIdToken, useFirestoreSync]
  );

  const refreshPairStatus = useCallback(async () => {
    if (useFirestoreSync) {
      // Firestore onSnapshot already keeps user profile and pairing live in real time
      return;
    }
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
      if (data.user && data.pairStatus) {
        if (
          shouldIgnorePairRegression({
            currentProfile: accountProfileRef.current,
            currentPairStatus: pairStatusRef.current,
            incomingProfile: data.user,
            incomingPairStatus: data.pairStatus,
            source: 'init',
          })
        ) {
          return;
        }
        setAccountProfile(data.user);
        setPairStatus(data.pairStatus);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [getIdToken, useFirestoreSync]);

  const pairWithPartner = useCallback(
    async (codeOrEmail: string): Promise<{ ok: boolean; error?: string }> => {
      if (useFirestoreSync && accountProfileRef.current) {
        try {
          const res = await pairWithPartnerFirestore(accountProfileRef.current, codeOrEmail);
          if (res.ok) {
            writeDismissedPairingForUid(accountProfileRef.current.uid, false);
            setPairingDismissedForSession(false);
          }
          return res;
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not link with that account.',
          };
        }
      }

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
        writeDismissedPairingForUid(data.user.uid, false);
        setPairingDismissedForSession(false);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while pairing. Please try again.' };
      }
    },
    [getIdToken, useFirestoreSync]
  );

  const unpairPartner = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (useFirestoreSync && accountProfileRef.current) {
      try {
        const res = await unpairPartnerFirestore(accountProfileRef.current);
        if (res.ok) {
          writeDismissedPairingForUid(accountProfileRef.current.uid, false);
          setPairingDismissedForSession(false);
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not unpair right now.',
        };
      }
    }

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
      writeDismissedPairingForUid(data.user.uid, false);
      setPairingDismissedForSession(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while unpairing.' };
    }
  }, [getIdToken, useFirestoreSync]);

  const applyLivePairUpdate = useCallback(
    (
      profile: PublicAccountProfile,
      nextPairStatus: PairStatusPayload,
      source: 'init' | 'pair_updated' | 'explicit' = 'explicit'
    ) => {
      if (useFirestoreSync) return;
      if (
        shouldIgnorePairRegression({
          currentProfile: accountProfileRef.current,
          currentPairStatus: pairStatusRef.current,
          incomingProfile: profile,
          incomingPairStatus: nextPairStatus,
          source,
        })
      ) {
        return;
      }
      setAccountProfile(profile);
      setPairStatus(nextPairStatus);
      if (passwordSessionRef.current && passwordSessionRef.current.profile.uid === profile.uid) {
        setPasswordSession({ token: passwordSessionRef.current.token, profile });
      }
    },
    [useFirestoreSync]
  );

  const dismissPairingForSession = useCallback(() => {
    const uid = firebaseUser?.uid || passwordSessionRef.current?.profile.uid;
    writeDismissedPairingForUid(uid, true);
    setPairingDismissedForSession(true);
  }, [firebaseUser?.uid]);

  const reopenPairingScreen = useCallback(() => {
    const uid = firebaseUser?.uid || passwordSessionRef.current?.profile.uid;
    writeDismissedPairingForUid(uid, false);
    setPairingDismissedForSession(false);
  }, [firebaseUser?.uid]);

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
    const uid = firebaseUser?.uid || passwordSessionRef.current?.profile.uid;
    writeDismissedPairingForUid(uid, false);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setAuthError(null);
    cachedYouTubeAccessToken = null;
    cachedAccessTokenUid = null;
    setYoutubeAccessToken(null);
    setPasswordSession(null);
    setAccountProfile(null);
    setPairStatus(null);
    setPairingDismissedForSession(false);
  }, [firebaseUser?.uid]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const canAccessCancerCare = Boolean(accountProfile?.canAccessCancerCare);

  return (
    <AuthContext.Provider
      value={{
        user,
        accountProfile,
        pairStatus,
        useFirestoreSync,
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
