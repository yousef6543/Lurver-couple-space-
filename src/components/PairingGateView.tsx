import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  HeartHandshake,
  Link2,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { BackgroundWallpaper } from './BackgroundWallpaper';

export function PairingGateView() {
  const {
    user,
    pairStatus,
    pairWithPartner,
    dismissPairingForSession,
    logout,
  } = useAuth();
  const { theme, setThemeMode } = useSpace();

  const [partnerInput, setPartnerInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const myCode = pairStatus?.pairCode || '--------';

  const handleCopy = async () => {
    if (!pairStatus?.pairCode) return;
    try {
      await navigator.clipboard.writeText(pairStatus.pairCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = partnerInput.trim();
    if (!cleaned) {
      setError('Enter your partner’s pairing code or email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pairWithPartner(cleaned);
      if (!res.ok) {
        setError(res.error || 'Could not pair with that user.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="pairing-gate-view"
      className="relative min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <BackgroundWallpaper />

      {/* Top utility bar */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setThemeMode(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-white bg-black/30 hover:bg-black/45 border border-white/30 backdrop-blur-md transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
        <button
          type="button"
          data-testid="pairing-signout-btn"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-white bg-black/30 hover:bg-black/45 border border-white/30 backdrop-blur-md transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>

      <main className="relative z-10 w-full max-w-[490px]">
        <div className="text-center mb-6 text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.38)]">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-black/30 border border-white/35 backdrop-blur-md shadow-xl mb-3">
            <HeartHandshake className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Pair with your partner
          </h1>
          <p className="text-sm sm:text-[15px] font-medium text-white/90 mt-1.5">
            Signed in as <strong>{user?.displayName || user?.email}</strong>. Link 1-to-1 to share notes, Health &amp; Care, and live updates.
          </p>
        </div>

        <section className="surface-card p-6 sm:p-7 space-y-5" aria-label="1-to-1 Partner Pairing">
          {/* Your Shareable Pairing Code */}
          <div
            className="p-4 rounded-2xl border space-y-2"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                Your Private Pairing Code
              </span>
              <span className="text-[11px] font-bold" style={{ color: 'var(--acc)' }}>
                1-to-1 Exclusive
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <code
                data-testid="my-pair-code"
                className="text-2xl sm:text-3xl font-extrabold tracking-[0.14em] tabular-nums"
                style={{ color: 'var(--ink)' }}
              >
                {myCode}
              </code>
              <button
                type="button"
                data-testid="copy-pair-code-btn"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border transition-colors"
                style={{
                  background: 'var(--soft)',
                  borderColor: 'var(--line)',
                  color: 'var(--acc)',
                }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy code'}</span>
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--mut)' }}>
              Share this code with your partner — once they enter it, this screen unlocks automatically.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              or enter partner’s code
            </span>
            <div className="flex-1 h-px" style={{ background: 'var(--line)' }} />
          </div>

          {error && (
            <div
              role="alert"
              data-testid="pair-error"
              className="px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border"
              style={{
                background: 'rgba(225, 29, 72, 0.14)',
                borderColor: 'rgba(225, 29, 72, 0.38)',
                color: 'var(--ink)',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handlePairSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="partner-code-input"
                className="block text-xs font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--mut)' }}
              >
                Partner’s Pairing Code or Email
              </label>
              <div className="relative">
                <Link2
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--mut)' }}
                />
                <input
                  id="partner-code-input"
                  data-testid="pair-code-input"
                  type="text"
                  placeholder="XXXX-XXXX or partner@email.com"
                  value={partnerInput}
                  onChange={(e) => setPartnerInput(e.target.value)}
                  disabled={submitting}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm font-semibold border outline-none"
                  style={{
                    background: 'var(--wall)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              data-testid="pair-submit-btn"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-sm font-extrabold transition-transform active:scale-[0.99] disabled:opacity-60"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <HeartHandshake className="w-4 h-4" />
              <span>{submitting ? 'Pairing accounts…' : 'Pair 1-to-1 Now'}</span>
            </button>
          </form>

          <div
            className="flex items-start gap-2.5 p-3 rounded-2xl border text-xs leading-relaxed"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--acc)' }} />
            <span>
              Strict 1-to-1 rule: each account can only pair with one partner at a time. Nobody else can join your paired space.
            </span>
          </div>

          <button
            type="button"
            data-testid="continue-solo-btn"
            onClick={dismissPairingForSession}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs font-bold border transition-colors hover:bg-[var(--soft)]"
            style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <span>Enter my space while waiting for my partner</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </main>
    </div>
  );
}
