export interface AudioSettings {
  muted: boolean;
  sfxVolume: number;
  windEnabled: boolean;
  windVolume: number;
  uiSoundsEnabled: boolean;
}

export const AUDIO_SETTINGS_STORAGE_KEY = 'skycommand_audio_settings_v1';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  sfxVolume: 0.94,
  windEnabled: true,
  windVolume: 0.62,
  uiSoundsEnabled: true,
};

export function clampAudioVolume(val: number, fallback = 0.8): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
}

export function loadAudioSettingsFromStorage(
  storage: Pick<Storage, 'getItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): AudioSettings {
  if (!storage) return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = storage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_AUDIO_SETTINGS };
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_AUDIO_SETTINGS.muted,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clampAudioVolume(parsed.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume)
          : DEFAULT_AUDIO_SETTINGS.sfxVolume,
      windEnabled:
        typeof parsed.windEnabled === 'boolean'
          ? parsed.windEnabled
          : DEFAULT_AUDIO_SETTINGS.windEnabled,
      windVolume:
        typeof parsed.windVolume === 'number'
          ? clampAudioVolume(parsed.windVolume, DEFAULT_AUDIO_SETTINGS.windVolume)
          : DEFAULT_AUDIO_SETTINGS.windVolume,
      uiSoundsEnabled:
        typeof parsed.uiSoundsEnabled === 'boolean'
          ? parsed.uiSoundsEnabled
          : DEFAULT_AUDIO_SETTINGS.uiSoundsEnabled,
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettingsToStorage(
  settings: AudioSettings,
  storage: Pick<Storage, 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      AUDIO_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        muted: Boolean(settings.muted),
        sfxVolume: clampAudioVolume(settings.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
        windEnabled: Boolean(settings.windEnabled),
        windVolume: clampAudioVolume(settings.windVolume, DEFAULT_AUDIO_SETTINGS.windVolume),
        uiSoundsEnabled: Boolean(settings.uiSoundsEnabled),
      })
    );
    return true;
  } catch {
    return false;
  }
}
