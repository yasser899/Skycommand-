import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeBorderMiterVector,
  cullCountryLabelsScreenSpace,
  elevationMetersToSimY,
  getMiddleEastPresetDeployment,
  latLonToWorld,
  ME_DEFENDED_ZONES,
  ME_HALF_X,
  ME_HALF_Z,
  MiddleEastDemStore,
  sampleBorderSurfaceHeight,
  selectMiddleEastQuadtreeNodes,
  worldToLatLon,
  type MeBordersData,
} from './middleEast';
import {
  DEFAULT_SCENARIO_CONFIG,
  loadMeBordersToggleFromStorage,
  loadScenarioFromStorage,
  ME_SCENARIO_STORAGE_KEY,
  saveMeBordersToggleToStorage,
  saveScenarioToStorage,
  SCENARIO_STORAGE_KEY,
} from './scenarioStorage';

function createStoreFromDisk(): MiddleEastDemStore {
  const store = new MiddleEastDemStore();
  const ovPath = path.resolve(process.cwd(), 'public/assets/me/me_overview.bin');
  const buf = fs.readFileSync(ovPath);
  store.setOverviewBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  return store;
}

test('WGS84 metric projection round-trips accurately without stretching/squashing', () => {
  const points = [
    { lat: 24.7136, lon: 46.6753 }, // Riyadh
    { lat: 30.0444, lon: 31.2357 }, // Cairo
    { lat: 35.6892, lon: 51.389 },  // Tehran
    { lat: 39.9334, lon: 32.8597 }, // Ankara
    { lat: 15.3694, lon: 44.191 },  // Sanaa
  ];
  for (const pt of points) {
    const w = latLonToWorld(pt.lat, pt.lon);
    assert.ok(Math.abs(w.x) < ME_HALF_X);
    assert.ok(Math.abs(w.z) < ME_HALF_Z);
    const rt = worldToLatLon(w.x, w.z);
    assert.ok(Math.abs(rt.lat - pt.lat) < 1e-5);
    assert.ok(Math.abs(rt.lon - pt.lon) < 1e-5);
  }
  // Aspect ratio matches true cos(26.75 deg) WGS84 metric span (~1.203)
  const ratio = ME_HALF_X / ME_HALF_Z;
  assert.ok(ratio > 1.15 && ratio < 1.25, `unexpected aspect ratio ${ratio}`);
});

test('Generated Middle East DEM reproduces authentic topography, rivers, Dead Sea & bathymetry', () => {
  const store = createStoreFromDisk();

  const damavand = store.sampleAtLatLon(35.951, 52.109, false);
  assert.ok(damavand.elevMeters > 3600 && !damavand.isOcean, `Damavand elev ${damavand.elevMeters}`);
  assert.ok(damavand.simY > 360);

  const zagros = store.sampleAtLatLon(30.95, 51.43, false);
  assert.ok(zagros.elevMeters > 2600 && !zagros.isOcean, `Zagros elev ${zagros.elevMeters}`);

  const yemen = store.sampleAtLatLon(15.28, 43.97, false);
  assert.ok(yemen.elevMeters > 2300 && !yemen.isOcean, `Yemen elev ${yemen.elevMeters}`);

  // Dead Sea stays an inland sunken lake/basin, NOT open y=0 ocean
  const deadSea = store.sampleAtLatLon(31.5, 35.48, false);
  assert.equal(deadSea.isOcean, false);
  assert.equal(deadSea.isLake, true);
  assert.ok(deadSea.elevMeters < -300, `Dead Sea elev ${deadSea.elevMeters}`);
  assert.ok(deadSea.simY < -20);

  // Qattara Depression stays dry below sea level (never falsely flooded)
  const qattara = store.sampleAtLatLon(29.8, 27.5, false);
  assert.equal(qattara.isOcean, false);
  assert.ok(qattara.elevMeters < 0);

  // Ocean bathymetry contrast: shallow Persian Gulf vs deep Gulf of Oman & Red Sea rift
  const persianGulf = store.sampleAtLatLon(26.5, 51.8, false);
  const omanGulf = store.sampleAtLatLon(24.4, 58.5, false);
  const redSea = store.sampleAtLatLon(20.5, 38.2, false);
  assert.equal(persianGulf.isOcean, true);
  assert.equal(omanGulf.isOcean, true);
  assert.equal(redSea.isOcean, true);
  assert.ok(omanGulf.elevMeters < persianGulf.elevMeters - 1500);
  assert.ok(redSea.elevMeters < persianGulf.elevMeters - 800);
  assert.ok(elevationMetersToSimY(omanGulf.elevMeters, true, false) < elevationMetersToSimY(persianGulf.elevMeters, true, false));

  // Major rivers: Nile & Tigris/Baghdad marked with river channel & alluvial valley biome
  const cairoNile = store.sampleAtLatLon(30.04, 31.23, false);
  const baghdadTigris = store.sampleAtLatLon(33.31, 44.36, false);
  assert.ok(cairoNile.riverIntensity > 0 || cairoNile.riparianGreen > 0);
  assert.ok(baghdadTigris.riverIntensity > 0 || baghdadTigris.riparianGreen > 0);
});

