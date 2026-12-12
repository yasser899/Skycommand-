import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceParallelTransportSide,
  computeChaseCameraVectors,
  resolveFreeCameraTerrainClamp,
} from './cameraMath';
import { MAX_TRAILS, TRAIL_NODES } from '../scene/vfx';

test('advanceParallelTransportSide preserves smooth frame across steep vertical zenith climb and dive', () => {
  let side = { x: 0, y: 0, z: 1 };
  //Sweep pitch smoothly through vertical zenith (0, 1, 0) without a 180-deg flip
  const dirs = [
    { x: 0.6, y: 0.8, z: 0 },
    { x: 0.25, y: 0.968, z: 0 },
    { x: 0.05, y: 0.9987, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: -0.05, y: 0.9987, z: 0 },
    { x: -0.35, y: 0.936, z: 0 },
    { x: -0.7, y: 0.0, z: 0 },
    { x: -0.25, y: -0.968, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0.25, y: -0.968, z: 0 },
  ];

  for (const d of dirs) {
    const dLen = Math.hypot(d.x, d.y, d.z) || 1;
    const dn = { x: d.x / dLen, y: d.y / dLen, z: d.z / dLen };
    const next = advanceParallelTransportSide(side, dn);
    const len = Math.hypot(next.x, next.y, next.z);
    assert.ok(Math.abs(len - 1) < 1e-5, `Expected unit length, got ${len}`);
    const ortho = Math.abs(next.x * dn.x + next.y * dn.y + next.z * dn.z);
    assert.ok(ortho < 1e-5, `Expected orthogonal side, dot=${ortho}`);
    const continuity = side.x * next.x + side.y * next.y + side.z * next.z;
    assert.ok(continuity > 0.65, `Camera frame jumped/flipped across zenith (dot=${continuity})`);
    side = next;
  }
});

test('computeChaseCameraVectors clamps above ground/sea and frames interceptor & ballistic chases', () => {
  const ballistic = computeChaseCameraVectors({
    entityPos: { x: 120, y: 40, z: -80 },
    chaseDir: { x: 0.5, y: -0.85, z: 0.14 },
    refSide: { x: 0, y: 0, z: 1 },
    isBallistic: true,
    yawDeg: 22,
    dist: 65,
    elev: 14,
    forwardMix: -0.8,
    lookLead: 8,
    groundYAtGoal: 28,
    seaLevel: 0,
  });
  assert.ok(Number.isFinite(ballistic.goalPos.x));
  assert.ok(ballistic.goalPos.y >= 38, `Expected terrain clearance >= 38, got ${ballistic.goalPos.y}`);

  const interceptor = computeChaseCameraVectors({
    entityPos: { x: -400, y: 5, z: 100 },
    chaseDir: { x: 0, y: 0.96, z: 0.28 },
    refSide: { x: 1, y: 0, z: 0 },
    isBallistic: false,
    yawDeg: 0,
    dist: 48,
    elev: 12,
    forwardMix: -1,
    lookLead: 16,
    groundYAtGoal: -5,
    seaLevel: 0,
  });
  assert.ok(interceptor.goalPos.y >= 10, `Expected sea clearance >= 10, got ${interceptor.goalPos.y}`);
});

test('resolveFreeCameraTerrainClamp prevents autonomous upward drift and settles elevated pivot on zoom/tilt', () => {
  // Simulate 300 damped frames looking horizontally near terrain floor: targetY must NEVER rise upward!
  let targetY = 20;
  let camY = 18; // Slightly below minCamY (14 + 7 = 21) on frame 0 to mimic post-drag clamping
  let zoomInPulse = 0;
  let userKeyElevated = false;

  for (let i = 0; i < 300; i++) {
    // Small fractional OrbitControls damping wobble
    const jitteredDist = 260 + Math.sin(i * 0.25) * 0.08;
    const out = resolveFreeCameraTerrainClamp({
      targetY,
      camY,
      targetGroundY: 14,
      camGroundY: 14,
      seaLevel: 0,
      dt: 0.016,
      prevDist: 260,
      newDist: jitteredDist,
      userKeyElevated,
      zoomInPulse,
      hasFollowOrGlide: false,
    });
    assert.ok(out.targetY <= targetY + 1e-6, `Autonomous upward drift detected: ${targetY} -> ${out.targetY}`);
    assert.ok(out.camY >= 21, `Camera clipped terrain floor: ${out.camY}`);
    targetY = out.targetY;
    camY = out.camY;
    zoomInPulse = out.zoomInPulse;
    userKeyElevated = out.userKeyElevated;
  }
  assert.ok(targetY <= 20.001, `Final targetY rose unexpectedly to ${targetY}`);

  // Elevated pivot (e.g. left high after midair intercept) settles smoothly down when zooming in
  let highTargetY = 1400;
  let highCamY = 1520;
  for (let i = 0; i < 120; i++) {
    const out = resolveFreeCameraTerrainClamp({
      targetY: highTargetY,
      camY: highCamY,
      targetGroundY: 15,
      camGroundY: 15,
      seaLevel: 0,
      dt: 0.016,
      prevDist: 400,
      newDist: 380,
      userKeyElevated: false,
      zoomInPulse: 0,
      hasFollowOrGlide: false,
    });
    highTargetY = out.targetY;
    highCamY = out.camY;
  }
  assert.ok(highTargetY < 100, `Expected high pivot to settle near terrain on zoom-in, got ${highTargetY}`);
});

test('VFX trail pool supports >256 simultaneous/persisting missile trails across >7 launches', () => {
  assert.ok(MAX_TRAILS >= 256, `Expected MAX_TRAILS >= 256, got ${MAX_TRAILS}`);
  assert.ok(TRAIL_NODES >= 560, `Expected TRAIL_NODES >= 560, got ${TRAIL_NODES}`);
});

test('resolveFreeCameraTerrainClamp preserves exact follow pivot at extreme orbital altitudes (>8500m and >45000m)', () => {
  const altitudes = [9200, 18500, 48000, 95000];
  for (const alt of altitudes) {
    const out = resolveFreeCameraTerrainClamp({
      targetY: alt,
      camY: alt + 32,
      targetGroundY: 85,
      camGroundY: 85,
      seaLevel: 0,
      dt: 0.016,
      prevDist: 70,
      newDist: 70,
      userKeyElevated: false,
      zoomInPulse: 0,
      hasFollowOrGlide: true,
    });
    assert.equal(out.targetY, alt, `Follow targetY at ${alt}m must never be clamped down`);
    assert.equal(out.camY, alt + 32, `Follow camY at ${alt}m must maintain exact relative offset`);
  }

  // Free camera on Middle East map can rise cleanly up to maxTargetY=140000
  const freeHigh = resolveFreeCameraTerrainClamp({
    targetY: 55000,
    camY: 56200,
    targetGroundY: 90,
    camGroundY: 90,
    seaLevel: 0,
    dt: 0.016,
    prevDist: 1200,
    newDist: 1200,
    userKeyElevated: true,
    zoomInPulse: 0,
    hasFollowOrGlide: false,
    maxTargetY: 140000,
  });
  assert.equal(freeHigh.targetY, 55000);
});
