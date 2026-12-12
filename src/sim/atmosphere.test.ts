import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAtmosphericLayer,
  CLOUD_CLUSTER_TOTAL,
  CLOUD_PUFFS_PER_CLUSTER,
  computeAtmosphereState,
  DYNAMIC_CYCLE_DURATION_SECONDS,
  generateTroposphericClouds,
  TROPOSPHERE_CLOUD_MAX_Y,
  TROPOSPHERE_CLOUD_MIN_Y,
} from './atmosphere';
import {
  getBattlefieldPresetDeployment,
  loadGraphicsQualityFromStorage,
  loadScenarioFromStorage,
  parseSavedScenario,
  saveGraphicsQualityToStorage,
  saveScenarioToStorage,
  type SavedScenarioData,
} from './scenarioStorage';
import {
  AIRSTRIP_CENTER,
  ALPINE_LAKE_CENTER,
  CITY_CENTER,
  EAST_FRONTIER_CENTER,
  EAST_TOWN_CENTER,
  getTerrainHeight,
  getTerrainSlope,
  isValidLandPoint,
  NORTH_TOWN_CENTER,
  OUTER_LAUNCH_ISLANDS,
  SOUTH_TOWN_CENTER,
  WORLD_HALF_SIZE,
} from './terrain';
import { computeBallisticLaunchProfile, stepBallisticMissile, type BallisticMissile } from './physics';
import {
  buildBallisticFlightDNA,
  deriveUniqueFlightSeed,
  evaluateBallisticFlightState,
  type BallisticArchetype,
  type SeparationStyle,
} from './ballisticFlightProfile';

test('atmosphere distinguishes day, night, and dynamic solar cycle seamlessly', () => {
  const day = computeAtmosphereState('day', 0, 200);
  const night = computeAtmosphereState('night', 0, 200);

  assert.ok(day.daylightFactor > 0.9, `Daylight factor should be high in day mode: ${day.daylightFactor}`);
  assert.ok(day.cityGlowFactor < 0.05, 'City night lights should turn off during bright day');
  assert.ok(day.sunIntensity > night.sunIntensity);
  assert.ok(day.skyMid.b > night.skyMid.b, 'Day sky should be brighter blue than night');

  assert.ok(night.daylightFactor < 0.05, `Daylight factor should be near 0 at night: ${night.daylightFactor}`);
  assert.ok(night.cityGlowFactor > 0.9, 'City lights should illuminate at night');
  assert.ok(night.starOpacity > 0.7, 'Stars should be crisp at night');

  // Dynamic mode smoothly spans bright daytime and dark night over one full cycle
  let minDaylight = 1;
  let maxDaylight = 0;
  for (let t = 0; t <= DYNAMIC_CYCLE_DURATION_SECONDS; t += 5) {
    const s = computeAtmosphereState('dynamic', t, 200);
    minDaylight = Math.min(minDaylight, s.daylightFactor);
    maxDaylight = Math.max(maxDaylight, s.daylightFactor);
  }
  assert.ok(maxDaylight > 0.85, `Dynamic cycle must reach full day (${maxDaylight})`);
  assert.ok(minDaylight < 0.08, `Dynamic cycle must reach night (${minDaylight})`);
});

