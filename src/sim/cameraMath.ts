import type { Vec3 } from './terrain';

export interface ChaseCameraInput {
  entityPos: Vec3;
  chaseDir: Vec3;
  refSide: Vec3;
  isBallistic: boolean;
  yawDeg: number;
  dist: number;
  elev: number;
  forwardMix: number;
  lookLead: number;
  groundYAtGoal: number;
  seaLevel: number;
}

export interface ChaseCameraResult {
  lookTarget: Vec3;
  goalPos: Vec3;
  nextRefSide: Vec3;
}

/**
 * Parallel-transports a lateral reference vector along changing flight direction `dir`
 * using Gram-Schmidt orthogonalization so near-vertical climbs/dives never suffer zenith
 * gimbal flips or sudden 180-degree camera jumps.
 */
export function advanceParallelTransportSide(prevSide: Vec3, dir: Vec3): Vec3 {
  const dLen = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const dx = dir.x / dLen;
  const dy = dir.y / dLen;
  const dz = dir.z / dLen;

  // Project prevSide onto plane orthogonal to dir
  const dot = prevSide.x * dx + prevSide.y * dy + prevSide.z * dz;
  let sx = prevSide.x - dot * dx;
  let sy = prevSide.y - dot * dy;
  let sz = prevSide.z - dot * dz;

  // Gently blend a tiny horizon-righting bias only when pitch is not nearly vertical,
  // preserving natural horizon orientation across long flights without zenith snapping
  const horizMag = Math.hypot(dx, dz);
  if (horizMag > 0.28) {
    // cross(dir, worldUp(0,1,0)) = (-dz, 0, dx)
    const hx = -dz / horizMag;
    const hz = dx / horizMag;
    const alignDot = sx * hx + sz * hz;
    const sign = alignDot >= 0 ? 1 : 0.35;
    if (sign > 0.5) {
      sx = sx * 0.92 + hx * 0.08;
      sy = sy * 0.92;
      sz = sz * 0.92 + hz * 0.08;
      const reDot = sx * dx + sy * dy + sz * dz;
      sx -= reDot * dx;
      sy -= reDot * dy;
      sz -= reDot * dz;
    }
  }

  let sLen = Math.hypot(sx, sy, sz);
  if (sLen < 1e-4) {
    // Fallback orthogonal basis
    if (horizMag > 1e-3) {
      sx = -dz / horizMag;
      sy = 0;
      sz = dx / horizMag;
    } else {
      sx = 1;
      sy = 0;
      sz = 0;
    }
    sLen = Math.hypot(sx, sy, sz) || 1;
  }

  return { x: sx / sLen, y: sy / sLen, z: sz / sLen };
}

/**
 * Computes continuous chase camera target & goal position with parallel-transported local
 * up/side frame and safe terrain floor clearance.
 */
export function computeChaseCameraVectors(input: ChaseCameraInput): ChaseCameraResult {
  const dLen = Math.hypot(input.chaseDir.x, input.chaseDir.y, input.chaseDir.z) || 1;
  const dx = input.chaseDir.x / dLen;
  const dy = input.chaseDir.y / dLen;
  const dz = input.chaseDir.z / dLen;

  const side = advanceParallelTransportSide(input.refSide, { x: dx, y: dy, z: dz });

  // up = normalize(cross(side, dir))
  let ux = side.y * dz - side.z * dy;
  let uy = side.z * dx - side.x * dz;
  let uz = side.x * dy - side.y * dx;
  const uLen = Math.hypot(ux, uy, uz) || 1;
  ux /= uLen;
  uy /= uLen;
  uz /= uLen;

  const lookTarget: Vec3 = {
    x: input.entityPos.x + dx * input.lookLead,
    y: input.entityPos.y + dy * input.lookLead,
    z: input.entityPos.z + dz * input.lookLead,
  };

  let gx: number;
  let gy: number;
  let gz: number;

  if (input.isBallistic) {
    const yawRad = (input.yawDeg * Math.PI) / 180;
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);
    const fwdStep = input.forwardMix * cosY * input.dist;
    const sideStep = sinY * input.dist;

    gx = input.entityPos.x + dx * fwdStep + side.x * sideStep + ux * input.elev;
    gy = input.entityPos.y + dy * fwdStep + side.y * sideStep + uy * input.elev;
    gz = input.entityPos.z + dz * fwdStep + side.z * sideStep + uz * input.elev;
  } else {
    const clampedY = Math.min(dy, 0.42);
    gx = input.entityPos.x - dx * input.dist;
    gy = input.entityPos.y - clampedY * input.dist + input.elev;
    gz = input.entityPos.z - dz * input.dist;
  }

  const minGroundY = Math.max(input.seaLevel, input.groundYAtGoal) + 10;
  if (gy < minGroundY) {
    gy = minGroundY;
  }

  return {
    lookTarget,
    goalPos: { x: gx, y: gy, z: gz },
    nextRefSide: side,
  };
}

