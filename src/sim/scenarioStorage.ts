import type { TimeOfDayMode } from './atmosphere';
import type { BatteryKind, LauncherKind } from './physics';
import { isValidScenarioId, type ScenarioId } from './scenarios';

export type BattlefieldPreset = 'standard' | 'extended' | 'heavy';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type MapId = 'coastal_island' | 'middle_east';

export interface ScenarioConfig {
  mapId?: MapId;
  scenarioId?: ScenarioId;
  timeOfDay: TimeOfDayMode;
  battlefieldPreset: BattlefieldPreset;
  salvoStaggerSeconds: number;
  graphicsQuality?: GraphicsQuality;
  showCountryBorders?: boolean;
}

export interface SavedBatteryRecord {
  x: number;
  z: number;
  ammo: number;
  autoIntercept: boolean;
  batteryType?: BatteryKind;
  hp?: number;
  maxHp?: number;
  destroyed?: boolean;
}

export interface SavedLauncherRecord {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  ammo: number;
  fireCooldown: number;
  launcherType?: LauncherKind;
}

export interface SavedScenarioData {
  version: 1;
  savedAt: number;
  config: ScenarioConfig;
  dynamicClockSeconds: number;
  stats: {
    missilesLaunched: number;
    interceptsCount: number;
    impactsCount: number;
  };
  zoneIntegrity?: Record<string, number>;
  batteries: SavedBatteryRecord[];
  launchers: SavedLauncherRecord[];
  camera?: {
    targetX: number;
    targetY: number;
    targetZ: number;
    posX: number;
    posY: number;
    posZ: number;
  };
}

export const SCENARIO_STORAGE_KEY = 'sky_shield_saved_scenario_v1';
export const ME_SCENARIO_STORAGE_KEY = 'sky_shield_saved_scenario_me_v1';
export const SAVED_SCENARIO_LIST_KEY = 'sky_shield_saved_scenarios_v2';
export const ME_BORDERS_STORAGE_KEY = 'sky_shield_me_borders_v1';
export const GRAPHICS_STORAGE_KEY = 'sky_shield_graphics_quality_v1';

export interface SavedScenarioSlot {
  id: string;
  name: string;
  savedAt: number;
  data: SavedScenarioData;
}

export function isValidMapId(v: unknown): v is MapId {
  return v === 'coastal_island' || v === 'middle_east';
}

export function isValidGraphicsQuality(v: unknown): v is GraphicsQuality {
  return v === 'low' || v === 'medium' || v === 'high' || v === 'ultra';
}

export function loadMeBordersToggleFromStorage(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(ME_BORDERS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMeBordersToggleToStorage(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ME_BORDERS_STORAGE_KEY, enabled ? 'true' : 'false');
    return true;
  } catch {
    return false;
  }
}

export function loadGraphicsQualityFromStorage(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): GraphicsQuality {
  if (!storage) return 'high';
  try {
    const raw = storage.getItem(GRAPHICS_STORAGE_KEY);
    return isValidGraphicsQuality(raw) ? raw : 'high';
  } catch {
    return 'high';
  }
}

export function saveGraphicsQualityToStorage(
  quality: GraphicsQuality,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(GRAPHICS_STORAGE_KEY, quality);
    return true;
  } catch {
    return false;
  }
}

export const DEFAULT_SCENARIO_CONFIG: ScenarioConfig = {
  mapId: 'middle_east',
  scenarioId: 'sandbox',
  timeOfDay: 'dynamic',
  battlefieldPreset: 'standard',
  salvoStaggerSeconds: 0.5,
  graphicsQuality: 'high',
  showCountryBorders: false,
};

export interface BattlefieldDeployment {
  batteries: { x: number; z: number; batteryType?: BatteryKind }[];
  launchers: { x: number; z: number; launcherType?: LauncherKind }[];
}

