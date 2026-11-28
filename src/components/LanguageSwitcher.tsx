import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../utils/i18n';

interface LanguageSwitcherProps {
  variant?: 'glass' | 'surface' | 'compact';
  testId?: string;
}

export function LanguageSwitcher({ variant = 'glass', testId = 'language-switcher-btn' }: LanguageSwitcherProps) {
  const { language, meta, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const btnClass =
    variant === 'glass'
      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-white bg-black/30 hover:bg-black/45 border border-white/30 backdrop-blur-md transition-colors'
      : variant === 'compact'
        ? 'inline-flex items-center gap-1 h-9 px-2.5 rounded-full text-xs font-bold text-white bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors'
        : 'inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors';

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('lang.choose')}: ${meta.nativeName}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={btnClass}
        style={
          variant === 'surface'
            ? { background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }
            : undefined
        }
      >
        <Globe className="w-3.5 h-3.5 shrink-0" />
        <span>{variant === 'compact' ? meta.shortLabel : meta.nativeName}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang.choose')}
          data-testid="language-switcher-menu"
          className="glass-popover absolute end-0 top-full mt-2 w-52 rounded-[20px] p-1.5 z-[80] text-start whitespace-normal [text-shadow:none]"
          style={{ color: 'var(--ink)' }}
        >
          <p
            className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--mut)' }}
          >
            {t('lang.choose')}
          </p>
          <div className="space-y-0.5 max-h-72 overflow-y-auto">
            {SUPPORTED_LANGUAGES.map((item) => {
              const selected = item.code === language;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`lang-option-${item.code}`}
                  onClick={() => {
                    setLanguage(item.code);
                    setOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors hover:bg-[var(--soft)]"
                  style={{
                    background: selected ? 'var(--soft)' : 'transparent',
                    color: selected ? 'var(--acc)' : 'var(--ink)',
                  }}
                >
                  <span className="flex flex-col items-start">
                    <span>{item.nativeName}</span>
                    {item.nativeName !== item.englishName && (
                      <span className="text-[10px] font-medium" style={{ color: 'var(--mut)' }}>
                        {item.englishName}
                      </span>
                    )}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
