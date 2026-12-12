export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const WORLD_HALF_SIZE = 44000;
export const VISUAL_TERRAIN_SIZE = 124000;
export const SEA_LEVEL = 0;

// Strategic defended coastal city & command base (overlooking western crescent harbor bay)
export const CITY_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: -170,
  z: 40,
  radius: 180,
};

// Island tactical landmarks & satellite settlements (shared single source of truth)
export const HARBOR_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: -445,
  z: 30,
  radius: 145,
};

export const AIRSTRIP_CENTER: Readonly<{ x: number; z: number; halfLen: number; halfWid: number }> = {
  x: -950,
  z: -2350,
  halfLen: 340,
  halfWid: 95,
};

export const SOUTH_TOWN_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: -1050,
  z: 2250,
  radius: 160,
};

export const EAST_TOWN_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: 4300,
  z: -1350,
  radius: 155,
};

export const NORTH_TOWN_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: 6200,
  z: -7400,
  radius: 165,
};

export const EAST_FRONTIER_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: 13400,
  z: 1800,
  radius: 170,
};

export const ALPINE_LAKE_CENTER: Readonly<{ x: number; z: number; radius: number }> = {
  x: 2950,
  z: 2150,
  radius: 420,
};

export interface DefendedZone {
  id: string;
  nameAr: string;
  nameEn?: string;
  kind: 'city' | 'harbor' | 'town' | 'airbase';
  x: number;
  z: number;
  radius: number;
  defenseRadius: number;
}

export const DEFENDED_ZONES: readonly DefendedZone[] = [
  {
    id: 'city_capital',
    nameAr: 'العاصمة الساحلية',
    nameEn: 'Coastal Capital',
    kind: 'city',
    x: CITY_CENTER.x,
    z: CITY_CENTER.z,
    radius: CITY_CENTER.radius,
    defenseRadius: 400,
  },
  {
    id: 'harbor_port',
    nameAr: 'الميناء التجاري',
    nameEn: 'Commercial Harbor',
    kind: 'harbor',
    x: HARBOR_CENTER.x,
    z: HARBOR_CENTER.z,
    radius: HARBOR_CENTER.radius,
    defenseRadius: 280,
  },
  {
    id: 'south_town',
    nameAr: 'المدينة الجنوبية',
    nameEn: 'South City',
    kind: 'town',
    x: SOUTH_TOWN_CENTER.x,
    z: SOUTH_TOWN_CENTER.z,
    radius: SOUTH_TOWN_CENTER.radius,
    defenseRadius: 340,
  },
  {
    id: 'east_town',
    nameAr: 'المدينة الشرقية',
    nameEn: 'East City',
    kind: 'town',
    x: EAST_TOWN_CENTER.x,
    z: EAST_TOWN_CENTER.z,
    radius: EAST_TOWN_CENTER.radius,
    defenseRadius: 340,
  },
  {
    id: 'airbase',
    nameAr: 'القاعدة الجوية',
    nameEn: 'Airbase',
    kind: 'airbase',
    x: AIRSTRIP_CENTER.x,
    z: AIRSTRIP_CENTER.z,
    radius: 260,
    defenseRadius: 390,
  },
  {
    id: 'north_town',
    nameAr: 'القلعة الشمالية',
    nameEn: 'Northern Citadel',
    kind: 'town',
    x: NORTH_TOWN_CENTER.x,
    z: NORTH_TOWN_CENTER.z,
    radius: NORTH_TOWN_CENTER.radius,
    defenseRadius: 360,
  },
  {
    id: 'east_frontier',
    nameAr: 'المدينة الحدودية الشرقية',
    nameEn: 'East Frontier City',
    kind: 'city',
    x: EAST_FRONTIER_CENTER.x,
    z: EAST_FRONTIER_CENTER.z,
    radius: EAST_FRONTIER_CENTER.radius,
    defenseRadius: 380,
  },
];