export function getBattlefieldPresetDeployment(preset: BattlefieldPreset): BattlefieldDeployment {
  if (preset === 'extended') {
    return {
      batteries: [
        // Capital & Harbor layered air-defense ring + C-RAM point defense
        { x: 110, z: 115, batteryType: 'iron_dome' },
        { x: -45, z: -185, batteryType: 'iron_dome' },
        { x: 195, z: -55, batteryType: 'cram' },
        { x: 320, z: -290, batteryType: 's400' },
        // Integrated South Town Iron Dome & Northern Citadel S-400 umbrella
        { x: -855, z: 2115, batteryType: 'iron_dome' },
        { x: 6020, z: -7220, batteryType: 's400' },
      ],
      launchers: [
        { x: 2150, z: -640, launcherType: 'ballistic' },
        { x: 2650, z: -240, launcherType: 'katyusha' },
        { x: 4250, z: 1080, launcherType: 'ballistic' },
        { x: -5600, z: -5400, launcherType: 'ballistic' },
        { x: 9600, z: -4800, launcherType: 'ballistic' },
        { x: 17400, z: -9600, launcherType: 'ballistic' },
      ],
    };
  }
  if (preset === 'heavy') {
    return {
      batteries: [
        // Capital & Harbor layered ring (Iron Dome + C-RAM point defense + S-400 shield)
        { x: 110, z: 115, batteryType: 'iron_dome' },
        { x: -45, z: -185, batteryType: 'iron_dome' },
        { x: 195, z: -55, batteryType: 'cram' },
        { x: -165, z: 145, batteryType: 'cram' },
        { x: 320, z: -290, batteryType: 's400' },
        // Integrated South Town & East Highland Iron Dome pads
        { x: -855, z: 2115, batteryType: 'iron_dome' },
        { x: 4115, z: -1245, batteryType: 'iron_dome' },
        // Continental long-range S-400 strategic umbrella
        { x: 6020, z: -7220, batteryType: 's400' },
        { x: 13180, z: 1650, batteryType: 's400' },
      ],
      launchers: [
        { x: 2150, z: -640, launcherType: 'ballistic' },
        { x: 2650, z: -240, launcherType: 'katyusha' },
        { x: 3450, z: 1120, launcherType: 'katyusha' },
        { x: 5650, z: 620, launcherType: 'ballistic' },
        { x: 9600, z: -4800, launcherType: 'ballistic' },
        { x: -5200, z: 5200, launcherType: 'ballistic' },
        { x: 17400, z: -9600, launcherType: 'ballistic' },
        { x: 18200, z: 11400, launcherType: 'ballistic' },
        // Outer 32-35km pelagic launch bastions
        { x: 31500, z: -13500, launcherType: 'ballistic' },
        { x: 32000, z: 13000, launcherType: 'ballistic' },
        { x: 5200, z: 33500, launcherType: 'ballistic' },
        { x: -27500, z: -17500, launcherType: 'ballistic' },
      ],
    };
  }
  // 'standard'
  return {
    batteries: [
      { x: 110, z: 115, batteryType: 'iron_dome' },
      { x: -45, z: -185, batteryType: 'iron_dome' },
      { x: 320, z: -290, batteryType: 's400' },
    ],
    launchers: [
      { x: 2050, z: -580 },
      { x: 2750, z: 320 },
      { x: 5650, z: 620 },
    ],
  };
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidTimeMode(v: unknown): v is TimeOfDayMode {
  return v === 'day' || v === 'night' || v === 'dynamic';
}

function isValidPreset(v: unknown): v is BattlefieldPreset {
  return v === 'standard' || v === 'extended' || v === 'heavy';
}

function isValidBatteryKind(v: unknown): v is BatteryKind {
  return v === 'iron_dome' || v === 's400' || v === 'cram';
}

function isValidLauncherKind(v: unknown): v is LauncherKind {
  return v === 'ballistic' || v === 'katyusha';
}

export function parseSavedScenario(raw: string | null): SavedScenarioData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedScenarioData>;
    if (!parsed || parsed.version !== 1) return null;
    if (!parsed.config || !isValidTimeMode(parsed.config.timeOfDay) || !isValidPreset(parsed.config.battlefieldPreset)) {
      return null;
    }
    if (!isFiniteNum(parsed.config.salvoStaggerSeconds)) return null;
    if (!Array.isArray(parsed.batteries) || !Array.isArray(parsed.launchers)) return null;

    const batteries: SavedBatteryRecord[] = parsed.batteries
      .filter(
        (b): b is SavedBatteryRecord =>
          Boolean(b) && isFiniteNum(b.x) && isFiniteNum(b.z) && isFiniteNum(b.ammo)
      )
      .map((b) => {
        const batteryType: BatteryKind = isValidBatteryKind(b.batteryType) ? b.batteryType : 'iron_dome';
        const maxAmmo = batteryType === 's400' ? 4 : batteryType === 'cram' ? 1550 : 20;
        const defaultHp = batteryType === 's400' ? 120 : batteryType === 'cram' ? 80 : 100;
        const hp = isFiniteNum(b.hp) ? Math.max(0, Math.min(defaultHp, b.hp)) : defaultHp;
        const destroyed = typeof b.destroyed === 'boolean' ? b.destroyed : hp <= 0;
        return {
          x: b.x,
          z: b.z,
          ammo: destroyed ? 0 : Math.max(0, Math.min(maxAmmo, Math.round(b.ammo))),
          autoIntercept: destroyed ? false : b.autoIntercept !== false,
          batteryType,
          hp,
          maxHp: defaultHp,
          destroyed,
        };
      });

    const launchers: SavedLauncherRecord[] = parsed.launchers
      .filter(
        (l): l is SavedLauncherRecord =>
          Boolean(l) &&
          isFiniteNum(l.x) &&
          isFiniteNum(l.z) &&
          isFiniteNum(l.targetX) &&
          isFiniteNum(l.targetZ) &&
          isFiniteNum(l.ammo) &&
          isFiniteNum(l.fireCooldown)
      )
      .map((l) => {
        const launcherType: LauncherKind = isValidLauncherKind(l.launcherType) ? l.launcherType : 'ballistic';
        const maxAmmo = launcherType === 'katyusha' ? 20 : 1;
        return {
          x: l.x,
          z: l.z,
          targetX: l.targetX,
          targetZ: l.targetZ,
          ammo: Math.max(0, Math.min(maxAmmo, Math.round(l.ammo))),
          fireCooldown: Math.max(0, l.fireCooldown),
          launcherType,
        };
      });

    const stats = parsed.stats && isFiniteNum(parsed.stats.missilesLaunched)
      ? {
          missilesLaunched: Math.max(0, Math.round(parsed.stats.missilesLaunched)),
          interceptsCount: Math.max(0, Math.round(parsed.stats.interceptsCount || 0)),
          impactsCount: Math.max(0, Math.round(parsed.stats.impactsCount || 0)),
        }
      : { missilesLaunched: 0, interceptsCount: 0, impactsCount: 0 };

    const cam =
      parsed.camera &&
      isFiniteNum(parsed.camera.targetX) &&
      isFiniteNum(parsed.camera.targetY) &&
      isFiniteNum(parsed.camera.targetZ) &&
      isFiniteNum(parsed.camera.posX) &&
      isFiniteNum(parsed.camera.posY) &&
      isFiniteNum(parsed.camera.posZ)
        ? { ...parsed.camera }
        : undefined;

    const zoneIntegrity: Record<string, number> | undefined =
      parsed.zoneIntegrity && typeof parsed.zoneIntegrity === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.zoneIntegrity).filter(
              ([k, v]) => typeof k === 'string' && isFiniteNum(v)
            ).map(([k, v]) => [k, Math.max(0, Math.min(100, v))])
          )
        : undefined;

    return {
      version: 1,
      savedAt: isFiniteNum(parsed.savedAt) ? parsed.savedAt : Date.now(),
      config: {
        mapId: isValidMapId(parsed.config.mapId) ? parsed.config.mapId : 'coastal_island',
        scenarioId: isValidScenarioId(parsed.config.scenarioId) ? parsed.config.scenarioId : 'sandbox',
        timeOfDay: parsed.config.timeOfDay,
        battlefieldPreset: parsed.config.battlefieldPreset,
        salvoStaggerSeconds: Math.max(0, Math.min(3.0, parsed.config.salvoStaggerSeconds)),
        graphicsQuality: isValidGraphicsQuality(parsed.config.graphicsQuality)
          ? parsed.config.graphicsQuality
          : DEFAULT_SCENARIO_CONFIG.graphicsQuality,
        showCountryBorders: parsed.config.showCountryBorders === true,
      },
      dynamicClockSeconds: isFiniteNum(parsed.dynamicClockSeconds) ? parsed.dynamicClockSeconds : 0,
      stats,
      zoneIntegrity,
      batteries,
      launchers,
      camera: cam,
    };
  } catch {
    return null;
  }
}

