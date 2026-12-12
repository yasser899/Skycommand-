import {
  DEFENDED_ZONES,
  getTerrainHeight,
  SEA_LEVEL,
  type DefendedZone,
  type Vec3,
} from './terrain';
import type { BallisticFlightDNA } from './ballisticFlightProfile';
import {
  buildS400LaunchDNA,
  type S400LaunchDNA,
  type S400LaunchStyle,
} from './s400Profile';

export const SIM_GRAVITY = 36.0; // High-speed ballistic kinematics across 88km continental theatre
export const BALLISTIC_DRAG = 0.000045;
export const BALLISTIC_AIR_SCALE_HEIGHT = 520.0;
export const INTERCEPTOR_PROXIMITY_RADIUS = 13.5;
export const INTERCEPTOR_MAX_SPEED = 195.0;
export const INTERCEPTOR_ACCEL = 96.0;
export const INTERCEPTOR_MAX_LAT_ACCEL = 195.0;
export const INTERCEPTOR_FUEL_TIME = 28.0;
export const INTERCEPTOR_NAV_GAIN = 4.3;

export const S400_RADAR_RANGE = 17500;
export const S400_MIN_ENGAGE_RANGE = 950;
export const S400_PROXIMITY_RADIUS = 19.5;
export const S400_MAX_SPEED = 395.0;
export const S400_ACCEL = 255.0;
export const S400_MAX_LAT_ACCEL = 290.0;
export const S400_FUEL_TIME = 88.0;
export const S400_NAV_GAIN = 5.1;

export const IRON_DOME_COASTAL_RANGE = 1850;
export const IRON_DOME_COASTAL_VERT_RANGE = 4400;
export const IRON_DOME_ME_RANGE = 4800;
export const IRON_DOME_ME_VERT_RANGE = 11500;

export const CRAM_COASTAL_RANGE = 540;
export const CRAM_COASTAL_VERT_RANGE = 780;
export const CRAM_ME_RANGE = 1150;
export const CRAM_ME_VERT_RANGE = 1550;
export const CRAM_SLEW_RATE_RAD = 2.15;
export const CRAM_MUZZLE_SPEED = 1160.0;
export const CRAM_FIRE_RATE_HZ = 48.0;
export const CRAM_MAX_PROJECTILE_LIFE = 0.96;

export const KATYUSHA_MAX_RANGE_COASTAL = 8500;
export const KATYUSHA_MAX_RANGE_ME = 18000;
export const KATYUSHA_MIN_RANGE = 220;
export const KATYUSHA_MAX_AMMO = 20;
export const KATYUSHA_RELOAD_SECONDS = 14.0;

export const LAUNCHER_COOLDOWN_SECONDS = 8.0;

export type BatteryKind = 'iron_dome' | 's400' | 'cram';
export type LauncherKind = 'ballistic' | 'katyusha';
export type MissileKind = 'ballistic' | 'katyusha';
export type InterceptorKind = 'tamir' | 's400_40n6';
export type InterceptorOutcome = 'intercept' | 'miss_overshoot' | 'malfunction';

export interface IronDomeBattery {
  id: string;
  batteryType?: BatteryKind;
  position: Vec3;
  ammo: number;
  maxAmmo: number;
  hp?: number;
  maxHp?: number;
  destroyed?: boolean;
  reloadTimer: number;
  fireCooldown: number;
  radarRange: number;
  verticalRange?: number;
  turretYaw: number;
  turretPitch?: number;
  nextTubeIndex: number;
  autoIntercept: boolean;
  lockedTargetId?: string | null;
  cramBurstTimer?: number;
  cramBurstPause?: number;
  cramFireAcc?: number;
  cramBarrelSpin?: number;
}

export function getDefaultBatteryMaxHp(kind: BatteryKind = 'iron_dome'): number {
  if (kind === 's400') return 120;
  if (kind === 'cram') return 80;
  return 100;
}

export function applyBlastDamageToBatteries(
  impactPos: Vec3,
  blastRadius: number,
  baseDamage: number,
  batteries: IronDomeBattery[]
): string[] {
  const newlyDestroyed: string[] = [];
  if (blastRadius <= 0 || baseDamage <= 0) return newlyDestroyed;
  for (const b of batteries) {
    if (b.destroyed) continue;
    const maxHp = b.maxHp ?? getDefaultBatteryMaxHp(b.batteryType);
    const curHp = b.hp ?? maxHp;
    if (curHp <= 0) {
      b.destroyed = true;
      b.hp = 0;
      continue;
    }
    const dist = Math.hypot(
      b.position.x - impactPos.x,
      (b.position.y - impactPos.y) * 0.5,
      b.position.z - impactPos.z
    );
    if (dist > blastRadius) continue;
    const falloff = Math.max(0.22, 1 - dist / blastRadius);
    const dmg = Math.max(1, Math.round(baseDamage * falloff));
    const nextHp = Math.max(0, curHp - dmg);
    b.maxHp = maxHp;
    b.hp = nextHp;
    if (nextHp <= 0) {
      b.destroyed = true;
      b.ammo = 0;
      b.reloadTimer = 0;
      b.fireCooldown = 0;
      b.autoIntercept = false;
      b.lockedTargetId = null;
      b.cramBurstTimer = 0;
      b.cramFireAcc = 0;
      b.cramBarrelSpin = 0;
      newlyDestroyed.push(b.id);
    }
  }
  return newlyDestroyed;
}

export interface BallisticLauncher {
  id: string;
  launcherType?: LauncherKind;
  position: Vec3;
  target: Vec3 | null;
  yaw: number;
  selected: boolean;
  ammo: number;
  maxAmmo: number;
  nextTubeIndex?: number;
  fireCooldown: number;
  cooldownDuration: number;
  salvoRemaining: number;
  salvoTarget: Vec3 | null;
  salvoIntervalTimer: number;
}

export interface BallisticMissile {
  id: string;
  launcherId: string;
  missileKind?: MissileKind;
  hitPoints?: number;
  maxHitPoints?: number;
  position: Vec3;
  velocity: Vec3;
  origin: Vec3;
  target: Vec3;
  age: number;
  boostDuration: number;
  boostAccel: number;
  boostDir: Vec3;
  alive: boolean;
  intercepted: boolean;
  seed: number;
  trailSeed: number;
  flightSeed?: number;
  flightDna?: BallisticFlightDNA;
  maxApogee?: number;
  sonicTriggered?: boolean;
  stageSepTriggered?: boolean;
  stage2SepTriggered?: boolean;
  reentryWhooshTriggered?: boolean;
  lastWhooshAt?: number;
  assignedInterceptorIds: string[];
  attemptedBatteryIds?: string[];
  batteryAttempts?: Record<string, number>;
  batteryRetryAt?: Record<string, number>;
}

export interface InterceptorMissile {
  id: string;
  batteryId: string;
  targetId: string;
  kind?: InterceptorKind;
  position: Vec3;
  velocity: Vec3;
  age: number;
  fuelRemaining: number;
  alive: boolean;
  detonated: boolean;
  weaveFreq: number;
  weavePhase: number;
  weaveAmp: number;
  guidanceDelay: number;
  outcomeMode: InterceptorOutcome;
  missOffset: Vec3;
  hasPassedClosest: boolean;
  prevLos: Vec3 | null;
  minRangeSeen: number;
  lastWhooshAt?: number;
  canisterIndex?: number;
  s400Dna?: S400LaunchDNA;
  s400BoosterIgnited?: boolean;
  s400PitchAimDir?: Vec3;
  maxSpeedOverride?: number;
  accelOverride?: number;
}

export interface CramProjectile {
  id: string;
  batteryId: string;
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  age: number;
  maxLife: number;
  alive: boolean;
  targetId: string | null;
}

export interface SimEvent {
  type:
    | 'ballistic_launch'
    | 'interceptor_launch'
    | 's400_booster_ignite'
    | 'air_intercept'
    | 'intercept_miss'
    | 'ground_impact'
    | 'interceptor_self_destruct'
    | 'cram_hit'
    | 'cram_airburst';
  position: Vec3;
  velocity?: Vec3;
  targetId?: string;
  missileId?: string;
  batteryId?: string;
  batteryType?: BatteryKind;
  interceptorKind?: InterceptorKind;
  canisterIndex?: number;
}

export interface CramStepResult {
  events: SimEvent[];
  muzzleFlashes: { position: Vec3; dir: Vec3; batteryId: string }[];
  burstTriggeredBatteries: { batteryId: string; position: Vec3; duration: number }[];
}

