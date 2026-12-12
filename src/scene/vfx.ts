import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal, SEA_LEVEL, type Vec3 } from '../sim/terrain';
import { type CramProjectile, type InterceptorKind, type MissileKind } from '../sim/physics';
import {
  type BallisticFlightDNA,
  type BallisticFlightPhaseState,
  type SeparationStyle,
} from '../sim/ballisticFlightProfile';
import { type S400FlightPhaseState, type S400LaunchDNA } from '../sim/s400Profile';
import {
  buildBallisticMissileGeometries,
  buildKatyushaRocketGeometries,
  buildS400InterceptorGeometries,
  buildTamirInterceptorGeometries,
  createBallisticMissileTextures,
  createScorchCraterTexture,
  createSmokePuffTexture,
  createSoftGlowTexture,
  type BallisticMissileGeometries,
  type BallisticMissileTextures,
  type KatyushaRocketGeometries,
  type S400InterceptorGeometries,
  type TamirInterceptorGeometries,
} from './models';

export const MAX_TRAILS = 256;
export const TRAIL_NODES = 560;
const TRAIL_SAMPLE_STEP = 7.5;

interface TrailSlot {
  active: boolean;
  orphaned: boolean;
  tipSeamless: boolean;
  orphanAge: number;
  tipDist: number;
  ownerId: string;
  isInterceptor: boolean;
  count: number;
  maxAge: number;
  seedOffset: number;
  cumDist: number;
  pointsX: Float32Array;
  pointsY: Float32Array;
  pointsZ: Float32Array;
  ages: Float32Array;
  dists: Float32Array;
  turbulence: Float32Array;
  densities: Float32Array;
  heatModes: Float32Array;
  widthScale: number;
  curlFreq: number;
  mesh: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  colorAttr: THREE.BufferAttribute;
  uvAttr: THREE.BufferAttribute;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  color: THREE.Color;
}

interface CloudParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  rot: number;
  rotSpeed: number;
  peakAlpha: number;
  tintStart: THREE.Color;
  tintEnd: THREE.Color;
}

interface FlashGlow {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  baseScaleX: number;
  baseScaleY: number;
  peakOpacity: number;
  rot: number;
  color: THREE.Color;
}

interface CraterDecal {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  scale: number;
  quat: THREE.Quaternion;
}

interface ShockwaveRing {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  startRadius: number;
  endRadius: number;
  peakAlpha: number;
  color: THREE.Color;
  quat: THREE.Quaternion;
}

interface ActiveBlastLight {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  peakIntensity: number;
  colorHex: number;
  flickerPhase: number;
  flickerAmt: number;
  liveIntensity: number;
}

interface MissileRig {
  active: boolean;
  id: string;
  smokeAcc: number;
  engineBurning: boolean;
  group: THREE.Group;
  body: THREE.Group;
  plumeCone: THREE.Mesh;
  throatGlow: THREE.Mesh;
  plumeSprite: THREE.Sprite;
  haloSprite: THREE.Sprite;
}

interface S400Rig {
  active: boolean;
  id: string;
  rollAngle: number;
  smokeAcc: number;
  vernierAcc: number;
  ignited: boolean;
  group: THREE.Group;
  body: THREE.Group;
  plumeCone: THREE.Mesh;
  throatGlow: THREE.Mesh;
  vernierJets: THREE.Mesh[];
  vernierMat: THREE.MeshBasicMaterial;
  plumeSprite: THREE.Sprite;
  haloSprite: THREE.Sprite;
}

interface KatyushaRig {
  active: boolean;
  id: string;
  rollAngle: number;
  spinRate: number;
  smokeAcc: number;
  engineBurning: boolean;
  group: THREE.Group;
  body: THREE.Group;
  plumeCone: THREE.Mesh;
  throatGlow: THREE.Mesh;
  plumeSprite: THREE.Sprite;
  haloSprite: THREE.Sprite;
}

interface HeavyBallisticRig {
  active: boolean;
  id: string;
  rollAngle: number;
  rcsTimer: number;
  smokeAcc: number;
  reentrySparkAcc: number;
  stageFlashed: boolean;
  stage1Detached: boolean;
  stage2Detached: boolean;
  lodTier: 0 | 1 | 2;
  baseScale: number;
  beaconStrength: number;
  beaconColorHex: number;
  vacuumPhase: number;
  isBoostActive: boolean;
  isReentryActive: boolean;
  group: THREE.Group;
  spinGroup: THREE.Group;
  stage1Group: THREE.Group;
  stage1MidGroup: THREE.Group;
  stage1HiGroup: THREE.Group;
  stage1LowMesh: THREE.Mesh;
  stage2Group: THREE.Group;
  stage2MidGroup: THREE.Group;
  stage2HiGroup: THREE.Group;
  stage2LowMesh: THREE.Mesh;
  rvGroup: THREE.Group;
  rvMidGroup: THREE.Group;
  rvHiGroup: THREE.Group;
  rvLowMesh: THREE.Mesh;
  rvNoseMat: THREE.MeshStandardMaterial;
  throatMat1: THREE.MeshBasicMaterial;
  throatMat2: THREE.MeshBasicMaterial;
  plumeMesh: THREE.Mesh;
  plumeMat: THREE.ShaderMaterial;
  vacuumPlumeMesh: THREE.Mesh;
  vacuumPlumeMat: THREE.ShaderMaterial;
  plasmaMesh: THREE.Mesh;
  plasmaMat: THREE.ShaderMaterial;
  plumeSprite: THREE.Sprite;
  haloSprite: THREE.Sprite;
}

interface DetachedStageSlot {
  active: boolean;
  stageKind: 'stage1' | 'stage2';
  style: SeparationStyle;
  lodTier: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  quat: THREE.Quaternion;
  baseScale: number;
  age: number;
  maxLife: number;
  ventDuration: number;
  ventAcc: number;
  retroSideDir: number;
  retroDone: boolean;
  group: THREE.Group;
  stage1Root: THREE.Group;
  stage1MidGroup: THREE.Group;
  stage1HiGroup: THREE.Group;
  stage1LowMesh: THREE.Mesh;
  stage1ThroatMat: THREE.MeshBasicMaterial;
  stage2Root: THREE.Group;
  stage2MidGroup: THREE.Group;
  stage2HiGroup: THREE.Group;
  stage2LowMesh: THREE.Mesh;
  stage2ThroatMat: THREE.MeshBasicMaterial;
}

// Reusable scratch math objects (Zero GC inside animation loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vCamRight = new THREE.Vector3();
const _vPrevRight = new THREE.Vector3();
const _vCamDir = new THREE.Vector3();
const _vLat = new THREE.Vector3();
const _vWorldImpulse = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _rotSpin = new THREE.Quaternion();
const _deltaRot = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _colTmp = new THREE.Color();
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _trailBox = new THREE.Box3();
const _particleSphere = new THREE.Sphere();

export class VfxManager {
  private scene: THREE.Scene;
  private trails: TrailSlot[] = [];
  private activeTrailByOwner = new Map<string, TrailSlot>();
  private trailMat: THREE.ShaderMaterial;
  private missileRigs: MissileRig[] = [];
  private activeTamirById = new Map<string, MissileRig>();
  private s400Rigs: S400Rig[] = [];
  private activeS400ById = new Map<string, S400Rig>();
  private katyushaRigs: KatyushaRig[] = [];
  private activeKatyushaById = new Map<string, KatyushaRig>();
  private heavyRigs: HeavyBallisticRig[] = [];
  private activeHeavyById = new Map<string, HeavyBallisticRig>();
  private detachedStages: DetachedStageSlot[] = [];
  private detachedCursor = 0;
  private tamirSharedGeos: THREE.BufferGeometry[] = [];
  private tamirSharedMats: THREE.Material[] = [];
  private s400SharedGeos: THREE.BufferGeometry[] = [];
  private s400SharedMats: THREE.Material[] = [];
  private katyushaSharedGeos: THREE.BufferGeometry[] = [];
  private katyushaSharedMats: THREE.Material[] = [];
  private heavySharedGeos: THREE.BufferGeometry[] = [];
  private heavySharedMats: THREE.Material[] = [];
  private heavySharedTextures: THREE.Texture[] = [];
  private onStageImpact?: (pos: Vec3, surface: 'land' | 'water', vel: Vec3) => void;

  private cramTracerMesh: THREE.InstancedMesh;
  private readonly maxCramTracers = 512;

  private sparks: SparkParticle[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private sparkCursor = 0;

  private puffs: CloudParticle[] = [];
  private puffMesh: THREE.InstancedMesh;
  private puffAlphaAttr: THREE.InstancedBufferAttribute;
  private puffCursor = 0;

  private fireballs: CloudParticle[] = [];
  private fireballMesh: THREE.InstancedMesh;
  private fireballAlphaAttr: THREE.InstancedBufferAttribute;
  private fireballCursor = 0;

  private flashes: FlashGlow[] = [];
  private flashCursor = 0;
  private glowBillboardMesh: THREE.InstancedMesh;
  private glowAlphaAttr: THREE.InstancedBufferAttribute;
  private readonly maxGlowBillboards = 360;

  private craters: CraterDecal[] = [];
  private cratersMesh: THREE.InstancedMesh;
  private craterCursor = 0;
  private readonly maxCraters = 36;

  private shockwaves: ShockwaveRing[] = [];
  private shockwaveMesh: THREE.InstancedMesh;
  private shockColorAlphaAttr: THREE.InstancedBufferAttribute;
  private shockProgressAttr: THREE.InstancedBufferAttribute;
  private shockwaveCursor = 0;
  private readonly maxShockwaves = 48;

  private blastLights: ActiveBlastLight[] = [];
  private blastLightCursor = 0;
  private readonly maxBlastLights = 24;
  private dynamicLights: THREE.PointLight[] = [];
  private activeBlastRankScratch: ActiveBlastLight[] = [];
  private lightTargets: { x: number; y: number; z: number; intensity: number; color: number }[] = [];
  private recentExplosionFlash = 0;

  private hasActiveSparks = false;
  private hasActivePuffs = false;
  private hasActiveFireballs = false;
  private hasActiveFlashes = false;
  private hasActiveCraters = false;
  private hasActiveShockwaves = false;
  private hasActiveBlastLights = false;
  private hasActiveDetachedStages = false;

  private glowTex: THREE.CanvasTexture;
  private smokeTex: THREE.CanvasTexture;
  private craterTex: THREE.CanvasTexture;
  private sharedPlumeSpriteMat: THREE.SpriteMaterial;
  private sharedKatyushaHaloMat: THREE.SpriteMaterial;
  private qualityScale = 1.0;
  private terrainHeightFn: (x: number, z: number) => number = getTerrainHeight;
  private terrainNormalFn: (x: number, z: number) => Vec3 = getTerrainNormal;
  private seaLevel = SEA_LEVEL;

  public getExplosionFlashBoost(): number {
    return this.recentExplosionFlash;
  }

  public setQualityScale(scale: number): void {
    this.qualityScale = Math.max(0.4, Math.min(1.25, scale));
  }

  public setTerrainProvider(
    heightFn: (x: number, z: number) => number,
    normalFn: (x: number, z: number) => Vec3,
    seaLevel = SEA_LEVEL
  ): void {
    this.terrainHeightFn = heightFn;
    this.terrainNormalFn = normalFn;
    this.seaLevel = seaLevel;
  }

  public setStageImpactHandler(
    handler: ((pos: Vec3, surface: 'land' | 'water', vel: Vec3) => void) | undefined
  ): void {
    this.onStageImpact = handler;
  }

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.glowTex = createSoftGlowTexture();
    this.smokeTex = createSmokePuffTexture();
    this.craterTex = createScorchCraterTexture();
    this.sharedPlumeSpriteMat = plumeMatSpriteClone(this.glowTex);
    this.sharedKatyushaHaloMat = haloMatSpriteClone(this.glowTex);
    this.sharedKatyushaHaloMat.color.setHex(0xff9b3d);
    this.sharedKatyushaHaloMat.opacity = 0.58;

    // 1. Dense Volumetric Procedural Smoke Ribbon Shader (continuous billowing density, soft edges, zero camera flicker)
    this.trailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aColorAlpha;
        attribute vec3 aTrailUv;
        varying vec4 vColorAlpha;
        varying vec3 vTrailUv;
        void main() {
          vColorAlpha = aColorAlpha;
          vTrailUv = aTrailUv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec4 vColorAlpha;
        varying vec3 vTrailUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        void main() {
          float across = abs(vTrailUv.x * 2.0 - 1.0);
          float wispA = valueNoise(vec2(vTrailUv.y * 0.12, vTrailUv.x * 2.4 + vTrailUv.y * 0.025));
          float wispB = valueNoise(vec2(vTrailUv.y * 0.28 + 7.1, vTrailUv.x * 4.2 - vTrailUv.y * 0.045));
          float edgeJitter = (wispA - 0.46) * 0.52;
          float radial = smoothstep(0.98, 0.14, across + edgeJitter * smoothstep(0.05, 0.45, across));
          float density = smoothstep(0.10, 0.85, radial * 0.72 + wispB * 0.46);
          float tipRaw = clamp(vTrailUv.z, 0.0, 1.0);
          float tipWisp = tipRaw + (wispA - 0.46) * 0.52 * smoothstep(0.0, 0.24, tipRaw) * (1.0 - tipRaw);
          float tipMask = smoothstep(0.02, 0.94, tipWisp) * smoothstep(0.0, 0.08, tipRaw);
          float alpha = vColorAlpha.a * radial * (0.48 + 0.62 * density) * tipMask;
          if (alpha <= 0.004) discard;
          vec3 col = vColorAlpha.rgb * (0.84 + 0.24 * wispA);
          gl_FragColor = vec4(col, min(0.92, alpha));
          #include <logdepthbuf_fragment>
        }
      `,
    });

    for (let i = 0; i < MAX_TRAILS; i++) {
      const vertCount = TRAIL_NODES * 2;
      const positions = new Float32Array(vertCount * 3);
      const colorAlpha = new Float32Array(vertCount * 4);
      const trailUv = new Float32Array(vertCount * 3);
      const indices: number[] = [];
      for (let n = 0; n < TRAIL_NODES - 1; n++) {
        const a = n * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }

      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const colorAttr = new THREE.BufferAttribute(colorAlpha, 4);
      colorAttr.setUsage(THREE.DynamicDrawUsage);
      const uvAttr = new THREE.BufferAttribute(trailUv, 3);
      uvAttr.setUsage(THREE.DynamicDrawUsage);

      geo.setAttribute('position', posAttr);
      geo.setAttribute('aColorAlpha', colorAttr);
      geo.setAttribute('aTrailUv', uvAttr);
      geo.setIndex(indices);
      geo.setDrawRange(0, 0);

      const mesh = new THREE.Mesh(geo, this.trailMat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);

      this.trails.push({
        active: false,
        orphaned: false,
        tipSeamless: false,
        orphanAge: 0,
        tipDist: 0,
        ownerId: '',
        isInterceptor: false,
        count: 0,
        maxAge: 9.0,
        seedOffset: 0,
        cumDist: 0,
        pointsX: new Float32Array(TRAIL_NODES),
        pointsY: new Float32Array(TRAIL_NODES),
        pointsZ: new Float32Array(TRAIL_NODES),
        ages: new Float32Array(TRAIL_NODES),
        dists: new Float32Array(TRAIL_NODES),
        turbulence: new Float32Array(TRAIL_NODES * 2),
        densities: new Float32Array(TRAIL_NODES),
        heatModes: new Float32Array(TRAIL_NODES),
        widthScale: 1.0,
        curlFreq: 0.028,
        mesh,
        posAttr,
        colorAttr,
        uvAttr,
      });
    }

    // 2. Pre-allocate Detailed Multi-Part Tamir Interceptor Rigs (140 slots)
    const tamirGeos: TamirInterceptorGeometries = buildTamirInterceptorGeometries();
    const tamirHullMat = new THREE.MeshStandardMaterial({
      color: '#e5e9f0',
      roughness: 0.34,
      metalness: 0.48,
    });
    const tamirCollarMat = new THREE.MeshStandardMaterial({
      color: '#252b34',
      roughness: 0.3,
      metalness: 0.78,
    });
    const tamirStripeMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.42,
      metalness: 0.32,
    });
    const tamirSeekerMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.85,
    });
    const tamirFinMat = new THREE.MeshStandardMaterial({
      color: '#374151',
      roughness: 0.36,
      metalness: 0.72,
    });
    const tamirThroatMat = new THREE.MeshBasicMaterial({
      color: '#fff4cf',
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    const tamirPlumeConeGeo = new THREE.CylinderGeometry(0.18, 0.95, 1.0, 12, 4, true);
    tamirPlumeConeGeo.translate(0, -0.5, 0);
    tamirPlumeConeGeo.rotateX(Math.PI / 2);
    const tamirPlumeConeMat = new THREE.MeshBasicMaterial({
      color: '#ffc670',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: '#ffa347',
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });

    this.tamirSharedGeos.push(
      tamirGeos.seekerDome,
      tamirGeos.fuselage,
      tamirGeos.guidanceCollar,
      tamirGeos.telemetryBand,
      tamirGeos.canardFin,
      tamirGeos.tailFin,
      tamirGeos.nozzleCone,
      tamirGeos.throatGlow,
      tamirPlumeConeGeo
    );
    this.tamirSharedMats.push(
      tamirHullMat,
      tamirCollarMat,
      tamirStripeMat,
      tamirSeekerMat,
      tamirFinMat,
      tamirThroatMat,
      tamirPlumeConeMat,
      haloMat
    );

    for (let i = 0; i < 140; i++) {
      const group = new THREE.Group();
      const body = new THREE.Group();

      const fuselageMesh = new THREE.Mesh(tamirGeos.fuselage, tamirHullMat);
      const seekerMesh = new THREE.Mesh(tamirGeos.seekerDome, tamirSeekerMat);
      seekerMesh.position.z = 1.9;
      const collarMesh = new THREE.Mesh(tamirGeos.guidanceCollar, tamirCollarMat);
      collarMesh.position.z = 1.15;
      const bandMesh = new THREE.Mesh(tamirGeos.telemetryBand, tamirStripeMat);
      bandMesh.position.z = 0.25;
      const nozzleMesh = new THREE.Mesh(tamirGeos.nozzleCone, tamirCollarMat);
      nozzleMesh.position.z = -2.24;
      const throatGlow = new THREE.Mesh(tamirGeos.throatGlow, tamirThroatMat);
      throatGlow.position.z = -2.47;

      body.add(fuselageMesh, seekerMesh, collarMesh, bandMesh, nozzleMesh, throatGlow);
      for (let f = 0; f < 4; f++) {
        const finRot = (f * Math.PI) / 2 + Math.PI / 4;
        const canardPivot = new THREE.Group();
        canardPivot.rotation.z = finRot;
        const canard = new THREE.Mesh(tamirGeos.canardFin, tamirFinMat);
        canard.position.set(0, 0.26, 1.15);
        canardPivot.add(canard);

        const tailPivot = new THREE.Group();
        tailPivot.rotation.z = finRot;
        const tail = new THREE.Mesh(tamirGeos.tailFin, tamirFinMat);
        tail.position.set(0, 0.27, -1.55);
        tailPivot.add(tail);

        body.add(canardPivot, tailPivot);
      }

      const plumeCone = new THREE.Mesh(tamirPlumeConeGeo, tamirPlumeConeMat);
      plumeCone.position.z = -2.35;

      const plumeSprite = new THREE.Sprite(this.sharedPlumeSpriteMat);
      plumeSprite.scale.set(4.5, 4.5, 1);
      plumeSprite.position.z = -2.5;

      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.set(10.0, 10.0, 1);
      haloSprite.position.z = -2.4;

      group.add(body, plumeCone, haloSprite, plumeSprite);
      group.visible = false;
      this.scene.add(group);

      this.missileRigs.push({
        active: false,
        id: '',
        smokeAcc: 0,
        engineBurning: false,
        group,
        body,
        plumeCone,
        throatGlow,
        plumeSprite,
        haloSprite,
      });
    }

    // 2A. Pre-allocate Heavy S-400 40N6 Long-Range Interceptor Rigs (28 slots)
    const s400Geos: S400InterceptorGeometries = buildS400InterceptorGeometries();
    const s400HullMat = new THREE.MeshStandardMaterial({
      color: '#eef2f6',
      roughness: 0.32,
      metalness: 0.38,
    });
    const s400RadomeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.26,
      metalness: 0.28,
    });
    const s400OliveBeltMat = new THREE.MeshStandardMaterial({
      color: '#293240',
      roughness: 0.42,
      metalness: 0.58,
    });
    const s400FinMat = new THREE.MeshStandardMaterial({
      color: '#2b323b',
      roughness: 0.32,
      metalness: 0.78,
    });
    const s400ThroatMat = new THREE.MeshBasicMaterial({
      color: '#fff6d6',
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    const s400PlumeGeo = new THREE.CylinderGeometry(0.24, 1.35, 1.0, 12, 4, true);
    s400PlumeGeo.translate(0, -0.5, 0);
    s400PlumeGeo.rotateX(Math.PI / 2);
    const s400PlumeMat = new THREE.MeshBasicMaterial({
      color: '#ffd280',
      transparent: true,
      opacity: 0.80,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const s400VernierGeo = new THREE.ConeGeometry(0.18, 2.2, 8, 1, true);
    s400VernierGeo.translate(0, 1.1, 0);

    this.s400SharedGeos.push(
      s400Geos.radomeCone,
      s400Geos.fuselage,
      s400Geos.canisterCollar,
      s400Geos.vernierBelt,
      s400Geos.controlFin,
      s400Geos.nozzleSkirt,
      s400Geos.throatGlow,
      s400PlumeGeo,
      s400VernierGeo
    );
    this.s400SharedMats.push(
      s400HullMat,
      s400RadomeMat,
      s400OliveBeltMat,
      s400FinMat,
      s400ThroatMat,
      s400PlumeMat
    );

    for (let i = 0; i < 28; i++) {
      const group = new THREE.Group();
      const body = new THREE.Group();

      const fuselageMesh = new THREE.Mesh(s400Geos.fuselage, s400HullMat);
      const radomeMesh = new THREE.Mesh(s400Geos.radomeCone, s400RadomeMat);
      radomeMesh.position.z = 2.98;
      const collarF = new THREE.Mesh(s400Geos.canisterCollar, s400OliveBeltMat);
      collarF.position.z = 1.6;
      const collarA = new THREE.Mesh(s400Geos.canisterCollar, s400OliveBeltMat);
      collarA.position.z = -1.6;
      const vBelt = new THREE.Mesh(s400Geos.vernierBelt, s400FinMat);
      vBelt.position.z = 2.15;
      const nozzle = new THREE.Mesh(s400Geos.nozzleSkirt, s400FinMat);
      nozzle.position.z = -3.35;
      const throatGlow = new THREE.Mesh(s400Geos.throatGlow, s400ThroatMat);
      throatGlow.position.z = -3.65;

      body.add(fuselageMesh, radomeMesh, collarF, collarA, vBelt, nozzle, throatGlow);
      for (let f = 0; f < 4; f++) {
        const finPivot = new THREE.Group();
        finPivot.rotation.z = (f * Math.PI) / 2 + Math.PI / 4;
        const fin = new THREE.Mesh(s400Geos.controlFin, s400FinMat);
        fin.position.set(0, 0.34, -2.55);
        finPivot.add(fin);
        body.add(finPivot);
      }

      const vernierMat = new THREE.MeshBasicMaterial({
        color: '#dbeafe',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const vernierJets: THREE.Mesh[] = [];
      const jetAngles = [0, Math.PI, Math.PI * 0.5, -Math.PI * 0.5];
      for (let j = 0; j < 4; j++) {
        const jet = new THREE.Mesh(s400VernierGeo, vernierMat);
        jet.rotation.z = jetAngles[j];
        jet.position.set(
          -Math.sin(jetAngles[j]) * 0.36,
          Math.cos(jetAngles[j]) * 0.36,
          2.15
        );
        jet.visible = false;
        body.add(jet);
        vernierJets.push(jet);
      }

      const plumeCone = new THREE.Mesh(s400PlumeGeo, s400PlumeMat);
      plumeCone.position.z = -3.55;
      const plumeSprite = new THREE.Sprite(this.sharedPlumeSpriteMat);
      plumeSprite.scale.set(6.4, 6.4, 1);
      plumeSprite.position.z = -3.8;
      const haloSprite = new THREE.Sprite(haloMatSpriteClone(this.glowTex));
      haloSprite.scale.set(14.5, 14.5, 1);
      haloSprite.position.z = -3.7;

      group.add(body, plumeCone, haloSprite, plumeSprite);
      group.visible = false;
      this.scene.add(group);

      this.s400Rigs.push({
        active: false,
        id: '',
        rollAngle: 0,
        smokeAcc: 0,
        vernierAcc: 0,
        ignited: false,
        group,
        body,
        plumeCone,
        throatGlow,
        vernierJets,
        vernierMat,
        plumeSprite,
        haloSprite,
      });
    }

    // 2B. Pre-allocate 24 Multi-Stage Ballistic Missile Rigs + 16 Independent Detached Stage Slots (3-tier LOD + PBR maps)
    const mGeos = buildBallisticMissileGeometries();
    const mTex = createBallisticMissileTextures();

    // Exhaust plume cone extending -Z rearward from active nozzle bell exit
    const heavyPlumeConeGeo = new THREE.CylinderGeometry(0.42, 2.8, 1.0, 14, 8, true);
    heavyPlumeConeGeo.translate(0, -0.5, 0);
    heavyPlumeConeGeo.rotateX(Math.PI / 2);

    // Wide translucent upper-atmosphere / space vacuum expansion fan extending -Z
    const heavyVacuumFanGeo = new THREE.CylinderGeometry(0.48, 5.6, 1.0, 18, 10, true);
    heavyVacuumFanGeo.translate(0, -0.5, 0);
    heavyVacuumFanGeo.rotateX(Math.PI / 2);

    // Parabolic bow-shock shell wrapping RV tangent-ogive nosecone
    const heavyPlasmaShellGeo = new THREE.SphereGeometry(
      1.0,
      16,
      12,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.65
    );
    heavyPlasmaShellGeo.rotateX(Math.PI / 2);

    this.heavySharedTextures.push(
      mTex.hullAlbedo,
      mTex.hullNormal,
      mTex.hullRoughness,
      mTex.rvAlbedo,
      mTex.rvNormal
    );

    this.heavySharedGeos.push(
      mGeos.stage1Body,
      mGeos.stage1Bulkhead,
      mGeos.stage1StiffenerRing,
      mGeos.stage1SepCollar,
      mGeos.stage1Raceway,
      mGeos.stage1ClampLug,
      mGeos.stage1FinActuator,
      mGeos.deltaFin,
      mGeos.nozzleBell,
      mGeos.nozzleCollar,
      mGeos.throatGlow,
      mGeos.stage1LowProxy,
      mGeos.stage2Body,
      mGeos.stage2Bulkhead,
      mGeos.stage2SepCollar,
      mGeos.stage2Raceway,
      mGeos.stage2VernierPod,
      mGeos.stage2NozzleBell,
      mGeos.stage2ThroatGlow,
      mGeos.stage2LowProxy,
      mGeos.rvBusRing,
      mGeos.rvRcsBlister,
      mGeos.rvHeatshield,
      mGeos.rvNoseCap,
      mGeos.rvLowProxy,
      heavyPlumeConeGeo,
      heavyVacuumFanGeo,
      heavyPlasmaShellGeo
    );

    const heavyHullMat = new THREE.MeshStandardMaterial({
      map: mTex.hullAlbedo,
      normalMap: mTex.hullNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: mTex.hullRoughness,
      roughness: 0.65,
      metalness: 0.42,
    });
    const heavySteelMat = new THREE.MeshStandardMaterial({
      color: '#2a3039',
      roughness: 0.28,
      metalness: 0.82,
    });
    const heavyBulkheadMat = new THREE.MeshStandardMaterial({
      color: '#464f5b',
      roughness: 0.44,
      metalness: 0.66,
    });
    const heavyNozzleMat = new THREE.MeshStandardMaterial({
      color: '#1b1f27',
      roughness: 0.24,
      metalness: 0.88,
    });
    const heavyNoseCapMat = new THREE.MeshStandardMaterial({
      color: '#b4532a',
      roughness: 0.3,
      metalness: 0.72,
    });
    this.heavySharedMats.push(
      heavyHullMat,
      heavySteelMat,
      heavyBulkheadMat,
      heavyNozzleMat,
      heavyNoseCapMat
    );

    const buildStage1Subtree = (
      geoms: BallisticMissileGeometries,
      hullMat: THREE.MeshStandardMaterial,
      steelMat: THREE.MeshStandardMaterial,
      bulkMat: THREE.MeshStandardMaterial,
      nozzleMat: THREE.MeshStandardMaterial,
      throatMat: THREE.MeshBasicMaterial
    ) => {
      const stage1Group = new THREE.Group();
      const midGroup = new THREE.Group();
      const hiGroup = new THREE.Group();

      const body = new THREE.Mesh(geoms.stage1Body, hullMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const bulkhead = new THREE.Mesh(geoms.stage1Bulkhead, bulkMat);
      bulkhead.position.z = 0.28;
      const ringA = new THREE.Mesh(geoms.stage1StiffenerRing, steelMat);
      ringA.position.z = -3.7;
      const ringB = new THREE.Mesh(geoms.stage1StiffenerRing, steelMat);
      ringB.position.z = -1.65;
      const sepCollar = new THREE.Mesh(geoms.stage1SepCollar, steelMat);
      sepCollar.position.z = 0.22;
      const nozzle = new THREE.Mesh(geoms.nozzleBell, nozzleMat);
      const nozzleCollar = new THREE.Mesh(geoms.nozzleCollar, steelMat);
      nozzleCollar.position.z = -4.52;
      const throat = new THREE.Mesh(geoms.throatGlow, throatMat);
      throat.position.z = -5.78;
      midGroup.add(body, bulkhead, ringA, ringB, sepCollar, nozzle, nozzleCollar, throat);

      for (let f = 0; f < 4; f++) {
        const finPivot = new THREE.Group();
        finPivot.rotation.z = (f * Math.PI) / 2 + Math.PI / 4;
        const fin = new THREE.Mesh(geoms.deltaFin, steelMat);
        fin.position.set(0, 0.72, -3.0);
        finPivot.add(fin);
        midGroup.add(finPivot);

        const actPivot = new THREE.Group();
        actPivot.rotation.z = (f * Math.PI) / 2 + Math.PI / 4;
        const act = new THREE.Mesh(geoms.stage1FinActuator, steelMat);
        act.position.set(0, 0.80, -3.7);
        actPivot.add(act);
        hiGroup.add(actPivot);
      }

      const racewayTop = new THREE.Mesh(geoms.stage1Raceway, steelMat);
      racewayTop.position.set(0, 0.79, -1.85);
      const racewayBot = new THREE.Mesh(geoms.stage1Raceway, steelMat);
      racewayBot.position.set(0, -0.79, -1.85);
      hiGroup.add(racewayTop, racewayBot);

      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const lug = new THREE.Mesh(geoms.stage1ClampLug, bulkMat);
        lug.position.set(Math.cos(ang) * 0.76, Math.sin(ang) * 0.76, 0.24);
        lug.rotation.z = ang;
        hiGroup.add(lug);
      }

      const lowMesh = new THREE.Mesh(geoms.stage1LowProxy, hullMat);
      lowMesh.position.z = -2.8;
      lowMesh.visible = false;

      stage1Group.add(midGroup, hiGroup, lowMesh);
      return { stage1Group, midGroup, hiGroup, lowMesh };
    };

    const buildStage2Subtree = (
      geoms: BallisticMissileGeometries,
      hullMat: THREE.MeshStandardMaterial,
      steelMat: THREE.MeshStandardMaterial,
      bulkMat: THREE.MeshStandardMaterial,
      nozzleMat: THREE.MeshStandardMaterial,
      throatMat: THREE.MeshBasicMaterial
    ) => {
      const stage2Group = new THREE.Group();
      const midGroup = new THREE.Group();
      const hiGroup = new THREE.Group();

      const body = new THREE.Mesh(geoms.stage2Body, hullMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const bulkhead = new THREE.Mesh(geoms.stage2Bulkhead, bulkMat);
      bulkhead.position.z = 4.70;
      const sepCollar = new THREE.Mesh(geoms.stage2SepCollar, steelMat);
      sepCollar.position.z = 4.64;
      const s2Nozzle = new THREE.Mesh(geoms.stage2NozzleBell, nozzleMat);
      const s2Throat = new THREE.Mesh(geoms.stage2ThroatGlow, throatMat);
      s2Throat.position.z = -0.32;
      midGroup.add(body, bulkhead, sepCollar, s2Nozzle, s2Throat);

      const raceway = new THREE.Mesh(geoms.stage2Raceway, steelMat);
      raceway.position.set(0, 0.68, 2.75);
      const podL = new THREE.Mesh(geoms.stage2VernierPod, steelMat);
      podL.position.set(-0.68, 0, 1.45);
      const podR = new THREE.Mesh(geoms.stage2VernierPod, steelMat);
      podR.position.set(0.68, 0, 1.45);
      hiGroup.add(raceway, podL, podR);

      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const lug = new THREE.Mesh(geoms.stage1ClampLug, bulkMat);
        lug.position.set(Math.cos(ang) * 0.62, Math.sin(ang) * 0.62, 4.64);
        lug.rotation.z = ang;
        hiGroup.add(lug);
      }

      const lowMesh = new THREE.Mesh(geoms.stage2LowProxy, hullMat);
      lowMesh.position.z = 2.49;
      lowMesh.visible = false;

      stage2Group.add(midGroup, hiGroup, lowMesh);
      return { stage2Group, midGroup, hiGroup, lowMesh };
    };

    for (let i = 0; i < 24; i++) {
      const group = new THREE.Group();
      const spinGroup = new THREE.Group();

      const throatMat1 = new THREE.MeshBasicMaterial({
        color: '#ffba52',
        transparent: true,
        opacity: 0.95,
      });
      const throatMat2 = new THREE.MeshBasicMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.2,
      });

      const s1 = buildStage1Subtree(
        mGeos,
        heavyHullMat,
        heavySteelMat,
        heavyBulkheadMat,
        heavyNozzleMat,
        throatMat1
      );
      const s2 = buildStage2Subtree(
        mGeos,
        heavyHullMat,
        heavySteelMat,
        heavyBulkheadMat,
        heavyNozzleMat,
        throatMat2
      );

      // Stage 3: Reentry Vehicle & Post-Boost Attitude Control Bus
      const rvGroup = new THREE.Group();
      const rvMidGroup = new THREE.Group();
      const rvHiGroup = new THREE.Group();

      const rvBus = new THREE.Mesh(mGeos.rvBusRing, heavySteelMat);
      rvBus.position.z = 4.92;
      const rvNoseMat = new THREE.MeshStandardMaterial({
        map: mTex.rvAlbedo,
        normalMap: mTex.rvNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.56,
        metalness: 0.28,
        emissive: '#ff5214',
        emissiveIntensity: 0,
      });
      const rvCone = new THREE.Mesh(mGeos.rvHeatshield, rvNoseMat);
      rvCone.castShadow = true;
      const noseCap = new THREE.Mesh(mGeos.rvNoseCap, heavyNoseCapMat);
      rvMidGroup.add(rvBus, rvCone, noseCap);

      for (let q = 0; q < 4; q++) {
        const qa = (q * Math.PI) / 2;
        const blister = new THREE.Mesh(mGeos.rvRcsBlister, heavyBulkheadMat);
        blister.position.set(Math.cos(qa) * 0.57, Math.sin(qa) * 0.57, 4.92);
        blister.rotation.z = qa;
        rvHiGroup.add(blister);
      }

      const rvLowMesh = new THREE.Mesh(mGeos.rvLowProxy, rvNoseMat);
      rvLowMesh.position.z = 6.81;
      rvLowMesh.visible = false;

      rvGroup.add(rvMidGroup, rvHiGroup, rvLowMesh);
      spinGroup.add(s1.stage1Group, s2.stage2Group, rvGroup);
      group.add(spinGroup);

      const plumeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uBoost: { value: 1 },
          uExpansion: { value: 0 },
          uMachCount: { value: 3 },
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vNormalView = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            gl_Position = projectionMatrix * mv;
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uTime;
          uniform float uBoost;
          uniform float uExpansion;
          uniform float uMachCount;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            float axial = clamp(vUv.y, 0.0, 1.0);
            vec3 V = normalize(vViewPos);
            float viewDot = abs(dot(normalize(vNormalView), V));
            float edgeSoft = pow(viewDot, mix(1.4, 0.8, uExpansion));

            float pulse = sin((1.0 - axial) * (uMachCount * 6.28318) - uTime * 28.0);
            float shockDiamond = pow(max(0.0, pulse), 5.0) * (1.0 - uExpansion * 0.85) * smoothstep(0.12, 0.95, axial);
            float coreBeam = smoothstep(0.0, 0.92, axial) * (0.35 + 0.65 * pow(axial, 1.3));
            float flicker = 0.88 + 0.12 * sin(uTime * 37.0 + axial * 19.0);

            vec3 denseCore = mix(vec3(1.0, 0.48, 0.12), vec3(1.0, 0.96, 0.82), pow(axial, 1.4));
            vec3 vacuumBloom = mix(vec3(0.55, 0.72, 1.0), vec3(1.0, 0.85, 0.68), pow(axial, 2.0));
            vec3 col = mix(denseCore, vacuumBloom, uExpansion * 0.72);
            col += vec3(1.0, 0.95, 0.8) * shockDiamond * 0.65;

            float alpha = (coreBeam * (0.72 - uExpansion * 0.34) + shockDiamond * 0.38) * edgeSoft * uBoost * flicker;
            if (alpha <= 0.01) discard;
            gl_FragColor = vec4(col, min(0.95, alpha));
            #include <logdepthbuf_fragment>
          }
        `,
      });
      const plumeMesh = new THREE.Mesh(heavyPlumeConeGeo, plumeMat);
      plumeMesh.position.z = -5.80;
      plumeMesh.scale.set(1, 1, 14);
      plumeMesh.renderOrder = 4;
      group.add(plumeMesh);

