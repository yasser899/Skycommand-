export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type SoundPoolKey =
  | 'launch_ballistic'
  | 'launch_ignition'
  | 'launch_interceptor'
  | 'stage_sep_mech'
  | 'stage_sep_vent'
  | 'stage_sep_ignite'
  | 'air_whoosh'
  | 'explosion_air'
  | 'explosion_ground'
  | 'explosion_water'
  | 'explosion_debris'
  | 'explosion_sub';

/**
 * Calibrated acoustic speed in world units/sec (~1.2m/unit real tactical range).
 * Produces crisp natural arrival lag across the 64km theatre without losing distant events.
 */
export const SIMULATION_SOUND_SPEED = 420;
export const ZERO_DELAY_RADIUS = 32;
export const MAX_ACOUSTIC_DELAY_SEC = 5.5;
export const MAX_CONCURRENT_VOICES = 24;
export const MAX_AUDIBLE_DISTANCE = 38000;

/**
 * Attenuates overlapping concurrent explosion gains proportionally so salvo warhead blasts
 * remain punchy without saturating the summing bus or pumping the compressor.
 */
export function computeExplosionCrowdingScale(activeExplosionVoices: number): number {
  const n = Math.max(0, activeExplosionVoices);
  return Number((1 / Math.sqrt(1 + n * 0.6)).toFixed(4));
}

/**
 * Drops redundant low-end sub-thump & scatter layers once multiple simultaneous blasts are already
 * driving the explosion mix bus, preventing low-frequency intermodulation crackle.
 */
export function shouldDropSecondaryExplosionLayer(activeExplosionVoices: number): boolean {
  return activeExplosionVoices >= 3;
}

export function distance3D(a: Vec3Like, b: Vec3Like): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Physical speed-of-sound propagation delay (arrival lag ONLY — never alters playback speed).
 */
export function computeSpeedOfSoundDelay(distance: number): number {
  if (!Number.isFinite(distance) || distance <= ZERO_DELAY_RADIUS) return 0;
  const raw = (distance - ZERO_DELAY_RADIUS) / SIMULATION_SOUND_SPEED;
  return Math.min(MAX_ACOUSTIC_DELAY_SEC, Math.max(0, raw));
}

/**
 * Radial acoustic Doppler pitch factor caused solely by physical relative velocity along the
 * source-to-listener line of sight (applied strictly to fast moving aerodynamic passby sources).
 */
export function computeDopplerRate(
  sourcePos: Vec3Like,
  sourceVel: Vec3Like | undefined,
  listenerPos: Vec3Like,
  maxShift = 0.085
): number {
  if (!sourceVel) return 1;
  const dx = sourcePos.x - listenerPos.x;
  const dy = sourcePos.y - listenerPos.y;
  const dz = sourcePos.z - listenerPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-3) return 1;

  // Positive vRadial means source is receding from listener -> lower pitch; negative -> approaching -> higher pitch
  const vRadial = (dx * sourceVel.x + dy * sourceVel.y + dz * sourceVel.z) / dist;
  const rawRate = SIMULATION_SOUND_SPEED / Math.max(80, SIMULATION_SOUND_SPEED + vRadial * 0.28);
  return Math.max(1 - maxShift, Math.min(1 + maxShift, rawRate));
}

/**
 * Air absorption lowpass cutoff frequency vs propagation distance.
 * Near sources retain crisp high-frequency transient detail; far blasts settle warmly around ~920 Hz
 * instead of collapsing into mud.
 */
export function computeAirAbsorptionCutoffHz(distance: number): number {
  const d = Math.max(0, distance);
  if (d <= 180) return 18500;
  const t = Math.min(1, (d - 180) / 5600);
  // Smooth curve from 18.5 kHz down to ~920 Hz
  return 18500 * Math.pow(920 / 18500, Math.pow(t, 0.72));
}

/**
 * Balanced perceptual distance attenuation curve:
 * - Protects ears against harsh point-blank spikes (< 90m)
 * - Decays smoothly through mid/far ranges without vanishing prematurely across the 44km island
 * - Cosine fades cleanly to 0 at maxDist
 */