export function seededRandom(seed: number): () => number {
  let s = (Math.floor(seed * 2147483647) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function vecNormalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function computeBallisticAirDragFactor(
  altitudeY: number,
  relSpeed: number,
  missileKind: MissileKind = 'ballistic'
): number {
  const airDensity = Math.exp(-Math.max(0, altitudeY) / BALLISTIC_AIR_SCALE_HEIGHT);
  const kindMul = missileKind === 'katyusha' ? 2.15 : 1.0;
  return BALLISTIC_DRAG * kindMul * airDensity * relSpeed;
}

export function isTargetWithinBatteryEnvelope(
  b: Pick<IronDomeBattery, 'batteryType' | 'position' | 'radarRange' | 'verticalRange'>,
  pos: Vec3
): boolean {
  const bType = b.batteryType ?? 'iron_dome';
  const dx = pos.x - b.position.x;
  const dy = pos.y - b.position.y;
  const dz = pos.z - b.position.z;
  const horizSq = dx * dx + dz * dz;
  const horizMax = Math.max(1, b.radarRange);

  if (bType === 'iron_dome') {
    const vertMax = Math.max(horizMax, b.verticalRange ?? Math.round(horizMax * 2.4));
    if (dy >= 0) {
      return horizSq / (horizMax * horizMax) + (dy * dy) / (vertMax * vertMax) <= 1.0;
    }
    return horizSq <= horizMax * horizMax && Math.hypot(dx, dy, dz) <= horizMax * 1.15;
  }

  if (bType === 'cram') {
    const vertMax = Math.max(horizMax, b.verticalRange ?? Math.round(horizMax * 1.38));
    if (dy >= 0) {
      return horizSq / (horizMax * horizMax) + (dy * dy) / (vertMax * vertMax) <= 1.0;
    }
    return horizSq <= horizMax * horizMax && dy > -180;
  }

  return horizSq + dy * dy <= horizMax * horizMax;
}

export function computeBallisticBoostThrottle(age: number, boostDuration: number): number {
  const u = Math.min(1, Math.max(0, age / Math.max(0.1, boostDuration)));
  // Slow heavy liftoff (0.38x) ramping progressively to 1.62x as fuel burns off (integral = 1.0)
  return 0.38 + 1.24 * u;
}

function simulateTrialLanding(
  origin: Vec3,
  horizDirX: number,
  horizDirZ: number,
  vTotal: number,
  cosA: number,
  sinA: number,
  boostDuration: number,
  wind: Vec3,
  targetY: number,
  missileKind: MissileKind = 'ballistic'
): { x: number; z: number; maxY: number } {
  const railSpeed =
    missileKind === 'katyusha'
      ? Math.min(22, Math.max(14, vTotal * 0.085))
      : Math.min(16, Math.max(9, vTotal * 0.03));
  const boostAccel = vTotal / boostDuration;
  const boostDirX = horizDirX * cosA;
  const boostDirZ = horizDirZ * cosA;

  let vx = boostDirX * railSpeed;
  let vy = sinA * railSpeed;
  let vz = boostDirZ * railSpeed;

  let x = origin.x;
  let y = origin.y;
  let z = origin.z;
  let maxY = origin.y;

  let age = 0;

  for (let i = 0; i < 3800; i++) {
    const prevAge = age;
    const inBoost = prevAge < boostDuration;
    const dt = inBoost ? Math.min(0.025, Math.max(0.002, boostDuration - prevAge)) : 0.06;
    age += dt;
    let ax = 0;
    let ay = -SIM_GRAVITY;
    let az = 0;

    if (inBoost) {
      const midAge = prevAge + dt * 0.5;
      const throttle =
        missileKind === 'katyusha' ? 1.15 - 0.3 * (midAge / Math.max(0.1, boostDuration)) : computeBallisticBoostThrottle(midAge, boostDuration);
      const accel = boostAccel * throttle;
      ax += boostDirX * accel;
      ay += sinA * accel;
      az += boostDirZ * accel;
    }

    const rvx = vx - wind.x;
    const rvy = vy - wind.y;
    const rvz = vz - wind.z;
    const rSpd = Math.hypot(rvx, rvy, rvz);
    const drag = computeBallisticAirDragFactor(y, rSpd, missileKind);
    ax -= rvx * drag;
    ay -= rvy * drag;
    az -= rvz * drag;

    const prevX = x;
    const prevY = y;
    const prevZ = z;
    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    if (y > maxY) maxY = y;

    if (age > 0.3 && vy < 0 && y <= targetY) {
      const frac = Math.max(0, Math.min(1, (prevY - targetY) / Math.max(1e-4, prevY - y)));
      return {
        x: prevX + (x - prevX) * frac,
        z: prevZ + (z - prevZ) * frac,
        maxY,
      };
    }
  }

  return { x, z, maxY };
}

/**
 * Solves for initial ballistic launch velocity from origin to target under gravity & drag,
 * using iterative rollout convergence across 40m to 20km+ distances plus organic per-launch dispersion.
 */
export function computeBallisticLaunchProfile(
  origin: Vec3,
  target: Vec3,
  seed: number,
  wind: Vec3 = { x: 1.8, y: 0, z: -0.9 }
): {
  initialVelocity: Vec3;
  boostDir: Vec3;
  boostDuration: number;
  boostAccel: number;
  estimatedApogee: number;
} {
  const rng = seededRandom(seed);

  // Per-launch organic dispersion so every shot has a distinct arc and slight CEP spread
  const lateralSpread = (rng() - 0.5) * 24;
  const rangeSpread = (rng() - 0.5) * 28;
  const dx0 = target.x - origin.x;
  const dz0 = target.z - origin.z;
  const horizDist0 = Math.max(40, Math.hypot(dx0, dz0));
  const dirX = dx0 / horizDist0;
  const dirZ = dz0 / horizDist0;
  const perpX = -dirZ;
  const perpZ = dirX;

  const aimedTarget: Vec3 = {
    x: target.x + dirX * rangeSpread + perpX * lateralSpread,
    y: target.y,
    z: target.z + dirZ * rangeSpread + perpZ * lateralSpread,
  };

  const dx = aimedTarget.x - origin.x;
  const dz = aimedTarget.z - origin.z;
  const dy = aimedTarget.y - origin.y;
  const R = Math.max(40, Math.hypot(dx, dz));

  // Suborbital ballistic loft elevation tapering cleanly across tactical -> 35km strategic ranges
  const baseLoftDeg =
    R < 700
      ? 70
      : R < 2200
        ? 66
        : R < 6500
          ? 61
          : R < 11500
            ? 57
            : R < 20000
              ? 54
              : 51;
  const loftRad = ((baseLoftDeg + (rng() - 0.5) * 4.5) * Math.PI) / 180;
  const cosA = Math.cos(loftRad);
  const sinA = Math.sin(loftRad);
  const tanA = sinA / cosA;

  // Analytical vacuum starting estimate
  const denom = Math.max(8, 2 * cosA * cosA * (R * tanA - dy));
  const vVacuum = Math.sqrt((SIM_GRAVITY * R * R) / denom);

  // Scale heavy booster burn realistically across tactical -> 35km continental ranges
  const rangeNorm = Math.min(1.0, Math.max(0, (R - 700) / 26000));
  const boostDuration = 1.6 + Math.pow(rangeNorm, 0.72) * 4.8 + rng() * 0.35;

  const targetAzimuth = Math.atan2(dx, dz);
  let aimAzimuth = targetAzimuth;

  // Iterative rollout convergence (Newton half-exponent matches near-quadratic ballistic range R ~ v^2)
  let vTotal = vVacuum + SIM_GRAVITY * boostDuration * sinA * 0.45;
  let estimatedApogee = origin.y + (vVacuum * sinA * vVacuum * sinA) / (2 * SIM_GRAVITY);
  for (let iter = 0; iter < 12; iter++) {
    const hx = Math.sin(aimAzimuth);
    const hz = Math.cos(aimAzimuth);
    const landed = simulateTrialLanding(
      origin,
      hx,
      hz,
      vTotal,
      cosA,
      sinA,
      boostDuration,
      wind,
      aimedTarget.y
    );
    estimatedApogee = landed.maxY;
    const lx = landed.x - origin.x;
    const lz = landed.z - origin.z;
    const landedR = Math.hypot(lx, lz);
    if (landedR > 10) {
      const landedAz = Math.atan2(lx, lz);
      const azErr = Math.atan2(Math.sin(targetAzimuth - landedAz), Math.cos(targetAzimuth - landedAz));
      aimAzimuth += azErr * 0.9;
      const ratio = R / landedR;
      vTotal *= Math.pow(Math.max(0.42, Math.min(2.2, ratio)), 0.52);
    }
  }

  const horizDirX = Math.sin(aimAzimuth);
  const horizDirZ = Math.cos(aimAzimuth);

  const railSpeed = Math.min(16, Math.max(9, vTotal * 0.03));
  const boostAccel = vTotal / boostDuration;

  const boostDir = vecNormalize({
    x: horizDirX * cosA,
    y: sinA,
    z: horizDirZ * cosA,
  });

  const initialVelocity: Vec3 = {
    x: boostDir.x * railSpeed,
    y: boostDir.y * railSpeed,
    z: boostDir.z * railSpeed,
  };

  return {
    initialVelocity,
    boostDir,
    boostDuration,
    boostAccel,
    estimatedApogee,
  };
}

/**
 * Clamps a Katyusha target horizontally to its short-range artillery envelope along aim azimuth.
 */
export function clampKatyushaTarget(
  origin: Vec3,
  target: Vec3,
  maxRange = KATYUSHA_MAX_RANGE_COASTAL,
  heightLookup: (x: number, z: number) => number = getTerrainHeight
): { target: Vec3; clamped: boolean; distance: number } {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const horiz = Math.hypot(dx, dz);
  if (horiz <= maxRange && horiz >= KATYUSHA_MIN_RANGE) {
    return { target: { ...target }, clamped: false, distance: horiz };
  }
  const safeDist = Math.max(1e-4, horiz);
  const clampedDist = horiz < KATYUSHA_MIN_RANGE ? KATYUSHA_MIN_RANGE : maxRange;
  const nx = horiz < 1e-4 ? 1 : dx / safeDist;
  const nz = horiz < 1e-4 ? 0 : dz / safeDist;
  const cx = origin.x + nx * clampedDist;
  const cz = origin.z + nz * clampedDist;
  const cy = Math.max(SEA_LEVEL, heightLookup(cx, cz));
  return {
    target: { x: cx, y: cy, z: cz },
    clamped: true,
    distance: clampedDist,
  };
}

/**
 * Solves for 122mm Katyusha MLRS launch kinematics:
 * shorter range, medium apogee (~42–49° artillery loft), single ~1.9–2.4s solid motor burn,
 * slower atmospheric flight velocity than ballistic missiles, and realistic tube-to-tube CEP spread.
 */
export function computeKatyushaLaunchProfile(
  origin: Vec3,
  target: Vec3,
  seed: number,
  wind: Vec3 = { x: 1.8, y: 0, z: -0.9 },
  tubeIndex = 0
): {
  initialVelocity: Vec3;
  boostDir: Vec3;
  boostDuration: number;
  boostAccel: number;
  estimatedApogee: number;
  aimedTarget: Vec3;
} {
  const rng = seededRandom(seed + tubeIndex * 0.0713);
  const dx0 = target.x - origin.x;
  const dz0 = target.z - origin.z;
  const horizDist0 = Math.max(120, Math.hypot(dx0, dz0));
  const dirX = dx0 / horizDist0;
  const dirZ = dz0 / horizDist0;
  const perpX = -dirZ;
  const perpZ = dirX;

  // Per-tube and random MLRS artillery dispersion
  const col = ((tubeIndex % 5) + 5) % 5;
  const row = Math.floor((((tubeIndex % 20) + 20) % 20) / 5);
  const lateralMag = Math.max(22, Math.min(260, horizDist0 * 0.025));
  const rangeMag = Math.max(26, Math.min(310, horizDist0 * 0.03));
  const lateralSpread = ((col - 2) * 0.14 + (rng() - 0.5) * 2.0) * lateralMag;
  const rangeSpread = ((row - 1.5) * 0.16 + (rng() - 0.5) * 2.0) * rangeMag;

  const aimedTarget: Vec3 = {
    x: target.x + dirX * rangeSpread + perpX * lateralSpread,
    y: target.y,
    z: target.z + dirZ * rangeSpread + perpZ * lateralSpread,
  };

  const dx = aimedTarget.x - origin.x;
  const dz = aimedTarget.z - origin.z;
  const dy = aimedTarget.y - origin.y;
  const R = Math.max(120, Math.hypot(dx, dz));

  // Medium-altitude artillery loft (42°–48.5°) so apogee stays moderate and visually lower than ballistic arcs
  const baseLoftDeg = R < 1500 ? 48.5 : R < 5500 ? 45.5 : 42.5;
  const loftRad = ((baseLoftDeg + (rng() - 0.5) * 3.6) * Math.PI) / 180;
  const cosA = Math.cos(loftRad);
  const sinA = Math.sin(loftRad);
  const tanA = sinA / cosA;

  const denom = Math.max(12, 2 * cosA * cosA * (R * tanA - dy));
  const vVacuum = Math.sqrt((SIM_GRAVITY * R * R) / denom);

  const boostDuration = 1.85 + Math.min(0.55, (R / 18000) * 0.45) + rng() * 0.25;
  const targetAzimuth = Math.atan2(dx, dz);
  let aimAzimuth = targetAzimuth;

  let vTotal = vVacuum + SIM_GRAVITY * boostDuration * sinA * 0.42;
  let estimatedApogee = origin.y + (vVacuum * sinA * vVacuum * sinA) / (2 * SIM_GRAVITY);
  for (let iter = 0; iter < 12; iter++) {
    const hx = Math.sin(aimAzimuth);
    const hz = Math.cos(aimAzimuth);
    const landed = simulateTrialLanding(
      origin,
      hx,
      hz,
      vTotal,
      cosA,
      sinA,
      boostDuration,
      wind,
      aimedTarget.y,
      'katyusha'
    );
    estimatedApogee = landed.maxY;
    const lx = landed.x - origin.x;
    const lz = landed.z - origin.z;
    const landedR = Math.hypot(lx, lz);
    if (landedR > 10) {
      const landedAz = Math.atan2(lx, lz);
      const azErr = Math.atan2(Math.sin(targetAzimuth - landedAz), Math.cos(targetAzimuth - landedAz));
      aimAzimuth += azErr * 0.9;
      const ratio = R / landedR;
      vTotal *= Math.pow(Math.max(0.45, Math.min(2.15, ratio)), 0.54);
    }
  }

  const horizDirX = Math.sin(aimAzimuth);
  const horizDirZ = Math.cos(aimAzimuth);
  const railSpeed = Math.min(22, Math.max(14, vTotal * 0.085));
  const boostAccel = vTotal / boostDuration;

  const boostDir = vecNormalize({
    x: horizDirX * cosA,
    y: sinA,
    z: horizDirZ * cosA,
  });

  return {
    initialVelocity: {
      x: boostDir.x * railSpeed,
      y: boostDir.y * railSpeed,
      z: boostDir.z * railSpeed,
    },
    boostDir,
    boostDuration,
    boostAccel,
    estimatedApogee,
    aimedTarget,
  };
}

/**
 * Advances a ballistic missile or Katyusha artillery rocket in real-time under boost thrust, gravity, quadratic air drag, and wind.
 */
export function stepBallisticMissile(
  m: BallisticMissile,
  dt: number,
  wind: Vec3,
  heightLookup: (x: number, z: number) => number = getTerrainHeight
): SimEvent | null {
  if (!m.alive) return null;

  const prevAge = m.age;
  m.age += dt;
  const kind: MissileKind = m.missileKind ?? 'ballistic';

  // Boost phase rocket acceleration
  let ax = 0;
  let ay = -SIM_GRAVITY;
  let az = 0;

  if (prevAge < m.boostDuration) {
    // Sub-frame boost clamping & midpoint throttle eliminate dt quantization over 30km flights
    const activeBoostDt = Math.min(dt, m.boostDuration - prevAge);
    const boostFrac = activeBoostDt / Math.max(1e-6, dt);
    const midBoostAge = prevAge + activeBoostDt * 0.5;
    const wobbleAmp = kind === 'katyusha' ? 0.65 : 1.4;
    const wobble = Math.sin(midBoostAge * (kind === 'katyusha' ? 24 : 14) + m.trailSeed * 19) * wobbleAmp;
    const throttle =
      kind === 'katyusha'
        ? 1.15 - 0.3 * (midBoostAge / Math.max(0.1, m.boostDuration))
        : computeBallisticBoostThrottle(midBoostAge, m.boostDuration);
    const accel = m.boostAccel * throttle * boostFrac;
    ax += m.boostDir.x * accel + wobble * boostFrac;
    ay += m.boostDir.y * accel;
    az += m.boostDir.z * accel - wobble * 0.6 * boostFrac;
  }

  // Quadratic atmospheric drag attenuated realistically with altitude above sea level
  const relVx = m.velocity.x - wind.x;
  const relVy = m.velocity.y - wind.y;
  const relVz = m.velocity.z - wind.z;
  const relSpeed = Math.hypot(relVx, relVy, relVz);
  const dragFactor = computeBallisticAirDragFactor(m.position.y, relSpeed, kind);

  ax -= relVx * dragFactor;
  ay -= relVy * dragFactor;
  az -= relVz * dragFactor;

  const prevX = m.position.x;
  const prevY = m.position.y;
  const prevZ = m.position.z;

  m.velocity.x += ax * dt;
  m.velocity.y += ay * dt;
  m.velocity.z += az * dt;

  m.position.x += m.velocity.x * dt;
  m.position.y += m.velocity.y * dt;
  m.position.z += m.velocity.z * dt;
  m.maxApogee = Math.max(m.maxApogee ?? m.origin.y, m.position.y);

  // Continuous segment vs terrain/sea check (ignore first 0.25s off rail and skip multi-octave terrain lookup above 420m max ridge height)
  if (m.age > 0.25 && (prevY <= 420 || m.position.y <= 420 || heightLookup !== getTerrainHeight)) {
    const samples = 4;
    for (let s = 1; s <= samples; s++) {
      const t = s / samples;
      const sx = prevX + (m.position.x - prevX) * t;
      const sy = prevY + (m.position.y - prevY) * t;
      const sz = prevZ + (m.position.z - prevZ) * t;
      if (heightLookup === getTerrainHeight && sy > 420) continue;
      const surfaceY = Math.max(SEA_LEVEL, heightLookup(sx, sz));
      if (sy <= surfaceY) {
        // Interpolate crossing within the sub-segment
        const prevT = (s - 1) / samples;
        const px = prevX + (m.position.x - prevX) * prevT;
        const py = prevY + (m.position.y - prevY) * prevT;
        const pz = prevZ + (m.position.z - prevZ) * prevT;
        const prevSurface = Math.max(SEA_LEVEL, heightLookup(px, pz));
        const dPrev = py - prevSurface;
        const dCurr = sy - surfaceY;
        const frac = dPrev - dCurr > 1e-4 ? Math.max(0, Math.min(1, dPrev / (dPrev - dCurr))) : 1;
        const ix = px + (sx - px) * frac;
        const iz = pz + (sz - pz) * frac;
        const iy = Math.max(SEA_LEVEL, heightLookup(ix, iz));
        m.position.x = ix;
        m.position.y = iy;
        m.position.z = iz;
        m.alive = false;
        return {
          type: 'ground_impact',
          position: { ...m.position },
          velocity: { ...m.velocity },
          missileId: m.id,
        };
      }
    }
  }

  return null;
}

/**
 * Creates a newly launched interceptor:
 * - Iron Dome (Tamir): angled 20-cell MFU hot canister launch with varied corkscrew weave.
 * - S-400 Triumf (40N6): 90-degree vertical pneumatic Cold-Launch from 4-canister 5P85TE2 TEL
 *   followed by mid-air attitude vernier pitch-over and delayed main booster ignition.
 */
export function createInterceptor(
  id: string,
  battery: IronDomeBattery,
  target: BallisticMissile,
  tubeIndex: number,
  seed: number,
  outcomeOverride?: InterceptorOutcome,
  rollFn?: () => number,
  recentS400Styles: readonly S400LaunchStyle[] = []
): InterceptorMissile {
  const seeded = seededRandom(seed);
  const rand = rollFn ?? seeded;
  const isS400 = (battery.batteryType ?? 'iron_dome') === 's400';

  const toTargetX = target.position.x - battery.position.x;
  const toTargetZ = target.position.z - battery.position.z;

  if (isS400) {
    const canisterIdx = ((tubeIndex % 4) + 4) % 4;
    const s400Dna = buildS400LaunchDNA(seed, canisterIdx, recentS400Styles);

    // 4 heavy cylindrical canisters arranged in twin vertical banks on rear deck of 5P85TE2 TEL
    const bankX = canisterIdx % 2 === 0 ? -1.05 : 1.05;
    const bankZ = canisterIdx < 2 ? -1.15 : 1.15;
    const yawCos = Math.cos(battery.turretYaw);
    const yawSin = Math.sin(battery.turretYaw);
    const worldOffX = bankX * yawCos + bankZ * yawSin;
    const worldOffZ = -bankX * yawSin + bankZ * yawCos;

    // Slight organic exit wobble tilt during cold pneumatic punch-out
    const tiltSin = Math.sin(s400Dna.exitTiltPitchRad);
    const tiltCos = Math.cos(s400Dna.exitTiltPitchRad);
    const initVel: Vec3 = {
      x: Math.sin(s400Dna.exitTiltAzimuthRad) * tiltSin * s400Dna.ejectSpeed,
      y: tiltCos * s400Dna.ejectSpeed,
      z: Math.cos(s400Dna.exitTiltAzimuthRad) * tiltSin * s400Dna.ejectSpeed,
    };

    // Estimate initial intercept lead direction for mid-air vernier pitch-over
    const dist = Math.hypot(toTargetX, target.position.y - battery.position.y, toTargetZ);
    const estT = Math.min(18, dist / 280);
    const leadX = target.position.x + target.velocity.x * estT * 0.65 - battery.position.x;
    const leadY = Math.max(
      140,
      target.position.y + target.velocity.y * estT * 0.55 - 0.5 * SIM_GRAVITY * estT * estT * 0.35 - (battery.position.y + 18)
    );
    const leadZ = target.position.z + target.velocity.z * estT * 0.65 - battery.position.z;
    const s400PitchAimDir = vecNormalize({ x: leadX, y: leadY, z: leadZ });

    const targetSpeed = vecLength(target.velocity);
    const highSpeedPenalty = targetSpeed > 320 ? 0.06 : 0;
    const s400Pk = 0.78 - highSpeedPenalty;
    const outcomeRoll = rand();
    const outcomeMode: InterceptorOutcome =
      outcomeOverride ??
      (outcomeRoll < s400Pk ? 'intercept' : outcomeRoll < 0.94 ? 'miss_overshoot' : 'malfunction');

    let missOffset: Vec3 = { x: 0, y: 0, z: 0 };
    if (outcomeMode === 'miss_overshoot') {
      const losNorm = vecNormalize({
        x: toTargetX,
        y: target.position.y - battery.position.y,
        z: toTargetZ,
      });
      const side = vecNormalize(vecCross(losNorm, { x: 0, y: 1, z: 0 }));
      const upSide = vecNormalize(vecCross(side, losNorm));
      const missAngle = rand() * Math.PI * 2;
      const missDist = 36 + rand() * 34;
      missOffset = {
        x: (side.x * Math.cos(missAngle) + upSide.x * Math.sin(missAngle)) * missDist,
        y: (side.y * Math.cos(missAngle) + upSide.y * Math.sin(missAngle)) * missDist,
        z: (side.z * Math.cos(missAngle) + upSide.z * Math.sin(missAngle)) * missDist,
      };
    }

    const fuelRemaining =
      outcomeMode === 'malfunction'
        ? s400Dna.igniteDelaySec + 1.4 + rand() * 2.8
        : S400_FUEL_TIME * (0.92 + rand() * 0.16);

    return {
      id,
      batteryId: battery.id,
      targetId: target.id,
      kind: 's400_40n6',
      position: {
        x: battery.position.x + worldOffX,
        y: battery.position.y + 7.2,
        z: battery.position.z + worldOffZ,
      },
      velocity: initVel,
      age: 0,
      fuelRemaining,
      alive: true,
      detonated: false,
      weaveFreq: 1.3 + rand() * 0.9,
      weavePhase: rand() * Math.PI * 2,
      weaveAmp: 12 + rand() * 14,
      guidanceDelay: s400Dna.igniteDelaySec + 0.14,
      outcomeMode,
      missOffset,
      hasPassedClosest: false,
      prevLos: null,
      minRangeSeen: Number.POSITIVE_INFINITY,
      canisterIndex: canisterIdx,
      s400Dna,
      s400BoosterIgnited: false,
      s400PitchAimDir,
    };
  }

  // Iron Dome Tamir 20-tube hot launch
  const col = (tubeIndex % 5) - 2;
  const row = Math.floor(tubeIndex / 5) % 4;
  const fanAzimuth = col * 0.09 + (rand() - 0.5) * 0.12;
  const fanElevation = 1.12 + row * 0.045 + (rand() - 0.5) * 0.1; // ~64-78° varied upward launch

  const baseYaw = Math.atan2(toTargetX, toTargetZ) + fanAzimuth;

  const cosE = Math.cos(fanElevation);
  const sinE = Math.sin(fanElevation);
  const launchDir: Vec3 = {
    x: Math.sin(baseYaw) * cosE,
    y: sinE,
    z: Math.cos(baseYaw) * cosE,
  };

  const launchSpeed = 30 + rand() * 12;
  const podOffsetX = -1.8 + Math.cos(baseYaw) * (col * 0.52);
  const podOffsetZ = Math.sin(baseYaw) * (-col * 0.52);

  const targetDist = Math.hypot(toTargetX, target.position.y - battery.position.y, toTargetZ);
  const targetSpeed = vecLength(target.velocity);
  const fastPenalty = Math.max(0, Math.min(0.20, (targetSpeed - 180) * 0.0012));
  const tamirPk = Math.max(0.56, 0.78 - fastPenalty);
  const outcomeRoll = rand();
  const outcomeMode: InterceptorOutcome =
    outcomeOverride ??
    (outcomeRoll < tamirPk ? 'intercept' : outcomeRoll < 0.92 ? 'miss_overshoot' : 'malfunction');

  let missOffset: Vec3 = { x: 0, y: 0, z: 0 };
  if (outcomeMode === 'miss_overshoot') {
    const losNorm = vecNormalize({ x: toTargetX, y: target.position.y - battery.position.y, z: toTargetZ });
    const side = vecNormalize(vecCross(losNorm, { x: 0, y: 1, z: 0 }));
    const upSide = vecNormalize(vecCross(side, losNorm));
    const missAngle = rand() * Math.PI * 2;
    const missDist = 28 + rand() * 28;
    missOffset = {
      x: (side.x * Math.cos(missAngle) + upSide.x * Math.sin(missAngle)) * missDist,
      y: (side.y * Math.cos(missAngle) + upSide.y * Math.sin(missAngle)) * missDist,
      z: (side.z * Math.cos(missAngle) + upSide.z * Math.sin(missAngle)) * missDist,
    };
  }

  const needsSprintEnvelope = targetSpeed > 225 || targetDist > 2600;
  const fuelRemaining =
    outcomeMode === 'malfunction'
      ? 2.4 + rand() * 2.8
      : INTERCEPTOR_FUEL_TIME * (needsSprintEnvelope ? 1.75 : 1.0) * (0.9 + rand() * 0.2);

  return {
    id,
    batteryId: battery.id,
    targetId: target.id,
    kind: 'tamir',
    position: {
      x: battery.position.x + podOffsetX + launchDir.x * 2.4,
      y: battery.position.y + 3.8 + row * 0.48,
      z: battery.position.z + podOffsetZ + launchDir.z * 2.4,
    },
    velocity: {
      x: launchDir.x * launchSpeed,
      y: launchDir.y * launchSpeed,
      z: launchDir.z * launchSpeed,
    },
    age: 0,
    fuelRemaining,
    alive: true,
    detonated: false,
    weaveFreq: 2.0 + rand() * 1.9,
    weavePhase: rand() * Math.PI * 2,
    weaveAmp: needsSprintEnvelope ? 14 + rand() * 14 : 24 + rand() * 26,
    guidanceDelay: needsSprintEnvelope ? 0.1 + rand() * 0.14 : 0.16 + rand() * 0.24,
    outcomeMode,
    missOffset,
    hasPassedClosest: false,
    prevLos: null,
    minRangeSeen: Number.POSITIVE_INFINITY,
    ...(needsSprintEnvelope
      ? {
          maxSpeedOverride: Math.min(760, Math.max(380, targetSpeed * 1.18 + 90)),
          accelOverride: INTERCEPTOR_ACCEL * 2.65,
        }
      : {}),
  };
}

/**
 * Advances an Iron Dome Tamir or S-400 (40N6) interceptor through Cold-Launch / Pitch-Over /
 * Mid-Air Booster Ignition -> Hypersonic 3D Proportional Navigation (PN) -> Proximity Fuse.
 */
export function stepInterceptor(
  ic: InterceptorMissile,
  target: BallisticMissile | undefined,
  dt: number,
  heightLookup: (x: number, z: number) => number = getTerrainHeight
): SimEvent | null {
  if (!ic.alive) return null;

  ic.age += dt;
  ic.fuelRemaining -= dt;

  // Self-destruct if fuel spent or target already destroyed
  if (ic.fuelRemaining <= 0 || !target || !target.alive) {
    ic.alive = false;
    ic.detonated = true;
    return {
      type: !target || !target.alive ? 'interceptor_self_destruct' : 'intercept_miss',
      position: { ...ic.position },
      velocity: { ...ic.velocity },
      missileId: ic.id,
      interceptorKind: ic.kind ?? 'tamir',
    };
  }

  const isS400 = ic.kind === 's400_40n6' && Boolean(ic.s400Dna);
  const isSprintTamir = !isS400 && (ic.maxSpeedOverride ?? 0) > INTERCEPTOR_MAX_SPEED;
  const proxRadius = isS400
    ? S400_PROXIMITY_RADIUS
    : isSprintTamir
      ? INTERCEPTOR_PROXIMITY_RADIUS + 4.5
      : INTERCEPTOR_PROXIMITY_RADIUS;
  const maxSpeed = isS400 ? ic.s400Dna!.maxSpeed : (ic.maxSpeedOverride ?? INTERCEPTOR_MAX_SPEED);
  const maxLatAccel = isS400
    ? S400_MAX_LAT_ACCEL
    : isSprintTamir
      ? Math.max(INTERCEPTOR_MAX_LAT_ACCEL * 1.9, maxSpeed * 1.35)
      : INTERCEPTOR_MAX_LAT_ACCEL;
  const baseNavGain = isS400 ? S400_NAV_GAIN : isSprintTamir ? 5.2 : INTERCEPTOR_NAV_GAIN;

  // Check ground collision (skip terrain noise evaluation above max Map 1 elevation)
  const groundMinAge = isS400 ? 0.65 : 0.4;
  if (ic.age > groundMinAge && (ic.position.y <= 420 || heightLookup !== getTerrainHeight)) {
    const groundY = Math.max(SEA_LEVEL, heightLookup(ic.position.x, ic.position.z));
    if (ic.position.y <= groundY) {
      ic.position.y = groundY;
      ic.alive = false;
      return {
        type: 'intercept_miss',
        position: { ...ic.position },
        velocity: { ...ic.velocity },
        missileId: ic.id,
        interceptorKind: ic.kind ?? 'tamir',
      };
    }
  }

  // True physical distance to threat
  const trueRelPos: Vec3 = {
    x: target.position.x - ic.position.x,
    y: target.position.y - ic.position.y,
    z: target.position.z - ic.position.z,
  };
  const trueRange = vecLength(trueRelPos);

  // Proximity fuse only triggers when physically close (near-misses & malfunctions naturally miss)
  if (ic.outcomeMode === 'intercept' && trueRange <= proxRadius) {
    ic.alive = false;
    ic.detonated = true;
    target.alive = false;
    target.intercepted = true;
    return {
      type: 'air_intercept',
      position: {
        x: (ic.position.x + target.position.x) * 0.5,
        y: (ic.position.y + target.position.y) * 0.5,
        z: (ic.position.z + target.position.z) * 0.5,
      },
      velocity: { ...ic.velocity },
      targetId: target.id,
      missileId: ic.id,
      interceptorKind: ic.kind ?? 'tamir',
    };
  }

  ic.minRangeSeen = Math.min(ic.minRangeSeen, trueRange);

  // If a near-miss overshoot interceptor physically passed closest approach and is diverging, trigger miss self-destruct
  if (
    ic.outcomeMode === 'miss_overshoot' &&
    ic.age > (isS400 ? 2.4 : 1.6) &&
    ic.minRangeSeen < (isS400 ? 180 : 120) &&
    trueRange > ic.minRangeSeen + 28
  ) {
    ic.hasPassedClosest = true;
    ic.alive = false;
    ic.detonated = true;
    return {
      type: 'intercept_miss',
      position: { ...ic.position },
      velocity: { ...ic.velocity },
      targetId: target.id,
      missileId: ic.id,
      interceptorKind: ic.kind ?? 'tamir',
    };
  }

  // S-400 Authentic Two-Stage Cold-Launch Unpowered Pre-Ignition Choreography
  if (isS400 && ic.s400Dna) {
    const dna = ic.s400Dna;
    // Live update lead direction for pitch-over verniers
    const leadT = Math.min(16, trueRange / 300);
    const aimTarget: Vec3 = {
      x: target.position.x + target.velocity.x * leadT * 0.65 - ic.position.x,
      y: Math.max(
        40,
        target.position.y + target.velocity.y * leadT * 0.55 - 0.5 * SIM_GRAVITY * leadT * leadT * 0.25 - ic.position.y
      ),
      z: target.position.z + target.velocity.z * leadT * 0.65 - ic.position.z,
    };
    ic.s400PitchAimDir = vecNormalize(aimTarget);

    if (ic.age < dna.igniteDelaySec) {
      // Unpowered ballistic vertical toss under gravity; vernier lateral impulse starts at coldEjectDuration
      let ax = 0;
      let ay = -SIM_GRAVITY;
      let az = 0;
      if (ic.age >= dna.coldEjectDuration && ic.s400PitchAimDir) {
        // Lateral gas-dynamic attitude thrusters push missile smoothly into pitched lead trajectory
        const vernierPush = 36.0 * dna.vernierIntensity;
        ax += ic.s400PitchAimDir.x * vernierPush;
        ay += ic.s400PitchAimDir.y * vernierPush * 0.35;
        az += ic.s400PitchAimDir.z * vernierPush;
      }
      ic.velocity.x += ax * dt;
      ic.velocity.y += ay * dt;
      ic.velocity.z += az * dt;
      ic.position.x += ic.velocity.x * dt;
      ic.position.y += ic.velocity.y * dt;
      ic.position.z += ic.velocity.z * dt;
      return null;
    }

    // Exact Mid-Air Main Booster Ignition Event!
    if (!ic.s400BoosterIgnited) {
      ic.s400BoosterIgnited = true;
      // Align thrust kick along pitched-over attitude lead vector
      const kickDir = ic.s400PitchAimDir ?? vecNormalize(trueRelPos);
      const preSpd = vecLength(ic.velocity);
      const blended = vecNormalize({
        x: kickDir.x * 0.82 + (ic.velocity.x / Math.max(1, preSpd)) * 0.18,
        y: kickDir.y * 0.82 + (ic.velocity.y / Math.max(1, preSpd)) * 0.18,
        z: kickDir.z * 0.82 + (ic.velocity.z / Math.max(1, preSpd)) * 0.18,
      });
      const kickSpd = Math.max(preSpd, 26);
      ic.velocity.x = blended.x * kickSpd + blended.x * 32 * dt;
      ic.velocity.y = blended.y * kickSpd + blended.y * 32 * dt;
      ic.velocity.z = blended.z * kickSpd + blended.z * 32 * dt;
      ic.position.x += ic.velocity.x * dt;
      ic.position.y += ic.velocity.y * dt;
      ic.position.z += ic.velocity.z * dt;
      return {
        type: 's400_booster_ignite',
        position: { ...ic.position },
        velocity: { ...ic.velocity },
        missileId: ic.id,
        targetId: target.id,
        batteryId: ic.batteryId,
        batteryType: 's400',
        interceptorKind: 's400_40n6',
        canisterIndex: ic.canisterIndex,
      };
    }
  }

  // Aim point includes physical miss offset when outcomeMode === 'miss_overshoot'
  const aimPos: Vec3 =
    ic.outcomeMode === 'miss_overshoot'
      ? {
          x: target.position.x + ic.missOffset.x,
          y: target.position.y + ic.missOffset.y,
          z: target.position.z + ic.missOffset.z,
        }
      : target.position;

  const relPos: Vec3 = {
    x: aimPos.x - ic.position.x,
    y: aimPos.y - ic.position.y,
    z: aimPos.z - ic.position.z,
  };
  const range = vecLength(relPos);

  const speed = vecLength(ic.velocity);
  const velDir = vecNormalize(ic.velocity);
  const losDir = vecNormalize(relPos);

  // Forward thrust up to calibrated speed
  let ax = 0;
  let ay = -SIM_GRAVITY * (isS400 ? 0.22 : 0.38);
  let az = 0;

  if (isS400 && ic.s400Dna) {
    const sinceIgnite = ic.age - ic.s400Dna.igniteDelaySec;
    if (speed < maxSpeed) {
      const thrustMult =
        ic.outcomeMode === 'malfunction'
          ? 0.62
          : sinceIgnite < ic.s400Dna.boostDuration
            ? 1.16 * ic.s400Dna.boostAccelScale
            : 0.72;
      const thrust = S400_ACCEL * thrustMult;
      ax += velDir.x * thrust;
      ay += velDir.y * thrust;
      az += velDir.z * thrust;
    }
  } else if (speed < maxSpeed && ic.age > 0.06) {
    const thrustMult = ic.outcomeMode === 'malfunction' ? 0.72 : ic.age < 1.6 ? 1.18 : 0.85;
    const thrust = (ic.accelOverride ?? INTERCEPTOR_ACCEL) * thrustMult;
    ax += velDir.x * thrust;
    ay += velDir.y * thrust;
    az += velDir.z * thrust;
  }

  // Smooth guidance engagement blend (eliminates sudden pitch snap after launch)
  const guidanceBlend = Math.min(1, Math.max(0, (ic.age - ic.guidanceDelay) / (isS400 ? 0.38 : 0.55)));
  if (guidanceBlend > 0.001) {
    const relVel: Vec3 = {
      x: target.velocity.x - ic.velocity.x,
      y: target.velocity.y - ic.velocity.y,
      z: target.velocity.z - ic.velocity.z,
    };
    const rSq = Math.max(36, range * range);
    const omega = vecCross(relPos, relVel);
    omega.x /= rSq;
    omega.y /= rSq;
    omega.z /= rSq;

    const closingSpeed = Math.max(45, -vecDot(relVel, losDir));
    const navGain =
      ic.outcomeMode === 'malfunction'
        ? baseNavGain * 0.42
        : ic.outcomeMode === 'miss_overshoot'
          ? baseNavGain * 0.78
          : baseNavGain;
    const pnAccel = vecCross(omega, ic.velocity);
    const pnGain = (navGain * closingSpeed) / Math.max(55, speed);
    let latAx = pnAccel.x * pnGain;
    let latAy = pnAccel.y * pnGain;
    let latAz = pnAccel.z * pnGain;

    // Smooth predictive lead-pursuit correction when LOS angle is wide or target plunges at ballistic speed
    const leadTGo = isSprintTamir && ic.outcomeMode !== 'malfunction' ? Math.min(8.0, range / Math.max(120, closingSpeed)) : 0;
    const steerDir =
      leadTGo > 0.05
        ? vecNormalize({
            x: aimPos.x + target.velocity.x * leadTGo * 0.55 - ic.position.x,
            y: aimPos.y + target.velocity.y * leadTGo * 0.55 - 0.5 * SIM_GRAVITY * leadTGo * leadTGo * 0.25 - ic.position.y,
            z: aimPos.z + target.velocity.z * leadTGo * 0.55 - ic.position.z,
          })
        : losDir;
    const alignment = vecDot(velDir, steerDir);
    if (alignment < 0.96) {
      const steerFactor =
        ic.outcomeMode === 'malfunction' ? 58 : isS400 ? 185 : isSprintTamir ? 240 : 115;
      const steerGain = steerFactor * Math.min(1.5, Math.max(0, 1.05 - alignment));
      const perpToVel = {
        x: steerDir.x - velDir.x * alignment,
        y: steerDir.y - velDir.y * alignment,
        z: steerDir.z - velDir.z * alignment,
      };
      const perpNorm = vecNormalize(perpToVel);
      latAx += perpNorm.x * steerGain;
      latAy += perpNorm.y * steerGain;
      latAz += perpNorm.z * steerGain;
    }

    // Midcourse weave / aerodynamic trim curve that damps smoothly before terminal fuse
    const rampStart = isS400 ? ic.s400Dna!.igniteDelaySec + 0.35 : 0.35;
    const rampUpT = Math.min(1, Math.max(0, (ic.age - rampStart) / 0.65));
    const rampUp = rampUpT * rampUpT * (3 - 2 * rampUpT);
    const dampDist = isS400 ? 220 : 145;
    const termT = Math.min(1, Math.max(0, (range - 65) / dampDist));
    const terminalDamp = ic.outcomeMode === 'malfunction' ? 1.0 : termT * termT * (3 - 2 * termT);
    const weaveWeight = rampUp * terminalDamp;

    if (weaveWeight > 0.01) {
      const worldUp: Vec3 = Math.abs(velDir.y) > 0.92 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
      const sideA = vecNormalize(vecCross(velDir, worldUp));
      const sideB = vecNormalize(vecCross(velDir, sideA));
      const phase = ic.age * ic.weaveFreq + ic.weavePhase;
      const ampMult = ic.outcomeMode === 'malfunction' ? 1.6 : 1.0;
      const wA = Math.sin(phase) * ic.weaveAmp * ampMult * weaveWeight;
      const wB = Math.cos(phase * 0.78 + 0.9) * ic.weaveAmp * 0.72 * ampMult * weaveWeight;
      latAx += sideA.x * wA + sideB.x * wB;
      latAy += sideA.y * wA + sideB.y * wB;
      latAz += sideA.z * wA + sideB.z * wB;
    }

    latAx *= guidanceBlend;
    latAy *= guidanceBlend;
    latAz *= guidanceBlend;

    // Clamp lateral acceleration to physical airframe G-limit
    const latMag = Math.hypot(latAx, latAy, latAz);
    if (latMag > maxLatAccel) {
      const s = maxLatAccel / latMag;
      latAx *= s;
      latAy *= s;
      latAz *= s;
    }

    ax += latAx;
    ay += latAy;
    az += latAz;
  }

  // Save previous position for sub-step segment collision checks
  const prevX = ic.position.x;
  const prevY = ic.position.y;
  const prevZ = ic.position.z;

  ic.velocity.x += ax * dt;
  ic.velocity.y += ay * dt;
  ic.velocity.z += az * dt;

  // Cap top speed realistically
  const newSpeed = vecLength(ic.velocity);
  if (newSpeed > maxSpeed) {
    const s = maxSpeed / newSpeed;
    ic.velocity.x *= s;
    ic.velocity.y *= s;
    ic.velocity.z *= s;
  }

  ic.position.x += ic.velocity.x * dt;
  ic.position.y += ic.velocity.y * dt;
  ic.position.z += ic.velocity.z * dt;

  // Continuous segment vs terrain check so low-flying interceptors never clip underground
  if (ic.age > (isS400 ? 0.65 : 0.35) && (ic.position.y <= 420 || heightLookup !== getTerrainHeight)) {
    const segGroundY = Math.max(SEA_LEVEL, heightLookup(ic.position.x, ic.position.z));
    if (ic.position.y <= segGroundY) {
      ic.position.y = segGroundY;
      ic.alive = false;
      ic.detonated = true;
      return {
        type: 'intercept_miss',
        position: { ...ic.position },
        velocity: { ...ic.velocity },
        missileId: ic.id,
        interceptorKind: ic.kind ?? 'tamir',
      };
    }
  }

  // Continuous segment closest-point proximity fuse check (checks both relative swept trajectory and current target pos to prevent high-speed tunneling)
  if (ic.outcomeMode === 'intercept') {
    const segX = ic.position.x - prevX;
    const segY = ic.position.y - prevY;
    const segZ = ic.position.z - prevZ;
    const segLenSq = segX * segX + segY * segY + segZ * segZ;
    let tClosest = 1;
    if (segLenSq > 1e-6) {
      tClosest =
        ((target.position.x - prevX) * segX +
          (target.position.y - prevY) * segY +
          (target.position.z - prevZ) * segZ) /
        segLenSq;
      tClosest = Math.max(0, Math.min(1, tClosest));
    }
    const cxStatic = prevX + segX * tClosest;
    const cyStatic = prevY + segY * tClosest;
    const czStatic = prevZ + segZ * tClosest;
    const staticClosestDist = Math.hypot(
      target.position.x - cxStatic,
      target.position.y - cyStatic,
      target.position.z - czStatic
    );

    // Relative-motion swept closest approach over dt (covers supersonic head-on closing speeds)
    const tgtStepX = target.velocity.x * dt;
    const tgtStepY = target.velocity.y * dt;
    const tgtStepZ = target.velocity.z * dt;
    const prevRelX = prevX - (target.position.x - tgtStepX);
    const prevRelY = prevY - (target.position.y - tgtStepY);
    const prevRelZ = prevZ - (target.position.z - tgtStepZ);
    const dRelX = segX - tgtStepX;
    const dRelY = segY - tgtStepY;
    const dRelZ = segZ - tgtStepZ;
    const relLenSq = dRelX * dRelX + dRelY * dRelY + dRelZ * dRelZ;
    let tRel = 1;
    if (relLenSq > 1e-6) {
      tRel = -(prevRelX * dRelX + prevRelY * dRelY + prevRelZ * dRelZ) / relLenSq;
      tRel = Math.max(0, Math.min(1, tRel));
    }
    const relClosestDist = Math.hypot(
      prevRelX + dRelX * tRel,
      prevRelY + dRelY * tRel,
      prevRelZ + dRelZ * tRel
    );

    const useRel = relClosestDist < staticClosestDist;
    const closestDist = useRel ? relClosestDist : staticClosestDist;

    if (closestDist <= proxRadius) {
      const cx = useRel ? prevX + segX * tRel : cxStatic;
      const cy = useRel ? prevY + segY * tRel : cyStatic;
      const cz = useRel ? prevZ + segZ * tRel : czStatic;
      const tx = useRel ? target.position.x - tgtStepX * (1 - tRel) : target.position.x;
      const ty = useRel ? target.position.y - tgtStepY * (1 - tRel) : target.position.y;
      const tz = useRel ? target.position.z - tgtStepZ * (1 - tRel) : target.position.z;
      ic.position.x = cx;
      ic.position.y = cy;
      ic.position.z = cz;
      ic.alive = false;
      ic.detonated = true;
      target.alive = false;
      target.intercepted = true;
      return {
        type: 'air_intercept',
        position: {
          x: (cx + tx) * 0.5,
          y: (cy + ty) * 0.5,
          z: (cz + tz) * 0.5,
        },
        velocity: { ...ic.velocity },
        targetId: target.id,
        missileId: ic.id,
        interceptorKind: ic.kind ?? 'tamir',
      };
    }
  }

  return null;
}

export interface RadarFireOptions {
  roll?: () => number;
  guaranteedEngage?: boolean;
  outcomeOverride?: InterceptorOutcome;
  recentS400Styles?: S400LaunchStyle[];
  heightLookup?: (x: number, z: number) => number;
  defendedZones?: readonly DefendedZone[];
}

/**
 * Evaluates all batteries' radar coverage and assigns interceptors probabilistically.
 * Every battery makes an independent engagement roll per threat so interceptions vary naturally
 * between hits, near-misses, malfunctions, and unintercepted pass-throughs.
 */
/**
 * Fast drag-integrated and terrain-aware ballistic Predicted Impact Point (PIP) solver.
 * Analytically skips high-altitude exo-atmospheric vacuum coast (> 2600m) then integrates
 * lower-atmosphere quadratic drag down to true terrain elevation.
 */
function simulateBallisticPip(
  m: BallisticMissile,
  heightLookup: (x: number, z: number) => number
): { predX: number; predZ: number; tImpact: number } {
  let x = m.position.x;
  let y = m.position.y;
  let z = m.position.z;
  let vx = m.velocity.x;
  let vy = m.velocity.y;
  let vz = m.velocity.z;
  let simAge = m.age;
  let t = 0;

  for (let i = 0; i < 72; i++) {
    const inBoost = simAge < m.boostDuration;

    // Exo-atmospheric coast above y = 2600m has negligible air drag: jump analytically to reentry y = 2400m
    if (!inBoost && y > 2600) {
      const hAbove = y - 2400;
      const dtVac = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * SIM_GRAVITY * hAbove))) / SIM_GRAVITY;
      if (dtVac > 0.05) {
        x += vx * dtVac;
        z += vz * dtVac;
        y = 2400;
        vy -= SIM_GRAVITY * dtVac;
        simAge += dtVac;
        t += dtVac;
        continue;
      }
    }

    const approxSpeed = Math.hypot(vx, vy, vz);
    const dt = inBoost
      ? Math.min(0.35, Math.max(0.05, m.boostDuration - simAge))
      : y > 1100
        ? 0.48
        : Math.max(0.12, Math.min(0.28, 200 / Math.max(120, approxSpeed)));

    let ax = 0;
    let ay = -SIM_GRAVITY;
    let az = 0;
    if (inBoost) {
      const throttle = computeBallisticBoostThrottle(simAge + dt * 0.5, m.boostDuration);
      const accel = m.boostAccel * throttle;
      ax += m.boostDir.x * accel;
      ay += m.boostDir.y * accel;
      az += m.boostDir.z * accel;
    }

    const drag = computeBallisticAirDragFactor(y, approxSpeed);
    ax -= vx * drag;
    ay -= vy * drag;
    az -= vz * drag;

    const prevX = x;
    const prevY = y;
    const prevZ = z;
    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    simAge += dt;
    t += dt;

    if (vy <= 0 && (y <= 680 || heightLookup !== getTerrainHeight)) {
      const groundY = Math.max(SEA_LEVEL, heightLookup(x, z));
      if (y <= groundY) {
        const denom = Math.max(1e-4, prevY - y);
        const frac = Math.max(0, Math.min(1, (prevY - groundY) / denom));
        return {
          predX: prevX + (x - prevX) * frac,
          predZ: prevZ + (z - prevZ) * frac,
          tImpact: Math.max(0, t - dt * (1 - frac)),
        };
      }
    }
  }

  const finalGround = Math.max(SEA_LEVEL, heightLookup(x, z));
  const remH = Math.max(0, y - finalGround);
  const remT =
    vy < 0 && remH > 0
      ? (vy + Math.sqrt(Math.max(0, vy * vy + 2 * SIM_GRAVITY * remH))) / SIM_GRAVITY
      : 0;
  return {
    predX: x + vx * remT,
    predZ: z + vz * remT,
    tImpact: t + remT,
  };
}