      const vacuumPlumeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uHueShift: { value: 0.5 },
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vNormalView = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            gl_Position = projectionMatrix * mv;
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uTime;
          uniform float uIntensity;
          uniform float uHueShift;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            float axial = clamp(vUv.y, 0.0, 1.0);
            vec3 V = normalize(vViewPos);
            float viewDot = abs(dot(normalize(vNormalView), V));
            float centerSoft = pow(viewDot, 1.35);
            float shellRim = pow(1.0 - viewDot, 1.8) * pow(viewDot, 0.65) * 1.45;

            float wave = 0.84 + 0.16 * sin((1.0 - axial) * 18.0 - uTime * 20.0 + vUv.x * 12.566);
            float rays = 0.84 + 0.16 * cos(vUv.x * 37.699 + uTime * 3.5);
            float axialFade = smoothstep(0.0, 0.88, axial) * (0.18 + 0.82 * pow(axial, 1.35));

            vec3 warmTint = mix(vec3(0.32, 0.62, 1.0), vec3(0.68, 0.50, 1.0), uHueShift);
            vec3 nozzleHot = mix(vec3(1.0, 0.80, 0.56), vec3(0.76, 0.92, 1.0), 0.35 + uHueShift * 0.4);
            vec3 col = mix(warmTint, nozzleHot, pow(axial, 2.0));
            col += vec3(0.45, 0.80, 1.0) * shellRim * 0.35;

