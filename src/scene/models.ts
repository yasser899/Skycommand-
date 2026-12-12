import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  AIRSTRIP_CENTER,
  ALPINE_LAKE_CENTER,
  CITY_CENTER,
  EAST_FRONTIER_CENTER,
  EAST_TOWN_CENTER,
  getTerrainHeight,
  getTerrainSlope,
  HARBOR_CENTER,
  NORTH_TOWN_CENTER,
  OUTER_LAUNCH_ISLANDS,
  SEA_LEVEL,
  SOUTH_TOWN_CENTER,
  VISUAL_TERRAIN_SIZE,
} from '../sim/terrain';
import { CRAM_COASTAL_RANGE, S400_RADAR_RANGE, type BatteryKind, type LauncherKind } from '../sim/physics';

export interface BatteryVisual {
  group: THREE.Group;
  batteryType?: BatteryKind;
  turret: THREE.Group;
  podGroup: THREE.Group;
  radarDish: THREE.Group;
  cramBarrelCluster?: THREE.Group;
  canisterMissiles: THREE.Mesh[];
  canisterLids?: THREE.Group[];
  tubeMuzzleAnchors: THREE.Object3D[];
  rangeRing: THREE.Mesh;
  rangeRingGeo: THREE.BufferGeometry;
  proxyCollider: THREE.Mesh;
}

export interface LauncherVisual {
  group: THREE.Group;
  launcherType?: LauncherKind;
  chassisPivot: THREE.Group;
  turretGroup?: THREE.Group;
  erectorGroup: THREE.Group;
  missileMountGroup: THREE.Group;
  missileVisual: THREE.Object3D;
  pistonOuterLeft: THREE.Object3D;
  pistonOuterRight: THREE.Object3D;
  pistonInnerLeft: THREE.Object3D;
  pistonInnerRight: THREE.Object3D;
  pistonMountLeft: THREE.Object3D;
  pistonMountRight: THREE.Object3D;
  clampLeft: THREE.Object3D;
  clampRight: THREE.Object3D;
  umbilicalArm: THREE.Object3D;
  railBaseAnchor: THREE.Object3D;
  railTipAnchor: THREE.Object3D;
  tubeMissiles?: THREE.Object3D[];
  tubeFrontAnchors?: THREE.Object3D[];
  tubeRearAnchors?: THREE.Object3D[];
  tubeBlastRings?: THREE.Mesh[];
  stabilizerLeft?: THREE.Object3D;
  stabilizerRight?: THREE.Object3D;
  selectionRing: THREE.Mesh;
  selectionRingGeo: THREE.BufferGeometry;
  cooldownRing: THREE.Mesh;
  cooldownRingGeo: THREE.BufferGeometry;
  statusBeacon: THREE.Mesh;
  proxyCollider: THREE.Mesh;
}

export interface TamirInterceptorGeometries {
  seekerDome: THREE.BufferGeometry;
  fuselage: THREE.BufferGeometry;
  guidanceCollar: THREE.BufferGeometry;
  telemetryBand: THREE.BufferGeometry;
  canardFin: THREE.BufferGeometry;
  tailFin: THREE.BufferGeometry;
  nozzleCone: THREE.BufferGeometry;
  throatGlow: THREE.BufferGeometry;
}

export interface KatyushaRocketGeometries {
  warheadCone: THREE.BufferGeometry;
  bodyTube: THREE.BufferGeometry;
  warheadBand: THREE.BufferGeometry;
  nozzleCollar: THREE.BufferGeometry;
  tailFin: THREE.BufferGeometry;
  throatGlow: THREE.BufferGeometry;
}

export interface S400InterceptorGeometries {
  radomeCone: THREE.BufferGeometry;
  fuselage: THREE.BufferGeometry;
  canisterCollar: THREE.BufferGeometry;
  vernierBelt: THREE.BufferGeometry;
  controlFin: THREE.BufferGeometry;
  nozzleSkirt: THREE.BufferGeometry;
  throatGlow: THREE.BufferGeometry;
}

export interface WorldEnvironment {
  terrainMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  radarDomes: THREE.Object3D[];
  turbineRotors: THREE.Object3D[];
  cityLight: THREE.PointLight;
  buildingMat: THREE.MeshStandardMaterial;
  glassTowerMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshBasicMaterial;
  runwayLightMat: THREE.MeshBasicMaterial;
  radomeMat: THREE.MeshStandardMaterial;
  terrainMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial;
  roadSegments: [number, number, number, number][];
  treeMeshes: THREE.InstancedMesh[];
  maxTreeCount: number;
  rockMesh: THREE.InstancedMesh;
  maxRockCount: number;
}

export interface BallisticMissileGeometries {
  // Stage 1 (Lower Heavy Booster)
  stage1Body: THREE.BufferGeometry;
  stage1Bulkhead: THREE.BufferGeometry;
  stage1StiffenerRing: THREE.BufferGeometry;
  stage1SepCollar: THREE.BufferGeometry;
  stage1Raceway: THREE.BufferGeometry;
  stage1ClampLug: THREE.BufferGeometry;
  stage1FinActuator: THREE.BufferGeometry;
  deltaFin: THREE.BufferGeometry;
  nozzleBell: THREE.BufferGeometry;
  nozzleCollar: THREE.BufferGeometry;
  throatGlow: THREE.BufferGeometry;
  stage1LowProxy: THREE.BufferGeometry;
  // Stage 2 (Upper Sustainer & Vented Interstage)
  stage2Body: THREE.BufferGeometry;
  stage2Bulkhead: THREE.BufferGeometry;
  stage2SepCollar: THREE.BufferGeometry;
  stage2Raceway: THREE.BufferGeometry;
  stage2VernierPod: THREE.BufferGeometry;
  stage2NozzleBell: THREE.BufferGeometry;
  stage2ThroatGlow: THREE.BufferGeometry;
  stage2LowProxy: THREE.BufferGeometry;
  // Stage 3 (Reentry Vehicle & Post-Boost Bus)
  rvBusRing: THREE.BufferGeometry;
  rvRcsBlister: THREE.BufferGeometry;
  rvHeatshield: THREE.BufferGeometry;
  rvNoseCap: THREE.BufferGeometry;
  rvLowProxy: THREE.BufferGeometry;
}

export interface BallisticMissileTextures {
  hullAlbedo: THREE.CanvasTexture;
  hullNormal: THREE.CanvasTexture;
  hullRoughness: THREE.CanvasTexture;
  rvAlbedo: THREE.CanvasTexture;
  rvNormal: THREE.CanvasTexture;
}

export function isPointBlockedByLandmark(x: number, z: number): boolean {
  if (Math.hypot(x - CITY_CENTER.x, z - CITY_CENTER.z) < 175) return true;
  if (Math.hypot(x - HARBOR_CENTER.x, z - HARBOR_CENTER.z) < HARBOR_CENTER.radius) return true;
  if (Math.hypot(x - SOUTH_TOWN_CENTER.x, z - SOUTH_TOWN_CENTER.z) < SOUTH_TOWN_CENTER.radius + 15) {
    return true;
  }
  if (Math.hypot(x - EAST_TOWN_CENTER.x, z - EAST_TOWN_CENTER.z) < EAST_TOWN_CENTER.radius + 15) {
    return true;
  }
  if (Math.hypot(x - NORTH_TOWN_CENTER.x, z - NORTH_TOWN_CENTER.z) < NORTH_TOWN_CENTER.radius + 15) {
    return true;
  }
  if (
    Math.hypot(x - EAST_FRONTIER_CENTER.x, z - EAST_FRONTIER_CENTER.z) <
    EAST_FRONTIER_CENTER.radius + 15
  ) {
    return true;
  }
  if (Math.hypot(x - ALPINE_LAKE_CENTER.x, z - ALPINE_LAKE_CENTER.z) < ALPINE_LAKE_CENTER.radius + 20) {
    return true;
  }
  if (
    Math.abs(x - AIRSTRIP_CENTER.x) < AIRSTRIP_CENTER.halfLen + 35 &&
    Math.abs(z - AIRSTRIP_CENTER.z) < AIRSTRIP_CENTER.halfWid + 35
  ) {
    return true;
  }
  return false;
}

/**
 * Creates a strictly periodic, zero-mean multi-frequency sedimentary micro-bump texture
 * (mathematically seamless across U/V with zero rectangular tile shading gradients).
 */
export function createTerrainDetailTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const waves: [number, number, number, number][] = [
    [2, 3, 0.4, 9.0],
    [-3, 2, 1.7, 8.2],
    [5, -4, 2.9, 6.8],
    [4, 6, 0.8, 6.2],
    [-7, 5, 4.1, 5.2],
    [8, -7, 1.2, 4.6],
    [11, 9, 3.6, 3.8],
    [-13, -8, 2.1, 3.4],
    [17, -14, 5.0, 2.8],
    [-19, 15, 0.5, 2.5],
    [25, 21, 1.9, 2.1],
    [-29, 23, 3.3, 1.8],
    [37, -31, 4.7, 1.5],
    [-43, -37, 0.9, 1.3],
  ];

  const tau = Math.PI * 2;
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      let sum = 0;
      for (let w = 0; w < waves.length; w++) {
        const [fx, fy, phase, amp] = waves[w];
        sum += Math.sin(tau * (fx * u + fy * v) + phase) * amp;
      }
      const val = Math.max(0, Math.min(255, Math.round(128 + sum)));
      const idx = (py * size + px) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(240, 240);
  return tex;
}