/**
 * Evaluates all batteries' radar coverage and assigns interceptors probabilistically.
 * Tracks Iron Dome (terminal point defense) and S-400 (midcourse defense) interceptor quotas
 * independently so active S-400 shots never lock out Iron Dome during steep terminal dives.
 */
export function runBatteryRadarAndFire(
  batteries: IronDomeBattery[],
  missiles: BallisticMissile[],
  interceptors: InterceptorMissile[],
  dt: number,
  createId: () => string,
  globalSeedCounter: { value: number },
  options?: RadarFireOptions
): SimEvent[] {
  const events: SimEvent[] = [];
  const roll = options?.roll ?? Math.random;
  const heightLookup = options?.heightLookup ?? getTerrainHeight;
  const defendedZones = options?.defendedZones ?? DEFENDED_ZONES;

  // Update battery cooldowns & realistic logistical canister reloads (no instant mid-air ammo)
  for (const b of batteries) {
    if (b.destroyed || (b.hp !== undefined && b.hp <= 0)) continue;
    const isS400 = (b.batteryType ?? 'iron_dome') === 's400';
    if (b.fireCooldown > 0) b.fireCooldown = Math.max(0, b.fireCooldown - dt);
    if (b.ammo < b.maxAmmo) {
      b.reloadTimer -= dt;
      if (b.reloadTimer <= 0) {
        b.ammo = Math.min(b.maxAmmo, b.ammo + 1);
        b.reloadTimer = isS400 ? 14.0 : 9.5;
      }
    }
  }

  // Clean up dead interceptor IDs & record active battery->target pursuits and per-layer counts
  const aliveInterceptorSet = new Set<string>();
  const activeBatteryTargetPairs = new Set<string>();
  const activeTamirCountByTarget = new Map<string, number>();
  const activeS400CountByTarget = new Map<string, number>();
  for (const ic of interceptors) {
    if (!ic.alive) continue;
    aliveInterceptorSet.add(ic.id);
    activeBatteryTargetPairs.add(`${ic.batteryId}:${ic.targetId}`);
    if ((ic.kind ?? 'tamir') === 's400_40n6') {
      activeS400CountByTarget.set(
        ic.targetId,
        (activeS400CountByTarget.get(ic.targetId) ?? 0) + 1
      );
    } else {
      activeTamirCountByTarget.set(
        ic.targetId,
        (activeTamirCountByTarget.get(ic.targetId) ?? 0) + 1
      );
    }
  }

  // Cache ballistic PIP once per threat across all batteries evaluated in this tick
  const pipCache = new Map<string, { predX: number; predZ: number; tImpact: number }>();

  for (const m of missiles) {
    if (!m.alive) continue;
    m.assignedInterceptorIds = m.assignedInterceptorIds.filter((id) =>
      aliveInterceptorSet.has(id)
    );
    if (!m.batteryRetryAt) m.batteryRetryAt = {};
    for (const ic of interceptors) {
      if (ic.alive && ic.targetId === m.id) {
        // Real Shoot-Look-Shoot assessment delay after interceptor terminates before same battery re-engages
        const fastTerminalTamir = m.velocity.y < -20 && (ic.kind ?? 'tamir') !== 's400_40n6';
        m.batteryRetryAt[ic.batteryId] = m.age + (fastTerminalTamir ? 0.35 : 2.4);
      }
    }
  }

  for (const b of batteries) {
    if (b.destroyed || (b.hp !== undefined && b.hp <= 0)) continue;
    if (!b.autoIntercept || b.ammo <= 0 || b.fireCooldown > 0) continue;
    const bType = b.batteryType ?? 'iron_dome';
    if (bType === 'cram') continue;
    const isS400 = bType === 's400';

    // Find best incoming threat inside radar envelope threatening a defended zone (open-area shots ignored)
    let bestThreat: BallisticMissile | null = null;
    let bestThreatPip: { predX: number; predZ: number; tImpact: number } | null = null;
    let bestScore = -Infinity;

    for (const m of missiles) {
      // Fast track-lock radar establishes PIP by 1.0s (or 0.75s when plunging steeply inside close radar range)
      if (!m.alive || m.age < 0.85) continue;
      const isSteepFast = m.velocity.y < -35 || Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z) > 250;
      if (m.age < 1.15 && !isSteepFast) continue;
      if (!m.attemptedBatteryIds) m.attemptedBatteryIds = [];
      if (!m.batteryAttempts) m.batteryAttempts = {};
      if (!m.batteryRetryAt) m.batteryRetryAt = {};

      // Never fire a duplicate from the same battery while its interceptor is still pursuing this missile
      if (activeBatteryTargetPairs.has(`${b.id}:${m.id}`)) continue;

      const attempts = m.batteryAttempts[b.id] ?? 0;
      if (attempts >= 2) continue;
      const retryAt = m.batteryRetryAt[b.id];
      if (retryAt !== undefined && m.age < retryAt) continue;

      let pip = pipCache.get(m.id);
      if (!pip) {
        pip = simulateBallisticPip(m, heightLookup);
        pipCache.set(m.id, pip);
      }
      const { predX, predZ, tImpact } = pip;

      // S-400 needs ~3.8s for cold-launch + pitch-over; Iron Dome engages fast terminal dives down to 0.08s
      if (tImpact < (isS400 ? 3.8 : 0.08)) continue;
      if (attempts > 0) {
        const groundY = Math.max(SEA_LEVEL, heightLookup(m.position.x, m.position.z));
        if (m.velocity.y < -38 && m.position.y - groundY < (isS400 ? 180 : 5)) continue;
      }

      // Layered air-defense doctrine: defend all cities, towns, harbor, airbase & active batteries; ignore open areas
      let threatensProtectedZone = false;
      for (const zone of defendedZones) {
        if (Math.hypot(predX - zone.x, predZ - zone.z) <= zone.defenseRadius) {
          threatensProtectedZone = true;
          break;
        }
      }
      if (!threatensProtectedZone) {
        for (const defendedBat of batteries) {
          if (defendedBat.destroyed || (defendedBat.hp !== undefined && defendedBat.hp <= 0)) continue;
          const selfRadius = Math.max(460, Math.min(2600, defendedBat.radarRange * 0.24));
          if (Math.hypot(predX - defendedBat.position.x, predZ - defendedBat.position.z) <= selfRadius) {
            threatensProtectedZone = true;
            break;
          }
        }
      }
      if (!threatensProtectedZone) continue;

      // Independent per-layer quotas: active midcourse S-400 shots never block Iron Dome terminal point defense
      const layerAssigned = isS400
        ? (activeS400CountByTarget.get(m.id) ?? 0)
        : (activeTamirCountByTarget.get(m.id) ?? 0);
      const totalSpeed = Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z);
      const isHighSpeedBallistic = totalSpeed > 235;
      const isTerminalDive = m.velocity.y < -20 || (m.velocity.y < -8 && tImpact < 6.5);
      const maxLayerAssigned =
        !isS400 && (isTerminalDive || isHighSpeedBallistic)
          ? tImpact < 4.5 || totalSpeed > 260
            ? 4
            : 3
          : m.velocity.y < -25
            ? 2
            : 1;
      if (layerAssigned >= maxLayerAssigned) continue;

      if (!isTargetWithinBatteryEnvelope(b, m.position)) continue;

      const distToBattery = Math.hypot(
        m.position.x - b.position.x,
        m.position.y - b.position.y,
        m.position.z - b.position.z
      );

      // S-400 minimum engagement dead-zone inside ~950m (unless threat is still high >280m): leaves point defense to Iron Dome
      if (isS400 && distToBattery < S400_MIN_ENGAGE_RANGE && m.position.y - b.position.y < 280) {
        continue;
      }

      // Ignore missiles heading completely away from battery & already low/receding (never ignore close-in or high-speed threats)
      const toBattX = b.position.x - m.position.x;
      const toBattZ = b.position.z - m.position.z;
      const closingOrHigh =
        (!isS400 && (isTerminalDive || isHighSpeedBallistic) && distToBattery <= Math.max(1200, b.radarRange * 0.65)) ||
        m.velocity.x * toBattX + m.velocity.z * toBattZ > -14000 ||
        m.position.y > Math.max(45, b.position.y + 18);
      if (!closingOrHigh) continue;

      const layerUnassignedBonus = layerAssigned === 0 ? 1500 : 0;
      const urgentTerminalBonus = !isS400 && (isTerminalDive || isHighSpeedBallistic) && tImpact < 5.5 ? 950 : 0;
      const tierScore = isS400
        ? Math.min(2400, m.position.y * 0.7 + distToBattery * 0.14) // S-400 prioritizes high/distant midcourse threats
        : (m.velocity.y < 0 ? 700 : 200) + urgentTerminalBonus - distToBattery; // Iron Dome prioritizes closest descending & high-speed threats
      const score = layerUnassignedBonus + tierScore + (roll() - 0.5) * 160;

      if (score > bestScore) {
        bestScore = score;
        bestThreat = m;
        bestThreatPip = pip;
      }
    }

    if (bestThreat && bestThreatPip) {
      if (!bestThreat.attemptedBatteryIds) bestThreat.attemptedBatteryIds = [];
      if (!bestThreat.batteryAttempts) bestThreat.batteryAttempts = {};
      if (!bestThreat.batteryRetryAt) bestThreat.batteryRetryAt = {};

      const prevAttempts = bestThreat.batteryAttempts[b.id] ?? 0;

      if (!bestThreat.attemptedBatteryIds.includes(b.id)) {
        bestThreat.attemptedBatteryIds.push(b.id);
      }

      const layerAssignedCount = isS400
        ? (activeS400CountByTarget.get(bestThreat.id) ?? 0)
        : (activeTamirCountByTarget.get(bestThreat.id) ?? 0);
      const bestSpeed = Math.hypot(
        bestThreat.velocity.x,
        bestThreat.velocity.y,
        bestThreat.velocity.z
      );
      const isDescending =
        bestThreat.velocity.y < -20 ||
        (bestThreat.velocity.y < -8 && bestThreatPip.tImpact < 6.5) ||
        bestSpeed > 235;

      // Iron Dome always attempts to intercept descending or high-speed ballistic threats inside defended sectors (Pk remains probabilistic)
      const engageChance = isS400
        ? prevAttempts > 0
          ? 0.86
          : layerAssignedCount === 0
            ? 0.88
            : 0.42
        : isDescending
          ? layerAssignedCount === 0 || bestThreatPip.tImpact < 6.0
            ? 1.0
            : 0.95
          : prevAttempts > 0
            ? 0.82
            : layerAssignedCount === 0
              ? 0.84
              : 0.36;
      if (!options?.guaranteedEngage && roll() > engageChance) {
        bestThreat.batteryRetryAt[b.id] = bestThreat.age + (!isS400 && isDescending ? 0.22 : 2.2);
        b.fireCooldown = !isS400 && isDescending ? 0.14 + roll() * 0.14 : 0.32 + roll() * 0.4;
        continue;
      }

      bestThreat.batteryAttempts[b.id] = prevAttempts + 1;
      bestThreat.batteryRetryAt[b.id] =
        bestThreat.age + (isS400 ? 3.2 : isDescending ? 0.42 : 2.4);

      const id = createId();
      globalSeedCounter.value += 1;
      const canisterIndex = b.nextTubeIndex % Math.max(1, b.maxAmmo);
      const interceptor = createInterceptor(
        id,
        b,
        bestThreat,
        canisterIndex,
        globalSeedCounter.value * 0.137 + bestThreat.seed,
        options?.outcomeOverride,
        roll,
        options?.recentS400Styles
      );
      if (isS400 && interceptor.s400Dna && options?.recentS400Styles) {
        options.recentS400Styles.push(interceptor.s400Dna.launchStyle);
        if (options.recentS400Styles.length > 3) {
          options.recentS400Styles.shift();
        }
      }
      b.nextTubeIndex = (b.nextTubeIndex + 1) % Math.max(1, b.maxAmmo);
      b.ammo -= 1;
      if (b.ammo === 0) b.reloadTimer = isS400 ? 22.0 : 14.0;
      else if (b.reloadTimer <= 0) b.reloadTimer = isS400 ? 14.0 : 8.5;
      // Randomized ripple launch cadence so shots vary naturally in timing (rapid ripple on fast terminal threats)
      b.fireCooldown = isS400
        ? 1.15 + roll() * 0.85
        : isDescending
          ? 0.15 + roll() * 0.14
          : 0.48 + roll() * 0.52;

      // Rotate launcher yaw smoothly toward target azimuth (5P85TE2 TEL keeps canister deck aligned)
      if (!isS400) {
        b.turretYaw = Math.atan2(
          bestThreat.position.x - b.position.x,
          bestThreat.position.z - b.position.z
        );
      }

      bestThreat.assignedInterceptorIds.push(id);
      if (isS400) {
        activeS400CountByTarget.set(
          bestThreat.id,
          (activeS400CountByTarget.get(bestThreat.id) ?? 0) + 1
        );
      } else {
        activeTamirCountByTarget.set(
          bestThreat.id,
          (activeTamirCountByTarget.get(bestThreat.id) ?? 0) + 1
        );
      }
      interceptors.push(interceptor);

      events.push({
        type: 'interceptor_launch',
        position: { ...interceptor.position },
        velocity: { ...interceptor.velocity },
        missileId: id,
        targetId: bestThreat.id,
        batteryId: b.id,
        batteryType: b.batteryType ?? 'iron_dome',
        interceptorKind: interceptor.kind ?? 'tamir',
        canisterIndex,
      });
    }
  }

  return events;
}

