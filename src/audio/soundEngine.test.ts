import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  AntiRepeatPicker,
  computeAirAbsorptionCutoffHz,
  computeContinuousAirflowState,
  computeDistanceEnvelope,
  computeDopplerRate,
  computeEarlyReflection,
  computeEnvironmentReverbMix,
  computeExplosionCrowdingScale,
  computeFlybyWhooshParams,
  computeSpeedOfSoundDelay,
  deriveAirflowVoiceProfile,
  distance3D,
  MAX_ACOUSTIC_DELAY_SEC,
  MAX_AUDIBLE_DISTANCE,
  sampleTerrainRuggedness,
  shouldDropSecondaryExplosionLayer,
  ZERO_DELAY_RADIUS,
} from './acoustics';
import { soundEngine } from './soundEngine';

test('3D distance and speed-of-sound delay behave physically', () => {
  const cam = { x: 0, y: 200, z: 600 };
  const closePos = { x: 10, y: 205, z: 590 };
  const midPos = { x: 450, y: 200, z: 600 };
  const farPos = { x: 3800, y: 1200, z: -2200 };

  assert.equal(computeSpeedOfSoundDelay(0), 0);
  assert.equal(computeSpeedOfSoundDelay(ZERO_DELAY_RADIUS), 0);
  assert.equal(computeSpeedOfSoundDelay(distance3D(cam, closePos)), 0);

  const midDelay = computeSpeedOfSoundDelay(distance3D(cam, midPos));
  const farDelay = computeSpeedOfSoundDelay(distance3D(cam, farPos));

  assert.ok(midDelay > 0.8 && midDelay < 1.3, `Expected ~1s mid delay, got ${midDelay}`);
  assert.ok(farDelay > midDelay && farDelay <= MAX_ACOUSTIC_DELAY_SEC);
  assert.equal(computeSpeedOfSoundDelay(99999), MAX_ACOUSTIC_DELAY_SEC);
});

test('Atmospheric air absorption lowpass attenuates high frequencies with distance', () => {
  const nearHz = computeAirAbsorptionCutoffHz(100);
  const midHz = computeAirAbsorptionCutoffHz(1100);
  const farHz = computeAirAbsorptionCutoffHz(3800);
  const veryFarHz = computeAirAbsorptionCutoffHz(6000);

  assert.ok(nearHz >= 18000);
  assert.ok(midHz < nearHz && midHz > farHz);
  assert.ok(farHz >= 1400 && farHz <= 2800, `Expected crisp mid-far cutoff at 3.8km, got ${farHz}`);
  assert.ok(veryFarHz >= 880 && veryFarHz <= 1050, `Expected ~920Hz floor at 6km, got ${veryFarHz}`);
});

test('Distance envelope prevents near-field distortion and keeps distant events audible to max range', () => {
  assert.ok(MAX_AUDIBLE_DISTANCE >= 38000, `Expected extended 38km acoustic radius, got ${MAX_AUDIBLE_DISTANCE}`);
  const zeroDist = computeDistanceEnvelope(0);
  assert.ok(zeroDist >= 0.8 && zeroDist <= 1.0, `Point-blank gain should be controlled (${zeroDist})`);
  assert.equal(computeDistanceEnvelope(120), 1);
  assert.ok(computeDistanceEnvelope(12000) > 0.18, 'Far 12km S-400 battlefield events should remain audible');
  assert.equal(computeDistanceEnvelope(MAX_AUDIBLE_DISTANCE), 0);
  assert.equal(computeDistanceEnvelope(MAX_AUDIBLE_DISTANCE + 500), 0);

  const d1 = computeDistanceEnvelope(MAX_AUDIBLE_DISTANCE * 0.72);
  const d2 = computeDistanceEnvelope(MAX_AUDIBLE_DISTANCE * 0.88);
  assert.ok(d1 > d2 && d2 > 0 && d1 < 1);
});

test('Flyby whoosh parameters react physically to proximity and projectile speed', () => {
  const listener = { x: 0, y: 120, z: 0 };
  const closeFast = computeFlybyWhooshParams({ x: 80, y: 120, z: 0 }, { x: 0, y: 0, z: 240 }, listener);
  const farSlow = computeFlybyWhooshParams({ x: 900, y: 120, z: 0 }, { x: 0, y: 0, z: 40 }, listener);
  const slowNear = computeFlybyWhooshParams({ x: 40, y: 120, z: 0 }, { x: 0, y: 0, z: 15 }, listener);

  assert.ok(closeFast.intensity > 0.4, `Close fast passby should yield strong whoosh (${closeFast.intensity})`);
  assert.ok(closeFast.cutoffHz > 1800);
  assert.equal(farSlow.intensity, 0);
  assert.equal(slowNear.intensity, 0);
});