export function serializeScenario(data: SavedScenarioData): string {
  return JSON.stringify(data);
}

export function getScenarioStorageKeyForMap(mapId: MapId = 'coastal_island'): string {
  return mapId === 'middle_east' ? ME_SCENARIO_STORAGE_KEY : SCENARIO_STORAGE_KEY;
}

export function saveScenarioToStorage(
  data: SavedScenarioData,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    const key = getScenarioStorageKeyForMap(data.config.mapId ?? 'coastal_island');
    storage.setItem(key, serializeScenario(data));
    return true;
  } catch {
    return false;
  }
}

export function loadScenarioFromStorage(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
  mapId: MapId = 'coastal_island'
): SavedScenarioData | null {
  if (!storage) return null;
  try {
    return parseSavedScenario(storage.getItem(getScenarioStorageKeyForMap(mapId)));
  } catch {
    return null;
  }
}

export function clearSavedScenarioFromStorage(
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
  mapId: MapId = 'coastal_island'
): void {
  if (!storage) return;
  try {
    storage.removeItem(getScenarioStorageKeyForMap(mapId));
  } catch {
    // ignore storage errors
  }
}

export function formatDefaultScenarioName(
  data: SavedScenarioData,
  lang: 'en' | 'ar' = 'ar'
): string {
  if (lang === 'en') {
    const mapLabel =
      data.config.mapId === 'middle_east' ? 'Middle East' : 'Coastal Island';
    const presetLabel =
      data.config.battlefieldPreset === 'heavy'
        ? 'Heavy Deployment'
        : data.config.battlefieldPreset === 'extended'
          ? 'Extended Deployment'
          : 'Standard Deployment';
    return `${mapLabel} — ${presetLabel}`;
  }
  const mapLabel = data.config.mapId === 'middle_east' ? 'الشرق الأوسط' : 'الجزيرة الساحلية';
  const presetLabel =
    data.config.battlefieldPreset === 'heavy'
      ? 'انتشار كثيف'
      : data.config.battlefieldPreset === 'extended'
        ? 'انتشار موسع'
        : 'انتشار قياسي';
  return `${mapLabel} — ${presetLabel}`;
}