/**
 * Advances cooldown timers for Ballistic TELs and 20-rocket Katyusha MLRS trucks.
 * Katyusha trucks preserve partial tube counts between single shots and only perform a full
 * rack reload cycle once empty (`ammo === 0`).
 */
export function stepLauncherCooldowns(launchers: BallisticLauncher[], dt: number): string[] {
  const reloadedIds: string[] = [];
  for (const l of launchers) {
    const isKatyusha = l.launcherType === 'katyusha';
    if (isKatyusha) {
      if (l.fireCooldown > 0) {
        l.fireCooldown = Math.max(0, l.fireCooldown - dt);
        if (l.fireCooldown === 0 && l.ammo === 0) {
          l.ammo = l.maxAmmo;
          l.nextTubeIndex = 0;
          reloadedIds.push(l.id);
        }
      } else if (l.ammo === 0 && l.salvoRemaining === 0) {
        l.ammo = l.maxAmmo;
        l.nextTubeIndex = 0;
        reloadedIds.push(l.id);
      }
      continue;
    }

    if (l.fireCooldown > 0) {
      l.fireCooldown = Math.max(0, l.fireCooldown - dt);
      if (l.fireCooldown === 0 && l.ammo < l.maxAmmo) {
        l.ammo = l.maxAmmo;
        reloadedIds.push(l.id);
      }
    } else if (l.ammo < l.maxAmmo && l.salvoRemaining === 0) {
      l.ammo = l.maxAmmo;
      reloadedIds.push(l.id);
    }
  }
  return reloadedIds;
}

function wrapAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Iterative ballistic lead-point solver for Centurion C-RAM (M61A1 20mm Vulcan)
 * compensating both target 3D velocity and projectile gravity drop over flight time.
 */
export function solveCramLeadPoint(
  muzzlePos: Vec3,
  targetPos: Vec3,
  targetVel: Vec3,
  muzzleSpeed = CRAM_MUZZLE_SPEED,
  gravity = SIM_GRAVITY
): { aimDir: Vec3; leadPos: Vec3; tof: number } {
  let tof =
    Math.hypot(
      targetPos.x - muzzlePos.x,
      targetPos.y - muzzlePos.y,
      targetPos.z - muzzlePos.z
    ) / Math.max(100, muzzleSpeed * 0.94);

  let leadPos: Vec3 = { ...targetPos };
  for (let i = 0; i < 6; i++) {
    const px = targetPos.x + targetVel.x * tof;
    const py = targetPos.y + targetVel.y * tof + 0.5 * gravity * tof * tof;
    const pz = targetPos.z + targetVel.z * tof;
    const dist = Math.hypot(px - muzzlePos.x, py - muzzlePos.y, pz - muzzlePos.z);
    // Account subtly for quadratic air drag slowing 20mm rounds slightly past ~700m
    const avgSpeed = muzzleSpeed * Math.max(0.74, 1.0 - dist * 0.000095);
    tof = Math.min(1.68, dist / Math.max(100, avgSpeed));
    leadPos = { x: px, y: py, z: pz };
  }

  return {
    aimDir: vecNormalize({
      x: leadPos.x - muzzlePos.x,
      y: leadPos.y - muzzlePos.y,
      z: leadPos.z - muzzlePos.z,
    }),
    leadPos,
    tof,
  };
}

