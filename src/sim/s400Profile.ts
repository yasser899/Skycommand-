import { seededRandom } from './physics';

export type S400LaunchStyle =
  | 'crisp_vertical_snap'
  | 'high_toss_double_vernier'
  | 'early_pitch_overshoot'
  | 'corkscrew_attitude_flip';

export type S400FlightPhase =
  | 'cold_eject'
  | 'pitch_over'
  | 'boost'
  | 'sustainer'
  | 'terminal';

export interface S400LaunchDNA {
  seed: number;
  launchStyle: S400LaunchStyle;
  canisterIndex: number;
  ejectSpeed: number;
  coldEjectDuration: number;
  pitchOverDuration: number;
  igniteDelaySec: number;
  canisterLidKickDeg: number;
  exitTiltPitchRad: number;
  exitTiltAzimuthRad: number;
  axialRollRate: number;
  vernierPulseHz: number;
  vernierIntensity: number;
  overshootGain: number;
  overshootSign: number;
  boostAccelScale: number;
  boostDuration: number;
  ignitionBloomScale: number;
  coldGasCount: number;
  coldGasSpreadSpeed: number;
  plumeWidthScale: number;
  plumeLengthScale: number;
  plumeFlickerHz: number;
  trailCurlFreq: number;
  wobbleAmp: number;
  wobbleFreq: number;
  maxSpeed: number;
  camChaseBiasDeg: number;
}

export interface S400FlightPhaseState {
  phase: S400FlightPhase;
  coldGasFactor: number;
  vernierActive: boolean;
  vernierJetA: number;
  vernierJetB: number;
  ignitionFlashFactor: number;
  motorThrustFactor: number;
  pitchProgress: number;
  overshootOffsetRad: number;
  visualPitchTargetBlend: number;
}