test('vertical atmospheric layers transition smoothly from Troposphere to Near-Space', () => {
  const tropo = computeAtmosphereState('day', 0, 120);
  const strato = computeAtmosphereState('day', 0, 1100);
  const meso = computeAtmosphereState('day', 0, 2200);
  const space = computeAtmosphereState('day', 0, 3800);

  assert.equal(tropo.layerId, 'troposphere');
  assert.equal(strato.layerId, 'stratosphere');
  assert.equal(meso.layerId, 'mesosphere');
  assert.equal(space.layerId, 'exosphere');

  assert.ok(classifyAtmosphericLayer(3800).displayAltitudeKm > 60);

  // Fog thins monotonically as altitude climbs toward near-space
  assert.ok(tropo.fogDensity > strato.fogDensity);
  assert.ok(strato.fogDensity > space.fogDensity);

  // Zenith sky darkens into deep space and stars emerge even during daytime at high altitude
  assert.ok(tropo.skyTop.b > space.skyTop.b);
  assert.equal(tropo.starOpacity, 0);
  assert.ok(space.starOpacity > 0.75, `Stars should emerge in high-altitude near-space (${space.starOpacity})`);
  assert.ok(space.limbGlowIntensity > strato.limbGlowIntensity);

  // Clouds exist cleanly in Troposphere, stay visible below when zooming out over the continent, and fade before deep black space
  assert.ok(tropo.cloudOpacity > 0.3, `Tropospheric clouds should be visible in daytime (${tropo.cloudOpacity})`);
  assert.ok(computeAtmosphereState('day', 0, 1800).cloudOpacity > 0.25, 'Clouds must stay visible below when zoomed out over the continent');
  assert.ok(space.cloudOpacity > 0.2, 'Earth cloud cover below should remain visible in upper orbital view');
  assert.ok(computeAtmosphereState('day', 0, 7500).cloudOpacity > 0.1, 'Clouds should still softly drape the horizon at 7.5km orbital view');
  assert.equal(computeAtmosphereState('day', 0, 15000).cloudOpacity, 0, 'Clouds fade cleanly at extreme deep-space altitude');
});

test('tropospheric clouds stay strictly below ballistic apogees, clear mountains, and scale evenly', () => {
  const clouds = generateTroposphericClouds(
    CLOUD_CLUSTER_TOTAL,
    CLOUD_PUFFS_PER_CLUSTER,
    getTerrainHeight
  );
  assert.equal(clouds.length, CLOUD_CLUSTER_TOTAL * CLOUD_PUFFS_PER_CLUSTER);
  assert.equal(clouds.length, 1920);

  for (const puff of clouds) {
    assert.ok(
      puff.y >= TROPOSPHERE_CLOUD_MIN_Y && puff.y <= TROPOSPHERE_CLOUD_MAX_Y,
      `Cloud puff altitude ${puff.y} must stay strictly inside Troposphere [${TROPOSPHERE_CLOUD_MIN_Y}, ${TROPOSPHERE_CLOUD_MAX_Y}]`
    );
    assert.equal(classifyAtmosphericLayer(puff.y).layerId, 'troposphere');
    const groundY = getTerrainHeight(puff.x, puff.z);
    assert.ok(
      puff.y >= groundY + 25,
      `Cloud puff at (${Math.round(puff.x)}, ${Math.round(puff.z)}) y=${puff.y.toFixed(1)} must clear terrain height ${groundY.toFixed(1)}`
    );
  }

  // Even the shortest standard preset ballistic arc must soar well above the entire cloud deck
  const dep = getBattlefieldPresetDeployment('standard');
  for (const l of dep.launchers) {
    const o = { x: l.x, y: getTerrainHeight(l.x, l.z) + 4, z: l.z };
    const t = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
    const prof = computeBallisticLaunchProfile(o, t, 0.5);
    assert.ok(
      prof.estimatedApogee > TROPOSPHERE_CLOUD_MAX_Y + 350,
      `Standard launcher apogee (${prof.estimatedApogee.toFixed(1)}m) must clear cloud deck (${TROPOSPHERE_CLOUD_MAX_Y}m)`
    );
  }

  // Low-quality prefix (560 puffs) must still span the expanded circular continental theatre (> 32km radius)
  let maxLowRad = 0;
  for (let i = 0; i < 560; i++) {
    maxLowRad = Math.max(maxLowRad, Math.hypot(clouds[i].x - 6800, clouds[i].z));
  }
  assert.ok(maxLowRad > 32000, `Low graphics tier cloud prefix should still span expanded circular theatre (${maxLowRad.toFixed(0)}m)`);
});