test('Middle East regional presets & defended zones deploy strictly on valid dry land', () => {
  const store = createStoreFromDisk();

  for (const zone of ME_DEFENDED_ZONES) {
    assert.ok(
      store.isValidLandPoint(zone.x, zone.z),
      `Defended zone ${zone.nameAr} must be on valid dry land`
    );
  }

  for (const preset of ['standard', 'extended', 'heavy'] as const) {
    const dep = getMiddleEastPresetDeployment(preset);
    assert.ok(dep.batteries.length >= 3);
    assert.ok(dep.launchers.length >= 3);
    for (const b of dep.batteries) {
      assert.ok(store.isValidLandPoint(b.x, b.z), `Battery in ${preset} must be dry land`);
    }
    for (const l of dep.launchers) {
      assert.ok(store.isValidLandPoint(l.x, l.z), `Launcher in ${preset} must be dry land`);
    }
  }
});

test('Quadtree LOD subdivision stays bounded and refines progressively near camera', () => {
  const orbitalLeaves = selectMiddleEastQuadtreeNodes(0, 145000, 0);
  assert.ok(orbitalLeaves.length >= 4 && orbitalLeaves.length <= 120);

  const riyadh = latLonToWorld(24.7136, 46.6753);
  const zoomedLeaves = selectMiddleEastQuadtreeNodes(riyadh.x, 420, riyadh.z);
  assert.ok(zoomedLeaves.length <= 140, `Too many LOD leaves: ${zoomedLeaves.length}`);
  const maxLevelSeen = zoomedLeaves.reduce((acc, n) => Math.max(acc, n.level), 0);
  assert.equal(maxLevelSeen, 5, 'Should reach finest LOD 5 directly around low camera');
});

test('Country borders JSON exists, has high-precision dense geometry, neutral disputed lines, and screen-space label culling', () => {
  const bordersPath = path.resolve(process.cwd(), 'public/assets/me/me_borders.json');
  const data = JSON.parse(fs.readFileSync(bordersPath, 'utf-8')) as MeBordersData;
  assert.ok(data.internationalBorders.length > 500);
  const totalPts = data.internationalBorders.reduce((sum, seg) => sum + seg.length, 0);
  assert.ok(totalPts > 4000, `Expected dense border points (>4000), got ${totalPts}`);
  assert.ok(data.disputedBorders.length > 5);
  assert.ok(data.countryLabels.length >= 18);

  const labels = cullCountryLabelsScreenSpace(
    [
      { iso: 'YEM', nameAr: 'اليمن', tier: 1, sx: 625, sy: 505, inView: true }, // appears earlier in list
      { iso: 'SAU', nameAr: 'المملكة العربية السعودية', tier: 1, sx: 600, sy: 450, inView: true },
      { iso: 'QAT', nameAr: 'قطر', tier: 3, sx: 610, sy: 455, inView: true }, // overlaps Saudi label
      { iso: 'EGY', nameAr: 'مصر', tier: 1, sx: 280, sy: 380, inView: true },
      { iso: 'IRN', nameAr: 'إيران', tier: 1, sx: 920, sy: 310, inView: true },
    ],
    1440,
    900,
    45000
  );
  assert.equal(labels.some((l) => l.iso === 'SAU'), true);
  assert.equal(labels.some((l) => l.iso === 'YEM'), true);
  assert.equal(labels.some((l) => l.iso === 'QAT'), false);
  assert.equal(labels.some((l) => l.iso === 'EGY'), true);
  assert.equal(labels.some((l) => l.iso === 'IRN'), true);
});