const S400_STYLES: readonly S400LaunchStyle[] = [
  'crisp_vertical_snap',
  'high_toss_double_vernier',
  'early_pitch_overshoot',
  'corkscrew_attitude_flip',
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Generates deterministic, structurally non-repeating Cold-Launch choreography & kinematic DNA
 * for an S-400 (40N6 / 48N6) long-range interceptor launch.
 */
export function buildS400LaunchDNA(
  seed: number,
  canisterIndex: number,
  recentStyles: readonly S400LaunchStyle[] = []
): S400LaunchDNA {
  const rng = seededRandom(seed);

  let pool = S400_STYLES.filter((s) => !recentStyles.includes(s));
  if (pool.length === 0) {
    const last = recentStyles[recentStyles.length - 1];
    pool = S400_STYLES.filter((s) => s !== last);
    if (pool.length === 0) pool = [...S400_STYLES];
  }
  const launchStyle = pool[Math.floor(rng() * pool.length) % pool.length];

  const signRoll = rng() < 0.5 ? -1 : 1;
  const overshootSign = rng() < 0.5 ? -1 : 1;

  let ejectSpeed: number;
  let coldEjectDuration: number;
  let pitchOverDuration: number;
  let axialRollRate: number;
  let overshootGain: number;
  let vernierPulseHz: number;
  let wobbleAmp: number;

  if (launchStyle === 'crisp_vertical_snap') {
    ejectSpeed = 27 + rng() * 5;
    coldEjectDuration = 0.36 + rng() * 0.1;
    pitchOverDuration = 0.28 + rng() * 0.1;
    axialRollRate = signRoll * (1.2 + rng() * 1.4);
    overshootGain = 0.08 + rng() * 0.07;
    vernierPulseHz = 12 + rng() * 5;
    wobbleAmp = 0.025 + rng() * 0.02;
  } else if (launchStyle === 'high_toss_double_vernier') {
    ejectSpeed = 30 + rng() * 5.5;
    coldEjectDuration = 0.48 + rng() * 0.14;
    pitchOverDuration = 0.42 + rng() * 0.14;
    axialRollRate = signRoll * (1.6 + rng() * 1.8);
    overshootGain = 0.14 + rng() * 0.09;
    vernierPulseHz = 16 + rng() * 6;
    wobbleAmp = 0.035 + rng() * 0.025;
  } else if (launchStyle === 'early_pitch_overshoot') {
    ejectSpeed = 24 + rng() * 4.5;
    coldEjectDuration = 0.32 + rng() * 0.09;
    pitchOverDuration = 0.38 + rng() * 0.13;
    axialRollRate = signRoll * (2.1 + rng() * 1.7);
    overshootGain = 0.24 + rng() * 0.11;
    vernierPulseHz = 14 + rng() * 7;
    wobbleAmp = 0.04 + rng() * 0.03;
  } else {
    // corkscrew_attitude_flip
    ejectSpeed = 26.5 + rng() * 5.0;
    coldEjectDuration = 0.42 + rng() * 0.11;
    pitchOverDuration = 0.46 + rng() * 0.14;
    axialRollRate = signRoll * (3.4 + rng() * 2.2);
    overshootGain = 0.17 + rng() * 0.08;
    vernierPulseHz = 18 + rng() * 7;
    wobbleAmp = 0.045 + rng() * 0.025;
  }

  const igniteDelaySec = coldEjectDuration + pitchOverDuration;

  return {
    seed,
    launchStyle,
    canisterIndex: ((canisterIndex % 4) + 4) % 4,
    ejectSpeed,
    coldEjectDuration,
    pitchOverDuration,
    igniteDelaySec,
    canisterLidKickDeg: 86 + rng() * 26,
    exitTiltPitchRad: 0.015 + rng() * 0.045,
    exitTiltAzimuthRad: rng() * Math.PI * 2,
    axialRollRate,
    vernierPulseHz,
    vernierIntensity: 0.78 + rng() * 0.42,
    overshootGain,
    overshootSign,
    boostAccelScale: 0.92 + rng() * 0.18,
    boostDuration: 2.0 + rng() * 0.65,
    ignitionBloomScale: 0.9 + rng() * 0.48,
    coldGasCount: 8 + Math.floor(rng() * 6),
    coldGasSpreadSpeed: 11 + rng() * 9,
    plumeWidthScale: 0.92 + rng() * 0.36,
    plumeLengthScale: 0.95 + rng() * 0.42,
    plumeFlickerHz: 18 + rng() * 14,
    trailCurlFreq: 0.024 + rng() * 0.022,
    wobbleAmp,
    wobbleFreq: 7.5 + rng() * 6.5,
    maxSpeed: 375 + rng() * 48,
    camChaseBiasDeg: signRoll * (18 + rng() * 28),
  };
}

/**
 * Evaluates instantaneous cold-launch attitude, gas-generator plume, vernier thruster pulses,
 * ignition flash bloom, and booster flame output for S-400 (40N6) interceptors.
 */
export function evaluateS400FlightState(
  age: number,
  rangeToTarget: number,
  dna: S400LaunchDNA
): S400FlightPhaseState {
  const ejectEnd = dna.coldEjectDuration;
  const igniteT = dna.igniteDelaySec;
  const boostEnd = igniteT + dna.boostDuration;

  let phase: S400FlightPhase;
  if (age < ejectEnd) {
    phase = 'cold_eject';
  } else if (age < igniteT) {
    phase = 'pitch_over';
  } else if (age < boostEnd) {
    phase = 'boost';
  } else if (rangeToTarget > 480) {
    phase = 'sustainer';
  } else {
    phase = 'terminal';
  }

  // Pneumatic gas-generator puff shroud strongest during canister exit & fades before main ignition
  const coldGasFactor =
    age < igniteT + 0.18
      ? clamp((1 - smoothstep(ejectEnd * 0.45, igniteT + 0.15, age)) * 1.15, 0, 1)
      : 0;

  // Pitch-over vernier attitude thrusters fire asymmetrically in mid-air before main ignition
  const inPitchWindow = age >= ejectEnd * 0.85 && age <= igniteT + 0.12;
  const pitchSpan = Math.max(0.12, igniteT - ejectEnd);
  const pitchProgress = clamp((age - ejectEnd) / pitchSpan, 0, 1);

  let vernierJetA = 0;
  let vernierJetB = 0;
  if (inPitchWindow) {
    const env =
      smoothstep(ejectEnd * 0.85, ejectEnd + pitchSpan * 0.18, age) *
      (1 - smoothstep(igniteT - 0.04, igniteT + 0.12, age));
    const pulseA = 0.55 + 0.45 * Math.sin(age * dna.vernierPulseHz);
    const pulseB = 0.5 + 0.5 * Math.cos(age * dna.vernierPulseHz * 0.85 + 1.1);
    vernierJetA = clamp(env * pulseA * dna.vernierIntensity, 0, 1.3);
    // Counter-vernier stabilizer fires in second half of pitch-over to arrest angular overshoot
    const dampWeight = smoothstep(0.45, 0.9, pitchProgress);
    vernierJetB = clamp(env * pulseB * dampWeight * dna.vernierIntensity * 0.9, 0, 1.2);
  }

  // Slight organic attitude pitch overshoot that damps right as main booster ignites
  const overshootEnv =
    inPitchWindow || age < igniteT + 0.35
      ? Math.sin(pitchProgress * Math.PI) * Math.exp(-Math.max(0, age - igniteT) * 6.0)
      : 0;
  const overshootOffsetRad = dna.overshootSign * dna.overshootGain * overshootEnv;

  // Blinding solid-rocket main motor ignition burst right at igniteDelaySec
  let ignitionFlashFactor = 0;
  if (age >= igniteT && age < igniteT + 0.38) {
    const u = (age - igniteT) / 0.38;
    ignitionFlashFactor = clamp(Math.sin(Math.pow(u, 0.55) * Math.PI) * 1.15, 0, 1.15);
  }

  // Zero rocket flame during cold ejection / pitch-over; fierce solid-rocket boost after igniteDelaySec
  let motorThrustFactor = 0;
  if (age >= igniteT) {
    const igniteRamp = smoothstep(igniteT, igniteT + 0.09, age);
    if (age < boostEnd) {
      motorThrustFactor = igniteRamp * (1.05 + 0.18 * Math.sin((age - igniteT) * 3.1));
    } else {
      // Sustained high-altitude dual-pulse cruise burn (fainter clean supersonic shock diamond trail)
      motorThrustFactor = 0.52;
    }
  }

  const visualPitchTargetBlend = smoothstep(ejectEnd * 0.72, igniteT + 0.16, age);

  return {
    phase,
    coldGasFactor,
    vernierActive: vernierJetA > 0.08 || vernierJetB > 0.08,
    vernierJetA,
    vernierJetB,
    ignitionFlashFactor,
    motorThrustFactor,
    pitchProgress,
    overshootOffsetRad,
    visualPitchTargetBlend,
  };
}