test('scenario storage roundtrips valid saves and rejects corrupted payloads safely', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const sample: SavedScenarioData = {
    version: 1,
    savedAt: 1700000000000,
    config: {
      timeOfDay: 'night',
      battlefieldPreset: 'extended',
      salvoStaggerSeconds: 1.0,
    },
    dynamicClockSeconds: 42.5,
    stats: {
      missilesLaunched: 7,
      interceptsCount: 5,
      impactsCount: 1,
    },
    batteries: [{ x: 110, z: 115, ammo: 4, autoIntercept: true, batteryType: 's400' }],
    launchers: [{ x: 2050, z: -580, targetX: -170, targetZ: 40, ammo: 1, fireCooldown: 0 }],
    camera: { targetX: 100, targetY: 50, targetZ: 20, posX: -600, posY: 420, posZ: 700 },
  };

  assert.equal(saveScenarioToStorage(sample, mockStorage), true);
  const loaded = loadScenarioFromStorage(mockStorage);
  assert.ok(loaded);
  assert.equal(loaded.config.timeOfDay, 'night');
  assert.equal(loaded.config.battlefieldPreset, 'extended');
  assert.equal(loaded.batteries[0].ammo, 4);
  assert.equal(loaded.batteries[0].batteryType, 's400');
  assert.equal(loaded.stats.interceptsCount, 5);

  assert.equal(parseSavedScenario('not-json'), null);
  assert.equal(parseSavedScenario(JSON.stringify({ version: 99 })), null);
});

test('all battlefield preset coordinates lie on valid dry land inside expanded 88km theatre', () => {
  assert.ok(WORLD_HALF_SIZE >= 44000);
  for (const preset of ['standard', 'extended', 'heavy'] as const) {
    const dep = getBattlefieldPresetDeployment(preset);
    for (const b of dep.batteries) {
      assert.equal(
        isValidLandPoint(b.x, b.z),
        true,
        `Preset ${preset} battery (${b.x}, ${b.z}) must be on valid dry land`
      );
    }
    for (const l of dep.launchers) {
      assert.equal(
        isValidLandPoint(l.x, l.z),
        true,
        `Preset ${preset} launcher (${l.x}, ${l.z}) must be on valid dry land`
      );
    }
  }
});

test('terrain forms a true 360-degree circular ocean-surrounded continent with flat landmarks and alpine lake', () => {
  // All 4 cardinal edges far outside 88km continental coast must be open ocean
  assert.ok(getTerrainHeight(0, -28000) <= 0, 'Far North should be ocean');
  assert.ok(getTerrainHeight(0, 28000) <= 0, 'Far South should be ocean');
  assert.ok(getTerrainHeight(34000, 0) <= 0, 'Far East should be ocean');
  assert.ok(getTerrainHeight(-26000, 0) <= 0, 'Far West should be ocean');
  assert.ok(getTerrainHeight(-700, 0) <= 0, 'Western harbor bay must be ocean');

  // Offshore islets rise cleanly above sea level
  assert.ok(getTerrainHeight(-5600, -5400) > 40, 'NW islet should rise above sea level');
  assert.ok(getTerrainHeight(-5200, 5200) > 25, 'SW islet should rise above sea level');

  // Strategic plateaus sit flat on dry land, alpine lake sits below sea level
  assert.ok(isValidLandPoint(AIRSTRIP_CENTER.x, AIRSTRIP_CENTER.z));
  assert.ok(getTerrainSlope(AIRSTRIP_CENTER.x, AIRSTRIP_CENTER.z) < 0.02);
  assert.ok(isValidLandPoint(SOUTH_TOWN_CENTER.x, SOUTH_TOWN_CENTER.z));
  assert.ok(isValidLandPoint(EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z));
  assert.ok(isValidLandPoint(NORTH_TOWN_CENTER.x, NORTH_TOWN_CENTER.z));
  assert.ok(isValidLandPoint(EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z));
  assert.ok(getTerrainHeight(ALPINE_LAKE_CENTER.x, ALPINE_LAKE_CENTER.z) < -1);
});