export function createSoftGlowTexture(
  innerColor = 'rgba(255,248,232,1)',
  midColor = 'rgba(255,170,64,0.48)',
  outerColor = 'rgba(255,95,20,0)'
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.24, midColor);
  grad.addColorStop(0.62, 'rgba(255,120,30,0.14)');
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const baseGrad = ctx.createRadialGradient(half, half, 4, half, half, half * 0.94);
  baseGrad.addColorStop(0, 'rgba(242,245,250,0.28)');
  baseGrad.addColorStop(0.45, 'rgba(205,212,224,0.16)');
  baseGrad.addColorStop(0.8, 'rgba(165,174,188,0.05)');
  baseGrad.addColorStop(1, 'rgba(145,155,170,0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 18; i++) {
    const s1 = Math.sin(i * 19.37 + 0.7) * 43758.5453;
    const s2 = Math.sin(i * 73.11 + 1.9) * 43758.5453;
    const s3 = Math.sin(i * 41.83 + 3.1) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);

    const a = r1 * Math.PI * 2;
    const dist = r2 * 22;
    const ox = half + Math.cos(a) * dist;
    const oy = half + Math.sin(a) * dist;
    const rad = 22 + r3 * 24;
    const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, rad);
    g.addColorStop(0, 'rgba(248,250,252,0.16)');
    g.addColorStop(0.5, 'rgba(210,216,226,0.08)');
    g.addColorStop(1, 'rgba(160,170,185,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVolumetricCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const baseGrad = ctx.createRadialGradient(half, half * 0.96, 6, half, half, half * 0.92);
  baseGrad.addColorStop(0, 'rgba(255,255,255,0.82)');
  baseGrad.addColorStop(0.35, 'rgba(244,248,255,0.58)');
  baseGrad.addColorStop(0.68, 'rgba(222,232,246,0.22)');
  baseGrad.addColorStop(1, 'rgba(205,218,236,0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 34; i++) {
    const s1 = Math.sin(i * 23.71 + 0.4) * 43758.5453;
    const s2 = Math.sin(i * 67.33 + 1.7) * 43758.5453;
    const s3 = Math.sin(i * 43.19 + 2.9) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);

    const a = r1 * Math.PI * 2;
    const dist = (0.08 + r2 * 0.84) * (half * 0.44);
    const ox = half + Math.cos(a) * dist;
    const oy = half * 0.95 + Math.sin(a) * dist * 0.72;
    const maxAllowedRad = Math.max(14, half * 0.94 - Math.hypot(ox - half, oy - half));
    const rad = Math.min(maxAllowedRad, 28 + r3 * 36);
    const g = ctx.createRadialGradient(ox, oy - rad * 0.14, 2, ox, oy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.5, 'rgba(240,246,255,0.18)');
    g.addColorStop(1, 'rgba(215,228,244,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Radial organic charred blast crater decal with scorched ash rim & soot streaks
 * (replaces flat solid black discs on terrain impacts).
 */
export function createScorchCraterTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half * 0.94);
  grad.addColorStop(0, 'rgba(10,11,14,0.92)');
  grad.addColorStop(0.28, 'rgba(22,20,18,0.82)');
  grad.addColorStop(0.54, 'rgba(42,36,30,0.48)');
  grad.addColorStop(0.78, 'rgba(62,53,42,0.16)');
  grad.addColorStop(1, 'rgba(60,50,40,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Radial ejecta soot rays
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + Math.sin(i * 7.3) * 0.14;
    const rLen = half * (0.58 + ((i * 13) % 7) * 0.055);
    const w = 1.6 + (i % 3) * 1.1;
    const gRay = ctx.createLinearGradient(
      half,
      half,
      half + Math.cos(a) * rLen,
      half + Math.sin(a) * rLen
    );
    gRay.addColorStop(0, 'rgba(15,14,13,0.45)');
    gRay.addColorStop(0.55, 'rgba(35,30,25,0.22)');
    gRay.addColorStop(1, 'rgba(35,30,25,0)');
    ctx.strokeStyle = gRay;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(half + Math.cos(a) * 6, half + Math.sin(a) * 6);
    ctx.lineTo(half + Math.cos(a) * rLen, half + Math.sin(a) * rLen);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTerrainRingGeometry(
  innerR: number,
  outerR: number,
  segments = 72
): THREE.BufferGeometry {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

export function updateTerrainRingGeometry(
  geo: THREE.BufferGeometry,
  innerR: number,
  outerR: number,
  cx: number,
  cz: number,
  yOffset = 0.6,
  localToCenter = false,
  baseY = 0,
  heightLookup: (x: number, z: number) => number = getTerrainHeight
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const segments = pos.count / 2 - 1;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const ixWorld = cx + cos * innerR;
    const izWorld = cz + sin * innerR;
    const iyWorld = Math.max(SEA_LEVEL, heightLookup(ixWorld, izWorld)) + yOffset;

    const oxWorld = cx + cos * outerR;
    const ozWorld = cz + sin * outerR;
    const oyWorld = Math.max(SEA_LEVEL, heightLookup(oxWorld, ozWorld)) + yOffset;

    const vi = i * 2;
    if (localToCenter) {
      pos.setXYZ(vi, cos * innerR, iyWorld - baseY, sin * innerR);
      pos.setXYZ(vi + 1, cos * outerR, oyWorld - baseY, sin * outerR);
    } else {
      pos.setXYZ(vi, ixWorld, iyWorld, izWorld);
      pos.setXYZ(vi + 1, oxWorld, oyWorld, ozWorld);
    }
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
}

function buildRoadRibbonGeometry(
  waypoints: [number, number][],
  halfWidth: number,
  yOffset = 0.24,
  sampleGroundY?: (x: number, z: number) => number,
  smoothLongitudinal = true
): { geometry: THREE.BufferGeometry; centerPoints: THREE.Vector3[]; groundDiffs: number[] } {
  const rawPts: THREE.Vector3[] = waypoints.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
  const curve = new THREE.CatmullRomCurve3(rawPts, false, 'catmullrom', 0.35);
  const totalLen = curve.getLength();
  const sampleCount = Math.max(24, Math.ceil(totalLen / 4.5));
  const centerPoints = curve.getSpacedPoints(sampleCount);

  const groundHeightAt = (gx: number, gz: number): number => {
    const analytical = getTerrainHeight(gx, gz);
    const meshY = sampleGroundY ? sampleGroundY(gx, gz) : analytical;
    return Math.max(SEA_LEVEL + 0.25, analytical, meshY);
  };

  const rawCenterY = new Float32Array(sampleCount + 1);
  const smoothCenterY = new Float32Array(sampleCount + 1);
  for (let i = 0; i <= sampleCount; i++) {
    rawCenterY[i] = groundHeightAt(centerPoints[i].x, centerPoints[i].z);
    smoothCenterY[i] = rawCenterY[i];
  }

  // Smooth longitudinal bumps along highways so roads glide gracefully over mountain passes & bridges
  if (smoothLongitudinal && sampleCount > 6) {
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < sampleCount; i++) {
        const avg = (smoothCenterY[i - 1] + smoothCenterY[i] * 2 + smoothCenterY[i + 1]) * 0.25;
        smoothCenterY[i] = Math.max(rawCenterY[i], avg);
      }
    }
  }

  const positions = new Float32Array((sampleCount + 1) * 2 * 3);
  const indices: number[] = [];
  const groundDiffs: number[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const p = centerPoints[i];
    const prev = centerPoints[Math.max(0, i - 1)];
    const next = centerPoints[Math.min(sampleCount, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    const rx = -tz / tLen;
    const rz = tx / tLen;

    const lx = p.x - rx * halfWidth;
    const lz = p.z - rz * halfWidth;
    const rxp = p.x + rx * halfWidth;
    const rzp = p.z + rz * halfWidth;

    const baseGround = rawCenterY[i];
    const roadSurface = Math.max(smoothCenterY[i], baseGround);
    const cy = roadSurface + yOffset;
    const ly = Math.max(groundHeightAt(lx, lz) + yOffset, cy - 0.1);
    const ry = Math.max(groundHeightAt(rxp, rzp) + yOffset, cy - 0.1);
    const edgeY = Math.max(cy, ly, ry);
    p.y = edgeY;
    groundDiffs.push(edgeY - baseGround);

    const vi = i * 6;
    positions[vi] = lx;
    positions[vi + 1] = Math.max(ly, edgeY - 0.08);
    positions[vi + 2] = lz;

    positions[vi + 3] = rxp;
    positions[vi + 4] = Math.max(ry, edgeY - 0.08);
    positions[vi + 5] = rzp;

    if (i < sampleCount) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, centerPoints, groundDiffs };
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-4) return (px - ax) ** 2 + (pz - az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return (px - cx) ** 2 + (pz - cz) ** 2;
}

export function isPointNearRoad(
  segments: [number, number, number, number][],
  x: number,
  z: number,
  clearance: number
): boolean {
  const cSq = clearance * clearance;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (pointToSegmentDistSq(x, z, s[0], s[1], s[2], s[3]) < cSq) return true;
  }
  return false;
}

function createCoastalOceanGeometry(
  innerHalfSize = 16500,
  innerSegs = 260,
  outerRadius = 108000
): THREE.BufferGeometry {
  // Dense Cartesian bathymetry grid covering the circular continent, bays, harbor, lake, and bastions,
  // joined smoothly through 20 gradual outer rings to prevent curvature chord sag out to 250km.
  const outerRings = 20;
  const stride = innerSegs + 1;
  const gridVertCount = stride * stride;
  const perimCount = innerSegs * 4;
  const ringStride = perimCount + 1;
  const totalVerts = gridVertCount + outerRings * ringStride;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  for (let iz = 0; iz <= innerSegs; iz++) {
    const pz = warpTerrainCoord((iz / innerSegs) * 2 - 1, innerHalfSize);
    for (let ix = 0; ix <= innerSegs; ix++) {
      const px = warpTerrainCoord((ix / innerSegs) * 2 - 1, innerHalfSize);
      const vi = iz * stride + ix;
      positions[vi * 3] = px;
      positions[vi * 3 + 1] = 0;
      positions[vi * 3 + 2] = pz;
      normals[vi * 3 + 1] = 1;
    }
  }

  for (let iz = 0; iz < innerSegs; iz++) {
    for (let ix = 0; ix < innerSegs; ix++) {
      const i00 = iz * stride + ix;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      indices.push(i00, i01, i10, i10, i01, i11);
    }
  }

  const perimInnerIndices: number[] = [];
  for (let iz = 0; iz < innerSegs; iz++) perimInnerIndices.push(iz * stride);
  for (let ix = 0; ix < innerSegs; ix++) perimInnerIndices.push(innerSegs * stride + ix);
  for (let iz = innerSegs; iz > 0; iz--) perimInnerIndices.push(iz * stride + innerSegs);
  for (let ix = innerSegs; ix > 0; ix--) perimInnerIndices.push(ix);

  const circleBaseR = innerHalfSize * 1.43;
  for (let rIdx = 0; rIdx < outerRings; rIdx++) {
    const ringT = (rIdx + 1) / outerRings;
    const smoothCurveT = Math.pow(ringT, 2.25);
    const circleBlend = Math.min(1, ringT * 3.4);
    const smoothCircle = circleBlend * circleBlend * (3 - 2 * circleBlend);
    const ringStart = gridVertCount + rIdx * ringStride;

    for (let k = 0; k <= perimCount; k++) {
      const innerIdx = perimInnerIndices[k % perimCount];
      const px = positions[innerIdx * 3];
      const pz = positions[innerIdx * 3 + 2];
      const baseLen = Math.hypot(px, pz) || 1;
      const targetR = circleBaseR + (outerRadius - circleBaseR) * smoothCurveT;
      const squareR = baseLen + (outerRadius - baseLen) * smoothCurveT * 0.42;
      const r = Math.max(baseLen + (rIdx + 1) * 900, squareR + (targetR - squareR) * smoothCircle);
      const vi = ringStart + k;
      positions[vi * 3] = (px / baseLen) * r;
      positions[vi * 3 + 1] = 0;
      positions[vi * 3 + 2] = (pz / baseLen) * r;
      normals[vi * 3 + 1] = 1;
    }

    for (let k = 0; k < perimCount; k++) {
      const p0 =
        rIdx === 0 ? perimInnerIndices[k] : gridVertCount + (rIdx - 1) * ringStride + k;
      const p1 =
        rIdx === 0
          ? perimInnerIndices[(k + 1) % perimCount]
          : gridVertCount + (rIdx - 1) * ringStride + k + 1;
      const q0 = ringStart + k;
      const q1 = ringStart + k + 1;
      indices.push(p0, q0, p1, p1, q0, q1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Smooth symmetric cubic coordinate warp: concentrates high triangle resolution in the
 * central coastal city, bay, harbor, airstrip & highway zone while spanning 44km smoothly.
 */
function warpTerrainCoord(u: number, halfSize: number): number {
  return (0.22 * u + 0.78 * u * u * u) * halfSize;
}

function unwarpTerrainCoord(worldCoord: number, halfSize: number): number {
  const target = Math.max(-1, Math.min(1, worldCoord / halfSize));
  let u = Math.cbrt(target) * 0.65 + target * 0.35;
  for (let i = 0; i < 5; i++) {
    const f = 0.78 * u * u * u + 0.22 * u - target;
    const df = 2.34 * u * u + 0.22;
    u -= f / df;
  }
  return Math.max(-1, Math.min(1, u));
}

/**
 * Builds the 44km organic 360-degree island & outer archipelago theatre: warped high-detail terrain,
 * animated shoreline-surf ocean shader, upgraded urban cities with street grids & integrated defenses,
 * harbor port & breakwater, sculpted ships, lighthouse, tactical airstrip, wind turbines, and forests.
 */
export function buildWorldEnvironment(
  scene: THREE.Object3D,
  maxAnisotropy: number
): WorldEnvironment {
  const detailTex = createTerrainDetailTexture();
  detailTex.anisotropy = maxAnisotropy;
  detailTex.repeat.set(260, 260);

  // 1. High-Resolution 64km Continent Terrain Mesh (warped triangle density concentrated in operational core)
  const segs = 360;
  const halfTerrain = VISUAL_TERRAIN_SIZE * 0.5;
  const geo = new THREE.PlaneGeometry(VISUAL_TERRAIN_SIZE, VISUAL_TERRAIN_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const gridStride = segs + 1;
  const gridHeights = new Float32Array(pos.count);
  const colors = new Float32Array(pos.count * 3);

  const cAbyss = new THREE.Color('#061d3d');
  const cLagoon = new THREE.Color('#3f5848');
  const cWetSand = new THREE.Color('#736149');
  const cBeach = new THREE.Color('#b9a379');
  const cValley = new THREE.Color('#39632c');
  const cMeadow = new THREE.Color('#53723b');
  const cScrub = new THREE.Color('#6b6a44');
  const cRock = new THREE.Color('#6c6358');
  const cBasalt = new THREE.Color('#4d4945');
  const cHighland = new THREE.Color('#837868');
  const cSnow = new THREE.Color('#9eb0c4');
  const cCityPad = new THREE.Color('#525452');
  const cAirbasePad = new THREE.Color('#474c54');
  const tmpColor = new THREE.Color();

  for (let iz = 0; iz <= segs; iz++) {
    const uZ = (iz / segs) * 2 - 1;
    const z = warpTerrainCoord(uZ, halfTerrain);
    for (let ix = 0; ix <= segs; ix++) {
      const i = iz * gridStride + ix;
      const uX = (ix / segs) * 2 - 1;
      const x = warpTerrainCoord(uX, halfTerrain);
      const y = getTerrainHeight(x, z);
      // Sink outer deep-sea abyss well below planetary curvature chord tolerances while leaving coastal depths exact
      const meshY = y < -24 ? y - Math.min(140, (-y - 24) * 5.0) : y;
      pos.setXYZ(i, x, meshY, z);
      gridHeights[i] = y;

      const slope = getTerrainSlope(x, z);
      const distCity = Math.hypot(x - CITY_CENTER.x, z - CITY_CENTER.z);
      const distSouthTown = Math.hypot(x - SOUTH_TOWN_CENTER.x, z - SOUTH_TOWN_CENTER.z);
      const distEastTown = Math.hypot(x - EAST_TOWN_CENTER.x, z - EAST_TOWN_CENTER.z);
      const distNorthTown = Math.hypot(x - NORTH_TOWN_CENTER.x, z - NORTH_TOWN_CENTER.z);
      const distEastFrontier = Math.hypot(
        x - EAST_FRONTIER_CENTER.x,
        z - EAST_FRONTIER_CENTER.z
      );
      const inAirbase =
        Math.abs(x - AIRSTRIP_CENTER.x) < AIRSTRIP_CENTER.halfLen + 32 &&
        Math.abs(z - AIRSTRIP_CENTER.z) < AIRSTRIP_CENTER.halfWid + 32;

      // Volcanic outer island basalt influence
      let outerBasaltFactor = 0;
      for (const outer of OUTER_LAUNCH_ISLANDS) {
        const dOuter = Math.hypot(x - outer.x, z - outer.z);
        if (dOuter < outer.radius * 1.1) {
          outerBasaltFactor = Math.max(outerBasaltFactor, 1 - dOuter / (outer.radius * 1.1));
        }
      }

      if (y < -4.5) {
        const abyssT = Math.min(1, (-y - 4.5) / 14.0);
        tmpColor.copy(cLagoon).lerp(cAbyss, abyssT);
      } else if (y < -0.6) {
        tmpColor.copy(cWetSand).lerp(cLagoon, Math.min(1, (-y - 0.6) / 3.9));
      } else if (y < 0.8) {
        tmpColor.copy(cWetSand);
      } else if (y < 4.9) {
        tmpColor.copy(cWetSand).lerp(cBeach, (y - 0.8) / 4.1);
      } else if (
        distCity < 176 ||
        distSouthTown < 158 ||
        distEastTown < 152 ||
        distNorthTown < 160 ||
        distEastFrontier < 164
      ) {
        tmpColor.copy(cCityPad);
      } else if (inAirbase) {
        tmpColor.copy(cAirbasePad);
      } else {
        if (y < 38) {
          tmpColor.copy(cValley).lerp(cMeadow, Math.max(0, (y - 4.9) / 33.1));
        } else if (y < 105) {
          tmpColor.copy(cMeadow).lerp(cScrub, Math.max(0, (y - 38) / 67));
        } else {
          tmpColor.copy(cScrub).lerp(cHighland, Math.min(1, (y - 105) / 170));
        }
        if (outerBasaltFactor > 0.05) {
          tmpColor.lerp(cBasalt, outerBasaltFactor * 0.55);
        }
        const rockBlend = Math.min(1, Math.max(0, (slope - 0.075) / 0.19));
        tmpColor.lerp(outerBasaltFactor > 0.35 ? cBasalt : cRock, rockBlend * 0.86);

        // Crisp alpine snow-dusted ridges above 215m (sheer cliff faces remain dark stone)
        if (y > 215 && slope < 0.24) {
          const snowAlt = Math.min(1, (y - 215) / 85);
          const snowFlat = 1 - Math.max(0, (slope - 0.08) / 0.16);
          tmpColor.lerp(cSnow, snowAlt * snowFlat * 0.78);
        }

        if (distCity < 252) {
          const edge = 1 - Math.max(0, Math.min(1, (distCity - 176) / 76));
          tmpColor.lerp(cCityPad, edge * 0.74);
        } else if (distSouthTown < 220) {
          const edge = 1 - Math.max(0, Math.min(1, (distSouthTown - 158) / 62));
          tmpColor.lerp(cCityPad, edge * 0.7);
        } else if (distEastTown < 214) {
          const edge = 1 - Math.max(0, Math.min(1, (distEastTown - 152) / 62));
          tmpColor.lerp(cCityPad, edge * 0.7);
        } else if (distNorthTown < 228) {
          const edge = 1 - Math.max(0, Math.min(1, (distNorthTown - 160) / 68));
          tmpColor.lerp(cCityPad, edge * 0.7);
        } else if (distEastFrontier < 232) {
          const edge = 1 - Math.max(0, Math.min(1, (distEastFrontier - 164) / 68));
          tmpColor.lerp(cCityPad, edge * 0.7);
        }
      }

      const macro =
        Math.sin(x * 0.0072 + z * 0.0054) * Math.cos(z * 0.0065 - x * 0.0046) * 0.025;
      colors[i * 3] = Math.max(0, Math.min(1, tmpColor.r + macro));
      colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpColor.g + macro * 0.9));
      colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpColor.b + macro * 0.8));
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // Exact triangle-interpolated height of the non-uniform warped terrain mesh at (x, z)
  const sampleRenderedTerrainY = (x: number, z: number): number => {
    const uX = unwarpTerrainCoord(x, halfTerrain);
    const uZ = unwarpTerrainCoord(z, halfTerrain);
    const gx = Math.max(0, Math.min(segs - 1e-4, (uX * 0.5 + 0.5) * segs));
    const gz = Math.max(0, Math.min(segs - 1e-4, (uZ * 0.5 + 0.5) * segs));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const h00 = gridHeights[iz * gridStride + ix];
    const h10 = gridHeights[iz * gridStride + ix + 1];
    const h01 = gridHeights[(iz + 1) * gridStride + ix];
    const h11 = gridHeights[(iz + 1) * gridStride + ix + 1];
    if (fx + fz <= 1) {
      return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
  };

  const uSharedCurvature = { value: 0.0 };
  const uOceanTime = { value: 0.0 };
  const uOceanSunDir = { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() };
  const uOceanDaylight = { value: 1.0 };
  const uOceanDetail = { value: 1.0 };

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.89,
    metalness: 0.02,
    envMapIntensity: 0.14,
    bumpMap: detailTex,
    bumpScale: 0.58,
  });
  terrainMat.userData.uCurvature = uSharedCurvature;
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCurvature = uSharedCurvature;
    shader.vertexShader =
      `uniform float uCurvature;
      varying vec3 vTerrWorldPos;
      varying vec3 vTerrNormal;
      varying vec3 vTerrAxisX;
      varying vec3 vTerrAxisZ;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vTerrNormal = normal;
        vTerrAxisX = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        vTerrAxisZ = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrWorldPos = transformed;
        float rTerrCurve = length(transformed.xz);
        float terrExcess = max(0.0, rTerrCurve - 44000.0);
        transformed.y -= uCurvature * (terrExcess * terrExcess) * 0.0000018;`
      );

    shader.fragmentShader =
      `varying vec3 vTerrWorldPos;
      varying vec3 vTerrNormal;
      varying vec3 vTerrAxisX;
      varying vec3 vTerrAxisZ;

      float coastHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec3 coastNoiseGrad(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        vec2 du = 6.0 * f * (1.0 - f);
        float a = coastHash(i);
        float b = coastHash(i + vec2(1.0, 0.0));
        float c = coastHash(i + vec2(0.0, 1.0));
        float d = coastHash(i + vec2(1.0, 1.0));
        float k1 = b - a;
        float k2 = c - a;
        float k3 = a - b - c + d;
        float val = a + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
        vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
        return vec3(val, grad);
      }\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float camTerrD = length(vViewPosition);
        float detailStrataFade = 1.0 - smoothstep(5500.0, 26000.0, camTerrD);
        float closeGrainFade = 1.0 - smoothstep(800.0, 4600.0, camTerrD);
        vec2 cMicroGrad = vec2(0.0);
        if (detailStrataFade > 0.01) {
          vec2 cXz = vTerrWorldPos.xz;
          vec3 cg1 = coastNoiseGrad(cXz * 0.022 + vec2(4.2, -7.1));
          vec3 cg2 = closeGrainFade > 0.01 ? coastNoiseGrad(cXz * 0.15 + vec2(-18.4, 9.7)) : vec3(0.5, 0.0, 0.0);
          float slopeT = clamp(1.0 - vTerrNormal.y, 0.0, 1.0);
          float cliffMask = smoothstep(0.05, 0.28, slopeT);
          float cliffStrata = sin(vTerrWorldPos.y * 0.78 + cg1.x * 3.8 + cg2.x * 1.4);
          float strataBoost = 1.0 + cliffStrata * 0.15 * cliffMask * detailStrataFade + (cg1.x - 0.5) * 0.14 * detailStrataFade;
          float organicGrain = (cg2.x - 0.5) * 0.16 * closeGrainFade;
          diffuseColor.rgb *= strataBoost * (1.0 + organicGrain);
          cMicroGrad = (
            cg1.yz * (0.022 * 8.5 * detailStrataFade) +
            cg2.yz * (0.15 * 2.4 * closeGrainFade)
          ) * (0.55 + 0.85 * cliffMask);
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 nCoastPerturb = normal - vTerrAxisX * cMicroGrad.x - vTerrAxisZ * cMicroGrad.y;
        normal = dot(nCoastPerturb, nCoastPerturb) > 0.0001 ? normalize(nCoastPerturb) : normal;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetShore = 1.0 - smoothstep(0.0, 2.2, vTerrWorldPos.y);
        roughnessFactor = mix(roughnessFactor, 0.34, wetShore * 0.75);`
      );
  };
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'terrain';
  terrainMesh.matrixAutoUpdate = false;
  terrainMesh.updateMatrix();
  scene.add(terrainMesh);

  // 2. Real-Time Coastal Ocean Grid (high-res 260-seg bathymetry across 92km + outer deep apron to 250km)
  const oceanGridHalf = 46000;
  const waterGeo = createCoastalOceanGeometry(oceanGridHalf, 260, 250000);
  const wPos = waterGeo.attributes.position;
  const wColors = new Float32Array(wPos.count * 3);
  const wDepths = new Float32Array(wPos.count);
  const cDeep = new THREE.Color('#06244d');
  const cMidSea = new THREE.Color('#0d4874');
  const cShallow = new THREE.Color('#1f93a8');
  const cSurf = new THREE.Color('#6ad0d9');
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    if (Math.abs(wx) > oceanGridHalf + 1 || Math.abs(wz) > oceanGridHalf + 1) {
      tmpColor.copy(cDeep);
      wDepths[i] = 32.0;
    } else {
      const groundY = getTerrainHeight(wx, wz);
      const depth = Math.max(0, SEA_LEVEL - groundY);
      wDepths[i] = depth;
      if (depth < 1.8) {
        tmpColor.copy(cSurf).lerp(cShallow, depth / 1.8);
      } else if (depth < 8.4) {
        tmpColor.copy(cShallow).lerp(cMidSea, (depth - 1.8) / 6.6);
      } else {
        const deepT = Math.min(1, (depth - 8.4) / 15.0);
        tmpColor.copy(cMidSea).lerp(cDeep, deepT);
      }
    }
    wColors[i * 3] = tmpColor.r;
    wColors[i * 3 + 1] = tmpColor.g;
    wColors[i * 3 + 2] = tmpColor.b;
  }
  waterGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));
  waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(wDepths, 1));

  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.08,
    envMapIntensity: 0.36,
  });
  waterMat.userData.uCurvature = uSharedCurvature;
  waterMat.userData.uTime = uOceanTime;
  waterMat.userData.uSunDir = uOceanSunDir;
  waterMat.userData.uDaylight = uOceanDaylight;
  waterMat.userData.uDetail = uOceanDetail;
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCurvature = uSharedCurvature;
    shader.uniforms.uTime = uOceanTime;
    shader.uniforms.uSunDir = uOceanSunDir;
    shader.uniforms.uDaylight = uOceanDaylight;
    shader.uniforms.uDetail = uOceanDetail;
    shader.vertexShader =
      `uniform float uCurvature;
      attribute float aWaterDepth;
      varying vec3 vOceanWorldPos;
      varying float vWaterDepth;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vOceanWorldPos = position;
        vWaterDepth = aWaterDepth;
        float rNormCurve = length(position.xz);
        if (rNormCurve > 44000.0 && uCurvature > 0.001) {
          float slopeMag = uCurvature * (rNormCurve - 44000.0) * 0.0000036;
          objectNormal = normalize(vec3((position.x / rNormCurve) * slopeMag, 1.0, (position.z / rNormCurve) * slopeMag));
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float rOceanCurve = length(transformed.xz);
        float curveExcess = max(0.0, rOceanCurve - 44000.0);
        transformed.y -= uCurvature * (curveExcess * curveExcess) * 0.0000018;`
      );

    shader.fragmentShader =
      `uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uDaylight;
      uniform float uDetail;
      varying vec3 vOceanWorldPos;
      varying float vWaterDepth;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float camOceanDist = length(vViewPosition);
      float detailFade = (1.0 - smoothstep(3200.0, 16500.0, camOceanDist)) * uDetail;
      float fineFade = (1.0 - smoothstep(700.0, 4200.0, camOceanDist)) * uDetail;
      vec2 wp = vOceanWorldPos.xz;
      if (detailFade > 0.02) {
        // Non-collinear directional swell + filtered fine chop (eliminates concentric bay moire rings)
        float w1 = sin(wp.x * 0.041 + wp.y * 0.029 + uTime * 1.15);
        float w2 = cos(wp.x * 0.067 - wp.y * 0.053 - uTime * 1.48);
        float w3 = sin(-wp.x * 0.119 + wp.y * 0.097 + uTime * 1.92) * fineFade;
        float w4 = cos(wp.x * 0.193 + wp.y * 0.167 - uTime * 2.35) * fineFade;
        vec3 waveN = normalize(vec3(
          (w1 * 0.026 + w2 * 0.021 + w3 * 0.015 + w4 * 0.010) * detailFade,
          1.0,
          (w2 * 0.024 - w1 * 0.020 + w3 * 0.016 - w4 * 0.011) * detailFade
        ));

        vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
        vec3 halfVec = normalize(normalize(uSunDir) + viewDirW);
        float spec = pow(max(0.0, dot(waveN, halfVec)), 52.0) * (0.14 + uDaylight * 0.42) * detailFade;
        float skyFresnel = pow(1.0 - max(0.0, dot(waveN, viewDirW)), 3.4) * (0.08 + uDaylight * 0.14) * detailFade;

        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.69, 0.88), skyFresnel);
        diffuseColor.rgb += vec3(0.98, 0.94, 0.84) * spec * 0.58;

        if (vWaterDepth > 0.01 && vWaterDepth < 2.8) {
          float shoreBand = 1.0 - smoothstep(0.05, 2.5, vWaterDepth);
          float surfWave = 0.5 + 0.5 * sin(vWaterDepth * 5.2 - uTime * 2.1 + wp.x * 0.027 + wp.y * 0.023);
          float foamBreak = smoothstep(0.34, 0.86, surfWave * 0.72 + shoreBand * 0.58);
          float foamBright = mix(0.24, 0.84, uDaylight);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(foamBright, foamBright * 1.03, foamBright * 1.06), shoreBand * foamBreak * 0.60 * detailFade);
        }
      }`
    );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = SEA_LEVEL;
  waterMesh.matrixAutoUpdate = false;
  waterMesh.updateMatrix();
  scene.add(waterMesh);

  // 3. Integrated Island Road & Urban Avenue Network (merged draw calls + viaduct bridge piers)
  const cityGroup = new THREE.Group();
  const baseH = getTerrainHeight(CITY_CENTER.x, CITY_CENTER.z);

  const roadDefs: { waypoints: [number, number][]; stepMeters: number; halfWidth?: number; smooth?: boolean }[] = [
    // Capital City Cross-Boulevards & Harbor Waterfront Promenade
    {
      waypoints: [
        [CITY_CENTER.x - 165, CITY_CENTER.z + 5],
        [CITY_CENTER.x - 95, CITY_CENTER.z + 5],
        [CITY_CENTER.x + 15, CITY_CENTER.z + 5],
        [CITY_CENTER.x + 155, CITY_CENTER.z + 5],
      ],
      stepMeters: 4,
      halfWidth: 4.1,
      smooth: false,
    },
    {
      waypoints: [
        [CITY_CENTER.x + 5, CITY_CENTER.z - 155],
        [CITY_CENTER.x + 5, CITY_CENTER.z - 75],
        [CITY_CENTER.x + 5, CITY_CENTER.z + 5],
        [CITY_CENTER.x + 5, CITY_CENTER.z + 155],
      ],
      stepMeters: 4,
      halfWidth: 4.1,
      smooth: false,
    },
    // City <-> Forward Battery 1 Defense Sector Road
    {
      waypoints: [
        [CITY_CENTER.x + 15, CITY_CENTER.z + 5],
        [-35, 72],
        [45, 96],
        [94, 110],
      ],
      stepMeters: 4,
      halfWidth: 3.3,
    },
    // City <-> Forward Battery 2 Defense Sector Road
    {
      waypoints: [
        [CITY_CENTER.x + 5, CITY_CENTER.z - 95],
        [-115, -108],
        [-68, -155],
        [-49, -172],
      ],
      stepMeters: 4,
      halfWidth: 3.3,
    },
    // Trans-Island Mountain Pass Highway: City -> Valley -> East Highland Citadel
    {
      waypoints: [
        [CITY_CENTER.x + 145, CITY_CENTER.z + 8],
        [240, 175],
        [860, 225],
        [1720, 295],
        [2580, 340],
        [3380, -195],
        [4040, -960],
        [EAST_TOWN_CENTER.x - 115, EAST_TOWN_CENTER.z + 75],
        [EAST_TOWN_CENTER.x + 95, EAST_TOWN_CENTER.z - 65],
      ],
      stepMeters: 10,
      halfWidth: 3.8,
      smooth: true,
    },
    // East Town Cross Street & Defense Battery Spur
    {
      waypoints: [
        [EAST_TOWN_CENTER.x - 115, EAST_TOWN_CENTER.z - 75],
        [EAST_TOWN_CENTER.x, EAST_TOWN_CENTER.z],
        [EAST_TOWN_CENTER.x + 110, EAST_TOWN_CENTER.z + 70],
      ],
      stepMeters: 4,
      halfWidth: 3.3,
      smooth: false,
    },
    {
      waypoints: [
        [EAST_TOWN_CENTER.x - 115, EAST_TOWN_CENTER.z + 75],
        [4132, -1255],
      ],
      stepMeters: 4,
      halfWidth: 3.1,
      smooth: false,
    },
    // Northern Coastal Highway: City -> Airbase
    {
      waypoints: [
        [CITY_CENTER.x + 5, CITY_CENTER.z - 145],
        [-280, -490],
        [-510, -1120],
        [-720, -1760],
        [AIRSTRIP_CENTER.x + 65, AIRSTRIP_CENTER.z - 45],
      ],
      stepMeters: 10,
      halfWidth: 3.6,
      smooth: true,
    },
    // Southern Bay Highway: City -> South Town Main Boulevard
    {
      waypoints: [
        [CITY_CENTER.x + 5, CITY_CENTER.z + 145],
        [-260, 620],
        [-520, 1320],
        [-840, 1920],
        [SOUTH_TOWN_CENTER.x + 15, SOUTH_TOWN_CENTER.z - 20],
        [SOUTH_TOWN_CENTER.x - 110, SOUTH_TOWN_CENTER.z + 85],
      ],
      stepMeters: 10,
      halfWidth: 3.7,
      smooth: true,
    },
    // South Town Cross Avenue & South Defense Sector Spur
    {
      waypoints: [
        [SOUTH_TOWN_CENTER.x - 110, SOUTH_TOWN_CENTER.z - 80],
        [SOUTH_TOWN_CENTER.x + 15, SOUTH_TOWN_CENTER.z - 20],
        [SOUTH_TOWN_CENTER.x + 115, SOUTH_TOWN_CENTER.z + 65],
      ],
      stepMeters: 4,
      halfWidth: 3.2,
      smooth: false,
    },
    {
      waypoints: [
        [SOUTH_TOWN_CENTER.x + 115, SOUTH_TOWN_CENTER.z - 95],
        [-872, 2120],
      ],
      stepMeters: 4,
      halfWidth: 3.0,
      smooth: false,
    },
    // Western City Boulevard -> Harbor Quay Apron
    {
      waypoints: [
        [CITY_CENTER.x - 155, CITY_CENTER.z + 5],
        [-352, 32],
      ],
      stepMeters: 4,
      halfWidth: 4.2,
      smooth: false,
    },
    // Capital Command S-400 Long-Range Battery Spur
    {
      waypoints: [
        [CITY_CENTER.x + 155, CITY_CENTER.z + 5],
        [240, -140],
        [320, -290],
      ],
      stepMeters: 5,
      halfWidth: 3.4,
      smooth: true,
    },
    // Eastern Express Highway: East Highland Citadel -> East Frontier Port
    {
      waypoints: [
        [EAST_TOWN_CENTER.x + 95, EAST_TOWN_CENTER.z - 65],
        [6400, -820],
        [9200, 120],
        [11400, 1080],
        [EAST_FRONTIER_CENTER.x - 125, EAST_FRONTIER_CENTER.z - 40],
        [EAST_FRONTIER_CENTER.x + 115, EAST_FRONTIER_CENTER.z + 40],
      ],
      stepMeters: 16,
      halfWidth: 3.9,
      smooth: true,
    },
    // East Frontier Cross Street & Forward S-400 Bastion Spur
    {
      waypoints: [
        [EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z - 125],
        [EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z],
        [EAST_FRONTIER_CENTER.x, EAST_FRONTIER_CENTER.z + 125],
      ],
      stepMeters: 4,
      halfWidth: 3.3,
      smooth: false,
    },
    {
      waypoints: [
        [EAST_FRONTIER_CENTER.x - 95, EAST_FRONTIER_CENTER.z - 40],
        [13180, 1650],
      ],
      stepMeters: 4,
      halfWidth: 3.2,
      smooth: false,
    },
    // Northern Continental Highway: Airbase -> North Citadel
    {
      waypoints: [
        [AIRSTRIP_CENTER.x + 120, AIRSTRIP_CENTER.z - 40],
        [950, -3400],
        [3200, -5100],
        [4900, -6400],
        [NORTH_TOWN_CENTER.x - 115, NORTH_TOWN_CENTER.z + 85],
        [NORTH_TOWN_CENTER.x + 110, NORTH_TOWN_CENTER.z - 80],
      ],
      stepMeters: 16,
      halfWidth: 3.8,
      smooth: true,
    },
    // North Town Cross Street & S-400 Radar Spur
    {
      waypoints: [
        [NORTH_TOWN_CENTER.x - 110, NORTH_TOWN_CENTER.z - 80],
        [NORTH_TOWN_CENTER.x, NORTH_TOWN_CENTER.z],
        [NORTH_TOWN_CENTER.x + 110, NORTH_TOWN_CENTER.z + 80],
      ],
      stepMeters: 4,
      halfWidth: 3.3,
      smooth: false,
    },
    {
      waypoints: [
        [NORTH_TOWN_CENTER.x - 90, NORTH_TOWN_CENTER.z + 70],
        [6020, -7220],
      ],
      stepMeters: 4,
      halfWidth: 3.2,
      smooth: false,
    },
  ];

  const roadShoulderMat = new THREE.MeshStandardMaterial({
    color: '#5a564c',
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    color: '#303642',
    roughness: 0.86,
    metalness: 0.05,
    envMapIntensity: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const roadEdgeMat = new THREE.MeshBasicMaterial({
    color: '#c4b18e',
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const candidateStreetLights: THREE.Vector3[] = [];
  const allRoadSegments: [number, number, number, number][] = [];
  const shoulderGeos: THREE.BufferGeometry[] = [];
  const roadGeos: THREE.BufferGeometry[] = [];
  const stripeGeos: THREE.BufferGeometry[] = [];
  const bridgePiers: { x: number; y: number; z: number; h: number }[] = [];

  for (const road of roadDefs) {
    const { waypoints, stepMeters } = road;
    const hw = road.halfWidth ?? 3.55;
    const smoothRoad = road.smooth ?? true;
    const rawPts = waypoints.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
    const curve = new THREE.CatmullRomCurve3(rawPts, false, 'catmullrom', 0.35);
    const totalLen = curve.getLength();
    const resampled: [number, number][] = [];
    const count = Math.max(14, Math.min(340, Math.ceil(totalLen / stepMeters)));
    const pts = curve.getSpacedPoints(count);
    for (const pt of pts) resampled.push([pt.x, pt.z]);

    const { geometry: shoulderGeo } = buildRoadRibbonGeometry(
      resampled,
      hw + 1.35,
      0.22,
      sampleRenderedTerrainY,
      smoothRoad
    );
    shoulderGeos.push(shoulderGeo);

    const { geometry, centerPoints, groundDiffs } = buildRoadRibbonGeometry(
      resampled,
      hw,
      0.32,
      sampleRenderedTerrainY,
      smoothRoad
    );
    roadGeos.push(geometry);

    const stride = stepMeters > 6 ? 3 : 2;
    for (let s = 0; s < centerPoints.length - 1; s += stride) {
      const nextIdx = Math.min(centerPoints.length - 1, s + stride);
      allRoadSegments.push([
        centerPoints[s].x,
        centerPoints[s].z,
        centerPoints[nextIdx].x,
        centerPoints[nextIdx].z,
      ]);
    }

    const { geometry: stripGeo } = buildRoadRibbonGeometry(
      resampled,
      0.34,
      0.38,
      sampleRenderedTerrainY,
      smoothRoad
    );
    stripeGeos.push(stripGeo);

    // Bridge piers whenever smoothed highway bridges over a valley dip > 2.4m above ground
    for (let pIdx = 4; pIdx < centerPoints.length - 4; pIdx += 5) {
      const diff = groundDiffs[pIdx];
      if (diff > 2.4) {
        const cp = centerPoints[pIdx];
        bridgePiers.push({ x: cp.x, y: cp.y, z: cp.z, h: diff + 1.8 });
      }
    }

    const lampStep = stepMeters > 6 ? 12 : 5;
    for (let k = 3; k < centerPoints.length - 2; k += lampStep) {
      const p = centerPoints[k];
      const nearCity = Math.hypot(p.x - CITY_CENTER.x, p.z - CITY_CENTER.z) < 420;
      const nearSouth = Math.hypot(p.x - SOUTH_TOWN_CENTER.x, p.z - SOUTH_TOWN_CENTER.z) < 280;
      const nearEast = Math.hypot(p.x - EAST_TOWN_CENTER.x, p.z - EAST_TOWN_CENTER.z) < 270;
      const nearNorth = Math.hypot(p.x - NORTH_TOWN_CENTER.x, p.z - NORTH_TOWN_CENTER.z) < 280;
      const nearEastFrontier =
        Math.hypot(p.x - EAST_FRONTIER_CENTER.x, p.z - EAST_FRONTIER_CENTER.z) < 290;
      const nearAir = Math.hypot(p.x - AIRSTRIP_CENTER.x, p.z - AIRSTRIP_CENTER.z) < 340;
      if (!nearCity && !nearSouth && !nearEast && !nearNorth && !nearEastFrontier && !nearAir)
        continue;

      const pNext = centerPoints[Math.min(centerPoints.length - 1, k + 1)];
      const tx = pNext.x - p.x;
      const tz = pNext.z - p.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const side = (k / lampStep) % 2 === 0 ? 1 : -1;
      const lx = p.x + (-tz / tLen) * (hw + 1.1) * side;
      const lz = p.z + (tx / tLen) * (hw + 1.1) * side;
      const ly = Math.max(getTerrainHeight(lx, lz), sampleRenderedTerrainY(lx, lz));
      if (ly > SEA_LEVEL + 1.2) {
        candidateStreetLights.push(new THREE.Vector3(lx, ly, lz));
      }
    }
  }

  // Merge all road geometry layers into just 3 draw calls!
  const mergedShoulders = mergeGeometries(shoulderGeos, false);
  const mergedRoads = mergeGeometries(roadGeos, false);
  const mergedStripes = mergeGeometries(stripeGeos, false);
  shoulderGeos.forEach((g) => g.dispose());
  roadGeos.forEach((g) => g.dispose());
  stripeGeos.forEach((g) => g.dispose());

  if (mergedShoulders) {
    const mSh = new THREE.Mesh(mergedShoulders, roadShoulderMat);
    mSh.receiveShadow = true;
    mSh.matrixAutoUpdate = false;
    mSh.updateMatrix();
    cityGroup.add(mSh);
  }
  if (mergedRoads) {
    const mRd = new THREE.Mesh(mergedRoads, roadMat);
    mRd.receiveShadow = true;
    mRd.matrixAutoUpdate = false;
    mRd.updateMatrix();
    cityGroup.add(mRd);
  }
  if (mergedStripes) {
    const mSt = new THREE.Mesh(mergedStripes, roadEdgeMat);
    mSt.matrixAutoUpdate = false;
    mSt.updateMatrix();
    cityGroup.add(mSt);
  }

  if (bridgePiers.length > 0) {
    const pierGeo = new THREE.BoxGeometry(2.6, 1, 2.6);
    const pierMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.88, metalness: 0.08 });
    const piersMesh = new THREE.InstancedMesh(pierGeo, pierMat, bridgePiers.length);
    const pDummy = new THREE.Object3D();
    bridgePiers.forEach((bp, i) => {
      pDummy.position.set(bp.x, bp.y - bp.h * 0.5 - 0.1, bp.z);
      pDummy.scale.set(1, bp.h, 1);
      pDummy.updateMatrix();
      piersMesh.setMatrixAt(i, pDummy.matrix);
    });
    piersMesh.computeBoundingSphere();
    piersMesh.matrixAutoUpdate = false;
    piersMesh.updateMatrix();
    cityGroup.add(piersMesh);
  }

  // 4. Upgraded Structured Cities, Plazas, Towers & Integrated Air-Defense Compounds
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 64;
  winCanvas.height = 64;
  const wCtx = winCanvas.getContext('2d')!;
  wCtx.fillStyle = '#080b12';
  wCtx.fillRect(0, 0, 64, 64);
  for (let wy = 6; wy < 58; wy += 9) {
    for (let wx = 4; wx < 60; wx += 8) {
      if ((wx * 7 + wy * 13) % 5 !== 0) {
        wCtx.fillStyle = (wx + wy) % 3 === 0 ? '#ffd085' : '#ff9e44';
        wCtx.fillRect(wx, wy, 4, 4);
      }
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  winTex.wrapS = THREE.RepeatWrapping;
  winTex.wrapT = THREE.RepeatWrapping;

  const glassWinCanvas = document.createElement('canvas');
  glassWinCanvas.width = 64;
  glassWinCanvas.height = 64;
  const gCtx = glassWinCanvas.getContext('2d')!;
  gCtx.fillStyle = '#09111f';
  gCtx.fillRect(0, 0, 64, 64);
  for (let wy = 4; wy < 60; wy += 8) {
    for (let wx = 3; wx < 61; wx += 10) {
      if ((wx * 11 + wy * 5) % 4 !== 0) {
        gCtx.fillStyle = (wx + wy) % 2 === 0 ? '#bae6fd' : '#fde68a';
        gCtx.fillRect(wx, wy, 6, 3);
      }
    }
  }
  const glassWinTex = new THREE.CanvasTexture(glassWinCanvas);
  glassWinTex.colorSpace = THREE.SRGBColorSpace;
  glassWinTex.wrapS = THREE.RepeatWrapping;
  glassWinTex.wrapT = THREE.RepeatWrapping;

  const plazaSlabMat = new THREE.MeshStandardMaterial({
    color: '#4c525d',
    roughness: 0.9,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Paved urban civic plaza terraces grounding each city cleanly onto its flat terrain pad
  const urbanPlazas: { x: number; z: number; r: number }[] = [
    { x: CITY_CENTER.x, z: CITY_CENTER.z, r: 158 },
    { x: SOUTH_TOWN_CENTER.x, z: SOUTH_TOWN_CENTER.z, r: 132 },
    { x: EAST_TOWN_CENTER.x, z: EAST_TOWN_CENTER.z, r: 128 },
    { x: NORTH_TOWN_CENTER.x, z: NORTH_TOWN_CENTER.z, r: 136 },
    { x: EAST_FRONTIER_CENTER.x, z: EAST_FRONTIER_CENTER.z, r: 140 },
  ];
  for (const pz of urbanPlazas) {
    const py = getTerrainHeight(pz.x, pz.z);
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(pz.r, pz.r + 6, 1.4, 24), plazaSlabMat);
    slab.position.set(pz.x, py - 0.56, pz.z);
    slab.receiveShadow = true;
    slab.matrixAutoUpdate = false;
    slab.updateMatrix();
    cityGroup.add(slab);
  }

  // Dedicated integrated defense perimeter pads (connect cities & batteries cleanly)
  const integratedBatteryPads: [number, number][] = [
    [110, 115],
    [-45, -185],
    [320, -290],
    [-855, 2115],
    [4115, -1245],
    [6020, -7220],
    [13180, 1650],
  ];
  const defenseWallMat = new THREE.MeshStandardMaterial({ color: '#585e68', roughness: 0.85, metalness: 0.12 });
  for (const [bx, bz] of integratedBatteryPads) {
    const by = getTerrainHeight(bx, bz);
    if (by < SEA_LEVEL + 2) continue;
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 18.5, 1.8, 12), plazaSlabMat);
    apron.position.set(bx, by - 0.72, bz);
    apron.receiveShadow = true;
    apron.matrixAutoUpdate = false;
    apron.updateMatrix();
    cityGroup.add(apron);

    // Subtle blast-revetment ring border facing outward
    const berm = new THREE.Mesh(
      new THREE.CylinderGeometry(17.2, 17.8, 0.9, 12, 1, true),
      defenseWallMat
    );
    berm.position.set(bx, by + 0.35, bz);
    berm.matrixAutoUpdate = false;
    berm.updateMatrix();
    cityGroup.add(berm);
  }

  const placedBuildings: { x: number; z: number; w: number; d: number; h: number; y: number; isGlassTower: boolean }[] = [];
  const radomeSites = [
    { x: CITY_CENTER.x + 22, z: CITY_CENTER.z - 22, scale: 1.0 },
    { x: SOUTH_TOWN_CENTER.x - 18, z: SOUTH_TOWN_CENTER.z + 18, scale: 0.75 },
    { x: EAST_TOWN_CENTER.x + 18, z: EAST_TOWN_CENTER.z - 18, scale: 0.78 },
    { x: NORTH_TOWN_CENTER.x + 20, z: NORTH_TOWN_CENTER.z - 18, scale: 0.82 },
    { x: EAST_FRONTIER_CENTER.x - 20, z: EAST_FRONTIER_CENTER.z + 18, scale: 0.85 },
  ];

  const settlementDefs = [
    { cx: CITY_CENTER.x, cz: CITY_CENTER.z, maxR: 148, gridRange: 6, pitch: 23, maxH: 34, towerCutoff: 22 },
    { cx: SOUTH_TOWN_CENTER.x, cz: SOUTH_TOWN_CENTER.z, maxR: 124, gridRange: 5, pitch: 24, maxH: 20, towerCutoff: 17 },
    { cx: EAST_TOWN_CENTER.x, cz: EAST_TOWN_CENTER.z, maxR: 120, gridRange: 5, pitch: 24, maxH: 19, towerCutoff: 16 },
    { cx: NORTH_TOWN_CENTER.x, cz: NORTH_TOWN_CENTER.z, maxR: 128, gridRange: 5, pitch: 24, maxH: 23, towerCutoff: 17 },
    { cx: EAST_FRONTIER_CENTER.x, cz: EAST_FRONTIER_CENTER.z, maxR: 132, gridRange: 5, pitch: 24, maxH: 25, towerCutoff: 18 },
  ];

  for (const town of settlementDefs) {
    for (let gx = -town.gridRange; gx <= town.gridRange; gx++) {
      for (let gz = -town.gridRange; gz <= town.gridRange; gz++) {
        // Leave central civic park / plaza clear right around intersection
        if (Math.abs(gx) === 0 && Math.abs(gz) === 0) continue;

        const idxSeed = Math.abs((gx + 13) * 31 + (gz + 17) * 19 + Math.round(town.cx * 0.1));
        const jitterX = Math.sin(idxSeed * 1.7) * 1.4;
        const jitterZ = Math.cos(idxSeed * 2.3) * 1.4;
        const bx = town.cx + gx * town.pitch + jitterX;
        const bz = town.cz + gz * town.pitch + jitterZ;

        const dist = Math.hypot(bx - town.cx, bz - town.cz);
        if (dist > town.maxR) continue;
        if (radomeSites.some((r) => Math.hypot(bx - r.x, bz - r.z) < 22)) continue;
        if (integratedBatteryPads.some(([px, pz]) => Math.hypot(bx - px, bz - pz) < 26)) continue;
        if (isPointNearRoad(allRoadSegments, bx, bz, 12.2)) continue;

        const by = getTerrainHeight(bx, bz);
        if (by < SEA_LEVEL + 3.2) continue;

        // Open scenic courtyard pocket gardens
        if ((Math.abs(gx * 5 + gz * 3) % 8) === 0 && dist > 38) continue;

        const w = 9.5 + ((idxSeed * 5) % 6.5);
        const d = 9.5 + ((idxSeed * 7) % 6.5);
        const coreFactor = Math.max(0.32, 1 - dist / (town.maxR + 24));
        const h = 8.5 + ((idxSeed * 13) % town.maxH) * coreFactor;
        const isGlassTower = h >= town.towerCutoff && (idxSeed % 3 !== 0);
        placedBuildings.push({ x: bx, z: bz, w, d, h, y: by, isGlassTower });
      }
    }
  }

  // Filter streetlamps strictly away from buildings, radomes, defense pads, and asphalt ribbon
  const streetLightsPositions = candidateStreetLights.filter((lp) => {
    if (isPointNearRoad(allRoadSegments, lp.x, lp.z, 3.85)) return false;
    if (radomeSites.some((r) => Math.hypot(lp.x - r.x, lp.z - r.z) < 10.5)) return false;
    if (integratedBatteryPads.some(([px, pz]) => Math.hypot(lp.x - px, lp.z - pz) < 19.5)) return false;
    for (const b of placedBuildings) {
      if (Math.abs(lp.x - b.x) < b.w * 0.68 + 1.5 && Math.abs(lp.z - b.z) < b.d * 0.68 + 1.5) {
        return false;
      }
    }
    return true;
  });

  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd584' });
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: '#ffbe55' });
  if (streetLightsPositions.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.2, 6);
    poleGeo.translate(0, 3.1, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#4a5361',
      roughness: 0.6,
      metalness: 0.5,
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, streetLightsPositions.length);

    const bulbGeo = new THREE.SphereGeometry(0.42, 6, 6);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, streetLightsPositions.length);

    const dummy = new THREE.Object3D();
    streetLightsPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.1, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 6.1, p.z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);
    });
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    poles.matrixAutoUpdate = false;
    poles.updateMatrix();
    bulbs.matrixAutoUpdate = false;
    bulbs.updateMatrix();
    cityGroup.add(poles, bulbs);
  }

  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  bGeo.translate(0, 0.5, 0);
  const buildingMat = new THREE.MeshStandardMaterial({
    color: '#9aa4b4',
    roughness: 0.72,
    metalness: 0.14,
    envMapIntensity: 0.28,
    emissive: '#f5a953',
    emissiveMap: winTex,
    emissiveIntensity: 0.45,
  });
  const glassTowerMat = new THREE.MeshStandardMaterial({
    color: '#6e849e',
    roughness: 0.32,
    metalness: 0.48,
    envMapIntensity: 0.45,
    emissive: '#93c5fd',
    emissiveMap: glassWinTex,
    emissiveIntensity: 0.42,
  });

  const civicBuildings = placedBuildings.filter((b) => !b.isGlassTower);
  const towerBuildings = placedBuildings.filter((b) => b.isGlassTower);

  const buildings = new THREE.InstancedMesh(bGeo, buildingMat, Math.max(1, civicBuildings.length));
  buildings.castShadow = true;
  buildings.receiveShadow = true;

  const glassTowers = new THREE.InstancedMesh(bGeo, glassTowerMat, Math.max(1, towerBuildings.length));
  glassTowers.castShadow = true;
  glassTowers.receiveShadow = true;

  const roofGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#5a6372',
    roughness: 0.8,
    metalness: 0.22,
    emissive: '#ffb86b',
    emissiveIntensity: 0.12,
  });
  const roofCaps = new THREE.InstancedMesh(roofGeo, roofMat, Math.max(1, placedBuildings.length));

  const tallSpireBuildings = placedBuildings.filter((b) => b.h >= 19.5);
  const setbackGeo = new THREE.BoxGeometry(1, 1, 1);
  setbackGeo.translate(0, 0.5, 0);
  const spireGeo = new THREE.CylinderGeometry(0.14, 0.24, 5.5, 6);
  spireGeo.translate(0, 2.75, 0);
  const setbackMesh = new THREE.InstancedMesh(setbackGeo, glassTowerMat, Math.max(1, tallSpireBuildings.length));
  const spireMesh = new THREE.InstancedMesh(spireGeo, roofMat, Math.max(1, tallSpireBuildings.length));

  const dummy = new THREE.Object3D();
  const bColor = new THREE.Color();

  civicBuildings.forEach((b, i) => {
    const sink = 1.6;
    const rotY = ((i % 3) - 1) * 0.03;
    dummy.position.set(b.x, b.y - sink, b.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(b.w, b.h + sink, b.d);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);

    bColor.setHSL(0.09 + (i % 4) * 0.012, 0.12, 0.5 + (i % 5) * 0.05);
    buildings.setColorAt(i, bColor);
  });

  towerBuildings.forEach((b, i) => {
    const sink = 1.6;
    const rotY = ((i % 3) - 1) * 0.02;
    dummy.position.set(b.x, b.y - sink, b.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(b.w, b.h + sink, b.d);
    dummy.updateMatrix();
    glassTowers.setMatrixAt(i, dummy.matrix);

    bColor.setHSL(0.57 + (i % 4) * 0.015, 0.18, 0.44 + (i % 4) * 0.055);
    glassTowers.setColorAt(i, bColor);
  });

  let tallIdx = 0;
  placedBuildings.forEach((b, i) => {
    const rotY = ((i % 3) - 1) * 0.03;
    if (b.h >= 19.5 && tallIdx < tallSpireBuildings.length) {
      const setbackH = 4.2 + (i % 4) * 1.4;
      dummy.position.set(b.x, b.y + b.h - 0.4, b.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(b.w * 0.62, setbackH + 0.4, b.d * 0.62);
      dummy.updateMatrix();
      setbackMesh.setMatrixAt(tallIdx, dummy.matrix);

      dummy.position.set(b.x, b.y + b.h + setbackH, b.z);
      dummy.scale.set(b.w * 0.38, 1.0, b.d * 0.38);
      dummy.updateMatrix();
      roofCaps.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.y + b.h + setbackH + 0.5, b.z);
      dummy.scale.set(1, 0.75 + (i % 3) * 0.25, 1);
      dummy.updateMatrix();
      spireMesh.setMatrixAt(tallIdx, dummy.matrix);
      tallIdx++;
    } else {
      dummy.position.set(b.x, b.y + b.h + 0.55, b.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(b.w * 0.54, 1.1, b.d * 0.54);
      dummy.updateMatrix();
      roofCaps.setMatrixAt(i, dummy.matrix);
    }
  });
  buildings.count = civicBuildings.length;
  glassTowers.count = towerBuildings.length;
  roofCaps.count = placedBuildings.length;
  setbackMesh.count = tallIdx;
  spireMesh.count = tallIdx;
  buildings.computeBoundingSphere();
  glassTowers.computeBoundingSphere();
  roofCaps.computeBoundingSphere();
  setbackMesh.computeBoundingSphere();
  spireMesh.computeBoundingSphere();
  buildings.matrixAutoUpdate = false;
  buildings.updateMatrix();
  glassTowers.matrixAutoUpdate = false;
  glassTowers.updateMatrix();
  roofCaps.matrixAutoUpdate = false;
  roofCaps.updateMatrix();
  setbackMesh.matrixAutoUpdate = false;
  setbackMesh.updateMatrix();
  spireMesh.matrixAutoUpdate = false;
  spireMesh.updateMatrix();
  if (civicBuildings.length > 0) cityGroup.add(buildings);
  if (towerBuildings.length > 0) cityGroup.add(glassTowers);
  cityGroup.add(roofCaps);
  if (tallIdx > 0) cityGroup.add(setbackMesh, spireMesh);

  // Integrated Air-Defense Radar Command Radomes inside Capital, South Town & East Highland Citadel
  const radarDomes: THREE.Object3D[] = [];
  const radomeMat = new THREE.MeshStandardMaterial({
    color: '#dce3ed',
    roughness: 0.34,
    metalness: 0.1,
    envMapIntensity: 0.3,
    emissive: '#332410',
    emissiveIntensity: 0.2,
  });
  const pedGeo = new THREE.CylinderGeometry(4.5, 5.8, 7.2, 16);
  pedGeo.translate(0, 2.4, 0);
  const pedMat = new THREE.MeshStandardMaterial({
    color: '#4d5666',
    roughness: 0.72,
    metalness: 0.22,
    envMapIntensity: 0.25,
  });
  const domeGeo = new THREE.SphereGeometry(5.2, 18, 12);

  for (const rs of radomeSites) {
    const ry = getTerrainHeight(rs.x, rs.z);
    const radomeGroup = new THREE.Group();
    radomeGroup.position.set(rs.x, ry, rs.z);
    radomeGroup.scale.setScalar(rs.scale);
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    const domeMesh = new THREE.Mesh(domeGeo, radomeMat);
    domeMesh.position.y = 8.4;
    radomeGroup.add(pedMesh, domeMesh);
    cityGroup.add(radomeGroup);
    radarDomes.push(radomeGroup);
  }

  const cityLight = new THREE.PointLight('#ff9d42', 4200, 620, 1.4);
  cityLight.position.set(CITY_CENTER.x, baseH + 58, CITY_CENTER.z);
  cityGroup.add(cityLight);

  // 4B. Harbor Port, Concrete Piers, Gantry Cranes, Containers & Moored Vessels
  const harborGroup = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#707782', roughness: 0.85, metalness: 0.08 });
  const craneRedMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.55, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#3b4351', roughness: 0.5, metalness: 0.62 });

  // Quay apron anchored flush into straight western city shoreline (xBayHead = -356)
  const quay = new THREE.Mesh(new THREE.BoxGeometry(32, 14, 158), concreteMat);
  quay.position.set(-360, -4.2, 32);
  quay.receiveShadow = true;
  quay.castShadow = true;
  harborGroup.add(quay);

  // Protective Harbor Breakwater Jetty Arm + Channel Beacon
  const breakwater = new THREE.Mesh(
    new THREE.BoxGeometry(195, 9.5, 11),
    new THREE.MeshStandardMaterial({ color: '#61666e', roughness: 0.92, metalness: 0.06 })
  );
  breakwater.position.set(-468, -2.5, 128);
  breakwater.rotation.y = 0.16;
  breakwater.receiveShadow = true;
  harborGroup.add(breakwater);

  const bwBeaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 7, 8), concreteMat);
  bwBeaconMast.position.set(-562, 5.2, 143);
  const bwBeaconLamp = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), bulbMat);
  bwBeaconLamp.position.set(-562, 9.0, 143);
  harborGroup.add(bwBeaconMast, bwBeaconLamp);

  // Waterfront dock promenade lamps
  for (const dz of [-34, 8, 52, 96]) {
    const dPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 6.8, 6), steelMat);
    dPole.position.set(-348, 6.1, dz);
    const dLamp = new THREE.Mesh(new THREE.SphereGeometry(0.46, 6, 6), bulbMat);
    dLamp.position.set(-348, 9.7, dz);
    harborGroup.add(dPole, dLamp);
  }

  // Two deep-water concrete piers + pilings
  for (const pz of [-6, 72]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(98, 1.4, 11), concreteMat);
    pier.position.set(-422, 2.2, pz);
    pier.receiveShadow = true;
    harborGroup.add(pier);
    for (const px of [-386, -412, -438, -464]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 13, 6), steelMat);
      piling.position.set(px, -4.4, pz);
      harborGroup.add(piling);
    }
  }

  // Two Harbor Gantry Cranes on quay
  for (const cz of [-26, 54]) {
    const crane = new THREE.Group();
    crane.position.set(-366, 2.8, cz);
    const legGeo = new THREE.BoxGeometry(1.1, 14, 1.1);
    for (const lx of [-3.2, 3.2]) {
      for (const lz of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(legGeo, craneRedMat);
        leg.position.set(lx, 7, lz);
        crane.add(leg);
      }
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(26, 1.4, 2.2), craneRedMat);
    boom.position.set(-6, 14.5, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 4.2), steelMat);
    cab.position.set(0, 12.2, 0);
    crane.add(boom, cab);
    harborGroup.add(crane);
  }

  // Cargo containers (12 instances in 1 InstancedMesh)
  const containerGeo = new THREE.BoxGeometry(6.2, 2.6, 2.5);
  const containerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, metalness: 0.2 });
  const containers = new THREE.InstancedMesh(containerGeo, containerMat, 12);
  const cPalette = ['#b91c1c', '#1d4ed8', '#0f766e', '#b45309'];
  for (let i = 0; i < 12; i++) {
    const stack = Math.floor(i / 6);
    const row = i % 6;
    dummy.position.set(-355 + (row % 2) * 3.4, 2.8 + 1.3 + stack * 2.65, -20 + row * 12.5);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    containers.setMatrixAt(i, dummy.matrix);
    containers.setColorAt(i, bColor.set(cPalette[i % cPalette.length]));
  }
  containers.computeBoundingSphere();
  harborGroup.add(containers);

  // Two Sculpted Multi-Tier Moored Vessels floating cleanly at SEA_LEVEL = 0
  const shipHullShape = new THREE.Shape();
  shipHullShape.moveTo(-22, -4.6);
  shipHullShape.lineTo(13, -4.8);
  shipHullShape.quadraticCurveTo(23, -3.5, 28, 0);
  shipHullShape.quadraticCurveTo(23, 3.5, 13, 4.8);
  shipHullShape.lineTo(-22, 4.6);
  shipHullShape.quadraticCurveTo(-24.5, 0, -22, -4.6);
  const sculptedHullGeo = new THREE.ExtrudeGeometry(shipHullShape, {
    depth: 4.8,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.35,
    bevelSegments: 2,
  });
  sculptedHullGeo.rotateX(-Math.PI / 2);
  sculptedHullGeo.translate(0, -1.2, 0);

  const deckMat = new THREE.MeshStandardMaterial({ color: '#5b6470', roughness: 0.78, metalness: 0.15 });
  const shipConfigs = [
    { x: -458, z: -28, yaw: 0.06, scale: 1.04, hullColor: '#253244', hasCargo: true },
    { x: -538, z: 76, yaw: -0.18, scale: 0.78, hullColor: '#3a4654', hasCargo: false },
  ];
  for (const sc of shipConfigs) {
    const ship = new THREE.Group();
    ship.position.set(sc.x, SEA_LEVEL, sc.z);
    ship.rotation.y = sc.yaw;
    ship.scale.setScalar(sc.scale);

    const hullMat = new THREE.MeshStandardMaterial({ color: sc.hullColor, roughness: 0.58, metalness: 0.28 });
    const hull = new THREE.Mesh(sculptedHullGeo, hullMat);
    hull.castShadow = true;

    const waterlineStripe = new THREE.Mesh(new THREE.BoxGeometry(46, 1.1, 9.7), craneRedMat);
    waterlineStripe.position.set(-2.5, 0.2, 0);

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 8.6), deckMat);
    mainDeck.position.set(-3, 3.85, 0);

    const bridgeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.48 });
    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.4, 7.6), bridgeMat);
    bridgeBase.position.set(-14, 6.2, 0);
    const bridgeUpper = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.0, 8.4), bridgeMat);
    bridgeUpper.position.set(-13.5, 9.8, 0);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 4.2, 10), craneRedMat);
    funnel.position.set(-17.8, 9.4, 0);
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 6.2, 6), steelMat);
    mastPole.position.set(-13.5, 14.2, 0);
    const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.48, 6, 6), bulbMat);
    mastLight.position.set(-13.5, 17.4, 0);

    ship.add(hull, waterlineStripe, mainDeck, bridgeBase, bridgeUpper, funnel, mastPole, mastLight);

    if (sc.hasCargo) {
      const shipCargo = new THREE.InstancedMesh(containerGeo, containerMat, 8);
      for (let c = 0; c < 8; c++) {
        dummy.position.set(-4 + (c % 4) * 6.8, 5.4, Math.floor(c / 4) === 0 ? -1.8 : 1.8);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        shipCargo.setMatrixAt(c, dummy.matrix);
        shipCargo.setColorAt(c, bColor.set(cPalette[(c + 1) % cPalette.length]));
      }
      shipCargo.computeBoundingSphere();
      ship.add(shipCargo);
    }
    harborGroup.add(ship);
  }
  cityGroup.add(harborGroup);

  // 4C. Coastal Lighthouse on Northern Harbor Mouth Headland
  let lhX = -345;
  let lhZ = -390;
  for (let probe = 0; probe < 12; probe++) {
    const tz = -335 - probe * 16;
    const tx = -335 - probe * 8;
    const th = getTerrainHeight(tx, tz);
    if (th > 4.5 && th < 18) {
      lhX = tx;
      lhZ = tz;
      break;
    }
  }
  const lhY = getTerrainHeight(lhX, lhZ);
  const lighthouse = new THREE.Group();
  lighthouse.position.set(lhX, lhY, lhZ);
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.6, 8, 12), concreteMat);
  lhBase.position.y = -1.5;
  const lhShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 3.6, 20, 14),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 })
  );
  lhShaft.position.y = 12;
  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(2.68, 3.02, 5.5, 14),
    craneRedMat
  );
  lhStripe.position.y = 14.5;
  const lhLantern = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 10), bulbMat);
  lhLantern.position.y = 23.4;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.8, 12), craneRedMat);
  lhCap.position.y = 25.8;
  lighthouse.add(lhBase, lhShaft, lhStripe, lhLantern, lhCap);
  cityGroup.add(lighthouse);

  // 4D. Tactical Island Airstrip / Airbase (Northern Peninsula Plateau at y = 22.0m)
  const airbaseY = getTerrainHeight(AIRSTRIP_CENTER.x, AIRSTRIP_CENTER.z);
  const airbaseGroup = new THREE.Group();
  airbaseGroup.position.set(AIRSTRIP_CENTER.x, airbaseY, AIRSTRIP_CENTER.z);

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: '#2d323c',
    roughness: 0.88,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const runwayMesh = new THREE.Mesh(new THREE.BoxGeometry(560, 0.5, 28), asphaltMat);
  runwayMesh.position.y = 0.05;
  runwayMesh.receiveShadow = true;
  airbaseGroup.add(runwayMesh);

  const taxiwayMesh = new THREE.Mesh(new THREE.BoxGeometry(430, 0.45, 12), asphaltMat);
  taxiwayMesh.position.set(0, 0.03, -44);
  taxiwayMesh.receiveShadow = true;
  airbaseGroup.add(taxiwayMesh);

  const apronMesh = new THREE.Mesh(new THREE.BoxGeometry(175, 0.45, 52), concreteMat);
  apronMesh.position.set(-20, 0.02, -74);
  apronMesh.receiveShadow = true;
  airbaseGroup.add(apronMesh);

  // Runway centerline stripes + threshold bars (1 InstancedMesh)
  const markGeo = new THREE.BoxGeometry(1, 0.08, 1);
  const markMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  const marks = new THREE.InstancedMesh(markGeo, markMat, 30);
  let mIdx = 0;
  for (let i = -9; i <= 9; i++) {
    dummy.position.set(i * 25, 0.34, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(11, 1, 0.9);
    dummy.updateMatrix();
    marks.setMatrixAt(mIdx++, dummy.matrix);
  }
  for (const endX of [-268, 268]) {
    for (let k = -2; k <= 2; k++) {
      dummy.position.set(endX, 0.34, k * 4.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(14, 1, 1.5);
      dummy.updateMatrix();
      marks.setMatrixAt(mIdx++, dummy.matrix);
    }
  }
  marks.count = mIdx;
  marks.computeBoundingSphere();
  airbaseGroup.add(marks);

  // Runway Edge Lights (1 InstancedMesh glowing at night)
  const rwLightGeo = new THREE.SphereGeometry(0.45, 6, 6);
  const rwLights = new THREE.InstancedMesh(rwLightGeo, runwayLightMat, 44);
  let rwlIdx = 0;
  for (let xOff = -265; xOff <= 265; xOff += 53) {
    for (const zOff of [-14.2, 14.2]) {
      dummy.position.set(xOff, 0.55, zOff);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rwLights.setMatrixAt(rwlIdx++, dummy.matrix);
    }
  }
  rwLights.count = rwlIdx;
  rwLights.computeBoundingSphere();
  airbaseGroup.add(rwLights);

  // Two Ribbed Military Hangars
  const hangarArchGeo = new THREE.CylinderGeometry(11, 11, 32, 14, 1, false, 0, Math.PI);
  hangarArchGeo.rotateZ(Math.PI / 2);
  hangarArchGeo.rotateY(Math.PI / 2);
  const hangarMat = new THREE.MeshStandardMaterial({ color: '#586270', roughness: 0.65, metalness: 0.3 });
  for (const hx of [-70, -18]) {
    const hangar = new THREE.Group();
    hangar.position.set(hx, 0.25, -86);
    const arch = new THREE.Mesh(hangarArchGeo, hangarMat);
    arch.castShadow = true;
    arch.receiveShadow = true;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(21, 9, 1.2), concreteMat);
    backWall.position.set(0, 4.5, -15.4);
    hangar.add(arch, backWall);
    airbaseGroup.add(hangar);
  }

  // Air Traffic Control Tower
  const tower = new THREE.Group();
  tower.position.set(42, 0.2, -82);
  const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 22, 8), concreteMat);
  tShaft.position.y = 9.5;
  tShaft.castShadow = true;
  const tCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 3.6, 4.4, 8),
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.22,
      metalness: 0.5,
      emissive: '#fbbf24',
      emissiveIntensity: 0.4,
    })
  );
  tCab.position.y = 22.5;
  const tRoof = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.9, 8), steelMat);
  tRoof.position.y = 25.1;
  const tBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), runwayLightMat);
  tBeacon.position.y = 26.8;
  tower.add(tShaft, tCab, tRoof, tBeacon);
  airbaseGroup.add(tower);
  cityGroup.add(airbaseGroup);

  // 4E. Coastal Ridge Wind Turbines (gentle rotating blades)
  const turbineRotors: THREE.Object3D[] = [];
  const turbineMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.42, metalness: 0.15 });
  const turbineSpots: [number, number][] = [
    [-1520, 2650],
    [-1320, 2820],
    [1180, -2960],
    [1460, -2840],
  ];
  const bladeGeo = new THREE.BoxGeometry(0.9, 13.5, 0.28);
  bladeGeo.translate(0, 6.75, 0);
  for (let i = 0; i < turbineSpots.length; i++) {
    const [tx, tz] = turbineSpots[i];
    const ty = getTerrainHeight(tx, tz);
    if (ty < SEA_LEVEL + 6) continue;
    const turb = new THREE.Group();
    turb.position.set(tx, ty, tz);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 4, 8), concreteMat);
    pad.position.y = -1.2;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.35, 28, 8), turbineMat);
    mast.position.y = 14;
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 4.4), turbineMat);
    nacelle.position.y = 28.4;

    const rotor = new THREE.Group();
    rotor.position.set(0, 28.4, 2.3);
    rotor.rotation.z = i * 1.1;
    for (let b = 0; b < 3; b++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      bladePivot.add(new THREE.Mesh(bladeGeo, turbineMat));
      rotor.add(bladePivot);
    }
    turb.add(pad, mast, nacelle, rotor);
    cityGroup.add(turb);
    turbineRotors.push(rotor);
  }

  scene.add(cityGroup);

  // 5. Realistic Multi-Tier Evergreen Trees across entire 64km continent & outer launch archipelago
  const treeCount = 3800;
  const crownGeo = new THREE.ConeGeometry(2.8, 7.6, 6);
  crownGeo.translate(0, 5.2, 0);
  const crownUpperGeo = new THREE.ConeGeometry(2.0, 5.6, 6);
  crownUpperGeo.translate(0, 7.8, 0);

  const crownMat = new THREE.MeshStandardMaterial({
    color: '#4c7042',
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const crownsUpper = new THREE.InstancedMesh(crownUpperGeo, crownMat, treeCount);

  const trunkGeo = new THREE.CylinderGeometry(0.36, 0.54, 2.5, 5);
  trunkGeo.translate(0, 0.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#5a4433',
    roughness: 0.94,
  });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

  const isNearLauncherPlateau = (px: number, pz: number): boolean => {
    if (Math.hypot(px - 110, pz - 115) < 34) return true;
    if (Math.hypot(px + 45, pz + 185) < 34) return true;
    if (Math.hypot(px - 320, pz + 290) < 38) return true;
    if (Math.hypot(px + 855, pz - 2115) < 34) return true;
    if (Math.hypot(px - 4115, pz + 1245) < 34) return true;
    if (Math.hypot(px - 6020, pz + 7220) < 38) return true;
    if (Math.hypot(px - 13180, pz - 1650) < 38) return true;
    if (Math.hypot(px + 5600, pz + 5400) < 42) return true;
    if (Math.hypot(px + 5200, pz - 5200) < 42) return true;
    if (Math.hypot(px - 9600, pz + 4800) < 42) return true;
    for (const outer of OUTER_LAUNCH_ISLANDS) {
      if (Math.hypot(px - outer.x, pz - outer.z) < 46) return true;
    }
    return false;
  };

  const tColor = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < 32000 && placed < treeCount; i++) {
    const s1 = Math.sin(i * 12.9898 + 0.5) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 0.9) * 43758.5453;
    const u1 = s1 - Math.floor(s1);
    const u2 = s2 - Math.floor(s2);
    let rx: number;
    let rz: number;
    if (i % 5 === 0) {
      // Sample directly on outer launch bastions so 28km volcanic bastions look rich and inhabited
      const island = OUTER_LAUNCH_ISLANDS[i % OUTER_LAUNCH_ISLANDS.length];
      const ang = u1 * Math.PI * 2;
      const rad = Math.sqrt(u2) * island.radius * 0.95;
      rx = island.x + Math.cos(ang) * rad;
      rz = island.z + Math.sin(ang) * rad;
    } else {
      rx = (u1 - 0.5) * 36000 + 4800;
      rz = (u2 - 0.5) * 32000;
    }
    const ry = getTerrainHeight(rx, rz);

    if (ry < 4.8 || ry > 225) continue;
    if (getTerrainSlope(rx, rz) > 0.27) continue;
    if (isPointBlockedByLandmark(rx, rz)) continue;
    if (isNearLauncherPlateau(rx, rz)) continue;
    if (isPointNearRoad(allRoadSegments, rx, rz, 9.8)) continue;

    const scale = 1.05 + ((i * 7) % 11) * 0.075;
    dummy.position.set(rx, ry - 0.5, rz);
    dummy.rotation.set(0, (i % 7) * 0.9, 0);
    dummy.scale.set(scale, scale * (0.92 + (i % 3) * 0.14), scale);
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    crownsUpper.setMatrixAt(placed, dummy.matrix);
    trunks.setMatrixAt(placed, dummy.matrix);

    tColor.setHSL(0.28 + (i % 5) * 0.014, 0.3, 0.42 + (i % 4) * 0.05);
    crowns.setColorAt(placed, tColor);
    crownsUpper.setColorAt(placed, tColor);
    placed++;
  }
  crowns.count = placed;
  crownsUpper.count = placed;
  trunks.count = placed;
  crowns.computeBoundingSphere();
  crownsUpper.computeBoundingSphere();
  trunks.computeBoundingSphere();
  crowns.matrixAutoUpdate = false;
  crowns.updateMatrix();
  crownsUpper.matrixAutoUpdate = false;
  crownsUpper.updateMatrix();
  trunks.matrixAutoUpdate = false;
  trunks.updateMatrix();
  scene.add(crowns, crownsUpper, trunks);

  // 6. Instanced Rocky Boulders & Outcrops along island coastlines, outer bastions, and alpine ridges
  const rockCount = 1150;
  const rockGeo = new THREE.DodecahedronGeometry(3.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#7d8085',
    roughness: 0.9,
    metalness: 0.05,
    envMapIntensity: 0.18,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const rColor = new THREE.Color();
  let rocksPlaced = 0;

  for (let i = 0; i < 16000 && rocksPlaced < rockCount; i++) {
    const s1 = Math.sin(i * 41.23 + 3.1) * 43758.5453;
    const s2 = Math.sin(i * 93.17 + 1.7) * 43758.5453;
    const u1 = s1 - Math.floor(s1);
    const u2 = s2 - Math.floor(s2);
    let rx: number;
    let rz: number;
    if (i % 4 === 0) {
      const island = OUTER_LAUNCH_ISLANDS[i % OUTER_LAUNCH_ISLANDS.length];
      const ang = u1 * Math.PI * 2;
      const rad = Math.sqrt(u2) * island.radius * 1.05;
      rx = island.x + Math.cos(ang) * rad;
      rz = island.z + Math.sin(ang) * rad;
    } else {
      rx = (u1 - 0.5) * 38000 + 4800;
      rz = (u2 - 0.5) * 34000;
    }
    const ry = getTerrainHeight(rx, rz);
    const slope = getTerrainSlope(rx, rz);

    const isShore = ry > 0.4 && ry < 5.0;
    const isRidge = ry > 130 || slope > 0.14;
    if (!isShore && !isRidge) continue;
    if (isPointBlockedByLandmark(rx, rz)) continue;
    if (isNearLauncherPlateau(rx, rz)) continue;
    if (isPointNearRoad(allRoadSegments, rx, rz, 9.8)) continue;

    const sx = 0.75 + ((i * 5) % 9) * 0.24;
    const sy = 0.45 + ((i * 3) % 7) * 0.14;
    const sz = 0.75 + ((i * 7) % 8) * 0.24;
    dummy.position.set(rx, ry - sy * 0.65, rz);
    dummy.rotation.set((i % 5) * 0.4, (i % 9) * 0.7, (i % 4) * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(rocksPlaced, dummy.matrix);

    rColor.setHSL(0.58, 0.05, 0.45 + (i % 5) * 0.05);
    rocks.setColorAt(rocksPlaced, rColor);
    rocksPlaced++;
  }
  rocks.count = rocksPlaced;
  rocks.computeBoundingSphere();
  rocks.matrixAutoUpdate = false;
  rocks.updateMatrix();
  scene.add(rocks);

  return {
    terrainMesh,
    waterMesh,
    radarDomes,
    turbineRotors,
    cityLight,
    buildingMat,
    glassTowerMat,
    roofMat,
    bulbMat,
    runwayLightMat,
    radomeMat,
    terrainMat,
    waterMat,
    roadSegments: allRoadSegments,
    treeMeshes: [crowns, crownsUpper, trunks],
    maxTreeCount: placed,
    rockMesh: rocks,
    maxRockCount: rocksPlaced,
  };
}

let sharedIronDomeRadarTex: THREE.CanvasTexture | null = null;
function getSharedIronDomeRadarTex(): THREE.CanvasTexture {
  if (sharedIronDomeRadarTex) return sharedIronDomeRadarTex;
  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = 128;
  radarCanvas.height = 128;
  const rCtx = radarCanvas.getContext('2d')!;
  rCtx.fillStyle = '#9aa494';
  rCtx.fillRect(0, 0, 128, 128);
  for (let gy = 8; gy < 120; gy += 8) {
    for (let gx = 8; gx < 120; gx += 8) {
      rCtx.fillStyle = (gx + gy) % 16 === 0 ? '#768070' : '#bcc4b4';
      rCtx.fillRect(gx + 1, gy + 1, 6, 6);
    }
  }
  rCtx.strokeStyle = '#3e463b';
  rCtx.lineWidth = 4;
  rCtx.strokeRect(4, 4, 120, 120);
  const tex = new THREE.CanvasTexture(radarCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedResource = true;
  sharedIronDomeRadarTex = tex;
  return tex;
}

let sharedS400RadarTex: THREE.CanvasTexture | null = null;
function getSharedS400RadarTex(): THREE.CanvasTexture {
  if (sharedS400RadarTex) return sharedS400RadarTex;
  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = 128;
  radarCanvas.height = 128;
  const rCtx = radarCanvas.getContext('2d')!;
  rCtx.fillStyle = '#5e6b58';
  rCtx.fillRect(0, 0, 128, 128);
  rCtx.fillStyle = '#9aa893';
  rCtx.beginPath();
  rCtx.arc(64, 64, 52, 0, Math.PI * 2);
  rCtx.fill();
  rCtx.strokeStyle = '#363f33';
  rCtx.lineWidth = 4;
  rCtx.stroke();
  for (let i = -40; i <= 40; i += 10) {
    rCtx.fillStyle = 'rgba(40,50,40,0.45)';
    rCtx.fillRect(16, 64 + i, 96, 2);
    rCtx.fillRect(64 + i, 16, 2, 96);
  }
  const tex = new THREE.CanvasTexture(radarCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedResource = true;
  sharedS400RadarTex = tex;
  return tex;
}

/**
 * Builds a proportional 3D Iron Dome Battery with zero mesh overlapping/clipping.
 */
export function buildIronDomeBatteryMesh(): BatteryVisual {
  const group = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({
    color: '#444b57',
    roughness: 0.88,
    metalness: 0.08,
  });
  const oliveArmorMat = new THREE.MeshStandardMaterial({
    color: '#5a664f',
    roughness: 0.64,
    metalness: 0.22,
  });
  const darkOliveMat = new THREE.MeshStandardMaterial({
    color: '#414a3b',
    roughness: 0.7,
    metalness: 0.24,
  });
  const metalChassisMat = new THREE.MeshStandardMaterial({
    color: '#2e343d',
    roughness: 0.42,
    metalness: 0.68,
  });
  const hydraulicRodMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.2,
    metalness: 0.9,
  });
  const canisterMat = new THREE.MeshStandardMaterial({
    color: '#737a6c',
    roughness: 0.48,
    metalness: 0.36,
  });
  const canisterCapMat = new THREE.MeshStandardMaterial({
    color: '#343a40',
    roughness: 0.56,
    metalness: 0.52,
  });
  const tamirTipMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.32,
    metalness: 0.45,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    emissive: '#ffb84d',
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.85,
  });

  const radarFaceMat = new THREE.MeshStandardMaterial({
    map: getSharedIronDomeRadarTex(),
    roughness: 0.34,
    metalness: 0.52,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff9e3d' });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  // 1. Tactical reinforced concrete pad + perimeter safety curb + cable conduit trench
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 11.4, 7.2, 8), padMat);
  pad.position.y = -3.15;
  pad.receiveShadow = true;
  group.add(pad);

  const curbRing = new THREE.Mesh(
    new THREE.TorusGeometry(8.9, 0.22, 6, 8),
    metalChassisMat
  );
  curbRing.rotation.x = Math.PI / 2;
  curbRing.rotation.z = Math.PI / 8;
  curbRing.position.y = 0.48;
  group.add(curbRing);

  const cableConduit = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.45), metalChassisMat);
  cableConduit.position.set(1.2, 0.52, -0.5);
  group.add(cableConduit);

  // Corner perimeter floodlight / warning stanchions
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.35, 6), metalChassisMat);
    post.position.set(Math.cos(a) * 8.2, 1.12, Math.sin(a) * 8.2);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.36), beaconMat);
    marker.position.set(Math.cos(a) * 8.2, 1.88, Math.sin(a) * 8.2);
    group.add(post, marker);
  }

  // 2. Upgraded Tamir 20-Cell MFU Launcher Turret (Group)
  const turret = new THREE.Group();
  turret.position.set(-2.35, 0.45, 0.2);

  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.42, 14), metalChassisMat);
  slewRing.position.y = 0.21;
  turret.add(slewRing);

  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.56, 6.2), metalChassisMat);
  basePlate.position.y = 0.62;
  basePlate.castShadow = true;
  turret.add(basePlate);

  // Corner outriggers on turret deck
  for (const sx of [-2.45, 2.45]) {
    for (const sz of [-2.6, 2.5]) {
      const jackArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.42), darkOliveMat);
      jackArm.position.set(sx * 0.88, 0.55, sz);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.62, 8), metalChassisMat);
      foot.position.set(sx, 0.31, sz);
      turret.add(jackArm, foot);
    }
  }

  // Power generator, hydraulic manifold, cooling louvers & exhaust stack
  const genBox = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.75, 2.15), oliveArmorMat);
  genBox.position.set(0, 1.78, -1.75);
  genBox.castShadow = true;
  const genLouver = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.72, 1.25), darkOliveMat);
  genLouver.position.set(0, 1.85, -1.75);
  const genExhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.95, 8), metalChassisMat);
  genExhaust.position.set(0.95, 2.95, -2.2);
  const controlCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.2, 1.2), darkOliveMat);
  controlCabinet.position.set(-1.72, 1.5, -1.5);
  turret.add(genBox, genLouver, genExhaust, controlCabinet);

  // Trunnion yoke arms & hydraulic elevation rams
  const yokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.6, 1.15), metalChassisMat);
  yokeLeft.position.set(-1.82, 2.1, 0.95);
  const yokeRight = yokeLeft.clone();
  yokeRight.position.x = 1.82;
  const trunnionAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.85, 12), metalChassisMat);
  trunnionAxle.rotation.z = Math.PI / 2;
  trunnionAxle.position.set(0, 3.1, 0.95);

  const ramBarrelGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.55, 8);
  const ramPistonGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.25, 8);
  for (const rx of [-1.42, 1.42]) {
    const barrel = new THREE.Mesh(ramBarrelGeo, darkOliveMat);
    barrel.position.set(rx, 1.65, 1.75);
    barrel.rotation.x = -0.35;
    const piston = new THREE.Mesh(ramPistonGeo, hydraulicRodMat);
    piston.position.set(rx, 2.55, 1.42);
    piston.rotation.x = -0.35;
    turret.add(barrel, piston);
  }
  turret.add(yokeLeft, yokeRight, trunnionAxle);

  // 20-cell Launcher Pod with beveled canister blast collars, visible missile noses & rear blast deflector
  const podGroup = new THREE.Group();
  podGroup.position.set(0, 3.1, 0.95);
  podGroup.rotation.x = -Math.PI * 0.34;

  const podFrame = new THREE.Mesh(new THREE.BoxGeometry(3.26, 2.6, 3.65), oliveArmorMat);
  podFrame.castShadow = true;
  const podBandFront = new THREE.Mesh(new THREE.BoxGeometry(3.36, 2.7, 0.36), darkOliveMat);
  podBandFront.position.z = 1.58;
  const podBandRear = podBandFront.clone();
  podBandRear.position.z = -1.58;
  const rearDeflector = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.45, 0.22), metalChassisMat);
  rearDeflector.position.set(0, -0.05, -2.05);
  const podSensorBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 1.6), darkOliveMat);
  podSensorBox.position.set(1.76, 0.72, 0.2);
  podGroup.add(podFrame, podBandFront, podBandRear, rearDeflector, podSensorBox);

  const tubeGeo = new THREE.CylinderGeometry(0.22, 0.23, 3.92, 10);
  tubeGeo.rotateX(Math.PI / 2);
  const muzzleCollarGeo = new THREE.CylinderGeometry(0.245, 0.245, 0.22, 8);
  muzzleCollarGeo.rotateX(Math.PI / 2);
  const tipGeo = new THREE.ConeGeometry(0.14, 0.42, 8);
  tipGeo.rotateX(Math.PI / 2);

  const canisterMissiles: THREE.Mesh[] = [];
  const tubeMuzzleAnchors: THREE.Object3D[] = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const tx = (c - 2) * 0.56;
      const ty = (r - 1.5) * 0.53;
      const tube = new THREE.Mesh(tubeGeo, canisterMat);
      tube.position.set(tx, ty, 0.08);
      const collar = new THREE.Mesh(muzzleCollarGeo, canisterCapMat);
      collar.position.set(tx, ty, 1.98);
      const tip = new THREE.Mesh(tipGeo, tamirTipMat);
      tip.position.set(tx, ty, 1.88);
      const muzzleAnchor = new THREE.Object3D();
      muzzleAnchor.position.set(tx, ty, 2.15);

      podGroup.add(tube, collar, tip, muzzleAnchor);
      canisterMissiles.push(tip);
      tubeMuzzleAnchors.push(muzzleAnchor);
    }
  }
  turret.add(podGroup);
  group.add(turret);

  // 3. Upgraded EL/M-2084 Multi-Mission Radar Vehicle beside MFU
  const radarTruck = new THREE.Group();
  radarTruck.position.set(4.35, 0.45, -0.75);
  const rChassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 5.6), metalChassisMat);
  rChassis.position.y = 0.86;
  rChassis.castShadow = true;
  const rCab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.38, 1.75), oliveArmorMat);
  rCab.position.set(0, 1.72, 1.92);
  rCab.castShadow = true;
  const rWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.48, 0.08), cabGlassMat);
  rWindshield.position.set(0, 1.9, 2.81);
  const rShelter = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.15, 2.8), darkOliveMat);
  rShelter.position.set(0, 1.62, -0.95);
  rShelter.castShadow = true;
  radarTruck.add(rChassis, rCab, rWindshield, rShelter);

  for (const hx of [-0.75, 0.75]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headlightMat);
    hl.position.set(hx, 1.16, 2.82);
    radarTruck.add(hl);
  }

  // 6x6 Wheels & hydraulic jacks on radar truck
  const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.4, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.88 });
  const rAxleGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.55, 8);
  rAxleGeo.rotateZ(Math.PI / 2);
  for (const wz of [-2.0, -0.35, 1.75]) {
    const axle = new THREE.Mesh(rAxleGeo, metalChassisMat);
    axle.position.set(0, 0.56, wz);
    radarTruck.add(axle);
    for (const wx of [-1.26, 1.26]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.56, wz);
      radarTruck.add(w);
    }
  }

  const radarDish = new THREE.Group();
  radarDish.position.set(0, 2.18, -0.85);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 1.25, 10), metalChassisMat);
  mast.position.y = 0.62;
  const panelHousing = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.1, 0.86), oliveArmorMat);
  panelHousing.position.y = 1.98;
  panelHousing.rotation.x = -0.32;
  const coolingBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.4, 0.55), darkOliveMat);
  coolingBox.position.set(0, 1.88, -0.55);
  coolingBox.rotation.x = -0.32;
  const arrayPlate = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.8, 0.16), radarFaceMat);
  arrayPlate.position.set(0, 1.98, 0.45);
  arrayPlate.rotation.x = -0.32;
  const iffBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.18), metalChassisMat);
  iffBar.position.set(0, 3.16, 0.18);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), beaconMat);
  strobe.position.set(0, 3.35, -0.1);

  radarDish.add(mast, panelHousing, coolingBox, arrayPlate, iffBar, strobe);
  radarTruck.add(radarDish);
  group.add(radarTruck);

  // 4. Terrain-conforming Radar Range Ring
  const rangeRingGeo = buildTerrainRingGeometry(2590, 2600, 120);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const rangeRing = new THREE.Mesh(rangeRingGeo, ringMat);
  group.add(rangeRing);

  const proxyCollider = new THREE.Mesh(
    new THREE.BoxGeometry(17, 11.5, 17),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxyCollider.position.y = 5.2;
  group.add(proxyCollider);

  return {
    group,
    batteryType: 'iron_dome',
    turret,
    podGroup,
    radarDish,
    canisterMissiles,
    tubeMuzzleAnchors,
    rangeRing,
    rangeRingGeo,
    proxyCollider,
  };
}

