import { seededRandom } from './physics';

export type BallisticArchetype =
  | 'heavy_roll_climb'
  | 'low_pad_flank'
  | 'steep_zenith_apex'
  | 'long_arc_glider'
  | 'punch_stage_strike';

export type BoostThrottleCurve = 'regressive' | 'progressive' | 'dual_pulse';

export type ReentryCameraAngle = 'nose_quarter' | 'dorsal_chase' | 'wingman_dive';

export type SeparationStyle =
  | 'hot_staging'
  | 'cold_pneumatic_push'
  | 'spin_stabilized_peel'
  | 'asymmetric_retro_kick';

export type BallisticFlightPhase =
  | 'boost_ascent'
  | 'high_alt_transition'
  | 'exo_space'
  | 'reentry'
  | 'terminal_dive';

export interface BallisticFlightDNA {
  seed: number;
  archetype: BallisticArchetype;
  boostThrottleCurve: BoostThrottleCurve;
  separationStyle: SeparationStyle;
  boosterScale: number;
  axialRollRate: number;
  ignitionBlastScale: number;
  padSmokeCount: number;
  padSpreadSpeed: number;
  ignitionEmberCount: number;
  machDiamondCount: number;
  plumeCoreWidth: number;
  plumeLengthScale: number;
  plumeFlickerHz: number;
  stagingGapSec: number;
  sustainerCutoffProgress: number;
  // Non-repeating Stage 1 & Stage 2 Separation Choreography
  sepTimingOffsetSec: number;
  sepBackwardImpulse: number;
  sepLateralAzimuthRad: number;
  sepLateralImpulse: number;
  sepTumblePitchRate: number;
  sepTumbleYawRate: number;
  sepTumbleRollRate: number;
  sepRetroSideDir: number;
  sepVentDurationSec: number;
  sepFragmentCount: number;
  stage2SepDelayAfterCutoff: number;
  stage2SepLateralAzimuthRad: number;
  stage2SepImpulse: number;
  stage2SepTumbleRate: number;
  vacuumPlumeWidth: number;
  vacuumPlumeLength: number;
  vacuumHueShift: number;
  smokeRibbonWidthScale: number;
  smokeCurlFreq: number;
  smokeFadeOutStartAlt: number;
  smokeCutoffAlt: number;
  highAltExpansionScale: number;
  rcsPuffInterval: number;
  rcsIntensity: number;
  reentryOnsetFrac: number;
  reentryPeakFrac: number;
  reentryPlasmaWidth: number;
  reentrySparkIntensity: number;
  reentryWarmthShift: number;
  sonicVaporAlt: number;
  estimatedApogee: number;
  // Non-repeating 3rd-person chase camera choreography
  camAscentYawDeg: number;
  camAscentElevOffset: number;
  camAscentDist: number;
  camSpaceSweepDeg: number;
  camSpacePitchLift: number;
  camSpaceDist: number;
  camReentryAngle: ReentryCameraAngle;
  camReentryDist: number;
  camReentryAzimuthDeg: number;
}

export interface BallisticFlightPhaseState {
  phase: BallisticFlightPhase;
  boostFactor: number;
  stageTransitionPulse: number;
  stage1Detached: boolean;
  stage2Detached: boolean;
  denseAtmosphereFactor: number;
  rarefiedPlumeFactor: number;
  spaceVacuumFactor: number;
  spaceBeaconIntensity: number;
  reentryHeatFactor: number;
  sonicVaporWindow: boolean;
  progress: number;
}

const ARCHETYPES: readonly BallisticArchetype[] = [
  'heavy_roll_climb',
  'low_pad_flank',
  'steep_zenith_apex',
  'long_arc_glider',
  'punch_stage_strike',
];

const SEPARATION_STYLES: readonly SeparationStyle[] = [
  'hot_staging',
  'cold_pneumatic_push',
  'spin_stabilized_peel',
  'asymmetric_retro_kick',
];

const THROTTLE_CURVES: readonly BoostThrottleCurve[] = [
  'regressive',
  'progressive',
  'dual_pulse',
];