test('cross-continent 5.8km and 27km strategic ballistic shots hit within CEP tolerance', () => {
  const origin = { x: 5650, y: getTerrainHeight(5650, 620) + 4, z: 620 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.51, { x: 1.2, y: 0, z: -0.5 });

  const missile: BallisticMissile = {
    id: 'island_cross_1',
    launcherId: 'tel_far_east',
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
    seed: 0.51,
    trailSeed: 0.51,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  let maxApogee = 0;
  for (let i = 0; i < 2000 && missile.alive; i++) {
    stepBallisticMissile(missile, 0.05, { x: 1.2, y: 0, z: -0.5 });
    if (missile.position.y > maxApogee) maxApogee = missile.position.y;
  }

  assert.equal(missile.alive, false);
  assert.ok(maxApogee > 1800, `Expected 5.8km shot apogee > 1800m, got ${maxApogee.toFixed(1)}m`);
  const err = Math.hypot(missile.position.x - target.x, missile.position.z - target.z);
  assert.ok(err < 180, `Expected 5.8km ballistic CEP < 180m, got ${err.toFixed(1)}m`);

  // 27km strategic shot from outer island bastion
  const farIsland = OUTER_LAUNCH_ISLANDS[0];
  const farOrigin = { x: farIsland.x, y: getTerrainHeight(farIsland.x, farIsland.z) + 4, z: farIsland.z };
  const farProf = computeBallisticLaunchProfile(farOrigin, target, 0.24, { x: 1.0, y: 0, z: -0.4 });
  const farMissile: BallisticMissile = {
    id: 'strategic_27km',
    launcherId: 'tel_27km',
    position: { ...farOrigin },
    velocity: { ...farProf.initialVelocity },
    origin: { ...farOrigin },
    target: { ...target },
    age: 0,
    boostDuration: farProf.boostDuration,
    boostAccel: farProf.boostAccel,
    boostDir: { ...farProf.boostDir },
    alive: true,
    intercepted: false,
    seed: 0.24,
    trailSeed: 0.24,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };
  let farApogee = 0;
  for (let i = 0; i < 4200 && farMissile.alive; i++) {
    stepBallisticMissile(farMissile, 0.05, { x: 1.0, y: 0, z: -0.4 });
    if (farMissile.position.y > farApogee) farApogee = farMissile.position.y;
  }
  assert.equal(farMissile.alive, false);
  assert.ok(farApogee > 4500, `Expected 27km strategic shot apogee > 4500m, got ${farApogee.toFixed(1)}m`);
  const farErr = Math.hypot(farMissile.position.x - target.x, farMissile.position.z - target.z);
  assert.ok(farErr < 260, `Expected 27km ballistic CEP < 260m, got ${farErr.toFixed(1)}m`);
});

test('ballistic flight DNA is seed-reproducible and structurally non-repeating across launches', () => {
  const s1 = deriveUniqueFlightSeed(1, 0.17);
  const s2 = deriveUniqueFlightSeed(2, 0.63);
  const s3 = deriveUniqueFlightSeed(3, 0.41);
  const s4 = deriveUniqueFlightSeed(4, 0.89);

  const dna1a = buildBallisticFlightDNA(s1, 2400, [], []);
  const dna1b = buildBallisticFlightDNA(s1, 2400, [], []);
  assert.deepEqual(dna1a, dna1b, 'Identical seed must reproduce identical flight choreography for bug testing');

  const recent: BallisticArchetype[] = [dna1a.archetype];
  const recentSep: SeparationStyle[] = [dna1a.separationStyle];

  const dna2 = buildBallisticFlightDNA(s2, 2400, recent, recentSep);
  recent.push(dna2.archetype);
  recentSep.push(dna2.separationStyle);

  const dna3 = buildBallisticFlightDNA(s3, 2400, recent, recentSep);
  recent.push(dna3.archetype);
  recentSep.push(dna3.separationStyle);

  const dna4 = buildBallisticFlightDNA(s4, 2400, recent, recentSep);

  assert.notEqual(dna2.archetype, dna1a.archetype, 'Consecutive launch must not repeat archetype');
  assert.notEqual(dna3.archetype, dna2.archetype, 'Third launch must not repeat second');
  assert.notEqual(dna3.archetype, dna1a.archetype, 'Third launch must avoid recent archetype window');

  const sepSet = new Set([
    dna1a.separationStyle,
    dna2.separationStyle,
    dna3.separationStyle,
    dna4.separationStyle,
  ]);
  assert.equal(sepSet.size, 4, 'Four consecutive launches must cycle through all 4 distinct separation styles');
  assert.notEqual(dna1a.sepLateralAzimuthRad, dna2.sepLateralAzimuthRad, 'Separation azimuth must vary across launches');
  assert.notEqual(dna1a.sepTumblePitchRate, dna2.sepTumblePitchRate, 'Detached stage tumble rate must vary across launches');
  assert.notEqual(dna1a.smokeCutoffAlt, dna2.smokeCutoffAlt, 'Smoke cutoff timing must vary naturally');
  assert.notEqual(dna1a.camAscentYawDeg, dna2.camAscentYawDeg, 'Camera ascent framing must vary across launches');
});

test('ballistic flight phases transition cleanly from Ascent to Vacuum Space (no smoke) to Re-entry Plasma', () => {
  const origin = { x: 5650, y: getTerrainHeight(5650, 620) + 4, z: 620 };
  const target = { x: CITY_CENTER.x, y: getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z), z: CITY_CENTER.z };
  const profile = computeBallisticLaunchProfile(origin, target, 0.33, { x: 1, y: 0, z: 0 });
  const dna = buildBallisticFlightDNA(0.42, profile.estimatedApogee, []);

  const missile: BallisticMissile = {
    id: 'phase_test_1',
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
    seed: 0.33,
    trailSeed: 0.42,
    maxApogee: origin.y,
    assignedInterceptorIds: [],
    attemptedBatteryIds: [],
  };

  let sawAscentSmoke = false;
  let stage1SepAge: number | null = null;
  let stage2SepAge: number | null = null;
  let sawSpaceNoSmoke = false;
  let sawSpaceEffects = false;
  let maxReentryHeat = 0;

  for (let i = 0; i < 2000 && missile.alive; i++) {
    const ev = stepBallisticMissile(missile, 0.05, { x: 1, y: 0, z: 0 });
    if (ev) break;
    const st = evaluateBallisticFlightState(
      missile.position.y,
      missile.velocity.x,
      missile.velocity.y,
      missile.velocity.z,
      missile.age,
      missile.boostDuration,
      missile.maxApogee ?? origin.y,
      dna,
      getTerrainHeight(missile.position.x, missile.position.z)
    );
    if (st.stage1Detached && stage1SepAge === null) {
      stage1SepAge = missile.age;
    }
    if (st.stage2Detached && stage2SepAge === null) {
      assert.ok(st.stage1Detached, 'Stage 2 cannot detach before Stage 1');
      stage2SepAge = missile.age;
    }
    if (st.phase === 'boost_ascent' && st.denseAtmosphereFactor > 0.7 && st.boostFactor > 0.4) {
      sawAscentSmoke = true;
    }
    if (st.phase === 'exo_space' && st.spaceVacuumFactor > 0.7 && st.denseAtmosphereFactor === 0 && st.reentryHeatFactor === 0) {
      sawSpaceNoSmoke = true;
      if (st.rarefiedPlumeFactor > 0.35 && st.spaceBeaconIntensity > 0.55) {
        sawSpaceEffects = true;
      }
    }
    if (st.phase === 'reentry' || st.phase === 'terminal_dive') {
      maxReentryHeat = Math.max(maxReentryHeat, st.reentryHeatFactor);
    }
  }

  assert.equal(sawAscentSmoke, true, 'Must exhibit dense lower-atmosphere boost phase');
  assert.ok(stage1SepAge !== null && stage1SepAge > 0.25, 'Stage 1 booster must detach cleanly after burn');
  assert.ok(
    stage2SepAge !== null && stage2SepAge > stage1SepAge + 0.4,
    `Stage 2 sustainer (${stage2SepAge}) must detach strictly after Stage 1 (${stage1SepAge})`
  );
  assert.equal(sawSpaceNoSmoke, true, 'Must enter vacuum exo-space with zero atmospheric smoke');
  assert.equal(sawSpaceEffects, true, 'Must exhibit vacuum exhaust plume and long-range optical visibility in space');
  assert.ok(maxReentryHeat > 0.3, `Must exhibit strong thermal plasma glow on atmospheric re-entry (${maxReentryHeat.toFixed(2)})`);
});