test('Environmental reverb adapts to terrain ruggedness, altitude, and distance', () => {
  const flatHeight = () => 0;
  const mountainHeight = (x: number, z: number) => 220 + Math.sin(x * 0.02) * 85 + Math.cos(z * 0.02) * 70;

  const flatRugged = sampleTerrainRuggedness(0, 0, flatHeight);
  const peakRugged = sampleTerrainRuggedness(100, 100, mountainHeight);
  assert.equal(flatRugged, 0);
  assert.ok(peakRugged > 0.55, `Expected high terrain ruggedness, got ${peakRugged}`);

  const nearGroundFlat = computeEnvironmentReverbMix({ x: 0, y: 10, z: 0 }, 150, flatRugged, true);
  const farGroundMountain = computeEnvironmentReverbMix({ x: 0, y: 180, z: 0 }, 2200, peakRugged, true);
  const highAltitudeAir = computeEnvironmentReverbMix({ x: 0, y: 1400, z: 0 }, 2200, peakRugged, false);

  assert.ok(nearGroundFlat.dryGain > farGroundMountain.dryGain);
  assert.ok(farGroundMountain.ridgeReverbSend > nearGroundFlat.ridgeReverbSend);
  assert.ok(farGroundMountain.ridgeReverbSend > highAltitudeAir.ridgeReverbSend);
});

test('Radial Doppler pitch shift and early ground reflection behave physically', () => {
  const listener = { x: 0, y: 120, z: 500 };
  const sourcePos = { x: 0, y: 120, z: 0 };

  assert.equal(computeDopplerRate(sourcePos, undefined, listener), 1);
  assert.equal(computeDopplerRate(sourcePos, { x: 0, y: 0, z: 0 }, listener), 1);

  const approaching = computeDopplerRate(sourcePos, { x: 0, y: 0, z: 220 }, listener);
  const receding = computeDopplerRate(sourcePos, { x: 0, y: 0, z: -220 }, listener);
  assert.ok(approaching > 1 && approaching <= 1.085, `Expected approaching Doppler > 1, got ${approaching}`);
  assert.ok(receding < 1 && receding >= 0.915, `Expected receding Doppler < 1, got ${receding}`);

  const extremeApproach = computeDopplerRate(sourcePos, { x: 0, y: 0, z: 3000 }, listener);
  const extremeRecede = computeDopplerRate(sourcePos, { x: 0, y: 0, z: -3000 }, listener);
  assert.ok(Math.abs(extremeApproach - 1.085) < 1e-6);
  assert.ok(Math.abs(extremeRecede - 0.915) < 1e-6);

  const lowRefl = computeEarlyReflection({ x: 300, y: 24, z: 0 }, 15, 650, 0.72);
  assert.ok(lowRefl.delaySec > 0 && lowRefl.gain > 0);

  const highAirRefl = computeEarlyReflection({ x: 300, y: 800, z: 0 }, 15, 650, 0.72);
  assert.deepEqual(highAirRefl, { delaySec: 0, gain: 0 });
});

test('AntiRepeatPicker prevents immediate back-to-back clip repetition', () => {
  const picker = new AntiRepeatPicker();
  for (const [pool, count] of [
    ['launch_ballistic', 4],
    ['launch_ignition', 2],
    ['launch_interceptor', 5],
    ['stage_sep_mech', 4],
    ['stage_sep_vent', 4],
    ['stage_sep_ignite', 4],
    ['air_whoosh', 4],
    ['explosion_air', 5],
    ['explosion_ground', 5],
    ['explosion_water', 2],
    ['explosion_debris', 2],
    ['explosion_sub', 2],
  ] as const) {
    let prev = -1;
    for (let i = 0; i < 40; i++) {
      const idx = picker.pick(pool, count);
      assert.ok(idx >= 0 && idx < count);
      assert.notEqual(idx, prev, `Pool ${pool} repeated index ${idx}`);
      prev = idx;
    }
  }
});

