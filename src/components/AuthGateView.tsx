import React, { useState } from 'react';
import {
  Coins,
  Heart,
  Lock,
  LogIn,
  Mail,
  Moon,
  MoonStar,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useLanguage } from '../context/LanguageContext';
import { DEFAULT_CURRENCY_CODE, SUPPORTED_CURRENCIES } from '../utils/currencyLogic';
import type { UserGender } from '../utils/pairingLogic';
import { BackgroundWallpaper } from './BackgroundWallpaper';
import { LanguageSwitcher } from './LanguageSwitcher';

type AuthMode = 'signin' | 'signup';

export function AuthGateView() {
  const { signInWithEmail, registerWithEmail, signInWithGoogle, authError, clearAuthError } = useAuth();
  const { theme, setThemeMode } = useSpace();
  const { t } = useLanguage();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [currency, setCurrency] = useState<string>(DEFAULT_CURRENCY_CODE);
  const [prayersEnabled, setPrayersEnabled] = useState(false); // Strictly OFF by default
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError(t('auth.errEmail'));
      return;
    }
    if (mode === 'signup') {
      if (displayName.trim().length < 2) {
        setLocalError(t('auth.errName'));
        return;
      }
      if (!gender) {
        setLocalError(t('auth.errGender'));
        return;
      }
      if (password.length < 8) {
        setLocalError(t('auth.errPasswordLen'));
        return;
      }
    } else if (!password) {
      setLocalError(t('auth.errPasswordReq'));
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await registerWithEmail(displayName, cleanEmail, password, gender as UserGender, currency, prayersEnabled);
      } else {
        await signInWithEmail(cleanEmail, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  const errorBanner = localError || authError;

  return (
    <div
      data-testid="auth-gate-view"
      className="relative min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <BackgroundWallpaper />

      {/* Top-end language selector + theme toggle */}
      <div className="fixed top-4 end-4 z-30 flex items-center gap-2">
        <LanguageSwitcher variant="glass" testId="auth-language-btn" />
        <button
          type="button"
          onClick={() => setThemeMode(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold text-white bg-black/30 hover:bg-black/45 border border-white/30 backdrop-blur-md transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{theme === 'dark' ? t('theme.light') : t('theme.dark')}</span>
        </button>
      </div>

      <main className="relative z-10 w-full max-w-[440px] pt-12 sm:pt-0">
        <div className="text-center mb-6 text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.38)]">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-black/30 border border-white/35 backdrop-blur-md shadow-xl mb-3">
            <Heart className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('auth.title')}</h1>
          <p className="text-sm sm:text-[15px] font-medium text-white/90 mt-1.5">{t('auth.subtitle')}</p>
        </div>

        <section className="surface-card p-6 sm:p-7 space-y-5" aria-label={t('auth.signIn')}>
          {/* Mode Toggle */}
          <div
            className="grid grid-cols-2 p-1 rounded-full border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              data-testid="auth-tab-signin"
              onClick={() => switchMode('signin')}
              className="py-2 rounded-full text-sm font-extrabold transition-all"
              style={{
                background: mode === 'signin' ? 'var(--acc)' : 'transparent',
                color: mode === 'signin' ? 'var(--acc-ink)' : 'var(--mut)',
              }}
            >
              {t('auth.signIn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              data-testid="auth-tab-signup"
              onClick={() => switchMode('signup')}
              className="py-2 rounded-full text-sm font-extrabold transition-all"
              style={{
                background: mode === 'signup' ? 'var(--acc)' : 'transparent',
                color: mode === 'signup' ? 'var(--acc-ink)' : 'var(--mut)',
              }}
            >
              {t('auth.createAccount')}
            </button>
          </div>

          {errorBanner && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border"
              style={{
                background: 'rgba(225, 29, 72, 0.14)',
                borderColor: 'rgba(225, 29, 72, 0.38)',
                color: 'var(--ink)',
              }}
            >
              {errorBanner}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                    style={{ color: 'var(--mut)' }}
                  >
                    {t('auth.yourName')}
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--mut)' }}
                    />
                    <input
                      id="auth-display-name"
                      data-testid="auth-name-input"
                      type="text"
                      autoComplete="name"
                      placeholder={t('auth.namePlaceholder')}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      disabled={submitting}
                      className="w-full ps-10 pe-4 py-2.5 rounded-2xl text-sm font-semibold border outline-none transition-colors"
                      style={{
                        background: 'var(--wall)',
                        borderColor: 'var(--line)',
                        color: 'var(--ink)',
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-gender"
                      className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                      style={{ color: 'var(--mut)' }}
                    >
                      {t('auth.gender')}
                    </label>
                    <div className="relative">
                      <Users
                        className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--mut)' }}
                      />
                      <select
                        id="auth-gender"
                        data-testid="auth-gender-select"
                        value={gender}
                        onChange={(e) => setGender(e.target.value as UserGender | '')}
                        disabled={submitting}
                        className="w-full ps-10 pe-3 py-2.5 rounded-2xl text-sm font-semibold border outline-none transition-colors"
                        style={{
                          background: 'var(--wall)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        <option value="">{t('auth.chooseGender')}</option>
                        <option value="female">{t('auth.female')}</option>
                        <option value="male">{t('auth.male')}</option>
                        <option value="other">{t('auth.other')}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-currency"
                      className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                      style={{ color: 'var(--mut)' }}
                    >
                      {t('auth.currency')}
                    </label>
                    <div className="relative">
                      <Coins
                        className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--mut)' }}
                      />
                      <select
                        id="auth-currency"
                        data-testid="auth-currency-select"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        disabled={submitting}
                        className="w-full ps-10 pe-3 py-2.5 rounded-2xl text-sm font-semibold border outline-none transition-colors"
                        style={{
                          background: 'var(--wall)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} ({c.symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--mut)' }}
              >
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--mut)' }}
                />
                <input
                  id="auth-email"
                  data-testid="auth-email-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  className="w-full ps-10 pe-4 py-2.5 rounded-2xl text-sm font-semibold border outline-none transition-colors"
                  style={{
                    background: 'var(--wall)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--mut)' }}
              >
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--mut)' }}
                />
                <input
                  id="auth-password"
                  data-testid="auth-password-input"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? t('auth.passwordNewPlaceholder') : t('auth.passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  className="w-full ps-10 pe-4 py-2.5 rounded-2xl text-sm font-semibold border outline-none transition-colors"
                  style={{
                    background: 'var(--wall)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            {mode === 'signup' && (
              <label
                className="flex items-start gap-2.5 p-3 rounded-2xl border cursor-pointer text-xs"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <input
                  type="checkbox"
                  data-testid="auth-prayers-optin"
                  checked={prayersEnabled}
                  onChange={(e) => setPrayersEnabled(e.target.checked)}
                  disabled={submitting}
                  className="mt-0.5 w-4 h-4 accent-[#0d7c66] shrink-0"
                />
                <span className="space-y-0.5">
                  <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--ink)' }}>
                    <MoonStar className="w-3.5 h-3.5 text-[#0d7c66] shrink-0" />
                    <span>{t('auth.prayersOptInLabel')}</span>
                  </span>
                  <span className="block text-[11px] leading-relaxed" style={{ color: 'var(--mut)' }}>
                    {t('auth.prayersOptInHint')}
                  </span>
                </span>
              </label>
            )}

            <button
              type="submit"
              data-testid="auth-submit-btn"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-sm font-extrabold transition-transform active:scale-[0.99] disabled:opacity-60"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {mode === 'signup' ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? t('auth.creatingAccount') : t('auth.createAccount')}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{submitting ? t('auth.signingIn') : t('auth.signIn')}</span>
                </>
              )}
            </button>
          </form>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              {t('common.or')}
            </span>
            <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
          </div>

          <button
            type="button"
            data-testid="auth-google-btn"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-full text-sm font-bold border transition-colors hover:bg-[var(--soft)] disabled:opacity-60"
            style={{
              background: 'var(--wall)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
              />
            </svg>
            <span>{t('auth.continueGoogle')}</span>
          </button>

          <div
            className="flex items-start gap-2.5 p-3 rounded-2xl border text-xs leading-relaxed"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--acc)' }} />
            <span>
              {t('auth.privacyPrefix')}{' '}
              <strong style={{ color: 'var(--ink)' }}>{t('auth.privacyStrong')}</strong>
              {t('auth.privacySuffix')}
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