/**
 * Builds an authentic 3D S-400 Triumf Long-Range Battery:
 * - Heavy 5P85TE2 8x8 TEL Transporter-Erector-Launcher with 4 elevated vertical launch canisters,
 *   individually hinged blast lids, stabilizer outriggers, and armored cab
 * - Companion 92N6E Grave Stone rotating twin-face phased-array engagement radar vehicle
 * - 14.5 km emerald terrain-conforming engagement perimeter ring
 */
export function buildS400BatteryMesh(): BatteryVisual {
  const group = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({
    color: '#3f4742',
    roughness: 0.9,
    metalness: 0.08,
  });
  const armyGreenMat = new THREE.MeshStandardMaterial({
    color: '#485540',
    roughness: 0.68,
    metalness: 0.2,
  });
  const darkOliveMat = new THREE.MeshStandardMaterial({
    color: '#323b2d',
    roughness: 0.72,
    metalness: 0.24,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#23282e',
    roughness: 0.45,
    metalness: 0.66,
  });
  const canisterTubeMat = new THREE.MeshStandardMaterial({
    color: '#68717d',
    roughness: 0.44,
    metalness: 0.44,
  });
  const canisterRibMat = new THREE.MeshStandardMaterial({
    color: '#323944',
    roughness: 0.52,
    metalness: 0.58,
  });
  const missileNoseMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.34,
    metalness: 0.44,
  });
  const hydraulicMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.22,
    metalness: 0.88,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    emissive: '#34d399',
    emissiveIntensity: 0.22,
    roughness: 0.16,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#181b20', roughness: 0.9 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#10b981' });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  const radarFaceMat = new THREE.MeshStandardMaterial({
    map: getSharedS400RadarTex(),
    roughness: 0.32,
    metalness: 0.56,
  });

  // 1. Heavy Octagonal Revetment Pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 14.2, 7.6, 8), padMat);
  pad.position.y = -3.35;
  pad.receiveShadow = true;
  group.add(pad);

  const curbRing = new THREE.Mesh(new THREE.TorusGeometry(11.2, 0.26, 6, 8), chassisMat);
  curbRing.rotation.x = Math.PI / 2;
  curbRing.rotation.z = Math.PI / 8;
  curbRing.position.y = 0.48;
  group.add(curbRing);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.5, 6), chassisMat);
    post.position.set(Math.cos(a) * 10.4, 1.2, Math.sin(a) * 10.4);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.38), beaconMat);
    marker.position.set(Math.cos(a) * 10.4, 2.04, Math.sin(a) * 10.4);
    group.add(post, marker);
  }

  // 2. 5P85TE2 Heavy 8x8 TEL Vehicle (Left of pad center)
  const turret = new THREE.Group();
  turret.position.set(-3.1, 0.45, 0);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 11.4), chassisMat);
  chassis.position.set(0, 1.05, 0);
  chassis.castShadow = true;
  const armoredCab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.75, 2.6), armyGreenMat);
  armoredCab.position.set(0, 2.15, 4.15);
  armoredCab.castShadow = true;
  const cabRoofBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.38, 1.4), darkOliveMat);
  cabRoofBox.position.set(0, 3.16, 4.0);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.56, 0.1), cabGlassMat);
  windshield.position.set(0, 2.38, 5.47);
  const deckEquip = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 3.4), darkOliveMat);
  deckEquip.position.set(0, 1.85, 0.9);
  turret.add(chassis, armoredCab, cabRoofBox, windshield, deckEquip);

  for (const hx of [-1.0, 1.0]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), headlightMat);
    hl.position.set(hx, 1.48, 5.47);
    turret.add(hl);
  }

  // 8x8 Wheels + Hydraulic Outrigger Jacks deployed
  const wheelGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.52, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.3, 8);
  axleGeo.rotateZ(Math.PI / 2);
  for (const wz of [-4.2, -1.9, 1.6, 4.1]) {
    const axle = new THREE.Mesh(axleGeo, chassisMat);
    axle.position.set(0, 0.72, wz);
    turret.add(axle);
    for (const wx of [-1.62, 1.62]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.72, wz);
      turret.add(w);
    }
  }
  for (const sx of [-2.15, 2.15]) {
    for (const sz of [-4.9, 2.4]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.45), darkOliveMat);
      arm.position.set(sx * 0.76, 0.78, sz);
      const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.85, 8), hydraulicMat);
      jack.position.set(sx, 0.42, sz);
      turret.add(arm, jack);
    }
  }

  // Hydraulic Erector Cradle + 4 Vertical Cylindrical Launch Canisters (aligned strictly along +Y when erected!)
  const podGroup = new THREE.Group();
  podGroup.position.set(0, 1.45, -4.4);

  const cradleRear = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 1.85), chassisMat);
  cradleRear.position.set(0, 0.25, 0);
  const boomBar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.2, 0.65), darkOliveMat);
  boomBar.position.set(0, 1.9, 0.72);
  podGroup.add(cradleRear, boomBar);

  // Twin telescoping elevation rams leaning into rear erector frame
  const ramGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.8, 8);
  for (const rx of [-0.95, 0.95]) {
    const ram = new THREE.Mesh(ramGeo, hydraulicMat);
    ram.position.set(rx, 1.95, 1.55);
    ram.rotation.x = 0.42;
    turret.add(ram);
  }

  // 4 Vertical Canister Tubes (2x2 staggered industrial rack) + Hinged Spring Blast Lids
  const tubeHeight = 7.4;
  const tubeGeo = new THREE.CylinderGeometry(0.42, 0.44, tubeHeight, 14);
  const ribGeo = new THREE.TorusGeometry(0.45, 0.045, 6, 14);
  ribGeo.rotateX(Math.PI / 2);
  const rimCollarGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.26, 14);
  const lidDiscGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.1, 14);
  const noseTipGeo = new THREE.ConeGeometry(0.26, 0.85, 10);

  const canisterMissiles: THREE.Mesh[] = [];
  const canisterLids: THREE.Group[] = [];
  const tubeMuzzleAnchors: THREE.Object3D[] = [];

  const canisterCoords: [number, number][] = [
    [-0.96, -0.35],
    [-0.32, -0.35],
    [0.32, -0.35],
    [0.96, -0.35],
  ];
  for (let i = 0; i < canisterCoords.length; i++) {
    const [cx, cz] = canisterCoords[i];
    const tube = new THREE.Mesh(tubeGeo, canisterTubeMat);
    tube.position.set(cx, 0.45 + tubeHeight * 0.5, cz);
    tube.castShadow = true;
    podGroup.add(tube);

    for (const ry of [1.4, 3.2, 5.2, 7.1]) {
      const rib = new THREE.Mesh(ribGeo, canisterRibMat);
      rib.position.set(cx, ry, cz);
      podGroup.add(rib);
    }

    const topCollar = new THREE.Mesh(rimCollarGeo, canisterRibMat);
    topCollar.position.set(cx, 0.45 + tubeHeight, cz);
    podGroup.add(topCollar);

    const tip = new THREE.Mesh(noseTipGeo, missileNoseMat);
    tip.position.set(cx, 0.45 + tubeHeight - 0.55, cz);
    podGroup.add(tip);
    canisterMissiles.push(tip);

    // Hinged spring-loaded blast cap on tube lip (pivots open when cold-launched)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(cx, 0.45 + tubeHeight + 0.15, cz - 0.42);
    const lidDisc = new THREE.Mesh(lidDiscGeo, canisterRibMat);
    lidDisc.position.set(0, 0, 0.42);
    lidPivot.add(lidDisc);
    podGroup.add(lidPivot);
    canisterLids.push(lidPivot);

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(cx, 0.45 + tubeHeight + 0.5, cz);
    podGroup.add(muzzleAnchor);
    tubeMuzzleAnchors.push(muzzleAnchor);
  }

  turret.add(podGroup);
  group.add(turret);

  // 3. Companion 92N6E Grave Stone Phased-Array Engagement Radar Vehicle (Right of pad center)
  const radarTruck = new THREE.Group();
  radarTruck.position.set(4.6, 0.45, -0.4);
  const rChassis = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 8.6), chassisMat);
  rChassis.position.y = 1.05;
  rChassis.castShadow = true;
  const rCab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 2.3), armyGreenMat);
  rCab.position.set(0, 2.08, 3.0);
  rCab.castShadow = true;
  const rWindshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.54, 0.1), cabGlassMat);
  rWindshield.position.set(0, 2.28, 4.17);
  const rShelter = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.5, 4.5), darkOliveMat);
  rShelter.position.set(0, 2.05, -1.35);
  rShelter.castShadow = true;
  radarTruck.add(rChassis, rCab, rWindshield, rShelter);

  for (const wz of [-3.1, -1.2, 1.0, 2.9]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 8), chassisMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.68, wz);
    radarTruck.add(axle);
    for (const wx of [-1.45, 1.45]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.46, 12), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.68, wz);
      radarTruck.add(w);
    }
  }

  const radarDish = new THREE.Group();
  radarDish.position.set(0, 2.8, -1.3);
  const mastPed = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.78, 2.2, 12), chassisMat);
  mastPed.position.y = 1.1;
  const arrayBody = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.9, 18), armyGreenMat);
  arrayBody.rotation.x = Math.PI / 2 - 0.28;
  arrayBody.position.y = 2.6;
  const arrayFaceFront = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.16, 18), radarFaceMat);
  arrayFaceFront.rotation.x = Math.PI / 2 - 0.28;
  arrayFaceFront.position.set(0, 2.74, 0.42);
  const iffHorn = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.35), chassisMat);
  iffHorn.position.set(0, 4.45, 0.22);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), beaconMat);
  strobe.position.set(0, 4.72, -0.05);
  radarDish.add(mastPed, arrayBody, arrayFaceFront, iffHorn, strobe);
  radarTruck.add(radarDish);
  group.add(radarTruck);

  // 4. 17.5 km Terrain-Conforming S-400 Long-Range Defense Ring (Emerald Teal)
  const rangeRingGeo = buildTerrainRingGeometry(S400_RADAR_RANGE - 42, S400_RADAR_RANGE, 160);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#10b981',
    transparent: true,
    opacity: 0.17,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const rangeRing = new THREE.Mesh(rangeRingGeo, ringMat);
  group.add(rangeRing);

  const proxyCollider = new THREE.Mesh(
    new THREE.BoxGeometry(22, 14, 22),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxyCollider.position.y = 6.2;
  group.add(proxyCollider);

  return {
    group,
    batteryType: 's400',
    turret,
    podGroup,
    radarDish,
    canisterMissiles,
    canisterLids,
    tubeMuzzleAnchors,
    rangeRing,
    rangeRingGeo,
    proxyCollider,
  };
}

