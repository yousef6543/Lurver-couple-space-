import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LANGUAGE,
  getLanguageMeta,
  normalizeLanguageCode,
  translate,
  type AppLanguageCode,
  type LanguageMeta,
  type TranslationKey,
} from '../utils/i18n';

const STORAGE_KEY = 'ss-lang';

interface LanguageContextValue {
  language: AppLanguageCode;
  meta: LanguageMeta;
  isRtl: boolean;
  setLanguage: (code: AppLanguageCode) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLanguage(): AppLanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeLanguageCode(saved);
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_LANGUAGE;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguageCode>(loadInitialLanguage);
  const meta = useMemo(() => getLanguageMeta(language), [language]);

  useEffect(() => {
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      localStorage.setItem(STORAGE_KEY, meta.code);
    } catch {
      // Ignore storage errors
    }
  }, [meta]);

  const setLanguage = useCallback((code: AppLanguageCode) => {
    setLanguageState(normalizeLanguageCode(code));
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(language, key, params),
    [language]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      meta,
      isRtl: meta.dir === 'rtl',
      setLanguage,
      t,
    }),
    [language, meta, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: DEFAULT_LANGUAGE,
      meta: getLanguageMeta(DEFAULT_LANGUAGE),
      isRtl: false,
      setLanguage: () => {},
      t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
    };
  }
  return ctx;
}