test('Borders default OFF and dual-map scenario storage stays completely isolated from Map 1', () => {
  assert.equal(DEFAULT_SCENARIO_CONFIG.mapId, 'middle_east');
  assert.equal(DEFAULT_SCENARIO_CONFIG.showCountryBorders, false);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadMeBordersToggleFromStorage(mockStorage), false);
  saveMeBordersToggleToStorage(true, mockStorage);
  assert.equal(loadMeBordersToggleFromStorage(mockStorage), true);

  saveScenarioToStorage(
    {
      version: 1,
      savedAt: 1000,
      config: { mapId: 'coastal_island', timeOfDay: 'day', battlefieldPreset: 'standard', salvoStaggerSeconds: 0.5 },
      dynamicClockSeconds: 0,
      stats: { missilesLaunched: 2, interceptsCount: 2, impactsCount: 0 },
      batteries: [],
      launchers: [],
    },
    mockStorage
  );
  saveScenarioToStorage(
    {
      version: 1,
      savedAt: 2000,
      config: { mapId: 'middle_east', timeOfDay: 'night', battlefieldPreset: 'heavy', salvoStaggerSeconds: 1.0, showCountryBorders: true },
      dynamicClockSeconds: 0,
      stats: { missilesLaunched: 5, interceptsCount: 4, impactsCount: 1 },
      batteries: [],
      launchers: [],
    },
    mockStorage
  );

  assert.ok(mem.has(SCENARIO_STORAGE_KEY));
  assert.ok(mem.has(ME_SCENARIO_STORAGE_KEY));
  assert.equal(loadScenarioFromStorage(mockStorage, 'coastal_island')?.stats.missilesLaunched, 2);
  assert.equal(loadScenarioFromStorage(mockStorage, 'middle_east')?.config.timeOfDay, 'night');
  assert.equal(loadScenarioFromStorage(mockStorage, 'middle_east')?.config.showCountryBorders, true);
});

test('Middle East vegetation and aridity transition smoothly without blocky steps and satellite/night textures exist', () => {
  const store = createStoreFromDisk();
  const satPath = path.resolve(process.cwd(), 'public/assets/me/me_sat.jpg');
  const satBuf = fs.readFileSync(satPath);
  assert.ok(satBuf.length > 50_000 && satBuf[0] === 0xff && satBuf[1] === 0xd8, 'me_sat.jpg must be a valid JPEG');
  const nightPath = path.resolve(process.cwd(), 'public/assets/me/me_night.jpg');
  const nightBuf = fs.readFileSync(nightPath);
  assert.ok(nightBuf.length > 20_000 && nightBuf[0] === 0xff && nightBuf[1] === 0xd8, 'me_night.jpg must be a valid JPEG');

  // Verify Nile Delta (lush vegetation) -> Sinai desert transitions smoothly across sub-cell bilinear steps
  let prevVeg = store.sampleAtLatLon(30.8, 31.1, false).vegetation;
  const nileDeltaStart = prevVeg;
  let maxStepJump = 0;
  for (let i = 1; i <= 160; i++) {
    const t = i / 160;
    const sample = store.sampleAtLatLon(30.8 - t * 0.8, 31.1 + t * 2.5, false);
    maxStepJump = Math.max(maxStepJump, Math.abs(sample.vegetation - prevVeg));
    prevVeg = sample.vegetation;
  }
  assert.ok(nileDeltaStart > 7, `Nile Delta should show high real vegetation, got ${nileDeltaStart}`);
  assert.ok(prevVeg < 4, `Sinai desert should taper cleanly to arid, got ${prevVeg}`);
  assert.ok(maxStepJump < 2.5, `Expected smooth Nile->Sinai vegetation gradient, max step=${maxStepJump}`);

  // Also check Levant coastal forest -> Syrian steppe gradient (no square plateau jumps)
  let prevLevant = store.sampleAtLatLon(35.6, 36.0, false).vegetation;
  const levantStart = prevLevant;
  let levantMaxJump = 0;
  for (let i = 1; i <= 80; i++) {
    const t = i / 80;
    const sample = store.sampleAtLatLon(35.6 - t * 1.2, 36.0 + t * 2.4, false);
    levantMaxJump = Math.max(levantMaxJump, Math.abs(sample.vegetation - prevLevant));
    prevLevant = sample.vegetation;
  }
  assert.ok(levantStart > 5, `Coastal Levant should show vegetation, got ${levantStart}`);
  assert.ok(prevLevant < 3, `Syrian desert steppe should taper low, got ${prevLevant}`);
  assert.ok(levantMaxJump < 2.2, `Expected smooth Levant->Steppe vegetation gradient, max step=${levantMaxJump}`);
});

