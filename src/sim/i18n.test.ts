import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampUiScale,
  DEFAULT_LANGUAGE,
  DEFAULT_UI_SCALE,
  formatSavedTimestamp,
  loadLanguageFromStorage,
  loadUiScaleFromStorage,
  saveLanguageToStorage,
  saveUiScaleToStorage,
  TRANSLATIONS,
} from './i18n';

test('i18n defaults to English primary language and round-trips Arabic secondary storage', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadLanguageFromStorage(mockStorage), 'en');
  assert.equal(saveLanguageToStorage('ar', mockStorage), true);
  assert.equal(loadLanguageFromStorage(mockStorage), 'ar');
  assert.equal(saveLanguageToStorage('en', mockStorage), true);
  assert.equal(loadLanguageFromStorage(mockStorage), 'en');
});

test('UI menu scale defaults to 1.0, clamps cleanly to [0.8, 1.2], and persists', () => {
  assert.equal(DEFAULT_UI_SCALE, 1.0);
  assert.equal(clampUiScale(0.5), 0.8);
  assert.equal(clampUiScale(1.8), 1.2);
  assert.equal(clampUiScale(1.13), 1.15);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadUiScaleFromStorage(mockStorage), 1.0);
  saveUiScaleToStorage(1.15, mockStorage);
  assert.equal(loadUiScaleFromStorage(mockStorage), 1.15);
});

test('English and Arabic translation dictionaries share identical complete non-empty keys', () => {
  const en = TRANSLATIONS.en;
  const ar = TRANSLATIONS.ar;
  assert.equal(en.brand.title, 'SKYCOMMAND');
  assert.equal(en.brand.subtitle, 'MILITARY SANDBOX SIMULATOR');
  assert.equal(en.brand.tagline, 'CREATE · COMMAND · SIMULATE');

  const checkSection = (a: Record<string, string>, b: Record<string, string>, section: string) => {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `Mismatch in section ${section}`);
    for (const k of Object.keys(a)) {
      assert.ok(a[k].trim().length > 0, `Empty en.${section}.${k}`);
      assert.ok(b[k].trim().length > 0, `Empty ar.${section}.${k}`);
    }
  };

  for (const section of Object.keys(en) as (keyof typeof en)[]) {
    checkSection(
      en[section] as unknown as Record<string, string>,
      ar[section] as unknown as Record<string, string>,
      section
    );
  }

  assert.ok(formatSavedTimestamp(Date.now(), 'en').length > 0);
  assert.ok(formatSavedTimestamp(Date.now(), 'ar').length > 0);
});
