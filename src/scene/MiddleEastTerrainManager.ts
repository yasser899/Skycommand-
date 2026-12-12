import * as THREE from 'three';
import {
  ME_DEFENDED_ZONES,
  ME_FULL_H,
  ME_FULL_W,
  ME_HALF_X,
  ME_HALF_Z,
  ME_LAT_MAX,
  ME_LAT_MIN,
  ME_LON_MAX,
  ME_LON_MIN,
  ME_MAX_LOD_DEPTH,
  ME_QUAD_HALF,
  ME_SEA_LEVEL,
  ME_TILE_RES,
  ME_TILES_X,
  ME_TILES_Y,
  computeBorderMiterVector,
  cullCountryLabelsScreenSpace,
  latLonToWorld,
  middleEastDemStore,
  sampleBorderSurfaceHeight,
  worldToLatLon,
  type DemSample,
  type MeBordersData,
  type MeCountryLabelSpec,
  type ProjectedCountryLabel,
} from '../sim/middleEast';
import {
  computeUniqueRegionalTileCoords,
} from '../sim/loadingProgress';

const TILE_SEGS = 76;
const GRID_SIDE = TILE_SEGS + 1;
const MAIN_VERTS = GRID_SIDE * GRID_SIDE;
const SKIRT_VERTS = GRID_SIDE * 4;
const TOTAL_VERTS = MAIN_VERTS + SKIRT_VERTS;
const MAX_GEO_CACHE = 520;
const MAX_BUILDS_PER_FRAME = 10;

interface CachedTileGeo {
  key: string;
  level: number;
  cx: number;
  cz: number;
  halfSize: number;
  geometry: THREE.BufferGeometry;
  fromRegional: boolean;
  boundsSphere: THREE.Sphere;
}

interface BuildJob {
  key: string;
  level: number;
  cx: number;
  cz: number;
  halfSize: number;
  dist: number;
}

const _projVec = new THREE.Vector3();
const _tileGridSide = GRID_SIDE;
const _tileCacheSide = _tileGridSide + 2;
const _tileHeightCache = new Float32Array(_tileCacheSide * _tileCacheSide);
const _tileSampleBuf = {
  elevMeters: new Float32Array(_tileGridSide * _tileGridSide),
  vegetation: new Float32Array(_tileGridSide * _tileGridSide),
  aridity: new Float32Array(_tileGridSide * _tileGridSide),
  riverIntensity: new Float32Array(_tileGridSide * _tileGridSide),
  riparianGreen: new Float32Array(_tileGridSide * _tileGridSide),
  flags: new Uint8Array(_tileGridSide * _tileGridSide),
};
const _cAbyss = new THREE.Color('#061935');
const _cShelf = new THREE.Color('#1d4b66');
const _cDeadSea = new THREE.Color('#2a6c87');
const _cSaltRim = new THREE.Color('#d2c5a6');
const _cLake = new THREE.Color('#17537a');
const _cRiver = new THREE.Color('#1a5d84');
const _cDuneLight = new THREE.Color('#dfbc84');
const _cDuneDeep = new THREE.Color('#cf9f66');
const _cSaharaGold = new THREE.Color('#d8b57d');
const _cGravel = new THREE.Color('#c6ad84');
const _cPlateau = new THREE.Color('#ab9670');
const _cSteppe = new THREE.Color('#8c8359');
const _cMed = new THREE.Color('#5f7543');
const _cForest = new THREE.Color('#355a2c');
const _cAlluvial = new THREE.Color('#3f6e2f');
const _cMtnWarm = new THREE.Color('#8f7b64');
const _cMtnSlate = new THREE.Color('#665b51');
const _cCliff = new THREE.Color('#564b42');
const _cSnow = new THREE.Color('#e0e8f2');
const _cPad = new THREE.Color('#5e6268');
const _tmpCol = new THREE.Color();
const _scratchDemSample: DemSample = {
  elevMeters: 0,
  simY: 0,
  isOcean: false,
  isLake: false,
  riverIntensity: 0,
  riparianGreen: 0,
  vegetation: 0,
  biomeId: 0,
  aridity: 0,
};
const _activeZoneScratch: (typeof ME_DEFENDED_ZONES)[number][] = [];
const meHeightLookup = (x: number, z: number): number => middleEastDemStore.getTerrainHeight(x, z);

export class MiddleEastTerrainManager {
  private parentGroup: THREE.Group;
  private terrainGroup: THREE.Group;
  private bordersGroup: THREE.Group;
  private hubsGroup: THREE.Group;

  private sharedIndexAttr: THREE.BufferAttribute;
  private terrainMat: THREE.MeshStandardMaterial;
  private oceanMat: THREE.MeshStandardMaterial;
  private oceanMesh: THREE.Mesh;

  private tileCache = new Map<string, CachedTileGeo>();
  private meshPool: THREE.Mesh[] = [];
  private activeMeshes: THREE.Mesh[] = [];
  private pendingJobs = new Map<string, BuildJob>();

  private intlBorderMat: THREE.ShaderMaterial;
  private disputedBorderMat: THREE.ShaderMaterial;
  private bordersLoaded = false;
  private bordersLoading = false;
  private regionalTilesTickCount = 0;
  private lastBorderRegionalCount = -1;
  private lastHubRegionalCount = -1;
  private hubEntries: {
    id: string;
    x: number;
    z: number;
    idx: number;
    groundY: number;
    runwayTopY: number;
    radomeTopY: number;
    lastIntegrity: number;
    towerStart: number;
    towerCount: number;
    towers: { ox: number; oz: number; w: number; d: number; h: number; baseY: number }[];
  }[] = [];
  private hubPadInst: THREE.InstancedMesh | null = null;
  private hubRunwayInst: THREE.InstancedMesh | null = null;
  private hubPedestalInst: THREE.InstancedMesh | null = null;
  private hubRadomeInst: THREE.InstancedMesh | null = null;
  private hubTowerInst: THREE.InstancedMesh | null = null;
  private hubTowerMat: THREE.MeshStandardMaterial | null = null;
  private hubTowerIntegrityAttr: THREE.InstancedBufferAttribute | null = null;
  private hubRingsMesh: THREE.Mesh | null = null;
  private hubRingsSegments = 48;
  private hubDummy = new THREE.Object3D();
  private chosenTilesScratch: CachedTileGeo[] = [];
  private jobsScratch: BuildJob[] = [];
  private lastHubNightFactor = -1;
  private hubVisualsDirty = true;
  private countrySpecs: MeCountryLabelSpec[] = [];
  private showBorders = false;
  private maxAnisotropy: number;

  private sharedCurvature = { value: 0.0 };
  private satTexUniform: { value: THREE.Texture };
  private satReadyUniform = { value: 0.0 };
  private nightTexUniform: { value: THREE.Texture };
  private nightReadyUniform = { value: 0.0 };
  private terrainDaylightUniform = { value: 1.0 };
  private satHalfXUniform = { value: ME_HALF_X };
  private satHalfZUniform = { value: ME_HALF_Z };
  private borderHalfWidthUniform = { value: 120.0 };
  private borderLiftUniform = { value: 48.0 };
  private oceanTime = { value: 0.0 };
  private oceanSunDir = { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() };
  private oceanDaylight = { value: 1.0 };
  private oceanDetail = { value: 1.0 };
  private horizonColorUniform = { value: new THREE.Color('#70a6d4') };
  private hubRunwayMat: THREE.MeshStandardMaterial | null = null;
  private hubBeaconMat: THREE.MeshBasicMaterial | null = null;
  private tileLoadedListeners = new Set<() => void>();

  private ready = false;
  private loadingNow = false;
  private initPromise: Promise<void> | null = null;
  private dirtyRegionalCheck = false;
  private disposed = false;

  private lastLodCamX = Infinity;
  private lastLodCamY = Infinity;
  private lastLodCamZ = Infinity;
  private lastReqCamTx = -999;
  private lastReqCamTy = -999;
  private initialLodBuilt = false;

  private lastLabelCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastLabelCamQuat = new THREE.Quaternion();
  private lastLabelBordersState = false;
  private lastLabelLang: 'en' | 'ar' = 'en';
  private cachedLabels: ProjectedCountryLabel[] = [];
  private labelCandidatesScratch: {
    iso: string;
    nameAr: string;
    nameEn?: string;
    tier: 1 | 2 | 3;
    sx: number;
    sy: number;
    inView: boolean;
  }[] = [];