/**
 * Builds a Centurion C-RAM (Land-Based Phalanx M61A1 20mm Vulcan) Trailer Battery:
 * - Octagonal concrete pad + flatbed trailer with tandem dual wheels & diesel generator shelter
 * - Slewing turret yoke with iconic white Ku-band radome cupola & FLIR EO/IR tracker
 * - Elevating M61A1 6-barrel spinning rotary cannon assembly + 1,550-round ammo drum
 */
export function buildCramBatteryMesh(): BatteryVisual {
  const group = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({
    color: '#434850',
    roughness: 0.9,
    metalness: 0.08,
  });
  const oliveSandMat = new THREE.MeshStandardMaterial({
    color: '#6e6a59',
    roughness: 0.72,
    metalness: 0.2,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#292e36',
    roughness: 0.44,
    metalness: 0.74,
  });
  const gunSteelMat = new THREE.MeshStandardMaterial({
    color: '#1e222a',
    roughness: 0.28,
    metalness: 0.88,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.3,
    metalness: 0.14,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#181a1f',
    roughness: 0.9,
    metalness: 0.05,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    emissive: '#22d3ee',
    emissiveIntensity: 0.5,
    roughness: 0.12,
    metalness: 0.92,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });

  // 1. Concrete Pad + Outriggers
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 6.2, 8), padMat);
  pad.position.y = -2.95;
  pad.receiveShadow = true;
  group.add(pad);

  for (const sx of [-1.85, 1.85]) {
    for (const sz of [-2.8, 2.4]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.36), darkMetalMat);
      arm.position.set(sx * 0.72, 0.56, sz);
      const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.75, 8), darkMetalMat);
      jack.position.set(sx, 0.38, sz);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 8), darkMetalMat);
      foot.position.set(sx, 0.07, sz);
      group.add(arm, jack, foot);
    }
  }

  // 2. Towed Flatbed Trailer + Tandem Rear Bogies + Generator Shelter
  const trailerDeck = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.42, 7.1), oliveSandMat);
  trailerDeck.position.set(0, 0.84, -0.35);
  trailerDeck.castShadow = true;
  group.add(trailerDeck);

  const towBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 1.85), darkMetalMat);
  towBar.position.set(0, 0.65, 3.9);
  towBar.rotation.x = 0.18;
  group.add(towBar);

  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-2.75, -1.55]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 8), darkMetalMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.48, wz);
    group.add(axle);
    for (const wx of [-1.25, 1.25]) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, 0.48, wz);
      group.add(tire);
    }
  }

  const genShelter = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.25, 2.2), oliveSandMat);
  genShelter.position.set(0, 1.68, -2.55);
  genShelter.castShadow = true;
  const genLouvre = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.68, 1.15), darkMetalMat);
  genLouvre.position.set(0, 1.72, -2.65);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), beaconMat);
  strobe.position.set(0.75, 2.42, -3.3);
  group.add(genShelter, genLouvre, strobe);

  // 3. Slewing Centurion Turret Pedestal + Ku-Band Radome + FLIR Tracker
  const turretPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.22, 0.62, 16), darkMetalMat);
  turretPedestal.position.set(0, 1.32, 0.85);
  group.add(turretPedestal);

  const turret = new THREE.Group();
  turret.position.set(0, 1.62, 0.85);
  group.add(turret);

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.44, 1.92), oliveSandMat);
  baseBox.position.y = 0.22;
  turret.add(baseBox);

  // Twin armored trunnion yoke arms supporting the elevating gun & radome mount
  for (const yx of [-0.82, 0.82]) {
    const yokeArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.72, 0.92), oliveSandMat);
    yokeArm.position.set(yx, 1.28, 0);
    yokeArm.castShadow = true;
    turret.add(yokeArm);
  }

  // Iconic White Ku-Band Phalanx Search/Track Radome sitting atop upper yoke bridge
  const radarDish = new THREE.Group();
  radarDish.position.set(0, 2.15, -0.18);
  const domeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.78, 0.26, 18), darkMetalMat);
  domeCollar.position.y = 0.13;
  const domeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 1.45, 20), radomeMat);
  domeBody.position.y = 0.98;
  domeBody.castShadow = true;
  const domeCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    radomeMat
  );
  domeCap.position.y = 1.7;
  radarDish.add(domeCollar, domeBody, domeCap);
  turret.add(radarDish);

  // Side FLIR Thermal & Laser Tracker Pod
  const flirArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.48), darkMetalMat);
  flirArm.position.set(-1.12, 1.72, 0.22);
  const flirHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.72), oliveSandMat);
  flirHousing.position.set(-1.18, 1.72, 0.42);
  const flirLens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), lensMat);
  flirLens.rotation.x = Math.PI / 2;
  flirLens.position.set(-1.18, 1.74, 0.79);
  turret.add(flirArm, flirHousing, flirLens);

  // 4. Elevating M61A1 20mm Vulcan Weapon Carriage (podGroup pivoted at trunnion center y = 1.83 inside turret)
  const podGroup = new THREE.Group();
  podGroup.position.set(0, 1.83, 0.12);
  turret.add(podGroup);

  const breechHousing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 1.48), darkMetalMat);
  breechHousing.position.set(0, 0, 0.12);
  breechHousing.castShadow = true;
  const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.15, 16), oliveSandMat);
  ammoDrum.rotation.z = Math.PI / 2;
  ammoDrum.position.set(0, -0.56, -0.05);
  podGroup.add(breechHousing, ammoDrum);

  // Spinning 6-barrel M61A1 Vulcan rotary barrel cluster
  const cramBarrelCluster = new THREE.Group();
  cramBarrelCluster.position.set(0, 0.04, 0.75);
  const barrelGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.75, 8);
  barrelGeo.rotateX(Math.PI / 2);
  const ringR = 0.125;
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const barrel = new THREE.Mesh(barrelGeo, gunSteelMat);
    barrel.position.set(Math.cos(a) * ringR, Math.sin(a) * ringR, 0.72);
    cramBarrelCluster.add(barrel);
  }
  for (const cz of [0.22, 0.85, 1.42]) {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.09, 12), darkMetalMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.z = cz;
    cramBarrelCluster.add(clamp);
  }
  podGroup.add(cramBarrelCluster);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.04, 2.38);
  podGroup.add(muzzleAnchor);

  // 5. Ice-Cyan Terrain-Conforming C-RAM Close-In Defense Perimeter Ring
  const rangeRingGeo = buildTerrainRingGeometry(CRAM_COASTAL_RANGE - 10, CRAM_COASTAL_RANGE, 120);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const rangeRing = new THREE.Mesh(rangeRingGeo, ringMat);
  group.add(rangeRing);

  const proxyCollider = new THREE.Mesh(
    new THREE.BoxGeometry(12, 10, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxyCollider.position.y = 4.2;
  group.add(proxyCollider);

  return {
    group,
    batteryType: 'cram',
    turret,
    podGroup,
    radarDish,
    cramBarrelCluster,
    canisterMissiles: [],
    tubeMuzzleAnchors: [muzzleAnchor],
    rangeRing,
    rangeRingGeo,
    proxyCollider,
  };
}

/**
 * Builds shared multi-part 40N6 / 48N6 S-400 Interceptor geometries (~6.4m sleek long-range SAM
 * with active radar nose radome, gas-dynamic attitude vernier belt, swept tail fins & nozzle).
 */
export function buildS400InterceptorGeometries(): S400InterceptorGeometries {
  const radomeCone = new THREE.ConeGeometry(0.32, 1.35, 14);
  radomeCone.rotateX(Math.PI / 2);

  const fusePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -3.1),
    new THREE.Vector2(0.28, -3.1),
    new THREE.Vector2(0.35, -2.7),
    new THREE.Vector2(0.35, 1.95),
    new THREE.Vector2(0.32, 2.35),
    new THREE.Vector2(0.01, 2.35),
  ];
  const fuselage = new THREE.LatheGeometry(fusePts, 14);
  fuselage.rotateX(Math.PI / 2);

  const canisterCollar = new THREE.CylinderGeometry(0.37, 0.37, 0.28, 14);
  canisterCollar.rotateX(Math.PI / 2);

  const vernierBelt = new THREE.CylinderGeometry(0.365, 0.365, 0.34, 14);
  vernierBelt.rotateX(Math.PI / 2);

  const finShape = new THREE.Shape();
  finShape.moveTo(-0.56, 0);
  finShape.lineTo(0.45, 0);
  finShape.lineTo(-0.14, 0.56);
  finShape.lineTo(-0.52, 0.52);
  finShape.closePath();
  const controlFin = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  controlFin.translate(0, 0, -0.022);
  controlFin.rotateY(-Math.PI / 2);

  const nozzleSkirt = new THREE.CylinderGeometry(0.24, 0.34, 0.56, 12);
  nozzleSkirt.rotateX(Math.PI / 2);

  const throatGlow = new THREE.CircleGeometry(0.26, 12);
  throatGlow.rotateY(Math.PI);

  return {
    radomeCone,
    fuselage,
    canisterCollar,
    vernierBelt,
    controlFin,
    nozzleSkirt,
    throatGlow,
  };
}

