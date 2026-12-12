import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITY_CENTER,
  EAST_FRONTIER_CENTER,
  EAST_TOWN_CENTER,
  getTerrainHeight,
  getTerrainSlope,
  isValidLandPoint,
  NORTH_TOWN_CENTER,
  OUTER_LAUNCH_ISLANDS,
  sampleFootprintGround,
  SOUTH_TOWN_CENTER,
} from './terrain';
import {
  clampKatyushaTarget,
  compactAliveInPlace,
  computeBallisticLaunchProfile,
  computeCityDefenseIntegration,
  computeKatyushaLaunchProfile,
  computeKatyushaSalvoInterval,
  computeTrajectoryPreviewPoints,
  CRAM_COASTAL_RANGE,
  CRAM_COASTAL_VERT_RANGE,
  CRAM_ME_RANGE,
  CRAM_SLEW_RATE_RAD,
  createInterceptor,
  findDefendedZoneForPoint,
  INTERCEPTOR_MAX_SPEED,
  INTERCEPTOR_PROXIMITY_RADIUS,
  IRON_DOME_COASTAL_RANGE,
  IRON_DOME_COASTAL_VERT_RANGE,
  IRON_DOME_ME_RANGE,
  IRON_DOME_ME_VERT_RANGE,
  isTargetWithinBatteryEnvelope,
  KATYUSHA_MAX_AMMO,
  KATYUSHA_MAX_RANGE_COASTAL,
  KATYUSHA_MAX_RANGE_ME,
  KATYUSHA_RELOAD_SECONDS,
  LAUNCHER_COOLDOWN_SECONDS,
  runBatteryRadarAndFire,
  S400_MAX_SPEED,
  S400_MIN_ENGAGE_RANGE,
  S400_RADAR_RANGE,
  seededRandom,
  solveCramLeadPoint,
  stepBallisticMissile,
  stepCramBatteries,
  stepCramProjectiles,
  stepInterceptor,
  stepLauncherCooldowns,
  type BallisticLauncher,
  type BallisticMissile,
  type CramProjectile,
  type InterceptorMissile,
  type IronDomeBattery,
} from './physics';
import { getBattlefieldPresetDeployment } from './scenarioStorage';
import {
  buildS400LaunchDNA,
  evaluateS400FlightState,
  type S400LaunchStyle,
} from './s400Profile';

test('terrain heightfield is deterministic and keeps coastal bay below sea level', () => {
  const hCity1 = getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z);
  const hCity2 = getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z);
  assert.equal(hCity1, hCity2);
  assert.ok(hCity1 > 10 && hCity1 < 20, `Expected city plateau ~14m, got ${hCity1}`);
  assert.equal(isValidLandPoint(CITY_CENTER.x, CITY_CENTER.z), true);

  // Far west bay should be underwater
  const hSea = getTerrainHeight(-700, 0);
  assert.ok(hSea <= 0, `Expected sea height <= 0, got ${hSea}`);
  assert.equal(isValidLandPoint(-700, 0), false);

  // Slope & footprint helpers return finite normalized values
  const slopeCity = getTerrainSlope(CITY_CENTER.x, CITY_CENTER.z);
  assert.ok(slopeCity >= 0 && slopeCity < 0.05, `Expected flat city plateau, got slope ${slopeCity}`);
  const fp = sampleFootprintGround(760, -180, 6);
  assert.ok(fp.minY <= fp.avgY && fp.avgY <= fp.maxY);
  assert.ok(fp.normal.y > 0.7);
});

test('ballistic solver hits within natural CEP of designated target and varies per launch seed', () => {
  const origin = { x: 750, y: getTerrainHeight(750, -300) + 4, z: -300 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };

  const simulateShot = (seed: number) => {
    const profile = computeBallisticLaunchProfile(origin, target, seed, { x: 1.5, y: 0, z: -0.8 });
    const missile: BallisticMissile = {
      id: `m_${seed}`,
      launcherId: 'l1',
      position: { ...origin },
      velocity: { ...profile.initialVelocity },
      origin: { ...origin },
      target: { ...target },
      age: 0,
      boostDuration: profile.boostDuration,
      boostAccel: profile.boostAccel,
      boostDir: { ...profile.boostDir },
      alive: true,
      intercepted: false,
      seed,
      trailSeed: seed,
      assignedInterceptorIds: [],
    };
    let maxApogee = 0;
    for (let i = 0; i < 600 && missile.alive; i++) {
      stepBallisticMissile(missile, 0.05, { x: 1.5, y: 0, z: -0.8 });
      if (missile.position.y > maxApogee) maxApogee = missile.position.y;
    }
    return { impact: missile.position, alive: missile.alive, maxApogee };
  };

  const shot1 = simulateShot(0.17);
  const shot2 = simulateShot(0.83);

  assert.equal(shot1.alive, false);
  assert.equal(shot2.alive, false);
  assert.ok(shot1.maxApogee > 200, `Expected high ballistic apogee > 200m, got ${shot1.maxApogee}`);

  const err1 = Math.hypot(shot1.impact.x - target.x, shot1.impact.z - target.z);
  assert.ok(err1 < 90, `Expected ballistic impact near target (< 90m CEP), got ${err1.toFixed(1)}m`);

  const diffBetweenShots = Math.hypot(shot1.impact.x - shot2.impact.x, shot1.impact.z - shot2.impact.z);
  assert.ok(diffBetweenShots > 0.5, 'Expected distinct dispersion across different launch seeds');
});

test('continuous segment terrain check prevents fast diving ballistic missile from tunneling through hills', () => {
  const flatGround = (_x: number, z: number) => (z > -20 && z < 20 ? 80 : 10);
  const divingMissile: BallisticMissile = {
    id: 'tunnel_test',
    launcherId: 'l1',
    position: { x: 0, y: 55, z: -25 },
    velocity: { x: 0, y: -5, z: 220 },
    origin: { x: 0, y: 100, z: -200 },
    target: { x: 0, y: 10, z: 200 },
    age: 2.0,
    boostDuration: 1.0,
    boostAccel: 40,
    boostDir: { x: 0, y: 0, z: 1 },
    alive: true,
    intercepted: false,
    seed: 0.25,
    trailSeed: 0.25,
    assignedInterceptorIds: [],
  };

  const ev = stepBallisticMissile(divingMissile, 0.25, { x: 0, y: 0, z: 0 }, flatGround);
  assert.equal(ev?.type, 'ground_impact');
  assert.equal(divingMissile.alive, false);
  assert.ok(divingMissile.position.z <= 20, `Should impact ridge instead of tunneling past z=20, got z=${divingMissile.position.z}`);
});