test('outer ballistic launch islands form flat dry strategic plateaus', () => {
  assert.ok(OUTER_LAUNCH_ISLANDS.length >= 3);
  for (const island of OUTER_LAUNCH_ISLANDS) {
    assert.equal(
      isValidLandPoint(island.x, island.z),
      true,
      `Outer island (${island.x}, ${island.z}) center must be valid dry land`
    );
    const slope = getTerrainSlope(island.x, island.z);
    assert.ok(
      slope < 0.08,
      `Outer island (${island.x}, ${island.z}) launch plateau slope should be < 0.08, got ${slope.toFixed(4)}`
    );
  }
});

test('settlements sit on natural open terraces without encircling pit craters', () => {
  const sampleMaxRimDelta = (cx: number, cz: number, ringRadius: number) => {
    const centerY = getTerrainHeight(cx, cz);
    let maxSurrounding = -Infinity;
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const h = getTerrainHeight(cx + Math.cos(ang) * ringRadius, cz + Math.sin(ang) * ringRadius);
      if (h > maxSurrounding) maxSurrounding = h;
    }
    return maxSurrounding - centerY;
  };

  assert.ok(sampleMaxRimDelta(CITY_CENTER.x, CITY_CENTER.z, 260) < 25, 'Capital must not be trapped in a crater rim');
  assert.ok(sampleMaxRimDelta(SOUTH_TOWN_CENTER.x, SOUTH_TOWN_CENTER.z, 280) < 25, 'South Town must not sit in a crater');
  assert.ok(sampleMaxRimDelta(EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z, 350) < 25, 'East Town must perch atop highland crest without crater wall');
  assert.ok(sampleMaxRimDelta(NORTH_TOWN_CENTER.x, NORTH_TOWN_CENTER.z, 350) < 35, 'North Citadel must perch open without crater rim');
  assert.ok(sampleMaxRimDelta(EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z, 340) < 35, 'East Frontier City must sit open without crater rim');
  assert.ok(sampleMaxRimDelta(AIRSTRIP_CENTER.x, AIRSTRIP_CENTER.z, 380) < 35, 'Airbase must sit open without crater trap');
});