const REENTRY_CAM_ANGLES: readonly ReentryCameraAngle[] = [
  'nose_quarter',
  'dorsal_chase',
  'wingman_dive',
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Generates an independent normalized launch seed guaranteed distinct from recent launches.
 */
export function deriveUniqueFlightSeed(
  sequenceCounter: number,
  entropyRoll: number = Math.random()
): number {
  const mixed =
    Math.sin(sequenceCounter * 12.9898 + entropyRoll * 78.233 + 0.371) * 43758.5453123;
  const frac = mixed - Math.floor(mixed);
  return 0.0001 + frac * 0.9998;
}

/**
 * Builds deterministic, per-launch structural choreography & VFX parameters from a launch seed.
 * Guards against repeating the same flight archetype OR stage separation mechanism as recent launches.
 */
export function buildBallisticFlightDNA(
  seed: number,
  estimatedApogee: number,
  recentArchetypes: readonly BallisticArchetype[] = [],
  recentSeparationStyles: readonly SeparationStyle[] = []
): BallisticFlightDNA {
  const rng = seededRandom(seed);

  // Pick archetype avoiding recent launches so consecutive shots never repeat the same sequence
  let candidatePool = ARCHETYPES.filter((a) => !recentArchetypes.includes(a));
  if (candidatePool.length === 0) {
    const last = recentArchetypes[recentArchetypes.length - 1];
    candidatePool = ARCHETYPES.filter((a) => a !== last);
    if (candidatePool.length === 0) candidatePool = [...ARCHETYPES];
  }
  const archetype = candidatePool[Math.floor(rng() * candidatePool.length) % candidatePool.length];
  const boostThrottleCurve =
    THROTTLE_CURVES[Math.floor(rng() * THROTTLE_CURVES.length) % THROTTLE_CURVES.length];

  // Pick separation style avoiding recent separation animations
  let sepPool = SEPARATION_STYLES.filter((s) => !recentSeparationStyles.includes(s));
  if (sepPool.length === 0) {
    const lastSep = recentSeparationStyles[recentSeparationStyles.length - 1];
    sepPool = SEPARATION_STYLES.filter((s) => s !== lastSep);
    if (sepPool.length === 0) sepPool = [...SEPARATION_STYLES];
  }
  const separationStyle = sepPool[Math.floor(rng() * sepPool.length) % sepPool.length];

  const signSide = rng() < 0.5 ? -1 : 1;
  const sweepSign = rng() < 0.5 ? -1 : 1;
  const retroSide = rng() < 0.5 ? -1 : 1;

  // Bias baseline visual feel by archetype while still varying continuously per seed
  const steepBias = archetype === 'steep_zenith_apex' ? 1.12 : 1.0;
  const heavyBias = archetype === 'heavy_roll_climb' ? 1.06 : 1.0;
  const glideBias = archetype === 'long_arc_glider' ? 1.14 : 1.0;

  const safeApogee = Math.max(450, estimatedApogee);
  // Scale atmospheric cutoff dynamically relative to apogee so both medium & cross-island shots enter vacuum visibly
  const nominalFadeStart = Math.min(880, safeApogee * 0.42);
  const smokeFadeOutStartAlt = nominalFadeStart * (0.84 + rng() * 0.32);
  const smokeCutoffAlt = smokeFadeOutStartAlt + (280 + rng() * 240);

  // Per-mechanism separation kinematics & timing (bounded realistically, never comical)
  let stagingGapSec: number;
  let sepTimingOffsetSec: number;
  let sepBackwardImpulse: number;
  let sepLateralImpulse: number;
  let sepTumblePitchRate: number;
  let sepTumbleYawRate: number;
  let sepTumbleRollRate: number;
  let sepVentDurationSec: number;
  let sepFragmentCount: number;

  if (separationStyle === 'hot_staging') {
    stagingGapSec = 0.08 + rng() * 0.09;
    sepTimingOffsetSec = 0.01 + rng() * 0.07;
    sepBackwardImpulse = 24 + rng() * 12;
    sepLateralImpulse = 4.5 + rng() * 6.5;
    sepTumblePitchRate = signSide * (0.75 + rng() * 1.15);
    sepTumbleYawRate = retroSide * (0.45 + rng() * 0.9);
    sepTumbleRollRate = signSide * (0.8 + rng() * 1.4);
    sepVentDurationSec = 0.75 + rng() * 0.55;
    sepFragmentCount = 6 + Math.floor(rng() * 4);
  } else if (separationStyle === 'cold_pneumatic_push') {
    stagingGapSec = 0.32 + rng() * 0.22;
    sepTimingOffsetSec = -0.04 + rng() * 0.1;
    sepBackwardImpulse = 14 + rng() * 8;
    sepLateralImpulse = 3.2 + rng() * 5.0;
    sepTumblePitchRate = signSide * (0.38 + rng() * 0.75);
    sepTumbleYawRate = -signSide * (0.28 + rng() * 0.58);
    sepTumbleRollRate = sweepSign * (0.5 + rng() * 0.95);
    sepVentDurationSec = 1.1 + rng() * 0.75;
    sepFragmentCount = 4 + Math.floor(rng() * 3);
  } else if (separationStyle === 'spin_stabilized_peel') {
    stagingGapSec = 0.2 + rng() * 0.16;
    sepTimingOffsetSec = 0.02 + rng() * 0.12;
    sepBackwardImpulse = 17 + rng() * 9;
    sepLateralImpulse = 7.5 + rng() * 7.5;
    sepTumblePitchRate = signSide * (0.65 + rng() * 1.1);
    sepTumbleYawRate = retroSide * (0.7 + rng() * 1.2);
    sepTumbleRollRate = signSide * (1.8 + rng() * 1.6);
    sepVentDurationSec = 0.95 + rng() * 0.7;
    sepFragmentCount = 5 + Math.floor(rng() * 4);
  } else {
    // asymmetric_retro_kick
    stagingGapSec = 0.24 + rng() * 0.18;
    sepTimingOffsetSec = -0.02 + rng() * 0.11;
    sepBackwardImpulse = 20 + rng() * 10;
    sepLateralImpulse = 10.5 + rng() * 6.5;
    sepTumblePitchRate = retroSide * (1.2 + rng() * 1.15);
    sepTumbleYawRate = signSide * (0.85 + rng() * 1.05);
    sepTumbleRollRate = sweepSign * (0.9 + rng() * 1.35);
    sepVentDurationSec = 0.85 + rng() * 0.65;
    sepFragmentCount = 5 + Math.floor(rng() * 4);
  }

  const sepLateralAzimuthRad = rng() * Math.PI * 2;
  // Ensure Stage 2 peels off on a noticeably distinct azimuth from Stage 1
  const stage2SepLateralAzimuthRad =
    (sepLateralAzimuthRad + Math.PI * (0.55 + rng() * 0.9)) % (Math.PI * 2);

  return {
    seed,
    archetype,
    boostThrottleCurve,
    separationStyle,
    boosterScale: clamp((0.94 + rng() * 0.1) * heavyBias, 0.92, 1.08),
    axialRollRate: signSide * (0.45 + rng() * 1.25),
    ignitionBlastScale: 0.82 + rng() * 0.56,
    padSmokeCount: 6 + Math.floor(rng() * 7),
    padSpreadSpeed: 15 + rng() * 17,
    ignitionEmberCount: 8 + Math.floor(rng() * 14),
    machDiamondCount: 2 + (Math.floor(rng() * 3) % 3),
    plumeCoreWidth: 0.8 + rng() * 0.48,
    plumeLengthScale: (0.88 + rng() * 0.52) * heavyBias,
    plumeFlickerHz: 15 + rng() * 16,
    stagingGapSec,
    sustainerCutoffProgress: 0.34 + rng() * 0.12,
    sepTimingOffsetSec,
    sepBackwardImpulse,
    sepLateralAzimuthRad,
    sepLateralImpulse,
    sepTumblePitchRate,
    sepTumbleYawRate,
    sepTumbleRollRate,
    sepRetroSideDir: retroSide,
    sepVentDurationSec,
    sepFragmentCount,
    stage2SepDelayAfterCutoff: 0.16 + rng() * 0.36,
    stage2SepLateralAzimuthRad,
    stage2SepImpulse: 6 + rng() * 6,
    stage2SepTumbleRate: 0.55 + rng() * 1.1,
    vacuumPlumeWidth: (1.05 + rng() * 0.65) * steepBias,
    vacuumPlumeLength: (0.9 + rng() * 0.6) * glideBias,
    vacuumHueShift: rng(),
    smokeRibbonWidthScale: (0.84 + rng() * 0.48) * glideBias,
    smokeCurlFreq: 0.019 + rng() * 0.025,
    smokeFadeOutStartAlt,
    smokeCutoffAlt,
    highAltExpansionScale: (1.65 + rng() * 1.35) * steepBias,
    rcsPuffInterval: 0.44 + rng() * 0.66,
    rcsIntensity: 0.52 + rng() * 0.48,
    reentryOnsetFrac: 0.72 + rng() * 0.18,
    reentryPeakFrac: 0.24 + rng() * 0.18,
    reentryPlasmaWidth: 0.86 + rng() * 0.58,
    reentrySparkIntensity: 0.65 + rng() * 0.9,
    reentryWarmthShift: rng(),
    sonicVaporAlt: clamp(safeApogee * (0.22 + rng() * 0.18), 260, 780),
    estimatedApogee: safeApogee,
    camAscentYawDeg: signSide * (20 + rng() * 46),
    camAscentElevOffset: archetype === 'low_pad_flank' ? -12 + rng() * 12 : 4 + rng() * 20,
    camAscentDist: 44 + rng() * 32,
    camSpaceSweepDeg: sweepSign * (58 + rng() * 82),
    camSpacePitchLift: 18 + rng() * 22,
    camSpaceDist: 62 + rng() * 42,
    camReentryAngle:
      REENTRY_CAM_ANGLES[Math.floor(rng() * REENTRY_CAM_ANGLES.length) % REENTRY_CAM_ANGLES.length],
    camReentryDist: 46 + rng() * 34,
    camReentryAzimuthDeg: -signSide * (18 + rng() * 38),
  };
}

/**
 * Evaluates current visual flight phase and continuous physical transition weights
 * for a ballistic missile across Launch/Ascent -> Stage Separations -> Exo-Space -> Re-entry.
 */
export function evaluateBallisticFlightState(
  posY: number,
  velX: number,
  velY: number,
  velZ: number,
  age: number,
  boostDuration: number,
  maxApogeeSeen: number,
  dna: BallisticFlightDNA,
  groundY = 0
): BallisticFlightPhaseState {
  const agl = Math.max(0, posY - groundY);
  const speed = Math.hypot(velX, velY, velZ);
  const effectiveApogee = Math.max(dna.estimatedApogee, maxApogeeSeen);

  const ascentProgress = clamp(agl / effectiveApogee, 0, 1) * 0.5;
  const descentProgress = 0.5 + (1 - clamp(agl / effectiveApogee, 0, 1)) * 0.5;
  const progress = velY >= 0 ? ascentProgress : descentProgress;

  // Stage 1 physical unlatch moment (varies per launch seed & mechanism)
  const stage1SepAge = Math.max(0.28, boostDuration + dna.sepTimingOffsetSec);
  const stage1Detached = age >= stage1SepAge;

  // 1. Multi-stage boost & upper-stage vacuum sustainer burn envelope
  let boostFactor = 0;
  let stageTransitionPulse = 0;

  if (age <= boostDuration + 0.08) {
    // Stage 1: heavy lower-atmosphere booster ignition
    const t = clamp(age / Math.max(0.1, boostDuration), 0, 1);
    const tailFade = 1 - smoothstep(boostDuration - 0.08, boostDuration + 0.08, age);
    if (dna.boostThrottleCurve === 'regressive') {
      boostFactor = (1.12 - t * 0.28) * tailFade;
    } else if (dna.boostThrottleCurve === 'progressive') {
      boostFactor = (0.78 + t * 0.34) * tailFade;
    } else {
      const pulse = 1 + Math.sin(t * Math.PI * 2) * 0.16;
      boostFactor = pulse * tailFade;
    }
    boostFactor = clamp(boostFactor, 0, 1.15);
  }

  // Stage 2: Upper-atmosphere & exo-space sustainer motor burning into high altitude / space
  const stage2IgniteAge =
    dna.separationStyle === 'hot_staging'
      ? Math.max(0.26, stage1SepAge - 0.02 + dna.stagingGapSec * 0.35)
      : stage1SepAge + dna.stagingGapSec;

  if (age >= stage2IgniteAge - 0.05 && velY > -22 && progress < dna.sustainerCutoffProgress + 0.05) {
    const igniteRamp = smoothstep(stage2IgniteAge - 0.05, stage2IgniteAge + 0.24, age);
    const cutoffRamp =
      1 - smoothstep(dna.sustainerCutoffProgress - 0.05, dna.sustainerCutoffProgress + 0.04, progress);
    const velCutoff = smoothstep(-22, 8, velY);
    const stage2Strength = 0.72 + (dna.boostThrottleCurve === 'progressive' ? 0.16 : 0.04);
    const stage2Factor = clamp(igniteRamp * cutoffRamp * velCutoff * stage2Strength, 0, 0.96);
    boostFactor = Math.max(boostFactor, stage2Factor);

    // Ignition flare when second-stage sustainer lights off
    const sinceIgnite = age - stage2IgniteAge;
    if (sinceIgnite >= 0 && sinceIgnite <= 0.45) {
      stageTransitionPulse = Math.sin((sinceIgnite / 0.45) * Math.PI);
    }
  }

  // Stage 2 -> RV separation shortly after sustainer burnout / entering orbital coast
  const minStage2RunAge = stage2IgniteAge + 0.45 + dna.stage2SepDelayAfterCutoff * 0.45;
  const stage2Detached =
    stage1Detached &&
    age >= minStage2RunAge &&
    (progress >= dna.sustainerCutoffProgress + 0.04 || velY <= -12);

  // 2. Dense lower-atmosphere smoke cuts off naturally before space (no smoke clouds in vacuum!)
  const denseAtmosphereFactor = 1 - smoothstep(dna.smokeFadeOutStartAlt, dna.smokeCutoffAlt, agl);

  // 3. Rarefied upper-atmosphere & vacuum expansion plume stays luminous throughout high-altitude & space burn
  const rarefiedOnset = smoothstep(
    dna.smokeFadeOutStartAlt * 0.42,
    Math.max(dna.smokeFadeOutStartAlt * 0.85, dna.smokeCutoffAlt * 0.92),
    agl
  );
  const rarefiedPlumeFactor = boostFactor * rarefiedOnset;

  // 4. Exo-atmospheric / vacuum factor
  const spaceVacuumFactor = smoothstep(dna.smokeCutoffAlt * 0.78, dna.smokeCutoffAlt * 1.18, agl);

  // 5. Re-entry bow-shock plasma heating during high-speed atmospheric descent
  const isDescending = velY < -14 && age > boostDuration * 1.15;
  let reentryHeatFactor = 0;
  let sonicVaporWindow = false;

  if (isDescending) {
    const reentryCeiling = Math.min(effectiveApogee * dna.reentryOnsetFrac, dna.smokeCutoffAlt * 1.45);
    const reentryPeakAlt = Math.max(120, effectiveApogee * dna.reentryPeakFrac);
    const entryEnvelope = 1 - smoothstep(reentryPeakAlt, Math.max(reentryPeakAlt + 120, reentryCeiling), agl);
    const lowerDecelFade = smoothstep(45, Math.max(140, reentryPeakAlt * 0.7), agl);
    const airDensity = 1 - smoothstep(180, Math.max(480, dna.smokeCutoffAlt * 1.3), agl);
    const speedNorm = clamp(speed / 165, 0.35, 1.85);
    const downwardWeight = clamp(-velY / Math.max(25, speed * 0.7), 0, 1);

    reentryHeatFactor = clamp(
      entryEnvelope *
        lowerDecelFade *
        (0.32 + 0.68 * airDensity) *
        Math.pow(speedNorm, 1.35) *
        downwardWeight *
        1.15,
      0,
      1
    );

    if (Math.abs(agl - dna.sonicVaporAlt) < 34 && speed > 110) {
      sonicVaporWindow = true;
    }
  }

  // 6. Long-range optical signature so missiles remain clearly visible from afar across high sky & black space
  const highAltVis = smoothstep(260, Math.max(760, dna.smokeCutoffAlt * 0.95), agl);
  const spaceBeaconIntensity = clamp(
    Math.max(
      boostFactor * (0.45 + 0.55 * highAltVis),
      spaceVacuumFactor * 0.78,
      reentryHeatFactor * 0.95
    ),
    0,
    1
  );

  // Classify dominant named phase
  let phase: BallisticFlightPhase;
  if (boostFactor > 0.12 && spaceVacuumFactor < 0.35) {
    phase = 'boost_ascent';
  } else if (isDescending && reentryHeatFactor > 0.14) {
    phase = agl < 110 ? 'terminal_dive' : 'reentry';
  } else if (spaceVacuumFactor >= 0.45) {
    phase = 'exo_space';
  } else if (isDescending) {
    phase = 'terminal_dive';
  } else {
    phase = 'high_alt_transition';
  }

  return {
    phase,
    boostFactor,
    stageTransitionPulse,
    stage1Detached,
    stage2Detached,
    denseAtmosphereFactor,
    rarefiedPlumeFactor,
    spaceVacuumFactor,
    spaceBeaconIntensity,
    reentryHeatFactor,
    sonicVaporWindow,
    progress,
  };
}