/**
 * Steps Centurion C-RAM batteries with real Ku-band radar lock, finite turret slew speed,
 * lead-predicted 20mm Vulcan burst cadences, angular dispersion, and barrel spin physics.
 */
export function stepCramBatteries(
  batteries: IronDomeBattery[],
  missiles: readonly BallisticMissile[],
  projectiles: CramProjectile[],
  dt: number,
  roll: () => number,
  createId: () => string,
  defendedZones: readonly DefendedZone[] = DEFENDED_ZONES
): CramStepResult {
  const events: SimEvent[] = [];
  const muzzleFlashes: { position: Vec3; dir: Vec3; batteryId: string }[] = [];
  const burstTriggeredBatteries: { batteryId: string; position: Vec3; duration: number }[] = [];

  for (const b of batteries) {
    if ((b.batteryType ?? 'iron_dome') !== 'cram') continue;

    b.turretPitch = b.turretPitch ?? 0.34;
    b.cramBurstTimer = b.cramBurstTimer ?? 0;
    b.cramBurstPause = b.cramBurstPause ?? 0;
    b.cramFireAcc = b.cramFireAcc ?? 0;
    b.cramBarrelSpin = b.cramBarrelSpin ?? 0;

    if (b.destroyed || (b.hp !== undefined && b.hp <= 0) || !b.autoIntercept || b.ammo <= 0) {
      b.lockedTargetId = null;
      b.cramBurstTimer = 0;
      b.cramFireAcc = 0;
      b.cramBarrelSpin = Math.max(0, b.cramBarrelSpin - dt * 22);
      continue;
    }

    const muzzleOrigin: Vec3 = {
      x: b.position.x,
      y: b.position.y + 3.45,
      z: b.position.z,
    };

    // Prefer keeping locked target while inside C-RAM point-defense envelope so turret tracks realistically
    let target: BallisticMissile | null = null;
    if (b.lockedTargetId) {
      const existing = missiles.find((m) => m.id === b.lockedTargetId);
      if (
        existing &&
        existing.alive &&
        existing.age > 0.35 &&
        isTargetWithinBatteryEnvelope(b, existing.position)
      ) {
        const toPadX = b.position.x - existing.position.x;
        const toPadZ = b.position.z - existing.position.z;
        const closing =
          existing.velocity.x * toPadX + existing.velocity.z * toPadZ > -2500 ||
          existing.velocity.y < 12;
        if (closing) {
          target = existing;
        }
      }
    }

    if (!target) {
      let bestScore = -Infinity;
      for (const m of missiles) {
        if (!m.alive || m.age < 0.35) continue;
        if (!isTargetWithinBatteryEnvelope(b, m.position)) continue;
        const dist = Math.hypot(
          m.position.x - b.position.x,
          m.position.y - b.position.y,
          m.position.z - b.position.z
        );
        const toPadX = b.position.x - m.position.x;
        const toPadZ = b.position.z - m.position.z;
        const closingDot = m.velocity.x * toPadX + m.velocity.z * toPadZ;
        if (closingDot < -4000 && m.velocity.y > 18) continue;

        let zoneUrgency = 0;
        for (const z of defendedZones) {
          const zd = Math.hypot(m.target.x - z.x, m.target.z - z.z);
          if (zd <= z.defenseRadius) {
            zoneUrgency = 380;
            break;
          }
        }
        const katyushaBonus = m.missileKind === 'katyusha' ? 240 : 0;
        const descendingBonus = m.velocity.y < -8 ? 360 : 0;
        const score = zoneUrgency + katyushaBonus + descendingBonus - dist * 0.45 + (roll() - 0.5) * 90;
        if (score > bestScore) {
          bestScore = score;
          target = m;
        }
      }
      b.lockedTargetId = target ? target.id : null;
    }

    if (!target) {
      b.cramBurstTimer = 0;
      b.cramFireAcc = 0;
      b.cramBarrelSpin = Math.max(0, b.cramBarrelSpin - dt * 20);
      // Park gun smoothly near ready search elevation (~20°)
      const pitchDelta = 0.34 - b.turretPitch;
      const maxParkStep = CRAM_SLEW_RATE_RAD * 0.35 * dt;
      if (Math.abs(pitchDelta) <= maxParkStep) b.turretPitch = 0.34;
      else b.turretPitch += Math.sign(pitchDelta) * maxParkStep;
      continue;
    }

    const lead = solveCramLeadPoint(muzzleOrigin, target.position, target.velocity);
    const desiredYaw = Math.atan2(lead.aimDir.x, lead.aimDir.z);
    const desiredPitch = Math.asin(Math.max(-0.18, Math.min(1.42, lead.aimDir.y)));

    const maxSlew = CRAM_SLEW_RATE_RAD * dt;
    const yawDiff = wrapAngleDelta(desiredYaw - b.turretYaw);
    if (Math.abs(yawDiff) <= maxSlew) {
      b.turretYaw = desiredYaw;
    } else {
      b.turretYaw += Math.sign(yawDiff) * maxSlew;
    }

    const pitchDiff = desiredPitch - b.turretPitch;
    if (Math.abs(pitchDiff) <= maxSlew) {
      b.turretPitch = desiredPitch;
    } else {
      b.turretPitch += Math.sign(pitchDiff) * maxSlew;
    }

    const remainingErr = Math.hypot(
      wrapAngleDelta(desiredYaw - b.turretYaw),
      desiredPitch - b.turretPitch
    );

    if (b.cramBurstPause > 0) {
      b.cramBurstPause = Math.max(0, b.cramBurstPause - dt);
    }

    if (b.cramBurstTimer <= 0 && b.cramBurstPause <= 0 && remainingErr < 0.145) {
      const burstDur = 0.45 + roll() * 0.46;
      b.cramBurstTimer = burstDur;
      b.cramBurstPause = 0.2 + roll() * 0.28;
      burstTriggeredBatteries.push({
        batteryId: b.id,
        position: { ...muzzleOrigin },
        duration: burstDur,
      });
    }

    if (b.cramBurstTimer > 0 && remainingErr < 0.26) {
      b.cramBurstTimer = Math.max(0, b.cramBurstTimer - dt);
      b.cramBarrelSpin = Math.min(46, b.cramBarrelSpin + dt * 190);
      b.cramFireAcc += CRAM_FIRE_RATE_HZ * dt;

      const cosP = Math.cos(b.turretPitch);
      const gunDir: Vec3 = {
        x: Math.sin(b.turretYaw) * cosP,
        y: Math.sin(b.turretPitch),
        z: Math.cos(b.turretYaw) * cosP,
      };
      const rightDir = vecNormalize(vecCross(gunDir, { x: 0, y: 1, z: 0 }));
      const upDir = vecNormalize(vecCross(rightDir, gunDir));

      const gunTip: Vec3 = {
        x: muzzleOrigin.x + gunDir.x * 2.15,
        y: muzzleOrigin.y + gunDir.y * 2.15,
        z: muzzleOrigin.z + gunDir.z * 2.15,
      };

      let flashedThisTick = false;
      while (b.cramFireAcc >= 1.0 && b.ammo > 0) {
        b.cramFireAcc -= 1.0;
        b.ammo = Math.max(0, b.ammo - 1);
        if (b.ammo === 0 && b.reloadTimer <= 0) {
          b.reloadTimer = 14.0;
        }

        // Real M61A1 dispersion + barrel vibration + ballistic round speed variance
        const spreadYaw = (roll() - 0.5 + (roll() - 0.5)) * 0.011;
        const spreadPitch = (roll() - 0.5 + (roll() - 0.5)) * 0.011;
        const roundDir = vecNormalize({
          x: gunDir.x + rightDir.x * spreadYaw + upDir.x * spreadPitch,
          y: gunDir.y + rightDir.y * spreadYaw + upDir.y * spreadPitch,
          z: gunDir.z + rightDir.z * spreadYaw + upDir.z * spreadPitch,
        });
        const roundSpeed = CRAM_MUZZLE_SPEED * (0.955 + roll() * 0.09);

        const baseLife = Math.max(
          CRAM_MAX_PROJECTILE_LIFE * 0.88,
          Math.min(1.62, (b.radarRange * 1.44) / CRAM_MUZZLE_SPEED)
        );
        projectiles.push({
          id: createId(),
          batteryId: b.id,
          position: { ...gunTip },
          prevPosition: { ...gunTip },
          velocity: {
            x: roundDir.x * roundSpeed,
            y: roundDir.y * roundSpeed,
            z: roundDir.z * roundSpeed,
          },
          age: 0,
          maxLife: baseLife * (0.86 + roll() * 0.28),
          alive: true,
          targetId: target.id,
        });

        if (!flashedThisTick) {
          flashedThisTick = true;
          muzzleFlashes.push({
            position: { ...gunTip },
            dir: { ...gunDir },
            batteryId: b.id,
          });
        }
      }
    } else {
      b.cramFireAcc = 0;
      b.cramBarrelSpin = Math.max(0, b.cramBarrelSpin - dt * 20);
    }
  }

  return { events, muzzleFlashes, burstTriggeredBatteries };
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): { distSq: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  if (abLenSq < 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return { distSq: dx * dx + dy * dy + dz * dz, t: 0 };
  }
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return { distSq: dx * dx + dy * dy + dz * dz, t };
}

