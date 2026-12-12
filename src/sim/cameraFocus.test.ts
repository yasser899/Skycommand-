import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBallisticCameraCycle,
  buildDefenseCameraCycle,
  pickNextCycleItem,
} from './cameraFocus';

test('buildBallisticCameraCycle cycles ballistic missiles, capped Katyusha rockets, ballistic TELs, and Katyusha trucks', () => {
  const missiles = [
    { id: 'b1', launcherId: 'tel1', missileKind: 'ballistic' as const, alive: true },
    { id: 'bDead', launcherId: 'tel1', missileKind: 'ballistic' as const, alive: false },
    { id: 'k1_a', launcherId: 'kat1', missileKind: 'katyusha' as const, alive: true },
    { id: 'k1_b', launcherId: 'kat1', missileKind: 'katyusha' as const, alive: true },
    { id: 'k2_a', launcherId: 'kat2', missileKind: 'katyusha' as const, alive: true },
    { id: 'k3_a', launcherId: 'kat3', missileKind: 'katyusha' as const, alive: true },
    { id: 'k4_a', launcherId: 'kat4', missileKind: 'katyusha' as const, alive: true },
  ];
  const launchers = [
    { id: 'kat1', launcherType: 'katyusha' as const },
    { id: 'tel1', launcherType: 'ballistic' as const },
    { id: 'kat2', launcherType: 'katyusha' as const },
  ];

  const cycle = buildBallisticCameraCycle(missiles, launchers);
  assert.deepEqual(
    cycle.map((c) => c.key),
    [
      'missile:b1',
      'missile:k1_b', // newest per kat1
      'missile:k2_a',
      'missile:k3_a', // capped at 3 active Katyusha representatives
      'launcher:tel1',
      'launcher:kat1',
      'launcher:kat2',
    ]
  );

  // Repeated presses walk smoothly without getting stuck at index 0
  let lastKey: string | null = null;
  const visited: string[] = [];
  for (let i = 0; i < cycle.length + 1; i++) {
    const picked: (typeof cycle)[number] | null = pickNextCycleItem(cycle, i > 0, lastKey);
    assert.ok(picked);
    visited.push(picked.key);
    lastKey = picked.key;
  }
  assert.deepEqual(visited.slice(0, cycle.length), cycle.map((c) => c.key));
  assert.equal(visited[cycle.length], cycle[0].key, 'Should wrap back to index 0 after full tour');
});

test('buildDefenseCameraCycle cycles S-400 interceptors, Tamir interceptors, Iron Dome, S-400, and C-RAM batteries', () => {
  const interceptors = [
    { id: 'tam1', kind: 'tamir' as const, alive: true },
    { id: 'tam2', kind: 'tamir' as const, alive: true },
    { id: 'tam3', kind: 'tamir' as const, alive: true },
    { id: 's1', kind: 's400_40n6' as const, alive: true },
    { id: 'sDead', kind: 's400_40n6' as const, alive: false },
  ];
  const batteries = [
    { id: 'cram1', batteryType: 'cram' as const },
    { id: 'dome1', batteryType: 'iron_dome' as const },
    { id: 's400_1', batteryType: 's400' as const },
  ];

  const cycle = buildDefenseCameraCycle(interceptors, batteries);
  assert.deepEqual(
    cycle.map((c) => `${c.key}:${c.subKind}`),
    [
      'interceptor:s1:s400',
      'interceptor:tam1:iron_dome',
      'interceptor:tam2:iron_dome',
      'battery:dome1:iron_dome',
      'battery:s400_1:s400',
      'battery:cram1:cram',
    ]
  );

  // When an interceptor expires mid-cycle, pickNextCycleItem gracefully resumes from index 0
  const shrunkCycle = buildDefenseCameraCycle([], batteries);
  const resumed = pickNextCycleItem(shrunkCycle, true, 'interceptor:tam1');
  assert.equal(resumed?.key, 'battery:dome1');
});