export function computeDistanceEnvelope(distance: number, maxDist = MAX_AUDIBLE_DISTANCE): number {
  if (!Number.isFinite(distance) || distance < 0) return 1;
  if (distance >= maxDist) return 0;

  // Smooth near-field protection (< 85m ramps cleanly between 0.84 and 1.0)
  let baseAtten: number;
  if (distance <= 85) {
    baseAtten = 0.84 + 0.16 * (distance / 85);
  } else if (distance <= 150) {
    baseAtten = 1.0;
  } else {
    // Gentle atmospheric inverse-power rolloff: calibrated cleanly across 88km theatre
    const eff = distance - 150;
    baseAtten = 1 / (1 + Math.pow(eff / 2150, 0.68));
  }

  const tailStart = maxDist * 0.68;
  if (distance <= tailStart) return baseAtten;
  const u = (distance - tailStart) / (maxDist - tailStart);
  const tailFade = 0.5 * (1 + Math.cos(Math.PI * u));
  return baseAtten * tailFade;
}

/**
 * Evaluates aerodynamic air-whoosh intensity & tonal filter when a fast projectile passes
 * within close/mid tactical distance of the camera.
 */
export function computeFlybyWhooshParams(
  sourcePos: Vec3Like,
  sourceVel: Vec3Like,
  listenerPos: Vec3Like,
  maxRange = 460
): { intensity: number; cutoffHz: number; closeFactor: number } {
  const dist = distance3D(sourcePos, listenerPos);
  const speed = Math.hypot(sourceVel.x, sourceVel.y, sourceVel.z);
  if (dist > maxRange || speed < 50) {
    return { intensity: 0, cutoffHz: 600, closeFactor: 0 };
  }
  const distFactor = Math.pow(1 - dist / maxRange, 1.45);
  const speedFactor = Math.min(1.25, Math.max(0.15, (speed - 50) / 210));
  const intensity = Math.min(1, distFactor * speedFactor);
  const closeFactor = Math.max(0, 1 - dist / 180);
  const cutoffHz = 680 + closeFactor * 2600 + Math.min(800, speed * 2.2);
  return {
    intensity: Number(intensity.toFixed(4)),
    cutoffHz: Math.round(cutoffHz),
    closeFactor: Number(closeFactor.toFixed(4)),
  };
}

/**
 * Computes subtle early ground-reflection slap delay & attenuation for low-altitude
 * launches and surface detonations; fades out high in open sky.
 */
export function computeEarlyReflection(
  sourcePos: Vec3Like,
  terrainY: number,
  distance: number,
  terrainRuggedness: number
): { delaySec: number; gain: number } {
  const agl = Math.max(0, sourcePos.y - Math.max(0, terrainY));
  if (agl > 550 || distance < 65) {
    return { delaySec: 0, gain: 0 };
  }
  const altFade = 1 - Math.min(1, agl / 550);
  const distScale = Math.min(1, Math.max(0, (distance - 65) / 600));
  const rugged = Math.min(1, Math.max(0, terrainRuggedness));
  const delaySec = 0.018 + agl * 0.000045 + rugged * 0.016;
  const gain = (0.07 + rugged * 0.11) * altFade * distScale;
  return {
    delaySec: Number(delaySec.toFixed(4)),
    gain: Number(gain.toFixed(4)),
  };
}

/**
 * Computes outdoor environmental reverb send ratios based on distance, altitude, and surrounding terrain.
 * Returns { dryGain, openReverbSend, ridgeReverbSend }.
 */