/**
 * Builds shared multi-part Tamir Interceptor geometries (IR seeker dome, stepped fuselage,
 * forward aerodynamic canards, swept cruciform tail fins, and contoured nozzle).
 */
export function buildTamirInterceptorGeometries(): TamirInterceptorGeometries {
  const seekerDome = new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  seekerDome.rotateX(Math.PI / 2);

  const fusePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -2.05),
    new THREE.Vector2(0.25, -2.05),
    new THREE.Vector2(0.29, -1.78),
    new THREE.Vector2(0.29, 0.85),
    new THREE.Vector2(0.27, 1.55),
    new THREE.Vector2(0.24, 1.92),
    new THREE.Vector2(0.01, 1.92),
  ];
  const fuselage = new THREE.LatheGeometry(fusePts, 14);
  fuselage.rotateX(Math.PI / 2);

  const guidanceCollar = new THREE.CylinderGeometry(0.305, 0.305, 0.24, 14);
  guidanceCollar.rotateX(Math.PI / 2);

  const telemetryBand = new THREE.CylinderGeometry(0.296, 0.296, 0.16, 14);
  telemetryBand.rotateX(Math.PI / 2);

  const canardShape = new THREE.Shape();
  canardShape.moveTo(-0.22, 0);
  canardShape.lineTo(0.18, 0);
  canardShape.lineTo(-0.08, 0.28);
  canardShape.lineTo(-0.2, 0.26);
  canardShape.closePath();
  const canardFin = new THREE.ExtrudeGeometry(canardShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  canardFin.translate(0, 0, -0.016);
  canardFin.rotateY(-Math.PI / 2);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.46, 0);
  tailShape.lineTo(0.42, 0);
  tailShape.lineTo(-0.1, 0.44);
  tailShape.lineTo(-0.44, 0.42);
  tailShape.closePath();
  const tailFin = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  tailFin.translate(0, 0, -0.019);
  tailFin.rotateY(-Math.PI / 2);

  const nozzleCone = new THREE.CylinderGeometry(0.2, 0.28, 0.46, 12);
  nozzleCone.rotateX(Math.PI / 2);

  const throatGlow = new THREE.CircleGeometry(0.21, 12);
  throatGlow.rotateY(Math.PI);

  return {
    seekerDome,
    fuselage,
    guidanceCollar,
    telemetryBand,
    canardFin,
    tailFin,
    nozzleCone,
    throatGlow,
  };
}

