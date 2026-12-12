import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampAudioVolume,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettingsFromStorage,
  saveAudioSettingsToStorage,
} from './audioSettings';

function createMockStorage() {
  const mem = new Map<string, string>();
  return {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
}

test('AudioSettings persist and clamp cleanly with safe defaults', () => {
  const storage = createMockStorage();
  assert.deepEqual(loadAudioSettingsFromStorage(storage), DEFAULT_AUDIO_SETTINGS);

  assert.equal(clampAudioVolume(1.7), 1);
  assert.equal(clampAudioVolume(-0.2), 0);

  saveAudioSettingsToStorage(
    {
      muted: true,
      sfxVolume: 0.65,
      windEnabled: false,
      windVolume: 0.3,
      uiSoundsEnabled: true,
    },
    storage
  );

  const loaded = loadAudioSettingsFromStorage(storage);
  assert.equal(loaded.muted, true);
  assert.equal(loaded.sfxVolume, 0.65);
  assert.equal(loaded.windEnabled, false);
  assert.equal(loaded.windVolume, 0.3);
  assert.equal(loaded.uiSoundsEnabled, true);
});