export const OUTER_LAUNCH_ISLANDS: readonly Readonly<{
  x: number;
  z: number;
  radius: number;
  peakHeight: number;
  plateauElevation: number;
  seedOffset: number;
}>[] = [
  // Far Northeast strategic volcanic bastion (~34 km from Capital)
  { x: 31500, z: -13500, radius: 2850, peakHeight: 198, plateauElevation: 68, seedOffset: 2.4 },
  // Far Southeast strategic ridge island (~34.5 km from Capital)
  { x: 32000, z: 13000, radius: 2900, peakHeight: 206, plateauElevation: 72, seedOffset: 4.9 },
  // Far South pelagic launch atoll (~34 km from Capital)
  { x: 5200, z: 33500, radius: 2650, peakHeight: 178, plateauElevation: 56, seedOffset: 7.3 },
  // Far Northwest strategic reef bastion (~32.5 km from Capital)
  { x: -27500, z: -17500, radius: 2550, peakHeight: 170, plateauElevation: 52, seedOffset: 9.1 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-4) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

// Smooth 2D value noise (zero regular sine-grid artifacts)
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let value = 0;
  let amp = 0.55;
  let freq = 1;
  const cosR = 0.8;
  const sinR = 0.6;
  let px = x;
  let pz = z;
  for (let i = 0; i < 4; i++) {
    value += amp * (valueNoise2D(px * freq, pz * freq) * 2 - 1);
    const nx = px * cosR - pz * sinR;
    const nz = px * sinR + pz * cosR;
    px = nx;
    pz = nz;
    freq *= 2.07;
    amp *= 0.48;
  }
  return value;
}

function warpedFbm(x: number, z: number): number {
  const wx = fbm(x * 0.00032 + 1.9, z * 0.00032 - 2.3) * 480;
  const wz = fbm(x * 0.00032 - 4.1, z * 0.00032 + 3.7) * 480;
  return fbm((x + wx) * 0.00044 + 3.1, (z + wz) * 0.00044 - 1.7);
}

function evalIsletHeight(
  x: number,
  z: number,
  cx: number,
  cz: number,
  radius: number,
  peakHeight: number,
  seedOffset: number,
  plateauElevation?: number
): number {
  const dx = x - cx;
  const dz = z - cz;
  const r = Math.hypot(dx, dz);
  if (r > radius * 1.48) return 0;
  const theta = Math.atan2(dz, dx);
  const warp =
    1 +
    0.15 * Math.cos(theta * 3 + seedOffset) +
    0.11 * Math.sin(theta * 5 - seedOffset * 1.7) +
    fbm(x * 0.0012 + seedOffset, z * 0.0012 - seedOffset) * 0.19;
  const norm = r / (radius * Math.max(0.6, warp));
  const mask = 1 - smoothstep(0.66, 1.04, norm);
  if (mask <= 0) return 0;

  const ridge = Math.pow(Math.max(0, 1 - norm * norm), 1.15) * peakHeight;
  const rocky = fbm(x * 0.0022 + seedOffset, z * 0.0022) * 16 * mask;
  let h = (ridge + rocky + 5.0) * mask;

  // Gentle sandy shoreline terrace around offshore islets
  if (mask > 0.05 && mask < 0.55) {
    const shelf = smoothstep(0.05, 0.3, mask) * (1 - smoothstep(0.3, 0.55, mask));
    h = h * (1 - shelf * 0.45) + 2.4 * (shelf * 0.45);
  }

  // Optional level strategic plateau near center for clean TEL launcher deployment
  if (plateauElevation !== undefined && r < 400) {
    const blend = 1 - smoothstep(160, 400, r);
    h = h * (1 - blend) + plateauElevation * blend;
  }

  return Math.max(0, h);
}

/**
 * Deterministic 360-degree circular continent & outer archipelago heightfield across an 88km oceanic theatre.
 * Features natural bays & rocky headlands, pit-free urban coastal plains and highland town terraces,
 * crisp harbor port basin, alpine crater lake, offshore islets, and distant 32-35km launch bastions.
 */