test('Iron Dome Tamir interceptor tracks moving ballistic threat via PN+weave and triggers proximity fuse', () => {
  const origin = { x: 850, y: getTerrainHeight(850, 200) + 4, z: 200 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.42);

  const threat: BallisticMissile = {
    id: 'threat_1',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.42,
    trailSeed: 0.42,
    assignedInterceptorIds: [],
  };

  const battery: IronDomeBattery = {
    id: 'bat_1',
    position: { x: 80, y: getTerrainHeight(80, 95), z: 95 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 1350,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  for (let i = 0; i < 36; i++) {
    stepBallisticMissile(threat, 0.05, { x: 1.0, y: 0, z: -0.5 });
  }

  const missiles = [threat];
  const interceptors: InterceptorMissile[] = [];
  let seq = 0;
  const events = runBatteryRadarAndFire(
    [battery],
    missiles,
    interceptors,
    0.05,
    () => `ic_${++seq}`,
    { value: 1 },
    { guaranteedEngage: true, outcomeOverride: 'intercept', roll: () => 0.25 }
  );

  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'interceptor_launch');
  assert.equal(interceptors.length, 1);
  assert.equal(battery.ammo, 19);

  let intercepted = false;
  let maxSpeed = 0;
  let prevDir = { ...interceptors[0].velocity };
  for (let step = 0; step < 450; step++) {
    stepBallisticMissile(threat, 0.03, { x: 1.0, y: 0, z: -0.5 });
    const ev = stepInterceptor(interceptors[0], threat, 0.03);
    assert.ok(Number.isFinite(interceptors[0].position.x));
    assert.ok(Number.isFinite(interceptors[0].velocity.y));
    const spPrev = Math.hypot(prevDir.x, prevDir.y, prevDir.z) || 1;
    const spCurr =
      Math.hypot(
        interceptors[0].velocity.x,
        interceptors[0].velocity.y,
        interceptors[0].velocity.z
      ) || 1;
    maxSpeed = Math.max(maxSpeed, spCurr);
    const dot =
      (prevDir.x * interceptors[0].velocity.x +
        prevDir.y * interceptors[0].velocity.y +
        prevDir.z * interceptors[0].velocity.z) /
      (spPrev * spCurr);
    assert.ok(dot > 0.92, `Expected smooth trajectory without sudden jumps, dot=${dot}`);
    prevDir = { ...interceptors[0].velocity };

    if (ev?.type === 'air_intercept') {
      intercepted = true;
      break;
    }
    if (!threat.alive || !interceptors[0].alive) break;
  }

  assert.equal(intercepted, true, 'Expected Iron Dome interceptor to intercept moving ballistic missile');
  assert.ok(
    maxSpeed <= INTERCEPTOR_MAX_SPEED + 1e-3,
    `Expected calibrated interceptor speed <= ${INTERCEPTOR_MAX_SPEED}, got ${maxSpeed}`
  );
  assert.equal(threat.intercepted, true);
  assert.equal(threat.alive, false);
});

test('interceptor self-destructs if its target is already destroyed mid-flight', () => {
  const battery: IronDomeBattery = {
    id: 'bat_1',
    position: { x: 0, y: 20, z: 0 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 1350,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };
  const deadTarget: BallisticMissile = {
    id: 'dead',
    launcherId: 'l1',
    position: { x: 400, y: 250, z: 0 },
    velocity: { x: -80, y: 20, z: 0 },
    origin: { x: 700, y: 40, z: 0 },
    target: { x: 0, y: 14, z: 0 },
    age: 3,
    boostDuration: 1,
    boostAccel: 50,
    boostDir: { x: -1, y: 1, z: 0 },
    alive: false,
    intercepted: true,
    seed: 0.5,
    trailSeed: 0.5,
    assignedInterceptorIds: [],
  };

  const ic = createInterceptor('ic_sd', battery, deadTarget, 0, 0.5);
  const ev = stepInterceptor(ic, deadTarget, 0.05);
  assert.equal(ev?.type, 'interceptor_self_destruct');
  assert.equal(ic.alive, false);
});

test('ballistic launcher holds 1 missile only and reloads after cooldown expires', () => {
  const launcher: BallisticLauncher = {
    id: 'tel_1',
    position: { x: 700, y: 40, z: 0 },
    target: null,
    yaw: 0,
    selected: false,
    ammo: 0,
    maxAmmo: 1,
    fireCooldown: LAUNCHER_COOLDOWN_SECONDS,
    cooldownDuration: LAUNCHER_COOLDOWN_SECONDS,
    salvoRemaining: 0,
    salvoTarget: null,
    salvoIntervalTimer: 0,
  };

  // Partial cooldown should keep ammo at 0
  let reloaded = stepLauncherCooldowns([launcher], LAUNCHER_COOLDOWN_SECONDS * 0.5);
  assert.equal(reloaded.length, 0);
  assert.equal(launcher.ammo, 0);
  assert.ok(launcher.fireCooldown > 0);

  // Completing cooldown reloads strictly 1 missile
  reloaded = stepLauncherCooldowns([launcher], LAUNCHER_COOLDOWN_SECONDS * 0.6);
  assert.deepEqual(reloaded, ['tel_1']);
  assert.equal(launcher.fireCooldown, 0);
  assert.equal(launcher.ammo, 1);
});

test('probabilistic radar & outcome simulation produces varied intercepts, misses, and unengaged threats (never 100%)', () => {
  const rng = seededRandom(0.417);
  const origin = { x: 850, y: getTerrainHeight(850, 200) + 4, z: 200 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.35);

  const baseThreat: BallisticMissile = {
    id: 'base',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.35,
    trailSeed: 0.35,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };
  for (let i = 0; i < 32; i++) {
    stepBallisticMissile(baseThreat, 0.05, { x: 0, y: 0, z: 0 });
  }

  let engagedCount = 0;
  let unengagedCount = 0;
  let interceptModes = 0;
  let overshootModes = 0;
  let malfunctionModes = 0;
  let seq = 0;

  for (let trial = 0; trial < 90; trial++) {
    const threat: BallisticMissile = {
      ...baseThreat,
      id: `t_${trial}`,
      position: { ...baseThreat.position },
      velocity: { ...baseThreat.velocity },
      origin: { ...origin },
      target: { ...target },
      boostDir: { ...profile.boostDir },
      seed: rng(),
      trailSeed: rng(),
      assignedInterceptorIds: [],
      attemptedBatteryIds: [],
    };
    const battery: IronDomeBattery = {
      id: 'bat_prob',
      position: { x: 80, y: getTerrainHeight(80, 95), z: 95 },
      ammo: 20,
      maxAmmo: 20,
      reloadTimer: 0,
      fireCooldown: 0,
      radarRange: 1350,
      turretYaw: 0,
      nextTubeIndex: trial % 20,
      autoIntercept: true,
    };
    const interceptors: InterceptorMissile[] = [];
    runBatteryRadarAndFire(
      [battery],
      [threat],
      interceptors,
      0.05,
      () => `ic_p_${++seq}`,
      { value: trial + 1 },
      { roll: rng }
    );

    if (interceptors.length === 0) {
      unengagedCount += 1;
    } else {
      engagedCount += 1;
      const mode = interceptors[0].outcomeMode;
      if (mode === 'intercept') interceptModes += 1;
      else if (mode === 'miss_overshoot') overshootModes += 1;
      else if (mode === 'malfunction') malfunctionModes += 1;
    }
  }

  assert.ok(engagedCount > 50, `Expected majority engaged, got ${engagedCount}/90`);
  assert.ok(unengagedCount >= 4, `Expected some unengaged pass-throughs, got ${unengagedCount}/90`);
  assert.ok(interceptModes > 20, `Expected healthy intercept outcomes, got ${interceptModes}`);
  assert.ok(overshootModes >= 5, `Expected overshoot misses, got ${overshootModes}`);
  assert.ok(malfunctionModes >= 2, `Expected early malfunctions, got ${malfunctionModes}`);
});

test('miss_overshoot interceptor physically passes outside proximity radius and emits intercept_miss while threat continues', () => {
  const origin = { x: 850, y: getTerrainHeight(850, 200) + 4, z: 200 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.29);

  const threat: BallisticMissile = {
    id: 'threat_miss',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.29,
    trailSeed: 0.29,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };
  const battery: IronDomeBattery = {
    id: 'bat_m',
    position: { x: 80, y: getTerrainHeight(80, 95), z: 95 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 1350,
    turretYaw: 0,
    nextTubeIndex: 3,
    autoIntercept: true,
  };

  for (let i = 0; i < 36; i++) {
    stepBallisticMissile(threat, 0.05, { x: 0, y: 0, z: 0 });
  }

  const ic = createInterceptor('ic_miss', battery, threat, 3, 0.61, 'miss_overshoot', () => 0.5);
  let missEventType: string | null = null;
  let minTrueDist = Infinity;

  for (let step = 0; step < 500; step++) {
    stepBallisticMissile(threat, 0.03, { x: 0, y: 0, z: 0 });
    const ev = stepInterceptor(ic, threat, 0.03);
    const d = Math.hypot(
      threat.position.x - ic.position.x,
      threat.position.y - ic.position.y,
      threat.position.z - ic.position.z
    );
    minTrueDist = Math.min(minTrueDist, d);
    if (ev) {
      missEventType = ev.type;
      break;
    }
    if (!threat.alive || !ic.alive) break;
  }

  assert.equal(missEventType, 'intercept_miss');
  assert.equal(ic.alive, false);
  assert.equal(threat.alive, true, 'Threat must survive a physical overshoot miss');
  assert.equal(threat.intercepted, false);
  assert.ok(
    minTrueDist > INTERCEPTOR_PROXIMITY_RADIUS,
    `Expected overshoot to miss outside proximity radius (${INTERCEPTOR_PROXIMITY_RADIUS}m), got ${minTrueDist.toFixed(1)}m`
  );
});

test('malfunction interceptor terminates early with intercept_miss and leaves ballistic threat alive', () => {
  const origin = { x: 850, y: getTerrainHeight(850, 200) + 4, z: 200 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.52);

  const threat: BallisticMissile = {
    id: 'threat_malf',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.52,
    trailSeed: 0.52,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };
  const battery: IronDomeBattery = {
    id: 'bat_malf',
    position: { x: 80, y: getTerrainHeight(80, 95), z: 95 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 1350,
    turretYaw: 0,
    nextTubeIndex: 7,
    autoIntercept: true,
  };

  for (let i = 0; i < 36; i++) {
    stepBallisticMissile(threat, 0.05, { x: 0, y: 0, z: 0 });
  }

  const ic = createInterceptor('ic_malf', battery, threat, 7, 0.83, 'malfunction', () => 0.4);
  let eventType: string | null = null;
  for (let step = 0; step < 300; step++) {
    stepBallisticMissile(threat, 0.03, { x: 0, y: 0, z: 0 });
    const ev = stepInterceptor(ic, threat, 0.03);
    if (ev) {
      eventType = ev.type;
      break;
    }
    if (!threat.alive || !ic.alive) break;
  }

  assert.equal(eventType, 'intercept_miss');
  assert.equal(ic.alive, false);
  assert.ok(ic.age < 6.0, `Expected early malfunction (<6s), got ${ic.age.toFixed(2)}s`);
  assert.equal(threat.alive, true);
  assert.equal(threat.intercepted, false);
});

test('long-range ballistic missile reaches high apogee (>650m), hits near target, and is interceptable at extended range', () => {
  const origin = { x: 2150, y: getTerrainHeight(2150, 260) + 4, z: 260 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.37, { x: 1.0, y: 0, z: -0.4 });

  const missile: BallisticMissile = {
    id: 'long_range_1',
    launcherId: 'tel_far',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.37,
    trailSeed: 0.37,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  let maxApogee = 0;
  for (let i = 0; i < 1200 && missile.alive; i++) {
    stepBallisticMissile(missile, 0.05, { x: 1.0, y: 0, z: -0.4 });
    if (missile.position.y > maxApogee) maxApogee = missile.position.y;
  }

  assert.equal(missile.alive, false);
  assert.ok(maxApogee > 650, `Expected high-altitude apogee > 650m on large map, got ${maxApogee.toFixed(1)}m`);
  const err = Math.hypot(missile.position.x - target.x, missile.position.z - target.z);
  assert.ok(err < 110, `Expected long-range ballistic CEP < 110m, got ${err.toFixed(1)}m`);
});

test('same Iron Dome battery enforces Shoot-Look-Shoot 2-shot cap per threat after a miss', () => {
  const origin = { x: 2450, y: getTerrainHeight(2450, 260) + 4, z: 260 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.31);

  const threat: BallisticMissile = {
    id: 'retry_threat',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.31,
    trailSeed: 0.31,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  const battery: IronDomeBattery = {
    id: 'bat_retry',
    position: { x: 110, y: getTerrainHeight(110, 115), z: 115 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 2800,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  let interceptors: InterceptorMissile[] = [];
  let seq = 0;
  let totalLaunches = 0;
  let missCount = 0;
  let maxSimultaneousFromSameBattery = 0;

  for (let step = 0; step < 700 && threat.alive; step++) {
    const dt = 0.05;
    stepBallisticMissile(threat, dt, { x: 0, y: 0, z: 0 });
    const radarEvents = runBatteryRadarAndFire(
      [battery],
      [threat],
      interceptors,
      dt,
      () => `ic_retry_${++seq}`,
      { value: step + 1 },
      { guaranteedEngage: true, outcomeOverride: 'malfunction', roll: () => 0.1 }
    );
    totalLaunches += radarEvents.length;
    maxSimultaneousFromSameBattery = Math.max(maxSimultaneousFromSameBattery, interceptors.length);

    for (const ic of interceptors) {
      if (!ic.alive) continue;
      const ev = stepInterceptor(ic, threat, dt);
      if (ev?.type === 'intercept_miss') {
        missCount += 1;
      }
    }
    interceptors = interceptors.filter((ic) => ic.alive);
  }

  assert.equal(maxSimultaneousFromSameBattery, 1, 'Same battery must only have 1 active interceptor per threat at once');
  assert.equal(totalLaunches, 2, `Expected Shoot-Look-Shoot max 2 engagements per battery per threat, got ${totalLaunches}`);
  assert.equal(missCount, totalLaunches);
});

test('Iron Dome ignores threats predicted to land in open uninhabited areas (PIP filtering)', () => {
  const origin = { x: 1650, y: getTerrainHeight(1650, -520) + 4, z: -520 };
  const openTarget = { x: 450, y: getTerrainHeight(450, -1450), z: -1450 };
  const profile = computeBallisticLaunchProfile(origin, openTarget, 0.44);

  const openAreaThreat: BallisticMissile = {
    id: 'open_area_1',
    launcherId: 'l1',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...openTarget },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.44,
    trailSeed: 0.44,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  const battery: IronDomeBattery = {
    id: 'bat_pip',
    position: { x: 110, y: getTerrainHeight(110, 115), z: 115 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 2600,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  // Advance past radar track lock window (1.4s)
  for (let i = 0; i < 40; i++) {
    stepBallisticMissile(openAreaThreat, 0.05, { x: 0, y: 0, z: 0 });
  }

  const interceptors: InterceptorMissile[] = [];
  const events = runBatteryRadarAndFire(
    [battery],
    [openAreaThreat],
    interceptors,
    0.05,
    () => 'ic_open_1',
    { value: 1 },
    { guaranteedEngage: true, roll: () => 0.1 }
  );

  assert.equal(events.length, 0, 'Expected Iron Dome to hold fire on open-area impact');
  assert.equal(interceptors.length, 0);
  assert.equal(battery.ammo, 20);
});

test('13-15km cross-archipelago ballistic launch converges within CEP and preview arc reaches terrain', () => {
  const island = OUTER_LAUNCH_ISLANDS[0];
  const origin = { x: island.x, y: getTerrainHeight(island.x, island.z) + 4, z: island.z };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.29, { x: 1.4, y: 0, z: -0.6 });

  const missile: BallisticMissile = {
    id: 'archipelago_13km',
    launcherId: 'tel_outer_0',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.29,
    trailSeed: 0.29,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  let maxApogee = 0;
  for (let i = 0; i < 3600 && missile.alive; i++) {
    stepBallisticMissile(missile, 0.05, { x: 1.4, y: 0, z: -0.6 });
    if (missile.position.y > maxApogee) maxApogee = missile.position.y;
  }

  assert.equal(missile.alive, false);
  assert.ok(maxApogee > 3200, `Expected extreme-range ballistic apogee > 3200m, got ${maxApogee.toFixed(1)}m`);
  const err = Math.hypot(missile.position.x - target.x, missile.position.z - target.z);
  assert.ok(err < 180, `Expected 13km+ ballistic CEP < 180m, got ${err.toFixed(1)}m`);

  const preview = computeTrajectoryPreviewPoints(origin, target, 60);
  assert.ok(preview.length >= 10, `Expected sampled preview trajectory >= 10 points, got ${preview.length}`);
  const lastPt = preview[preview.length - 1];
  const previewErr = Math.hypot(lastPt.x - target.x, lastPt.z - target.z);
  assert.ok(previewErr < 180, `Expected preview arc endpoint near target (<180m), got ${previewErr.toFixed(1)}m`);
  assert.ok(
    Math.abs(lastPt.y - getTerrainHeight(lastPt.x, lastPt.z)) < 25,
    'Expected preview arc endpoint to reach ground cleanly'
  );
});

test('Iron Dome integrates defense across island cities (South & East towns) via PIP filtering', () => {
  const southThreatOrigin = { x: 400, y: getTerrainHeight(400, 1750) + 4, z: 1750 };
  const southTarget = {
    x: SOUTH_TOWN_CENTER.x,
    y: getTerrainHeight(SOUTH_TOWN_CENTER.x, SOUTH_TOWN_CENTER.z),
    z: SOUTH_TOWN_CENTER.z,
  };
  const profile = computeBallisticLaunchProfile(southThreatOrigin, southTarget, 0.41);
  const southThreat: BallisticMissile = {
    id: 'south_threat_1',
    launcherId: 'l_south',
    position: { ...southThreatOrigin },
    velocity: { ...profile.initialVelocity },
    origin: { ...southThreatOrigin },
    target: { ...southTarget },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.41,
    trailSeed: 0.41,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  for (let i = 0; i < 36; i++) {
    stepBallisticMissile(southThreat, 0.05, { x: 0, y: 0, z: 0 });
  }

  const southBattery: IronDomeBattery = {
    id: 'bat_south',
    position: { x: -855, y: getTerrainHeight(-855, 2115), z: 2115 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 2600,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  const interceptors: InterceptorMissile[] = [];
  const events = runBatteryRadarAndFire(
    [southBattery],
    [southThreat],
    interceptors,
    0.05,
    () => 'ic_south_1',
    { value: 9 },
    { guaranteedEngage: true, outcomeOverride: 'intercept', roll: () => 0.2 }
  );

  assert.equal(events.length, 1, 'South Town battery must engage threat targeting South Town');
  assert.equal(findDefendedZoneForPoint(SOUTH_TOWN_CENTER.x, SOUTH_TOWN_CENTER.z)?.id, 'south_town');
  assert.equal(findDefendedZoneForPoint(EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z)?.id, 'east_town');

  const heavy = getBattlefieldPresetDeployment('heavy');
  const heavyBats: IronDomeBattery[] = heavy.batteries.map((b, idx) => ({
    id: `hb_${idx}`,
    batteryType: b.batteryType,
    position: { x: b.x, y: getTerrainHeight(b.x, b.z), z: b.z },
    ammo: b.batteryType === 's400' ? 4 : 20,
    maxAmmo: b.batteryType === 's400' ? 4 : 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: b.batteryType === 's400' ? S400_RADAR_RANGE : 2600,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  }));

  const summary = computeCityDefenseIntegration(heavyBats, [southThreat], {
    city_capital: 100,
    harbor_port: 100,
    south_town: 82,
    east_town: 100,
    airbase: 100,
    north_town: 100,
    east_frontier: 100,
  });
  assert.equal(summary.totalZonesCount, 7);
  assert.equal(summary.coveredZonesCount, summary.totalZonesCount, 'Heavy preset must cover all 7 island & frontier zones');
  assert.equal(summary.threatenedZoneNameAr, 'المدينة الجنوبية');
  assert.ok(summary.cityIntegrityPct < 100 && summary.cityIntegrityPct >= 95);
  assert.equal(findDefendedZoneForPoint(NORTH_TOWN_CENTER.x, NORTH_TOWN_CENTER.z)?.id, 'north_town');
  assert.equal(findDefendedZoneForPoint(EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z)?.id, 'east_frontier');
});

test('ballistic missile launches slow and heavy, accelerates through boost, and reaches peak speed during descent', () => {
  const island = OUTER_LAUNCH_ISLANDS[0];
  const origin = { x: island.x, y: getTerrainHeight(island.x, island.z) + 4, z: island.z };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.42, { x: 0, y: 0, z: 0 });

  const initialSpeed = Math.hypot(
    profile.initialVelocity.x,
    profile.initialVelocity.y,
    profile.initialVelocity.z
  );
  assert.ok(initialSpeed <= 20, `Expected slow heavy liftoff speed <= 20 m/s, got ${initialSpeed.toFixed(1)}`);

  const missile: BallisticMissile = {
    id: 'speed_profile_test',
    launcherId: 'tel_test',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.42,
    trailSeed: 0.42,
    assignedInterceptorIds: [],
  };

  let speedAtHalfSec = 0;
  let speedAtBurnout = 0;
  let maxAscentSpeed = initialSpeed;
  let maxDescentSpeed = 0;

  while (missile.alive && missile.age < 120) {
    stepBallisticMissile(missile, 0.025, { x: 0, y: 0, z: 0 });
    const spd = Math.hypot(missile.velocity.x, missile.velocity.y, missile.velocity.z);
    if (Math.abs(missile.age - 0.5) < 0.02) speedAtHalfSec = spd;
    if (Math.abs(missile.age - missile.boostDuration) < 0.02) speedAtBurnout = spd;
    if (missile.velocity.y >= 0) {
      maxAscentSpeed = Math.max(maxAscentSpeed, spd);
    } else {
      maxDescentSpeed = Math.max(maxDescentSpeed, spd);
    }
  }

  assert.ok(speedAtHalfSec > initialSpeed && speedAtHalfSec < 80, `Expected gradual liftoff acceleration (${speedAtHalfSec.toFixed(1)} m/s at 0.5s)`);
  assert.ok(speedAtBurnout > initialSpeed * 10, `Expected powerful boost surge (${speedAtBurnout.toFixed(1)} m/s vs ${initialSpeed.toFixed(1)})`);
  assert.ok(
    maxDescentSpeed > maxAscentSpeed,
    `Expected fastest speed during descent (${maxDescentSpeed.toFixed(1)} > ${maxAscentSpeed.toFixed(1)})`
  );
});

test('S-400 launch DNA is deterministic per seed and non-repeating across consecutive Cold-Launches', () => {
  const dna1a = buildS400LaunchDNA(0.19, 0, []);
  const dna1b = buildS400LaunchDNA(0.19, 0, []);
  assert.deepEqual(dna1a, dna1b, 'Identical seed must reproduce identical S-400 Cold-Launch choreography');

  const recent: S400LaunchStyle[] = [dna1a.launchStyle];
  const dna2 = buildS400LaunchDNA(0.47, 1, recent);
  recent.push(dna2.launchStyle);
  const dna3 = buildS400LaunchDNA(0.73, 2, recent);
  recent.push(dna3.launchStyle);
  const dna4 = buildS400LaunchDNA(0.91, 3, recent);

  const uniqueStyles = new Set([dna1a.launchStyle, dna2.launchStyle, dna3.launchStyle, dna4.launchStyle]);
  assert.equal(uniqueStyles.size, 4, 'Four consecutive S-400 launches must cycle all 4 distinct launch choreographies');
  assert.notEqual(dna1a.ejectSpeed, dna2.ejectSpeed);
  assert.notEqual(dna1a.vernierPulseHz, dna3.vernierPulseHz);
  assert.notEqual(dna2.canisterLidKickDeg, dna4.canisterLidKickDeg);
});

test('S-400 Triumf executes vertical Cold-Launch, vernier pitch-over, mid-air booster ignition, and 40N6 long-range intercept', () => {
  const island = OUTER_LAUNCH_ISLANDS[0];
  const origin = { x: island.x, y: getTerrainHeight(island.x, island.z) + 4, z: island.z };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.37, { x: 0.8, y: 0, z: -0.3 });

  const threat: BallisticMissile = {
    id: 'strategic_threat_s400',
    launcherId: 'tel_outer_0',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.37,
    trailSeed: 0.37,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  // Advance threat into S-400 long-range 14.5km radar envelope
  for (let i = 0; i < 650 && threat.alive; i++) {
    stepBallisticMissile(threat, 0.05, { x: 0.8, y: 0, z: -0.3 });
    const dist = Math.hypot(threat.position.x - 1800, threat.position.z - 200);
    if (dist < 13000 && threat.age > 3) break;
  }

  const s400Bat: IronDomeBattery = {
    id: 'bat_s400_1',
    batteryType: 's400',
    position: { x: 1800, y: getTerrainHeight(1800, 200), z: 200 },
    ammo: 4,
    maxAmmo: 4,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: S400_RADAR_RANGE,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  const interceptors: InterceptorMissile[] = [];
  const recentStyles: S400LaunchStyle[] = [];
  const radarEv = runBatteryRadarAndFire(
    [s400Bat],
    [threat],
    interceptors,
    0.05,
    () => 's400_ic_1',
    { value: 11 },
    { guaranteedEngage: true, outcomeOverride: 'intercept', roll: () => 0.25, recentS400Styles: recentStyles }
  );

  assert.equal(radarEv.length, 1, 'S-400 must acquire and cold-launch on incoming distant ballistic threat');
  assert.equal(radarEv[0].batteryType, 's400');
  assert.equal(radarEv[0].interceptorKind, 's400_40n6');
  assert.equal(s400Bat.ammo, 3);
  assert.equal(recentStyles.length, 1);

  const ic = interceptors[0];
  assert.ok(ic.s400Dna);

  let sawColdEjectNoFlame = false;
  let sawVernierPitchOver = false;
  let ignitedAlt: number | null = null;
  let maxSpeed = 0;
  let intercepted = false;

  for (let step = 0; step < 1800 && ic.alive && threat.alive; step++) {
    const dt = 0.025;
    stepBallisticMissile(threat, dt, { x: 0.8, y: 0, z: -0.3 });
    const range = Math.hypot(
      threat.position.x - ic.position.x,
      threat.position.y - ic.position.y,
      threat.position.z - ic.position.z
    );
    const phaseState = evaluateS400FlightState(ic.age, range, ic.s400Dna!);
    if (phaseState.phase === 'cold_eject' && phaseState.coldGasFactor > 0.2 && phaseState.motorThrustFactor === 0) {
      sawColdEjectNoFlame = true;
    }
    if (phaseState.phase === 'pitch_over' && phaseState.vernierActive && phaseState.motorThrustFactor === 0) {
      sawVernierPitchOver = true;
    }

    const ev = stepInterceptor(ic, threat, dt);
    const spd = Math.hypot(ic.velocity.x, ic.velocity.y, ic.velocity.z);
    maxSpeed = Math.max(maxSpeed, spd);

    if (ev?.type === 's400_booster_ignite') {
      ignitedAlt = ev.position.y - s400Bat.position.y;
    } else if (ev?.type === 'air_intercept') {
      intercepted = true;
      break;
    }
  }

  assert.equal(sawColdEjectNoFlame, true, 'Must eject vertically on pneumatic cold gas without rocket motor flame');
  assert.equal(sawVernierPitchOver, true, 'Must fire mid-air attitude verniers before main booster ignition');
  assert.ok(ignitedAlt !== null && ignitedAlt > 14, `Main 40N6 booster must ignite high above TEL (${ignitedAlt}m)`);
  assert.ok(maxSpeed > INTERCEPTOR_MAX_SPEED && maxSpeed <= S400_MAX_SPEED + 60, `40N6 hypersonic speed (${maxSpeed.toFixed(1)}) must exceed Tamir`);
  assert.equal(intercepted, true, 'S-400 40N6 must intercept distant ballistic threat');
});

test('Layered air defense respects S-400 950m minimum engagement dead-zone', () => {
  const closeOrigin = { x: 850, y: getTerrainHeight(850, 200) + 4, z: 200 };
  const closeTarget = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(closeOrigin, closeTarget, 0.31);

  const closeThreat: BallisticMissile = {
    id: 'close_low_threat',
    launcherId: 'l_close',
    position: { ...closeOrigin },
    velocity: { ...profile.initialVelocity },
    origin: { ...closeOrigin },
    target: { ...closeTarget },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.31,
    trailSeed: 0.31,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  for (let i = 0; i < 40; i++) {
    stepBallisticMissile(closeThreat, 0.05, { x: 0, y: 0, z: 0 });
  }

  // Place S-400 battery right inside S400_MIN_ENGAGE_RANGE of the low-altitude threat
  const s400Close: IronDomeBattery = {
    id: 'bat_s400_deadzone',
    batteryType: 's400',
    position: {
      x: closeThreat.position.x - 420,
      y: getTerrainHeight(closeThreat.position.x - 420, closeThreat.position.z),
      z: closeThreat.position.z,
    },
    ammo: 4,
    maxAmmo: 4,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: S400_RADAR_RANGE,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };
  const dist = Math.hypot(
    closeThreat.position.x - s400Close.position.x,
    closeThreat.position.y - s400Close.position.y,
    closeThreat.position.z - s400Close.position.z
  );
  assert.ok(dist < S400_MIN_ENGAGE_RANGE);

  const interceptors: InterceptorMissile[] = [];
  const ev = runBatteryRadarAndFire(
    [s400Close],
    [closeThreat],
    interceptors,
    0.05,
    () => 'ic_dead',
    { value: 1 },
    { guaranteedEngage: true, roll: () => 0.1 }
  );

  assert.equal(ev.length, 0, 'S-400 must hold fire inside its minimum engagement dead-zone');
  assert.equal(s400Close.ammo, 4);
});

test('realistic Pk probability calibration reduces Iron Dome Pk against hypersonic terminal warheads while S-400 maintains midcourse effectiveness', () => {
  const mkThreat = (id: string, speed: number): BallisticMissile => ({
    id,
    launcherId: 'tel_1',
    position: { x: 3500, y: 2400, z: 0 },
    velocity: { x: -speed, y: -30, z: 0 },
    origin: { x: 18000, y: 20, z: 0 },
    target: { x: CITY_CENTER.x, y: 0, z: CITY_CENTER.z },
    age: 8,
    boostDuration: 5,
    boostAccel: 60,
    boostDir: { x: -1, y: 0.4, z: 0 },
    alive: true,
    intercepted: false,
    seed: 0.3,
    trailSeed: 0.3,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  });

  const slowThreat = mkThreat('slow_t', 160);
  const fastThreat = mkThreat('fast_t', 360);

  const batDome: IronDomeBattery = {
    id: 'bat_dome_pk',
    batteryType: 'iron_dome',
    position: { x: 100, y: 12, z: 100 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 18000,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };
  const batS400: IronDomeBattery = {
    id: 'bat_s400_pk',
    batteryType: 's400',
    position: { x: 400, y: 12, z: 100 },
    ammo: 4,
    maxAmmo: 4,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: S400_RADAR_RANGE,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  // Roll = 0.65: Tamir hits slow threat (Pk 0.76) but misses fast hypersonic threat (Pk ~0.52-0.54)
  const slowDome = createInterceptor('ic_slow', batDome, slowThreat, 0, 0.2, undefined, () => 0.65);
  const fastDome = createInterceptor('ic_fast', batDome, fastThreat, 0, 0.2, undefined, () => 0.65);
  assert.equal(slowDome.outcomeMode, 'intercept', 'Iron Dome should intercept moderate-speed threat at roll=0.65');
  assert.notEqual(fastDome.outcomeMode, 'intercept', 'Iron Dome should miss/overshoot fast hypersonic threat at roll=0.65');

  // S-400 40N6 hits fast threat cleanly at roll=0.65 (Pk 0.72) while still allowing realistic ~22-28% misses at roll=0.82
  const fastS400Hit = createInterceptor('ic_s400_hit', batS400, fastThreat, 0, 0.2, undefined, () => 0.65);
  const fastS400Miss = createInterceptor('ic_s400_miss', batS400, fastThreat, 0, 0.2, undefined, () => 0.82);
  assert.equal(fastS400Hit.outcomeMode, 'intercept');
  assert.notEqual(fastS400Miss.outcomeMode, 'intercept');
});

test('Iron Dome reliably detects & engages fast-diving ballistic warheads on flat and highland terrain even when 2 S-400 interceptors are already pursuing', () => {
  const rng = seededRandom(0.731);
  const eastGround = getTerrainHeight(EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z);

  // Fast steep reentry warhead 1.9s from highland EAST_TOWN (~282m elevation), diving at -440 m/s vertically
  const mkFastDiveThreat = (): BallisticMissile => ({
    id: 'fast_dive_highland',
    launcherId: 'tel_far',
    position: {
      x: EAST_TOWN_CENTER.x + 190,
      y: eastGround + 920,
      z: EAST_TOWN_CENTER.z - 120,
    },
    velocity: { x: -102, y: -440, z: 64 },
    origin: { x: 18000, y: 50, z: -4000 },
    target: { x: EAST_TOWN_CENTER.x, y: eastGround, z: EAST_TOWN_CENTER.z },
    age: 26,
    boostDuration: 5.5,
    boostAccel: 90,
    boostDir: { x: -0.7, y: 0.7, z: 0.1 },
    alive: true,
    intercepted: false,
    seed: 0.55,
    trailSeed: 0.55,
    assignedInterceptorIds: ['s400_a', 's400_b'],
    attemptedBatteryIds: [],
  });

  let engaged = 0;
  let intercepts = 0;
  let misses = 0;
  let seq = 0;

  for (let i = 0; i < 60; i++) {
    const threat = mkFastDiveThreat();
    const s400Bat: IronDomeBattery = {
      id: 'bat_s400_distant',
      batteryType: 's400',
      position: { x: 1500, y: getTerrainHeight(1500, 100), z: 100 },
      ammo: 4,
      maxAmmo: 4,
      reloadTimer: 0,
      fireCooldown: 0,
      radarRange: S400_RADAR_RANGE,
      turretYaw: 0,
      nextTubeIndex: 0,
      autoIntercept: true,
    };
    const ironDomeEast: IronDomeBattery = {
      id: 'bat_dome_east',
      batteryType: 'iron_dome',
      position: { x: EAST_TOWN_CENTER.x - 140, y: eastGround + 2, z: EAST_TOWN_CENTER.z + 90 },
      ammo: 20,
      maxAmmo: 20,
      reloadTimer: 0,
      fireCooldown: 0,
      radarRange: 2600,
      turretYaw: 0,
      nextTubeIndex: 0,
      autoIntercept: true,
    };

    // Two S-400 interceptors are already in mid-air pursuing `threat`
    const icS400A = createInterceptor('s400_a', s400Bat, threat, 0, 0.2, 'intercept', () => 0.2);
    const icS400B = createInterceptor('s400_b', s400Bat, threat, 1, 0.4, 'miss_overshoot', () => 0.7);
    const interceptors: InterceptorMissile[] = [icS400A, icS400B];

    const events = runBatteryRadarAndFire(
      [ironDomeEast],
      [threat],
      interceptors,
      0.05,
      () => `tamir_fast_${++seq}`,
      { value: i + 1 },
      { roll: rng }
    );

    if (events.length === 1) {
      engaged += 1;
      assert.equal(events[0].interceptorKind, 'tamir');
      const tamirIc = interceptors[interceptors.length - 1];
      if (tamirIc.outcomeMode === 'intercept') intercepts += 1;
      else misses += 1;
    }
  }

  assert.ok(
    engaged >= 40,
    `Iron Dome must engage fast-diving warhead despite active S-400 shots (got ${engaged}/60)`
  );
  assert.ok(intercepts > 10, `Expected probabilistic Tamir intercepts on fast dive, got ${intercepts}`);
  assert.ok(misses >= 8, `Expected realistic misses/malfunctions (never 100%), got ${misses}`);
});

test('high-speed relative swept proximity fuse catches head-on hypersonic warhead without tunneling', () => {
  const threat: BallisticMissile = {
    id: 'hypersonic_headon',
    launcherId: 'tel_hs',
    position: { x: 100, y: 600, z: 0 },
    velocity: { x: 0, y: -580, z: 0 },
    origin: { x: 100, y: 600, z: 0 },
    target: { x: 100, y: 12, z: 0 },
    age: 18,
    boostDuration: 4,
    boostAccel: 80,
    boostDir: { x: 0, y: 1, z: 0 },
    alive: true,
    intercepted: false,
    seed: 0.4,
    trailSeed: 0.4,
    assignedInterceptorIds: ['ic_hs'],
  };

  const bat: IronDomeBattery = {
    id: 'bat_hs',
    batteryType: 'iron_dome',
    position: { x: 100, y: 12, z: 0 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 2600,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  // Interceptor just below warhead traveling straight up toward head-on collision within dt=0.05s
  const ic = createInterceptor('ic_hs', bat, threat, 0, 0.3, 'intercept', () => 0.1);
  ic.age = 2.0;
  ic.position = { x: 100, y: 562, z: 0 };
  ic.velocity = { x: 0, y: 195, z: 0 };

  // Closing speed = 775 m/s -> moves 38.75m in dt=0.05s, crossing right through each other!
  stepBallisticMissile(threat, 0.05, { x: 0, y: 0, z: 0 });
  const ev = stepInterceptor(ic, threat, 0.05);
  assert.equal(ev?.type, 'air_intercept', 'Swept relative proximity fuse must catch head-on crossing');
  assert.equal(threat.intercepted, true);
});

test('Iron Dome always attempts to intercept fast final-stage ballistic threats while keeping Pk probabilistic', () => {
  const rng = seededRandom(0.731);
  let attempts = 0;
  let intercepts = 0;
  let nonIntercepts = 0;
  let seq = 0;

  for (let trial = 0; trial < 60; trial++) {
    const threat: BallisticMissile = {
      id: `fast_final_${trial}`,
      launcherId: 'tel_me',
      position: { x: 40, y: 820, z: -20 },
      velocity: { x: -20, y: -920, z: 10 },
      origin: { x: 18000, y: 40, z: 4000 },
      target: { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z },
      age: 34,
      boostDuration: 5.5,
      boostAccel: 220,
      boostDir: { x: -0.6, y: 0.8, z: 0 },
      alive: true,
      intercepted: false,
      seed: rng(),
      trailSeed: rng(),
      assignedInterceptorIds: [],
      attemptedBatteryIds: [],
    };
    const battery: IronDomeBattery = {
      id: 'bat_terminal',
      batteryType: 'iron_dome',
      position: { x: 120, y: getTerrainHeight(120, 80), z: 80 },
      ammo: 20,
      maxAmmo: 20,
      reloadTimer: 0,
      fireCooldown: 0,
      radarRange: 5600,
      turretYaw: 0,
      nextTubeIndex: trial % 20,
      autoIntercept: true,
    };
    const interceptors: InterceptorMissile[] = [];
    const events = runBatteryRadarAndFire(
      [battery],
      [threat],
      interceptors,
      0.05,
      () => `ic_term_${++seq}`,
      { value: trial + 1 },
      { roll: rng }
    );
    if (events.length === 1) {
      attempts += 1;
      if (interceptors[0].outcomeMode === 'intercept') intercepts += 1;
      else nonIntercepts += 1;
    }
  }

  assert.equal(attempts, 60, `Iron Dome must attempt engagement on 100% of fast terminal threats, got ${attempts}/60`);
  assert.ok(intercepts >= 20, `Expected realistic intercept rate, got ${intercepts}/60`);
  assert.ok(nonIntercepts >= 8, `Expected realistic probabilistic misses/malfunctions (<100%), got ${nonIntercepts}/60`);
});

test('Extended-range Iron Dome physically intercepts high-speed long-range ballistic missile via sprint lead-pursuit', () => {
  const origin = { x: 16500, y: getTerrainHeight(16500, -1200) + 4, z: -1200 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.37, { x: 0.6, y: 0, z: -0.2 });

  const threat: BallisticMissile = {
    id: 'ballistic_me_fast_1',
    launcherId: 'tel_far',
    position: { ...origin },
    velocity: { ...profile.initialVelocity },
    origin: { ...origin },
    target: { ...target },
    age: 0,
    boostDuration: profile.boostDuration,
    boostAccel: profile.boostAccel,
    boostDir: { ...profile.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.37,
    trailSeed: 0.37,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  const domeBattery: IronDomeBattery = {
    id: 'bat_dome_extended',
    batteryType: 'iron_dome',
    position: { x: 110, y: getTerrainHeight(110, 95), z: 95 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: 10500,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  const interceptors: InterceptorMissile[] = [];
  let seq = 0;
  let intercepted = false;

  for (let step = 0; step < 2600 && threat.alive; step++) {
    const dt = 0.035;
    stepBallisticMissile(threat, dt, { x: 0.6, y: 0, z: -0.2 });
    if (!threat.alive) break;
    runBatteryRadarAndFire(
      [domeBattery],
      [threat],
      interceptors,
      dt,
      () => `tamir_ext_${++seq}`,
      { value: step + 1 },
      { guaranteedEngage: true, outcomeOverride: 'intercept', roll: () => 0.1 }
    );
    for (const ic of interceptors) {
      if (!ic.alive) continue;
      const ev = stepInterceptor(ic, threat, dt);
      if (ev?.type === 'air_intercept') {
        intercepted = true;
        break;
      }
    }
    if (intercepted) break;
  }

  assert.equal(intercepted, true, 'Extended-range Iron Dome must physically catch fast long-range ballistic threat');
  assert.equal(threat.intercepted, true);
  assert.ok(interceptors.length >= 1 && (interceptors[0].maxSpeedOverride ?? 0) > INTERCEPTOR_MAX_SPEED);
});

test('Iron Dome has tightened horizontal radius with tall vertical ceiling strictly smaller than S-400', () => {
  assert.ok(IRON_DOME_COASTAL_RANGE < S400_RADAR_RANGE * 0.25);
  assert.ok(IRON_DOME_ME_RANGE < 38000 * 0.25);
  assert.ok(IRON_DOME_COASTAL_VERT_RANGE > IRON_DOME_COASTAL_RANGE * 2.0);
  assert.ok(IRON_DOME_ME_VERT_RANGE > IRON_DOME_ME_RANGE * 2.0);
  assert.ok(CRAM_COASTAL_RANGE < IRON_DOME_COASTAL_RANGE);
  assert.ok(CRAM_ME_RANGE < IRON_DOME_ME_RANGE);

  const dome: IronDomeBattery = {
    id: 'bat_env',
    batteryType: 'iron_dome',
    position: { x: 0, y: 20, z: 0 },
    ammo: 20,
    maxAmmo: 20,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: IRON_DOME_COASTAL_RANGE,
    verticalRange: IRON_DOME_COASTAL_VERT_RANGE,
    turretYaw: 0,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  assert.equal(
    isTargetWithinBatteryEnvelope(dome, { x: 650, y: 3900, z: 0 }),
    true,
    'Iron Dome must engage high-overhead steep targets within vertical/ellipsoidal envelope'
  );
  assert.equal(
    isTargetWithinBatteryEnvelope(dome, { x: 2600, y: 350, z: 0 }),
    false,
    'Iron Dome must NOT engage distant horizontal targets far outside its point-defense footprint'
  );
  assert.equal(
    isTargetWithinBatteryEnvelope(dome, { x: 600, y: 5200, z: 0 }),
    false,
    'Iron Dome must stay capped below S-400 upper exo-tier ceiling'
  );
});

test('Centurion C-RAM simulates real gravity-compensated lead, finite slew rate, projectile drag, M940 airburst, and varied intercepts', () => {
  const muzzle = { x: 0, y: 12, z: 0 };
  const targetPos = { x: 420, y: 280, z: -310 };
  const targetVel = { x: -110, y: -65, z: 85 };
  const lead = solveCramLeadPoint(muzzle, targetPos, targetVel);
  assert.ok(lead.tof > 0.3 && lead.tof < 0.8);
  assert.ok(lead.leadPos.x < targetPos.x, 'Lead point must predict moving target X motion');
  assert.ok(lead.leadPos.y > targetPos.y + targetVel.y * lead.tof, 'Lead solver must elevate for gravity drop');

  // Verify finite turret slew speed: facing opposite direction takes multiple ticks before firing
  const cram: IronDomeBattery = {
    id: 'cram_1',
    batteryType: 'cram',
    position: { x: 0, y: 10, z: 0 },
    ammo: 1550,
    maxAmmo: 1550,
    reloadTimer: 0,
    fireCooldown: 0,
    radarRange: CRAM_COASTAL_RANGE,
    verticalRange: CRAM_COASTAL_VERT_RANGE,
    turretYaw: Math.PI, // Facing away
    turretPitch: 0.34,
    nextTubeIndex: 0,
    autoIntercept: true,
  };

  const incoming: BallisticMissile = {
    id: 'kat_in_1',
    launcherId: 'kat_1',
    missileKind: 'katyusha',
    hitPoints: 2,
    maxHitPoints: 2,
    position: { x: 0, y: 210, z: 430 },
    velocity: { x: 0, y: -42, z: -135 },
    origin: { x: 0, y: 40, z: 4200 },
    target: { x: 0, y: 10, z: 20 },
    age: 4.5,
    boostDuration: 2.0,
    boostAccel: 65,
    boostDir: { x: 0, y: 0.7, z: -0.7 },
    alive: true,
    intercepted: false,
    seed: 0.42,
    trailSeed: 0.42,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  assert.equal(isTargetWithinBatteryEnvelope(cram, incoming.position), true);
  assert.equal(
    isTargetWithinBatteryEnvelope(cram, { x: 0, y: 220, z: 720 }),
    false,
    'Tightened C-RAM must NOT engage targets outside its close-in horizontal perimeter'
  );
  assert.equal(
    isTargetWithinBatteryEnvelope(cram, { x: 0, y: 920, z: 100 }),
    false,
    'Tightened C-RAM must stay strictly close-in vertically compared to Iron Dome'
  );
  assert.ok(CRAM_COASTAL_RANGE < IRON_DOME_COASTAL_RANGE * 0.4);

  const projectiles: CramProjectile[] = [];
  const firstStep = stepCramBatteries([cram], [incoming], projectiles, 0.05, seededRandom(11), () => 'r_0');
  assert.equal(projectiles.length, 0, 'Turret must finish slewing before firing');
  assert.ok(Math.abs(cram.turretYaw - Math.PI) >= CRAM_SLEW_RATE_RAD * 0.04);
  assert.equal(firstStep.muzzleFlashes.length, 0);

  // Run multi-second engagement across two different seeds and verify varied physical outcome timing
  const runEng = (seedNum: number) => {
    const rng = seededRandom(seedNum);
    const b: IronDomeBattery = { ...cram, turretYaw: 0, ammo: 1550 };
    const m: BallisticMissile = { ...incoming, position: { ...incoming.position }, velocity: { ...incoming.velocity }, alive: true, intercepted: false, hitPoints: 3, maxHitPoints: 3 };
    const rounds: CramProjectile[] = [];
    let seq = 0;
    let shots = 0;
    let hits = 0;
    let airbursts = 0;
    let interceptStep = -1;
    for (let s = 0; s < 140; s++) {
      const prevLen = rounds.length;
      stepCramBatteries([b], [m], rounds, 0.025, rng, () => `r_${seedNum}_${++seq}`);
      shots += rounds.length - prevLen;
      const evs = stepCramProjectiles(rounds, [m], 0.025, { x: 1.5, y: 0, z: -1 }, () => 0, rng);
      for (const ev of evs) {
        if (ev.type === 'cram_hit') hits += 1;
        else if (ev.type === 'cram_airburst') airbursts += 1;
        else if (ev.type === 'air_intercept' && interceptStep === -1) interceptStep = s;
      }
      for (let i = rounds.length - 1; i >= 0; i--) {
        if (!rounds[i].alive) rounds.splice(i, 1);
      }
      if (!m.alive && airbursts > 0) break;
    }
    return { shots, hits, airbursts, interceptStep, intercepted: m.intercepted };
  };

  const r1 = runEng(101);
  const r2 = runEng(777);
  assert.ok(r1.shots > 15 && r2.shots > 15, 'C-RAM must fire 20mm burst streams');
  assert.equal(r1.intercepted, true, 'C-RAM ballistic stream must intercept incoming rocket');
  assert.ok(r1.airbursts + r2.airbursts > 0, 'Missed rounds must self-destruct via M940 airburst fuse');
  assert.ok(
    r1.shots !== r2.shots || r1.interceptStep !== r2.interceptStep || r1.hits !== r2.hits,
    'Every C-RAM engagement must vary organically rather than replaying a fixed animation'
  );
});

test('Katyusha 20-rocket MLRS enforces short range, medium apogee, slower rocket curve, per-tube spread, and partial ammo retention', () => {
  assert.equal(KATYUSHA_MAX_AMMO, 20);
  assert.ok(KATYUSHA_MAX_RANGE_COASTAL < 12000 && KATYUSHA_MAX_RANGE_ME < 25000);

  const origin = { x: -4500, y: 20, z: 0 };
  const farTarget = { x: 9500, y: 20, z: 0 };
  const clamped = clampKatyushaTarget(origin, farTarget, KATYUSHA_MAX_RANGE_COASTAL, () => 20);
  assert.equal(clamped.clamped, true);
  const distClamped = Math.hypot(clamped.target.x - origin.x, clamped.target.z - origin.z);
  assert.ok(Math.abs(distClamped - KATYUSHA_MAX_RANGE_COASTAL) < 1e-2);

  // Compare Katyusha vs Ballistic missile over identical 5.5km shot
  const midTarget = { x: 1000, y: 20, z: 0 };
  const kProfA = computeKatyushaLaunchProfile(origin, midTarget, 0.21, { x: 1.8, y: 0, z: -0.9 }, 0);
  const kProfB = computeKatyushaLaunchProfile(origin, midTarget, 0.21, { x: 1.8, y: 0, z: -0.9 }, 14);
  const bProf = computeBallisticLaunchProfile(origin, midTarget, 0.21, { x: 1.8, y: 0, z: -0.9 });

  assert.notEqual(kProfA.aimedTarget.x, kProfB.aimedTarget.x, 'Different Katyusha tubes must produce varied dispersion');
  assert.ok(kProfA.estimatedApogee < bProf.estimatedApogee, 'Katyusha medium apogee must stay below ballistic arc');
  assert.ok(kProfA.boostDuration < bProf.boostDuration, 'Katyusha single solid-fuel boost is shorter than ballistic TEL');

  // Verify partial ammo retention in stepLauncherCooldowns (never reloads prematurely when rockets remain)
  const launcher: BallisticLauncher = {
    id: 'kat_partial',
    launcherType: 'katyusha',
    position: { ...origin },
    target: midTarget,
    yaw: 0,
    selected: true,
    ammo: 12,
    maxAmmo: KATYUSHA_MAX_AMMO,
    nextTubeIndex: 8,
    fireCooldown: 0.16,
    cooldownDuration: KATYUSHA_RELOAD_SECONDS,
    salvoRemaining: 0,
    salvoTarget: null,
    salvoIntervalTimer: 0,
  };
  const reloadedPartial = stepLauncherCooldowns([launcher], 0.5);
  assert.equal(reloadedPartial.length, 0);
  assert.equal(launcher.fireCooldown, 0);
  assert.equal(launcher.ammo, 12, 'Katyusha must retain remaining rockets between single shots');

  launcher.ammo = 0;
  launcher.fireCooldown = KATYUSHA_RELOAD_SECONDS;
  const reloadedFull = stepLauncherCooldowns([launcher], KATYUSHA_RELOAD_SECONDS + 0.1);
  assert.equal(reloadedFull.length, 1);
  assert.equal(launcher.ammo, 20, 'Katyusha must reload full 20 rockets after emptying rack');
  assert.equal(launcher.nextTubeIndex, 0);
});

test('computeKatyushaSalvoInterval respects user-configured salvo interval and rapid ripple at 0.0s', () => {
  // At 0.0s, shoots fast 0.16..0.28s ripple
  const rapidMin = computeKatyushaSalvoInterval(0, 0);
  const rapidMax = computeKatyushaSalvoInterval(0, 1);
  assert.ok(rapidMin >= 0.159 && rapidMin <= 0.161);
  assert.ok(rapidMax >= 0.279 && rapidMax <= 0.281);

  // At 0.5s, 1.5s, 3.0s -> respects user interval (+/-6% organic variation)
  for (const stagger of [0.5, 1.5, 3.0]) {
    const low = computeKatyushaSalvoInterval(stagger, 0);
    const mid = computeKatyushaSalvoInterval(stagger, 0.5);
    const high = computeKatyushaSalvoInterval(stagger, 1);
    assert.ok(Math.abs(low - stagger * 0.94) < 1e-4);
    assert.ok(Math.abs(mid - stagger) < 1e-4);
    assert.ok(Math.abs(high - stagger * 1.06) < 1e-4);
  }
});

test('compactAliveInPlace removes dead items in-place without changing array reference or live order', () => {
  const empty: { id: number; alive: boolean }[] = [];
  compactAliveInPlace(empty);
  assert.equal(empty.length, 0);

  const allDead = [
    { id: 1, alive: false },
    { id: 2, alive: false },
  ];
  const deadRef = allDead;
  compactAliveInPlace(allDead);
  assert.equal(allDead, deadRef);
  assert.equal(allDead.length, 0);

  const allAlive = [
    { id: 10, alive: true },
    { id: 20, alive: true },
  ];
  compactAliveInPlace(allAlive);
  assert.deepEqual(
    allAlive.map((x) => x.id),
    [10, 20]
  );

  const mixed = [
    { id: 1, alive: false },
    { id: 2, alive: true },
    { id: 3, alive: false },
    { id: 4, alive: true },
    { id: 5, alive: true },
    { id: 6, alive: false },
  ];
  const mixedRef = mixed;
  compactAliveInPlace(mixed);
  assert.equal(mixed, mixedRef, 'Array instance must be mutated in place');
  assert.deepEqual(
    mixed.map((x) => x.id),
    [2, 4, 5]
  );
});