export interface FreeCameraClampInput {
  targetY: number;
  camY: number;
  targetGroundY: number;
  camGroundY: number;
  seaLevel: number;
  dt: number;
  prevDist: number;
  newDist: number;
  userKeyElevated: boolean;
  zoomInPulse: number;
  hasFollowOrGlide: boolean;
  maxTargetY?: number;
}

export interface FreeCameraClampOutput {
  targetY: number;
  camY: number;
  zoomInPulse: number;
  userKeyElevated: boolean;
}

/**
 * Clamps free camera and pivot safely above terrain without creating self-reinforcing
 * upward target drift when OrbitControls damping updates fractional offsets each frame.
 * Never artificially caps targetY when following a high-altitude missile or glide target.
 */
export function resolveFreeCameraTerrainClamp(
  input: FreeCameraClampInput
): FreeCameraClampOutput {
  const targetGround = Math.max(input.seaLevel, input.targetGroundY);
  const camGround = Math.max(input.seaLevel, input.camGroundY);
  const groundPivotY = targetGround + 6;
  const minTargetY = input.hasFollowOrGlide ? targetGround + 2 : groundPivotY;
  const minCamY = camGround + 7;
  const maxFreeTargetY = input.maxTargetY ?? 12000;

  let targetY = input.hasFollowOrGlide
    ? Math.max(minTargetY, input.targetY)
    : Math.min(maxFreeTargetY, Math.max(minTargetY, input.targetY));
  let camY = input.camY;
  let zoomInPulse = input.zoomInPulse;
  let userKeyElevated = input.userKeyElevated;

  if (!input.hasFollowOrGlide) {
    const zoomingIn = input.newDist < input.prevDist - 0.15;
    if (zoomingIn) {
      zoomInPulse = 0.22;
      userKeyElevated = false;
    } else {
      zoomInPulse = Math.max(0, zoomInPulse - input.dt);
    }

    const newOffsetY = camY - targetY;

    // 1) If user zooms in while target is elevated above ground, descend pivot & camera smoothly
    if (zoomInPulse > 0 && targetY > groundPivotY + 0.5) {
      const excess = targetY - groundPivotY;
      const drop = Math.min(excess, Math.max(55, excess * 8.0) * input.dt);
      targetY -= drop;
      if (camY > minCamY) {
        camY = Math.max(minCamY, camY - drop * 0.65);
      }
    } else if (!userKeyElevated && newOffsetY > 6 && targetY > groundPivotY + 0.5) {
      // 2) When looking downward from elevated pivot, gently settle pivot back to terrain
      const settleT = 1 - Math.exp(-5.0 * input.dt);
      targetY = targetY + (groundPivotY - targetY) * settleT;
    }

    // 3) Strictly clamp camera height above terrain — NEVER push target.y skyward autonomously
    if (camY < minCamY) {
      camY = minCamY;
    }
  } else {
    if (camY < minCamY) {
      camY = minCamY;
    }
  }

  return {
    targetY,
    camY,
    zoomInPulse,
    userKeyElevated,
  };
}