export function getTerrainHeight(x: number, z: number): number {
  const nBroad = warpedFbm(x, z);
  const nMedium = fbm(x * 0.0011 - 5.4, z * 0.0011 + 2.8);
  const nFine = fbm(x * 0.0032 + 1.2, z * 0.0032 - 6.1);

  // Eroded mountain ridge crests along the continental alpine spine
  const ridgeBase = 1 - Math.abs(fbm(x * 0.00052 + 7.2, z * 0.00052 + 4.3));
  const ridgesRaw = Math.pow(Math.max(0, ridgeBase), 1.48) * 192;

  // Compute generous settlement smoothing masks BEFORE adding jagged ridges so cities sit on
  // natural open plains/terraces rather than inside sunken pit craters.
  const distCity = Math.hypot(x - CITY_CENTER.x, z - CITY_CENTER.z);
  const distSouthTown = Math.hypot(x - SOUTH_TOWN_CENTER.x, z - SOUTH_TOWN_CENTER.z);
  const distEastTown = Math.hypot(x - EAST_TOWN_CENTER.x, z - EAST_TOWN_CENTER.z);
  const distNorthTown = Math.hypot(x - NORTH_TOWN_CENTER.x, z - NORTH_TOWN_CENTER.z);
  const distEastFrontier = Math.hypot(x - EAST_FRONTIER_CENTER.x, z - EAST_FRONTIER_CENTER.z);
  const airDx = Math.max(0, Math.abs(x - AIRSTRIP_CENTER.x) - AIRSTRIP_CENTER.halfLen);
  const airDz = Math.max(0, Math.abs(z - AIRSTRIP_CENTER.z) - AIRSTRIP_CENTER.halfWid);
  const airDist = Math.hypot(airDx, airDz);
  const eastPassDist = distToSegment(x, z, 3050, -50, EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z);
  const northPassDist = distToSegment(x, z, 4300, -1350, NORTH_TOWN_CENTER.x, NORTH_TOWN_CENTER.z);

  const citySmoothMask = 1 - smootherstep(260, 880, distCity);
  const southSmoothMask = 1 - smootherstep(240, 920, distSouthTown);
  const eastSmoothMask = 1 - smootherstep(260, 1180, distEastTown);
  const northSmoothMask = 1 - smootherstep(260, 1080, distNorthTown);
  const frontierSmoothMask = 1 - smootherstep(260, 1120, distEastFrontier);
  const airSmoothMask = 1 - smootherstep(80, 560, airDist);
  const eastPassMask = 1 - smootherstep(120, 520, eastPassDist);
  const northPassMask = 1 - smootherstep(120, 480, northPassDist);
  const urbanRidgeDamp = Math.max(
    citySmoothMask,
    southSmoothMask,
    eastSmoothMask,
    northSmoothMask,
    frontierSmoothMask,
    airSmoothMask,
    eastPassMask * 0.85,
    northPassMask * 0.8
  );

  const ridges = ridgesRaw * (1 - urbanRidgeDamp * 0.94);
  const localNoiseDamp = 1 - urbanRidgeDamp * 0.82;

  // 1. Broad Circular Main Continental Landmass (~38km circular disc centered around 7600, 0)
  const islandCx = 7600;
  const islandCz = 0;
  const circularRadius = 19600;
  const ix = (x - islandCx) / circularRadius;
  const iz = (z - islandCz) / circularRadius;
  const theta = Math.atan2(iz, ix);
  const coastalWarp =
    0.048 * Math.cos(theta * 3 + 1.12) +
    0.042 * Math.sin(theta * 5 - 0.74) +
    0.026 * Math.cos(theta * 7 + 0.42) +
    0.018 * Math.sin(theta * 9 + 1.65) +
    fbm(x * 0.00012 + 4.2, z * 0.00012 - 1.8) * 0.085;
  const normR = Math.hypot(ix, iz) / Math.max(0.78, 1 + coastalWarp);

  // Smooth circular coastal apron tapering gently from foothills -> sandy shelf -> submerged lagoon
  const outerIslandMask = 1 - smoothstep(0.83, 1.02, normR);

  // 2. Crisp Crescent Western Harbor Bay opening smoothly from quay seawall (x ~ -356) out to western ocean
  const bayBend = smoothstep(-520, -11000, x);
  const bayAxisZ =
    28 + Math.sin((x + 360) * 0.00038) * 480 * bayBend + fbm(x * 0.00028 + 1.7, 2.3) * 160 * bayBend;
  const bayDockStraight = 1 - smoothstep(95, 240, Math.abs(z - 32));
  const naturalBayHead = -362 + Math.sin(z * 0.0024) * 32 + fbm(0.6, z * 0.0012) * 40;
  const xBayHead = naturalBayHead * (1 - bayDockStraight) + -356 * bayDockStraight;
  const bayHalfWidth = 510 + smoothstep(-360, -9600, x) * 4250;
  const bayAlong = smoothstep(xBayHead + 95, xBayHead - 180, x);
  const bayAcross = 1 - smoothstep(bayHalfWidth * 0.42, bayHalfWidth, Math.abs(z - bayAxisZ));
  const bayCarveMask = bayAlong * bayAcross;

  const landMask = outerIslandMask * (1 - bayCarveMask);

  // Smooth terrain relief rising naturally from western coastal plains into central/eastern alpine spine
  const coastalTaper = 0.14 + 0.86 * smoothstep(-480, 2600, x);
  const shoreTaper = smoothstep(1.0, 0.52, normR);
  const inlandFactor = Math.min(1, coastalTaper * (0.35 + 0.65 * shoreTaper));

  const interiorDome = Math.max(0, 1 - normR * normR) * 126 * coastalTaper;
  const eastSpine = smoothstep(200, 8200, x) * (1 - smoothstep(13000, 21500, x)) * 195;

  // Winding scenic river valley corridor descending from eastern highlands toward the western bay
  const valleyCenterZ = 65 + Math.sin(x * 0.00075) * 480 + fbm(x * 0.00055, 1.4) * 190;
  const distToValley = Math.abs(z - valleyCenterZ);
  const valleyMask = 1 - smoothstep(190, 860, distToValley);
  const valleyCarve = valleyMask * smoothstep(240, 8200, x) * 92;

  let height =
    (12.5 +
      interiorDome +
      eastSpine +
      nBroad * (14 + 68 * inlandFactor) * localNoiseDamp +
      nMedium * (6 + 16 * inlandFactor) * localNoiseDamp +
      nFine * 1.9 * localNoiseDamp +
      ridges * inlandFactor -
      valleyCarve) *
    landMask;

  // Keep coastal plains around towns gently terraced without encircling rims
  if (landMask > 0.85) {
    if (citySmoothMask > 0.001) {
      height = height * (1 - citySmoothMask * 0.72) + 14.2 * (citySmoothMask * 0.72);
    }
    if (southSmoothMask > 0.001) {
      height = height * (1 - southSmoothMask * 0.84) + 28.0 * (southSmoothMask * 0.84);
    }
    if (frontierSmoothMask > 0.001) {
      height = height * (1 - frontierSmoothMask * 0.84) + 56.0 * (frontierSmoothMask * 0.84);
    }
  }

  // Open gentle highway approach pass climbing toward East Highland Town (eliminates steep gorge wall)
  if (eastPassMask > 0.001) {
    const passT = Math.max(0, Math.min(1, (x - 3050) / (EAST_TOWN_CENTER.x - 3050)));
    const targetPassH = 72 + passT * 210;
    const pBlend = eastPassMask * 0.72;
    height = height * (1 - pBlend) + targetPassH * pBlend;
  }

  // Smooth sandy beach terrace avoiding harsh cliff jumps along perimeter shorelines
  if (landMask > 0.04 && landMask < 0.86) {
    const beachFlatten = smoothstep(0.04, 0.42, landMask) * (1 - smoothstep(0.42, 0.86, landMask));
    height = height * (1 - beachFlatten * 0.48) + 2.4 * (beachFlatten * 0.48);
  }

  if (landMask < 1) {
    height += (1 - landMask) * -48;
  }

  // 3. Offshore Scenic Islets, Frontier Headlands & Distant Outer Long-Range Launch Islands (25-28 km)
  const islet1 = evalIsletHeight(x, z, -5600, -5400, 1480, 128, 1.3, 52);
  const islet2 = evalIsletHeight(x, z, -5200, 5200, 1340, 108, 3.8, 44);
  const islet3 = evalIsletHeight(x, z, 9600, -4800, 1180, 96, 6.1, 40);
  const islet4 = evalIsletHeight(x, z, 17400, -9600, 1650, 136, 8.7, 54);
  const islet5 = evalIsletHeight(x, z, 18200, 11400, 1580, 124, 10.4, 48);
  let isletBoost = Math.max(islet1, islet2, islet3, islet4, islet5);

  for (const outer of OUTER_LAUNCH_ISLANDS) {
    const oh = evalIsletHeight(
      x,
      z,
      outer.x,
      outer.z,
      outer.radius,
      outer.peakHeight,
      outer.seedOffset,
      outer.plateauElevation
    );
    if (oh > isletBoost) isletBoost = oh;
  }

  if (isletBoost > 0.1) {
    height = Math.max(height, isletBoost - 2.2);
  }

  // 4. Scenic Highland Alpine Crater Lake (dips naturally below SEA_LEVEL = 0)
  const distLake = Math.hypot(x - ALPINE_LAKE_CENTER.x, z - ALPINE_LAKE_CENTER.z);
  if (distLake < 680) {
    const lakeRim = smoothstep(420, 680, distLake) * (1 - smoothstep(510, 680, distLake));
    const lakeBasin = 1 - smoothstep(140, 460, distLake);
    height += lakeRim * 26;
    height = height * (1 - lakeBasin) + (-7.5) * lakeBasin;
  }

  // 5. Pit-Free Integrated Urban Terraces & Defense Pads
  // 5a. Coastal Defended Capital City & Command Base overlooking western harbor
  if (distCity < 620) {
    const cityElevation = 13.8;
    const blend = 1 - smootherstep(195, 620, distCity);
    height = height * (1 - blend) + cityElevation * blend;
  }

  // 5b. Smooth integrated overlook terrace for forward Iron Dome battery 1
  const distPad = Math.hypot(x - 110, z - 115);
  if (distPad < 165) {
    const padElevation = 21.5;
    const blend = 1 - smootherstep(42, 165, distPad);
    height = height * (1 - blend) + padElevation * blend;
  }

  // 5c. Northern Coastal Airstrip Plateau
  if (airDist < 420) {
    const airBlend = 1 - smootherstep(42, 420, airDist);
    height = height * (1 - airBlend) + 19.5 * airBlend;
  }

  // 5d. South Bay Town Open Coastal Terrace
  if (distSouthTown < 620) {
    const stBlend = 1 - smootherstep(190, 620, distSouthTown);
    height = height * (1 - stBlend) + 28.0 * stBlend;
  }

  // 5e. East Highland Citadel Town Plateau (perched atop natural 282m highland crest)
  if (distEastTown < 1050) {
    const etHalo = 1 - smootherstep(210, 1050, distEastTown);
    const etCore = 1 - smootherstep(200, 720, distEastTown);
    const capped = Math.min(height, 295);
    const smoothedSurround = height * (1 - etHalo * 0.72) + capped * (etHalo * 0.72);
    height = smoothedSurround * (1 - etCore) + 282.0 * etCore;
  }

  // 5f. Northern Highland Citadel Town Plateau (168m open northern overlook)
  if (distNorthTown < 900) {
    const ntHalo = 1 - smootherstep(200, 900, distNorthTown);
    const ntCore = 1 - smootherstep(190, 620, distNorthTown);
    const capped = Math.min(height, 185);
    const smoothedSurround = height * (1 - ntHalo * 0.7) + capped * (ntHalo * 0.7);
    height = smoothedSurround * (1 - ntCore) + 168.0 * ntCore;
  }

  // 5g. Eastern Frontier City Plateau (56m broad frontier terrace)
  if (distEastFrontier < 860) {
    const efBlend = 1 - smootherstep(200, 860, distEastFrontier);
    height = height * (1 - efBlend) + 56.0 * efBlend;
  }

  // 5h. Deep-Water Harbor Port Basin (flush seawall edge at x = -356, z in [-95, 160])
  const harborZMask = 1 - smoothstep(105, 200, Math.abs(z - 32));
  if (harborZMask > 0 && x < -350 && x > -820) {
    const harborEastEdge = smoothstep(-350, -372, x);
    const harborWestTaper = smoothstep(-820, -600, x);
    const harborDrop = harborEastEdge * harborWestTaper * harborZMask;
    height = height * (1 - harborDrop) + (-8.8) * harborDrop;
  }

  // Prevent faint coastal noise z-fighting directly on SEA_LEVEL (0)
  if (Math.abs(height - SEA_LEVEL) < 0.28) {
    height = height >= SEA_LEVEL ? SEA_LEVEL + 0.28 : SEA_LEVEL - 0.32;
  }

  return Math.max(-52, height);
}

