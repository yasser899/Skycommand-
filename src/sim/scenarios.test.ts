import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MiddleEastDemStore } from './middleEast';
import { getScenarioDeployment, SCENARIO_DEFINITIONS } from './scenarios';

function createStoreFromDisk(): MiddleEastDemStore {
  const store = new MiddleEastDemStore();
  const ovPath = path.resolve(process.cwd(), 'public/assets/me/me_overview.bin');
  const buf = fs.readFileSync(ovPath);
  store.setOverviewBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  return store;
}

test('All Middle East tactical scenarios place every battery and launcher strictly on valid dry land', () => {
  const store = createStoreFromDisk();

  for (const def of SCENARIO_DEFINITIONS) {
    const dep = getScenarioDeployment(def.id, 'middle_east', 'standard');
    assert.ok(dep.batteries.length > 0, `${def.id} must have batteries`);
    assert.ok(dep.launchers.length > 0, `${def.id} must have launchers`);
    for (const b of dep.batteries) {
      assert.ok(
        store.isValidLandPoint(b.x, b.z),
        `Battery in scenario ${def.id} at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) must be dry land`
      );
    }
    for (const l of dep.launchers) {
      assert.ok(
        store.isValidLandPoint(l.x, l.z),
        `Launcher in scenario ${def.id} at (${l.x.toFixed(1)}, ${l.z.toFixed(1)}) must be dry land`
      );
    }
  }
});

test('Lebanon & Iran vs Israel scenario includes South Lebanon Katyusha and Iran Ballistic TELs', () => {
  const dep = getScenarioDeployment('lebanon_iran_israel', 'middle_east', 'standard');
  const katyushas = dep.launchers.filter((l) => l.launcherType === 'katyusha');
  const ballistics = dep.launchers.filter((l) => l.launcherType === 'ballistic');
  assert.ok(katyushas.length >= 2, 'Should include South Lebanon Katyusha launchers');
  assert.ok(ballistics.length >= 2, 'Should include Iran Ballistic launchers');
  assert.ok(dep.batteries.some((b) => b.batteryType === 'iron_dome'));
  assert.ok(dep.batteries.some((b) => b.batteryType === 's400'));
  assert.ok(dep.batteries.some((b) => b.batteryType === 'cram'));
});

test('Destructible batteries take distance-scaled blast damage and stop engaging once destroyed', async () => {
  const { applyBlastDamageToBatteries, computeCityDefenseIntegration, runBatteryRadarAndFire } = await import('./physics');
  const bat = {
    id: 'bat_test_1',
    batteryType: 'iron_dome' as const,
    position: { x: 1000, y: 10, z: 1000 },
    ammo: 20,
    maxAmmo: 20,
    hp: 100,
    maxHp: 100,
    destroyed: false,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 4800,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  // First moderate hit damages battery without destroying it
  const killed1 = applyBlastDamageToBatteries({ x: 1050, y: 10, z: 1000 }, 240, 60, [bat]);
  assert.equal(killed1.length, 0);
  assert.ok(bat.hp! > 0 && bat.hp! < 100);
  assert.equal(bat.destroyed, false);

  // Direct heavy hit destroys battery
  const killed2 = applyBlastDamageToBatteries({ x: 1002, y: 10, z: 1000 }, 240, 120, [bat]);
  assert.deepEqual(killed2, ['bat_test_1']);
  assert.equal(bat.hp, 0);
  assert.equal(bat.destroyed, true);
  assert.equal(bat.ammo, 0);
  assert.equal(bat.autoIntercept, false);

  // Destroyed battery no longer reloads or covers cities
  runBatteryRadarAndFire([bat], [], [], 10, () => 'ic_1', { value: 1 });
  assert.equal(bat.ammo, 0);
  const summary = computeCityDefenseIntegration([bat], [], {});
  assert.equal(summary.coveredZonesCount, 0);
});