export function computeEnvironmentReverbMix(
  sourcePos: Vec3Like,
  distance: number,
  terrainRuggedness: number,
  isGroundLevel: boolean
): { dryGain: number; openReverbSend: number; ridgeReverbSend: number } {
  const dNorm = Math.min(1, Math.max(0, (distance - 110) / 3000));
  const rugged = Math.min(1, Math.max(0, terrainRuggedness));

  // Altitude reduces ground/mountain bounce when intercept occurs high in thin sky
  const altAboveSea = Math.max(0, sourcePos.y);
  const skyFactor = Math.min(1, altAboveSea / 950);

  // Near events stay punchy and focused; distant blasts spread smoothly into outdoor atmosphere
  const dryGain = 1.0 - dNorm * 0.22;
  const openReverbSend = (0.14 + dNorm * 0.34) * (1 - skyFactor * 0.5);
  const baseRidge = isGroundLevel ? 0.26 : 0.12;
  const ridgeReverbSend =
    (baseRidge + rugged * 0.36) * (1 - skyFactor * 0.8) * (0.42 + dNorm * 0.58);

  return {
    dryGain: Number(dryGain.toFixed(4)),
    openReverbSend: Number(openReverbSend.toFixed(4)),
    ridgeReverbSend: Number(ridgeReverbSend.toFixed(4)),
  };
}

/**
 * Estimates terrain ruggedness [0..1] around a world XZ point by sampling surrounding elevations.
 * Mountains & ridges produce higher ruggedness -> richer valley/ridge reflections; flat sea -> 0.
 */
export function sampleTerrainRuggedness(
  x: number,
  z: number,
  getTerrainHeight: (px: number, pz: number) => number
): number {
  const center = Math.max(0, getTerrainHeight(x, z));
  const r = 180;
  const h1 = Math.max(0, getTerrainHeight(x + r, z));
  const h2 = Math.max(0, getTerrainHeight(x - r, z));
  const h3 = Math.max(0, getTerrainHeight(x, z + r));
  const h4 = Math.max(0, getTerrainHeight(x, z - r));
  const maxH = Math.max(center, h1, h2, h3, h4);
  const minH = Math.min(center, h1, h2, h3, h4);
  const relief = maxH - minH;
  const elevFactor = Math.min(1, maxH / 260);
  const slopeFactor = Math.min(1, relief / 110);
  return Math.min(1, elevFactor * 0.45 + slopeFactor * 0.55);
}

/**
 * Anti-repetition index picker: guarantees recent clips aren't repeated back-to-back
 * while supporting natural weighted randomness across multiple variations.
 */
export class AntiRepeatPicker {
  private history = new Map<SoundPoolKey, number[]>();

  public pick(pool: SoundPoolKey, count: number, rand: () => number = Math.random): number {
    if (count <= 1) return 0;
    const recent = this.history.get(pool) ?? [];
    const memoryLen = Math.min(count - 1, count >= 4 ? 2 : 1);

    const candidates: number[] = [];
    for (let i = 0; i < count; i++) {
      if (!recent.includes(i)) {
        candidates.push(i);
      }
    }
    const poolChoices = candidates.length > 0 ? candidates : Array.from({ length: count }, (_, i) => i);
    const chosen = poolChoices[Math.min(poolChoices.length - 1, Math.floor(rand() * poolChoices.length))];

    const nextHistory = [chosen, ...recent].slice(0, memoryLen);
    this.history.set(pool, nextHistory);
    return chosen;
  }

  public reset(): void {
    this.history.clear();
  }
}

export interface AirflowVoiceProfile {
  playbackRate: number;
  roarCutoffHz: number;
  shearCutoffHz: number;
  roarQ: number;
  shearQ: number;
  lfoRateA: number;
  lfoRateB: number;
  lfoDepth: number;
  noiseStartOffset: number;
}

export interface ContinuousAirflowState {
  targetGain: number;
  roarFreqHz: number;
  shearFreqHz: number;
  playbackRate: number;
  reverbSend: number;
}

/**
 * Generates a unique, non-repeating aerodynamic voice timbre per projectile (`trackId` + flight `seed`)
 * so no two descending missiles share identical resonance frequencies, wind cadence, or flutter.
 */
export function deriveAirflowVoiceProfile(trackId: string, seed = 0.5): AirflowVoiceProfile {
  let h = (Math.floor(seed * 2147483647) ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < trackId.length; i++) {
    h ^= trackId.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const nextRand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    playbackRate: 0.78 + nextRand() * 0.48,
    roarCutoffHz: 250 + nextRand() * 390,
    shearCutoffHz: 1180 + nextRand() * 1820,
    roarQ: 0.78 + nextRand() * 0.85,
    shearQ: 1.05 + nextRand() * 1.25,
    lfoRateA: 0.52 + nextRand() * 1.45,
    lfoRateB: 2.35 + nextRand() * 3.1,
    lfoDepth: 0.18 + nextRand() * 0.24,
    noiseStartOffset: nextRand() * 6.8,
  };
}