test('All curated real-world launch, stage separation, whoosh, and explosion MP3 files exist on disk', () => {
  const audioDir = path.resolve(process.cwd(), 'public/assets/audio');
  const expected = [
    'launch_ballistic_1.mp3',
    'launch_ballistic_2.mp3',
    'launch_ballistic_3.mp3',
    'launch_ballistic_4.mp3',
    'launch_ignition_1.mp3',
    'launch_ignition_2.mp3',
    'launch_interceptor_1.mp3',
    'launch_interceptor_2.mp3',
    'launch_interceptor_3.mp3',
    'launch_interceptor_4.mp3',
    'launch_interceptor_5.mp3',
    'stage_sep_mech_1.mp3',
    'stage_sep_mech_2.mp3',
    'stage_sep_mech_3.mp3',
    'stage_sep_mech_4.mp3',
    'stage_sep_vent_1.mp3',
    'stage_sep_vent_2.mp3',
    'stage_sep_vent_3.mp3',
    'stage_sep_vent_4.mp3',
    'stage_sep_ignite_1.mp3',
    'stage_sep_ignite_2.mp3',
    'stage_sep_ignite_3.mp3',
    'stage_sep_ignite_4.mp3',
    'air_whoosh_1.mp3',
    'air_whoosh_2.mp3',
    'air_whoosh_3.mp3',
    'air_whoosh_4.mp3',
    'explosion_air_1.mp3',
    'explosion_air_2.mp3',
    'explosion_air_3.mp3',
    'explosion_air_4.mp3',
    'explosion_air_5.mp3',
    'explosion_ground_1.mp3',
    'explosion_ground_2.mp3',
    'explosion_ground_3.mp3',
    'explosion_ground_4.mp3',
    'explosion_ground_5.mp3',
    'explosion_water_1.mp3',
    'explosion_water_2.mp3',
    'explosion_debris_1.mp3',
    'explosion_debris_2.mp3',
    'explosion_sub_1.mp3',
    'explosion_sub_2.mp3',
  ];

  for (const fn of expected) {
    const full = path.join(audioDir, fn);
    assert.ok(fs.existsSync(full), `Missing audio asset: ${fn}`);
    const st = fs.statSync(full);
    assert.ok(st.size > 10_000, `Audio asset unexpectedly small: ${fn} (${st.size} bytes)`);
  }
});

test('SoundEngine API stays safe and silent on UI ping in headless environments', () => {
  soundEngine.unlock();
  soundEngine.playUiPing(640);
  soundEngine.setMuted(true);
  assert.equal(soundEngine.isMuted(), true);
  soundEngine.setMuted(false);
  assert.equal(soundEngine.isMuted(), false);
  soundEngine.updateListener({ x: 0, y: 100, z: 500 }, { x: 0, y: -0.2, z: -1 }, { x: 0, y: 1, z: 0 });
  soundEngine.playBallisticLaunch({ x: 500, y: 20, z: -200 }, { x: 30, y: 120, z: 0 }, 'bm_1');
  soundEngine.playStageSeparation({ x: 800, y: 950, z: -120 }, { x: 85, y: 140, z: 10 }, 1.1, 'bm_1', {
    stageKind: 'booster',
    style: 'cold_pneumatic_push',
    igniteDelaySec: 0.4,
  });
  soundEngine.playStageSeparation({ x: 1100, y: 1650, z: -90 }, { x: 95, y: 65, z: 8 }, 1.0, 'bm_1', {
    stageKind: 'sustainer',
    style: 'spin_stabilized_peel',
  });
  soundEngine.playAirWhoosh({ x: 40, y: 110, z: 420 }, { x: 20, y: -210, z: 40 }, 0.85, 'bm_1');
  soundEngine.updateEmitterPosition('bm_1', { x: 810, y: 960, z: -118 });
  soundEngine.playInterceptorLaunch({ x: 40, y: 10, z: 20 }, { x: 0, y: 180, z: 0 }, 'ic_1');
  soundEngine.playS400ColdLaunch(
    { x: 1800, y: 40, z: 200 },
    { x: 2, y: 28, z: -1 },
    1.0,
    's400_ic_1'
  );
  soundEngine.playS400VernierBurst(
    { x: 1802, y: 58, z: 201 },
    { x: 12, y: 22, z: -4 },
    0.85,
    's400_ic_1'
  );
  soundEngine.playS400BoosterIgnition(
    { x: 1805, y: 68, z: 204 },
    { x: 140, y: 185, z: -90 },
    1.08,
    's400_ic_1'
  );
  soundEngine.playCramBurst({ x: 120, y: 14, z: 40 }, 0.58, 'cram_1');
  soundEngine.playCramAirburst({ x: 340, y: 420, z: -210 });
  soundEngine.playKatyushaLaunch({ x: -3200, y: 24, z: 680 }, { x: 95, y: 110, z: -12 }, 7, 'kat_1');
  soundEngine.playAirIntercept({ x: 120, y: 380, z: -100 }, 1.42, { x: 0, y: -220, z: 0 });
  soundEngine.playGroundImpact({ x: -10, y: 25, z: 0 }, 'land', { x: 0, y: -180, z: 0 });
  soundEngine.playGroundImpact({ x: -700, y: 0, z: 0 }, 'water', { x: 0, y: -160, z: 0 }, 0.38);
  soundEngine.updateContinuousAirflow('bm_1', { x: 40, y: 210, z: 420 }, { x: 20, y: -260, z: 40 }, 190, 0.72, 0.65, false, 0.31);
  soundEngine.stopContinuousAirflow('bm_1');
  soundEngine.stopAllContinuousAirflow();
  assert.equal(soundEngine.getActiveVoiceCount(), 0);
});

