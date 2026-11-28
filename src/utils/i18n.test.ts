import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LANGUAGE,
  getLanguageMeta,
  normalizeLanguageCode,
  SUPPORTED_LANGUAGES,
  translate,
  type TranslationKey,
} from './i18n.ts';

test('Default language is English (en) and RTL is only enabled for Arabic (ar)', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  assert.equal(getLanguageMeta('en').dir, 'ltr');
  assert.equal(getLanguageMeta('ar').dir, 'rtl');
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang.code !== 'ar') {
      assert.equal(lang.dir, 'ltr', `Expected ${lang.code} to be LTR`);
    }
  }
});

test('Supported languages include en, ar, ms, de, fr, ru, tr, es', () => {
  const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
  for (const required of ['en', 'ar', 'ms', 'de', 'fr', 'ru', 'tr', 'es']) {
    assert.ok(codes.includes(required as typeof codes[number]), `Missing required language ${required}`);
  }
  assert.equal(normalizeLanguageCode('AR-sa'), 'ar');
  assert.equal(normalizeLanguageCode('unknown'), 'en');
});

test('Translations exist and interpolate parameters cleanly across all languages', () => {
  const sampleKeys: TranslationKey[] = [
    'auth.title',
    'auth.signIn',
    'nav.home',
    'nav.prayers',
    'settings.prayersEnable',
    'prayers.remindPartner',
  ];
  for (const lang of SUPPORTED_LANGUAGES) {
    for (const key of sampleKeys) {
      const val = translate(lang.code, key, { name: 'Syasya' });
      assert.ok(val.trim().length > 0, `Empty translation for ${lang.code}:${key}`);
    }
  }
  assert.equal(translate('en', 'prayers.remindPartner', { name: 'Yousef' }), 'Remind Yousef');
  assert.equal(translate('ar', 'prayers.remindPartner', { name: 'Yousef' }), 'ذكّر Yousef');
});