/**
 * Evaluates continuous, gapless aerodynamic/re-entry airflow modulation parameters for any
 * moving missile or interceptor. Quiet in exo-space vacuum, smoothly surges during atmospheric
 * re-entry, high-speed dives, or close camera flybys.
 */
export function computeContinuousAirflowState(params: {
  sourcePos: Vec3Like;
  sourceVel: Vec3Like;
  listenerPos: Vec3Like;
  agl: number;
  reentryHeat: number;
  denseAtmo: number;
  isInterceptor: boolean;
  profile: AirflowVoiceProfile;
}): ContinuousAirflowState {
  const {
    sourcePos,
    sourceVel,
    listenerPos,
    agl,
    reentryHeat,
    denseAtmo,
    isInterceptor,
    profile,
  } = params;

  const dist = distance3D(sourcePos, listenerPos);
  const speed = Math.hypot(sourceVel.x, sourceVel.y, sourceVel.z);
  const distEnv = computeDistanceEnvelope(dist, isInterceptor ? 1150 : 2800);

  if (distEnv <= 0.005 || speed < 24 || agl > 2400) {
    return {
      targetGain: 0,
      roarFreqHz: profile.roarCutoffHz,
      shearFreqHz: profile.shearCutoffHz,
      playbackRate: profile.playbackRate,
      reverbSend: 0,
    };
  }

  // Descent / dive aerodynamic coupling (strongest when plunging back into thick air)
  const downVel = Math.max(0, -sourceVel.y);
  const descentRatio = Math.min(1, downVel / Math.max(1, speed));
  const atmoClamped = Math.max(0, Math.min(1, denseAtmo));
  const heatClamped = Math.max(0, Math.min(1, reentryHeat));

  // Vacuum guard: zero sound in black space when neither thick air nor re-entry ionization exists
  const airPresence = Math.max(atmoClamped, heatClamped * 0.92);
  if (airPresence <= 0.025) {
    return {
      targetGain: 0,
      roarFreqHz: profile.roarCutoffHz,
      shearFreqHz: profile.shearCutoffHz,
      playbackRate: profile.playbackRate,
      reverbSend: 0,
    };
  }

  const speedFactor = Math.min(1.25, Math.max(0, (speed - 28) / 280));
  const closePass = Math.pow(Math.max(0, 1 - dist / (isInterceptor ? 520 : 880)), 1.35);

  let energy = 0;
  if (isInterceptor) {
    energy = closePass * speedFactor * airPresence * 0.72;
  } else {
    const reentryDrive = Math.min(1, heatClamped * 0.95 + descentRatio * atmoClamped * 0.78);
    const flybyDrive = closePass * speedFactor * atmoClamped * 0.65;
    energy = Math.max(reentryDrive * (0.45 + 0.55 * closePass), flybyDrive);
  }

  const targetGain = Math.min(0.62, energy * distEnv * (isInterceptor ? 0.56 : 0.74));
  const doppler = computeDopplerRate(sourcePos, sourceVel, listenerPos, 0.09);

  const velocityPitch = 0.85 + Math.min(0.45, speed / 520) + heatClamped * 0.18;
  const roarFreqHz = Math.max(
    180,
    Math.min(1250, profile.roarCutoffHz * (0.85 + speedFactor * 0.45 + heatClamped * 0.25))
  );
  const shearFreqHz = Math.max(
    800,
    Math.min(4800, profile.shearCutoffHz * (0.82 + speedFactor * 0.5 + heatClamped * 0.35))
  );

  return {
    targetGain: Number(targetGain.toFixed(5)),
    roarFreqHz: Math.round(roarFreqHz),
    shearFreqHz: Math.round(shearFreqHz),
    playbackRate: Math.max(0.65, Math.min(1.55, profile.playbackRate * velocityPitch * doppler)),
    reverbSend: Math.min(0.32, targetGain * 0.45),
  };
}