test('MiddleEastDemStore queues >6 tiles without silent drops, retries transient failures, and sampleBorderSurfaceHeight clears ridge crests', async () => {
  let attemptsFor01 = 0;
  const dummyTile = new ArrayBuffer(256 * 256 * 4);
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('r_1_0.bin')) {
      attemptsFor01 += 1;
      if (attemptsFor01 === 1) {
        return new Response(null, { status: 503 });
      }
    }
    return new Response(dummyTile.slice(0), { status: 200 });
  };

  let loadedEvents = 0;
  const store = new MiddleEastDemStore(mockFetch);
  store.setCallbacks(null, () => {
    loadedEvents += 1;
  });

  // Enqueue 10 distinct valid regional tiles simultaneously (exceeds maxConcurrentTiles=6)
  for (let tx = 0; tx < 8; tx++) {
    store.requestTile(tx, 0, '/assets/me/tiles');
  }
  store.requestTile(0, 1, '/assets/me/tiles');
  store.requestTile(1, 1, '/assets/me/tiles');

  // Wait for queued concurrency + retry timer (~260ms)
  await new Promise((r) => setTimeout(r, 420));

  assert.equal(attemptsFor01, 2, 'Transient tile failure must auto-retry');
  assert.equal(store.getCachedRegionalTileCount(), 10, 'All 10 queued tiles must finish loading without dropping');
  assert.equal(store.getPendingTileCount(), 0);
  assert.equal(loadedEvents, 10);

  // Border crest height helper ensures border floats cleanly over steep terrain ridges & sea level
  const ridgeY = sampleBorderSurfaceHeight(0, 0, (x, z) => (x > 10 ? 310 : 120), 0);
  assert.equal(ridgeY, 316);
  const seaY = sampleBorderSurfaceHeight(0, 0, () => -40, 0);
  assert.equal(seaY, 8);
});

test('Zero-allocation sampleAtWorldInto, getTerrainHeight, and isValidLandPoint match sampleAtWorld identically', async () => {
  const overviewBuf = await fs.promises.readFile(path.join(process.cwd(), 'public/assets/me/me_overview.bin'));
  const store = new MiddleEastDemStore(async () => new Response(overviewBuf.buffer.slice(overviewBuf.byteOffset, overviewBuf.byteOffset + overviewBuf.byteLength), { status: 200 }));
  await store.loadOverview('/assets/me');

  const scratch = {
    elevMeters: 0,
    simY: 0,
    isOcean: false,
    isLake: false,
    riverIntensity: 0,
    riparianGreen: 0,
    vegetation: 0,
    biomeId: 0,
    aridity: 0,
  };

  for (const [x, z] of [
    [0, 0],
    [-12400, 6200],
    [24500, -14300],
    [42000, 21000],
    [-38000, -18000],
  ]) {
    const allocSample = store.sampleAtWorld(x, z, true);
    const outRef = store.sampleAtWorldInto(x, z, true, scratch);
    assert.equal(outRef, scratch);
    assert.deepEqual(scratch, allocSample);
    assert.equal(store.getTerrainHeight(x, z), allocSample.simY);
    assert.equal(store.isValidLandPoint(x, z), !allocSample.isOcean && !allocSample.isLake);
  }
});

test('computeBorderMiterVector produces smooth unit normals and clamped corner miters', () => {
  const straight = computeBorderMiterVector(0, 0, 10, 0, 20, 0);
  assert.ok(Math.abs(straight.nx) < 1e-6 && Math.abs(straight.nz - 1) < 1e-6);
  assert.ok(Math.abs(straight.miterScale - 1) < 1e-6);

  const corner = computeBorderMiterVector(0, 0, 10, 0, 10, 10);
  const cLen = Math.hypot(corner.nx, corner.nz);
  assert.ok(Math.abs(cLen - 1) < 1e-5, 'Miter normal must remain unit length');
  assert.ok(Math.abs(corner.miterScale - Math.SQRT2) < 0.02, `Expected ~1.414 corner miter, got ${corner.miterScale}`);

  const hairpin = computeBorderMiterVector(0, 0, 10, 0, 0.2, 0.2);
  assert.ok(hairpin.miterScale <= 1.95 && hairpin.miterScale >= 1.0);
  assert.ok(Number.isFinite(hairpin.nx) && Number.isFinite(hairpin.nz));
});