/**
 * Advances live 20mm C-RAM projectiles with gravity, quadratic air drag, wind,
 * swept hit collision against active threats (with kinetic trajectory deflection & varied damage),
 * and M940 self-destruct airbursts at maximum range.
 */
export function stepCramProjectiles(
  projectiles: CramProjectile[],
  missiles: BallisticMissile[],
  dt: number,
  wind: Vec3,
  heightLookup: (x: number, z: number) => number = getTerrainHeight,
  roll: () => number = Math.random
): SimEvent[] {
  const events: SimEvent[] = [];

  for (const p of projectiles) {
    if (!p.alive) continue;

    p.age += dt;
    p.prevPosition.x = p.position.x;
    p.prevPosition.y = p.position.y;
    p.prevPosition.z = p.position.z;

    const rvx = p.velocity.x - wind.x;
    const rvy = p.velocity.y - wind.y;
    const rvz = p.velocity.z - wind.z;
    const rSpd = Math.hypot(rvx, rvy, rvz);
    const airDensity = Math.exp(-Math.max(0, p.position.y) / BALLISTIC_AIR_SCALE_HEIGHT);
    const drag = 0.00018 * airDensity * rSpd;

    p.velocity.x -= rvx * drag * dt;
    p.velocity.y -= (SIM_GRAVITY + rvy * drag) * dt;
    p.velocity.z -= rvz * drag * dt;

    p.position.x += p.velocity.x * dt;
    p.position.y += p.velocity.y * dt;
    p.position.z += p.velocity.z * dt;

    // Swept segment-vs-threat impact check
    let hitTarget: BallisticMissile | null = null;
    let hitT = 1;
    let bestHitDistSq = Infinity;
    for (const m of missiles) {
      if (!m.alive) continue;
      const hitRadius = m.missileKind === 'katyusha' ? 8.2 : 9.4;
      const { distSq, t } = pointToSegmentDistSq(
        m.position.x,
        m.position.y,
        m.position.z,
        p.prevPosition.x,
        p.prevPosition.y,
        p.prevPosition.z,
        p.position.x,
        p.position.y,
        p.position.z
      );
      if (distSq <= hitRadius * hitRadius && distSq < bestHitDistSq) {
        bestHitDistSq = distSq;
        hitTarget = m;
        hitT = t;
      }
    }

    if (hitTarget) {
      p.alive = false;
      const hitPos: Vec3 = {
        x: p.prevPosition.x + (p.position.x - p.prevPosition.x) * hitT,
        y: p.prevPosition.y + (p.position.y - p.prevPosition.y) * hitT,
        z: p.prevPosition.z + (p.position.z - p.prevPosition.z) * hitT,
      };
      const defaultHp = hitTarget.missileKind === 'katyusha' ? 2 : 5;
      const currentHp = hitTarget.hitPoints ?? defaultHp;
      const directCoreHit = bestHitDistSq <= 9.5;
      const dmg = directCoreHit ? 2 : 1;
      const nextHp = currentHp - dmg;
      hitTarget.hitPoints = nextHp;

      // Kinetic momentum transfer & aerodynamic destabilization on surviving hit
      const pDir = vecNormalize(p.velocity);
      const kick = 2.4 + roll() * 3.8;
      hitTarget.velocity.x += pDir.x * kick + (roll() - 0.5) * 2.2;
      hitTarget.velocity.y += pDir.y * kick + (roll() - 0.5) * 1.4;
      hitTarget.velocity.z += pDir.z * kick + (roll() - 0.5) * 2.2;

      if (nextHp <= 0) {
        hitTarget.alive = false;
        hitTarget.intercepted = true;
        events.push({
          type: 'air_intercept',
          position: { ...hitTarget.position },
          velocity: { ...p.velocity },
          targetId: hitTarget.id,
          batteryId: p.batteryId,
          batteryType: 'cram',
        });
      } else {
        events.push({
          type: 'cram_hit',
          position: hitPos,
          velocity: { ...p.velocity },
          targetId: hitTarget.id,
          batteryId: p.batteryId,
          batteryType: 'cram',
        });
      }
      continue;
    }

    // Terrain floor stop
    if (p.position.y <= 420 || heightLookup !== getTerrainHeight) {
      const groundY = Math.max(SEA_LEVEL, heightLookup(p.position.x, p.position.z));
      if (p.position.y <= groundY) {
        p.alive = false;
        continue;
      }
    }

    // M940 self-destruct tracer fuse at max range/time
    if (p.age >= p.maxLife) {
      p.alive = false;
      events.push({
        type: 'cram_airburst',
        position: { ...p.position },
        velocity: { ...p.velocity },
        batteryId: p.batteryId,
        batteryType: 'cram',
      });
    }
  }

  return events;
}