function readRawSlotList(
  storage: Pick<Storage, 'getItem'> | null
): SavedScenarioSlot[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_SCENARIO_LIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const valid: SavedScenarioSlot[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<SavedScenarioSlot>;
      if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
      const parsedData = obj.data ? parseSavedScenario(JSON.stringify(obj.data)) : null;
      if (!parsedData) continue;
      const savedAt = isFiniteNum(obj.savedAt) ? obj.savedAt : parsedData.savedAt;
      const name =
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim().slice(0, 64)
          : formatDefaultScenarioName(parsedData);
      valid.push({
        id: obj.id,
        name,
        savedAt,
        data: { ...parsedData, savedAt },
      });
    }
    return valid;
  } catch {
    return [];
  }
}

function writeRawSlotList(
  slots: readonly SavedScenarioSlot[],
  storage: Pick<Storage, 'setItem'> | null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVED_SCENARIO_LIST_KEY, JSON.stringify(slots));
    return true;
  } catch {
    return false;
  }
}

export function listSavedScenarioSlots(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedScenarioSlot[] {
  if (!storage) return [];
  const slots = readRawSlotList(storage);
  const existingKeys = new Set(
    slots.map((s) => `${s.data.config.mapId ?? 'coastal_island'}:${s.savedAt}`)
  );

  // Include any legacy v1 single-slot saves not yet tracked in v2 list
  for (const mapId of ['coastal_island', 'middle_east'] as const) {
    const legacy = loadScenarioFromStorage(storage, mapId);
    if (!legacy) continue;
    const dedupKey = `${legacy.config.mapId ?? mapId}:${legacy.savedAt}`;
    if (!existingKeys.has(dedupKey)) {
      slots.push({
        id: `legacy_${mapId}`,
        name: formatDefaultScenarioName(legacy),
        savedAt: legacy.savedAt,
        data: legacy,
      });
      existingKeys.add(dedupKey);
    }
  }

  slots.sort((a, b) => b.savedAt - a.savedAt);
  return slots;
}

export function saveNewScenarioSlot(
  data: SavedScenarioData,
  customName?: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null,
  lang: 'en' | 'ar' = 'ar'
): { ok: boolean; slot: SavedScenarioSlot | null } {
  const normalized = parseSavedScenario(serializeScenario(data));
  if (!normalized || !storage) {
    return { ok: false, slot: null };
  }

  const savedAt = normalized.savedAt || Date.now();
  const slot: SavedScenarioSlot = {
    id: `sc_${savedAt}_${Math.random().toString(36).slice(2, 7)}`,
    name:
      customName && customName.trim()
        ? customName.trim().slice(0, 64)
        : formatDefaultScenarioName(normalized, lang),
    savedAt,
    data: { ...normalized, savedAt },
  };

  const current = readRawSlotList(storage);
  const nextList = [slot, ...current].slice(0, 24);
  const ok = writeRawSlotList(nextList, storage);
  saveScenarioToStorage(slot.data, storage);
  return { ok, slot: ok ? slot : null };
}

export function loadScenarioSlotById(
  id: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedScenarioData | null {
  if (!id || !storage) return null;
  const slots = listSavedScenarioSlots(storage);
  return slots.find((s) => s.id === id)?.data ?? null;
}

export function deleteScenarioSlotById(
  id: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): SavedScenarioSlot[] {
  if (!storage) return [];
  const before = readRawSlotList(storage);
  const target = before.find((s) => s.id === id);
  const after = before.filter((s) => s.id !== id);
  writeRawSlotList(after, storage);

  // Sync legacy v1 single-slot storage so deleted legacy or matching saves stay deleted
  for (const mapId of ['coastal_island', 'middle_east'] as const) {
    if (id === `legacy_${mapId}`) {
      clearSavedScenarioFromStorage(storage, mapId);
      continue;
    }
    const legacy = loadScenarioFromStorage(storage, mapId);
    if (legacy && target && legacy.savedAt === target.savedAt && (legacy.config.mapId ?? 'coastal_island') === (target.data.config.mapId ?? 'coastal_island')) {
      clearSavedScenarioFromStorage(storage, mapId);
    }
  }

  return listSavedScenarioSlots(storage);
}