/**
 * Builds shared multi-part 122mm Katyusha/Grad artillery rocket geometries:
 * slender tubular motor body, conical HE-frag warhead nose, white warhead band,
 * aft nozzle skirt, and 4 cruciform wrap/plate stabilizer tail fins.
 */
export function buildKatyushaRocketGeometries(): KatyushaRocketGeometries {
  const warheadCone = new THREE.ConeGeometry(0.195, 0.92, 12);
  warheadCone.rotateX(Math.PI / 2);

  const bodyPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -1.65),
    new THREE.Vector2(0.165, -1.65),
    new THREE.Vector2(0.195, -1.42),
    new THREE.Vector2(0.195, 1.38),
    new THREE.Vector2(0.01, 1.38),
  ];
  const bodyTube = new THREE.LatheGeometry(bodyPts, 12);
  bodyTube.rotateX(Math.PI / 2);

  const warheadBand = new THREE.CylinderGeometry(0.201, 0.201, 0.22, 12);
  warheadBand.rotateX(Math.PI / 2);

  const nozzleCollar = new THREE.CylinderGeometry(0.14, 0.185, 0.28, 12);
  nozzleCollar.rotateX(Math.PI / 2);

  const finShape = new THREE.Shape();
  finShape.moveTo(-0.34, 0);
  finShape.lineTo(0.24, 0);
  finShape.lineTo(-0.08, 0.28);
  finShape.lineTo(-0.32, 0.26);
  finShape.closePath();
  const tailFin = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.024,
    bevelEnabled: false,
  });
  tailFin.translate(0, 0, -0.012);
  tailFin.rotateY(-Math.PI / 2);

  const throatGlow = new THREE.CircleGeometry(0.155, 10);
  throatGlow.rotateY(Math.PI);

  return {
    warheadCone,
    bodyTube,
    warheadBand,
    nozzleCollar,
    tailFin,
    throatGlow,
  };
}

/**
 * Generates high-definition procedural aerospace PBR textures (Albedo, Normal, Roughness)
 * for multi-stage ballistic missile hulls and carbon-phenolic reentry vehicles.
 */