            float alpha = axialFade * (centerSoft * 0.36 + shellRim * 0.24) * wave * rays * uIntensity;
            if (alpha <= 0.008) discard;
            gl_FragColor = vec4(col, min(0.56, alpha));
            #include <logdepthbuf_fragment>
          }
        `,
      });
      const vacuumPlumeMesh = new THREE.Mesh(heavyVacuumFanGeo, vacuumPlumeMat);
      vacuumPlumeMesh.position.z = -5.85;
      vacuumPlumeMesh.scale.set(1.5, 1.5, 48);
      vacuumPlumeMesh.visible = false;
      vacuumPlumeMesh.renderOrder = 4;
      group.add(vacuumPlumeMesh);

      const plasmaMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uHeat: { value: 0 },
          uWarmthShift: { value: 0.5 },
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying vec3 vLocalPos;
          void main() {
            vUv = uv;
            vLocalPos = position;
            vNormalView = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            gl_Position = projectionMatrix * mv;
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uTime;
          uniform float uHeat;
          uniform float uWarmthShift;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying vec3 vLocalPos;
          void main() {
            float noseTip = clamp(vLocalPos.z * 0.7 + 0.35, 0.0, 1.0);
            vec3 V = normalize(vViewPos);
            float rim = 1.0 - abs(dot(normalize(vNormalView), V));
            float bowEdge = pow(clamp(rim * 0.85 + 0.25, 0.0, 1.0), 1.35);

            float streaks = 0.72 + 0.28 * sin(vUv.x * 38.0 + uTime * 34.0 + vLocalPos.z * 14.0)
                          * cos(vUv.x * 23.0 - uTime * 27.0);
            float trailFade = smoothstep(-0.2, 0.95, noseTip);

            vec3 whiteHot = vec3(1.0, 0.96, 0.84);
            vec3 plasmaAmber = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.36, 0.52), uWarmthShift * 0.42);
            vec3 col = mix(plasmaAmber, whiteHot, pow(noseTip, 2.2));

            float alpha = uHeat * trailFade * (0.45 + 0.55 * bowEdge) * streaks;
            if (alpha <= 0.01) discard;
            gl_FragColor = vec4(col, min(0.95, alpha));
            #include <logdepthbuf_fragment>
          }
        `,
      });
      const plasmaMesh = new THREE.Mesh(heavyPlasmaShellGeo, plasmaMat);
      plasmaMesh.position.z = 5.55;
      plasmaMesh.scale.set(1.08, 1.08, 3.7);
      plasmaMesh.visible = false;
      plasmaMesh.renderOrder = 5;
      group.add(plasmaMesh);

      const hPlumeSprite = new THREE.Sprite(this.sharedPlumeSpriteMat);
      hPlumeSprite.position.z = -5.98;
      const hHaloSprite = new THREE.Sprite(haloMatSpriteClone(this.glowTex));
      hHaloSprite.position.z = -5.45;
      group.add(hHaloSprite, hPlumeSprite);

      group.visible = false;
      this.scene.add(group);

      this.heavyRigs.push({
        active: false,
        id: '',
        rollAngle: 0,
        rcsTimer: 0,
        reentrySparkAcc: 0,
        smokeAcc: 0,
        stageFlashed: false,
        stage1Detached: false,
        stage2Detached: false,
        lodTier: 0,
        baseScale: 1.0,
        beaconStrength: 0,
        beaconColorHex: 0x9ad8ff,
        vacuumPhase: 0,
        isBoostActive: false,
        isReentryActive: false,
        group,
        spinGroup,
        stage1Group: s1.stage1Group,
        stage1MidGroup: s1.midGroup,
        stage1HiGroup: s1.hiGroup,
        stage1LowMesh: s1.lowMesh,
        stage2Group: s2.stage2Group,
        stage2MidGroup: s2.midGroup,
        stage2HiGroup: s2.hiGroup,
        stage2LowMesh: s2.lowMesh,
        rvGroup,
        rvMidGroup,
        rvHiGroup,
        rvLowMesh,
        rvNoseMat,
        throatMat1,
        throatMat2,
        plumeMesh,
        plumeMat,
        vacuumPlumeMesh,
        vacuumPlumeMat,
        plasmaMesh,
        plasmaMat,
        plumeSprite: hPlumeSprite,
        haloSprite: hHaloSprite,
      });
    }

    // 2C. Pre-allocate 16 Independent Detached Spent-Stage Rigid-Body Pool (Zero runtime allocations)
    for (let i = 0; i < 16; i++) {
      const group = new THREE.Group();
      const s1ThroatMat = new THREE.MeshBasicMaterial({
        color: '#ff9233',
        transparent: true,
        opacity: 0.9,
      });
      const s2ThroatMat = new THREE.MeshBasicMaterial({
        color: '#9ad8ff',
        transparent: true,
        opacity: 0.7,
      });
      const d1 = buildStage1Subtree(
        mGeos,
        heavyHullMat,
        heavySteelMat,
        heavyBulkheadMat,
        heavyNozzleMat,
        s1ThroatMat
      );
      const d2 = buildStage2Subtree(
        mGeos,
        heavyHullMat,
        heavySteelMat,
        heavyBulkheadMat,
        heavyNozzleMat,
        s2ThroatMat
      );
      group.add(d1.stage1Group, d2.stage2Group);
      group.visible = false;
      this.scene.add(group);

      this.detachedStages.push({
        active: false,
        stageKind: 'stage1',
        style: 'cold_pneumatic_push',
        lodTier: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        quat: new THREE.Quaternion(),
        baseScale: 1.0,
        age: 0,
        maxLife: 24,
        ventDuration: 1.2,
        ventAcc: 0,
        retroSideDir: 1,
        retroDone: false,
        group,
        stage1Root: d1.stage1Group,
        stage1MidGroup: d1.midGroup,
        stage1HiGroup: d1.hiGroup,
        stage1LowMesh: d1.lowMesh,
        stage1ThroatMat: s1ThroatMat,
        stage2Root: d2.stage2Group,
        stage2MidGroup: d2.midGroup,
        stage2HiGroup: d2.hiGroup,
        stage2LowMesh: d2.lowMesh,
        stage2ThroatMat: s2ThroatMat,
      });
    }

    // 2D. Pre-allocate 64 Katyusha 122mm Spin-Stabilized Rocket Rigs
    const kGeos: KatyushaRocketGeometries = buildKatyushaRocketGeometries();
    const kBodyMat = new THREE.MeshStandardMaterial({
      color: '#4b5540',
      roughness: 0.54,
      metalness: 0.42,
    });
    const kWarheadMat = new THREE.MeshStandardMaterial({
      color: '#c25730',
      roughness: 0.44,
      metalness: 0.46,
    });
    const kBandMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.42,
      metalness: 0.2,
    });
    const kSteelMat = new THREE.MeshStandardMaterial({
      color: '#262c34',
      roughness: 0.36,
      metalness: 0.78,
    });
    const kThroatMat = new THREE.MeshBasicMaterial({
      color: '#ffe08c',
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    const kPlumeGeo = new THREE.CylinderGeometry(0.16, 0.56, 1.0, 10, 2, true);
    kPlumeGeo.translate(0, -0.5, 0);
    kPlumeGeo.rotateX(Math.PI / 2);
    const kPlumeMat = new THREE.MeshBasicMaterial({
      color: '#ff9e3d',
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this.katyushaSharedGeos.push(
      kGeos.warheadCone,
      kGeos.bodyTube,
      kGeos.warheadBand,
      kGeos.nozzleCollar,
      kGeos.tailFin,
      kGeos.throatGlow,
      kPlumeGeo
    );
    this.katyushaSharedMats.push(kBodyMat, kWarheadMat, kBandMat, kSteelMat, kThroatMat, kPlumeMat);

    for (let i = 0; i < 64; i++) {
      const group = new THREE.Group();
      const body = new THREE.Group();

      const tubeMesh = new THREE.Mesh(kGeos.bodyTube, kBodyMat);
      const coneMesh = new THREE.Mesh(kGeos.warheadCone, kWarheadMat);
      coneMesh.position.z = 1.84;
      const bandMesh = new THREE.Mesh(kGeos.warheadBand, kBandMat);
      bandMesh.position.z = 1.24;
      const collarMesh = new THREE.Mesh(kGeos.nozzleCollar, kSteelMat);
      collarMesh.position.z = -1.78;
      const throatGlow = new THREE.Mesh(kGeos.throatGlow, kThroatMat);
      throatGlow.position.z = -1.93;

      body.add(tubeMesh, coneMesh, bandMesh, collarMesh, throatGlow);
      for (let f = 0; f < 4; f++) {
        const finPivot = new THREE.Group();
        finPivot.rotation.z = (f * Math.PI) / 2 + Math.PI / 4;
        const fin = new THREE.Mesh(kGeos.tailFin, kSteelMat);
        fin.position.set(0, 0.19, -1.42);
        finPivot.add(fin);
        body.add(finPivot);
      }

      const plumeCone = new THREE.Mesh(kPlumeGeo, kPlumeMat);
      plumeCone.position.z = -1.9;
      const plumeSprite = new THREE.Sprite(this.sharedPlumeSpriteMat);
      plumeSprite.scale.set(3.2, 3.2, 1);
      plumeSprite.position.z = -2.0;
      const haloSprite = new THREE.Sprite(this.sharedKatyushaHaloMat);
      haloSprite.scale.set(6.8, 6.8, 1);
      haloSprite.position.z = -1.95;

      group.add(body, plumeCone, haloSprite, plumeSprite);
      group.visible = false;
      this.scene.add(group);

      this.katyushaRigs.push({
        active: false,
        id: '',
        rollAngle: i * 0.7,
        spinRate: 16 + (i % 5) * 2.4,
        smokeAcc: 0,
        engineBurning: false,
        group,
        body,
        plumeCone,
        throatGlow,
        plumeSprite,
        haloSprite,
      });
    }

    // 2E. Pre-allocate Pooled 20mm Centurion C-RAM M940 Tracer Rounds (tapered aerodynamic needle InstancedMesh)
    const tracerGeo = new THREE.CylinderGeometry(0.045, 0.165, 1.0, 6);
    tracerGeo.rotateX(Math.PI / 2);
    const tracerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.cramTracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, this.maxCramTracers);
    this.cramTracerMesh.frustumCulled = false;
    this.cramTracerMesh.count = 0;
    this.cramTracerMesh.visible = false;
    this.scene.add(this.cramTracerMesh);

    // 3. Pooled Shrapnel Sparks & Embers (InstancedMesh)
    const maxSparks = 768;
    const sparkGeo = new THREE.BoxGeometry(0.32, 0.32, 2.0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, maxSparks);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    this.scene.add(this.sparkMesh);

    for (let i = 0; i < maxSparks; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1,
        size: 1,
        color: new THREE.Color('#ffaa44'),
      });
    }

    // 4. Pooled Volumetric Explosion & Rocket Smoke Clouds (NormalBlending with per-instance alpha)
    const maxPuffs = 1024;
    const puffGeo = new THREE.PlaneGeometry(1, 1);
    const puffAlphas = new Float32Array(maxPuffs);
    this.puffAlphaAttr = new THREE.InstancedBufferAttribute(puffAlphas, 1);
    this.puffAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    puffGeo.setAttribute('aAlpha', this.puffAlphaAttr);

    const puffMat = new THREE.MeshBasicMaterial({
      map: this.smokeTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    puffMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vInstAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vInstAlpha;')
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\ngl_FragColor.a *= vInstAlpha;\nif (gl_FragColor.a <= 0.004) discard;'
        );
    };

    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, maxPuffs);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.count = 0;
    this.puffMesh.renderOrder = 3;
    this.scene.add(this.puffMesh);

    for (let i = 0; i < maxPuffs; i++) {
      this.puffs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 3,
        startScale: 4,
        endScale: 24,
        rot: 0,
        rotSpeed: 0,
        peakAlpha: 0.85,
        tintStart: new THREE.Color('#8d95a3'),
        tintEnd: new THREE.Color('#5a6270'),
      });
    }

    // 5. Pooled Additive Fireball Plume Clouds (replaces artificial geometric spheres & orange rings!)
    const maxFireballs = 320;
    const fbGeo = new THREE.PlaneGeometry(1, 1);
    const fbAlphas = new Float32Array(maxFireballs);
    this.fireballAlphaAttr = new THREE.InstancedBufferAttribute(fbAlphas, 1);
    this.fireballAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    fbGeo.setAttribute('aAlpha', this.fireballAlphaAttr);

    const fbMat = new THREE.MeshBasicMaterial({
      map: this.smokeTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    fbMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vInstAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vInstAlpha;')
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\ngl_FragColor.a *= vInstAlpha;\nif (gl_FragColor.a <= 0.004) discard;'
        );
    };

    this.fireballMesh = new THREE.InstancedMesh(fbGeo, fbMat, maxFireballs);
    this.fireballMesh.frustumCulled = false;
    this.fireballMesh.count = 0;
    this.fireballMesh.renderOrder = 4;
    this.scene.add(this.fireballMesh);

    for (let i = 0; i < maxFireballs; i++) {
      this.fireballs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.8,
        startScale: 4,
        endScale: 24,
        rot: 0,
        rotSpeed: 0,
        peakAlpha: 0.95,
        tintStart: new THREE.Color('#fff4d2'),
        tintEnd: new THREE.Color('#d9480f'),
      });
    }

    // 6. Batched Additive Glow Billboards (replaces 80 FlashGlow sprites + 256 per-missile farBeaconSprites -> 1 draw call)
    const glowGeo = new THREE.PlaneGeometry(1, 1);
    const glowAlphas = new Float32Array(this.maxGlowBillboards);
    this.glowAlphaAttr = new THREE.InstancedBufferAttribute(glowAlphas, 1);
    this.glowAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    glowGeo.setAttribute('aAlpha', this.glowAlphaAttr);

    const glowBillboardMat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    glowBillboardMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vInstAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vInstAlpha;')
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\ngl_FragColor.a *= vInstAlpha;\nif (gl_FragColor.a <= 0.003) discard;'
        );
    };

    this.glowBillboardMesh = new THREE.InstancedMesh(glowGeo, glowBillboardMat, this.maxGlowBillboards);
    this.glowBillboardMesh.frustumCulled = false;
    this.glowBillboardMesh.count = 0;
    this.glowBillboardMesh.visible = false;
    this.glowBillboardMesh.renderOrder = 6;
    this.scene.add(this.glowBillboardMesh);

    for (let i = 0; i < 80; i++) {
      this.flashes.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 0.3,
        baseScaleX: 20,
        baseScaleY: 20,
        peakOpacity: 0.9,
        rot: 0,
        color: new THREE.Color('#ffe9b8'),
      });
    }

    // 7. Textured Ground Scorch Crater Decals (terrain-normal aligned & timed decay)
    const craterGeo = new THREE.CircleGeometry(9.5, 22);
    craterGeo.rotateX(-Math.PI / 2);
    const craterMat = new THREE.MeshBasicMaterial({
      map: this.craterTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.cratersMesh = new THREE.InstancedMesh(craterGeo, craterMat, this.maxCraters);
    this.cratersMesh.frustumCulled = false;
    this.cratersMesh.count = 0;
    this.scene.add(this.cratersMesh);

    for (let i = 0; i < this.maxCraters; i++) {
      this.craters.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 24,
        scale: 1,
        quat: new THREE.Quaternion(),
      });
    }

    // 7b. Volumetric Expanding Shockwave & Overpressure Rings (Instanced Shader)
    const shockGeo = new THREE.PlaneGeometry(2, 2);
    shockGeo.rotateX(-Math.PI / 2);
    const shockColorAlpha = new Float32Array(this.maxShockwaves * 4);
    const shockProgress = new Float32Array(this.maxShockwaves);
    this.shockColorAlphaAttr = new THREE.InstancedBufferAttribute(shockColorAlpha, 4);
    this.shockColorAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.shockProgressAttr = new THREE.InstancedBufferAttribute(shockProgress, 1);
    this.shockProgressAttr.setUsage(THREE.DynamicDrawUsage);
    shockGeo.setAttribute('aShockColorAlpha', this.shockColorAlphaAttr);
    shockGeo.setAttribute('aShockProgress', this.shockProgressAttr);

    const shockMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 aShockColorAlpha;
        attribute float aShockProgress;
        varying vec2 vShockUv;
        varying vec4 vShockColorAlpha;
        varying float vShockProgress;
        void main() {
          vShockUv = uv;
          vShockColorAlpha = aShockColorAlpha;
          vShockProgress = aShockProgress;
          vec4 localPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
          #endif
          vec4 mvPosition = modelViewMatrix * localPos;
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec2 vShockUv;
        varying vec4 vShockColorAlpha;
        varying float vShockProgress;
        void main() {
          vec2 p = vShockUv * 2.0 - 1.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float ang = atan(p.y, p.x);
          float ripple = 0.026 * sin(ang * 14.0 + vShockProgress * 5.0) + 0.014 * cos(ang * 23.0 - vShockProgress * 7.0);
          float rFront = 0.80 + ripple * (1.0 - vShockProgress * 0.45);
          float thickness = mix(0.115, 0.052, vShockProgress);
          float ringCore = exp(-pow((r - rFront) / thickness, 2.0));
          float innerWave = exp(-pow((r - rFront * 0.66) / (thickness * 1.45), 2.0)) * 0.42;
          float blastFill = (1.0 - smoothstep(0.0, rFront, r)) * 0.14 * (1.0 - vShockProgress);
          float edgeFade = 1.0 - smoothstep(0.86, 1.0, r);
          float fadeLife = pow(max(0.0, 1.0 - vShockProgress), 1.45);
          float intensity = (ringCore + innerWave + blastFill) * edgeFade * fadeLife;
          float alpha = vShockColorAlpha.a * intensity;
          if (alpha <= 0.004) discard;
          vec3 hotCore = mix(vShockColorAlpha.rgb, vec3(1.0, 0.98, 0.92), ringCore * (1.0 - vShockProgress * 0.6) * 0.65);
          gl_FragColor = vec4(hotCore * (1.15 + ringCore * 0.75), min(1.0, alpha));
          #include <logdepthbuf_fragment>
        }
      `,
    });

    this.shockwaveMesh = new THREE.InstancedMesh(shockGeo, shockMat, this.maxShockwaves);
    this.shockwaveMesh.frustumCulled = false;
    this.shockwaveMesh.count = 0;
    this.shockwaveMesh.renderOrder = 6;
    this.scene.add(this.shockwaveMesh);

    for (let i = 0; i < this.maxShockwaves; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 0.7,
        startRadius: 6,
        endRadius: 90,
        peakAlpha: 0.85,
        color: new THREE.Color('#ffd59e'),
        quat: new THREE.Quaternion(),
      });
    }

    // 8. Persistent Dynamic Blast PointLight Pool (8 wide-radius lights for real terrain/mountain/smoke illumination)
    for (let i = 0; i < this.maxBlastLights; i++) {
      this.blastLights.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 1.5,
        peakIntensity: 0,
        colorHex: 0xff9a3c,
        flickerPhase: 0,
        flickerAmt: 0.16,
        liveIntensity: 0,
      });
    }
    for (let i = 0; i < 8; i++) {
      const pl = new THREE.PointLight('#ff9a3c', 0, 1450, 1.7);
      this.scene.add(pl);
      this.dynamicLights.push(pl);
    }
  }

  public spawnDamageSmoke(pos: Vec3, scaleMult = 1.0, heavy = false): void {
    const startCol = heavy ? 0x3b2a22 : 0x475569;
    const endCol = 0x1e293b;
    const spd = (heavy ? 1.8 : 1.1) * scaleMult;
    this.spawnSmokeCloud(
      pos.x + (Math.random() - 0.5) * 4.5 * scaleMult,
      pos.y + 1.2 * scaleMult,
      pos.z + (Math.random() - 0.5) * 4.5 * scaleMult,
      (Math.random() - 0.5) * spd,
      (heavy ? 5.2 : 3.2) * scaleMult + Math.random() * 1.8 * scaleMult,
      (Math.random() - 0.5) * spd,
      (heavy ? 3.8 : 2.9) + Math.random() * 1.6,
      (heavy ? 2.4 : 1.6) * scaleMult,
      (heavy ? 11.5 : 7.8) * scaleMult,
      heavy ? 0.52 : 0.36,
      startCol,
      endCol
    );
  }

  public clearAll(): void {
    this.activeTrailByOwner.clear();
    this.activeTamirById.clear();
    this.activeS400ById.clear();
    this.activeKatyushaById.clear();
    this.activeHeavyById.clear();
    for (const t of this.trails) {
      t.active = false;
      t.orphaned = false;
      t.tipSeamless = false;
      t.orphanAge = 0;
      t.tipDist = 0;
      t.ownerId = '';
      t.count = 0;
      t.mesh.visible = false;
      t.mesh.geometry.setDrawRange(0, 0);
    }
    for (const r of this.missileRigs) {
      r.active = false;
      r.id = '';
      r.engineBurning = false;
      r.group.visible = false;
    }
    for (const hr of this.heavyRigs) {
      hr.active = false;
      hr.id = '';
      hr.rollAngle = 0;
      hr.rcsTimer = 0;
      hr.reentrySparkAcc = 0;
      hr.stageFlashed = false;
      hr.stage1Detached = false;
      hr.stage2Detached = false;
      hr.stage1Group.visible = true;
      hr.stage2Group.visible = true;
      hr.beaconStrength = 0;
      hr.vacuumPlumeMesh.visible = false;
      hr.group.visible = false;
    }
    for (const sr of this.s400Rigs) {
      sr.active = false;
      sr.id = '';
      sr.ignited = false;
      sr.group.visible = false;
    }
    for (const kr of this.katyushaRigs) {
      kr.active = false;
      kr.id = '';
      kr.engineBurning = false;
      kr.group.visible = false;
    }
    for (const ds of this.detachedStages) {
      ds.active = false;
      ds.group.visible = false;
    }
    for (const s of this.sparks) s.active = false;
    for (const p of this.puffs) p.active = false;
    for (const fb of this.fireballs) fb.active = false;
    for (const f of this.flashes) f.active = false;
    for (const c of this.craters) c.active = false;
    for (const sw of this.shockwaves) sw.active = false;
    for (const bl of this.blastLights) {
      bl.active = false;
      bl.liveIntensity = 0;
    }
    this.hasActiveSparks = false;
    this.hasActivePuffs = false;
    this.hasActiveFireballs = false;
    this.hasActiveFlashes = false;
    this.hasActiveCraters = false;
    this.hasActiveShockwaves = false;
    this.hasActiveBlastLights = false;
    this.hasActiveDetachedStages = false;
    this.cramTracerMesh.count = 0;
    this.cramTracerMesh.visible = false;
    this.sparkMesh.count = 0;
    this.sparkMesh.visible = false;
    this.puffMesh.count = 0;
    this.puffMesh.visible = false;
    this.fireballMesh.count = 0;
    this.fireballMesh.visible = false;
    this.glowBillboardMesh.count = 0;
    this.glowBillboardMesh.visible = false;
    this.cratersMesh.count = 0;
    this.cratersMesh.visible = false;
    this.shockwaveMesh.count = 0;
    this.shockwaveMesh.visible = false;
    this.craterCursor = 0;
    this.shockwaveCursor = 0;
    this.recentExplosionFlash = 0;
    this.lightTargets.length = 0;
    for (const l of this.dynamicLights) l.intensity = 0;
  }

  /**
   * Compiles WebGL shaders for all pooled VFX meshes & multi-stage missile rigs at startup
   * so first launch, cold eject, separation, and ground impact never stall on GL program link.
   */
  public prewarmShaders(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ): void {
    const t0 = this.trails[0];
    const r0 = this.missileRigs[0];
    const s0 = this.s400Rigs[0];
    const k0 = this.katyushaRigs[0];
    const h0 = this.heavyRigs[0];
    const d0 = this.detachedStages[0];

    const restoredStates: (() => void)[] = [];

    if (t0 && !t0.active) {
      t0.mesh.geometry.setDrawRange(0, 6);
      t0.mesh.visible = true;
      restoredStates.push(() => {
        t0.mesh.visible = false;
        t0.mesh.geometry.setDrawRange(0, 0);
      });
    }
    if (r0 && !r0.active) {
      r0.group.visible = true;
      r0.plumeCone.visible = true;
      r0.throatGlow.visible = true;
      r0.plumeSprite.visible = true;
      r0.haloSprite.visible = true;
      restoredStates.push(() => {
        r0.group.visible = false;
      });
    }
    if (s0 && !s0.active) {
      s0.group.visible = true;
      for (const j of s0.vernierJets) j.visible = true;
      s0.plumeCone.visible = true;
      s0.throatGlow.visible = true;
      s0.plumeSprite.visible = true;
      s0.haloSprite.visible = true;
      restoredStates.push(() => {
        s0.group.visible = false;
      });
    }
    if (k0 && !k0.active) {
      k0.group.visible = true;
      k0.plumeCone.visible = true;
      k0.throatGlow.visible = true;
      k0.plumeSprite.visible = true;
      k0.haloSprite.visible = true;
      restoredStates.push(() => {
        k0.group.visible = false;
      });
    }
    if (h0 && !h0.active) {
      h0.group.visible = true;
      h0.stage1HiGroup.visible = true;
      h0.stage1MidGroup.visible = true;
      h0.stage1LowMesh.visible = true;
      h0.stage2HiGroup.visible = true;
      h0.stage2MidGroup.visible = true;
      h0.stage2LowMesh.visible = true;
      h0.rvHiGroup.visible = true;
      h0.rvMidGroup.visible = true;
      h0.rvLowMesh.visible = true;
      h0.plumeMesh.visible = true;
      h0.vacuumPlumeMesh.visible = true;
      h0.plasmaMesh.visible = true;
      h0.plumeSprite.visible = true;
      h0.haloSprite.visible = true;
      restoredStates.push(() => {
        h0.group.visible = false;
        h0.vacuumPlumeMesh.visible = false;
        h0.plasmaMesh.visible = false;
      });
    }
    if (d0 && !d0.active) {
      d0.group.visible = true;
      d0.stage1Root.visible = true;
      d0.stage2Root.visible = true;
      restoredStates.push(() => {
        d0.group.visible = false;
      });
    }
    const instancedMeshes = [
      this.cramTracerMesh,
      this.sparkMesh,
      this.puffMesh,
      this.fireballMesh,
      this.glowBillboardMesh,
      this.cratersMesh,
      this.shockwaveMesh,
    ];
    for (const im of instancedMeshes) {
      if (im.count === 0) {
        im.count = 1;
        im.visible = true;
        restoredStates.push(() => {
          im.count = 0;
          im.visible = false;
        });
      }
    }

    renderer.compile(scene, camera);

    for (let i = restoredStates.length - 1; i >= 0; i--) {
      restoredStates[i]();
    }
  }

  private acquireTrail(
    ownerId: string,
    pos: Vec3,
    isInterceptor: boolean,
    dna?: BallisticFlightDNA
  ): TrailSlot {
    let slot = this.trails.find((t) => !t.active);
    if (!slot) {
      // Priority eviction when >256 trails: recycle oldest orphaned interceptor first,
      // then oldest orphaned ballistic trail, preserving active airborne missiles' trails.
      let bestCandidate: TrailSlot | null = null;
      let bestScore = -Infinity;
      for (const t of this.trails) {
        if (!t.orphaned) continue;
        const tipAge = t.count > 0 ? t.ages[t.count - 1] : t.orphanAge;
        const interceptorBonus = t.isInterceptor ? 1000 : 0;
        const score = interceptorBonus + tipAge + t.orphanAge * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestCandidate = t;
        }
      }
      slot = bestCandidate ?? this.trails[0];
    }

    if (slot.ownerId && this.activeTrailByOwner.get(slot.ownerId) === slot) {
      this.activeTrailByOwner.delete(slot.ownerId);
    }

    slot.active = true;
    slot.orphaned = false;
    slot.tipSeamless = false;
    slot.orphanAge = 0;
    slot.tipDist = 0;
    slot.ownerId = ownerId;
    slot.isInterceptor = isInterceptor;
    slot.count = 2;
    slot.maxAge = isInterceptor
      ? 42.0 * (0.92 + Math.random() * 0.16)
      : 68.0 * (0.9 + (dna ? dna.seed * 0.2 : Math.random() * 0.2));
    slot.seedOffset = dna ? dna.seed * 140 : Math.random() * 120;
    slot.widthScale = dna ? dna.smokeRibbonWidthScale : 1.0;
    slot.curlFreq = dna ? dna.smokeCurlFreq : 0.028;
    slot.cumDist = 0;

    slot.pointsX[0] = pos.x;
    slot.pointsY[0] = pos.y;
    slot.pointsZ[0] = pos.z;
    slot.ages[0] = 0;
    slot.dists[0] = slot.seedOffset;
    slot.turbulence[0] = (Math.random() - 0.5) * 1.8;
    slot.turbulence[1] = (Math.random() - 0.5) * 1.8;
    slot.densities[0] = 1.0;
    slot.heatModes[0] = 0.0;

    slot.pointsX[1] = pos.x;
    slot.pointsY[1] = pos.y;
    slot.pointsZ[1] = pos.z;
    slot.ages[1] = 0;
    slot.dists[1] = slot.seedOffset;
    slot.turbulence[2] = slot.turbulence[0];
    slot.turbulence[3] = slot.turbulence[1];
    slot.densities[1] = 1.0;
    slot.heatModes[1] = 0.0;

    this.activeTrailByOwner.set(ownerId, slot);
    slot.mesh.geometry.setDrawRange(0, 0);
    slot.mesh.visible = true;
    return slot;
  }

  public orphanTrail(ownerId: string, finalPos?: Vec3): void {
    const slot = this.activeTrailByOwner.get(ownerId);
    if (slot && slot.active) {
      if (slot.count >= 2) {
        // Drop duplicate/collapsed tip node created right after a sample push so tip tangent stays clean
        while (slot.count > 2) {
          const hi = slot.count - 1;
          const ai = slot.count - 2;
          const prevSeg = Math.hypot(
            slot.pointsX[hi] - slot.pointsX[ai],
            slot.pointsY[hi] - slot.pointsY[ai],
            slot.pointsZ[hi] - slot.pointsZ[ai]
          );
          if (prevSeg < 1.2) {
            slot.count--;
          } else {
            break;
          }
        }

        if (finalPos) {
          const headIdx = slot.count - 1;
          const anchorIdx = slot.count - 2;
          const dx = finalPos.x - slot.pointsX[anchorIdx];
          const dy = finalPos.y - slot.pointsY[anchorIdx];
          const dz = finalPos.z - slot.pointsZ[anchorIdx];
          const segDist = Math.hypot(dx, dy, dz);

          // Prevent backwards hook/kink if finalPos sits behind anchorIdx relative to prior flight tangent
          let forwardOk = true;
          if (slot.count >= 3) {
            const prevIdx = slot.count - 3;
            const pdx = slot.pointsX[anchorIdx] - slot.pointsX[prevIdx];
            const pdy = slot.pointsY[anchorIdx] - slot.pointsY[prevIdx];
            const pdz = slot.pointsZ[anchorIdx] - slot.pointsZ[prevIdx];
            if (dx * pdx + dy * pdy + dz * pdz < 0) {
              forwardOk = false;
            }
          }

          if (forwardOk && segDist >= 1.2) {
            slot.pointsX[headIdx] = finalPos.x;
            slot.pointsY[headIdx] = finalPos.y;
            slot.pointsZ[headIdx] = finalPos.z;
            slot.ages[headIdx] = 0;
            slot.dists[headIdx] = slot.dists[anchorIdx] + segDist;
            slot.cumDist = slot.dists[headIdx] - slot.seedOffset;
            slot.turbulence[headIdx * 2] = slot.turbulence[anchorIdx * 2];
            slot.turbulence[headIdx * 2 + 1] = slot.turbulence[anchorIdx * 2 + 1];
            slot.densities[headIdx] = slot.densities[anchorIdx];
            slot.heatModes[headIdx] = slot.heatModes[anchorIdx];
          } else if (slot.count > 2) {
            // Final point sits almost on top of anchorIdx (or behind it) — trim collapsed tip node cleanly
            slot.count--;
          }
          slot.tipSeamless = true;
        }

        slot.tipDist = slot.dists[slot.count - 1];
      }
      slot.orphanAge = 0;
      slot.orphaned = true;
      this.activeTrailByOwner.delete(ownerId);
    }

    const rig = this.activeTamirById.get(ownerId);
    if (rig) {
      rig.active = false;
      rig.id = '';
      rig.engineBurning = false;
      rig.group.visible = false;
      this.activeTamirById.delete(ownerId);
    }
    const sr = this.activeS400ById.get(ownerId);
    if (sr) {
      sr.active = false;
      sr.id = '';
      sr.ignited = false;
      sr.group.visible = false;
      this.activeS400ById.delete(ownerId);
    }
    const hr = this.activeHeavyById.get(ownerId);
    if (hr) {
      hr.active = false;
      hr.id = '';
      hr.group.visible = false;
      this.activeHeavyById.delete(ownerId);
    }
    const kr = this.activeKatyushaById.get(ownerId);
    if (kr) {
      kr.active = false;
      kr.id = '';
      kr.engineBurning = false;
      kr.group.visible = false;
      this.activeKatyushaById.delete(ownerId);
    }
  }

  public syncMissile(
    id: string,
    pos: Vec3,
    vel: Vec3,
    isInterceptor: boolean,
    engineBurning: boolean,
    dt = 0.016,
    flightDna?: BallisticFlightDNA,
    phaseState?: BallisticFlightPhaseState,
    interceptorKind?: InterceptorKind,
    s400Dna?: S400LaunchDNA,
    s400State?: S400FlightPhaseState,
    missileKind: MissileKind = 'ballistic'
  ): void {
    let trailDensity = 1.0;
    let trailHeat = 0.0;

    if (!isInterceptor && missileKind === 'katyusha') {
      let kRig = this.activeKatyushaById.get(id);
      if (!kRig) {
        kRig = this.katyushaRigs.find((r) => !r.active);
        if (kRig) {
          kRig.active = true;
          kRig.id = id;
          kRig.rollAngle = Math.random() * Math.PI * 2;
          kRig.spinRate = 16 + Math.random() * 8;
          kRig.smokeAcc = 0;
          kRig.engineBurning = engineBurning;
          kRig.group.visible = true;
          this.activeKatyushaById.set(id, kRig);
        }
      }

      if (kRig) {
        kRig.engineBurning = engineBurning;
        kRig.group.position.set(pos.x, pos.y, pos.z);
        _vDir.set(vel.x, vel.y, vel.z);
        if (_vDir.lengthSq() > 0.1) {
          _vDir.normalize();
          _vA.set(pos.x + _vDir.x, pos.y + _vDir.y, pos.z + _vDir.z);
          kRig.group.lookAt(_vA);
        }
        kRig.rollAngle += kRig.spinRate * dt;
        kRig.body.rotation.z = kRig.rollAngle;
        kRig.group.scale.setScalar(1.15);

        const flicker = 0.86 + Math.random() * 0.28;
        if (engineBurning) {
          kRig.plumeCone.visible = true;
          kRig.plumeCone.scale.set(0.95 * flicker, 0.95 * flicker, (5.2 + Math.random() * 1.6) * flicker);
          kRig.throatGlow.visible = true;
          kRig.plumeSprite.visible = true;
          kRig.haloSprite.visible = true;
          kRig.plumeSprite.scale.set(3.2 * flicker, 3.2 * flicker, 1);
          kRig.haloSprite.scale.set(7.2 * flicker, 7.2 * flicker, 1);
          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 440,
            color: 0xffa640,
          });

          kRig.smokeAcc += 20 * this.qualityScale * dt;
          while (kRig.smokeAcc >= 1.0) {
            kRig.smokeAcc -= 1.0;
            this.spawnSmokeCloud(
              pos.x - _vDir.x * 2.1 + (Math.random() - 0.5) * 0.5,
              pos.y - _vDir.y * 2.1 + (Math.random() - 0.5) * 0.5,
              pos.z - _vDir.z * 2.1 + (Math.random() - 0.5) * 0.5,
              -_vDir.x * 6 + (Math.random() - 0.5) * 3.5,
              -_vDir.y * 6 + 1.4,
              -_vDir.z * 6 + (Math.random() - 0.5) * 3.5,
              2.6 + Math.random() * 1.4,
              1.6,
              7.8 + Math.random() * 3.6,
              0.46,
              0xe2ddd4,
              0x7c828c
            );
          }
          trailDensity = 1.0;
          trailHeat = 0.0;
        } else {
          kRig.plumeCone.visible = false;
          kRig.throatGlow.visible = true;
          kRig.plumeSprite.visible = false;
          kRig.haloSprite.visible = false;
          trailDensity = 0.42;
          trailHeat = 0.0;
        }
      }
    } else if (!isInterceptor) {
      // Heavy Multi-Part Ballistic Missile Rig
      let hRig = this.activeHeavyById.get(id);
      if (!hRig) {
        hRig = this.heavyRigs.find((r) => !r.active);
        if (hRig) {
          hRig.active = true;
          hRig.id = id;
          hRig.rollAngle = (flightDna?.seed ?? 0) * Math.PI * 2;
          hRig.rcsTimer = 0.16;
          hRig.smokeAcc = 0;
          hRig.reentrySparkAcc = 0;
          hRig.stageFlashed = false;
          hRig.stage1Detached = false;
          hRig.stage2Detached = false;
          hRig.stage1Group.visible = true;
          hRig.stage2Group.visible = true;
          hRig.lodTier = 0;
          hRig.beaconStrength = 0;
          hRig.group.visible = true;
          this.activeHeavyById.set(id, hRig);
        }
      }

      if (hRig) {
        hRig.group.position.set(pos.x, pos.y, pos.z);
        _vDir.set(vel.x, vel.y, vel.z);
        if (_vDir.lengthSq() > 0.1) {
          _vDir.normalize();
          _vA.set(pos.x + _vDir.x, pos.y + _vDir.y, pos.z + _vDir.z);
          hRig.group.lookAt(_vA);
        }

        const bScale = flightDna ? flightDna.boosterScale : 1.0;
        hRig.baseScale = bScale;
        hRig.group.scale.setScalar(bScale);
        hRig.rollAngle += (flightDna ? flightDna.axialRollRate : 0.75) * dt;
        hRig.spinGroup.rotation.z = hRig.rollAngle;

        const boost = phaseState ? phaseState.boostFactor : engineBurning ? 1.0 : 0.0;
        const stagePulse = phaseState ? phaseState.stageTransitionPulse : 0.0;
        const s1Detached = phaseState ? phaseState.stage1Detached : false;
        const s2Detached = phaseState ? phaseState.stage2Detached : false;
        const rarefied = phaseState ? phaseState.rarefiedPlumeFactor : 0.0;
        const vacuum = phaseState ? phaseState.spaceVacuumFactor : 0.0;
        const beacon = phaseState ? phaseState.spaceBeaconIntensity : 0.0;
        const denseAtmo = phaseState ? phaseState.denseAtmosphereFactor : 1.0;
        const heat = phaseState ? phaseState.reentryHeatFactor : 0.0;
        const nowSec = performance.now() * 0.001;
        const flickerHz = flightDna ? flightDna.plumeFlickerHz : 20;
        const flicker = 0.88 + Math.sin(nowSec * flickerHz) * 0.12;

        // Frame-exact Stage 1 Booster Separation -> Independent Rigid-Body Tumble
        if (s1Detached && !hRig.stage1Detached) {
          hRig.stage1Detached = true;
          hRig.stage1Group.visible = false;
          this.spawnDetachedStage('stage1', hRig, pos, vel, flightDna, vacuum);
        }

        // Frame-exact Stage 2 Sustainer Separation -> Independent Rigid-Body Drift (RV continues alone)
        if (s2Detached && !hRig.stage2Detached) {
          hRig.stage2Detached = true;
          hRig.stage2Group.visible = false;
          this.spawnDetachedStage('stage2', hRig, pos, vel, flightDna, vacuum);
        }

        hRig.vacuumPhase = vacuum;
        hRig.isBoostActive = boost > 0.05 && !hRig.stage2Detached;
        hRig.isReentryActive = heat > 0.06;
        hRig.beaconStrength = Math.max(beacon, boost * 0.65);
        hRig.beaconColorHex =
          heat > 0.18 ? 0xff9347 : rarefied > 0.2 || vacuum > 0.35 ? 0x9ad8ff : 0xffb85c;

        // Crisp Stage-2 Vacuum Sustainer Ignition Flare
        if (stagePulse > 0.35 && !hRig.stageFlashed) {
          hRig.stageFlashed = true;
          this.spawnFlashGlow(pos.x, pos.y, pos.z, 24, 24, 0.34, 0.72, 0xdbeeff);
        }

        // Shift exhaust plume & nozzle origin cleanly from Stage-1 bell (-5.80) to Stage-2 vacuum bell (-0.34)
        const nozzleZ = hRig.stage1Detached ? -0.34 : -5.80;
        const haloZ = hRig.stage1Detached ? -0.05 : -5.45;

        if (boost > 0.04 && !hRig.stage2Detached) {
          hRig.plumeMesh.visible = true;
          hRig.plumeMesh.position.z = nozzleZ;
          hRig.plumeMat.uniforms.uTime.value = nowSec;
          hRig.plumeMat.uniforms.uBoost.value = Math.min(1.15, boost);
          hRig.plumeMat.uniforms.uExpansion.value = Math.min(1, rarefied + vacuum * 0.85);
          hRig.plumeMat.uniforms.uMachCount.value = flightDna ? flightDna.machDiamondCount : 3;

          const stage2PlumeTrim = hRig.stage1Detached ? 0.82 : 1.0;
          const pLen =
            (15 + boost * 15) *
            stage2PlumeTrim *
            (flightDna ? flightDna.plumeLengthScale : 1.0) *
            (1 + rarefied * 0.75 + vacuum * 0.45) *
            flicker;
          const pRad =
            (hRig.stage1Detached ? 0.72 : 1.0) *
            (flightDna ? flightDna.plumeCoreWidth : 1.0) *
            (1 + rarefied * (flightDna ? flightDna.highAltExpansionScale : 1.8));
          hRig.plumeMesh.scale.set(pRad, pRad, pLen);

          // Wide luminous "Space Twilight / Vacuum Exhaust Fan" in thin stratosphere & black space
          const vacFanStrength = Math.min(1.0, rarefied * 1.1 + vacuum * boost * 0.9);
          if (vacFanStrength > 0.05) {
            hRig.vacuumPlumeMesh.visible = true;
            hRig.vacuumPlumeMesh.position.z = nozzleZ - 0.06;
            hRig.vacuumPlumeMat.uniforms.uTime.value = nowSec;
            hRig.vacuumPlumeMat.uniforms.uIntensity.value = vacFanStrength;
            hRig.vacuumPlumeMat.uniforms.uHueShift.value = flightDna ? flightDna.vacuumHueShift : 0.5;
            const fanLen =
              (44 + boost * 38) *
              (flightDna ? flightDna.vacuumPlumeLength : 1.15) *
              (0.75 + vacuum * 0.55) *
              (0.94 + flicker * 0.06);
            const fanRad =
              (flightDna ? flightDna.vacuumPlumeWidth : 1.25) *
              (0.9 + vacuum * 1.45 + rarefied * 0.65);
            hRig.vacuumPlumeMesh.scale.set(fanRad, fanRad, fanLen);
          } else {
            hRig.vacuumPlumeMesh.visible = false;
          }

          hRig.throatMat1.opacity = hRig.stage1Detached ? 0.0 : 0.96;
          hRig.throatMat2.opacity = hRig.stage1Detached ? 0.96 : 0.12;
          hRig.plumeSprite.visible = true;
          hRig.plumeSprite.position.z = nozzleZ - 0.16;
          hRig.haloSprite.visible = true;
          hRig.haloSprite.position.z = haloZ;
          hRig.plumeSprite.scale.set((4.6 + vacuum * 2.2) * flicker, (4.6 + vacuum * 2.2) * flicker, 1);
          hRig.haloSprite.scale.set(
            (11 + rarefied * 18 + vacuum * 10) * flicker,
            (11 + rarefied * 18 + vacuum * 10) * flicker,
            1
          );
          (hRig.haloSprite.material as THREE.SpriteMaterial).color.setHex(
            rarefied > 0.25 || vacuum > 0.4 ? 0x94ccff : 0xff9233
          );
          (hRig.haloSprite.material as THREE.SpriteMaterial).opacity = (0.30 + vacuum * 0.16) * boost;

          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 1150 * boost,
            color: rarefied > 0.35 ? 0xaad4ff : 0xffaa44,
          });
        } else {
          hRig.plumeMesh.visible = false;
          hRig.vacuumPlumeMesh.visible = false;
          hRig.plumeSprite.visible = false;
          hRig.throatMat1.opacity = 0.08;
          // In vacuum coast near apogee, preserve residual glowing upper engine/bus & subtle sunlit optical aura
          if (vacuum > 0.35 && heat <= 0.05) {
            hRig.throatMat2.opacity = hRig.stage2Detached ? 0.0 : 0.38 + 0.14 * Math.sin(nowSec * 6.0);
            hRig.haloSprite.visible = true;
            hRig.haloSprite.position.z = hRig.stage2Detached ? 4.85 : 0.2;
            hRig.haloSprite.scale.set(11.5, 11.5, 1);
            (hRig.haloSprite.material as THREE.SpriteMaterial).color.setHex(0xa8dbff);
            (hRig.haloSprite.material as THREE.SpriteMaterial).opacity = 0.34 * vacuum;
          } else {
            hRig.throatMat2.opacity = 0.12;
            hRig.haloSprite.visible = false;
          }
        }

        // Stage 2 / Exo-Space Coasting Directional RCS Attitude Thruster Flares (zero thick smoke in vacuum!)
        if (vacuum > 0.4 && boost <= 0.08 && heat <= 0.08) {
          hRig.rcsTimer -= dt;
          if (hRig.rcsTimer <= 0) {
            hRig.rcsTimer = flightDna ? flightDna.rcsPuffInterval : 0.7;
            const rcsSide = Math.random() * Math.PI * 2;
            const rcsInt = flightDna ? flightDna.rcsIntensity : 0.75;
            const jetDirX = Math.cos(rcsSide);
            const jetDirZ = Math.sin(rcsSide);
            const jetDirY = (Math.random() - 0.5) * 0.6;

            // Crisp luminous attitude thruster flare + thin pale-cyan streaks
            this.spawnFlashGlow(
              pos.x + jetDirX * 1.4,
              pos.y + jetDirY * 1.4,
              pos.z + jetDirZ * 1.4,
              11 * rcsInt,
              8 * rcsInt,
              0.24,
              0.74 * rcsInt,
              0xa6e4ff
            );
            for (let s = 0; s < 3; s++) {
              const sp = this.sparks[this.sparkCursor];
              this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
              const jSpd = 22 + Math.random() * 18;
              sp.active = true;
              this.hasActiveSparks = true;
              sp.x = pos.x + jetDirX * 1.1;
              sp.y = pos.y + jetDirY * 1.1;
              sp.z = pos.z + jetDirZ * 1.1;
              sp.vx = vel.x * 0.45 + jetDirX * jSpd + (Math.random() - 0.5) * 6;
              sp.vy = vel.y * 0.45 + jetDirY * jSpd + (Math.random() - 0.5) * 6;
              sp.vz = vel.z * 0.45 + jetDirZ * jSpd + (Math.random() - 0.5) * 6;
              sp.age = 0;
              sp.life = 0.22 + Math.random() * 0.16;
              sp.size = 0.42 + Math.random() * 0.35;
              sp.color.setHex(0xbbeeff);
            }
          }
        }

        // Stage 3 / Atmospheric Re-entry Bow-Shock Plasma Sheath & Incandescent Heatshield Glow
        if (heat > 0.04) {
          hRig.plasmaMesh.visible = true;
          hRig.plasmaMat.uniforms.uTime.value = nowSec;
          hRig.plasmaMat.uniforms.uHeat.value = heat;
          hRig.plasmaMat.uniforms.uWarmthShift.value = flightDna ? flightDna.reentryWarmthShift : 0.5;
          const pW = (flightDna ? flightDna.reentryPlasmaWidth : 1.0) * (0.95 + heat * 0.45);
          hRig.plasmaMesh.scale.set(pW, pW, 3.6 + heat * 2.4);

          hRig.rvNoseMat.emissiveIntensity = heat * 2.8;
          hRig.rvNoseMat.emissive.setRGB(1.0, 0.34 + heat * 0.48, 0.08 + heat * 0.36);

          hRig.haloSprite.visible = true;
          hRig.haloSprite.position.z = 6.2;
          hRig.haloSprite.scale.set(10 + heat * 16, 10 + heat * 16, 1);
          (hRig.haloSprite.material as THREE.SpriteMaterial).color.setHex(
            heat > 0.6 ? 0xffb86c : 0xff6b2b
          );
          (hRig.haloSprite.material as THREE.SpriteMaterial).opacity = 0.58 * heat;

          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 950 * heat,
            color: 0xff6e2b,
          });

          // Ablation sparks peeling backward off superheated warhead
          const sparkRate =
            (flightDna ? flightDna.reentrySparkIntensity : 1.0) *
            heat *
            36 *
            this.qualityScale;
          hRig.reentrySparkAcc += sparkRate * dt;
          while (hRig.reentrySparkAcc >= 1.0) {
            hRig.reentrySparkAcc -= 1.0;
            const sp = this.sparks[this.sparkCursor];
            this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
            sp.active = true;
            this.hasActiveSparks = true;
            sp.x = pos.x + (Math.random() - 0.5) * 1.4;
            sp.y = pos.y + (Math.random() - 0.5) * 1.4;
            sp.z = pos.z + (Math.random() - 0.5) * 1.4;
            sp.vx = vel.x * 0.35 + (Math.random() - 0.5) * 18;
            sp.vy = vel.y * 0.35 + (Math.random() - 0.5) * 18;
            sp.vz = vel.z * 0.35 + (Math.random() - 0.5) * 18;
            sp.age = 0;
            sp.life = 0.25 + Math.random() * 0.38;
            sp.size = 0.45 + Math.random() * 0.55;
            sp.color.setHex(Math.random() > 0.3 ? 0xff9b3d : 0xfff3cc);
          }
        } else {
          hRig.plasmaMesh.visible = false;
          hRig.rvNoseMat.emissiveIntensity = 0;
          if (!hRig.isBoostActive && vacuum <= 0.35) {
            hRig.haloSprite.position.z = -5.35;
          }
        }

        // Continuous volumetric atmospheric rocket exhaust billows during lower-air boost (strictly zero smoke in black space!)
        if (boost > 0.14 && denseAtmo > 0.2 && !hRig.stage1Detached) {
          hRig.smokeAcc += (22 + boost * 14) * this.qualityScale * dt;
          while (hRig.smokeAcc >= 1.0) {
            hRig.smokeAcc -= 1.0;
            const exhaustX = pos.x - _vDir.x * 5.6 * bScale + (Math.random() - 0.5) * 1.4;
            const exhaustY = pos.y - _vDir.y * 5.6 * bScale + (Math.random() - 0.5) * 1.4;
            const exhaustZ = pos.z - _vDir.z * 5.6 * bScale + (Math.random() - 0.5) * 1.4;
            this.spawnSmokeCloud(
              exhaustX,
              exhaustY,
              exhaustZ,
              -_vDir.x * (10 + Math.random() * 12) + (Math.random() - 0.5) * 7,
              -_vDir.y * (10 + Math.random() * 12) + 2.5 + Math.random() * 3.5,
              -_vDir.z * (10 + Math.random() * 12) + (Math.random() - 0.5) * 7,
              4.2 + Math.random() * 2.6,
              3.4 * bScale,
              (15 + Math.random() * 9) * bScale,
              0.52 * denseAtmo,
              0xe2e8f0,
              0x7c8696
            );
          }
        }

        // Compute atmospheric trail vs space ionized vacuum trace (ZERO thick gray smoke in space!)
        if (heat > 0.14) {
          trailDensity = Math.min(1.0, heat * 1.15);
          trailHeat = heat;
        } else if (boost > 0.05) {
          if (denseAtmo > 0.32) {
            trailDensity = denseAtmo * 1.0 + rarefied * 0.25;
            trailHeat = 0.0;
          } else {
            // Luminous thin ionized vacuum wake in upper stratosphere & space (no opaque smoke!)
            trailDensity = Math.min(0.62, rarefied * 0.58 + vacuum * boost * 0.24);
            trailHeat = -Math.min(1.0, rarefied * 0.85 + vacuum * 0.4);
          }
        } else {
          // Coasting unpowered in upper atmosphere or vacuum -> suppress thick atmospheric smoke
          trailDensity = denseAtmo > 0.35 ? denseAtmo * 0.32 : 0.0;
          trailHeat = 0.0;
        }
      }
    } else if (interceptorKind === 's400_40n6') {
      // Heavy S-400 40N6 Cold-Launch & Gas-Dynamic Attitude Pitch-Over Rig
      let sRig = this.activeS400ById.get(id);
      if (!sRig) {
        sRig = this.s400Rigs.find((r) => !r.active);
        if (sRig) {
          sRig.active = true;
          sRig.id = id;
          sRig.rollAngle = (s400Dna?.seed ?? 0) * Math.PI * 2;
          sRig.smokeAcc = 0;
          sRig.vernierAcc = 0;
          sRig.ignited = false;
          sRig.group.visible = true;
          this.activeS400ById.set(id, sRig);
        }
      }
      if (sRig) {
        sRig.group.position.set(pos.x, pos.y, pos.z);
        _vDir.set(vel.x, vel.y, vel.z);
        if (_vDir.lengthSq() > 0.1) {
          _vDir.normalize();
        } else {
          _vDir.set(0, 1, 0);
        }

        // Authentic 3-phase attitude blending:
        // Phase 1: Vertical pneumatic exit (+exitTiltPitchRad wobble)
        // Phase 2: Mid-air pitch-over + organic overshoot toward intercept vector
        // Phase 3: Locked along hypersonic flight velocity
        const blend = s400State ? s400State.visualPitchTargetBlend : 1.0;
        const exitTilt = s400Dna ? s400Dna.exitTiltPitchRad : 0.03;
        const exitAz = s400Dna ? s400Dna.exitTiltAzimuthRad : 0;
        const overshoot = s400State ? s400State.overshootOffsetRad : 0;
        _vA.set(Math.cos(exitAz) * exitTilt, 1.0, Math.sin(exitAz) * exitTilt).normalize();
        _vB.copy(_vA).lerp(_vDir, blend).normalize();
        if (Math.abs(overshoot) > 0.002) {
          _vB.y -= Math.sin(overshoot) * 0.45;
          _vB.normalize();
        }
        _vA.set(pos.x + _vB.x, pos.y + _vB.y, pos.z + _vB.z);
        sRig.group.lookAt(_vA);

        sRig.rollAngle += (s400Dna ? s400Dna.axialRollRate : 1.5) * dt;
        sRig.body.rotation.z = sRig.rollAngle;
        sRig.body.scale.setScalar(1.08);

        const motorFactor = s400State ? s400State.motorThrustFactor : engineBurning ? 1.0 : 0.0;
        const coldFactor = s400State ? s400State.coldGasFactor : 0.0;
        const vernierActive = s400State ? s400State.vernierActive : false;

        // Gas-dynamic attitude vernier thruster cones during pitch-over
        if (vernierActive && s400State) {
          sRig.vernierJets[0].visible = s400State.vernierJetA > 0.12;
          sRig.vernierJets[0].scale.set(
            0.85,
            0.65 + s400State.vernierJetA * 1.15,
            0.85
          );
          sRig.vernierJets[1].visible = s400State.vernierJetB > 0.12;
          sRig.vernierJets[1].scale.set(
            0.8,
            0.55 + s400State.vernierJetB * 1.05,
            0.8
          );
          sRig.vernierJets[2].visible = s400State.vernierJetA > 0.45;
          sRig.vernierJets[3].visible = false;
          sRig.vernierMat.opacity = Math.min(0.95, 0.45 + s400State.vernierJetA * 0.55);

          sRig.vernierAcc += 28 * this.qualityScale * dt;
          while (sRig.vernierAcc >= 1.0) {
            sRig.vernierAcc -= 1.0;
            this.spawnSmokeCloud(
              pos.x + (Math.random() - 0.5) * 0.8,
              pos.y + (Math.random() - 0.5) * 0.8,
              pos.z + (Math.random() - 0.5) * 0.8,
              (Math.random() - 0.5) * 14,
              (Math.random() - 0.5) * 8,
              (Math.random() - 0.5) * 14,
              0.42 + Math.random() * 0.25,
              1.6,
              5.8,
              0.52,
              0xf8fafc,
              0xcbd5e1
            );
          }
        } else {
          for (const j of sRig.vernierJets) j.visible = false;
          sRig.vernierMat.opacity = 0;
        }

        // Dense cold-gas generator mist trailing behind during vertical canister catapult phase
        if (coldFactor > 0.08 && motorFactor <= 0.05) {
          sRig.smokeAcc += 26 * this.qualityScale * dt;
          while (sRig.smokeAcc >= 1.0) {
            sRig.smokeAcc -= 1.0;
            this.spawnSmokeCloud(
              pos.x - _vB.x * 3.4 + (Math.random() - 0.5) * 0.7,
              pos.y - _vB.y * 3.4 + (Math.random() - 0.5) * 0.7,
              pos.z - _vB.z * 3.4 + (Math.random() - 0.5) * 0.7,
              (Math.random() - 0.5) * 5,
              -8 - Math.random() * 6,
              (Math.random() - 0.5) * 5,
              1.6 + Math.random() * 0.9,
              2.2,
              9.5 + Math.random() * 4,
              0.58 * coldFactor,
              0xf1f5f9,
              0x94a3b8
            );
          }
        }

        // Main 40N6 solid-propellant rocket motor plume after ignition
        const flicker = 0.88 + Math.sin(performance.now() * 0.001 * (s400Dna?.plumeFlickerHz ?? 22)) * 0.12;
        if (motorFactor > 0.05) {
          const pLen =
            (9.5 + motorFactor * 7.5) * (s400Dna?.plumeLengthScale ?? 1.0) * flicker;
          const pRad = (1.15 + motorFactor * 0.45) * (s400Dna?.plumeWidthScale ?? 1.0);
          sRig.plumeCone.visible = true;
          sRig.plumeCone.scale.set(pRad, pRad, pLen);
          sRig.throatGlow.visible = true;
          sRig.plumeSprite.visible = true;
          sRig.haloSprite.visible = true;
          sRig.plumeSprite.scale.set(5.6 * flicker, 5.6 * flicker, 1);
          sRig.haloSprite.scale.set(11.6 * flicker * (0.7 + motorFactor * 0.4), 11.6 * flicker * (0.7 + motorFactor * 0.4), 1);
          (sRig.haloSprite.material as THREE.SpriteMaterial).color.setHex(0xff9233);
          (sRig.haloSprite.material as THREE.SpriteMaterial).opacity = 0.64;

          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 1180 * motorFactor,
            color: 0xffb85c,
          });

          if (pos.y < 2400) {
            sRig.smokeAcc += (20 + motorFactor * 10) * this.qualityScale * dt;
            while (sRig.smokeAcc >= 1.0) {
              sRig.smokeAcc -= 1.0;
              this.spawnSmokeCloud(
                pos.x - _vDir.x * 3.6 + (Math.random() - 0.5) * 0.8,
                pos.y - _vDir.y * 3.6 + (Math.random() - 0.5) * 0.8,
                pos.z - _vDir.z * 3.6 + (Math.random() - 0.5) * 0.8,
                -_vDir.x * 9 + (Math.random() - 0.5) * 6,
                -_vDir.y * 9 + 1.8,
                -_vDir.z * 9 + (Math.random() - 0.5) * 6,
                3.4 + Math.random() * 1.8,
                2.5,
                12.0 + Math.random() * 5,
                0.5,
                0xe5e7eb,
                0x8b95a5
              );
            }
          }

          trailDensity = pos.y > 4200 ? 0.45 : 0.92;
          trailHeat = pos.y > 4500 ? -0.45 : 0.0;
        } else {
          // Cold eject / vernier attitude phase: NO main rocket flame
          sRig.plumeCone.visible = false;
          sRig.throatGlow.visible = false;
          sRig.plumeSprite.visible = false;
          sRig.haloSprite.visible = vernierActive;
          if (vernierActive) {
            sRig.haloSprite.position.z = 2.15;
            sRig.haloSprite.scale.set(5.5, 5.5, 1);
            (sRig.haloSprite.material as THREE.SpriteMaterial).color.setHex(0xbbeeff);
            (sRig.haloSprite.material as THREE.SpriteMaterial).opacity = 0.48;
          } else {
            sRig.haloSprite.position.z = -3.7;
          }
          trailDensity = coldFactor > 0.1 ? 0.65 * coldFactor : 0.28;
          trailHeat = 0.0;
        }
      }
    } else {
      // Detailed Multi-Part Tamir Interceptor Visual Rig
      let rig = this.activeTamirById.get(id);
      if (!rig) {
        rig = this.missileRigs.find((r) => !r.active);
        if (rig) {
          rig.active = true;
          rig.id = id;
          rig.smokeAcc = 0;
          rig.engineBurning = engineBurning;
          rig.group.visible = true;
          this.activeTamirById.set(id, rig);
        }
      }
      if (rig) {
        rig.engineBurning = engineBurning;
        rig.group.position.set(pos.x, pos.y, pos.z);
        _vDir.set(vel.x, vel.y, vel.z);
        if (_vDir.lengthSq() > 0.1) {
          _vDir.normalize();
          _vA.set(pos.x + _vDir.x, pos.y + _vDir.y, pos.z + _vDir.z);
          rig.group.lookAt(_vA);
        }
        rig.body.scale.setScalar(0.92);

        const flicker = 0.88 + Math.random() * 0.24;
        if (engineBurning) {
          rig.plumeCone.visible = true;
          rig.plumeCone.scale.set(1.08 * flicker, 1.08 * flicker, (6.8 + Math.random() * 2.0) * flicker);
          rig.throatGlow.visible = true;
          rig.plumeSprite.visible = true;
          rig.haloSprite.visible = true;
          rig.plumeSprite.scale.set(4.6 * flicker, 4.6 * flicker, 1);
          rig.haloSprite.scale.set(9.4 * flicker, 9.4 * flicker, 1);
          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 820,
            color: 0xffb34d,
          });

          // Continuous dense booster exhaust smoke puffs inside atmosphere
          if (pos.y < 1400) {
            rig.smokeAcc += 18 * this.qualityScale * dt;
            while (rig.smokeAcc >= 1.0) {
              rig.smokeAcc -= 1.0;
              this.spawnSmokeCloud(
                pos.x - _vDir.x * 2.5 + (Math.random() - 0.5) * 0.6,
                pos.y - _vDir.y * 2.5 + (Math.random() - 0.5) * 0.6,
                pos.z - _vDir.z * 2.5 + (Math.random() - 0.5) * 0.6,
                -_vDir.x * 6 + (Math.random() - 0.5) * 4,
                -_vDir.y * 6 + 1.5,
                -_vDir.z * 6 + (Math.random() - 0.5) * 4,
                2.8 + Math.random() * 1.6,
                1.9,
                8.8 + Math.random() * 4,
                0.44,
                0xe2e8f0,
                0x8b95a5
              );
            }
          }
        } else {
          rig.plumeCone.visible = false;
          rig.throatGlow.visible = false;
          rig.plumeSprite.visible = true;
          rig.haloSprite.visible = true;
          rig.plumeSprite.scale.set(2.5, 2.5, 1);
          rig.haloSprite.scale.set(5.8, 5.8, 1);
          this.lightTargets.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            intensity: 220,
            color: 0xffa840,
          });
        }
      }
    }

    // 2. Append sample to continuous volumetric trail (preserves early launch arc across long flights!)
    let trail = this.activeTrailByOwner.get(id);
    if (!trail) {
      trail = this.acquireTrail(id, pos, isInterceptor, flightDna);
      if (interceptorKind === 's400_40n6' && s400Dna) {
        trail.widthScale = 1.28;
        trail.curlFreq = s400Dna.trailCurlFreq;
        trail.maxAge = 58.0;
      } else if (!isInterceptor && missileKind === 'katyusha') {
        trail.widthScale = 0.48;
        trail.curlFreq = 0.044;
        trail.maxAge = 28.0;
      }
    }

    const anchorIdx = trail.count - 2;
    const headIdx = trail.count - 1;
    const dx = pos.x - trail.pointsX[anchorIdx];
    const dy = pos.y - trail.pointsY[anchorIdx];
    const dz = pos.z - trail.pointsZ[anchorIdx];
    const dist = Math.hypot(dx, dy, dz);

    trail.pointsX[headIdx] = pos.x;
    trail.pointsY[headIdx] = pos.y;
    trail.pointsZ[headIdx] = pos.z;
    trail.ages[headIdx] = 0;
    trail.dists[headIdx] = trail.dists[anchorIdx] + dist;
    trail.turbulence[headIdx * 2] = trail.turbulence[anchorIdx * 2];
    trail.turbulence[headIdx * 2 + 1] = trail.turbulence[anchorIdx * 2 + 1];
    trail.densities[headIdx] = trailDensity;
    trail.heatModes[headIdx] = trailHeat;

    // Adaptive sampling step preserves launchpad & low-alt ascent nodes across long 10-15km trajectories
    const adaptiveStep =
      trail.count < 160
        ? TRAIL_SAMPLE_STEP
        : trail.count < 360
          ? TRAIL_SAMPLE_STEP * 1.85
          : TRAIL_SAMPLE_STEP * 3.2;

    if (dist >= adaptiveStep) {
      trail.cumDist += dist;
      const sampleDist = trail.dists[headIdx];
      const cf = trail.curlFreq;
      if (trail.count < TRAIL_NODES) {
        const idx = trail.count;
        const prevT0 = trail.turbulence[(idx - 1) * 2];
        const prevT1 = trail.turbulence[(idx - 1) * 2 + 1];
        const waveA = Math.sin(trail.cumDist * cf + trail.seedOffset) * 1.1;
        const waveB = Math.cos(trail.cumDist * (cf * 0.86) + trail.seedOffset * 1.7) * 1.1;
        trail.turbulence[(idx - 1) * 2] = prevT0 * 0.72 + (waveA + (Math.random() - 0.5) * 0.45) * 0.28;
        trail.turbulence[(idx - 1) * 2 + 1] = prevT1 * 0.72 + (waveB + (Math.random() - 0.5) * 0.45) * 0.28;
        trail.pointsX[idx] = pos.x;
        trail.pointsY[idx] = pos.y;
        trail.pointsZ[idx] = pos.z;
        trail.ages[idx] = 0;
        trail.dists[idx] = sampleDist;
        trail.turbulence[idx * 2] = trail.turbulence[(idx - 1) * 2];
        trail.turbulence[idx * 2 + 1] = trail.turbulence[(idx - 1) * 2 + 1];
        trail.densities[idx] = trailDensity;
        trail.heatModes[idx] = trailHeat;
        trail.count++;
      } else {
        for (let k = 0; k < TRAIL_NODES - 1; k++) {
          trail.pointsX[k] = trail.pointsX[k + 1];
          trail.pointsY[k] = trail.pointsY[k + 1];
          trail.pointsZ[k] = trail.pointsZ[k + 1];
          trail.ages[k] = trail.ages[k + 1];
          trail.dists[k] = trail.dists[k + 1];
          trail.turbulence[k * 2] = trail.turbulence[(k + 1) * 2];
          trail.turbulence[k * 2 + 1] = trail.turbulence[(k + 1) * 2 + 1];
          trail.densities[k] = trail.densities[k + 1];
          trail.heatModes[k] = trail.heatModes[k + 1];
        }
        const last = TRAIL_NODES - 1;
        const prevT0 = trail.turbulence[(last - 1) * 2];
        const prevT1 = trail.turbulence[(last - 1) * 2 + 1];
        const waveA = Math.sin(trail.cumDist * cf + trail.seedOffset) * 1.1;
        const waveB = Math.cos(trail.cumDist * (cf * 0.86) + trail.seedOffset * 1.7) * 1.1;
        trail.turbulence[(last - 1) * 2] = prevT0 * 0.72 + (waveA + (Math.random() - 0.5) * 0.45) * 0.28;
        trail.turbulence[(last - 1) * 2 + 1] = prevT1 * 0.72 + (waveB + (Math.random() - 0.5) * 0.45) * 0.28;
        trail.pointsX[last] = pos.x;
        trail.pointsY[last] = pos.y;
        trail.pointsZ[last] = pos.z;
        trail.ages[last] = 0;
        trail.dists[last] = sampleDist;
        trail.turbulence[last * 2] = trail.turbulence[(last - 1) * 2];
        trail.turbulence[last * 2 + 1] = trail.turbulence[(last - 1) * 2 + 1];
        trail.densities[last] = trailDensity;
        trail.heatModes[last] = trailHeat;
      }
    }
  }

  /**
   * Spawns an independent rigid-body tumbling stage section at the exact world matrix
   * and instant of physical unlatching, with per-launch non-repeating separation choreography.
   */
  private spawnDetachedStage(
    stageKind: 'stage1' | 'stage2',
    hRig: HeavyBallisticRig,
    pos: Vec3,
    vel: Vec3,
    dna?: BallisticFlightDNA,
    vacuum = 0
  ): void {
    let slot = this.detachedStages.find((s) => !s.active);
    if (!slot) {
      slot = this.detachedStages[this.detachedCursor];
      this.detachedCursor = (this.detachedCursor + 1) % this.detachedStages.length;
    }

    const style: SeparationStyle = dna?.separationStyle ?? 'cold_pneumatic_push';
    // Reconstruct exact missile orientation including axial roll
    _rotSpin.setFromAxisAngle(_zAxis, hRig.rollAngle);
    _quat.copy(hRig.group.quaternion).multiply(_rotSpin);

    // Local axes in world space
    _vDir.set(0, 0, 1).applyQuaternion(_quat).normalize();
    const az =
      stageKind === 'stage1'
        ? (dna?.sepLateralAzimuthRad ?? 0.8)
        : (dna?.stage2SepLateralAzimuthRad ?? 2.4);
    _vLat.set(Math.cos(az), Math.sin(az), 0).applyQuaternion(_quat).normalize();

    const backImpulse =
      stageKind === 'stage1' ? (dna?.sepBackwardImpulse ?? 18) : (dna?.stage2SepImpulse ?? 7.5);
    const latImpulse =
      stageKind === 'stage1' ? (dna?.sepLateralImpulse ?? 6.5) : (dna?.stage2SepImpulse ?? 7.5) * 0.85;

    // Slight forward offset to place separation flash/plume cleanly right at the interstage joint
    const jointLocalZ = (stageKind === 'stage1' ? 0.28 : 4.70) * hRig.baseScale;
    const jx = pos.x + _vDir.x * jointLocalZ;
    const jy = pos.y + _vDir.y * jointLocalZ;
    const jz = pos.z + _vDir.z * jointLocalZ;

    slot.active = true;
    this.hasActiveDetachedStages = true;
    slot.stageKind = stageKind;
    slot.style = style;
    slot.lodTier = hRig.lodTier;
    slot.x = pos.x;
    slot.y = pos.y;
    slot.z = pos.z;
    slot.vx = vel.x - _vDir.x * backImpulse + _vLat.x * latImpulse;
    slot.vy = vel.y - _vDir.y * backImpulse + _vLat.y * latImpulse;
    slot.vz = vel.z - _vDir.z * backImpulse + _vLat.z * latImpulse;

    if (stageKind === 'stage1') {
      slot.wx = dna?.sepTumblePitchRate ?? 0.85;
      slot.wy = dna?.sepTumbleYawRate ?? 0.55;
      slot.wz = dna?.sepTumbleRollRate ?? 1.1;
      slot.ventDuration = dna?.sepVentDurationSec ?? 1.1;
      slot.stage1Root.visible = true;
      slot.stage2Root.visible = false;
      slot.stage1ThroatMat.opacity = 0.92;
    } else {
      const tr = dna?.stage2SepTumbleRate ?? 0.7;
      slot.wx = tr * 0.8;
      slot.wy = -tr * 0.65;
      slot.wz = (dna?.axialRollRate ?? 0.75) * 0.85;
      slot.ventDuration = 0.75;
      slot.stage1Root.visible = false;
      slot.stage2Root.visible = true;
      slot.stage2ThroatMat.opacity = 0.65;
    }

    slot.quat.copy(_quat);
    slot.baseScale = hRig.baseScale;
    slot.age = 0;
    slot.maxLife = 26;
    slot.ventAcc = 0;
    slot.retroSideDir = dna?.sepRetroSideDir ?? 1;
    slot.retroDone = false;

    slot.group.position.set(slot.x, slot.y, slot.z);
    slot.group.quaternion.copy(slot.quat);
    slot.group.scale.setScalar(slot.baseScale);
    slot.group.visible = true;

    // Mechanism-distinct Stage Separation VFX at the interstage joint
    const fragCount = stageKind === 'stage1' ? (dna?.sepFragmentCount ?? 5) : 3;
    if (stageKind === 'stage1' && style === 'hot_staging') {
      this.spawnFlashGlow(jx, jy, jz, 16, 16, 0.22, 0.46, 0xffd27d);
      this.lightTargets.push({ x: jx, y: jy, z: jz, intensity: 2200, color: 0xff9f38 });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        _vWorldImpulse.set(Math.cos(ang), Math.sin(ang), -0.45).applyQuaternion(_quat).normalize();
        this.spawnFireballCloud(
          jx,
          jy,
          jz,
          vel.x * 0.75 + _vWorldImpulse.x * (24 + Math.random() * 14),
          vel.y * 0.75 + _vWorldImpulse.y * (24 + Math.random() * 14),
          vel.z * 0.75 + _vWorldImpulse.z * (24 + Math.random() * 14),
          0.32 + Math.random() * 0.16,
          3.8,
          12.5,
          0.86,
          0xfff3cc,
          0xf97316
        );
      }
    } else if (stageKind === 'stage1' && style === 'asymmetric_retro_kick') {
      // Twin side-mounted retrorocket flare flashes pushing spent booster off flight axis
      const retroWorld = _vLat.clone().multiplyScalar(-slot.retroSideDir * 1.15);
      this.spawnFlashGlow(
        pos.x + retroWorld.x,
        pos.y + retroWorld.y,
        pos.z + retroWorld.z,
        18,
        14,
        0.32,
        0.82,
        0xffbe66
      );
      this.spawnFlashGlow(jx, jy, jz, 15, 15, 0.22, 0.56, 0xdbeeff);
    } else if (style === 'spin_stabilized_peel') {
      this.spawnFlashGlow(jx, jy, jz, 17, 17, 0.24, 0.62, 0xffe4b5);
    } else {
      // Cold pneumatic pushers / orbital Stage-2 clamp release
      this.spawnFlashGlow(jx, jy, jz, 14, 14, 0.22, 0.48, 0xd8f0ff);
    }

    // Radial vapor / gas expansion ring (bright translucent mist in thin air, denser lower down)
    const vaporCount = vacuum > 0.65 ? 4 : 7;
    const vaporAlpha = vacuum > 0.65 ? 0.28 : 0.54;
    for (let i = 0; i < vaporCount; i++) {
      const a = (i / vaporCount) * Math.PI * 2 + Math.random() * 0.4;
      _vWorldImpulse.set(Math.cos(a), Math.sin(a), -0.25).applyQuaternion(_quat).normalize();
      const spd = 12 + Math.random() * 14;
      this.spawnSmokeCloud(
        jx + _vWorldImpulse.x * 1.1,
        jy + _vWorldImpulse.y * 1.1,
        jz + _vWorldImpulse.z * 1.1,
        vel.x * 0.8 + _vWorldImpulse.x * spd,
        vel.y * 0.8 + _vWorldImpulse.y * spd,
        vel.z * 0.8 + _vWorldImpulse.z * spd,
        0.55 + Math.random() * 0.35,
        2.6,
        9.5,
        vaporAlpha,
        style === 'hot_staging' ? 0xfed7aa : 0xf1f5f9,
        style === 'hot_staging' ? 0x9ca3af : 0xcbd5e1
      );
    }

    // Pyro-clamp / interstage fairing fragments spinning outward
    for (let s = 0; s < fragCount; s++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const a = (s / fragCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      _vWorldImpulse.set(Math.cos(a), Math.sin(a), (Math.random() - 0.5) * 0.9).applyQuaternion(_quat).normalize();
      const jSpd = 16 + Math.random() * 24;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = jx + _vWorldImpulse.x * 0.9;
      sp.y = jy + _vWorldImpulse.y * 0.9;
      sp.z = jz + _vWorldImpulse.z * 0.9;
      sp.vx = vel.x * 0.72 + _vWorldImpulse.x * jSpd;
      sp.vy = vel.y * 0.72 + _vWorldImpulse.y * jSpd;
      sp.vz = vel.z * 0.72 + _vWorldImpulse.z * jSpd;
      sp.age = 0;
      sp.life = 0.45 + Math.random() * 0.55;
      sp.size = 0.42 + Math.random() * 0.48;
      sp.color.setHex(
        style === 'hot_staging' || style === 'asymmetric_retro_kick'
          ? s % 2 === 0
            ? 0xffa93d
            : 0xfff0c2
          : 0xdbeafe
      );
    }
  }

  private acquireFlashSlot(): FlashGlow {
    const len = this.flashes.length;
    for (let i = 0; i < len; i++) {
      const idx = (this.flashCursor + i) % len;
      if (!this.flashes[idx].active) {
        this.flashCursor = (idx + 1) % len;
        return this.flashes[idx];
      }
    }
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % len;
    return f;
  }

  private acquireFireballSlot(): CloudParticle {
    const len = this.fireballs.length;
    for (let i = 0; i < len; i++) {
      const idx = (this.fireballCursor + i) % len;
      if (!this.fireballs[idx].active) {
        this.fireballCursor = (idx + 1) % len;
        return this.fireballs[idx];
      }
    }
    const fb = this.fireballs[this.fireballCursor];
    this.fireballCursor = (this.fireballCursor + 1) % len;
    return fb;
  }

  private acquireSmokeSlot(): CloudParticle {
    const len = this.puffs.length;
    for (let i = 0; i < len; i++) {
      const idx = (this.puffCursor + i) % len;
      if (!this.puffs[idx].active) {
        this.puffCursor = (idx + 1) % len;
        return this.puffs[idx];
      }
    }
    const pf = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % len;
    return pf;
  }

  private spawnFlashGlow(
    x: number,
    y: number,
    z: number,
    scaleX: number,
    scaleY: number,
    life: number,
    peakOpacity: number,
    colorHex: number
  ): void {
    const f = this.acquireFlashSlot();
    f.active = true;
    this.hasActiveFlashes = true;
    f.x = x;
    f.y = y;
    f.z = z;
    f.age = 0;
    f.life = life;
    f.baseScaleX = scaleX;
    f.baseScaleY = scaleY;
    f.peakOpacity = peakOpacity;
    f.rot = Math.random() * Math.PI * 2;
    f.color.setHex(colorHex);
  }

  private spawnFireballCloud(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    peakAlpha: number,
    colorStart: number,
    colorEnd: number
  ): void {
    const fb = this.acquireFireballSlot();
    fb.active = true;
    this.hasActiveFireballs = true;
    fb.x = x;
    fb.y = y;
    fb.z = z;
    fb.vx = vx;
    fb.vy = vy;
    fb.vz = vz;
    fb.age = 0;
    fb.life = life;
    fb.startScale = startScale;
    fb.endScale = endScale;
    fb.rot = Math.random() * Math.PI * 2;
    fb.rotSpeed = (Math.random() - 0.5) * 2.8;
    fb.peakAlpha = peakAlpha;
    fb.tintStart.setHex(colorStart);
    fb.tintEnd.setHex(colorEnd);
  }

  private spawnSmokeCloud(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    peakAlpha: number,
    colorStart: number,
    colorEnd: number
  ): void {
    const pf = this.acquireSmokeSlot();
    pf.active = true;
    this.hasActivePuffs = true;
    pf.x = x;
    pf.y = y;
    pf.z = z;
    pf.vx = vx;
    pf.vy = vy;
    pf.vz = vz;
    pf.age = 0;
    pf.life = life;
    pf.startScale = startScale;
    pf.endScale = endScale;
    pf.rot = Math.random() * Math.PI * 2;
    pf.rotSpeed = (Math.random() - 0.5) * 1.1;
    pf.peakAlpha = peakAlpha;
    pf.tintStart.setHex(colorStart);
    pf.tintEnd.setHex(colorEnd);
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    normalX: number,
    normalY: number,
    normalZ: number,
    startRadius: number,
    endRadius: number,
    life: number,
    peakAlpha: number,
    colorHex: number
  ): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.maxShockwaves;
    sw.active = true;
    this.hasActiveShockwaves = true;
    sw.x = x;
    sw.y = y;
    sw.z = z;
    sw.age = 0;
    sw.life = life;
    sw.startRadius = startRadius;
    sw.endRadius = endRadius;
    sw.peakAlpha = peakAlpha;
    sw.color.setHex(colorHex);
    _vDir.set(normalX, normalY, normalZ);
    if (_vDir.lengthSq() < 1e-4) _vDir.set(0, 1, 0);
    else _vDir.normalize();
    sw.quat.setFromUnitVectors(_up, _vDir);
  }

  private spawnBlastLight(
    x: number,
    y: number,
    z: number,
    peakIntensity: number,
    colorHex: number,
    life: number,
    flickerAmt = 0.18
  ): void {
    const bl = this.blastLights[this.blastLightCursor];
    this.blastLightCursor = (this.blastLightCursor + 1) % this.maxBlastLights;
    bl.active = true;
    this.hasActiveBlastLights = true;
    bl.x = x;
    bl.y = y;
    bl.z = z;
    bl.age = 0;
    bl.life = life;
    bl.peakIntensity = peakIntensity;
    bl.colorHex = colorHex;
    bl.flickerPhase = Math.random() * Math.PI * 2;
    bl.flickerAmt = flickerAmt;
    bl.liveIntensity = peakIntensity;
  }

  public spawnExplosion(
    pos: Vec3,
    type: 'air_intercept' | 'intercept_miss' | 'ground_impact' | 'self_destruct',
    inheritedVel?: Vec3,
    scale = 1.0
  ): void {
    const isGround = type === 'ground_impact';
    const isMiss = type === 'intercept_miss' || type === 'self_destruct';
    const rawTerrainY = isGround ? this.terrainHeightFn(pos.x, pos.z) : 100;
    const isWaterImpact = isGround && rawTerrainY <= this.seaLevel + 0.35;
    const baseVx = inheritedVel ? inheritedVel.x * 0.2 : 0;
    const baseVy = inheritedVel ? inheritedVel.y * 0.2 : 0;
    const baseVz = inheritedVel ? inheritedVel.z * 0.2 : 0;

    // 1. Multi-layered soft anisotropic flash glows (water splash flash vs fiery detonation)
    if (isWaterImpact) {
      this.spawnFlashGlow(pos.x, this.seaLevel + 5.5, pos.z, 64 * scale, 48 * scale, 0.26, 0.48, 0xeef8ff);
      this.spawnFlashGlow(pos.x, this.seaLevel + 9.5, pos.z, 92 * scale, 70 * scale, 0.42, 0.34, 0x7dd3fc);
      this.spawnShockwave(pos.x, this.seaLevel + 1.2, pos.z, 0, 1, 0, 5 * scale, 96 * scale, 0.88, 0.72, 0xe0f2fe);
      this.spawnShockwave(pos.x, this.seaLevel + 2.4, pos.z, 0, 1, 0, 3 * scale, 68 * scale, 0.62, 0.60, 0x7dd3fc);
    } else if (isGround) {
      const n = this.terrainNormalFn(pos.x, pos.z);
      const swSampleR = Math.min(28, 12 * Math.min(1.5, 0.8 + scale * 0.2));
      const hN = this.terrainHeightFn(pos.x, pos.z + swSampleR);
      const hS = this.terrainHeightFn(pos.x, pos.z - swSampleR);
      const hE = this.terrainHeightFn(pos.x + swSampleR, pos.z);
      const hW = this.terrainHeightFn(pos.x - swSampleR, pos.z);
      const shockY = Math.max(rawTerrainY + 2.2, Math.max(hN, hS, hE, hW) + 1.0);
      this.spawnFlashGlow(pos.x, pos.y + 6.5, pos.z, 96 * scale, 74 * scale, 0.36, 0.52, 0xfff6d8);
      this.spawnFlashGlow(pos.x, pos.y + 11.0, pos.z, 136 * scale, 104 * scale, 0.68, 0.42, 0xff7b22);
      // Terrain-normal ground blast wave + inclined upward Mach stem pressure front
      this.spawnShockwave(pos.x, shockY, pos.z, n.x, n.y, n.z, 6 * scale, 148 * scale, 0.78, 0.82, 0xffe4b8);
      this.spawnShockwave(pos.x, Math.max(pos.y + 5.0, shockY + 2.0), pos.z, 0.32, 0.92, -0.22, 4 * scale, 112 * scale, 0.54, 0.68, 0xff9f43);
    } else if (isMiss) {
      this.spawnFlashGlow(pos.x, pos.y, pos.z, 32 * scale, 26 * scale, 0.22, 0.40, 0xffbe76);
    } else {
      // High-altitude warhead intercept burst: crisp plasma flash without geometric shockwave ring
      const tilt = 0.75 + Math.random() * 0.5;
      this.spawnFlashGlow(pos.x, pos.y, pos.z, 78 * tilt * scale, (68 / tilt) * scale, 0.28, 0.54, 0xfff9e8);
      this.spawnFlashGlow(
        pos.x + (Math.random() - 0.5) * 8 * scale,
        pos.y + (Math.random() - 0.5) * 8 * scale,
        pos.z + (Math.random() - 0.5) * 8 * scale,
        108 * scale,
        94 * scale,
        0.52,
        0.40,
        0xff8f34
      );
    }

    // Calibrated multi-second explosion illumination across nearby valleys, ridges & smoke
    this.spawnBlastLight(
      pos.x,
      pos.y + (isGround ? 24 : 8),
      pos.z,
      (isWaterImpact ? 14000 : isGround ? 38000 : isMiss ? 7500 : 28000) * scale,
      isWaterImpact ? 0x93c5fd : isGround ? 0xff7722 : isMiss ? 0xffa048 : 0xffcc70,
      isWaterImpact ? 0.78 : isGround ? 1.55 : isMiss ? 0.52 : 1.05,
      isWaterImpact ? 0.08 : 0.18
    );

    // 2. Multi-tier volumetric fireball plume lobes
    const rawFbCount = isWaterImpact
      ? 5
      : isGround
        ? 16 + Math.floor(Math.random() * 5)
        : isMiss
          ? 4
          : 11 + Math.floor(Math.random() * 4);
    const fbCount = Math.max(3, Math.round(rawFbCount * this.qualityScale));
    for (let i = 0; i < fbCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = isGround ? Math.random() * Math.PI * 0.44 : Math.acos(2 * Math.random() - 1);
      const speed = (isWaterImpact
        ? 12 + Math.random() * 20
        : isGround
          ? 22 + Math.random() * 42
          : isMiss
            ? 9 + Math.random() * 16
            : 18 + Math.random() * 38) * Math.min(1.4, 0.75 + scale * 0.25);
      const offsetR = Math.random() * (isWaterImpact ? 5 : isGround ? 12 : isMiss ? 4 : 9) * scale;

      this.spawnFireballCloud(
        pos.x + Math.sin(phi) * Math.cos(theta) * offsetR,
        pos.y + (isGround ? 3.4 : 0) + Math.cos(phi) * offsetR,
        pos.z + Math.sin(phi) * Math.sin(theta) * offsetR,
        baseVx * 0.45 + Math.sin(phi) * Math.cos(theta) * speed,
        baseVy * 0.45 + Math.cos(phi) * speed + (isWaterImpact ? 28 : isGround ? 28 : 5),
        baseVz * 0.45 + Math.sin(phi) * Math.sin(theta) * speed,
        isWaterImpact
          ? 0.28 + Math.random() * 0.16
          : isGround
            ? 0.92 + Math.random() * 0.58
            : isMiss
              ? 0.34 + Math.random() * 0.18
              : 0.66 + Math.random() * 0.42,
        (isGround ? 11 + Math.random() * 7 : isMiss ? 5 + Math.random() * 3 : 8 + Math.random() * 6) * scale,
        (isWaterImpact
          ? 22 + Math.random() * 10
          : isGround
            ? 46 + Math.random() * 20
            : isMiss
              ? 15 + Math.random() * 6
              : 32 + Math.random() * 16) * scale,
        isWaterImpact ? 0.68 : isMiss ? 0.66 : 0.95,
        isWaterImpact ? 0xffffff : i % 3 === 0 ? 0xfff8dc : 0xffaa38,
        isWaterImpact ? 0x7dd3fc : isGround ? 0xb9380b : 0xea580c
      );
    }

    // 3. Water impact sea-spray plume column & ring vs smoky mushroom/air blast clouds
    if (isWaterImpact) {
      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radialSpd = 7 + Math.random() * 15;
        const upSpd = 32 + Math.random() * 38;
        this.spawnSmokeCloud(
          pos.x + Math.cos(angle) * (1.8 + Math.random() * 4.0),
          this.seaLevel + 2.8 + Math.random() * 6,
          pos.z + Math.sin(angle) * (1.8 + Math.random() * 4.0),
          Math.cos(angle) * radialSpd,
          upSpd,
          Math.sin(angle) * radialSpd,
          2.8 + Math.random() * 1.6,
          (7 + Math.random() * 5) * scale,
          (28 + Math.random() * 14) * scale,
          0.88,
          0xf8fafc,
          0xb4d0e4
        );
      }
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const radialSpd = 20 + Math.random() * 18;
        this.spawnSmokeCloud(
          pos.x + Math.cos(angle) * 6.0,
          this.seaLevel + 1.8,
          pos.z + Math.sin(angle) * 6.0,
          Math.cos(angle) * radialSpd,
          4.5 + Math.random() * 5.5,
          Math.sin(angle) * radialSpd,
          3.3 + Math.random() * 1.5,
          (9 + Math.random() * 3.5) * scale,
          (32 + Math.random() * 12) * scale,
          0.76,
          0xe2f1fb,
          0x9ac1db
        );
      }
    } else {
      const rawPuffCount = isGround
        ? 22 + Math.floor(Math.random() * 6)
        : isMiss
          ? 6
          : 14 + Math.floor(Math.random() * 4);
      const puffCount = Math.max(4, Math.round(rawPuffCount * this.qualityScale));
      for (let i = 0; i < puffCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const phi = isGround ? Math.random() * Math.PI * 0.40 : Math.acos(2 * Math.random() - 1);
        const spread = (isGround ? 26 : isMiss ? 11 : 19) * (0.45 + Math.random() * 0.8) * Math.min(1.4, 0.75 + scale * 0.25);

        this.spawnSmokeCloud(
          pos.x + Math.cos(angle) * spread * 0.28,
          pos.y + (isGround ? 3.0 : 0) + (Math.random() - 0.3) * 4,
          pos.z + Math.sin(angle) * spread * 0.28,
          baseVx * 0.38 + Math.sin(phi) * Math.cos(angle) * spread * 0.6,
          baseVy * 0.28 + (isGround ? 15 + Math.random() * 16 : 4 + Math.random() * 8),
          baseVz * 0.38 + Math.sin(phi) * Math.sin(angle) * spread * 0.6,
          isGround ? 6.4 + Math.random() * 2.8 : isMiss ? 2.8 + Math.random() * 1.3 : 4.5 + Math.random() * 2.2,
          (isGround ? 8.5 + Math.random() * 4.5 : isMiss ? 4 + Math.random() * 2 : 6 + Math.random() * 4) * scale,
          (isGround ? 42 + Math.random() * 16 : isMiss ? 16 + Math.random() * 6 : 27 + Math.random() * 12) * scale,
          isMiss ? 0.54 : 0.90,
          isGround ? 0x574c44 : isMiss ? 0xc8d0dc : 0x8e96a3,
          isGround ? 0x22252c : isMiss ? 0x7a8391 : 0x454d5b
        );
      }

      // Soft lingering dispersion wisps + soaring mushroom cap
      const wispCount = isMiss ? 2 : 5;
      for (let i = 0; i < wispCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const offsetR = (isGround ? 14 : isMiss ? 6 : 11) * Math.random() * scale;
        this.spawnSmokeCloud(
          pos.x + Math.cos(angle) * offsetR,
          pos.y + (isGround ? 6 + i * 2.2 : 0) + (Math.random() - 0.5) * 6,
          pos.z + Math.sin(angle) * offsetR,
          baseVx * 0.15 + Math.cos(angle) * 4.0,
          (isGround ? 8.5 + i * 1.4 : 2.0) + Math.random() * 3.0,
          baseVz * 0.15 + Math.sin(angle) * 4.0,
          isGround ? 12 + Math.random() * 4 : isMiss ? 6.5 + Math.random() * 2.5 : 9.5 + Math.random() * 3.5,
          (isGround ? 14 + Math.random() * 5 : isMiss ? 6.5 + Math.random() * 3 : 10 + Math.random() * 4) * scale,
          (isGround ? 52 + Math.random() * 18 : isMiss ? 22 + Math.random() * 8 : 34 + Math.random() * 14) * scale,
          isMiss ? 0.30 : 0.46,
          isGround ? 0x625a53 : 0xa6aebc,
          isGround ? 0x353942 : 0x68707e
        );
      }
    }

    // 4. Water splash droplets or hot shrapnel sparks obeying gravity & momentum
    const rawSparkCount = isWaterImpact ? 26 : isGround ? 44 : isMiss ? 11 : 30;
    const sparkCount = Math.max(5, Math.round(rawSparkCount * this.qualityScale));
    for (let i = 0; i < sparkCount; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;

      const theta = Math.random() * Math.PI * 2;
      const phi = isGround ? Math.random() * Math.PI * 0.46 : Math.acos(2 * Math.random() - 1);
      const speed = (isWaterImpact
        ? 28 + Math.random() * 42
        : (isGround ? 48 : isMiss ? 30 : 62) + Math.random() * (isMiss ? 48 : 118)) * Math.min(1.35, 0.8 + scale * 0.2);

      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = pos.x;
      sp.y = isWaterImpact ? this.seaLevel + 1.5 : pos.y + (isGround ? 1.6 : 0);
      sp.z = pos.z;
      sp.vx = baseVx + Math.sin(phi) * Math.cos(theta) * speed;
      sp.vy = baseVy + Math.cos(phi) * speed + (isWaterImpact ? 36 : isGround ? 28 : 0);
      sp.vz = baseVz + Math.sin(phi) * Math.sin(theta) * speed;
      sp.age = 0;
      sp.life = isWaterImpact
        ? 0.95 + Math.random() * 0.8
        : isMiss
          ? 0.5 + Math.random() * 0.5
          : 0.85 + Math.random() * 1.35;
      sp.size = (isWaterImpact ? 0.72 + Math.random() * 0.6 : isMiss ? 0.5 + Math.random() * 0.4 : 0.75 + Math.random() * 0.95) * Math.min(1.4, 0.85 + scale * 0.15);
      sp.color.setHex(
        isWaterImpact
          ? Math.random() > 0.4
            ? 0xe0f2fe
            : 0xffffff
          : Math.random() > 0.32
            ? 0xffa638
            : 0xfff2c6
      );
    }

    // 5. Terrain-normal aligned ground scorch crater (dry land only — never stamp black craters onto water)
    if (isGround && !isWaterImpact) {
      const c = this.craters[this.craterCursor];
      this.craterCursor = (this.craterCursor + 1) % this.maxCraters;
      const n = this.terrainNormalFn(pos.x, pos.z);
      const craterScale = (1.05 + Math.random() * 0.55) * Math.min(1.5, 0.8 + scale * 0.2);
      const cRadius = 9.5 * craterScale;
      const hN = this.terrainHeightFn(pos.x, pos.z + cRadius);
      const hS = this.terrainHeightFn(pos.x, pos.z - cRadius);
      const hE = this.terrainHeightFn(pos.x + cRadius, pos.z);
      const hW = this.terrainHeightFn(pos.x - cRadius, pos.z);
      const chordPeak = Math.max((hN + hS) * 0.5, (hE + hW) * 0.5);

      _vDir.set(n.x, n.y, n.z).normalize();
      _quat.setFromUnitVectors(_up, _vDir);
      _rotSpin.setFromAxisAngle(_up, Math.random() * Math.PI * 2);
      _quat.multiply(_rotSpin);

      c.active = true;
      this.hasActiveCraters = true;
      c.x = pos.x;
      c.y = Math.max(rawTerrainY + 0.32, chordPeak + 0.42);
      c.z = pos.z;
      c.age = 0;
      c.life = 26;
      c.scale = craterScale;
      c.quat.copy(_quat);
    }
  }

  public spawnLaunchPuff(pos: Vec3, scaleMult = 1.0, dir?: Vec3): void {
    const count = 8 + Math.floor(Math.random() * 4);
    const fx = dir ? dir.x : 0;
    const fy = dir ? dir.y : 1;
    const fz = dir ? dir.z : 0;
    this.spawnFlashGlow(pos.x, pos.y + 0.6, pos.z, 8.5 * scaleMult, 8.5 * scaleMult, 0.16, 0.36, 0xffd27d);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3.6 + Math.random() * 6.4;
      this.spawnSmokeCloud(
        pos.x + Math.cos(a) * 1.2,
        pos.y + 0.4 + Math.random() * 0.8,
        pos.z + Math.sin(a) * 1.2,
        Math.cos(a) * spd - fx * 3.5,
        1.8 + Math.random() * 3.8 - fy * 1.5,
        Math.sin(a) * spd - fz * 3.5,
        (3.4 + Math.random() * 2.0) * (0.9 + Math.random() * 0.3),
        3.6 * scaleMult,
        (17 + Math.random() * 8) * scaleMult,
        0.78,
        i < 2 ? 0xffc67d : 0xd0d7e2,
        0x717a88
      );
    }
  }

  /**
   * Non-repeating, seed-choreographed heavy ballistic pad ignition blast:
   * radial deflector dust/smoke billows, realistic pad flash, embers & subtle illumination light.
   */
  public spawnBallisticLaunchBlast(pos: Vec3, dna: BallisticFlightDNA, deflectorPos?: Vec3): void {
    const s = dna.ignitionBlastScale;
    const blastPos = deflectorPos ?? pos;
    this.spawnFlashGlow(pos.x, pos.y + 1.8, pos.z, 19 * s, 16 * s, 0.18 + s * 0.08, 0.38, 0xfff0c4);
    this.spawnFlashGlow(blastPos.x, blastPos.y + 2.2, blastPos.z, 30 * s, 24 * s, 0.28 + s * 0.10, 0.26, 0xff9130);
    this.spawnBlastLight(pos.x, pos.y + 10, pos.z, 11500 * s, 0xffa642, 0.55, 0.14);

    // Expanding ground-level flame deflector smoke carpet & billowing pad trench plumes
    const padSmokeCount = Math.max(8, Math.round(dna.padSmokeCount * 1.65 * this.qualityScale));
    for (let i = 0; i < padSmokeCount; i++) {
      const a = (i / padSmokeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const spd = dna.padSpreadSpeed * (0.45 + Math.random() * 0.78);
      this.spawnSmokeCloud(
        blastPos.x + Math.cos(a) * 2.6,
        blastPos.y + 0.5 + Math.random() * 1.4,
        blastPos.z + Math.sin(a) * 2.6,
        Math.cos(a) * spd,
        2.8 + Math.random() * 7.2,
        Math.sin(a) * spd,
        (5.6 + Math.random() * 3.4) * s,
        6.2 * s,
        (30 + Math.random() * 18) * s,
        0.86,
        i < 3 ? 0xffc882 : 0xcbd2dc,
        0x666f7d
      );
    }

    // Secondary lingering booster ignition plume column over rail
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnSmokeCloud(
        pos.x + Math.cos(a) * 1.5,
        pos.y + 1.2 + Math.random() * 2.2,
        pos.z + Math.sin(a) * 1.5,
        Math.cos(a) * (4 + Math.random() * 6),
        6.5 + Math.random() * 6.5,
        Math.sin(a) * (4 + Math.random() * 6),
        (6.8 + Math.random() * 3.5) * s,
        5.5 * s,
        (26 + Math.random() * 14) * s,
        0.72,
        0xdfe5ee,
        0x798292
      );
    }

    const emberCount = Math.max(6, Math.round(dna.ignitionEmberCount * 1.25 * this.qualityScale));
    for (let i = 0; i < emberCount; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const a = Math.random() * Math.PI * 2;
      const spd = (18 + Math.random() * 34) * s;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = blastPos.x + Math.cos(a) * 1.2;
      sp.y = blastPos.y + 0.8;
      sp.z = blastPos.z + Math.sin(a) * 1.2;
      sp.vx = Math.cos(a) * spd;
      sp.vy = 6 + Math.random() * 22;
      sp.vz = Math.sin(a) * spd;
      sp.age = 0;
      sp.life = 0.4 + Math.random() * 0.7;
      sp.size = 0.55 + Math.random() * 0.55;
      sp.color.setHex(Math.random() > 0.35 ? 0xffae3d : 0xfff1bf);
    }
  }

  /**
   * Authentic S-400 Cold-Launch pneumatic canister ejection puff:
   * dense white-silver gas-generator pressure ring and cold mist collar (ZERO rocket flame).
   */
  public spawnS400ColdLaunchBlast(pos: Vec3, vel: Vec3, dna: S400LaunchDNA): void {
    const count = Math.max(8, Math.round(dna.coldGasCount * this.qualityScale));
    this.spawnFlashGlow(pos.x, pos.y + 0.8, pos.z, 14, 14, 0.2, 0.46, 0xe2f1ff);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const rSpd = dna.coldGasSpreadSpeed * (0.55 + Math.random() * 0.65);
      this.spawnSmokeCloud(
        pos.x + Math.cos(a) * 0.85,
        pos.y + 0.35 + Math.random() * 0.6,
        pos.z + Math.sin(a) * 0.85,
        Math.cos(a) * rSpd + vel.x * 0.15,
        2.5 + Math.random() * 5.2,
        Math.sin(a) * rSpd + vel.z * 0.15,
        3.2 + Math.random() * 1.9,
        2.8,
        15.5 + Math.random() * 7.5,
        0.74,
        0xf1f5f9,
        0x94a3b8
      );
    }
  }

  /**
   * Blinding mid-air S-400 40N6 main solid rocket motor light-up (~25-35m above TEL).
   */
  public spawnS400IgnitionBlast(pos: Vec3, vel: Vec3, dna: S400LaunchDNA): void {
    const b = dna.ignitionBloomScale;
    this.spawnFlashGlow(pos.x, pos.y, pos.z, 22 * b, 22 * b, 0.22, 0.46, 0xfff4d4);
    this.spawnFlashGlow(pos.x, pos.y, pos.z, 34 * b, 28 * b, 0.32, 0.34, 0xff9b3d);
    this.spawnShockwave(pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, 3.0 * b, 42 * b, 0.38, 0.48, 0xffe4b8);
    this.spawnBlastLight(pos.x, pos.y, pos.z, 13500 * b, 0xffb14a, 0.48, 0.12);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnFireballCloud(
        pos.x,
        pos.y,
        pos.z,
        vel.x * 0.35 + Math.cos(a) * 14,
        vel.y * 0.35 - 12 - Math.random() * 8,
        vel.z * 0.35 + Math.sin(a) * 14,
        0.34 + Math.random() * 0.18,
        3.6 * b,
        12.5 * b,
        0.9,
        0xfff4d4,
        0xea580c
      );
    }

    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * 14;
      this.spawnSmokeCloud(
        pos.x + Math.cos(a) * 1.1,
        pos.y - 1.2,
        pos.z + Math.sin(a) * 1.1,
        Math.cos(a) * spd - vel.x * 0.25,
        -8 - Math.random() * 10,
        Math.sin(a) * spd - vel.z * 0.25,
        4.4 + Math.random() * 2.2,
        4.2 * b,
        19.5 * b,
        0.78,
        i < 3 ? 0xffcc88 : 0xe2e8f0,
        0x6b7280
      );
    }

    const emberCount = Math.max(8, Math.round(14 * b * this.qualityScale));
    for (let i = 0; i < emberCount; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const a = Math.random() * Math.PI * 2;
      const spd = (20 + Math.random() * 32) * b;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = pos.x;
      sp.y = pos.y - 0.8;
      sp.z = pos.z;
      sp.vx = Math.cos(a) * spd - vel.x * 0.3;
      sp.vy = -10 - Math.random() * 22;
      sp.vz = Math.sin(a) * spd - vel.z * 0.3;
      sp.age = 0;
      sp.life = 0.38 + Math.random() * 0.5;
      sp.size = 0.55 + Math.random() * 0.45;
      sp.color.setHex(Math.random() > 0.35 ? 0xffae3d : 0xfff4cc);
    }
  }

  /**
   * Brief supersonic condensation ring burst during high-Mach atmospheric re-entry descent.
   */
  public spawnSonicVaporBurst(pos: Vec3, vel: Vec3, scale = 1.0): void {
    const count = 8;
    const speed = Math.hypot(vel.x, vel.y, vel.z) || 1;
    const dirX = vel.x / speed;
    const dirY = vel.y / speed;
    const dirZ = vel.z / speed;
    const sx = Math.abs(dirY) < 0.9 ? -dirZ : 1;
    const sz = Math.abs(dirY) < 0.9 ? dirX : 0;
    const sLen = Math.hypot(sx, sz) || 1;
    const ux = sx / sLen;
    const uz = sz / sLen;
    const vx = dirY * uz;
    const vy = dirZ * ux - dirX * uz;
    const vz = -dirY * ux;

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rx = (ux * Math.cos(a) + vx * Math.sin(a)) * 18 * scale;
      const ry = (vy * Math.sin(a)) * 18 * scale;
      const rz = (uz * Math.cos(a) + vz * Math.sin(a)) * 18 * scale;
      this.spawnSmokeCloud(
        pos.x + rx * 0.16,
        pos.y + ry * 0.16,
        pos.z + rz * 0.16,
        rx + vel.x * 0.08,
        ry + vel.y * 0.08,
        rz + vel.z * 0.08,
        0.55 + Math.random() * 0.25,
        4.0 * scale,
        16.0 * scale,
        0.48,
        0xf1f5f9,
        0xcbd5e1
      );
    }
  }

  /**
   * Updates instanced 20mm C-RAM tracer stream with authentic Phalanx M940 1-in-5 tracer-to-ballistic
   * belt variation, aerodynamic length stretching, and thermal burnoff cooling.
   */
  public syncCramProjectiles(projectiles: readonly CramProjectile[]): void {
    let count = 0;
    for (const p of projectiles) {
      if (!p.alive) continue;
      if (count >= this.maxCramTracers) break;
      const spd = Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z) || 1;
      // Deterministic belt round index from projectile ID for realistic 1-in-5 glowing tracer cadence
      let idHash = 0;
      for (let i = 0; i < p.id.length; i++) {
        idHash = (idHash * 31 + p.id.charCodeAt(i)) | 0;
      }
      const isBrightTracer = Math.abs(idHash) % 5 === 0;
      const lenScale = isBrightTracer ? 0.0112 : 0.0068;
      const len = Math.max(isBrightTracer ? 4.2 : 2.6, Math.min(isBrightTracer ? 11.8 : 7.2, spd * lenScale));
      _vDir.set(p.velocity.x / spd, p.velocity.y / spd, p.velocity.z / spd);
      _quat.setFromUnitVectors(_zAxis, _vDir);
      _pos.set(p.position.x, p.position.y, p.position.z);
      const lifeRatio = Math.min(1, p.age / Math.max(0.1, p.maxLife));
      const thick = (isBrightTracer ? 1.12 : 0.64) + Math.min(0.32, p.age * 0.25);
      _scale.set(thick, thick, len);
      _mat4.compose(_pos, _quat, _scale);
      this.cramTracerMesh.setMatrixAt(count, _mat4);

      const heatFade = Math.max(0.28, 1.0 - lifeRatio * 0.72);
      if (isBrightTracer) {
        _colTmp.setRGB(1.0, 0.86 * heatFade + 0.12, 0.42 * heatFade);
      } else {
        _colTmp.setRGB(0.88 * heatFade + 0.1, 0.44 * heatFade, 0.14 * heatFade);
      }
      this.cramTracerMesh.setColorAt(count, _colTmp);
      count++;
    }
    this.cramTracerMesh.count = count;
    this.cramTracerMesh.visible = count > 0;
    if (count > 0) {
      this.cramTracerMesh.instanceMatrix.needsUpdate = true;
      if (this.cramTracerMesh.instanceColor) this.cramTracerMesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnCramMuzzleFlash(pos: Vec3, dir: Vec3): void {
    this.spawnFlashGlow(pos.x, pos.y, pos.z, 3.2, 3.2, 0.075, 0.42, 0xffdf91);
    this.lightTargets.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      intensity: 155,
      color: 0xffb347,
    });
    for (let i = 0; i < 2; i++) {
      this.spawnSmokeCloud(
        pos.x + dir.x * 0.65 + (Math.random() - 0.5) * 0.35,
        pos.y + dir.y * 0.65 + (Math.random() - 0.5) * 0.35,
        pos.z + dir.z * 0.65 + (Math.random() - 0.5) * 0.35,
        dir.x * (8 + Math.random() * 6) + (Math.random() - 0.5) * 2.5,
        dir.y * (8 + Math.random() * 6) + 1.2,
        dir.z * (8 + Math.random() * 6) + (Math.random() - 0.5) * 2.5,
        0.5 + Math.random() * 0.28,
        0.85,
        3.4,
        0.3,
        0xe2e8f0,
        0x94a3b8
      );
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = pos.x + dir.x * 0.4;
      sp.y = pos.y + dir.y * 0.4;
      sp.z = pos.z + dir.z * 0.4;
      sp.vx = dir.x * (36 + Math.random() * 18) + (Math.random() - 0.5) * 14;
      sp.vy = dir.y * (36 + Math.random() * 18) + (Math.random() - 0.5) * 14;
      sp.vz = dir.z * (36 + Math.random() * 18) + (Math.random() - 0.5) * 14;
      sp.age = 0;
      sp.life = 0.08 + Math.random() * 0.06;
      sp.size = 0.28 + Math.random() * 0.16;
      sp.color.setHex(i === 0 ? 0xfff3c4 : 0xffae3d);
    }
  }

  public spawnCramAirburst(pos: Vec3): void {
    this.spawnFlashGlow(pos.x, pos.y, pos.z, 3.6, 3.6, 0.09, 0.32, 0xffd084);
    this.spawnSmokeCloud(
      pos.x,
      pos.y,
      pos.z,
      (Math.random() - 0.5) * 5,
      (Math.random() - 0.5) * 4 + 1.5,
      (Math.random() - 0.5) * 5,
      0.8 + Math.random() * 0.4,
      1.6,
      5.8,
      0.38,
      0xffd7a3,
      0x9ca3af
    );
    for (let i = 0; i < 3; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = pos.x;
      sp.y = pos.y;
      sp.z = pos.z;
      sp.vx = (Math.random() - 0.5) * 28;
      sp.vy = (Math.random() - 0.5) * 26;
      sp.vz = (Math.random() - 0.5) * 28;
      sp.age = 0;
      sp.life = 0.18 + Math.random() * 0.16;
      sp.size = 0.36;
      sp.color.setHex(i === 0 ? 0xfff0c2 : 0xffbd59);
    }
  }

  public spawnCramHit(pos: Vec3, vel: Vec3): void {
    this.spawnFlashGlow(pos.x, pos.y, pos.z, 6.8, 6.8, 0.13, 0.54, 0xfff3c4);
    this.spawnSmokeCloud(
      pos.x,
      pos.y,
      pos.z,
      (Math.random() - 0.5) * 12,
      (Math.random() - 0.5) * 12,
      (Math.random() - 0.5) * 12,
      0.7 + Math.random() * 0.4,
      2.1,
      8.0,
      0.48,
      0xffd699,
      0x6b7280
    );
    const dirSpd = Math.hypot(vel.x, vel.y, vel.z) || 1;
    const vx = vel.x / dirSpd;
    const vy = vel.y / dirSpd;
    const vz = vel.z / dirSpd;
    for (let i = 0; i < 8; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = pos.x;
      sp.y = pos.y;
      sp.z = pos.z;
      sp.vx = vx * 26 + (Math.random() - 0.5) * 38;
      sp.vy = vy * 26 + (Math.random() - 0.5) * 38;
      sp.vz = vz * 26 + (Math.random() - 0.5) * 38;
      sp.age = 0;
      sp.life = 0.24 + Math.random() * 0.24;
      sp.size = 0.5 + Math.random() * 0.36;
      sp.color.setHex(i % 2 === 0 ? 0xffae3d : 0xfff3c4);
    }
  }

  /**
   * Varied, non-repeating Katyusha per-tube ignition FX:
   * crisp flash at the exact firing tube muzzle + directional rear backblast jet,
   * sparks, and angled ground dust kick behind the 6x6 truck.
   */
  public spawnKatyushaTubeBlast(
    frontPos: Vec3,
    rearPos: Vec3,
    aimDir: Vec3,
    tubeIndex: number,
    shotSeed: number
  ): void {
    const jitter = Math.abs(Math.sin((shotSeed + tubeIndex * 0.37) * 91.7));
    const j2 = Math.abs(Math.cos((shotSeed * 1.7 + tubeIndex * 0.61) * 53.3));
    const scale = 0.86 + jitter * 0.38;

    // 1. Front tube muzzle ignition ring
    this.spawnFlashGlow(
      frontPos.x,
      frontPos.y,
      frontPos.z,
      (6.5 + jitter * 2.5) * scale,
      (6.5 + jitter * 2.5) * scale,
      0.13 + j2 * 0.05,
      0.44,
      jitter > 0.5 ? 0xffe49c : 0xffc778
    );
    this.spawnSmokeCloud(
      frontPos.x,
      frontPos.y,
      frontPos.z,
      aimDir.x * (6 + jitter * 5) + (Math.random() - 0.5) * 2.2,
      aimDir.y * (6 + jitter * 5) + 1.2,
      aimDir.z * (6 + jitter * 5) + (Math.random() - 0.5) * 2.2,
      1.1 + j2 * 0.6,
      1.4 * scale,
      5.8 * scale,
      0.42,
      0xf1f5f9,
      0x94a3b8
    );

    // 2. Rear tube supersonic exhaust jet & orange backblast flash
    this.spawnFlashGlow(
      rearPos.x,
      rearPos.y,
      rearPos.z,
      (11.5 + j2 * 4.5) * scale,
      (9.5 + jitter * 3.5) * scale,
      0.18 + jitter * 0.07,
      0.38,
      0xff9f3d
    );
    this.spawnBlastLight(
      rearPos.x - aimDir.x * 2.5,
      rearPos.y + 1.5,
      rearPos.z - aimDir.z * 2.5,
      (4200 + jitter * 2400) * scale,
      0xff9d3b,
      0.26,
      0.18
    );

    // Fireballs streaming out the rear tube end
    const fbCount = 2 + Math.floor(j2 * 2.5);
    for (let i = 0; i < fbCount; i++) {
      const jetSpd = 15 + Math.random() * 14;
      this.spawnFireballCloud(
        rearPos.x - aimDir.x * (0.6 + i * 0.5),
        rearPos.y - aimDir.y * (0.6 + i * 0.5),
        rearPos.z - aimDir.z * (0.6 + i * 0.5),
        -aimDir.x * jetSpd + (Math.random() - 0.5) * 6,
        -aimDir.y * jetSpd * 0.7 + (Math.random() - 0.3) * 4,
        -aimDir.z * jetSpd + (Math.random() - 0.5) * 6,
        0.2 + Math.random() * 0.14,
        1.4 * scale,
        (5.5 + jitter * 2.5) * scale,
        0.74,
        0xfff0c2,
        0xea580c
      );
    }

    // Turbulent backblast exhaust & desert dust kicked behind the truck
    const dustCount = 6 + Math.floor(jitter * 5);
    const groundAtRear = Math.max(this.seaLevel, this.terrainHeightFn(rearPos.x - aimDir.x * 5, rearPos.z - aimDir.z * 5));
    for (let i = 0; i < dustCount; i++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const backSpd = (12 + Math.random() * 18) * scale;
      const px = rearPos.x - aimDir.x * (2.0 + Math.random() * 3.5) - aimDir.z * spread * 2.2;
      const pz = rearPos.z - aimDir.z * (2.0 + Math.random() * 3.5) + aimDir.x * spread * 2.2;
      const py = Math.max(groundAtRear + 0.5, rearPos.y - Math.random() * 1.4);
      this.spawnSmokeCloud(
        px,
        py,
        pz,
        -aimDir.x * backSpd - aimDir.z * spread * 8,
        2.0 + Math.random() * 4.5,
        -aimDir.z * backSpd + aimDir.x * spread * 8,
        (2.4 + Math.random() * 2.2) * scale,
        2.2 * scale,
        (11 + Math.random() * 9) * scale,
        0.58 + j2 * 0.16,
        i < 2 ? 0xffcf94 : 0xcbc2b5,
        0x78716c
      );
    }

    // Backblast glowing embers
    const sparkCount = 5 + Math.floor(j2 * 6);
    for (let i = 0; i < sparkCount; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const bSpd = (22 + Math.random() * 26) * scale;
      sp.active = true;
      this.hasActiveSparks = true;
      sp.x = rearPos.x;
      sp.y = rearPos.y;
      sp.z = rearPos.z;
      sp.vx = -aimDir.x * bSpd + (Math.random() - 0.5) * 14;
      sp.vy = -aimDir.y * bSpd * 0.5 + 2 + Math.random() * 9;
      sp.vz = -aimDir.z * bSpd + (Math.random() - 0.5) * 14;
      sp.age = 0;
      sp.life = 0.25 + Math.random() * 0.38;
      sp.size = 0.42 + Math.random() * 0.35;
      sp.color.setHex(Math.random() > 0.35 ? 0xffae3d : 0xfff1bf);
    }
  }

  private updateCloudPool(
    pool: CloudParticle[],
    mesh: THREE.InstancedMesh,
    alphaAttr: THREE.InstancedBufferAttribute,
    dt: number,
    wind: Vec3,
    camera: THREE.Camera,
    buoyancy: number
  ): boolean {
    let anyAlive = false;
    let activeCount = 0;
    const alphaArr = alphaAttr.array as Float32Array;
    for (const pf of pool) {
      if (!pf.active) continue;
      pf.age += dt;
      if (pf.age >= pf.life) {
        pf.active = false;
        continue;
      }
      anyAlive = true;
      const p = pf.age / pf.life;
      pf.vx += (wind.x * 0.28 - pf.vx * 0.72) * dt;
      pf.vy += (buoyancy - pf.vy * 0.5) * dt;
      pf.vz += (wind.z * 0.28 - pf.vz * 0.72) * dt;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.z += pf.vz * dt;
      pf.rot += pf.rotSpeed * dt;

      const sc = pf.startScale + (pf.endScale - pf.startScale) * Math.pow(p, 0.58);
      _pos.set(pf.x, pf.y, pf.z);
      _particleSphere.center.copy(_pos);
      _particleSphere.radius = sc * 0.78;
      if (!_frustum.intersectsSphere(_particleSphere)) continue;

      const fadeIn = Math.min(1, p * 7.5);
      const fadeOut = Math.pow(Math.max(0, 1 - p), 1.45);
      const alpha = pf.peakAlpha * fadeIn * fadeOut;

      _rotSpin.setFromAxisAngle(_zAxis, pf.rot);
      _quat.copy(camera.quaternion).multiply(_rotSpin);
      _scale.set(sc, sc, 1);
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(activeCount, _mat4);
      _colTmp.copy(pf.tintStart).lerp(pf.tintEnd, Math.min(1, p * 1.25));
      mesh.setColorAt(activeCount, _colTmp);
      alphaArr[activeCount] = alpha;
      activeCount++;
    }
    mesh.count = activeCount;
    mesh.visible = activeCount > 0;
    if (activeCount > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return anyAlive;
  }

  public update(dt: number, wind: Vec3, camera: THREE.Camera, trailBrightness = 1.0): void {
    camera.getWorldDirection(_vCamDir);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);

    // 1. Update Dense Volumetric Smoke Ribbon Trails
    for (const t of this.trails) {
      if (!t.active || t.count < 2) continue;

      if (t.orphaned) {
        t.orphanAge += dt;
      }

      let youngestAge = Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      const posArr = t.posAttr.array as Float32Array;
      const colArr = t.colorAttr.array as Float32Array;
      const uvArr = t.uvAttr.array as Float32Array;
      const ageStep = dt;

      for (let i = 0; i < t.count; i++) {
        t.ages[i] += ageStep;
        if (t.ages[i] < youngestAge) youngestAge = t.ages[i];

        const turbScale = Math.min(0.55, t.ages[i] * 0.035);
        const px = (t.pointsX[i] += (wind.x * 0.26 + t.turbulence[i * 2] * turbScale) * dt);
        const py = (t.pointsY[i] += (0.22 + Math.sin(t.ages[i] * 0.55 + t.dists[i] * 0.025) * 0.1) * dt);
        const pz = (t.pointsZ[i] += (wind.z * 0.26 + t.turbulence[i * 2 + 1] * turbScale) * dt);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }

      if (t.orphaned && youngestAge >= t.maxAge) {
        t.active = false;
        t.count = 0;
        t.mesh.visible = false;
        t.mesh.geometry.setDrawRange(0, 0);
        if (t.ownerId && this.activeTrailByOwner.get(t.ownerId) === t) {
          this.activeTrailByOwner.delete(t.ownerId);
        }
        continue;
      }

      // Skip billboard geometry rebuild & GPU uploads for offscreen smoke trails while keeping drift/aging exact
      const pad = 42 * t.widthScale;
      _trailBox.min.set(minX - pad, minY - pad, minZ - pad);
      _trailBox.max.set(maxX + pad, maxY + pad, maxZ + pad);
      if (!_frustum.intersectsBox(_trailBox)) {
        t.mesh.visible = false;
        continue;
      }
      t.mesh.visible = true;

      const totalLen = Math.max(1, t.tipDist - t.dists[0]);
      const baseFadeLen = t.orphaned
        ? 18.0 + Math.min(1.0, t.orphanAge / 0.7) * 20.0 + Math.min(1.0, t.orphanAge / 10.0) * 18.0
        : 0;
      const tipFadeDist = t.orphaned ? Math.min(baseFadeLen, Math.max(10, totalLen * 0.55)) : 0;
      const glowDecay = t.orphaned ? Math.max(0, 1 - t.orphanAge / 0.45) : 1.0;

      _vPrevRight.set(1, 0, 0);
      for (let i = 0; i < t.count; i++) {
        const px = t.pointsX[i];
        const py = t.pointsY[i];
        const pz = t.pointsZ[i];

        let prev = Math.max(0, i - 1);
        let next = Math.min(t.count - 1, i + 1);
        _vA.set(
          t.pointsX[next] - t.pointsX[prev],
          t.pointsY[next] - t.pointsY[prev],
          t.pointsZ[next] - t.pointsZ[prev]
        );
        // Step outward if adjacent tip samples coincide so billboard normal never snaps to world up
        if (_vA.lengthSq() < 0.25 && t.count > 2) {
          prev = Math.max(0, i - 2);
          next = Math.min(t.count - 1, i + 2);
          _vA.set(
            t.pointsX[next] - t.pointsX[prev],
            t.pointsY[next] - t.pointsY[prev],
            t.pointsZ[next] - t.pointsZ[prev]
          );
        }
        if (_vA.lengthSq() < 1e-4) _vA.set(0, 1, 0);
        else _vA.normalize();

        _vB.set(px - camera.position.x, py - camera.position.y, pz - camera.position.z);
        if (_vB.lengthSq() > 1e-4) _vB.normalize();
        else _vB.copy(_vCamDir);

        _vCamRight.crossVectors(_vA, _vB);
        if (_vCamRight.lengthSq() < 1e-3) {
          _vCamRight.copy(_vPrevRight);
        } else {
          _vCamRight.normalize();
          if (i > 0 && _vCamRight.dot(_vPrevRight) < 0) _vCamRight.negate();
          _vPrevRight.copy(_vCamRight);
        }

        const nodeHeat = t.heatModes[i];
        const isReentryPlasma = nodeHeat > 0.15;
        const isIonizedSpace = nodeHeat < -0.04;
        const nodeDensity = t.densities[i];
        const effectiveMaxAge = isReentryPlasma ? Math.min(t.maxAge, 4.4) : isIonizedSpace ? Math.min(t.maxAge, 6.0) : t.maxAge;

        const ageNorm = Math.min(1, t.ages[i] / effectiveMaxAge);
        const fadeT = Math.max(0, Math.min(1, (ageNorm - 0.1) / 0.9));
        const smoothFade = 1 - fadeT * fadeT * (3 - 2 * fadeT);
        const fadeOut = Math.pow(smoothFade, isReentryPlasma || isIonizedSpace ? 1.8 : 1.5);
        const tailFeather = i < 7 ? i / 7 : 1.0;

        let tipWeight = 1.0;
        let headFeather = 1.0;
        let tipTaper = i === 0 ? 0.45 : 1.0;

        if (t.orphaned && tipFadeDist > 0) {
          const distFromTip = Math.max(0, t.tipDist - t.dists[i]);
          const rawTip = Math.max(0, Math.min(1, distFromTip / tipFadeDist));
          tipWeight = rawTip * rawTip * (3 - 2 * rawTip);
          const blastBloom = Math.min(1, t.orphanAge / 0.5) * (1 - tipWeight);
          tipTaper = i === 0 ? 0.45 : 1.0 + blastBloom * 0.35;
        } else if (!t.orphaned && i === t.count - 1) {
          headFeather = 0.72;
          tipTaper = 0.52;
        }

        const expansion = t.isInterceptor ? 11.5 : isReentryPlasma ? 7.5 : isIonizedSpace ? 4.8 : 16.0;
        const halfWidth =
          (2.25 + Math.pow(ageNorm, 0.58) * expansion) *
          tipTaper *
          (t.isInterceptor ? 0.95 : 1.18 * t.widthScale);

        const vi3 = i * 6;
        posArr[vi3] = px - _vCamRight.x * halfWidth;
        posArr[vi3 + 1] = py - _vCamRight.y * halfWidth;
        posArr[vi3 + 2] = pz - _vCamRight.z * halfWidth;

        posArr[vi3 + 3] = px + _vCamRight.x * halfWidth;
        posArr[vi3 + 4] = py + _vCamRight.y * halfWidth;
        posArr[vi3 + 5] = pz + _vCamRight.z * halfWidth;

        const motorGlow = Math.max(0, 1 - t.ages[i] / 0.45) * glowDecay;
        const plasmaWake = isReentryPlasma ? nodeHeat * Math.max(0, 1 - ageNorm * 1.35) : 0;
        const ionWake = isIonizedSpace ? Math.min(1, -nodeHeat) * Math.max(0, 1 - ageNorm * 1.15) : 0;
        const shade = trailBrightness * (1 - motorGlow * 0.1) + motorGlow * 0.1;

        let r = Math.min(1, (0.76 + motorGlow * 0.24 - ageNorm * 0.16) * shade);
        let g = Math.min(1, (0.78 + motorGlow * 0.13 - ageNorm * 0.2) * shade);
        let b = Math.min(1, (0.84 - motorGlow * 0.34 - ageNorm * 0.18) * shade);
        if (plasmaWake > 0.05) {
          const pw = Math.min(1, plasmaWake);
          r = r * (1 - pw) + 1.0 * pw;
          g = g * (1 - pw) + (0.58 - ageNorm * 0.32) * pw;
          b = b * (1 - pw) + (0.28 + (1 - ageNorm) * 0.25) * pw;
        } else if (ionWake > 0.05) {
          const iw = Math.min(1, ionWake);
          r = r * (1 - iw) + (0.64 - ageNorm * 0.2) * iw;
          g = g * (1 - iw) + (0.84 - ageNorm * 0.16) * iw;
          b = b * (1 - iw) + 1.0 * iw;
        }

        const a = Math.min(
          0.92,
          (0.84 + motorGlow * 0.16) * fadeOut * tailFeather * headFeather * nodeDensity
        );

        const vi4 = i * 8;
        colArr[vi4] = r;
        colArr[vi4 + 1] = g;
        colArr[vi4 + 2] = b;
        colArr[vi4 + 3] = a;
        colArr[vi4 + 4] = r;
        colArr[vi4 + 5] = g;
        colArr[vi4 + 6] = b;
        colArr[vi4 + 7] = a;

        const vi3uv = i * 6;
        const distCoord = t.dists[i];
        uvArr[vi3uv] = 0;
        uvArr[vi3uv + 1] = distCoord;
        uvArr[vi3uv + 2] = tipWeight;
        uvArr[vi3uv + 3] = 1;
        uvArr[vi3uv + 4] = distCoord;
        uvArr[vi3uv + 5] = tipWeight;
      }

      const vertActive = t.count * 2;
      t.posAttr.clearUpdateRanges();
      t.posAttr.addUpdateRange(0, vertActive * 3);
      t.posAttr.needsUpdate = true;
      t.colorAttr.clearUpdateRanges();
      t.colorAttr.addUpdateRange(0, vertActive * 4);
      t.colorAttr.needsUpdate = true;
      t.uvAttr.clearUpdateRanges();
      t.uvAttr.addUpdateRange(0, vertActive * 3);
      t.uvAttr.needsUpdate = true;
      t.mesh.geometry.setDrawRange(0, (t.count - 1) * 6);
    }

    // 2. Collect Batched Soft Flash Glows & Optical Missile Beacons into ONE InstancedMesh
    let glowCount = 0;
    const glowAlphaArr = this.glowAlphaAttr.array as Float32Array;
    if (this.hasActiveFlashes) {
      let anyFlashAlive = false;
      for (const f of this.flashes) {
        if (!f.active) continue;
        f.age += dt;
        if (f.age >= f.life) {
          f.active = false;
          continue;
        }
        anyFlashAlive = true;
        if (glowCount >= this.maxGlowBillboards) continue;
        const p = f.age / f.life;
        const expand = 0.4 + Math.sin(Math.min(1, p * 2.5) * (Math.PI / 2)) * 0.75;
        const sx = f.baseScaleX * expand;
        const sy = f.baseScaleY * expand;
        _pos.set(f.x, f.y, f.z);
        _particleSphere.center.copy(_pos);
        _particleSphere.radius = Math.max(sx, sy) * 0.65;
        if (!_frustum.intersectsSphere(_particleSphere)) continue;

        _rotSpin.setFromAxisAngle(_zAxis, f.rot);
        _quat.copy(camera.quaternion).multiply(_rotSpin);
        _scale.set(sx, sy, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.glowBillboardMesh.setMatrixAt(glowCount, _mat4);
        this.glowBillboardMesh.setColorAt(glowCount, f.color);
        glowAlphaArr[glowCount] = f.peakOpacity * Math.pow(Math.max(0, 1 - p), 2.1);
        glowCount++;
      }
      this.hasActiveFlashes = anyFlashAlive;
    }

    // 3. Update Shrapnel Sparks (Gravity + Drag + Terrain bounce + Frustum Cull + Idle Skip)
    if (this.hasActiveSparks) {
      let anySparkAlive = false;
      let activeSparkInstances = 0;
      for (const s of this.sparks) {
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.life) {
          s.active = false;
          continue;
        }
        anySparkAlive = true;
        s.vy -= 16.0 * dt;
        const drag = 1 - Math.min(0.6, 0.75 * dt);
        s.vx *= drag;
        s.vy *= drag;
        s.vz *= drag;

        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        if (s.y <= 720) {
          const groundY = Math.max(this.seaLevel, this.terrainHeightFn(s.x, s.z));
          if (s.y < groundY + 0.3) {
            s.y = groundY + 0.3;
            s.vy = Math.abs(s.vy) * 0.32;
            s.vx *= 0.55;
            s.vz *= 0.55;
          }
        }

        _pos.set(s.x, s.y, s.z);
        _particleSphere.center.copy(_pos);
        _particleSphere.radius = Math.max(1.5, s.size * 2.5);
        if (!_frustum.intersectsSphere(_particleSphere)) continue;

        const fade = 1 - s.age / s.life;
        _vDir.set(s.vx, s.vy, s.vz);
        if (_vDir.lengthSq() > 0.01) {
          _vDir.normalize();
          _quat.setFromUnitVectors(_zAxis, _vDir);
        } else {
          _quat.identity();
        }
        _scale.set(s.size * fade, s.size * fade, s.size * (0.6 + fade * 1.4));
        _mat4.compose(_pos, _quat, _scale);
        this.sparkMesh.setMatrixAt(activeSparkInstances, _mat4);
        _colTmp.copy(s.color).multiplyScalar(fade);
        this.sparkMesh.setColorAt(activeSparkInstances, _colTmp);
        activeSparkInstances++;
      }
      this.hasActiveSparks = anySparkAlive;
      this.sparkMesh.count = activeSparkInstances;
      this.sparkMesh.visible = activeSparkInstances > 0;
      if (activeSparkInstances > 0) {
        this.sparkMesh.instanceMatrix.needsUpdate = true;
        if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
      }
    }

    // 4. Update Volumetric Smoke & Fireball Plume Clouds (Idle Skip + Frustum Cull)
    if (this.hasActivePuffs) {
      this.hasActivePuffs = this.updateCloudPool(this.puffs, this.puffMesh, this.puffAlphaAttr, dt, wind, camera, 2.2);
    }
    if (this.hasActiveFireballs) {
      this.hasActiveFireballs = this.updateCloudPool(this.fireballs, this.fireballMesh, this.fireballAlphaAttr, dt, wind, camera, 5.5);
    }

    // 5. Update Timed & Terrain-Normal-Aligned Ground Craters (Idle Skip + Frustum Cull)
    if (this.hasActiveCraters) {
      let anyCraterAlive = false;
      let activeCraters = 0;
      for (const c of this.craters) {
        if (!c.active) continue;
        c.age += dt;
        if (c.age >= c.life) {
          c.active = false;
          continue;
        }
        anyCraterAlive = true;
        _pos.set(c.x, c.y, c.z);
        _particleSphere.center.copy(_pos);
        _particleSphere.radius = c.scale * 10.5;
        if (!_frustum.intersectsSphere(_particleSphere)) continue;

        const fadeShrink = c.age > c.life - 5 ? Math.max(0.01, (c.life - c.age) / 5) : 1;
        const sc = c.scale * fadeShrink;
        _scale.set(sc, 1, sc);
        _mat4.compose(_pos, c.quat, _scale);
        this.cratersMesh.setMatrixAt(activeCraters, _mat4);
        activeCraters++;
      }
      this.hasActiveCraters = anyCraterAlive;
      this.cratersMesh.count = activeCraters;
      this.cratersMesh.visible = activeCraters > 0;
      if (activeCraters > 0) {
        this.cratersMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 5b. Update Volumetric Expanding Shockwave Rings (Idle Skip + Frustum Cull)
    if (this.hasActiveShockwaves) {
      let anyShockAlive = false;
      let activeShocks = 0;
      const swColArr = this.shockColorAlphaAttr.array as Float32Array;
      const swProgArr = this.shockProgressAttr.array as Float32Array;
      for (const sw of this.shockwaves) {
        if (!sw.active) continue;
        sw.age += dt;
        if (sw.age >= sw.life) {
          sw.active = false;
          continue;
        }
        anyShockAlive = true;
        const p = sw.age / sw.life;
        const easedR = sw.startRadius + (sw.endRadius - sw.startRadius) * (1 - Math.pow(1 - p, 2.2));
        _pos.set(sw.x, sw.y, sw.z);
        _particleSphere.center.copy(_pos);
        _particleSphere.radius = easedR * 1.15;
        if (!_frustum.intersectsSphere(_particleSphere)) continue;

        _scale.setScalar(easedR);
        _mat4.compose(_pos, sw.quat, _scale);
        this.shockwaveMesh.setMatrixAt(activeShocks, _mat4);
        const o4 = activeShocks * 4;
        swColArr[o4] = sw.color.r;
        swColArr[o4 + 1] = sw.color.g;
        swColArr[o4 + 2] = sw.color.b;
        swColArr[o4 + 3] = sw.peakAlpha;
        swProgArr[activeShocks] = p;
        activeShocks++;
      }
      this.hasActiveShockwaves = anyShockAlive;
      this.shockwaveMesh.count = activeShocks;
      this.shockwaveMesh.visible = activeShocks > 0;
      if (activeShocks > 0) {
        this.shockwaveMesh.instanceMatrix.needsUpdate = true;
        this.shockColorAlphaAttr.needsUpdate = true;
        this.shockProgressAttr.needsUpdate = true;
      }
    }

    // 6. Step Persistent Blast Lights & Assign Top 8 Dynamic PointLights with Roaring Fireball Curve
    let totalPromptFlash = 0;
    let blastSlots = 0;
    if (this.hasActiveBlastLights) {
      this.activeBlastRankScratch.length = 0;
      let anyBlastAlive = false;
      for (const bl of this.blastLights) {
        if (!bl.active) continue;
        bl.age += dt;
        if (bl.age >= bl.life) {
          bl.active = false;
          bl.liveIntensity = 0;
          continue;
        }
        anyBlastAlive = true;
        const p = bl.age / bl.life;
        let curve: number;
        if (p < 0.08) {
          curve = 0.85 + (p / 0.08) * 0.35;
        } else if (p < 0.38) {
          const midT = (p - 0.08) / 0.3;
          const flicker =
            1 +
            bl.flickerAmt *
              (Math.sin(bl.age * 34 + bl.flickerPhase) * 0.6 + Math.cos(bl.age * 53 - bl.flickerPhase) * 0.4);
          curve = (1.18 - midT * 0.45) * flicker;
        } else {
          const tailT = (p - 0.38) / 0.62;
          const coolFlicker = 1 + bl.flickerAmt * 0.45 * Math.sin(bl.age * 22 + bl.flickerPhase);
          curve = 0.73 * Math.pow(Math.max(0, 1 - tailT), 2.15) * coolFlicker;
        }
        bl.liveIntensity = Math.max(0, bl.peakIntensity * curve);
        if (p < 0.25) {
          totalPromptFlash += (1 - p / 0.25) * Math.min(1, bl.peakIntensity / 45000);
        }
        this.activeBlastRankScratch.push(bl);
      }
      this.hasActiveBlastLights = anyBlastAlive;
      if (this.activeBlastRankScratch.length > 1) {
        this.activeBlastRankScratch.sort((a, b) => b.liveIntensity - a.liveIntensity);
      }
      blastSlots = Math.min(this.dynamicLights.length, this.activeBlastRankScratch.length);
    }

    if (this.lightTargets.length > 1) {
      this.lightTargets.sort((a, b) => b.intensity - a.intensity);
    }
    for (let i = 0; i < this.dynamicLights.length; i++) {
      const light = this.dynamicLights[i];
      if (i < blastSlots) {
        const bl = this.activeBlastRankScratch[i];
        light.position.set(bl.x, bl.y, bl.z);
        light.color.setHex(bl.colorHex);
        light.intensity = bl.liveIntensity;
      } else {
        const plume = this.lightTargets[i - blastSlots];
        if (plume) {
          light.position.set(plume.x, plume.y, plume.z);
          light.color.setHex(plume.color);
          light.intensity = plume.intensity;
        } else {
          light.intensity = 0;
        }
      }
    }
    this.lightTargets.length = 0;
    const targetFlash = Math.min(1, totalPromptFlash * 0.28);
    this.recentExplosionFlash += (targetFlash - this.recentExplosionFlash) * Math.min(1, dt * 16);

    // 7. Constant World Scale + 3-Tier Distance LOD + Batched Optical Far Beacons for All Missiles
    const nowGlintSec = performance.now() * 0.001;
    if (this.activeHeavyById.size > 0) {
      for (const hr of this.activeHeavyById.values()) {
        if (!hr.active) continue;
        const camDist = hr.group.position.distanceTo(camera.position);
        hr.group.scale.setScalar(hr.baseScale);

        const newLod: 0 | 1 | 2 = camDist < 190 ? 0 : camDist < 620 ? 1 : 2;
        if (newLod !== hr.lodTier) {
          hr.lodTier = newLod;
          const showHi = newLod === 0;
          const showMid = newLod < 2;
          const showLow = newLod === 2;
          hr.stage1HiGroup.visible = showHi;
          hr.stage1MidGroup.visible = showMid;
          hr.stage1LowMesh.visible = showLow;
          hr.stage2HiGroup.visible = showHi;
          hr.stage2MidGroup.visible = showMid;
          hr.stage2LowMesh.visible = showLow;
          hr.rvHiGroup.visible = showHi;
          hr.rvMidGroup.visible = showMid;
          hr.rvLowMesh.visible = showLow;
        }

        const farFactor = Math.max(0, Math.min(1, (camDist - 180) / 720));
        const beaconPower = Math.max(hr.beaconStrength, farFactor * 0.68);
        if (beaconPower > 0.04 && glowCount < this.maxGlowBillboards) {
          const glint = 0.86 + 0.14 * Math.sin(nowGlintSec * 3.8 + hr.rollAngle * 2.0);
          const worldDiameter =
            camDist <= 180
              ? 11 * hr.beaconStrength
              : Math.min(400, Math.max(15, camDist * (0.026 + hr.vacuumPhase * 0.012))) * glint;
          _vDir.set(0, 0, 2.0 * hr.baseScale).applyQuaternion(hr.group.quaternion);
          _pos.set(hr.group.position.x + _vDir.x, hr.group.position.y + _vDir.y, hr.group.position.z + _vDir.z);
          _particleSphere.center.copy(_pos);
          _particleSphere.radius = worldDiameter * 0.6;
          if (_frustum.intersectsSphere(_particleSphere)) {
            const closeDamp = camDist < 160 ? 0.22 : 0.22 + 0.78 * farFactor;
            _scale.set(worldDiameter, worldDiameter, 1);
            _mat4.compose(_pos, camera.quaternion, _scale);
            this.glowBillboardMesh.setMatrixAt(glowCount, _mat4);
            _colTmp.setHex(hr.beaconColorHex);
            this.glowBillboardMesh.setColorAt(glowCount, _colTmp);
            glowAlphaArr[glowCount] = Math.min(0.95, beaconPower * closeDamp * (0.86 + 0.14 * glint));
            glowCount++;
          }
        }
      }
    }

    if (this.activeS400ById.size > 0) {
      for (const sr of this.activeS400ById.values()) {
        if (!sr.active || glowCount >= this.maxGlowBillboards) continue;
        const camDist = sr.group.position.distanceTo(camera.position);
        const farFactor = Math.max(0, Math.min(1, (camDist - 220) / 900));
        if (farFactor > 0.06) {
          const worldDiameter = Math.min(260, Math.max(12, camDist * 0.02));
          _pos.copy(sr.group.position);
          _particleSphere.center.copy(_pos);
          _particleSphere.radius = worldDiameter * 0.6;
          if (_frustum.intersectsSphere(_particleSphere)) {
            _scale.set(worldDiameter, worldDiameter, 1);
            _mat4.compose(_pos, camera.quaternion, _scale);
            this.glowBillboardMesh.setMatrixAt(glowCount, _mat4);
            _colTmp.setHex(0xffd9a0);
            this.glowBillboardMesh.setColorAt(glowCount, _colTmp);
            glowAlphaArr[glowCount] = 0.72 * farFactor;
            glowCount++;
          }
        }
      }
    }

    if (this.activeTamirById.size > 0) {
      for (const r of this.activeTamirById.values()) {
        if (!r.active || glowCount >= this.maxGlowBillboards) continue;
        const camDist = r.group.position.distanceTo(camera.position);
        const farFactor = Math.max(0, Math.min(1, (camDist - 200) / 850));
        if (farFactor > 0.05) {
          const worldDiameter = Math.min(175, Math.max(9, camDist * 0.014));
          _pos.copy(r.group.position);
          _particleSphere.center.copy(_pos);
          _particleSphere.radius = worldDiameter * 0.6;
          if (_frustum.intersectsSphere(_particleSphere)) {
            _scale.set(worldDiameter, worldDiameter, 1);
            _mat4.compose(_pos, camera.quaternion, _scale);
            this.glowBillboardMesh.setMatrixAt(glowCount, _mat4);
            _colTmp.setHex(0xffc470);
            this.glowBillboardMesh.setColorAt(glowCount, _colTmp);
            glowAlphaArr[glowCount] = (r.engineBurning ? 0.50 : 0.24) * farFactor;
            glowCount++;
          }
        }
      }
    }

    if (this.activeKatyushaById.size > 0) {
      for (const kr of this.activeKatyushaById.values()) {
        if (!kr.active || glowCount >= this.maxGlowBillboards) continue;
        const camDist = kr.group.position.distanceTo(camera.position);
        const farFactor = Math.max(0, Math.min(1, (camDist - 180) / 780));
        if (farFactor > 0.05) {
          const worldDiameter = Math.min(165, Math.max(9, camDist * 0.013));
          _pos.copy(kr.group.position);
          _particleSphere.center.copy(_pos);
          _particleSphere.radius = worldDiameter * 0.6;
          if (_frustum.intersectsSphere(_particleSphere)) {
            _scale.set(worldDiameter, worldDiameter, 1);
            _mat4.compose(_pos, camera.quaternion, _scale);
            this.glowBillboardMesh.setMatrixAt(glowCount, _mat4);
            _colTmp.setHex(0xffb454);
            this.glowBillboardMesh.setColorAt(glowCount, _colTmp);
            glowAlphaArr[glowCount] = (kr.engineBurning ? 0.62 : 0.28) * farFactor;
            glowCount++;
          }
        }
      }
    }

    this.glowBillboardMesh.count = glowCount;
    this.glowBillboardMesh.visible = glowCount > 0;
    if (glowCount > 0) {
      this.glowBillboardMesh.instanceMatrix.needsUpdate = true;
      this.glowAlphaAttr.needsUpdate = true;
      if (this.glowBillboardMesh.instanceColor) this.glowBillboardMesh.instanceColor.needsUpdate = true;
    }

    // 8. Independent Detached Spent-Stage Physics, Tumbling Kinematics, Venting VFX & LOD Cleanup
    if (this.hasActiveDetachedStages) {
      let anyDetachedAlive = false;
      for (const ds of this.detachedStages) {
        if (!ds.active) continue;
        ds.age += dt;
        if (ds.age >= ds.maxLife || ds.y < -60) {
          ds.active = false;
          ds.group.visible = false;
          continue;
        }
        anyDetachedAlive = true;

        // Physical gravity + altitude-attenuated aerodynamic drag (skip terrain noise above max ridge elevation)
        const groundY = ds.y <= 720 ? this.terrainHeightFn(ds.x, ds.z) : 0;
        const surfaceY = Math.max(this.seaLevel, groundY);
        const agl = Math.max(0, ds.y - surfaceY);
        const airDensity = Math.max(0.04, 1 - Math.min(1, agl / 1500));

        const relVx = ds.vx - wind.x;
        const relVy = ds.vy - wind.y;
        const relVz = ds.vz - wind.z;
        const relSpd = Math.hypot(relVx, relVy, relVz);
        const drag = 0.00024 * airDensity * relSpd;

        ds.vx -= relVx * drag * dt;
        ds.vy -= (36.0 + relVy * drag) * dt;
        ds.vz -= relVz * drag * dt;

        ds.x += ds.vx * dt;
        ds.y += ds.vy * dt;
        ds.z += ds.vz * dt;

        // Smooth aero damping of tumble in dense lower air; persistent free spin in space
        const spinDamp = 1 - Math.min(0.45, airDensity * 0.28 * dt);
        ds.wx *= spinDamp;
        ds.wy *= spinDamp;
        ds.wz *= spinDamp;

        _eulerTmp.set(ds.wx * dt, ds.wy * dt, ds.wz * dt);
        _deltaRot.setFromEuler(_eulerTmp);
        ds.quat.multiply(_deltaRot).normalize();

        ds.group.position.set(ds.x, ds.y, ds.z);
        ds.group.quaternion.copy(ds.quat);

        // Update LOD for detached stage
        const dsCamDist = ds.group.position.distanceTo(camera.position);
        const dsLod: 0 | 1 | 2 = dsCamDist < 190 ? 0 : dsCamDist < 620 ? 1 : 2;
        if (dsLod !== ds.lodTier) {
          ds.lodTier = dsLod;
          const showHi = dsLod === 0;
          const showMid = dsLod < 2;
          const showLow = dsLod === 2;
          ds.stage1HiGroup.visible = showHi;
          ds.stage1MidGroup.visible = showMid;
          ds.stage1LowMesh.visible = showLow;
          ds.stage2HiGroup.visible = showHi;
          ds.stage2MidGroup.visible = showMid;
          ds.stage2LowMesh.visible = showLow;
        }

        // Residual nozzle ember cool-down
        const cool = Math.max(0, 1 - ds.age / 1.45);
        if (ds.stageKind === 'stage1') {
          ds.stage1ThroatMat.opacity = 0.9 * cool * cool;
        } else {
          ds.stage2ThroatMat.opacity = 0.65 * cool * cool;
        }

        // Post-separation residual propellant venting & retro-plume streaks
        if (ds.age < ds.ventDuration) {
          const ventRate = ds.style === 'cold_pneumatic_push' ? 14 : 18;
          ds.ventAcc += ventRate * dt * this.qualityScale;
          while (ds.ventAcc >= 1.0) {
            ds.ventAcc -= 1.0;
            const endZ = ds.stageKind === 'stage1' ? 0.35 : 4.7;
            _vDir.set(0, 0, 1).applyQuaternion(ds.quat).normalize();
            const vxOff = ds.x + _vDir.x * endZ * ds.baseScale;
            const vyOff = ds.y + _vDir.y * endZ * ds.baseScale;
            const vzOff = ds.z + _vDir.z * endZ * ds.baseScale;

            if (agl < 780) {
              this.spawnSmokeCloud(
                vxOff,
                vyOff,
                vzOff,
                ds.vx * 0.25 + (Math.random() - 0.5) * 8,
                ds.vy * 0.25 + (Math.random() - 0.5) * 8,
                ds.vz * 0.25 + (Math.random() - 0.5) * 8,
                0.48 + Math.random() * 0.35,
                1.6,
                5.4,
                0.38 * (1 - ds.age / ds.ventDuration),
                ds.style === 'hot_staging' ? 0xfed7aa : 0xe2e8f0,
                0x94a3b8
              );
            } else {
              const sp = this.sparks[this.sparkCursor];
              this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
              sp.active = true;
              this.hasActiveSparks = true;
              sp.x = vxOff;
              sp.y = vyOff;
              sp.z = vzOff;
              sp.vx = ds.vx * 0.55 + _vDir.x * (14 + Math.random() * 14);
              sp.vy = ds.vy * 0.55 + _vDir.y * (14 + Math.random() * 14);
              sp.vz = ds.vz * 0.55 + _vDir.z * (14 + Math.random() * 14);
              sp.age = 0;
              sp.life = 0.25 + Math.random() * 0.2;
              sp.size = 0.38;
              sp.color.setHex(ds.style === 'hot_staging' ? 0xffb86c : 0xcbeafe);
            }
          }
        }

        // Ground / Ocean Impact Splashdown & Clean Recycle
        const hitGroundY = ds.age > 0.35 && ds.y <= 720 ? this.terrainHeightFn(ds.x, ds.z) : 720;
        const hitSurfaceY = Math.max(this.seaLevel, hitGroundY);
        if (ds.age > 0.35 && ds.y <= hitSurfaceY + 0.5) {
          const isWater = hitGroundY <= this.seaLevel + 0.35;
          for (let p = 0; p < (isWater ? 8 : 6); p++) {
            const ang = (p / 8) * Math.PI * 2 + Math.random() * 0.4;
            const rSpd = 8 + Math.random() * 12;
            this.spawnSmokeCloud(
              ds.x + Math.cos(ang) * 2.0,
              hitSurfaceY + 1.4,
              ds.z + Math.sin(ang) * 2.0,
              Math.cos(ang) * rSpd,
              (isWater ? 18 : 10) + Math.random() * 12,
              Math.sin(ang) * rSpd,
              1.8 + Math.random() * 0.9,
              3.5,
              14,
              0.58,
              isWater ? 0xf1f5f9 : 0x78716c,
              isWater ? 0xbae6fd : 0x44403c
            );
          }
          if (this.onStageImpact) {
            this.onStageImpact(
              { x: ds.x, y: hitSurfaceY, z: ds.z },
              isWater ? 'water' : 'land',
              { x: ds.vx, y: ds.vy, z: ds.vz }
            );
          }
          ds.active = false;
          ds.group.visible = false;
        }
      }
      this.hasActiveDetachedStages = anyDetachedAlive;
    }
  }

  public dispose(): void {
    this.clearAll();
    this.trailMat.dispose();
    for (const t of this.trails) {
      t.mesh.geometry.dispose();
      this.scene.remove(t.mesh);
    }
    for (const g of this.tamirSharedGeos) g.dispose();
    for (const m of this.tamirSharedMats) m.dispose();
    for (const r of this.missileRigs) {
      this.scene.remove(r.group);
    }
    for (const g of this.s400SharedGeos) g.dispose();
    for (const m of this.s400SharedMats) m.dispose();
    for (const sr of this.s400Rigs) {
      sr.vernierMat.dispose();
      (sr.haloSprite.material as THREE.Material).dispose();
      this.scene.remove(sr.group);
    }
    for (const g of this.katyushaSharedGeos) g.dispose();
    for (const m of this.katyushaSharedMats) m.dispose();
    for (const kr of this.katyushaRigs) {
      this.scene.remove(kr.group);
    }
    this.cramTracerMesh.geometry.dispose();
    (this.cramTracerMesh.material as THREE.Material).dispose();
    this.scene.remove(this.cramTracerMesh);
    for (const t of this.heavySharedTextures) t.dispose();
    for (const g of this.heavySharedGeos) g.dispose();
    for (const m of this.heavySharedMats) m.dispose();
    for (const hr of this.heavyRigs) {
      hr.rvNoseMat.dispose();
      hr.throatMat1.dispose();
      hr.throatMat2.dispose();
      hr.plumeMat.dispose();
      hr.vacuumPlumeMat.dispose();
      hr.plasmaMat.dispose();
      (hr.haloSprite.material as THREE.Material).dispose();
      this.scene.remove(hr.group);
    }
    for (const ds of this.detachedStages) {
      ds.stage1ThroatMat.dispose();
      ds.stage2ThroatMat.dispose();
      this.scene.remove(ds.group);
    }
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.scene.remove(this.sparkMesh);

    this.puffMesh.geometry.dispose();
    (this.puffMesh.material as THREE.Material).dispose();
    this.scene.remove(this.puffMesh);

    this.fireballMesh.geometry.dispose();
    (this.fireballMesh.material as THREE.Material).dispose();
    this.scene.remove(this.fireballMesh);

    this.glowBillboardMesh.geometry.dispose();
    (this.glowBillboardMesh.material as THREE.Material).dispose();
    this.scene.remove(this.glowBillboardMesh);

    this.cratersMesh.geometry.dispose();
    (this.cratersMesh.material as THREE.Material).dispose();
    this.scene.remove(this.cratersMesh);

    this.shockwaveMesh.geometry.dispose();
    (this.shockwaveMesh.material as THREE.Material).dispose();
    this.scene.remove(this.shockwaveMesh);

    for (const l of this.dynamicLights) {
      this.scene.remove(l);
    }
    this.sharedPlumeSpriteMat.dispose();
    this.sharedKatyushaHaloMat.dispose();
    this.glowTex.dispose();
    this.smokeTex.dispose();
    this.craterTex.dispose();
  }
}

function plumeMatSpriteClone(tex: THREE.CanvasTexture): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: tex,
    color: '#fff6dc',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
}

function haloMatSpriteClone(tex: THREE.CanvasTexture): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: tex,
    color: '#ff9233',
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
}