  constructor(scene: THREE.Scene, maxAnisotropy = 8) {
    this.maxAnisotropy = Math.max(1, Math.min(16, maxAnisotropy));
    this.parentGroup = new THREE.Group();
    this.parentGroup.name = 'middle_east_world';

    this.terrainGroup = new THREE.Group();
    this.terrainGroup.name = 'me_terrain_tiles';
    this.parentGroup.add(this.terrainGroup);

    this.hubsGroup = new THREE.Group();
    this.hubsGroup.name = 'me_strategic_hubs';
    this.parentGroup.add(this.hubsGroup);

    this.bordersGroup = new THREE.Group();
    this.bordersGroup.name = 'me_political_borders';
    this.bordersGroup.visible = false;
    this.parentGroup.add(this.bordersGroup);

    scene.add(this.parentGroup);

    this.sharedIndexAttr = this.buildSharedTileIndexBuffer();

    const fallbackSat = new THREE.DataTexture(new Uint8Array([198, 170, 126, 255]), 1, 1, THREE.RGBAFormat);
    fallbackSat.colorSpace = THREE.SRGBColorSpace;
    fallbackSat.needsUpdate = true;
    this.satTexUniform = { value: fallbackSat };

    const fallbackNight = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    fallbackNight.colorSpace = THREE.SRGBColorSpace;
    fallbackNight.needsUpdate = true;
    this.nightTexUniform = { value: fallbackNight };

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.14,
    });
    this.terrainMat.userData.uCurvature = this.sharedCurvature;
    this.terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCurvature = this.sharedCurvature;
      shader.uniforms.uSatTex = this.satTexUniform;
      shader.uniforms.uSatReady = this.satReadyUniform;
      shader.uniforms.uNightTex = this.nightTexUniform;
      shader.uniforms.uNightReady = this.nightReadyUniform;
      shader.uniforms.uDaylight = this.terrainDaylightUniform;
      shader.uniforms.uHalfX = this.satHalfXUniform;
      shader.uniforms.uHalfZ = this.satHalfZUniform;
      shader.uniforms.uHorizonColor = this.horizonColorUniform;
      shader.vertexShader =
        `uniform float uCurvature;
        attribute float aSatMix;
        attribute vec2 aLandParams;
        varying vec3 vMeWorldPos;
        varying vec3 vMeNormal;
        varying vec3 vViewAxisX;
        varying vec3 vViewAxisZ;
        varying float vSatMix;
        varying vec2 vLandParams;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          vMeNormal = normal;
          vSatMix = aSatMix;
          vLandParams = aLandParams;
          vViewAxisX = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
          vViewAxisZ = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 meWp = modelMatrix * vec4(transformed, 1.0);
          vMeWorldPos = meWp.xyz;
          float rTerrCurve = length(meWp.xz);
          float terrExcess = max(0.0, rTerrCurve - 56000.0);
          transformed.y -= uCurvature * (terrExcess * terrExcess) * 0.0000011;`
        );

      shader.fragmentShader =
        `uniform sampler2D uSatTex;
        uniform float uSatReady;
        uniform sampler2D uNightTex;
        uniform float uNightReady;
        uniform float uDaylight;
        uniform float uHalfX;
        uniform float uHalfZ;
        uniform float uCurvature;
        uniform vec3 uHorizonColor;
        varying vec3 vMeWorldPos;
        varying vec3 vMeNormal;
        varying vec3 vViewAxisX;
        varying vec3 vViewAxisZ;
        varying float vSatMix;
        varying vec2 vLandParams;

        float meHash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        vec3 meNoiseGrad(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          vec2 du = 6.0 * f * (1.0 - f);
          float a = meHash(i);
          float b = meHash(i + vec2(1.0, 0.0));
          float c = meHash(i + vec2(0.0, 1.0));
          float d = meHash(i + vec2(1.0, 1.0));
          float k0 = a;
          float k1 = b - a;
          float k2 = c - a;
          float k3 = a - b - c + d;
          float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
          vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
          return vec3(val, grad);
        }\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float camDistT = length(cameraPosition - vMeWorldPos);
          // Preserve crisp satellite macro definition while letting high-frequency geological relief carry close views
          float satDistWeight = mix(0.46, 1.0, smoothstep(180.0, 2600.0, camDistT));
          vec2 satUv = clamp(
            vec2(
              (vMeWorldPos.x + uHalfX) / (2.0 * uHalfX),
              1.0 - (vMeWorldPos.z + uHalfZ) / (2.0 * uHalfZ)
            ),
            vec2(0.0005),
            vec2(0.9995)
          );
          if (uSatReady > 0.5 && vSatMix > 0.005) {
            vec3 satCol = texture2D(uSatTex, satUv).rgb;
            float sharpenFade = 1.0 - smoothstep(2200.0, 32000.0, camDistT);
            if (sharpenFade > 0.03) {
              vec2 ts = vec2(1.0 / 2880.0, 1.0 / 2160.0);
              vec3 sN = texture2D(uSatTex, satUv + vec2(0.0, ts.y)).rgb;
              vec3 sS = texture2D(uSatTex, satUv - vec2(0.0, ts.y)).rgb;
              vec3 sE = texture2D(uSatTex, satUv + vec2(ts.x, 0.0)).rgb;
              vec3 sW = texture2D(uSatTex, satUv - vec2(ts.x, 0.0)).rgb;
              vec3 satHighPass = satCol - (sN + sS + sE + sW) * 0.25;
              satCol = clamp(satCol + satHighPass * (0.68 * sharpenFade), 0.0, 1.0);
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, satCol, clamp(vSatMix * satDistWeight, 0.0, 1.0));
          }

          float isLandMask = step(0.01, vSatMix + vLandParams.x + vLandParams.y);
          vec2 meMicroGrad = vec2(0.0);
          if (isLandMask > 0.5) {
            // Extended-range 4-octave world-space micro-terrain (evaluated only on dry land pixels)
            float fade1 = 1.0 - smoothstep(32000.0, 96000.0, camDistT);
            float fade2 = 1.0 - smoothstep(5200.0, 22000.0, camDistT);
            float fade3 = 1.0 - smoothstep(850.0, 3600.0, camDistT);
            float fade4 = 1.0 - smoothstep(140.0, 580.0, camDistT);

            vec2 xz = vMeWorldPos.xz;
            vec3 g1 = fade1 > 0.015 ? meNoiseGrad(xz * 0.014) : vec3(0.5, 0.0, 0.0);
            vec3 g2 = fade2 > 0.015 ? meNoiseGrad(xz * 0.095 + vec2(17.3, -9.1)) : vec3(0.5, 0.0, 0.0);
            vec3 g3 = fade3 > 0.02 ? meNoiseGrad(xz * 0.72 + vec2(-31.7, 42.4)) : vec3(0.5, 0.0, 0.0);
            vec3 g4 = fade4 > 0.025 ? meNoiseGrad(xz * 4.2 + vec2(11.1, 27.9)) : vec3(0.5, 0.0, 0.0);

            float slopeAmt = clamp(1.0 - vMeNormal.y, 0.0, 1.0);
            float rockSlope = smoothstep(0.035, 0.28, slopeAmt);
            float vegAmt = clamp(vLandParams.x, 0.0, 1.0);
            float aridAmt = clamp(vLandParams.y, 0.0, 1.0);

            vec2 ripGrad = vec2(0.0);
            float ripVal = 0.5;
            float sandMask = aridAmt * (1.0 - rockSlope) * (1.0 - vegAmt * 0.85);
            if (fade3 > 0.02 && sandMask > 0.015) {
              float ripPhase = xz.x * 1.15 + xz.y * 0.65 + g1.x * 3.8 + g2.x * 1.2;
              ripVal = sin(ripPhase) * 0.5 + 0.5;
              ripGrad = cos(ripPhase) * 0.5 * vec2(1.15, 0.65);
            }

            float strata = fade2 > 0.015 ? (sin(vMeWorldPos.y * 0.52 + g2.x * 3.2 + g1.x * 4.4) * 0.5 + 0.5) : 0.5;
            float microDetail =
              (g1.x - 0.5) * 0.21 * fade1 +
              (g2.x - 0.5) * 0.29 * fade2 +
              (g3.x - 0.5) * 0.31 * fade3 +
              (g4.x - 0.5) * 0.26 * fade4;

            float surfacePattern = mix(
              (ripVal - 0.5) * 0.25 * sandMask * fade3,
              (strata - 0.5) * 0.42 * fade2,
              rockSlope
            );

            // Crisp sunlit cobbles/pebbles, rocky scree, wadi/canyon relief AO & desert scrub detail
            float pebbleSpec = fade3 > 0.02 ? smoothstep(0.66, 0.88, g3.x * 0.58 + g4.x * 0.42) * fade3 : 0.0;
            float scrubDark = fade2 > 0.015 ? smoothstep(0.56, 0.84, g2.x * 0.55 + g3.x * 0.45) * vegAmt * fade2 : 0.0;
            float ridgeAO = 1.0 - rockSlope * (0.16 + 0.16 * (1.0 - g2.x) * fade2);
            vec3 toneShift = vec3(1.0 + (microDetail + surfacePattern * 1.18)) * ridgeAO;
            diffuseColor.rgb *= toneShift;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22 + vec3(0.042), pebbleSpec * (1.0 - vegAmt) * 0.62);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.24, 0.08), scrubDark * 0.46);

            meMicroGrad =
              g1.yz * (0.014 * 24.0 * fade1) +
              g2.yz * (0.095 * 7.6 * fade2) +
              g3.yz * (0.72 * 2.1 * fade3) +
              g4.yz * (4.2 * 0.48 * fade4) +
              ripGrad * (0.48 * sandMask * fade3);
          }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 nPerturbed = normal - vViewAxisX * meMicroGrad.x - vViewAxisZ * meMicroGrad.y;
          normal = dot(nPerturbed, nPerturbed) > 0.0001 ? normalize(nPerturbed) : normal;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float nightLightsMask = (1.0 - smoothstep(0.06, 0.50, uDaylight)) * step(0.01, vSatMix + vLandParams.x + vLandParams.y);
          if (uNightReady > 0.5 && nightLightsMask > 0.005) {
            vec2 nightUv = clamp(
              vec2(
                (vMeWorldPos.x + uHalfX) / (2.0 * uHalfX),
                1.0 - (vMeWorldPos.z + uHalfZ) / (2.0 * uHalfZ)
              ),
              vec2(0.0005),
              vec2(0.9995)
            );
            vec3 nightSample = texture2D(uNightTex, nightUv).rgb;
            float nightLum = max(nightSample.r, max(nightSample.g, nightSample.b));
            // Suppress low-intensity satellite bleed halo and resolve crisp street grids + urban blocks up close
            float macroUrban = pow(smoothstep(0.11, 0.96, nightLum), 1.45);
            float closeDetailBlend = 1.0 - smoothstep(1400.0, 9500.0, camDistT);
            float microUrbanMask = 1.0;
            if (closeDetailBlend > 0.005 && macroUrban > 0.01) {
              vec2 nXz = vMeWorldPos.xz;
              float blkCluster = meNoiseGrad(nXz * 0.042 + vec2(3.1, 7.4)).x;
              float fineBlock = meNoiseGrad(nXz * 0.24 + vec2(-12.5, 5.2)).x;
              float streetA = pow(abs(sin(nXz.x * 0.22 + blkCluster * 2.1)), 12.0);
              float streetB = pow(abs(sin(nXz.y * 0.22 + fineBlock * 1.8)), 12.0);
              float streetGrid = clamp(max(streetA, streetB) * smoothstep(0.28, 0.72, blkCluster), 0.0, 1.0);
              float pinpoints = smoothstep(0.70, 0.92, fineBlock) * smoothstep(0.32, 0.78, blkCluster);
              float crispUrban = clamp(streetGrid * 0.95 + pinpoints * 1.15 + macroUrban * 0.08, 0.0, 1.35);
              microUrbanMask = mix(1.0, crispUrban, closeDetailBlend);
            }
            vec3 warmUrbanGlow = mix(vec3(1.0, 0.56, 0.18), vec3(1.0, 0.88, 0.64), smoothstep(0.28, 0.92, nightLum));
            totalEmissiveRadiance += warmUrbanGlow * (macroUrban * microUrbanMask * nightLightsMask * 1.25);
          }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          float terrainCamDist = length(cameraPosition - vMeWorldPos);
          float edgeOut = max(0.0, max(abs(vMeWorldPos.x) - uHalfX, abs(vMeWorldPos.z) - uHalfZ));
          float edgeSoft = smoothstep(240.0, 5200.0, edgeOut);
          vec3 edgeOceanTint = mix(vec3(0.015, 0.035, 0.085), vec3(0.035, 0.115, 0.24), uDaylight);
          vec3 rimTarget = mix(uHorizonColor, edgeOceanTint, uCurvature);
          float lowAltHaze = smoothstep(96000.0, 220000.0, terrainCamDist) * (1.0 - uCurvature * 0.92) * 0.45;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, rimTarget, clamp(max(edgeSoft * 0.96, lowAltHaze), 0.0, 1.0));`
        );
    };

    this.oceanMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.08,
      envMapIntensity: 0.38,
    });
    this.oceanMat.userData.uCurvature = this.sharedCurvature;
    this.oceanMat.userData.uTime = this.oceanTime;
    this.oceanMat.userData.uSunDir = this.oceanSunDir;
    this.oceanMat.userData.uDaylight = this.oceanDaylight;
    this.oceanMat.userData.uDetail = this.oceanDetail;
    this.oceanMat.userData.uHorizonColor = this.horizonColorUniform;
    this.oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCurvature = this.sharedCurvature;
      shader.uniforms.uTime = this.oceanTime;
      shader.uniforms.uSunDir = this.oceanSunDir;
      shader.uniforms.uDaylight = this.oceanDaylight;
      shader.uniforms.uDetail = this.oceanDetail;
      shader.uniforms.uHorizonColor = this.horizonColorUniform;
      shader.vertexShader =
        `uniform float uCurvature;
        attribute float aWaterDepth;
        attribute float aOceanMask;
        varying vec3 vOceanWorldPos;
        varying float vWaterDepth;
        varying float vOceanMask;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          vOceanWorldPos = position;
          vWaterDepth = aWaterDepth;
          vOceanMask = aOceanMask;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float rOceanCurve = length(transformed.xz);
          float curveExcess = max(0.0, rOceanCurve - 56000.0);
          transformed.y -= uCurvature * (curveExcess * curveExcess) * 0.0000011;`
        );

      shader.fragmentShader =
        `uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uDaylight;
        uniform float uDetail;
        uniform float uCurvature;
        uniform vec3 uHorizonColor;
        varying vec3 vOceanWorldPos;
        varying float vWaterDepth;
        varying float vOceanMask;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        vec2 wp = vOceanWorldPos.xz;
        float camDistW = length(cameraPosition - vOceanWorldPos);
        // Smoothly attenuate high-frequency waves beyond 3.5 km to eliminate continental moire rings
        float waveDistFade = 1.0 - smoothstep(3200.0, 18500.0, camDistW);
        float outerRadial = clamp((length(wp) - 88000.0) / 118000.0, 0.0, 1.0);
        float outerFade = outerRadial;
        float detailWeight = uDetail * waveDistFade * (1.0 - outerFade);

        vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
        vec3 wNorm = vec3(0.0, 1.0, 0.0);
        float waveCombo = 0.0;
        if (detailWeight > 0.015) {
          float w1 = sin(wp.x * 0.025 + uTime * 1.15 + wp.y * 0.012);
          float w2 = cos(wp.y * 0.032 - uTime * 0.95 + wp.x * 0.018);
          float w3 = sin((wp.x - wp.y) * 0.055 + uTime * 1.45);
          waveCombo = w1 * 0.45 + w2 * 0.35 + w3 * 0.2;
          wNorm = normalize(vec3(
            (cos(wp.x * 0.025 + uTime * 1.15) * 0.075 + w3 * 0.035) * detailWeight,
            1.0,
            (-sin(wp.y * 0.032 - uTime * 0.95) * 0.075 + w2 * 0.035) * detailWeight
          ));
        }

        float fresnel = pow(max(0.0001, 1.0 - max(0.0, dot(viewDirW, wNorm))), 4.2);
        vec3 reflTint = mix(vec3(0.04, 0.10, 0.22), vec3(0.18, 0.40, 0.62), uDaylight);
        float fresnelAmt = fresnel * (0.14 + 0.18 * waveDistFade) * (1.0 - outerFade * 0.85);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, reflTint, fresnelAmt);

        if (detailWeight > 0.015) {
          vec3 halfV = normalize(normalize(uSunDir) + viewDirW);
          float spec = pow(max(0.0001, dot(wNorm, halfV)), mix(64.0, 118.0, uDaylight));
          vec3 specCol = mix(vec3(0.32, 0.46, 0.72), vec3(1.0, 0.92, 0.76), uDaylight);
          gl_FragColor.rgb += specCol * spec * mix(0.16, 0.48, uDaylight) * detailWeight;

          float shoalFoam = smoothstep(3.8, 0.4, vWaterDepth) * (0.28 + 0.20 * waveCombo) * detailWeight;
          gl_FragColor.rgb += vec3(0.45, 0.72, 0.78) * shoalFoam * (0.35 + uDaylight * 0.65);
        }

        vec3 orbitalDeepOcean = mix(vec3(0.015, 0.035, 0.085), vec3(0.035, 0.11, 0.22), uDaylight);
        vec3 horizonOcean = mix(uHorizonColor, orbitalDeepOcean, uCurvature);
        float distHorizonHaze = smoothstep(96000.0, 235000.0, camDistW) * (1.0 - uCurvature * 0.88) * 0.48;
        float rimBlend = smoothstep(0.02, 0.88, outerFade) * mix(0.98, 0.92, uCurvature);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, horizonOcean, clamp(max(distHorizonHaze, rimBlend), 0.0, 1.0));`
      );
    };

    this.oceanMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.oceanMat);
    this.oceanMesh.name = 'me_ocean';
    this.oceanMesh.matrixAutoUpdate = false;
    this.oceanMesh.renderOrder = 0;
    this.parentGroup.add(this.oceanMesh);

    const makeBorderShader = (disputed: boolean) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uCurvature: this.sharedCurvature,
          uBorderHalfWidth: this.borderHalfWidthUniform,
          uBorderLift: this.borderLiftUniform,
          uDaylight: this.terrainDaylightUniform,
          uDisputed: { value: disputed ? 1.0 : 0.0 },
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec3 aBorderPerp;
          attribute float aBorderSide;
          attribute float aBorderMiter;
          attribute float aBorderDist;
          uniform float uCurvature;
          uniform float uBorderHalfWidth;
          uniform float uBorderLift;
          varying float vBorderSide;
          varying float vBorderDist;
          void main() {
            vBorderSide = aBorderSide;
            vBorderDist = aBorderDist;

            // Keep horizontal centerline locked strictly to geographic coordinates + curvature
            vec3 basePos = position;
            float rCurveBase = length(basePos.xz);
            float cExcessBase = max(0.0, rCurveBase - 56000.0);
            basePos.y -= uCurvature * (cExcessBase * cExcessBase) * 0.0000011;

            float distCam = length(cameraPosition - basePos);
            // Outer ribbon width gives ample AA margin at oblique/orbital slant distances while keeping tight-bend overlap minimal
            float halfW = clamp(max(uBorderHalfWidth, distCam * 0.0026), 3.2, 720.0);
            float lift = clamp(max(uBorderLift, distCam * 0.00095 + 2.4), 2.4, 42.0);

            // Strictly horizontal mitered offset prevents tilting one edge into terrain or flipping across bends
            vec3 p = basePos + aBorderPerp * (aBorderSide * aBorderMiter * halfW);
            p.y += lift;
            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <logdepthbuf_vertex>
            #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
              vFragDepth = max(1.0001, vFragDepth * 0.99942);
            #endif
          }
        `,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uDisputed;
          uniform float uDaylight;
          varying float vBorderSide;
          varying float vBorderDist;
          void main() {
            float dashMask = 1.0;
            if (uDisputed > 0.5) {
              float dashUnit = vBorderDist / 1850.0;
              float dashPhase = fract(dashUnit);
              float dashFw = clamp(fwidth(dashUnit), 0.01, 0.16);
              float onEdge = smoothstep(0.0, dashFw, dashPhase);
              float offEdge = 1.0 - smoothstep(0.54 - dashFw, 0.54 + dashFw, dashPhase);
              dashMask = min(onEdge, offEdge);
            }

            float edge = abs(vBorderSide);
            float fw = clamp(fwidth(edge), 0.005, 0.45);

            // Enforce minimum ~1.4px continuous AA hairline via fwidth so distant/tilted lines never break into dots
            float coreEdge = clamp(max(0.15, fw * 0.72), 0.15, 0.58);
            float aaHalf = clamp(fw * 0.62, 0.04, 0.34);
            float coreMask = 1.0 - smoothstep(max(0.0, coreEdge - aaHalf), min(0.98, coreEdge + aaHalf), edge);

            float dayCalm = mix(0.66, 1.0, uDaylight);
            vec3 coreCol = uDisputed > 0.5 ? vec3(0.80, 0.86, 0.94) : vec3(0.78, 0.62, 0.19);
            coreCol *= dayCalm;

            float finalAlpha = coreMask * (uDisputed > 0.5 ? 0.74 : 0.82) * dashMask;
            if (finalAlpha < 0.004) discard;

            gl_FragColor = vec4(coreCol, finalAlpha);
            #include <logdepthbuf_fragment>
          }
        `,
      });

    this.intlBorderMat = makeBorderShader(false);
    this.disputedBorderMat = makeBorderShader(true);
  }

  public setVisible(visible: boolean): void {
    this.parentGroup.visible = visible;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public isLoading(): boolean {
    return this.loadingNow || !this.ready;
  }

  public forceRefreshAtCamera(camera: THREE.Camera): void {
    this.dirtyRegionalCheck = true;
    this.initialLodBuilt = false;
    this.lastLodCamX = Infinity;
    this.lastLodCamY = Infinity;
    this.lastLodCamZ = Infinity;
    this.lastReqCamTx = -999;
    this.lastReqCamTy = -999;
    if (this.ready && middleEastDemStore.isOverviewReady()) {
      this.syncLodTiles(camera.position.x, camera.position.y, camera.position.z, true);
    }
  }

  public setShowCountryBorders(show: boolean): void {
    this.showBorders = show;
    this.bordersGroup.visible = show;
    if (show && !this.bordersLoaded && !this.bordersLoading) {
      void this.loadBordersOverlay();
    } else if (show && this.bordersLoaded && this.regionalTilesTickCount !== this.lastBorderRegionalCount) {
      this.refreshBorderElevations();
    }
    if (!show) {
      this.cachedLabels = [];
    }
    this.lastLabelBordersState = !show; // force re-evaluate on next update
  }

  public getShowCountryBorders(): boolean {
    return this.showBorders;
  }

  public async ensureInitialized(
    camera: THREE.Camera,
    onProgress?: (fraction: number) => void
  ): Promise<void> {
    if (this.ready) {
      onProgress?.(1);
      this.forceRefreshAtCamera(camera);
      return;
    }
    if (this.initPromise) {
      await this.initPromise;
      onProgress?.(1);
      return;
    }

    this.loadingNow = true;
    middleEastDemStore.clearFailedTiles();
    this.initPromise = (async () => {
      try {
        middleEastDemStore.setCallbacks(null, () => {
          this.dirtyRegionalCheck = true;
          this.regionalTilesTickCount += 1;
          this.tileLoadedListeners.forEach((cb) => cb());
        });

        let completedAssets = 0;
        const totalAssets = 3;
        const markAssetDone = () => {
          completedAssets += 1;
          onProgress?.(Math.min(0.85, (completedAssets / totalAssets) * 0.85));
        };

        const loadTexWithRetry = async (url: string): Promise<THREE.Texture | null> => {
          for (let attempt = 0; attempt < 3; attempt++) {
            if (this.disposed) return null;
            const tex = await new Promise<THREE.Texture | null>((resolve) => {
              const loader = new THREE.TextureLoader();
              loader.load(
                url,
                (loaded) => {
                  loaded.colorSpace = THREE.SRGBColorSpace;
                  loaded.minFilter = THREE.LinearMipmapLinearFilter;
                  loaded.magFilter = THREE.LinearFilter;
                  loaded.wrapS = THREE.ClampToEdgeWrapping;
                  loaded.wrapT = THREE.ClampToEdgeWrapping;
                  loaded.anisotropy = this.maxAnisotropy;
                  loaded.needsUpdate = true;
                  resolve(loaded);
                },
                undefined,
                () => resolve(null)
              );
            });
            if (tex) return tex;
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
            }
          }
          return null;
        };

        const satPromise = loadTexWithRetry('/assets/me/me_sat.jpg').then((satTex) => {
          if (this.disposed) {
            satTex?.dispose();
            return;
          }
          if (satTex) {
            this.satTexUniform.value.dispose();
            this.satTexUniform.value = satTex;
            this.satReadyUniform.value = 1.0;
          }
          markAssetDone();
        });

        const nightPromise = loadTexWithRetry('/assets/me/me_night.jpg').then((nightTex) => {
          if (this.disposed) {
            nightTex?.dispose();
            return;
          }
          if (nightTex) {
            this.nightTexUniform.value.dispose();
            this.nightTexUniform.value = nightTex;
            this.nightReadyUniform.value = 1.0;
          }
          markAssetDone();
        });

        const overviewPromise = middleEastDemStore.loadOverview().then((ok) => {
          markAssetDone();
          return ok;
        });

        const [overviewOk] = await Promise.all([overviewPromise, satPromise, nightPromise]);
        if (this.disposed) {
          return;
        }
        if (!overviewOk) {
          // Allow future calls to retry instead of permanently locking on a failed promise
          this.initPromise = null;
          return;
        }

        this.buildBathymetryOcean();
        this.buildStrategicHubMarkers();
        this.syncLodTiles(camera.position.x, camera.position.y, camera.position.z, true);
        if (this.showBorders && !this.bordersLoaded && !this.bordersLoading) {
          await this.loadBordersOverlay();
        }
        this.ready = true;
        onProgress?.(1);
      } finally {
        this.loadingNow = false;
        if (!this.ready) {
          this.initPromise = null;
        }
      }
    })();

    return this.initPromise;
  }

  public async preloadRegionalAreaAndSettle(
    focalPoint: { x: number; z: number },
    secondaryPoints: readonly { x: number; z: number }[],
    camera: THREE.Camera,
    onTileProgress?: (loaded: number, total: number) => void,
    timeoutMs = 4500
  ): Promise<void> {
    if (this.disposed || !middleEastDemStore.isOverviewReady()) return;

    const coords = computeUniqueRegionalTileCoords(focalPoint, secondaryPoints, 1, 18);
    const total = coords.length;
    if (total === 0) {
      onTileProgress?.(0, 0);
      return;
    }

    const countSettled = () => {
      let done = 0;
      for (let i = 0; i < coords.length; i++) {
        const c = coords[i];
        if (
          middleEastDemStore.hasRegionalTile(c.tx, c.ty) ||
          middleEastDemStore.hasRegionalTileFailed(c.tx, c.ty)
        ) {
          done += 1;
        }
      }
      return done;
    };

    for (const c of coords) {
      middleEastDemStore.requestTile(c.tx, c.ty);
    }

    const initialDone = countSettled();
    onTileProgress?.(initialDone, total);

    if (initialDone < total) {
      await new Promise<void>((resolve) => {
        let finished = false;
        const cleanup = () => {
          this.tileLoadedListeners.delete(check);
          clearInterval(pollTimer);
          clearTimeout(timeoutTimer);
        };
        const finish = () => {
          if (finished) return;
          finished = true;
          cleanup();
          resolve();
        };
        const check = () => {
          if (this.disposed) {
            finish();
            return;
          }
          const done = countSettled();
          onTileProgress?.(done, total);
          if (done >= total) {
            finish();
          }
        };
        this.tileLoadedListeners.add(check);
        const pollTimer = window.setInterval(check, 90);
        const timeoutTimer = window.setTimeout(finish, timeoutMs);
      });
    }

    if (this.disposed) return;

    if (this.showBorders && !this.bordersLoaded && !this.bordersLoading) {
      await this.loadBordersOverlay();
    }

    // Upgrade any cached level >= 3 tiles cleanly with the newly streamed high-res regional DEM
    this.tileCache.forEach((entry, key) => {
      if (!entry.fromRegional && entry.level >= 3) {
        entry.geometry.dispose();
        this.tileCache.delete(key);
      }
    });

    this.dirtyRegionalCheck = true;
    this.forceRefreshAtCamera(camera);
    this.refreshHubElevations();
    if (this.showBorders && this.bordersLoaded) {
      this.refreshBorderElevations();
    }
  }

  private buildSharedTileIndexBuffer(): THREE.BufferAttribute {
    const indices: number[] = [];
    const stride = GRID_SIDE;
    // Main surface triangles
    for (let z = 0; z < TILE_SEGS; z++) {
      for (let x = 0; x < TILE_SEGS; x++) {
        const a = z * stride + x;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // 4 vertical edge skirts prevent any visible LOD T-junction seam between neighbor tiles
    const topSkirtStart = MAIN_VERTS;
    const bottomSkirtStart = MAIN_VERTS + GRID_SIDE;
    const leftSkirtStart = MAIN_VERTS + GRID_SIDE * 2;
    const rightSkirtStart = MAIN_VERTS + GRID_SIDE * 3;

    for (let i = 0; i < TILE_SEGS; i++) {
      // Top edge (z = 0, x = i..i+1) facing outward -Z
      const t0 = i;
      const t1 = i + 1;
      const ts0 = topSkirtStart + i;
      const ts1 = topSkirtStart + i + 1;
      indices.push(t0, t1, ts0, t1, ts1, ts0);

      // Bottom edge (z = TILE_SEGS, x = i..i+1) facing outward +Z
      const b0 = TILE_SEGS * stride + i;
      const b1 = b0 + 1;
      const bs0 = bottomSkirtStart + i;
      const bs1 = bottomSkirtStart + i + 1;
      indices.push(b0, bs0, b1, b1, bs0, bs1);

      // Left edge (x = 0, z = i..i+1) facing outward -X
      const l0 = i * stride;
      const l1 = (i + 1) * stride;
      const ls0 = leftSkirtStart + i;
      const ls1 = leftSkirtStart + i + 1;
      indices.push(l0, ls0, l1, l1, ls0, ls1);

      // Right edge (x = TILE_SEGS, z = i..i+1) facing outward +X
      const r0 = i * stride + TILE_SEGS;
      const r1 = (i + 1) * stride + TILE_SEGS;
      const rs0 = rightSkirtStart + i;
      const rs1 = rightSkirtStart + i + 1;
      indices.push(r0, r1, rs0, r1, rs1, rs0);
    }

    return new THREE.BufferAttribute(new Uint16Array(indices), 1);
  }

  private sampleTerrainColor(
    wx: number,
    wz: number,
    elevMeters: number,
    isOcean: boolean,
    isLake: boolean,
    riverIntensity: number,
    riparianGreen: number,
    vegetation: number,
    aridity: number,
    slope: number,
    nearbyZones: readonly (typeof ME_DEFENDED_ZONES)[number][],
    out: THREE.Color
  ): number {
    if (isOcean) {
      // Transition shallow shoreline seabed through warm wet beach sand so land-to-sea triangles never bleed dark navy onto beaches
      const depthMeters = Math.max(0, -elevMeters);
      if (depthMeters < 45) {
        const shallowT = depthMeters / 45;
        out.copy(_cDuneLight).lerp(_cShelf, shallowT);
      } else {
        const deepT = Math.min(1, (depthMeters - 45) / 1155);
        out.copy(_cShelf).lerp(_cAbyss, deepT);
      }
      return 0.0;
    }

    if (isLake) {
      if (elevMeters < -150) {
        out.copy(_cDeadSea);
      } else {
        out.copy(_cLake);
      }
      return 0.0;
    }

    // Smooth continuous natural-earth fallback colors (zero rectangular boxes or discrete biome jumps)
    const warp =
      0.5 +
      0.28 * Math.sin(wx * 0.00055 + wz * 0.00043) +
      0.22 * Math.cos(wx * 0.0012 - wz * 0.00095);
    const fineRipple =
      0.5 +
      0.32 * Math.sin(wx * 0.0065 + wz * 0.0048 + warp * 3.1) +
      0.18 * Math.cos(wx * 0.013 - wz * 0.009);

    const vegT = Math.max(0, Math.min(1, vegetation / 15));
    const aridT = Math.max(0, Math.min(1, aridity / 15));
    const altT = Math.min(1, Math.max(0, (elevMeters - 300) / 1850));

    // Continuous soil continuum: limestone plateau -> desert gravel -> Sahara gold -> deep dune ochre
    out.copy(_cPlateau).lerp(_cGravel, aridT * 0.62);
    if (aridT > 0.45) {
      const sandT = (aridT - 0.45) / 0.55;
      out.lerp(_cSaharaGold, sandT * (0.55 + 0.16 * warp));
      if (aridT > 0.72) {
        const duneT = (aridT - 0.72) / 0.28;
        out.lerp(_cDuneDeep, duneT * (0.45 + 0.18 * fineRipple));
      }
    }
    // Smooth mountain stone warmth/slate blend
    out.lerp(_cMtnWarm, altT * (1 - vegT * 0.5) * 0.45);

    // Smooth vegetation continuum: steppe -> Mediterranean scrub -> woodland -> alluvial green
    if (vegT > 0.08) {
      const sT = Math.min(1, vegT / 0.35);
      out.lerp(_cSteppe, sT * 0.55);
    }
    if (vegT > 0.28) {
      const mT = Math.min(1, (vegT - 0.28) / 0.36);
      out.lerp(_cMed, mT * 0.78);
    }
    if (vegT > 0.58) {
      const fT = Math.min(1, (vegT - 0.58) / 0.42);
      out.lerp(_cForest, fT * 0.74);
    }

    let satMix = 0.94;

    // Elevation & rocky ridge shading for crisp 3D relief readability
    if (elevMeters > 1050) {
      const mtnT = Math.min(1, (elevMeters - 1050) / 1550);
      out.lerp(_cMtnSlate, mtnT * 0.52);
      satMix *= 1 - mtnT * 0.38;
    }
    if (slope > 0.045) {
      const cliffT = Math.min(1, (slope - 0.045) / 0.24);
      out.lerp(_cCliff, cliffT * 0.68);
      satMix *= 1 - cliffT * 0.55;
    }
    if (elevMeters > 2650) {
      const snowT = Math.min(1, Math.max(0, (elevMeters - 2650) / 1150)) * Math.max(0.28, 1 - slope * 1.3);
      out.lerp(_cSnow, snowT * 0.92);
      satMix *= 1 - snowT * 0.9;
    }

    // Dead Sea & salt-basin mineral rim
    if (elevMeters < -40) {
      const basinT = Math.min(1, (-elevMeters - 40) / 280);
      out.lerp(_cSaltRim, basinT * 0.45);
      satMix *= 1 - basinT * 0.4;
    }

    // Riparian green & Nile/Tigris/Euphrates river channels
    if (riparianGreen > 0.2) {
      const ripT = Math.min(0.75, riparianGreen * 0.11);
      out.lerp(_cAlluvial, ripT);
    }
    if (riverIntensity > 0.4) {
      const rivT = Math.min(0.90, (riverIntensity - 0.4) * 0.25);
      out.lerp(_cRiver, rivT);
      satMix *= 1 - rivT * 0.85;
    }

    // Subtle strategic concrete pad blend near active hubs overlapping this tile
    for (let i = 0; i < nearbyZones.length; i++) {
      const z = nearbyZones[i];
      const padLimit = z.radius * 0.42;
      const d = Math.hypot(wx - z.x, wz - z.z);
      if (d < padLimit) {
        const t = 1 - d / padLimit;
        out.lerp(_cPad, t * 0.48);
        satMix *= 1 - t * 0.55;
        break;
      }
    }

    return Math.max(0, Math.min(1, satMix));
  }

  private buildTileGeometry(
    key: string,
    level: number,
    cx: number,
    cz: number,
    halfSize: number
  ): CachedTileGeo {
    const posArr = new Float32Array(TOTAL_VERTS * 3);
    const normArr = new Float32Array(TOTAL_VERTS * 3);
    const colArr = new Float32Array(TOTAL_VERTS * 3);
    const satMixArr = new Float32Array(TOTAL_VERTS);
    const landParamsArr = new Float32Array(TOTAL_VERTS * 2);

    const tileSize = halfSize * 2;
    const step = tileSize / TILE_SEGS;
    const normSpan = 2 * step;
    const skirtDrop = Math.min(420, Math.max(16, halfSize * 0.036));
    let minY = Infinity;
    let maxY = -Infinity;

    // Track whether regional high-res tile covered this area
    const centerLL = worldToLatLon(cx, cz);
    const uLon = Math.max(0, Math.min(1, (centerLL.lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
    const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - centerLL.lat) / (ME_LAT_MAX - ME_LAT_MIN)));
    const tx = Math.min(ME_TILES_X - 1, Math.floor((uLon * (ME_FULL_W - 1)) / (ME_TILE_RES - 1)));
    const ty = Math.min(ME_TILES_Y - 1, Math.floor((uLat * (ME_FULL_H - 1)) / (ME_TILE_RES - 1)));
    const fromRegional = middleEastDemStore.hasRegionalTile(tx, ty);

    const sampleFeatheredHeight = (wx: number, wz: number): number => {
      const edgeDist = Math.max(0, Math.abs(wx) - ME_HALF_X, Math.abs(wz) - ME_HALF_Z);
      const sx = Math.max(-ME_HALF_X, Math.min(ME_HALF_X, wx));
      const sz = Math.max(-ME_HALF_Z, Math.min(ME_HALF_Z, wz));
      const baseY = middleEastDemStore.getTerrainHeight(sx, sz);
      if (edgeDist <= 0) return baseY;
      const ft = Math.min(1, edgeDist / 5600);
      const smoothFt = ft * ft * (3 - 2 * ft);
      return baseY * (1 - smoothFt) - 36 * smoothFt;
    };

    // Pass 1: Sample interior GRID_SIDE x GRID_SIDE grid once + populate shared height cache
    for (let gz = 0; gz < GRID_SIDE; gz++) {
      const lz = -halfSize + gz * step;
      const wz = cz + lz;
      const zOut = Math.abs(wz) > ME_HALF_Z;
      const sampleZ = Math.max(-ME_HALF_Z, Math.min(ME_HALF_Z, wz));
      const cacheRow = (gz + 1) * _tileCacheSide;

      for (let gx = 0; gx < GRID_SIDE; gx++) {
        const lx = -halfSize + gx * step;
        const wx = cx + lx;
        const xOut = Math.abs(wx) > ME_HALF_X;
        const sampleX = Math.max(-ME_HALF_X, Math.min(ME_HALF_X, wx));

        const s = middleEastDemStore.sampleAtWorldInto(sampleX, sampleZ, true, _scratchDemSample);
        const edgeDist = Math.max(0, Math.abs(wx) - ME_HALF_X, Math.abs(wz) - ME_HALF_Z);
        const outOfBounds = xOut || zOut;
        let y: number;
        if (edgeDist > 0) {
          const ft = Math.min(1, edgeDist / 5600);
          const smoothFt = ft * ft * (3 - 2 * ft);
          y = s.simY * (1 - smoothFt) - 36 * smoothFt;
        } else {
          y = s.isOcean ? Math.min(-1.6, s.simY) : s.simY;
        }
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        _tileHeightCache[cacheRow + gx + 1] = y;

        const vi = gz * GRID_SIDE + gx;
        const i3 = vi * 3;
        posArr[i3] = lx;
        posArr[i3 + 1] = y;
        posArr[i3 + 2] = lz;

        _tileSampleBuf.elevMeters[vi] = edgeDist > 1200 ? -400 : s.elevMeters;
        _tileSampleBuf.vegetation[vi] = s.vegetation;
        _tileSampleBuf.aridity[vi] = s.aridity;
        _tileSampleBuf.riverIntensity[vi] = s.riverIntensity;
        _tileSampleBuf.riparianGreen[vi] = s.riparianGreen;
        _tileSampleBuf.flags[vi] =
          (s.isOcean || edgeDist > 1200 ? 1 : 0) |
          (s.isLake ? 2 : 0) |
          (outOfBounds ? 4 : 0);
      }
    }

    // Populate 1-ring exterior halo around tile perimeter for seam-free finite-difference normals
    for (let gz = 0; gz < GRID_SIDE; gz++) {
      const wz = cz - halfSize + gz * step;
      const row = (gz + 1) * _tileCacheSide;
      const wxL = cx - halfSize - step;
      const wxR = cx + halfSize + step;
      _tileHeightCache[row] = sampleFeatheredHeight(wxL, wz);
      _tileHeightCache[row + GRID_SIDE + 1] = sampleFeatheredHeight(wxR, wz);
    }
    for (let gx = 0; gx < GRID_SIDE; gx++) {
      const wx = cx - halfSize + gx * step;
      const wzD = cz - halfSize - step;
      const wzU = cz + halfSize + step;
      _tileHeightCache[gx + 1] = sampleFeatheredHeight(wx, wzD);
      _tileHeightCache[(GRID_SIDE + 1) * _tileCacheSide + gx + 1] = sampleFeatheredHeight(wx, wzU);
    }

    // Pre-filter strategic hubs overlapping this tile bounding box to avoid O(39 * 2809) distance checks
    _activeZoneScratch.length = 0;
    for (let i = 0; i < ME_DEFENDED_ZONES.length; i++) {
      const z = ME_DEFENDED_ZONES[i];
      const padLimit = z.radius * 0.42;
      if (
        z.x + padLimit >= cx - halfSize &&
        z.x - padLimit <= cx + halfSize &&
        z.z + padLimit >= cz - halfSize &&
        z.z - padLimit <= cz + halfSize
      ) {
        _activeZoneScratch.push(z);
      }
    }

    // Pass 2: Compute continuous normals & PBR vertex attributes from cached height grid (4.6x fewer DEM calls)
    for (let gz = 0; gz < GRID_SIDE; gz++) {
      const wz = cz - halfSize + gz * step;
      const sampleZ = Math.max(-ME_HALF_Z, Math.min(ME_HALF_Z, wz));
      const cacheRow = (gz + 1) * _tileCacheSide;

      for (let gx = 0; gx < GRID_SIDE; gx++) {
        const wx = cx - halfSize + gx * step;
        const sampleX = Math.max(-ME_HALF_X, Math.min(ME_HALF_X, wx));
        const cxIdx = cacheRow + gx + 1;

        const hL = _tileHeightCache[cxIdx - 1];
        const hR = _tileHeightCache[cxIdx + 1];
        const hD = _tileHeightCache[cxIdx - _tileCacheSide];
        const hU = _tileHeightCache[cxIdx + _tileCacheSide];
        const nx = hL - hR;
        const ny = normSpan;
        const nz = hD - hU;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const nny = ny / nLen;
        const slope = Math.max(0, 1 - nny);

        const vi = gz * GRID_SIDE + gx;
        const i3 = vi * 3;
        const f = _tileSampleBuf.flags[vi];
        const isOceanOrOut = (f & 1) !== 0;
        const isLake = (f & 2) !== 0;
        const outOfBounds = (f & 4) !== 0;
        const veg = _tileSampleBuf.vegetation[vi];
        const arid = _tileSampleBuf.aridity[vi];

        const satMix = this.sampleTerrainColor(
          sampleX,
          sampleZ,
          _tileSampleBuf.elevMeters[vi],
          isOceanOrOut,
          isLake,
          _tileSampleBuf.riverIntensity[vi],
          _tileSampleBuf.riparianGreen[vi],
          veg,
          arid,
          slope,
          _activeZoneScratch,
          _tmpCol
        );

        normArr[i3] = nx / nLen;
        normArr[i3 + 1] = nny;
        normArr[i3 + 2] = nz / nLen;

        colArr[i3] = _tmpCol.r;
        colArr[i3 + 1] = _tmpCol.g;
        colArr[i3 + 2] = _tmpCol.b;
        satMixArr[vi] = satMix;
        const isDry = !isOceanOrOut && !isLake && !outOfBounds;
        landParamsArr[vi * 2] = isDry ? Math.max(0, Math.min(1, veg / 15)) : 0;
        landParamsArr[vi * 2 + 1] = isDry ? Math.max(0, Math.min(1, arid / 15)) : 0;
      }
    }

    // Populate 4 vertical edge skirts copying border normal, color & satMix
    const copySkirtVert = (srcIdx: number, dstIdx: number) => {
      const s3 = srcIdx * 3;
      const d3 = dstIdx * 3;
      posArr[d3] = posArr[s3];
      posArr[d3 + 1] = posArr[s3 + 1] - skirtDrop;
      posArr[d3 + 2] = posArr[s3 + 2];
      normArr[d3] = normArr[s3];
      normArr[d3 + 1] = normArr[s3 + 1];
      normArr[d3 + 2] = normArr[s3 + 2];
      colArr[d3] = colArr[s3];
      colArr[d3 + 1] = colArr[s3 + 1];
      colArr[d3 + 2] = colArr[s3 + 2];
      satMixArr[dstIdx] = satMixArr[srcIdx];
      landParamsArr[dstIdx * 2] = landParamsArr[srcIdx * 2];
      landParamsArr[dstIdx * 2 + 1] = landParamsArr[srcIdx * 2 + 1];
    };

    const topSkirtStart = MAIN_VERTS;
    const bottomSkirtStart = MAIN_VERTS + GRID_SIDE;
    const leftSkirtStart = MAIN_VERTS + GRID_SIDE * 2;
    const rightSkirtStart = MAIN_VERTS + GRID_SIDE * 3;

    for (let i = 0; i < GRID_SIDE; i++) {
      copySkirtVert(i, topSkirtStart + i);
      copySkirtVert(TILE_SEGS * GRID_SIDE + i, bottomSkirtStart + i);
      copySkirtVert(i * GRID_SIDE, leftSkirtStart + i);
      copySkirtVert(i * GRID_SIDE + TILE_SEGS, rightSkirtStart + i);
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(this.sharedIndexAttr);
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    geo.setAttribute('aSatMix', new THREE.BufferAttribute(satMixArr, 1));
    geo.setAttribute('aLandParams', new THREE.BufferAttribute(landParamsArr, 2));

    const midY = (minY + maxY) * 0.5;
    const boundsRadius = Math.hypot(halfSize, halfSize, (maxY - minY) * 0.5 + skirtDrop);
    const boundsSphere = new THREE.Sphere(new THREE.Vector3(cx, midY, cz), boundsRadius);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, midY, 0), boundsRadius);

    return {
      key,
      level,
      cx,
      cz,
      halfSize,
      geometry: geo,
      fromRegional,
      boundsSphere,
    };
  }

  private putTileCache(entry: CachedTileGeo): void {
    const existing = this.tileCache.get(entry.key);
    if (existing) {
      existing.geometry.dispose();
      this.tileCache.delete(entry.key);
    } else if (this.tileCache.size >= MAX_GEO_CACHE) {
      let evictKey: string | undefined;
      for (const [k, v] of this.tileCache) {
        if (v.level > 2) {
          evictKey = k;
          break;
        }
      }
      if (evictKey === undefined) {
        evictKey = this.tileCache.keys().next().value;
      }
      if (evictKey !== undefined) {
        const oldEntry = this.tileCache.get(evictKey);
        oldEntry?.geometry.dispose();
        this.tileCache.delete(evictKey);
      }
    }
    this.tileCache.set(entry.key, entry);
  }

  private touchTileCache(key: string): CachedTileGeo | undefined {
    const entry = this.tileCache.get(key);
    if (!entry) return undefined;
    this.tileCache.delete(key);
    this.tileCache.set(key, entry);
    return entry;
  }

  /**
   * Parent-held quadtree traversal:
   * Never splits a node unless all 4 children are built in cache, guaranteeing 0% LOD holes during rapid camera flight.
   */
  private syncLodTiles(camX: number, camY: number, camZ: number, immediate: boolean): void {
    if (!middleEastDemStore.isOverviewReady()) return;

    // Skip quadtree traversal and mesh re-pooling when camera is idle and no pending builds or upgrades remain
    const camMovedDist = Math.hypot(
      camX - this.lastLodCamX,
      camY - this.lastLodCamY,
      camZ - this.lastLodCamZ
    );
    if (
      !immediate &&
      this.initialLodBuilt &&
      !this.dirtyRegionalCheck &&
      this.pendingJobs.size === 0 &&
      camMovedDist < 42
    ) {
      return;
    }

    // Request regional DEM chunks only when camera crosses into a new DEM chunk cell
    const clampedX = Math.max(-ME_HALF_X + 100, Math.min(ME_HALF_X - 100, camX));
    const clampedZ = Math.max(-ME_HALF_Z + 100, Math.min(ME_HALF_Z - 100, camZ));
    const camLL = worldToLatLon(clampedX, clampedZ);
    const uLon = Math.max(0, Math.min(1, (camLL.lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
    const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - camLL.lat) / (ME_LAT_MAX - ME_LAT_MIN)));
    const camTx = Math.min(ME_TILES_X - 1, Math.floor((uLon * (ME_FULL_W - 1)) / (ME_TILE_RES - 1)));
    const camTy = Math.min(ME_TILES_Y - 1, Math.floor((uLat * (ME_FULL_H - 1)) / (ME_TILE_RES - 1)));
    if (camTx !== this.lastReqCamTx || camTy !== this.lastReqCamTy) {
      this.lastReqCamTx = camTx;
      this.lastReqCamTy = camTy;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          middleEastDemStore.requestTile(camTx + dx, camTy + dy);
        }
      }
    }

    const camAlt = Math.max(120, camY);
    const splitFactor = 1.68;
    this.pendingJobs.clear();
    const chosenTiles = this.chosenTilesScratch;
    chosenTiles.length = 0;

    const visit = (level: number, cx: number, cz: number, halfSize: number, path: string): void => {
      if (
        cx + halfSize < -ME_HALF_X ||
        cx - halfSize > ME_HALF_X ||
        cz + halfSize < -ME_HALF_Z ||
        cz - halfSize > ME_HALF_Z
      ) {
        return;
      }

      const dx = Math.max(0, Math.abs(camX - cx) - halfSize);
      const dz = Math.max(0, Math.abs(camZ - cz) - halfSize);
      const dist = Math.hypot(dx, camAlt * 0.72, dz);
      const nodeSize = halfSize * 2;
      const key = `${level}:${path}`;

      let cached = this.touchTileCache(key);
      if (!cached && immediate) {
        cached = this.buildTileGeometry(key, level, cx, cz, halfSize);
        this.putTileCache(cached);
      }

      const wantsSplit = level < ME_MAX_LOD_DEPTH && dist < nodeSize * splitFactor;
      if (wantsSplit) {
        const childHalf = halfSize * 0.5;
        let allChildrenReady = true;
        for (let q = 0; q < 4; q++) {
          const ccx = (q & 1) === 0 ? cx - childHalf : cx + childHalf;
          const ccz = q < 2 ? cz - childHalf : cz + childHalf;
          if (
            ccx + childHalf < -ME_HALF_X ||
            ccx - childHalf > ME_HALF_X ||
            ccz + childHalf < -ME_HALF_Z ||
            ccz - childHalf > ME_HALF_Z
          ) {
            continue;
          }
          const cPath = path + String(q);
          const cKey = `${level + 1}:${cPath}`;
          if (!this.tileCache.has(cKey)) {
            if (immediate) {
              const built = this.buildTileGeometry(cKey, level + 1, ccx, ccz, childHalf);
              this.putTileCache(built);
            } else {
              allChildrenReady = false;
              const cdx = Math.max(0, Math.abs(camX - ccx) - childHalf);
              const cdz = Math.max(0, Math.abs(camZ - ccz) - childHalf);
              const cDist = Math.hypot(cdx, camAlt * 0.72, cdz);
              this.pendingJobs.set(cKey, {
                key: cKey,
                level: level + 1,
                cx: ccx,
                cz: ccz,
                halfSize: childHalf,
                dist: cDist,
              });
            }
          }
        }

        if (allChildrenReady) {
          for (let q = 0; q < 4; q++) {
            const ccx = (q & 1) === 0 ? cx - childHalf : cx + childHalf;
            const ccz = q < 2 ? cz - childHalf : cz + childHalf;
            if (
              ccx + childHalf < -ME_HALF_X ||
              ccx - childHalf > ME_HALF_X ||
              ccz + childHalf < -ME_HALF_Z ||
              ccz - childHalf > ME_HALF_Z
            ) {
              continue;
            }
            visit(level + 1, ccx, ccz, childHalf, path + String(q));
          }
          return;
        }
      }

      if (cached) {
        chosenTiles.push(cached);
        // Upgrade overview-only tiles once their regional DEM tile arrives in cache
        if (this.dirtyRegionalCheck && !cached.fromRegional && level >= 3) {
          const ll = worldToLatLon(cx, cz);
          const luLon = Math.max(0, Math.min(1, (ll.lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
          const luLat = Math.max(0, Math.min(1, (ME_LAT_MAX - ll.lat) / (ME_LAT_MAX - ME_LAT_MIN)));
          const ltx = Math.min(ME_TILES_X - 1, Math.floor((luLon * (ME_FULL_W - 1)) / (ME_TILE_RES - 1)));
          const lty = Math.min(ME_TILES_Y - 1, Math.floor((luLat * (ME_FULL_H - 1)) / (ME_TILE_RES - 1)));
          if (middleEastDemStore.hasRegionalTile(ltx, lty)) {
            this.pendingJobs.set(key, { key, level, cx, cz, halfSize, dist });
          }
        }
      } else {
        this.pendingJobs.set(key, { key, level, cx, cz, halfSize, dist });
      }
    };

    visit(0, 0, 0, ME_QUAD_HALF, 'r');
    this.dirtyRegionalCheck = false;
    this.lastLodCamX = camX;
    this.lastLodCamY = camY;
    this.lastLodCamZ = camZ;

    // Tight frame-time-budgeted tile geometry builds (prevents frame drops during rapid camera pans)
    if (!immediate && this.pendingJobs.size > 0) {
      const jobs = this.jobsScratch;
      jobs.length = 0;
      this.pendingJobs.forEach((j) => jobs.push(j));
      jobs.sort((a, b) => a.dist - b.dist);
      const maxBuilds = this.initialLodBuilt ? 4 : MAX_BUILDS_PER_FRAME;
      const count = Math.min(maxBuilds, jobs.length);
      const tBuildStart = performance.now();
      for (let i = 0; i < count; i++) {
        if (i > 0 && performance.now() - tBuildStart > 3.2) break;
        const j = jobs[i];
        const built = this.buildTileGeometry(j.key, j.level, j.cx, j.cz, j.halfSize);
        this.putTileCache(built);
      }
    } else if (this.pendingJobs.size === 0) {
      this.initialLodBuilt = true;
    }

    // Bind chosen tiles to pooled meshes cleanly
    while (this.activeMeshes.length > 0) {
      const m = this.activeMeshes.pop()!;
      m.visible = false;
      this.meshPool.push(m);
    }

    for (const tile of chosenTiles) {
      let mesh = this.meshPool.pop();
      if (!mesh) {
        mesh = new THREE.Mesh(tile.geometry, this.terrainMat);
        // Directional shadow frustum (~1.2km) is disabled on 88km continental terrain to eliminate moving shadow-box artifacts
        mesh.receiveShadow = false;
        mesh.matrixAutoUpdate = false;
        this.terrainGroup.add(mesh);
      } else {
        mesh.geometry = tile.geometry;
      }
      mesh.position.set(tile.cx, 0, tile.cz);
      mesh.updateMatrix();
      mesh.visible = true;
      this.activeMeshes.push(mesh);
    }
  }

  private buildBathymetryOcean(): void {
    const segsX = 320;
    const segsZ = 260;
    const oceanExtentX = ME_HALF_X + 42000;
    const oceanExtentZ = ME_HALF_Z + 42000;
    const outerRings = 14;
    const outerRadius = 245000;

    // Non-linear grid: dense inside Middle East bounding box (0.82), smooth outer shelf
    const mapCoord = (u: number, innerHalf: number, outerHalf: number): number => {
      if (Math.abs(u) <= 0.82) {
        return (u / 0.82) * innerHalf;
      }
      const sign = Math.sign(u);
      const t = (Math.abs(u) - 0.82) / 0.18;
      return sign * (innerHalf + t * t * (outerHalf - innerHalf));
    };

    const cols = segsX + 1;
    const rows = segsZ + 1;
    const gridVertCount = cols * rows;
    const perimCount = (segsX + segsZ) * 2;
    const ringStride = perimCount + 1;
    const vCount = gridVertCount + outerRings * ringStride;

    const pos = new Float32Array(vCount * 3);
    const norm = new Float32Array(vCount * 3);
    const col = new Float32Array(vCount * 3);
    const depthArr = new Float32Array(vCount);
    const maskArr = new Float32Array(vCount);

    const cDeep = new THREE.Color('#06244b');
    const cMid = new THREE.Color('#0c4874');
    const cShallow = new THREE.Color('#1d8da3');
    const cSurf = new THREE.Color('#5ec7d2');

    for (let gz = 0; gz < rows; gz++) {
      const uz = (gz / segsZ) * 2 - 1;
      const wz = mapCoord(uz, ME_HALF_Z, oceanExtentZ);
      for (let gx = 0; gx < cols; gx++) {
        const ux = (gx / segsX) * 2 - 1;
        const wx = mapCoord(ux, ME_HALF_X, oceanExtentX);
        const vi = gz * cols + gx;
        const i3 = vi * 3;

        const outsideMe = Math.abs(wx) > ME_HALF_X + 20 || Math.abs(wz) > ME_HALF_Z + 20;
        let isSea = outsideMe;
        let depth = 1200;
        let y = ME_SEA_LEVEL;

        if (!outsideMe) {
          const s = middleEastDemStore.sampleAtWorldInto(wx, wz, false, _scratchDemSample);
          if (s.isOcean) {
            isSea = true;
            depth = Math.max(0.5, -s.elevMeters);
            y = ME_SEA_LEVEL;
          } else {
            // Check 8-direction coastal margin so ocean plane meets beaches cleanly beneath dry land
            const pad = 820;
            const dpad = pad * 0.72;
            const nOcean =
              middleEastDemStore.sampleAtWorldInto(wx + pad, wz, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx - pad, wz, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx, wz + pad, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx, wz - pad, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx + dpad, wz + dpad, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx - dpad, wz - dpad, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx + dpad, wz - dpad, false, _scratchDemSample).isOcean ||
              middleEastDemStore.sampleAtWorldInto(wx - dpad, wz + dpad, false, _scratchDemSample).isOcean;
            if (nOcean) {
              isSea = true;
              depth = 1.4;
              y = ME_SEA_LEVEL - 2.4;
            } else {
              // Strictly inland (including Qattara -44m and Dead Sea -415m): drop & discard!
              isSea = false;
              depth = 0;
              y = -180;
            }
          }
        }

        pos[i3] = wx;
        pos[i3 + 1] = y;
        pos[i3 + 2] = wz;
        norm[i3] = 0;
        norm[i3 + 1] = 1;
        norm[i3 + 2] = 0;
        depthArr[vi] = depth;
        maskArr[vi] = isSea ? (y < ME_SEA_LEVEL - 0.5 ? 0.85 : 1.0) : 0.0;

        if (depth < 18) {
          _tmpCol.copy(cSurf).lerp(cShallow, depth / 18);
        } else if (depth < 180) {
          _tmpCol.copy(cShallow).lerp(cMid, (depth - 18) / 162);
        } else {
          _tmpCol.copy(cMid).lerp(cDeep, Math.min(1, (depth - 180) / 1400));
        }
        col[i3] = _tmpCol.r;
        col[i3 + 1] = _tmpCol.g;
        col[i3 + 2] = _tmpCol.b;
      }
    }

    const idx = new Uint32Array((segsX * segsZ + outerRings * perimCount) * 6);
    let ptr = 0;
    for (let z = 0; z < segsZ; z++) {
      for (let x = 0; x < segsX; x++) {
        const a = z * cols + x;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        // Skip purely inland quads so mobile tile GPUs keep Early-Z enabled and cut ~60% of ocean triangles
        if (maskArr[a] === 0 && maskArr[b] === 0 && maskArr[c] === 0 && maskArr[d] === 0) {
          continue;
        }
        idx[ptr++] = a;
        idx[ptr++] = c;
        idx[ptr++] = b;
        idx[ptr++] = b;
        idx[ptr++] = c;
        idx[ptr++] = d;
      }
    }

    // Smooth circular outer rings beyond the inner grid to eliminate rectangular horizon corners at orbital zoom
    const perimIndices: number[] = [];
    for (let gz = 0; gz < segsZ; gz++) perimIndices.push(gz * cols);
    for (let gx = 0; gx < segsX; gx++) perimIndices.push(segsZ * cols + gx);
    for (let gz = segsZ; gz > 0; gz--) perimIndices.push(gz * cols + segsX);
    for (let gx = segsX; gx > 0; gx--) perimIndices.push(gx);

    const circleBaseR = Math.hypot(oceanExtentX, oceanExtentZ) * 1.03;
    for (let rIdx = 0; rIdx < outerRings; rIdx++) {
      const ringT = (rIdx + 1) / outerRings;
      const smoothCurveT = Math.pow(ringT, 2.05);
      const circleBlend = Math.min(1, ringT * 3.0);
      const smoothCircle = circleBlend * circleBlend * (3 - 2 * circleBlend);
      const ringStart = gridVertCount + rIdx * ringStride;

      for (let k = 0; k <= perimCount; k++) {
        const innerIdx = perimIndices[k % perimCount];
        const px = pos[innerIdx * 3];
        const pz = pos[innerIdx * 3 + 2];
        const baseLen = Math.hypot(px, pz) || 1;
        const targetR = circleBaseR + (outerRadius - circleBaseR) * smoothCurveT;
        const boxR = baseLen + (outerRadius - baseLen) * smoothCurveT * 0.45;
        const r = Math.max(baseLen + (rIdx + 1) * 1400, boxR + (targetR - boxR) * smoothCircle);

        const vi = ringStart + k;
        const i3 = vi * 3;
        pos[i3] = (px / baseLen) * r;
        pos[i3 + 1] = ME_SEA_LEVEL;
        pos[i3 + 2] = (pz / baseLen) * r;
        norm[i3] = 0;
        norm[i3 + 1] = 1;
        norm[i3 + 2] = 0;
        depthArr[vi] = 1400;
        maskArr[vi] = 1.0;
        col[i3] = cDeep.r;
        col[i3 + 1] = cDeep.g;
        col[i3 + 2] = cDeep.b;
      }

      for (let k = 0; k < perimCount; k++) {
        const p0 = rIdx === 0 ? perimIndices[k] : gridVertCount + (rIdx - 1) * ringStride + k;
        const p1 =
          rIdx === 0
            ? perimIndices[(k + 1) % perimCount]
            : gridVertCount + (rIdx - 1) * ringStride + k + 1;
        const q0 = ringStart + k;
        const q1 = ringStart + k + 1;
        idx[ptr++] = p0;
        idx[ptr++] = q0;
        idx[ptr++] = p1;
        idx[ptr++] = p1;
        idx[ptr++] = q0;
        idx[ptr++] = q1;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(idx.subarray(0, ptr), 1));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depthArr, 1));
    geo.setAttribute('aOceanMask', new THREE.BufferAttribute(maskArr, 1));
    geo.computeBoundingSphere();

    this.oceanMesh.geometry.dispose();
    this.oceanMesh.geometry = geo;
    this.oceanMesh.updateMatrix();
  }

  private computeHubGroundHeights(x: number, z: number): {
    padTopY: number;
    runwayTopY: number;
    radomeTopY: number;
  } {
    const ground = middleEastDemStore.sampleFootprintGround(x, z, 76);
    const rwyL = middleEastDemStore.getTerrainHeight(x - 56, z + 44);
    const rwyC = middleEastDemStore.getTerrainHeight(x, z + 44);
    const rwyR = middleEastDemStore.getTerrainHeight(x + 56, z + 44);
    const radY = middleEastDemStore.getTerrainHeight(x - 42, z - 28);

    const padTopY = Math.max(ground.avgY + 0.4, ground.maxY - 0.15);
    const runwayTopY = Math.max(padTopY + 0.12, Math.max(rwyL, rwyC, rwyR) + 0.45);
    const radomeTopY = Math.max(padTopY + 0.25, radY + 0.6);
    return { padTopY, runwayTopY, radomeTopY };
  }

  private buildStrategicHubMarkers(): void {
    const zoneCount = ME_DEFENDED_ZONES.length;
    const padGeo = new THREE.CylinderGeometry(74, 92, 64, 28);
    const towerGeo = new THREE.BoxGeometry(14, 1, 14);
    const runwayGeo = new THREE.BoxGeometry(118, 28, 16);
    const radomePedestalGeo = new THREE.CylinderGeometry(9.2, 10.6, 28, 16);
    const domeGeo = new THREE.SphereGeometry(8.5, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);

    const padMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.84,
      metalness: 0.14,
    });
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffb35c',
      emissiveIntensity: 0.0,
      roughness: 0.42,
      metalness: 0.36,
    });
    towerMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTowerIntegrity;\nvarying float vTowerIntegrity;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTowerIntegrity = aTowerIntegrity;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTowerIntegrity;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vTowerIntegrity;');
    };
    this.hubTowerMat = towerMat;

    const runwayMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#fbbf24',
      emissiveIntensity: 0.0,
      roughness: 0.72,
      metalness: 0.12,
    });
    this.hubRunwayMat = runwayMat;
    const radomeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.32,
      metalness: 0.25,
    });
    const beaconGeo = new THREE.SphereGeometry(2.6, 8, 6);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#ff9f43',
      transparent: true,
      opacity: 0.0,
    });
    this.hubBeaconMat = beaconMat;
    const beaconTransforms: THREE.Vector3[] = [];

    this.hubPadInst = new THREE.InstancedMesh(padGeo, padMat, zoneCount);
    this.hubRunwayInst = new THREE.InstancedMesh(runwayGeo, runwayMat, zoneCount);
    this.hubPedestalInst = new THREE.InstancedMesh(radomePedestalGeo, padMat, zoneCount);
    this.hubRadomeInst = new THREE.InstancedMesh(domeGeo, radomeMat, zoneCount);
    for (const inst of [this.hubPadInst, this.hubRunwayInst, this.hubPedestalInst, this.hubRadomeInst]) {
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      this.hubsGroup.add(inst);
    }

    const ringSegs = this.hubRingsSegments;
    const vertsPerRing = (ringSegs + 1) * 2;
    const trisPerRing = ringSegs * 2;
    const ringPos = new Float32Array(zoneCount * vertsPerRing * 3);
    const ringCols = new Float32Array(zoneCount * vertsPerRing * 4);
    const ringIndices = new Uint16Array(zoneCount * trisPerRing * 3);
    let rIdxPtr = 0;

    const towerEntriesFlat: {
      ox: number;
      oz: number;
      w: number;
      d: number;
      h: number;
      baseY: number;
      wx: number;
      wz: number;
    }[] = [];

    const dummy = this.hubDummy;
    const initBldgCol = new THREE.Color('#cbd5e1');
    this.hubEntries = [];

    for (let zIdx = 0; zIdx < zoneCount; zIdx++) {
      const z = ME_DEFENDED_ZONES[zIdx];
      const { padTopY, runwayTopY, radomeTopY } = this.computeHubGroundHeights(z.x, z.z);

      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(z.x, padTopY - 32, z.z);
      dummy.updateMatrix();
      this.hubPadInst.setMatrixAt(zIdx, dummy.matrix);

      dummy.position.set(z.x, runwayTopY - 14, z.z + 44);
      dummy.updateMatrix();
      this.hubRunwayInst.setMatrixAt(zIdx, dummy.matrix);

      dummy.position.set(z.x - 42, radomeTopY - 14, z.z - 28);
      dummy.updateMatrix();
      this.hubPedestalInst.setMatrixAt(zIdx, dummy.matrix);

      dummy.position.set(z.x - 42, radomeTopY - 0.2, z.z - 28);
      dummy.updateMatrix();
      this.hubRadomeInst.setMatrixAt(zIdx, dummy.matrix);

      // Populate batched terrain-conforming perimeter ring vertices & default cyan RGBA color
      const ringVertBase = zIdx * vertsPerRing;
      for (let i = 0; i <= ringSegs; i++) {
        const theta = (i / ringSegs) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const ix = z.x + cos * 82;
        const iz = z.z + sin * 82;
        const iy = Math.max(ME_SEA_LEVEL, meHeightLookup(ix, iz)) + 1.35;
        const ox = z.x + cos * 108;
        const oz = z.z + sin * 108;
        const oy = Math.max(ME_SEA_LEVEL, meHeightLookup(ox, oz)) + 1.35;

        const v0 = ringVertBase + i * 2;
        const v1 = v0 + 1;
        ringPos[v0 * 3] = ix;
        ringPos[v0 * 3 + 1] = iy;
        ringPos[v0 * 3 + 2] = iz;
        ringPos[v1 * 3] = ox;
        ringPos[v1 * 3 + 1] = oy;
        ringPos[v1 * 3 + 2] = oz;

        ringCols[v0 * 4] = 0.22;
        ringCols[v0 * 4 + 1] = 0.74;
        ringCols[v0 * 4 + 2] = 0.97;
        ringCols[v0 * 4 + 3] = 0.48;
        ringCols[v1 * 4] = 0.22;
        ringCols[v1 * 4 + 1] = 0.74;
        ringCols[v1 * 4 + 2] = 0.97;
        ringCols[v1 * 4 + 3] = 0.48;
      }
      for (let i = 0; i < ringSegs; i++) {
        const a = ringVertBase + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        ringIndices[rIdxPtr++] = a;
        ringIndices[rIdxPtr++] = b;
        ringIndices[rIdxPtr++] = c;
        ringIndices[rIdxPtr++] = b;
        ringIndices[rIdxPtr++] = d;
        ringIndices[rIdxPtr++] = c;
      }

      const isMajorCapital =
        z.id === 'city_capital' ||
        z.id === 'east_frontier' ||
        z.id === 'tehran' ||
        z.id === 'ankara' ||
        z.id === 'istanbul' ||
        z.id === 'baghdad' ||
        z.id === 'airbase' ||
        z.id === 'tel_aviv' ||
        z.id === 'jerusalem' ||
        z.id === 'dubai' ||
        z.id === 'mecca' ||
        z.id === 'east_town';
      const towerOffsets: [number, number, number, number, number, boolean][] = isMajorCapital
        ? [
            [0, 0, 1.2, 1.2, 72, false],
            [0, 0, 0.56, 0.56, 94, true],
            [-22, 16, 1.0, 1.0, 50, false],
            [24, -14, 1.05, 0.95, 55, false],
            [-18, -22, 1.15, 0.9, 36, false],
            [22, 20, 0.95, 1.1, 40, false],
            [-36, 4, 1.2, 1.1, 27, false],
            [36, 8, 1.15, 1.0, 29, false],
            [6, -34, 1.3, 0.85, 23, false],
            [-8, 32, 1.25, 0.9, 21, false],
            [42, -22, 0.85, 0.85, 25, false],
            [-40, -18, 0.9, 0.95, 22, false],
            [28, 34, 1.0, 0.9, 19, false],
          ]
        : [
            [0, 0, 1.08, 1.08, 46, false],
            [0, 0, 0.5, 0.5, 60, true],
            [-19, 13, 1.0, 0.95, 31, false],
            [19, -12, 0.95, 1.0, 30, false],
            [10, 23, 1.15, 0.85, 22, false],
            [-14, -19, 1.05, 0.95, 23, false],
            [30, 8, 0.9, 0.9, 18, false],
            [-28, 12, 0.85, 0.85, 17, false],
          ];

      const towerStart = towerEntriesFlat.length;
      const towers: { ox: number; oz: number; w: number; d: number; h: number; baseY: number }[] = [];
      for (let tIdx = 0; tIdx < towerOffsets.length; tIdx++) {
        const [ox, oz, w, d, h, isSpire] = towerOffsets[tIdx];
        const wx = z.x + ox;
        const wz = z.z + oz;
        const localGround = meHeightLookup(wx, wz);
        const baseY = Math.max(padTopY, localGround);
        towers.push({ ox, oz, w, d, h, baseY });
        towerEntriesFlat.push({ ox, oz, w, d, h, baseY, wx, wz });
        if (isSpire) {
          beaconTransforms.push(new THREE.Vector3(wx, baseY + h + 1.4, wz));
        }
      }

      this.hubEntries.push({
        id: z.id,
        x: z.x,
        z: z.z,
        idx: zIdx,
        groundY: padTopY,
        runwayTopY,
        radomeTopY,
        lastIntegrity: 100,
        towerStart,
        towerCount: towers.length,
        towers,
      });
    }

    for (const inst of [this.hubPadInst, this.hubRunwayInst, this.hubPedestalInst, this.hubRadomeInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }

    // Batched terrain-conforming defense rings (39 rings -> 1 draw call)
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPos, 3));
    ringGeo.setAttribute('color', new THREE.BufferAttribute(ringCols, 4));
    ringGeo.setIndex(new THREE.BufferAttribute(ringIndices, 1));
    ringGeo.computeBoundingSphere();
    const ringMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.hubRingsMesh = new THREE.Mesh(ringGeo, ringMat);
    this.hubRingsMesh.matrixAutoUpdate = false;
    this.hubRingsMesh.updateMatrix();
    this.hubsGroup.add(this.hubRingsMesh);

    // Batched city skyline towers (~380 towers -> 1 draw call with independent integrity & night glow)
    const totalTowers = towerEntriesFlat.length;
    const integrityArr = new Float32Array(totalTowers);
    integrityArr.fill(1.0);
    this.hubTowerIntegrityAttr = new THREE.InstancedBufferAttribute(integrityArr, 1);
    towerGeo.setAttribute('aTowerIntegrity', this.hubTowerIntegrityAttr);

    this.hubTowerInst = new THREE.InstancedMesh(towerGeo, towerMat, totalTowers);
    this.hubTowerInst.matrixAutoUpdate = false;
    this.hubTowerInst.updateMatrix();
    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < totalTowers; i++) {
      const tw = towerEntriesFlat[i];
      dummy.scale.set(tw.w, tw.h + 1.6, tw.d);
      dummy.position.set(tw.wx, tw.baseY + (tw.h - 1.6) * 0.5, tw.wz);
      dummy.updateMatrix();
      this.hubTowerInst.setMatrixAt(i, dummy.matrix);
      this.hubTowerInst.setColorAt(i, initBldgCol);
    }
    this.hubTowerInst.instanceMatrix.needsUpdate = true;
    if (this.hubTowerInst.instanceColor) this.hubTowerInst.instanceColor.needsUpdate = true;
    this.hubTowerInst.computeBoundingSphere();
    this.hubsGroup.add(this.hubTowerInst);

    if (beaconTransforms.length > 0) {
      const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconTransforms.length);
      for (let i = 0; i < beaconTransforms.length; i++) {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.copy(beaconTransforms[i]);
        dummy.updateMatrix();
        beaconMesh.setMatrixAt(i, dummy.matrix);
      }
      beaconMesh.computeBoundingSphere();
      beaconMesh.matrixAutoUpdate = false;
      beaconMesh.updateMatrix();
      this.hubsGroup.add(beaconMesh);
    }
    this.hubVisualsDirty = true;
    this.lastHubRegionalCount = this.regionalTilesTickCount;
  }

  private refreshHubElevations(): void {
    const dummy = this.hubDummy;
    const ringPosAttr = this.hubRingsMesh?.geometry.getAttribute('position') as
      | THREE.BufferAttribute
      | undefined;
    const ringSegs = this.hubRingsSegments;
    const vertsPerRing = (ringSegs + 1) * 2;

    for (const h of this.hubEntries) {
      const { padTopY, runwayTopY, radomeTopY } = this.computeHubGroundHeights(h.x, h.z);
      h.groundY = padTopY;
      h.runwayTopY = runwayTopY;
      h.radomeTopY = radomeTopY;
      const dmgRatio = Math.max(0.22, h.lastIntegrity / 100);
      const effScale = 0.28 + 0.72 * dmgRatio;

      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      if (this.hubPadInst) {
        dummy.position.set(h.x, padTopY - 32, h.z);
        dummy.updateMatrix();
        this.hubPadInst.setMatrixAt(h.idx, dummy.matrix);
      }
      if (this.hubRunwayInst) {
        dummy.position.set(h.x, runwayTopY - 14, h.z + 44);
        dummy.updateMatrix();
        this.hubRunwayInst.setMatrixAt(h.idx, dummy.matrix);
      }
      if (this.hubPedestalInst) {
        dummy.position.set(h.x - 42, radomeTopY - 14, h.z - 28);
        dummy.updateMatrix();
        this.hubPedestalInst.setMatrixAt(h.idx, dummy.matrix);
      }
      if (this.hubRadomeInst) {
        dummy.position.set(h.x - 42, radomeTopY - 0.2, h.z - 28);
        dummy.updateMatrix();
        this.hubRadomeInst.setMatrixAt(h.idx, dummy.matrix);
      }

      if (ringPosAttr) {
        const ringVertBase = h.idx * vertsPerRing;
        for (let i = 0; i <= ringSegs; i++) {
          const theta = (i / ringSegs) * Math.PI * 2;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          const ix = h.x + cos * 82;
          const iz = h.z + sin * 82;
          const iy = Math.max(ME_SEA_LEVEL, meHeightLookup(ix, iz)) + 1.35;
          const ox = h.x + cos * 108;
          const oz = h.z + sin * 108;
          const oy = Math.max(ME_SEA_LEVEL, meHeightLookup(ox, oz)) + 1.35;
          const v0 = ringVertBase + i * 2;
          ringPosAttr.setXYZ(v0, ix, iy, iz);
          ringPosAttr.setXYZ(v0 + 1, ox, oy, oz);
        }
      }

      if (this.hubTowerInst) {
        const ratio = h.lastIntegrity / 100;
        for (let i = 0; i < h.towers.length; i++) {
          const t = h.towers[i];
          t.baseY = Math.max(padTopY, meHeightLookup(h.x + t.ox, h.z + t.oz));
          const effH = t.h * (i % 2 === 0 ? effScale : Math.max(0.18, effScale * 0.92));
          dummy.scale.set(t.w, effH + 1.6, t.d);
          dummy.position.set(h.x + t.ox, t.baseY + (effH - 1.6) * 0.5, h.z + t.oz);
          dummy.rotation.set(0, 0, h.lastIntegrity < 55 ? ((i % 2 === 0 ? 1 : -1) * (1 - ratio) * 0.16) : 0);
          dummy.updateMatrix();
          this.hubTowerInst.setMatrixAt(h.towerStart + i, dummy.matrix);
        }
      }
    }

    for (const inst of [this.hubPadInst, this.hubRunwayInst, this.hubPedestalInst, this.hubRadomeInst, this.hubTowerInst]) {
      if (inst) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
      }
    }
    if (ringPosAttr && this.hubRingsMesh) {
      ringPosAttr.needsUpdate = true;
      this.hubRingsMesh.geometry.computeBoundingSphere();
    }
    this.hubVisualsDirty = true;
    this.lastHubRegionalCount = this.regionalTilesTickCount;
  }

  public updateZoneIntegrityVisuals(zoneIntegrity: Readonly<Record<string, number>>): void {
    const dummy = this.hubDummy;
    const ringColAttr = this.hubRingsMesh?.geometry.getAttribute('color') as
      | THREE.BufferAttribute
      | undefined;
    const vertsPerRing = (this.hubRingsSegments + 1) * 2;
    let dirtyTowerMat = false;
    let dirtyTowerCol = false;
    let dirtyRingCol = false;

    for (const h of this.hubEntries) {
      const nextInt = Math.max(0, Math.min(100, zoneIntegrity[h.id] ?? 100));
      if (Math.abs(nextInt - h.lastIntegrity) < 0.5) continue;
      h.lastIntegrity = nextInt;
      this.hubVisualsDirty = true;
      const ratio = nextInt / 100;
      const effScale = 0.28 + 0.72 * ratio;

      _tmpCol.setRGB(
        0.24 + 0.56 * ratio,
        0.22 + 0.62 * ratio,
        0.22 + 0.66 * ratio
      );

      if (ringColAttr) {
        const rr = nextInt <= 25 ? 0.937 : nextInt <= 65 ? 0.961 : 0.22;
        const rg = nextInt <= 25 ? 0.267 : nextInt <= 65 ? 0.62 : 0.74;
        const rb = nextInt <= 25 ? 0.267 : nextInt <= 65 ? 0.043 : 0.97;
        const ra = nextInt <= 25 ? 0.62 : nextInt <= 65 ? 0.55 : 0.48;
        const baseV = h.idx * vertsPerRing;
        for (let i = 0; i < vertsPerRing; i++) {
          ringColAttr.setXYZW(baseV + i, rr, rg, rb, ra);
        }
        dirtyRingCol = true;
      }

      if (this.hubTowerInst) {
        const intArr = this.hubTowerIntegrityAttr?.array as Float32Array | undefined;
        for (let i = 0; i < h.towers.length; i++) {
          const t = h.towers[i];
          const globalIdx = h.towerStart + i;
          const effH = t.h * (i % 2 === 0 ? effScale : Math.max(0.18, effScale * 0.92));
          dummy.scale.set(t.w, effH + 1.6, t.d);
          dummy.position.set(h.x + t.ox, t.baseY + (effH - 1.6) * 0.5, h.z + t.oz);
          dummy.rotation.set(0, 0, nextInt < 55 ? ((i % 2 === 0 ? 1 : -1) * (1 - ratio) * 0.16) : 0);
          dummy.updateMatrix();
          this.hubTowerInst.setMatrixAt(globalIdx, dummy.matrix);
          this.hubTowerInst.setColorAt(globalIdx, _tmpCol);
          if (intArr) intArr[globalIdx] = ratio;
        }
        dirtyTowerMat = true;
        dirtyTowerCol = true;
      }
    }

    if (this.hubTowerInst && dirtyTowerMat) {
      this.hubTowerInst.instanceMatrix.needsUpdate = true;
    }
    if (this.hubTowerInst && dirtyTowerCol) {
      if (this.hubTowerInst.instanceColor) this.hubTowerInst.instanceColor.needsUpdate = true;
      if (this.hubTowerIntegrityAttr) this.hubTowerIntegrityAttr.needsUpdate = true;
    }
    if (ringColAttr && dirtyRingCol) {
      ringColAttr.needsUpdate = true;
    }
  }

  private async loadBordersOverlay(): Promise<void> {
    if (this.bordersLoaded || this.bordersLoading) return;
    this.bordersLoading = true;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (this.disposed) return;
        try {
          const res = await fetch('/assets/me/me_borders.json');
          if (!res.ok) continue;
          const data = (await res.json()) as MeBordersData;
          if (this.disposed) return;

          this.countrySpecs = data.countryLabels ?? [];
          this.buildBorderLineSegments(data.internationalBorders, this.intlBorderMat, false);
          this.buildBorderLineSegments(data.disputedBorders, this.disputedBorderMat, true);
          this.bordersLoaded = true;
          this.lastBorderRegionalCount = this.regionalTilesTickCount;
          this.lastLabelBordersState = !this.showBorders; // Trigger initial label projection
          return;
        } catch {
          if (attempt < 2) await new Promise((r) => setTimeout(r, 220 * (attempt + 1)));
        }
      }
    } finally {
      this.bordersLoading = false;
    }
  }

  private sampleBorderTerrainY(wx: number, wz: number): number {
    return sampleBorderSurfaceHeight(
      wx,
      wz,
      (x, z) => middleEastDemStore.getTerrainHeight(x, z),
      ME_SEA_LEVEL
    );
  }

  private refreshBorderElevations(): void {
    this.lastBorderRegionalCount = this.regionalTilesTickCount;
    for (const child of this.bordersGroup.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      const posAttr = child.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!posAttr) continue;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < posAttr.count; i += 2) {
        const x = arr[i * 3];
        const z = arr[i * 3 + 2];
        const y = this.sampleBorderTerrainY(x, z);
        arr[i * 3 + 1] = y;
        if (i + 1 < posAttr.count) {
          arr[(i + 1) * 3 + 1] = y;
        }
      }
      posAttr.needsUpdate = true;
      child.geometry.computeBoundingSphere();
    }
  }

  private buildBorderLineSegments(
    polylines: [number, number][][],
    material: THREE.ShaderMaterial,
    _dashed: boolean
  ): void {
    const positions: number[] = [];
    const perps: number[] = [];
    const sides: number[] = [];
    const miters: number[] = [];
    const dists: number[] = [];
    const indices: number[] = [];
    const maxSegLen = 20;
    let vertBase = 0;

    for (const poly of polylines) {
      if (poly.length < 2) continue;

      const pts: { x: number; y: number; z: number; cumDist: number }[] = [];
      let cumDist = 0;

      for (let i = 0; i < poly.length - 1; i++) {
        const [lonA, latA] = poly[i];
        const [lonB, latB] = poly[i + 1];
        const a = latLonToWorld(latA, lonA);
        const b = latLonToWorld(latB, lonB);
        const segDist = Math.hypot(b.x - a.x, b.z - a.z);
        if (segDist < 1e-3) continue;
        const subdiv = Math.max(1, Math.min(240, Math.ceil(segDist / maxSegLen)));

        for (let s = 0; s < subdiv; s++) {
          if (i > 0 && s === 0) continue;
          const t = s / subdiv;
          const wx = a.x + (b.x - a.x) * t;
          const wz = a.z + (b.z - a.z) * t;
          const wy = this.sampleBorderTerrainY(wx, wz);
          if (pts.length > 0) {
            const prev = pts[pts.length - 1];
            cumDist += Math.hypot(wx - prev.x, wz - prev.z);
          }
          pts.push({ x: wx, y: wy, z: wz, cumDist });
        }
        if (i === poly.length - 2) {
          const wyEnd = this.sampleBorderTerrainY(b.x, b.z);
          if (pts.length > 0) {
            const prev = pts[pts.length - 1];
            cumDist += Math.hypot(b.x - prev.x, b.z - prev.z);
          }
          pts.push({ x: b.x, y: wyEnd, z: b.z, cumDist });
        }
      }

      if (pts.length < 2) continue;

      for (let k = 0; k < pts.length; k++) {
        const prev = pts[Math.max(0, k - 1)];
        const pt = pts[k];
        const next = pts[Math.min(pts.length - 1, k + 1)];
        const miter = computeBorderMiterVector(prev.x, prev.z, pt.x, pt.z, next.x, next.z);

        // Left & right ribbon edges (-1, +1)
        positions.push(pt.x, pt.y, pt.z, pt.x, pt.y, pt.z);
        perps.push(miter.nx, 0, miter.nz, miter.nx, 0, miter.nz);
        sides.push(-1.0, 1.0);
        miters.push(miter.miterScale, miter.miterScale);
        dists.push(pt.cumDist, pt.cumDist);

        if (k < pts.length - 1) {
          const a = vertBase + k * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, c, b, b, c, d);
        }
      }

      vertBase += pts.length * 2;
    }

    if (indices.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aBorderPerp', new THREE.Float32BufferAttribute(perps, 3));
    geo.setAttribute('aBorderSide', new THREE.Float32BufferAttribute(sides, 1));
    geo.setAttribute('aBorderMiter', new THREE.Float32BufferAttribute(miters, 1));
    geo.setAttribute('aBorderDist', new THREE.Float32BufferAttribute(dists, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.bordersGroup.add(mesh);
  }

  public update(
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    daylightFactor: number,
    spaceBlend: number,
    sunDir: { x: number; y: number; z: number },
    waterDetail: number,
    elapsedSeconds: number,
    lang: 'en' | 'ar' = 'en',
    skyHorizonColor?: { r: number; g: number; b: number }
  ): ProjectedCountryLabel[] {
    if (!this.ready || !this.parentGroup.visible) return [];

    this.sharedCurvature.value = spaceBlend;
    this.oceanTime.value = elapsedSeconds;
    this.oceanDaylight.value = daylightFactor;
    this.terrainDaylightUniform.value = daylightFactor;
    this.oceanDetail.value = waterDetail;
    this.oceanSunDir.value.set(sunDir.x, sunDir.y, sunDir.z);
    if (skyHorizonColor) {
      this.horizonColorUniform.value.setRGB(skyHorizonColor.r, skyHorizonColor.g, skyHorizonColor.b);
    }
    this.oceanMat.envMapIntensity = 0.14 + daylightFactor * 0.28;
    const nightFactor = Math.max(0, 0.36 - daylightFactor);
    if (this.hubVisualsDirty || Math.abs(nightFactor - this.lastHubNightFactor) > 1e-4) {
      this.lastHubNightFactor = nightFactor;
      this.hubVisualsDirty = false;
      if (this.hubTowerMat) {
        this.hubTowerMat.emissiveIntensity = nightFactor * 0.65;
      }
      if (this.hubRunwayMat) this.hubRunwayMat.emissiveIntensity = nightFactor * 0.4;
      if (this.hubBeaconMat) {
        const bAlpha = Math.min(0.95, nightFactor * 2.5);
        this.hubBeaconMat.opacity = bAlpha;
        this.hubBeaconMat.visible = bAlpha > 0.04;
      }
    }

    const camAlt = Math.max(80, camera.position.y);
    this.borderHalfWidthUniform.value = Math.max(3.2, Math.min(650, camAlt * 0.0026));
    this.borderLiftUniform.value = Math.max(2.4, Math.min(42, camAlt * 0.00095 + 2.4));

    this.syncLodTiles(camera.position.x, camera.position.y, camera.position.z, false);

    if (this.regionalTilesTickCount !== this.lastHubRegionalCount) {
      this.refreshHubElevations();
    }
    if (this.showBorders && this.bordersLoaded && this.regionalTilesTickCount !== this.lastBorderRegionalCount) {
      this.refreshBorderElevations();
    }

    if (!this.showBorders || this.countrySpecs.length === 0) {
      this.cachedLabels = [];
      return [];
    }

    const camMoved =
      this.lastLabelCamPos.distanceToSquared(camera.position) > 4.0 ||
      this.lastLabelCamQuat.angleTo(camera.quaternion) > 0.002 ||
      this.lastLabelBordersState !== this.showBorders ||
      this.lastLabelLang !== lang;

    if (!camMoved) {
      return this.cachedLabels;
    }

    this.lastLabelCamPos.copy(camera.position);
    this.lastLabelCamQuat.copy(camera.quaternion);
    this.lastLabelBordersState = this.showBorders;
    this.lastLabelLang = lang;

    const candidates = this.labelCandidatesScratch;
    candidates.length = 0;
    for (let i = 0; i < this.countrySpecs.length; i++) {
      const spec = this.countrySpecs[i];
      const { x, z } = latLonToWorld(spec.lat, spec.lon);
      let y = Math.max(ME_SEA_LEVEL + 6, middleEastDemStore.getTerrainHeight(x, z) + 28);
      const rCurve = Math.hypot(x, z);
      const cExcess = Math.max(0, rCurve - 56000);
      y -= spaceBlend * (cExcess * cExcess) * 0.0000011;
      _projVec.set(x, y, z).project(camera);
      const inView = _projVec.z >= -1 && _projVec.z <= 1;
      candidates.push({
        iso: spec.iso,
        nameAr: spec.nameAr,
        nameEn: spec.nameEn,
        tier: spec.tier,
        sx: (_projVec.x * 0.5 + 0.5) * viewportW,
        sy: (-_projVec.y * 0.5 + 0.5) * viewportH,
        inView,
      });
    }

    this.cachedLabels = cullCountryLabelsScreenSpace(
      candidates,
      viewportW,
      viewportH,
      camera.position.y,
      lang
    );
    return this.cachedLabels;
  }

  public dispose(scene: THREE.Scene): void {
    this.disposed = true;
    this.tileLoadedListeners.clear();
    middleEastDemStore.setCallbacks(null, null);
    scene.remove(this.parentGroup);

    this.tileCache.forEach((entry) => entry.geometry.dispose());
    this.tileCache.clear();
    this.oceanMesh.geometry.dispose();
    this.oceanMat.dispose();
    this.satTexUniform.value?.dispose();
    this.nightTexUniform.value?.dispose();
    this.terrainMat.dispose();
    this.intlBorderMat.dispose();
    this.disputedBorderMat.dispose();
    this.hubBeaconMat?.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.hubsGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) disposedGeos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => disposedMats.add(m));
        else if (obj.material) disposedMats.add(obj.material);
      }
    });
    disposedGeos.forEach((g) => g.dispose());
    disposedMats.forEach((m) => m.dispose());
    this.bordersGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
      }
    });
  }
}