/**
 * Generates preview trajectory points for UI aiming arc from launcher to target.
 */
export function computeTrajectoryPreviewPoints(
  origin: Vec3,
  target: Vec3,
  steps = 44,
  heightLookup: (x: number, z: number) => number = getTerrainHeight,
  launcherType: LauncherKind = 'ballistic'
): Vec3[] {
  const isKatyusha = launcherType === 'katyusha';
  const profile = isKatyusha
    ? computeKatyushaLaunchProfile(origin, target, 0.5, { x: 0, y: 0, z: 0 }, 0)
    : computeBallisticLaunchProfile(origin, target, 0.5, { x: 0, y: 0, z: 0 });
  const sim: BallisticMissile = {
    id: 'preview',
    launcherId: 'preview',
    missileKind: launcherType,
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
    seed: 0.5,
    trailSeed: 0.5,
    assignedInterceptorIds: [],
  };

  const fullPts: Vec3[] = [{ ...origin }];
  for (let i = 0; i < 5400 && sim.alive; i++) {
    const dt = sim.age < sim.boostDuration ? 0.025 : 0.05;
    stepBallisticMissile(sim, dt, { x: 0, y: 0, z: 0 }, heightLookup);
    fullPts.push({ ...sim.position });
  }
  if (fullPts.length <= steps) return fullPts;

  const sampled: Vec3[] = [fullPts[0]];
  for (let k = 1; k < steps - 1; k++) {
    const idx = Math.round((k / (steps - 1)) * (fullPts.length - 1));
    sampled.push(fullPts[idx]);
  }
  sampled.push(fullPts[fullPts.length - 1]);
  return sampled;
}

export function findDefendedZoneForPoint(
  x: number,
  z: number,
  useDefenseEnvelope = false,
  defendedZones: readonly DefendedZone[] = DEFENDED_ZONES
): DefendedZone | null {
  let best: DefendedZone | null = null;
  let bestDist = Infinity;
  for (const zone of defendedZones) {
    const limit = useDefenseEnvelope ? zone.defenseRadius : zone.radius + 45;
    const d = Math.hypot(x - zone.x, z - zone.z);
    if (d <= limit && d < bestDist) {
      bestDist = d;
      best = zone;
    }
  }
  return best;
}

export interface CityDefenseSummary {
  coveredZonesCount: number;
  totalZonesCount: number;
  cityIntegrityPct: number;
  threatenedZoneNameAr: string | null;
  threatenedZoneNameEn: string | null;
}

export function computeCityDefenseIntegration(
  batteries: readonly IronDomeBattery[],
  missiles: readonly BallisticMissile[],
  zoneIntegrity: Readonly<Record<string, number>>,
  defendedZones: readonly DefendedZone[] = DEFENDED_ZONES
): CityDefenseSummary {
  let coveredZonesCount = 0;
  let integritySum = 0;
  for (const zone of defendedZones) {
    integritySum += Math.max(0, Math.min(100, zoneIntegrity[zone.id] ?? 100));
    const covered = batteries.some(
      (b) =>
        !b.destroyed &&
        (b.hp === undefined || b.hp > 0) &&
        Math.hypot(b.position.x - zone.x, b.position.z - zone.z) <= b.radarRange * 0.96
    );
    if (covered) coveredZonesCount += 1;
  }

  let threatenedZoneNameAr: string | null = null;
  let threatenedZoneNameEn: string | null = null;
  let closestThreatDist = Infinity;
  for (const m of missiles) {
    if (!m.alive) continue;
    const zMatch = findDefendedZoneForPoint(m.target.x, m.target.z, true, defendedZones);
    if (zMatch) {
      const d = Math.hypot(m.position.x - zMatch.x, m.position.z - zMatch.z);
      if (d < closestThreatDist) {
        closestThreatDist = d;
        threatenedZoneNameAr = zMatch.nameAr;
        threatenedZoneNameEn = zMatch.nameEn ?? zMatch.nameAr;
      }
    }
  }

  return {
    coveredZonesCount,
    totalZonesCount: defendedZones.length,
    cityIntegrityPct: Math.round(integritySum / Math.max(1, defendedZones.length)),
    threatenedZoneNameAr,
    threatenedZoneNameEn,
  };
}

/**
 * Computes inter-rocket firing interval (seconds) for Katyusha MLRS salvoes.
 * When stagger <= 0.01s ("simultaneous"), fires an authentic rapid ripple (~0.16–0.28s).
 * Otherwise honors the user-selected stagger interval with subtle realistic jitter (±6%).
 */
export function computeKatyushaSalvoInterval(
  salvoStaggerSeconds: number,
  randVal = 0.5
): number {
  const clampedRand = Math.max(0, Math.min(1, randVal));
  if (salvoStaggerSeconds <= 0.01) {
    return 0.16 + clampedRand * 0.12;
  }
  return Math.max(0.08, salvoStaggerSeconds * (0.94 + clampedRand * 0.12));
}

/**
 * In-place compaction preserving live element order with zero array allocation.
 */
export function compactAliveInPlace<T extends { alive: boolean }>(arr: T[]): void {
  let writeIdx = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (item.alive) {
      if (writeIdx !== i) {
        arr[writeIdx] = item;
      }
      writeIdx += 1;
    }
  }
  arr.length = writeIdx;
}


