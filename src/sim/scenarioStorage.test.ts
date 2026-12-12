import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteScenarioSlotById,
  listSavedScenarioSlots,
  loadScenarioSlotById,
  SAVED_SCENARIO_LIST_KEY,
  saveNewScenarioSlot,
  saveScenarioToStorage,
  type SavedScenarioData,
} from './scenarioStorage';
import { getBatterySystemMeta, getLauncherSystemMeta } from './hudState';

function createMemoryStorage() {
  const mem = new Map<string, string>();
  return {
    getItem(k: string) {
      return mem.has(k) ? mem.get(k)! : null;
    },
    setItem(k: string, v: string) {
      mem.set(k, v);
    },
    removeItem(k: string) {
      mem.delete(k);
    },
    rawMap: mem,
  };
}

function makeSampleScenario(savedAt: number, mapId: 'coastal_island' | 'middle_east', cramAmmo = 1550): SavedScenarioData {
  return {
    version: 1,
    savedAt,
    config: {
      mapId,
      timeOfDay: 'day',
      battlefieldPreset: 'heavy',
      salvoStaggerSeconds: 0.75,
      graphicsQuality: 'high',
      showCountryBorders: mapId === 'middle_east',
    },
    dynamicClockSeconds: 42,
    stats: { missilesLaunched: 6, interceptsCount: 5, impactsCount: 1 },
    batteries: [
      { x: 110, z: 115, ammo: 18, autoIntercept: true, batteryType: 'iron_dome' },
      { x: 195, z: -55, ammo: cramAmmo, autoIntercept: true, batteryType: 'cram' },
      { x: 320, z: -290, ammo: 4, autoIntercept: false, batteryType: 's400' },
    ],
    launchers: [
      { x: 2650, z: -240, targetX: 110, targetZ: 115, ammo: 14, fireCooldown: 0, launcherType: 'katyusha' },
    ],
  };
}

test('Multi-slot persistent scenario storage saves, lists, loads, deletes individually, and preserves 1550 C-RAM rounds', () => {
  const storage = createMemoryStorage();

  const resA = saveNewScenarioSlot(makeSampleScenario(1000, 'coastal_island', 1520), 'هجوم ساحلي ١', storage);
  const resB = saveNewScenarioSlot(makeSampleScenario(2000, 'middle_east', 1550), 'الشرق الأوسط ٢', storage);
  assert.equal(resA.ok, true);
  assert.equal(resB.ok, true);
  assert.ok(storage.rawMap.has(SAVED_SCENARIO_LIST_KEY));

  const listed = listSavedScenarioSlots(storage);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].name, 'الشرق الأوسط ٢');
  assert.equal(listed[1].name, 'هجوم ساحلي ١');

  // Verify C-RAM 1550 ammo is NOT truncated to 600
  const loadedB = loadScenarioSlotById(resB.slot!.id, storage);
  assert.ok(loadedB);
  const cramBat = loadedB.batteries.find((b) => b.batteryType === 'cram');
  assert.equal(cramBat?.ammo, 1550);
  const s400Bat = loadedB.batteries.find((b) => b.batteryType === 's400');
  assert.equal(s400Bat?.autoIntercept, false);

  // Deleting slot A leaves slot B intact
  const afterDelete = deleteScenarioSlotById(resA.slot!.id, storage);
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, resB.slot!.id);
  assert.equal(loadScenarioSlotById(resA.slot!.id, storage), null);
  assert.ok(loadScenarioSlotById(resB.slot!.id, storage));
});

test('Multi-slot listing includes legacy v1 saves and cleans them up when deleted', () => {
  const storage = createMemoryStorage();
  saveScenarioToStorage(makeSampleScenario(3500, 'coastal_island', 1480), storage);

  const slots = listSavedScenarioSlots(storage);
  assert.equal(slots.length, 1);
  assert.equal(slots[0].id, 'legacy_coastal_island');
  assert.equal(slots[0].data.batteries[1].ammo, 1480);

  const afterDel = deleteScenarioSlotById('legacy_coastal_island', storage);
  assert.equal(afterDel.length, 0);
});

test('hudState provides distinct Arabic metadata for all air defense batteries and rocket launchers', () => {
  assert.equal(getBatterySystemMeta('cram', 'coastal_island').rangeLabelAr, '٠.٥٤ كم');
  assert.equal(getBatterySystemMeta('cram', 'middle_east').rangeLabelAr, '١.١٥ كم');
  assert.equal(getBatterySystemMeta('iron_dome', 'coastal_island').nameAr, 'القبة الحديدية');
  assert.equal(getBatterySystemMeta('s400', 'middle_east').nameAr, 'منظومة S-400');
  assert.equal(getLauncherSystemMeta('katyusha').nameAr, 'راجمة كاتيوشا BM-21');
  assert.equal(getLauncherSystemMeta('ballistic').nameAr, 'منصة بالستية ثقيلة');
});