test('Continuous randomized descent airflow profiles vary per missile and stay silent in space vacuum', () => {
  const profA = deriveAirflowVoiceProfile('bm_1', 0.19);
  const profB = deriveAirflowVoiceProfile('bm_2', 0.73);
  const profC = deriveAirflowVoiceProfile('bm_3', 0.41);

  assert.notEqual(profA.roarCutoffHz, profB.roarCutoffHz);
  assert.notEqual(profB.shearCutoffHz, profC.shearCutoffHz);
  assert.notEqual(profA.noiseStartOffset, profC.noiseStartOffset);
  assert.ok(profA.playbackRate >= 0.78 && profA.playbackRate <= 1.26);

  const listener = { x: 0, y: 120, z: 300 };

  // Silent in exo-atmospheric vacuum
  const spaceState = computeContinuousAirflowState({
    sourcePos: { x: 0, y: 3600, z: 0 },
    sourceVel: { x: 180, y: 80, z: 0 },
    listenerPos: listener,
    agl: 3500,
    reentryHeat: 0,
    denseAtmo: 0,
    isInterceptor: false,
    profile: profA,
  });
  assert.equal(spaceState.targetGain, 0);

  // Continuous, speed-and-reentry coupled airflow during atmospheric descent
  const reentryNear = computeContinuousAirflowState({
    sourcePos: { x: 80, y: 420, z: 260 },
    sourceVel: { x: -40, y: -280, z: 60 },
    listenerPos: listener,
    agl: 380,
    reentryHeat: 0.78,
    denseAtmo: 0.72,
    isInterceptor: false,
    profile: profA,
  });
  const reentryFar = computeContinuousAirflowState({
    sourcePos: { x: 1100, y: 520, z: -800 },
    sourceVel: { x: -40, y: -280, z: 60 },
    listenerPos: listener,
    agl: 480,
    reentryHeat: 0.62,
    denseAtmo: 0.58,
    isInterceptor: false,
    profile: profB,
  });
  assert.ok(reentryNear.targetGain > 0.25 && reentryNear.targetGain <= 0.62);
  assert.ok(reentryFar.targetGain > 0 && reentryFar.targetGain < reentryNear.targetGain);
  assert.ok(reentryNear.shearFreqHz > reentryNear.roarFreqHz);
});

test('Multi-explosion crowding scales gain smoothly and prunes secondary sub/debris layers during dense salvos', () => {
  const s0 = computeExplosionCrowdingScale(0);
  const s1 = computeExplosionCrowdingScale(1);
  const s3 = computeExplosionCrowdingScale(3);
  const s6 = computeExplosionCrowdingScale(6);

  assert.equal(s0, 1);
  assert.ok(s1 < s0 && s3 < s1 && s6 < s3);
  assert.ok(s6 > 0.35 && s6 < 0.55);

  assert.equal(shouldDropSecondaryExplosionLayer(0), false);
  assert.equal(shouldDropSecondaryExplosionLayer(2), false);
  assert.equal(shouldDropSecondaryExplosionLayer(3), true);
  assert.equal(shouldDropSecondaryExplosionLayer(7), true);
});