test('graphics quality preference persists and defaults safely', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.equal(loadGraphicsQualityFromStorage(mockStorage), 'high');
  assert.equal(saveGraphicsQualityToStorage('low', mockStorage), true);
  assert.equal(loadGraphicsQualityFromStorage(mockStorage), 'low');
  assert.equal(saveGraphicsQualityToStorage('ultra', mockStorage), true);
  assert.equal(loadGraphicsQualityFromStorage(mockStorage), 'ultra');

  mockStorage.setItem('sky_shield_graphics_quality_v1', 'invalid_tier');
  assert.equal(loadGraphicsQualityFromStorage(mockStorage), 'high');
});

test('glare-free day lighting and continuous astronomical sun/moon trajectories across twilight', () => {
  const day = computeAtmosphereState('day', 0, 220);
  assert.ok(day.sunIntensity <= 1.6, `Daytime sunIntensity (${day.sunIntensity}) must avoid blowing out snow/terrain`);
  assert.ok(day.exposure <= 1.0, `Daytime exposure (${day.exposure}) must prevent snowy highlights`);

  let prev = computeAtmosphereState('dynamic', 0, 220);
  for (let t = 2; t <= DYNAMIC_CYCLE_DURATION_SECONDS; t += 2) {
    const cur = computeAtmosphereState('dynamic', t, 220);
    // Sun and Moon must stay strictly opposite celestial poles
    assert.ok(Math.abs(cur.sunDir.x + cur.moonDir.x) < 1e-6);
    assert.ok(Math.abs(cur.sunDir.y + cur.moonDir.y) < 1e-6);
    assert.ok(Math.abs(cur.sunDir.z + cur.moonDir.z) < 1e-6);
    // Shadow key light remains cleanly elevated above horizon
    assert.ok(cur.keyLightDir.y > 0.15, `keyLightDir.y must remain elevated (${cur.keyLightDir.y})`);
    // Zero sudden sun/moon jump across twilight
    const jump = Math.hypot(
      cur.sunDir.x - prev.sunDir.x,
      cur.sunDir.y - prev.sunDir.y,
      cur.sunDir.z - prev.sunDir.z
    );
    assert.ok(jump < 0.08, `Astronomical sun vector jumped (${jump}) at dynamic t=${t}s`);
    prev = cur;
  }
});


