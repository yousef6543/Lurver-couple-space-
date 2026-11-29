import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically suppress when already running in standalone installed PWA mode
  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'w-full px-3.5 py-2 text-xs'
        } ${className}`}
        style={{ background: 'var(--soft)', color: 'var(--acc)', border: '1px solid var(--line)' }}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  // Provide helpful native install instructions on iOS Safari or desktop browsers before beforeinstallprompt fires
  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-guide-btn"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'w-full px-3.5 py-2 text-xs'
        } ${className}`}
        style={{ background: 'var(--hero)', color: 'var(--ink)', border: '1px solid var(--line)' }}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--acc)' }} />
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 whitespace-normal"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="glass-popover w-full max-w-sm rounded-[24px] p-5 space-y-3.5 text-start"
            style={{ color: 'var(--ink)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">
                {isIOS ? 'Install on iPhone / iPad' : 'Install Our Shared Space'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="w-8 h-8 rounded-full grid place-items-center"
                style={{ background: 'var(--hero)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-xs space-y-2 leading-relaxed" style={{ color: 'var(--mut)' }}>
                <li>1. Tap the <strong>Share</strong> icon in Safari’s bottom toolbar.</li>
                <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>3. Open <strong>Our Space</strong> anytime like a native app with reminders.</li>
              </ol>
            ) : (
              <ol className="text-xs space-y-2 leading-relaxed" style={{ color: 'var(--mut)' }}>
                <li>1. Open your browser’s address bar or menu (<strong>⋮</strong>).</li>
                <li>2. Choose <strong>Install Our Space</strong> or <strong>Add to Home screen</strong>.</li>
                <li>3. Enable notifications in the top bar bell for Prayer, Calendar, Task &amp; Note reminders.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl text-xs font-extrabold"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