export function isValidLandPoint(x: number, z: number): boolean {
  if (Math.abs(x) > WORLD_HALF_SIZE - 40 || Math.abs(z) > WORLD_HALF_SIZE - 40) {
    return false;
  }
  return getTerrainHeight(x, z) > SEA_LEVEL + 1.5;
}

export function getTerrainNormal(x: number, z: number): Vec3 {
  const eps = 2.0;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function getTerrainSlope(x: number, z: number): number {
  const n = getTerrainNormal(x, z);
  return Math.max(0, 1 - n.y);
}

export function sampleFootprintGround(
  x: number,
  z: number,
  radius: number
): { centerY: number; minY: number; maxY: number; avgY: number; normal: Vec3 } {
  const centerY = getTerrainHeight(x, z);
  const h1 = getTerrainHeight(x + radius, z);
  const h2 = getTerrainHeight(x - radius, z);
  const h3 = getTerrainHeight(x, z + radius);
  const h4 = getTerrainHeight(x, z - radius);
  const minY = Math.min(centerY, h1, h2, h3, h4);
  const maxY = Math.max(centerY, h1, h2, h3, h4);
  const avgY = (centerY * 2 + h1 + h2 + h3 + h4) / 6;

  const nx = h2 - h1;
  const ny = 2 * radius;
  const nz = h4 - h3;
  const len = Math.hypot(nx, ny, nz) || 1;
  return {
    centerY,
    minY,
    maxY,
    avgY,
    normal: { x: nx / len, y: ny / len, z: nz / len },
  };
}