export function createBallisticMissileTextures(): BallisticMissileTextures {
  // 1. Hull Albedo (512x512): U = circumference (0..1), V = axial height (0..1 bottom->top)
  const w = 512;
  const h = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;

  // Base tactical aerospace matte olive-slate metallic gradient
  const baseGrad = aCtx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#6a7269');
  baseGrad.addColorStop(0.45, '#7e867c');
  baseGrad.addColorStop(0.85, '#899087');
  baseGrad.addColorStop(1.0, '#6e766f');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, w, h);

  // Subtle brushed composite micro-grain & panel tonal variation
  for (let py = 0; py < 16; py++) {
    for (let px = 0; px < 8; px++) {
      const hash = Math.abs(Math.sin((px + 1) * 19.3 + (py + 1) * 47.1) * 43758.5);
      const frac = hash - Math.floor(hash);
      const shade = Math.round((frac - 0.5) * 16);
      aCtx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(0,0,0,${-shade / 255})`;
      aCtx.fillRect(px * (w / 8), py * (h / 16), w / 8, h / 16);
    }
  }

  // Dark soot / thermal scorch gradient near engine skirt base
  const sootGrad = aCtx.createLinearGradient(0, h * 0.84, 0, h);
  sootGrad.addColorStop(0, 'rgba(18, 20, 24, 0)');
  sootGrad.addColorStop(1, 'rgba(18, 20, 24, 0.52)');
  aCtx.fillStyle = sootGrad;
  aCtx.fillRect(0, h * 0.84, w, h * 0.16);

  // High-contrast aerospace roll-tracking stripes & tactical markings
  aCtx.fillStyle = '#d97706';
  aCtx.fillRect(0, h * 0.24, w, h * 0.045);
  aCtx.fillStyle = '#1f242c';
  for (let sx = 0; sx < w; sx += 128) {
    aCtx.fillRect(sx, h * 0.24, 64, h * 0.045);
    aCtx.fillRect(sx + 24, h * 0.62, 48, h * 0.025);
  }

  // Stage separation hazard chevron band near upper collar
  aCtx.fillStyle = '#b91c1c';
  aCtx.fillRect(0, h * 0.10, w, h * 0.018);
  aCtx.fillStyle = '#f59e0b';
  for (let cx = 0; cx < w; cx += 32) {
    aCtx.fillRect(cx, h * 0.10, 16, h * 0.018);
  }

  // Inspection access hatches & dark titanium weld seams
  aCtx.strokeStyle = 'rgba(22, 26, 32, 0.58)';
  aCtx.lineWidth = 2;
  for (let py = 32; py < h; py += 32) {
    aCtx.beginPath();
    aCtx.moveTo(0, py);
    aCtx.lineTo(w, py);
    aCtx.stroke();
  }
  aCtx.strokeStyle = 'rgba(28, 32, 38, 0.42)';
  aCtx.lineWidth = 1.5;
  for (let px = 0; px < w; px += 64) {
    aCtx.beginPath();
    aCtx.moveTo(px, 0);
    aCtx.lineTo(px, h);
    aCtx.stroke();
  }
  aCtx.fillStyle = '#3c434d';
  aCtx.fillRect(w * 0.18, h * 0.42, 38, 22);
  aCtx.fillRect(w * 0.68, h * 0.72, 34, 24);
  aCtx.strokeStyle = '#9ca3af';
  aCtx.strokeRect(w * 0.18, h * 0.42, 38, 22);
  aCtx.strokeRect(w * 0.68, h * 0.72, 34, 24);

  // 2. Hull Heightfield -> Normal Map & Roughness Map
  const heightArr = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const seamY = y % 32 < 2 ? -0.45 : 0;
    const ribY = Math.abs((y % 64) - 4) < 2 ? 0.28 : 0;
    for (let x = 0; x < w; x++) {
      const seamX = x % 64 < 2 ? -0.35 : 0;
      const flute = Math.sin((x / w) * Math.PI * 32) * 0.08;
      const rivetRow = (y % 32 === 5 || y % 32 === 27) && x % 16 === 8 ? 0.34 : 0;
      heightArr[y * w + x] = seamY + seamX + ribY + flute + rivetRow;
    }
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const yUp = (y - 1 + h) % h;
    const yDn = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xLt = (x - 1 + w) % w;
      const xRt = (x + 1) % w;
      const dx = (heightArr[y * w + xRt] - heightArr[y * w + xLt]) * 2.4;
      const dy = (heightArr[yDn * w + x] - heightArr[yUp * w + x]) * 2.4;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      nImg.data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Roughness: crisp bare metal seams/ribs are glossier (0.30), painted panels matte (0.64), scorch high (0.85)
      let rough = 0.62;
      if (y > h * 0.85) rough = 0.84;
      else if (Math.abs((y % 64) - 4) < 3) rough = 0.30;
      else if (y % 32 < 2 || x % 64 < 2) rough = 0.78;
      const rVal = Math.round(rough * 255);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // 3. Carbon-Carbon Ablative RV Heatshield Texture (256x256)
  const rvSize = 256;
  const rvAlbedoCanvas = document.createElement('canvas');
  rvAlbedoCanvas.width = rvSize;
  rvAlbedoCanvas.height = rvSize;
  const rvACtx = rvAlbedoCanvas.getContext('2d')!;
  rvACtx.fillStyle = '#1f242c';
  rvACtx.fillRect(0, 0, rvSize, rvSize);
  for (let ty = 0; ty < rvSize; ty += 16) {
    for (let tx = 0; tx < rvSize; tx += 16) {
      const k = ((tx * 7 + ty * 13) % 19) / 19;
      const lum = Math.round(28 + k * 14);
      rvACtx.fillStyle = `rgb(${lum},${lum + 4},${lum + 10})`;
      rvACtx.fillRect(tx + 1, ty + 1, 14, 14);
    }
  }
  rvACtx.fillStyle = '#cbd5e1';
  rvACtx.fillRect(0, rvSize * 0.86, rvSize, 6);

  const rvNormalCanvas = document.createElement('canvas');
  rvNormalCanvas.width = rvSize;
  rvNormalCanvas.height = rvSize;
  const rvNCtx = rvNormalCanvas.getContext('2d')!;
  const rvNImg = rvNCtx.createImageData(rvSize, rvSize);
  for (let y = 0; y < rvSize; y++) {
    for (let x = 0; x < rvSize; x++) {
      const gx = x % 16 === 0 ? -0.45 : x % 16 === 15 ? 0.45 : 0;
      const gy = y % 16 === 0 ? -0.45 : y % 16 === 15 ? 0.45 : 0;
      const nz = 1.0;
      const inv = 1 / Math.hypot(gx, gy, nz);
      const idx = (y * rvSize + x) * 4;
      rvNImg.data[idx] = Math.round((gx * inv * 0.5 + 0.5) * 255);
      rvNImg.data[idx + 1] = Math.round((gy * inv * 0.5 + 0.5) * 255);
      rvNImg.data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      rvNImg.data[idx + 3] = 255;
    }
  }
  rvNCtx.putImageData(rvNImg, 0, 0);

  const hullAlbedo = new THREE.CanvasTexture(albedoCanvas);
  hullAlbedo.colorSpace = THREE.SRGBColorSpace;
  hullAlbedo.wrapS = THREE.RepeatWrapping;
  hullAlbedo.wrapT = THREE.ClampToEdgeWrapping;

  const hullNormal = new THREE.CanvasTexture(normalCanvas);
  hullNormal.wrapS = THREE.RepeatWrapping;
  hullNormal.wrapT = THREE.ClampToEdgeWrapping;

  const hullRoughness = new THREE.CanvasTexture(roughCanvas);
  hullRoughness.wrapS = THREE.RepeatWrapping;
  hullRoughness.wrapT = THREE.ClampToEdgeWrapping;

  const rvAlbedo = new THREE.CanvasTexture(rvAlbedoCanvas);
  rvAlbedo.colorSpace = THREE.SRGBColorSpace;
  rvAlbedo.wrapS = THREE.RepeatWrapping;
  rvAlbedo.wrapT = THREE.ClampToEdgeWrapping;

  const rvNormal = new THREE.CanvasTexture(rvNormalCanvas);
  rvNormal.wrapS = THREE.RepeatWrapping;
  rvNormal.wrapT = THREE.ClampToEdgeWrapping;

  return { hullAlbedo, hullNormal, hullRoughness, rvAlbedo, rvNormal };
}

/**
 * Builds shared aerospace-grade 3-stage geometries for a heavy long-range ballistic missile
 * (+Z forward nose tip, -Z contoured De Laval bell nozzle) with closed internal bulkheads and LOD proxies.
 */
export function buildBallisticMissileGeometries(): BallisticMissileGeometries {
  // === STAGE 1 (Lower Heavy Booster: z = -5.85 .. +0.28) ===
  const s1Pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -4.42),
    new THREE.Vector2(0.70, -4.42),
    new THREE.Vector2(0.80, -4.08),
    new THREE.Vector2(0.79, -2.55),
    new THREE.Vector2(0.77, -0.55),
    new THREE.Vector2(0.74, 0.28),
    new THREE.Vector2(0.01, 0.28),
  ];
  const stage1Body = new THREE.LatheGeometry(s1Pts, 20);
  stage1Body.rotateX(Math.PI / 2);

  // Pressurized forward tank dome bulkhead (visible when Stage 1 detaches)
  const stage1Bulkhead = new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  stage1Bulkhead.rotateX(Math.PI / 2);
  stage1Bulkhead.scale(1, 1, 0.42);

  const stage1StiffenerRing = new THREE.CylinderGeometry(0.815, 0.815, 0.26, 20);
  stage1StiffenerRing.rotateX(Math.PI / 2);

  const stage1SepCollar = new THREE.CylinderGeometry(0.758, 0.778, 0.24, 20);
  stage1SepCollar.rotateX(Math.PI / 2);

  const stage1Raceway = new THREE.BoxGeometry(0.15, 0.16, 4.15);
  const stage1ClampLug = new THREE.BoxGeometry(0.11, 0.14, 0.22);
  const stage1FinActuator = new THREE.CylinderGeometry(0.09, 0.13, 0.85, 8);
  stage1FinActuator.rotateX(Math.PI / 2);

  // Swept beveled delta stabilizer fin
  const finShape = new THREE.Shape();
  finShape.moveTo(-1.25, 0.0);
  finShape.lineTo(1.30, 0.0);
  finShape.lineTo(-0.18, 0.96);
  finShape.lineTo(-1.12, 0.94);
  finShape.closePath();
  const deltaFin = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 1,
  });
  deltaFin.translate(0, 0, -0.0375);
  deltaFin.rotateY(-Math.PI / 2);

  // Contoured Stage-1 De Laval Bell Nozzle (z = -5.85 .. -4.40)
  const bellPts: THREE.Vector2[] = [
    new THREE.Vector2(0.72, -5.85),
    new THREE.Vector2(0.62, -5.85),
    new THREE.Vector2(0.38, -4.96),
    new THREE.Vector2(0.51, -4.40),
    new THREE.Vector2(0.63, -4.40),
    new THREE.Vector2(0.45, -4.96),
    new THREE.Vector2(0.73, -5.78),
    new THREE.Vector2(0.72, -5.85),
  ];
  const nozzleBell = new THREE.LatheGeometry(bellPts, 20);
  nozzleBell.rotateX(Math.PI / 2);

  const nozzleCollar = new THREE.CylinderGeometry(0.74, 0.67, 0.28, 18);
  nozzleCollar.rotateX(Math.PI / 2);

  const throatGlow = new THREE.CircleGeometry(0.50, 16);
  throatGlow.rotateY(Math.PI);

  const stage1LowProxy = new THREE.CylinderGeometry(0.74, 0.80, 6.0, 10);
  stage1LowProxy.rotateX(Math.PI / 2);

  // === STAGE 2 (Upper Sustainer & Vented Interstage: z = +0.26 .. +4.72) ===
  const s2Pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.26),
    new THREE.Vector2(0.73, 0.26),
    new THREE.Vector2(0.72, 0.96),
    new THREE.Vector2(0.67, 1.12),
    new THREE.Vector2(0.66, 4.44),
    new THREE.Vector2(0.58, 4.72),
    new THREE.Vector2(0.01, 4.72),
  ];
  const stage2Body = new THREE.LatheGeometry(s2Pts, 20);
  stage2Body.rotateX(Math.PI / 2);

  const stage2Bulkhead = new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  stage2Bulkhead.rotateX(Math.PI / 2);
  stage2Bulkhead.scale(1, 1, 0.42);

  const stage2SepCollar = new THREE.CylinderGeometry(0.61, 0.675, 0.22, 18);
  stage2SepCollar.rotateX(Math.PI / 2);

  const stage2Raceway = new THREE.BoxGeometry(0.12, 0.13, 3.15);
  const stage2VernierPod = new THREE.BoxGeometry(0.16, 0.22, 0.58);

  // Vacuum-expanded Stage-2 Sustainer Nozzle (nested inside interstage until Stage 1 separates!)
  const s2BellPts: THREE.Vector2[] = [
    new THREE.Vector2(0.47, -0.35),
    new THREE.Vector2(0.39, -0.35),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.31, 0.36),
    new THREE.Vector2(0.41, 0.36),
    new THREE.Vector2(0.27, 0.08),
    new THREE.Vector2(0.48, -0.31),
    new THREE.Vector2(0.47, -0.35),
  ];
  const stage2NozzleBell = new THREE.LatheGeometry(s2BellPts, 18);
  stage2NozzleBell.rotateX(Math.PI / 2);

  const stage2ThroatGlow = new THREE.CircleGeometry(0.32, 14);
  stage2ThroatGlow.rotateY(Math.PI);

  const stage2LowProxy = new THREE.CylinderGeometry(0.60, 0.72, 4.45, 10);
  stage2LowProxy.rotateX(Math.PI / 2);

  // === STAGE 3 / REENTRY VEHICLE & POST-BOOST BUS (z = +4.70 .. +8.92) ===
  const rvBusRing = new THREE.CylinderGeometry(0.555, 0.585, 0.48, 20);
  rvBusRing.rotateX(Math.PI / 2);

  const rvRcsBlister = new THREE.BoxGeometry(0.12, 0.11, 0.28);

  // Contoured triconic / tangent-ogive RV aeroshell (z = 5.12 .. 8.44)
  const rvPts: THREE.Vector2[] = [new THREE.Vector2(0.01, 5.12)];
  const rvSteps = 14;
  for (let i = 0; i <= rvSteps; i++) {
    const t = i / rvSteps;
    const z = 5.12 + t * 3.32;
    const flare = t < 0.08 ? 0.03 * (1 - t / 0.08) : 0;
    const r = (0.555 + flare) * Math.pow(Math.max(0.045, 1 - t * 0.84), 0.7);
    rvPts.push(new THREE.Vector2(r, z));
  }
  rvPts.push(new THREE.Vector2(0.01, 8.44));
  const rvHeatshield = new THREE.LatheGeometry(rvPts, 20);
  rvHeatshield.rotateX(Math.PI / 2);

  // Ablative copper-tungsten blunt nosecap (z = 8.38 .. 8.92)
  const nosePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 8.38),
    new THREE.Vector2(0.145, 8.38),
    new THREE.Vector2(0.125, 8.62),
    new THREE.Vector2(0.075, 8.82),
    new THREE.Vector2(0.0, 8.92),
  ];
  const rvNoseCap = new THREE.LatheGeometry(nosePts, 16);
  rvNoseCap.rotateX(Math.PI / 2);

  const rvLowProxy = new THREE.CylinderGeometry(0.06, 0.58, 4.2, 10);
  rvLowProxy.rotateX(Math.PI / 2);

  return {
    stage1Body,
    stage1Bulkhead,
    stage1StiffenerRing,
    stage1SepCollar,
    stage1Raceway,
    stage1ClampLug,
    stage1FinActuator,
    deltaFin,
    nozzleBell,
    nozzleCollar,
    throatGlow,
    stage1LowProxy,
    stage2Body,
    stage2Bulkhead,
    stage2SepCollar,
    stage2Raceway,
    stage2VernierPod,
    stage2NozzleBell,
    stage2ThroatGlow,
    stage2LowProxy,
    rvBusRing,
    rvRcsBlister,
    rvHeatshield,
    rvNoseCap,
    rvLowProxy,
  };
}

let cachedTelMissileTextures: BallisticMissileTextures | null = null;
function getSharedTelMissileTextures(): BallisticMissileTextures {
  if (!cachedTelMissileTextures) {
    cachedTelMissileTextures = createBallisticMissileTextures();
  }
  return cachedTelMissileTextures;
}

/**
 * Builds a proportional, highly detailed 8x8 MAZ-style Ballistic Missile TEL Launcher with
 * articulated erector girder, telescoping hydraulic lift pistons, opening hold-down clamps,
 * umbilical boom, rear flame blast deflector chute, and suspension chassis pivot.
 */
export function buildBallisticLauncherMesh(): LauncherVisual {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#635c4e',
    roughness: 0.7,
    metalness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#4b463c',
    roughness: 0.74,
    metalness: 0.25,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#2c3138',
    roughness: 0.45,
    metalness: 0.65,
  });
  const hydraulicRodMat = new THREE.MeshStandardMaterial({
    color: '#d1d5db',
    roughness: 0.18,
    metalness: 0.92,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.9,
    metalness: 0.05,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: '#888f99',
    roughness: 0.32,
    metalness: 0.8,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    emissive: '#ffae42',
    emissiveIntensity: 0.32,
    roughness: 0.15,
    metalness: 0.88,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  const mTex = getSharedTelMissileTextures();
  const stageHullMat = new THREE.MeshStandardMaterial({
    map: mTex.hullAlbedo,
    normalMap: mTex.hullNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: mTex.hullRoughness,
    roughness: 0.65,
    metalness: 0.42,
  });
  const missileSteelMat = new THREE.MeshStandardMaterial({
    color: '#2a3039',
    roughness: 0.28,
    metalness: 0.82,
  });
  const warheadMat = new THREE.MeshStandardMaterial({
    map: mTex.rvAlbedo,
    normalMap: mTex.rvNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.58,
    metalness: 0.26,
  });
  const noseCapMat = new THREE.MeshStandardMaterial({
    color: '#b4532a',
    roughness: 0.3,
    metalness: 0.72,
  });

  // Grounded gravel/concrete stabilization pad skirt beneath wheels (buried -5.5m into terrain slopes)
  const basePad = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 5.6, 11.4),
    new THREE.MeshStandardMaterial({ color: '#393f47', roughness: 0.92, metalness: 0.04 })
  );
  basePad.position.y = -2.72;
  group.add(basePad);

  // 4 Heavy deployed hydraulic outrigger stabilizer legs & ground footpads (stationary against ground)
  for (const sx of [-1.72, 1.72]) {
    for (const sz of [-4.45, 0.25]) {
      const outriggerArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.44), chassisMat);
      outriggerArm.position.set(sx * 0.78, 0.92, sz);
      const legCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.15, 8), trimMat);
      legCol.position.set(sx, 0.56, sz);
      const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.2, 8), chassisMat);
      footPad.position.set(sx, 0.1, sz);
      group.add(outriggerArm, legCol, footPad);
    }
  }

  // 8 heavy off-road wheels on 4 axles
  const wheelGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.54, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.58, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.94, 8);
  axleGeo.rotateZ(Math.PI / 2);

  for (const wz of [-3.6, -1.35, 1.15, 3.55]) {
    const axle = new THREE.Mesh(axleGeo, chassisMat);
    axle.position.set(0, 0.72, wz);
    group.add(axle);
    for (const wx of [-1.48, 1.48]) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, 0.72, wz);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(wx, 0.72, wz);
      group.add(tire, hub);
    }
  }

  // Suspended vehicle chassis & upper hardware (compresses/rocks during ignition thrust)
  const chassisPivot = new THREE.Group();
  chassisPivot.position.set(0, 0, 0);
  group.add(chassisPivot);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.86, 10.1), chassisMat);
  chassis.position.y = 1.24;
  chassis.castShadow = true;
  chassisPivot.add(chassis);

  // Side armored fuel/hydraulic tanks, control boxes & spare wheel carrier
  for (const sx of [-1.18, 1.18]) {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 1.9), trimMat);
    tank.position.set(sx, 1.28, -0.15);
    const fenderFront = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 1.65), chassisMat);
    fenderFront.position.set(sx * 1.18, 1.62, 3.55);
    chassisPivot.add(tank, fenderFront);
  }
  const genShelter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.05, 1.45), trimMat);
  genShelter.position.set(0, 2.05, 1.45);
  genShelter.castShadow = true;
  chassisPivot.add(genShelter);

  // Armored forward split cab with angled nose, brow visor, windshields, mirrors, headlights & roof sensor pod
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.66, 2.6), hullMat);
  cab.position.set(0, 2.48, 3.55);
  cab.castShadow = true;
  chassisPivot.add(cab);

  const cabVisor = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 0.42), trimMat);
  cabVisor.position.set(0, 3.24, 4.92);
  cabVisor.rotation.x = 0.2;
  chassisPivot.add(cabVisor);

  for (const wx of [-0.62, 0.62]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.54, 0.08), cabGlassMat);
    pane.position.set(wx, 2.72, 4.86);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.08), chassisMat);
    grille.position.set(wx, 2.06, 4.86);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightMat);
    headlight.position.set(wx * 1.5, 1.72, 4.88);
    chassisPivot.add(pane, grille, headlight);
  }
  for (const mx of [-1.42, 1.42]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.24), chassisMat);
    mirror.position.set(mx, 2.68, 4.55);
    chassisPivot.add(mirror);
  }

  // Roof GPS/inertial sensor dome & whip comms mast
  const sensorPod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.28, 10), trimMat);
  sensorPod.position.set(-0.72, 3.44, 3.55);
  const whipMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.9, 6), chassisMat);
  whipMast.position.set(0.95, 4.25, 2.65);
  chassisPivot.add(sensorPod, whipMast);

  // Readiness status beacon cleanly atop cab roof
  const statusBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#22c55e' })
  );
  statusBeacon.position.set(0, 3.56, 3.55);
  chassisPivot.add(statusBeacon);

  // Twin telescoping hydraulic lift cylinders (mounted at chassis z=+0.55)
  const pistonOuterGeo = new THREE.CylinderGeometry(0.18, 0.2, 2.35, 10);
  pistonOuterGeo.translate(0, 1.175, 0);
  pistonOuterGeo.rotateX(Math.PI / 2);
  const pistonInnerGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.55, 10);
  pistonInnerGeo.translate(0, 1.275, 0);
  pistonInnerGeo.rotateX(Math.PI / 2);

  const pistonOuterLeft = new THREE.Mesh(pistonOuterGeo, trimMat);
  pistonOuterLeft.position.set(-0.78, 1.78, 0.55);
  const pistonOuterRight = new THREE.Mesh(pistonOuterGeo, trimMat);
  pistonOuterRight.position.set(0.78, 1.78, 0.55);
  const pistonInnerLeft = new THREE.Mesh(pistonInnerGeo, hydraulicRodMat);
  const pistonInnerRight = new THREE.Mesh(pistonInnerGeo, hydraulicRodMat);
  chassisPivot.add(pistonOuterLeft, pistonOuterRight, pistonInnerLeft, pistonInnerRight);

  // Articulated Launch Erector Girder (hinges at rear z = -3.15)
  const erectorGroup = new THREE.Group();
  erectorGroup.position.set(0, 1.88, -3.15);
  erectorGroup.rotation.x = -Math.PI * 0.34;

  // Twin longitudinal girder side-rails + cross braces + angled flame blast deflector chute
  for (const gx of [-0.52, 0.52]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 8.6), chassisMat);
    girder.position.set(gx, 0.26, 3.85);
    erectorGroup.add(girder);
  }
  for (const bz of [0.4, 2.0, 3.6, 5.2, 6.8]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.32, 0.36), hullMat);
    cross.position.set(0, 0.34, bz);
    erectorGroup.add(cross);
  }
  const rearDeflector = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.15, 0.42), chassisMat);
  rearDeflector.position.set(0, 0.72, -0.68);
  rearDeflector.rotation.x = -0.58;
  erectorGroup.add(rearDeflector);

  // Target anchor points inside erectorGroup for telescopic lift cylinders
  const pistonMountLeft = new THREE.Object3D();
  pistonMountLeft.position.set(-0.78, 0.15, 3.7);
  const pistonMountRight = new THREE.Object3D();
  pistonMountRight.position.set(0.78, 0.15, 3.7);
  erectorGroup.add(pistonMountLeft, pistonMountRight);

  // Hold-down clamp jaws (articulate open outward at ignition)
  const clampGeo = new THREE.BoxGeometry(0.32, 0.88, 0.45);
  clampGeo.translate(0, 0.44, 0);
  const clampLeft = new THREE.Mesh(clampGeo, hullMat);
  clampLeft.position.set(-0.82, 0.62, 1.25);
  clampLeft.rotation.z = -0.35;
  const clampRight = new THREE.Mesh(clampGeo, hullMat);
  clampRight.position.set(0.82, 0.62, 1.25);
  clampRight.rotation.z = 0.35;
  erectorGroup.add(clampLeft, clampRight);

  // Articulated power/guidance umbilical boom (swings backward/away at ignition)
  const umbilicalPivot = new THREE.Group();
  umbilicalPivot.position.set(0.68, 0.46, 5.65);
  const umbilicalMast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.18), trimMat);
  umbilicalMast.position.y = 0.68;
  const umbilicalPlug = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.26), chassisMat);
  umbilicalPlug.position.set(-0.22, 1.26, 0);
  umbilicalPivot.add(umbilicalMast, umbilicalPlug);
  erectorGroup.add(umbilicalPivot);

  // Exact world anchors for engine ignition blast & missile spawn nose exit
  const railBaseAnchor = new THREE.Object3D();
  railBaseAnchor.position.set(0, 1.15, -0.55);
  const railTipAnchor = new THREE.Object3D();
  railTipAnchor.position.set(0, 1.36, 4.15);
  erectorGroup.add(railBaseAnchor, railTipAnchor);

  // Missile mount cradle (slides axially along rail during lift-off & reload)
  const missileMountGroup = new THREE.Group();
  missileMountGroup.position.set(0, 1.38, 3.85);

  // Realistic Multi-Stage Ballistic Missile sitting cleanly on launch rail cradle (proportional to 8x8 TEL)
  const mGeos = buildBallisticMissileGeometries();
  const missileGroup = new THREE.Group();
  missileGroup.scale.setScalar(0.88);

  const stage1 = new THREE.Mesh(mGeos.stage1Body, stageHullMat);
  stage1.castShadow = true;
  const ringA = new THREE.Mesh(mGeos.stage1StiffenerRing, missileSteelMat);
  ringA.position.z = -3.7;
  const ringB = new THREE.Mesh(mGeos.stage1StiffenerRing, missileSteelMat);
  ringB.position.z = -1.65;
  const sepCollar1 = new THREE.Mesh(mGeos.stage1SepCollar, missileSteelMat);
  sepCollar1.position.z = 0.22;
  const raceway1 = new THREE.Mesh(mGeos.stage1Raceway, missileSteelMat);
  raceway1.position.set(0, 0.79, -1.85);
  const nozzle = new THREE.Mesh(mGeos.nozzleBell, missileSteelMat);
  const nozzleCollar = new THREE.Mesh(mGeos.nozzleCollar, missileSteelMat);
  nozzleCollar.position.z = -4.52;

  const stage2 = new THREE.Mesh(mGeos.stage2Body, stageHullMat);
  stage2.castShadow = true;
  const sepCollar2 = new THREE.Mesh(mGeos.stage2SepCollar, missileSteelMat);
  sepCollar2.position.z = 4.64;
  const raceway2 = new THREE.Mesh(mGeos.stage2Raceway, missileSteelMat);
  raceway2.position.set(0, 0.68, 2.75);

  const rvBus = new THREE.Mesh(mGeos.rvBusRing, missileSteelMat);
  rvBus.position.z = 4.92;
  const rvCone = new THREE.Mesh(mGeos.rvHeatshield, warheadMat);
  rvCone.castShadow = true;
  const noseCap = new THREE.Mesh(mGeos.rvNoseCap, noseCapMat);

  missileGroup.add(
    stage1,
    ringA,
    ringB,
    sepCollar1,
    raceway1,
    nozzle,
    nozzleCollar,
    stage2,
    sepCollar2,
    raceway2,
    rvBus,
    rvCone,
    noseCap
  );
  for (let f = 0; f < 4; f++) {
    const finPivot = new THREE.Group();
    finPivot.rotation.z = (f * Math.PI) / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(mGeos.deltaFin, missileSteelMat);
    fin.position.set(0, 0.72, -3.0);
    const act = new THREE.Mesh(mGeos.stage1FinActuator, missileSteelMat);
    act.position.set(0, 0.8, -3.7);
    finPivot.add(fin, act);
    missileGroup.add(finPivot);
  }

  missileMountGroup.add(missileGroup);
  erectorGroup.add(missileMountGroup);
  chassisPivot.add(erectorGroup);

  const selectionRingGeo = buildTerrainRingGeometry(6.8, 8.3, 36);
  const selMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const selectionRing = new THREE.Mesh(selectionRingGeo, selMat);
  selectionRing.visible = false;
  group.add(selectionRing);

  const cooldownRingGeo = buildTerrainRingGeometry(5.1, 6.1, 36);
  const cooldownMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const cooldownRing = new THREE.Mesh(cooldownRingGeo, cooldownMat);
  cooldownRing.visible = false;
  group.add(cooldownRing);

  const proxyCollider = new THREE.Mesh(
    new THREE.BoxGeometry(18, 15, 20),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxyCollider.position.y = 5.5;
  group.add(proxyCollider);

  return {
    group,
    launcherType: 'ballistic',
    chassisPivot,
    erectorGroup,
    missileMountGroup,
    missileVisual: missileGroup,
    pistonOuterLeft,
    pistonOuterRight,
    pistonInnerLeft,
    pistonInnerRight,
    pistonMountLeft,
    pistonMountRight,
    clampLeft,
    clampRight,
    umbilicalArm: umbilicalPivot,
    railBaseAnchor,
    railTipAnchor,
    selectionRing,
    selectionRingGeo,
    cooldownRing,
    cooldownRingGeo,
    statusBeacon,
    proxyCollider,
  };
}

/**
 * Builds an articulated 6x6 Military Truck Katyusha 20-Rocket MLRS Platform (BM-21 Grad / Ural-375D style):
 * - Grounded 3-axle chassis with mudguard wheel arches, leaf-spring detail & deployable rear stabilizer spades
 * - Detailed Ural armored hood/cab with louvered grille, visor brow, split windshields, mirrors, dual exhausts & spare wheel
 * - Slewing rear turntable with cab blast shield, sight box & twin telescoping hydraulic elevation pistons
 * - 4x5 (20-tube) bundled steel rocket pod with front muzzle collars, 20 visible warheads & per-tube ignition glow rings
 */
export function buildKatyushaLauncherMesh(): LauncherVisual {
  const group = new THREE.Group();

  const cabGreenMat = new THREE.MeshStandardMaterial({
    color: '#526143',
    roughness: 0.68,
    metalness: 0.22,
  });
  const darkOliveMat = new THREE.MeshStandardMaterial({
    color: '#37422e',
    roughness: 0.74,
    metalness: 0.26,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#23282e',
    roughness: 0.46,
    metalness: 0.72,
  });
  const hydraulicRodMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.16,
    metalness: 0.94,
  });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#434d39',
    roughness: 0.52,
    metalness: 0.5,
    side: THREE.DoubleSide,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#647059',
    roughness: 0.42,
    metalness: 0.62,
  });
  const rocketNoseMat = new THREE.MeshStandardMaterial({
    color: '#c95228',
    roughness: 0.36,
    metalness: 0.55,
  });
  const rocketTipMat = new THREE.MeshStandardMaterial({
    color: '#d4a373',
    roughness: 0.28,
    metalness: 0.75,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#17191d',
    roughness: 0.92,
    metalness: 0.05,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: '#717882',
    roughness: 0.38,
    metalness: 0.78,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: '#162235',
    emissive: '#fbbf24',
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.9,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  const padMat = new THREE.MeshStandardMaterial({
    color: '#6c6352',
    roughness: 0.96,
    metalness: 0.02,
  });
  const wheelMatSteel = new THREE.MeshStandardMaterial({
    color: '#343b36',
    roughness: 0.84,
    metalness: 0.25,
  });

  // Tapered compacted earthen stabilization berm (buried deeply to prevent edge gaps on steep terrain)
  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.0, 5.2, 12), padMat);
  basePad.scale.set(0.66, 1, 1.32);
  basePad.position.y = -2.575;
  group.add(basePad);

  const trackMat = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.1, 7.6), wheelMatSteel);
  trackMat.position.set(0, 0.02, -0.15);
  group.add(trackMat);

  // 6x6 Heavy Off-Road Wheels, Tread Collars, Hubs & 3 Axles
  const wheelGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.48, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.51, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.55, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const axleGeo = new THREE.CylinderGeometry(0.15, 0.15, 2.56, 8);
  axleGeo.rotateZ(Math.PI / 2);

  for (const wz of [-2.8, -1.28, 2.18]) {
    const axle = new THREE.Mesh(axleGeo, chassisMat);
    axle.position.set(0, 0.62, wz);
    const diffBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), chassisMat);
    diffBall.position.set(0, 0.62, wz);
    group.add(axle, diffBall);
    for (const wx of [-1.22, 1.22]) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, 0.62, wz);
      const rim = new THREE.Mesh(rimGeo, darkOliveMat);
      rim.position.set(wx, 0.62, wz);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(wx, 0.62, wz);
      group.add(tire, rim, hub);
    }
  }

  // Suspended Truck Chassis (rocks/heaves/rolls dynamically per rocket shot)
  const chassisPivot = new THREE.Group();
  chassisPivot.position.set(0, 0, 0);
  group.add(chassisPivot);

  // Dual steel I-beam ladder frame rails + crossmembers
  for (const rx of [-0.54, 0.54]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 7.85), chassisMat);
    rail.position.set(rx, 1.04, -0.1);
    rail.castShadow = true;
    chassisPivot.add(rail);
  }
  const deckBase = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 7.65), chassisMat);
  deckBase.position.set(0, 1.24, -0.15);
  chassisPivot.add(deckBase);

  // Rear cargo/turntable deck with armored side skirts & rear mudflaps
  const flatbed = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.22, 4.35), darkOliveMat);
  flatbed.position.set(0, 1.44, -1.72);
  flatbed.castShadow = true;
  chassisPivot.add(flatbed);

  for (const sx of [-1.22, 1.22]) {
    const rearArch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 2.95), darkOliveMat);
    rearArch.position.set(sx, 1.38, -2.05);
    const ammoLocker = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 1.15), darkOliveMat);
    ammoLocker.position.set(sx * 0.88, 1.04, -0.2);
    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.25, 12), chassisMat);
    fuelTank.rotation.x = Math.PI / 2;
    fuelTank.position.set(sx * 0.88, 1.02, 0.95);
    chassisPivot.add(rearArch, ammoLocker, fuelTank);
  }

  // Spare wheel carrier + stowage tool rack immediately behind cab
  const spareCarrier = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.92, 0.58), darkOliveMat);
  spareCarrier.position.set(0, 1.84, 0.14);
  const spareTire = new THREE.Mesh(wheelGeo, tireMat);
  spareTire.rotation.y = Math.PI / 2;
  spareTire.scale.setScalar(0.86);
  spareTire.position.set(-0.62, 1.94, 0.18);
  const exhaustPipeL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.75, 8), chassisMat);
  exhaustPipeL.position.set(-1.12, 2.32, 0.24);
  const exhaustPipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.75, 8), chassisMat);
  exhaustPipeR.position.set(1.12, 2.32, 0.24);
  chassisPivot.add(spareCarrier, spareTire, exhaustPipeL, exhaustPipeR);

  // Deployable Rear Stabilizer Outrigger Jacks & Steel Spades (deploy downward when armed/aiming)
  const makeStabilizer = (sx: number) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 1.12, -3.72);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.24), chassisMat);
    leg.position.set(0, -0.44, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.46), hubMat);
    shoe.position.set(0, -0.92, -0.04);
    piv.add(leg, shoe);
    chassisPivot.add(piv);
    return piv;
  };
  const stabilizerLeft = makeStabilizer(-1.02);
  const stabilizerRight = makeStabilizer(1.02);

  // Authentic Ural-375D Sculpted Hood + Louvered Grille + Side Flared Fenders + Heavy Bumper
  const hoodMain = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.96, 2.02), cabGreenMat);
  hoodMain.position.set(0, 1.8, 2.66);
  hoodMain.castShadow = true;
  const hoodTopSlope = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 1.96), cabGreenMat);
  hoodTopSlope.position.set(0, 2.26, 2.62);
  hoodTopSlope.rotation.x = 0.08;
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.78, 0.12), darkOliveMat);
  grilleFrame.position.set(0, 1.76, 3.68);
  chassisPivot.add(hoodMain, hoodTopSlope, grilleFrame);

  for (let slat = -2; slat <= 2; slat++) {
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.14), chassisMat);
    grilleBar.position.set(0, 1.76 + slat * 0.13, 3.7);
    chassisPivot.add(grilleBar);
  }

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.3, 0.42), chassisMat);
  bumper.position.set(0, 1.08, 3.78);
  const towHookL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), hubMat);
  towHookL.position.set(-0.74, 1.08, 4.02);
  const towHookR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), hubMat);
  towHookR.position.set(0.74, 1.08, 4.02);
  chassisPivot.add(bumper, towHookL, towHookR);

  // Armored Cab Structure with Visor Brow, Split Windshield, Side Glass, Mirrors, Headlights & Fenders
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.48, 1.56), cabGreenMat);
  cabBody.position.set(0, 2.12, 1.12);
  cabBody.castShadow = true;
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.14, 1.62), darkOliveMat);
  cabRoof.position.set(0, 2.9, 1.12);
  const cabVisor = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.14, 0.36), darkOliveMat);
  cabVisor.position.set(0, 2.8, 1.98);
  cabVisor.rotation.x = 0.22;
  const cabMullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.1), cabGreenMat);
  cabMullion.position.set(0, 2.46, 1.92);
  chassisPivot.add(cabBody, cabRoof, cabVisor, cabMullion);

  for (const hx of [-0.58, 0.58]) {
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.48, 0.08), cabGlassMat);
    windshield.position.set(hx, 2.46, 1.92);
    const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.88), cabGlassMat);
    sideWindow.position.set(Math.sign(hx) * 1.22, 2.44, 1.18);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), chassisMat);
    mirrorArm.position.set(Math.sign(hx) * 1.32, 2.48, 1.72);
    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.18), chassisMat);
    mirrorHead.position.set(Math.sign(hx) * 1.44, 2.46, 1.72);

    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 1.68), darkOliveMat);
    fender.position.set(Math.sign(hx) * 1.06, 1.54, 2.42);
    const fenderDrop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.14), darkOliveMat);
    fenderDrop.position.set(Math.sign(hx) * 1.06, 1.4, 3.22);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), headlightMat);
    headlight.position.set(Math.sign(hx) * 1.04, 1.66, 3.28);
    chassisPivot.add(windshield, sideWindow, mirrorArm, mirrorHead, fender, fenderDrop, headlight);
  }

  // Cab roof status readiness beacon & whip antenna
  const statusBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#22c55e' })
  );
  statusBeacon.position.set(0, 3.14, 1.12);
  const whipMast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 1.65, 6), chassisMat);
  whipMast.position.set(0.95, 3.68, 0.62);
  chassisPivot.add(statusBeacon, whipMast);

  // Rotating Turntable Pedestal + Twin Telescoping Elevation Pistons + Cab Blast Shield
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 1.56, -1.85);
  chassisPivot.add(turretGroup);

  const turntableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.08, 0.32, 16), chassisMat);
  turntableBase.position.y = 0.16;
  const turretDeck = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.22, 1.68), darkOliveMat);
  turretDeck.position.set(0, 0.36, 0.08);
  const sideFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 1.24), darkOliveMat);
  sideFrameL.position.set(-0.98, 0.78, -0.04);
  const sideFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 1.24), darkOliveMat);
  sideFrameR.position.set(0.98, 0.78, -0.04);
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.44), cabGreenMat);
  sightBox.position.set(-1.18, 0.96, 0.25);
  const blastShield = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.74, 0.14), chassisMat);
  blastShield.position.set(0, 0.78, 0.94);
  turretGroup.add(turntableBase, turretDeck, sideFrameL, sideFrameR, sightBox, blastShield);

  // Twin telescoping hydraulic lift cylinders inside turretGroup
  const pistonOuterGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.45, 10);
  pistonOuterGeo.translate(0, 0.725, 0);
  pistonOuterGeo.rotateX(Math.PI / 2);
  const pistonInnerGeo = new THREE.CylinderGeometry(0.075, 0.075, 1.65, 10);
  pistonInnerGeo.translate(0, 0.825, 0);
  pistonInnerGeo.rotateX(Math.PI / 2);

  const pistonOuterLeft = new THREE.Mesh(pistonOuterGeo, darkOliveMat);
  pistonOuterLeft.position.set(-0.74, 0.36, 0.56);
  const pistonOuterRight = new THREE.Mesh(pistonOuterGeo, darkOliveMat);
  pistonOuterRight.position.set(0.74, 0.36, 0.56);
  const pistonInnerLeft = new THREE.Mesh(pistonInnerGeo, hydraulicRodMat);
  const pistonInnerRight = new THREE.Mesh(pistonInnerGeo, hydraulicRodMat);
  turretGroup.add(pistonOuterLeft, pistonOuterRight, pistonInnerLeft, pistonInnerRight);

  // Elevating 20-Tube BM-21 Grad Rocket Pack (4 rows x 5 cols)
  const erectorGroup = new THREE.Group();
  erectorGroup.position.set(0, 1.12, -0.06);
  erectorGroup.rotation.x = -0.78;
  turretGroup.add(erectorGroup);

  // Reinforced cradle spine & 3 clamping frame bands + piston mounts
  const cradleBottom = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.2, 3.25), chassisMat);
  cradleBottom.position.set(0, -0.58, 0.14);
  const rackStrapFront = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.56, 0.18), darkOliveMat);
  rackStrapFront.position.set(0, 0.14, 1.44);
  const rackStrapMid = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.56, 0.16), chassisMat);
  rackStrapMid.position.set(0, 0.14, 0.12);
  const rackStrapRear = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.56, 0.18), darkOliveMat);
  rackStrapRear.position.set(0, 0.14, -1.22);
  erectorGroup.add(cradleBottom, rackStrapFront, rackStrapMid, rackStrapRear);

  const pistonMountLeft = new THREE.Object3D();
  pistonMountLeft.position.set(-0.74, -0.54, 1.38);
  const pistonMountRight = new THREE.Object3D();
  pistonMountRight.position.set(0.74, -0.54, 1.38);
  erectorGroup.add(pistonMountLeft, pistonMountRight);

  const tubeGeo = new THREE.CylinderGeometry(0.155, 0.155, 3.85, 12, 1, true);
  tubeGeo.rotateX(Math.PI / 2);
  const muzzleCollarGeo = new THREE.TorusGeometry(0.155, 0.025, 6, 12);
  const blastRingGeo = new THREE.RingGeometry(0.05, 0.14, 10);
  const bodySleeveGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.34, 10);
  bodySleeveGeo.rotateX(Math.PI / 2);
  const noseGeo = new THREE.ConeGeometry(0.125, 0.44, 10);
  noseGeo.rotateX(Math.PI / 2);
  const tipGeo = new THREE.ConeGeometry(0.052, 0.16, 8);
  tipGeo.rotateX(Math.PI / 2);

  const tubeMissiles: THREE.Object3D[] = [];
  const tubeFrontAnchors: THREE.Object3D[] = [];
  const tubeRearAnchors: THREE.Object3D[] = [];
  const tubeBlastRings: THREE.Mesh[] = [];

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const tx = (col - 2) * 0.39;
      const ty = (row - 1.5) * 0.36 + 0.14;

      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set(tx, ty, 0.12);
      tube.castShadow = true;
      erectorGroup.add(tube);

      const collarFront = new THREE.Mesh(muzzleCollarGeo, collarMat);
      collarFront.position.set(tx, ty, 2.02);
      erectorGroup.add(collarFront);

      const blastMat = new THREE.MeshBasicMaterial({
        color: '#fb923c',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const blastRing = new THREE.Mesh(blastRingGeo, blastMat);
      blastRing.position.set(tx, ty, -1.82);
      erectorGroup.add(blastRing);
      tubeBlastRings.push(blastRing);

      const rocketHeadGroup = new THREE.Group();
      rocketHeadGroup.position.set(tx, ty, 1.72);
      const sleeve = new THREE.Mesh(bodySleeveGeo, tubeMat);
      const nose = new THREE.Mesh(noseGeo, rocketNoseMat);
      nose.position.z = 0.28;
      const tip = new THREE.Mesh(tipGeo, rocketTipMat);
      tip.position.z = 0.52;
      rocketHeadGroup.add(sleeve, nose, tip);
      erectorGroup.add(rocketHeadGroup);
      tubeMissiles.push(rocketHeadGroup);

      const frontAnchor = new THREE.Object3D();
      frontAnchor.position.set(tx, ty, 2.22);
      erectorGroup.add(frontAnchor);
      tubeFrontAnchors.push(frontAnchor);

      const rearAnchor = new THREE.Object3D();
      rearAnchor.position.set(tx, ty, -1.96);
      erectorGroup.add(rearAnchor);
      tubeRearAnchors.push(rearAnchor);
    }
  }

  // Compatibility anchors/dummies for LauncherVisual interface
  const missileMountGroup = new THREE.Group();
  const missileVisual = new THREE.Group();
  const dummyObj = new THREE.Object3D();
  const railBaseAnchor = tubeRearAnchors[0];
  const railTipAnchor = tubeFrontAnchors[0];

  const selectionRingGeo = buildTerrainRingGeometry(5.6, 6.9, 36);
  const selMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const selectionRing = new THREE.Mesh(selectionRingGeo, selMat);
  selectionRing.visible = false;
  group.add(selectionRing);

  const cooldownRingGeo = buildTerrainRingGeometry(4.2, 5.1, 36);
  const cooldownMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const cooldownRing = new THREE.Mesh(cooldownRingGeo, cooldownMat);
  cooldownRing.visible = false;
  group.add(cooldownRing);

  const proxyCollider = new THREE.Mesh(
    new THREE.BoxGeometry(16, 13, 18),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxyCollider.position.y = 4.6;
  group.add(proxyCollider);

  return {
    group,
    launcherType: 'katyusha',
    chassisPivot,
    turretGroup,
    erectorGroup,
    missileMountGroup,
    missileVisual,
    pistonOuterLeft,
    pistonOuterRight,
    pistonInnerLeft,
    pistonInnerRight,
    pistonMountLeft,
    pistonMountRight,
    clampLeft: dummyObj,
    clampRight: dummyObj,
    umbilicalArm: dummyObj,
    railBaseAnchor,
    railTipAnchor,
    tubeMissiles,
    tubeFrontAnchors,
    tubeRearAnchors,
    tubeBlastRings,
    stabilizerLeft,
    stabilizerRight,
    selectionRing,
    selectionRingGeo,
    cooldownRing,
    cooldownRingGeo,
    statusBeacon,
    proxyCollider,
  };
}
