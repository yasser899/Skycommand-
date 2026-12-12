import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import {
  CITY_CENTER,
  DEFENDED_ZONES,
  getTerrainHeight,
  getTerrainNormal,
  getTerrainSlope,
  isValidLandPoint,
  sampleFootprintGround,
  SEA_LEVEL,
  VISUAL_TERRAIN_SIZE,
  WORLD_HALF_SIZE,
  type DefendedZone,
  type Vec3,
} from '../sim/terrain';
import {
  ME_DEFENDED_ZONES,
  ME_HALF_X,
  ME_HALF_Z,
  ME_RIYADH_CENTER,
  ME_SEA_LEVEL,
  getMiddleEastPresetDeployment,
  middleEastDemStore,
  type ProjectedCountryLabel,
} from '../sim/middleEast';
import { MiddleEastTerrainManager } from './MiddleEastTerrainManager';
import {
  applyBlastDamageToBatteries,
  clampKatyushaTarget,
  compactAliveInPlace,
  computeBallisticLaunchProfile,
  computeCityDefenseIntegration,
  computeKatyushaLaunchProfile,
  computeKatyushaSalvoInterval,
  computeTrajectoryPreviewPoints,
  CRAM_COASTAL_RANGE,
  CRAM_COASTAL_VERT_RANGE,
  CRAM_ME_RANGE,
  CRAM_ME_VERT_RANGE,
  findDefendedZoneForPoint,
  getDefaultBatteryMaxHp,
  IRON_DOME_COASTAL_RANGE,
  IRON_DOME_COASTAL_VERT_RANGE,
  IRON_DOME_ME_RANGE,
  IRON_DOME_ME_VERT_RANGE,
  KATYUSHA_MAX_AMMO,
  KATYUSHA_MAX_RANGE_COASTAL,
  KATYUSHA_MAX_RANGE_ME,
  KATYUSHA_RELOAD_SECONDS,
  LAUNCHER_COOLDOWN_SECONDS,
  runBatteryRadarAndFire,
  S400_RADAR_RANGE,
  stepBallisticMissile,
  stepCramBatteries,
  stepCramProjectiles,
  stepInterceptor,
  stepLauncherCooldowns,
  type BallisticLauncher,
  type BallisticMissile,
  type BatteryKind,
  type CramProjectile,
  type InterceptorMissile,
  type IronDomeBattery,
  type LauncherKind,
} from '../sim/physics';
import {
  getScenarioDefinition,
  getScenarioDeployment,
  type ScenarioId,
  type ScenarioWavePlan,
} from '../sim/scenarios';
import {
  buildBallisticCameraCycle,
  buildDefenseCameraCycle,
  pickNextCycleItem,
} from '../sim/cameraFocus';
import {
  computeLoadingPercent,
  type LoadingPhase,
  type LoadingProgressState,
} from '../sim/loadingProgress';
import {
  buildBallisticLauncherMesh,
  buildCramBatteryMesh,
  buildIronDomeBatteryMesh,
  buildKatyushaLauncherMesh,
  buildS400BatteryMesh,
  buildTerrainRingGeometry,
  buildWorldEnvironment,
  createVolumetricCloudTexture,
  isPointBlockedByLandmark,
  isPointNearRoad,
  updateTerrainRingGeometry,
  type BatteryVisual,
  type LauncherVisual,
  type WorldEnvironment,
} from './models';
import {
  CLOUD_CLUSTER_TOTAL,
  CLOUD_PUFFS_PER_CLUSTER,
  computeAtmosphereState,
  generateTroposphericClouds,
  type AtmosphericLayerId,
  type TimeOfDayMode,
} from '../sim/atmosphere';
import {
  buildBallisticFlightDNA,
  deriveUniqueFlightSeed,
  evaluateBallisticFlightState,
  type BallisticArchetype,
  type SeparationStyle,
} from '../sim/ballisticFlightProfile';
import {
  evaluateS400FlightState,
  type S400LaunchStyle,
} from '../sim/s400Profile';
import {
  DEFAULT_SCENARIO_CONFIG,
  getBattlefieldPresetDeployment,
  loadGraphicsQualityFromStorage,
  type BattlefieldPreset,
  type GraphicsQuality,
  type MapId,
  type SavedScenarioData,
  type ScenarioConfig,
} from '../sim/scenarioStorage';
import { VfxManager } from './vfx';
import { soundEngine } from '../audio/soundEngine';
import { computeChaseCameraVectors, resolveFreeCameraTerrainClamp } from '../sim/cameraMath';
import {
  computeQualityPresetProfile,
  createAdaptivePerfState,
  detectMobileDevice,
  stepAdaptivePerf,
  type AdaptivePerfState,
} from '../sim/perfScaler';

export interface PerformanceSnapshot {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  quality: GraphicsQuality;
  isMobile: boolean;
  avgFrameMs: number;
  adaptiveTier: number;
}

export type InteractionTool =
  | 'pan'
  | 'target'
  | 'place_battery'
  | 'place_s400'
  | 'place_cram'
  | 'place_launcher'
  | 'place_katyusha'
  | 'delete';

export interface SimulationStats {
  batteriesCount: number;
  ironDomeCount: number;
  s400Count: number;
  cramCount: number;
  s400ActiveCount: number;
  launchersCount: number;
  ballisticTelCount: number;
  katyushaCount: number;
  readyLaunchersCount: number;
  selectedLaunchersCount: number;
  selectedReadyCount: number;
  minSelectedCooldown: number;
  multiSelectMode: boolean;
  salvoStaggerSeconds: number;
  cameraFocusMode: 'none' | 'ballistic' | 'defense';
  missilesLaunched: number;
  interceptsCount: number;
  impactsCount: number;
  activeThreats: number;
  activeInterceptors: number;
  totalAmmo: number;
  maxAmmo: number;
  timeOfDay: TimeOfDayMode;
  battlefieldPreset: BattlefieldPreset;
  graphicsQuality: GraphicsQuality;
  mapId: MapId;
  scenarioId: ScenarioId;
  showCountryBorders: boolean;
  meTerrainLoading: boolean;
  atmosphereLayerId: AtmosphericLayerId;
  atmosphereLayerNameAr: string;
  atmosphereLayerNameEn: string;
  displayAltitudeKm: number;
  daylightFactor: number;
  coveredZonesCount: number;
  totalZonesCount: number;
  cityIntegrityPct: number;
  destroyedBatteriesCount: number;
  damagedBatteriesCount: number;
  threatenedZoneNameAr: string | null;
  threatenedZoneNameEn: string | null;
  defenseRingsVisible: boolean;
  selectedBattery: {
    id: string;
    batteryType: BatteryKind;
    ammo: number;
    maxAmmo: number;
    hp: number;
    maxHp: number;
    destroyed: boolean;
    autoIntercept: boolean;
    reloadTimer: number;
    radarRange: number;
    locked: boolean;
  } | null;
  selectedLauncherDetail: {
    id: string;
    launcherType: LauncherKind;
    ammo: number;
    maxAmmo: number;
    fireCooldown: number;
    cooldownDuration: number;
    salvoRemaining: number;
  } | null;
}

interface BatteryEntry {
  data: IronDomeBattery;
  visual: BatteryVisual;
  podRecoil: number;
  canisterLidAngles?: number[];
  lastVisHp?: number;
  lastVisDestroyed?: boolean;
  lastVisRings?: boolean;
}

interface LauncherEntry {
  data: BallisticLauncher;
  visual: LauncherVisual;
  chassisYaw: number;
  turretLocalYaw: number;
  launchAnimAge: number;
  recoilImpulse: number;
  railPitch: number;
  clampOpen: number;
  umbilicalOpen: number;
  slideOffset: number;
  suspHeave: number;
  suspHeaveVel: number;
  suspPitch: number;
  suspPitchVel: number;
  suspRoll: number;
  suspRollVel: number;
  rackRecoil: number;
  rackRecoilVel: number;
  stabilizerOpen: number;
  tubeBlastAges?: Float32Array;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDelta = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _zAxisVec = new THREE.Vector3(0, 0, 1);
const _terrainNorm = new THREE.Vector3();
const _tiltQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _shakeOffset = new THREE.Vector3();
const _preShakeCamPos = new THREE.Vector3();
const _tmpDistVec = new THREE.Vector3();
const _focusTarget = new THREE.Vector3();
const _focusOffset = new THREE.Vector3();
const _currentOffset = new THREE.Vector3();
const _followDelta = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _camSide = new THREE.Vector3();
const _camUpVec = new THREE.Vector3();
const _pivotErr = new THREE.Vector3();
const _orbitOffset = new THREE.Vector3();
const _cloudIdentity = new THREE.Matrix4();
const _pistonMountLocal = new THREE.Vector3();
const _pistonDelta = new THREE.Vector3();
const _pistonDir = new THREE.Vector3();
const _tmpRailTip = new THREE.Vector3();
const _tmpRailBase = new THREE.Vector3();
const _tmpMuzzleWorld = new THREE.Vector3();
const _projScreenVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class AirDefenseEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private vfx: VfxManager;
  private radarDomes: THREE.Object3D[] = [];
  private coastalEnvGroup!: THREE.Group;
  private worldEnv!: WorldEnvironment;
  private middleEastMgr: MiddleEastTerrainManager | null = null;
  private mapId: MapId = DEFAULT_SCENARIO_CONFIG.mapId ?? 'middle_east';
  private scenarioId: ScenarioId = DEFAULT_SCENARIO_CONFIG.scenarioId ?? 'sandbox';
  private scenarioOpeningWaveDone = false;
  private scenarioWaveTimer = 0;
  private damageSmokeTimer = 0;
  private showCountryBorders = false;
  private meWaterDetail = 1.0;
  private prepareLoadToken = 0;

  // Atmosphere, Graphics Quality & Day/Night/Dynamic Cycle Refs
  private graphicsQuality: GraphicsQuality = loadGraphicsQualityFromStorage();
  private isMobileDevice = false;
  private adaptivePerf!: AdaptivePerfState;
  private shadowsWanted = true;
  private useBloom = false;
  private terrainBumpBase = 0.52;
  private activeCloudCount = 3000;
  private adaptiveCloudLimit = 3000;
  private maxCloudCount = 420 * 10;
  private currentWidth = 1;
  private currentHeight = 1;
  private zoneIntegrity: Record<string, number> = {};
  private timeOfDay: TimeOfDayMode = DEFAULT_SCENARIO_CONFIG.timeOfDay;
  private battlefieldPreset: BattlefieldPreset = DEFAULT_SCENARIO_CONFIG.battlefieldPreset;
  private dynamicClockSeconds = 12;
  private skyMat!: THREE.ShaderMaterial;
  private skyDome!: THREE.Mesh;
  private starMat!: THREE.PointsMaterial;
  private starField!: THREE.Points;
  private cloudMesh!: THREE.InstancedMesh;
  private cloudMat!: THREE.MeshBasicMaterial;
  private cloudWindDrift = new THREE.Vector2(0, 0);
  private cloudUniforms = {
    uCloudSunCol: { value: new THREE.Color('#fff9ee') },
    uCloudShadowCol: { value: new THREE.Color('#7f94b2') },
    uCloudAlpha: { value: 0.46 },
    uCloudWindDrift: { value: new THREE.Vector2(0, 0) },
    uCloudCurvature: { value: 0.0 },
    uCloudOriginXZ: { value: new THREE.Vector2(6800, 0) },
    uCloudBaseBoost: { value: 0.0 },
    uCloudScaleBoost: { value: 1.38 },
    uCloudLatticeScale: { value: 0.46 },
    uCloudSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() },
  };
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private currentLayerId: AtmosphericLayerId = 'troposphere';
  private currentLayerNameAr = 'التروبوسفير';
  private currentLayerNameEn = 'Troposphere';
  private currentDisplayAltitudeKm = 10.6;
  private currentDaylightFactor = 0.8;
  private currentTrailBrightness = 0.96;
  private language: 'en' | 'ar' = 'en';
  private skipNextTitleReset = false;

  private batteries: BatteryEntry[] = [];
  private launchers: LauncherEntry[] = [];
  private missiles: BallisticMissile[] = [];
  private interceptors: InterceptorMissile[] = [];
  private cramProjectiles: CramProjectile[] = [];
  private batteryDataScratch: IronDomeBattery[] = [];
  private launcherDataScratch: BallisticLauncher[] = [];
  private missileByIdScratch = new Map<string, BallisticMissile>();
  private reloadedIdsScratch = new Set<string>();

  private wind: Vec3 = { x: 2.2, y: 0, z: -1.1 };
  private seedCounter = { value: 1 };
  private idCounter = 0;
  private recentBallisticArchetypes: BallisticArchetype[] = [];
  private recentSeparationStyles: SeparationStyle[] = [];
  private recentS400Styles: S400LaunchStyle[] = [];
  private lastCameraNear = 3.0;

  private tool: InteractionTool = 'target';
  private multiSelectMode = false;
  private salvoStaggerSeconds = 0.5;
  private defenseRingsVisible = true;
  private selectedBatteryId: string | null = null;
  private simPaused = false;
  private gameMode: 'title' | 'playing' | 'paused' = 'title';
  private titleTime = 0;
  private trauma = 0;

  // Smooth Camera Focus & Live Missile Tracking
  private cameraFocusMode: 'none' | 'ballistic' | 'defense' = 'none';
  private lastBallisticFocusKey: string | null = null;
  private lastDefenseFocusKey: string | null = null;
  private cameraFollow: {
    kind: 'missile' | 'interceptor';
    id: string;
    lastPos: THREE.Vector3;
    chaseDir: THREE.Vector3;
    refSide: THREE.Vector3;
    chaseDist: number;
    chaseHeight: number;
    camYawDeg: number;
    camDist: number;
    camElev: number;
    camForwardMix: number;
    userOrbitOverride: boolean;
  } | null = null;
  private cameraGlide: {
    targetGoal: THREE.Vector3;
    offsetGoal: THREE.Vector3;
    remaining: number;
  } | null = null;
  private userKeyElevated = false;
  private zoomInPulse = 0;

  // Counters
  private missilesLaunched = 0;
  private interceptsCount = 0;
  private impactsCount = 0;

  // Aiming & Placement Previews
  private placementCursor: THREE.Mesh;
  private placementCursorGeo: THREE.BufferGeometry;
  private targetReticle: THREE.Group;
  private targetReticleSpin: THREE.Group;
  private previewArcLine: THREE.Line;
  private previewArcGeo: THREE.BufferGeometry;
  private previewArcPosAttr: THREE.BufferAttribute;
  private lastPreviewKey = '';
  private lastPreviewHover: { x: number; z: number } | null = null;

  // Input state
  private keys = new Set<string>();
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownTime = 0;
  private pointerDownId: number | null = null;
  private gestureHadMultiTouch = false;
  private touchPointers = new Map<number, { x: number; y: number }>();
  private twistState: { idA: number; idB: number; prevAngle: number; prevDist: number } | null = null;
  private twistAngularVel = 0;
  private camLagOffset = new THREE.Vector3();
  private prevCamBasePos = new THREE.Vector3();
  private hasPrevCamBase = false;
  private lastHoverRaycast = 0;
  private lastHoverClientX = -9999;
  private lastHoverClientY = -9999;
  private lastHoverTool: InteractionTool | null = null;
  private lastKeyFocusX = Number.NaN;
  private lastKeyFocusZ = Number.NaN;
  private lastKeyDirX = Number.NaN;
  private lastKeyDirY = Number.NaN;
  private lastKeyDirZ = Number.NaN;
  private lastHudSync = 0;
  private lastStatsSig = '';
  private lastTickTime = performance.now();
  private titleDemoTimer = 0.2;

  private frameId = 0;
  private disposed = false;
  private onStatsChange: (stats: SimulationStats) => void;
  private onCountryLabelsChange?: (labels: ProjectedCountryLabel[]) => void;
  private lastEmittedLabelSig = '';
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialMode: 'title' | 'playing',
    onStatsChange: (stats: SimulationStats) => void,
    onCountryLabelsChange?: (labels: ProjectedCountryLabel[]) => void
  ) {
    this.container = container;
    this.gameMode = initialMode;
    this.onStatsChange = onStatsChange;
    this.onCountryLabelsChange = onCountryLabelsChange;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileDevice = detectMobileDevice({
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
      screenWidth: typeof window !== 'undefined' ? window.screen?.width || container.clientWidth : container.clientWidth,
      screenHeight: typeof window !== 'undefined' ? window.screen?.height || container.clientHeight : container.clientHeight,
    });

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.currentWidth = width;
    this.currentHeight = height;

    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const initProfile = computeQualityPresetProfile(
      this.graphicsQuality,
      this.isMobileDevice,
      rawDpr,
      this.isSoftwareGl
    );
    this.adaptivePerf = createAdaptivePerfState(
      initProfile.targetDpr,
      initProfile.minAdaptiveDpr,
      initProfile.bloomOn,
      initProfile.vfxScale
    );
    this.shadowsWanted = initProfile.shadowsOn;
    this.adaptiveCloudLimit = initProfile.cloudLimit;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(initProfile.targetDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = initProfile.shadowsOn;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.tabIndex = -1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#4f93d4');
    this.scene.fog = new THREE.FogExp2('#bad9f0', 0.000075);

    // Mandatory studio environment reflections (keeps metallic hardware crisp)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(52, width / height, 3.0, 520000);
    this.camera.position.set(-1080, 340, 740);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.055;
    this.controls.rotateSpeed = 0.85;
    this.controls.maxPolarAngle = Math.PI * 0.96;
    this.controls.minPolarAngle = 0.04;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 112000;
    this.controls.zoomSpeed = 1.65;
    this.controls.panSpeed = 1.15;
    this.controls.screenSpacePanning = false;
    this.controls.target.set(-30, 20, 25);
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    this.setupAtmosphereAndLighting();

    const maxAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      initProfile.maxAnisotropy
    );
    this.coastalEnvGroup = new THREE.Group();
    this.coastalEnvGroup.name = 'coastal_island_world';
    this.scene.add(this.coastalEnvGroup);
    const world = buildWorldEnvironment(this.coastalEnvGroup, maxAniso);
    this.worldEnv = world;
    this.radarDomes = world.radarDomes;

    this.vfx = new VfxManager(this.scene);
    const initIsMe = this.mapId === 'middle_east';
    this.coastalEnvGroup.visible = !initIsMe;
    this.vfx.setTerrainProvider(
      this.activeTerrainHeight,
      this.activeTerrainNormal,
      initIsMe ? ME_SEA_LEVEL : SEA_LEVEL
    );
    this.vfx.setStageImpactHandler((pos, surface, vel) => {
      soundEngine.playGroundImpact(pos, surface, vel, 0.38);
    });

    // Terrain-conforming placement ring & slope-aligned target reticle
    this.placementCursorGeo = buildTerrainRingGeometry(7.2, 9.6, 48);
    this.placementCursor = new THREE.Mesh(
      this.placementCursorGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.placementCursor.frustumCulled = false;
    this.placementCursor.visible = false;
    this.scene.add(this.placementCursor);

    const reticle = this.createTargetReticle();
    this.targetReticle = reticle.root;
    this.targetReticleSpin = reticle.spinGroup;
    this.targetReticle.visible = false;
    this.scene.add(this.targetReticle);

    // Live ballistic preview trajectory arc (fixed 64-vertex buffer avoids resize warnings)
    this.previewArcGeo = new THREE.BufferGeometry();
    this.previewArcPosAttr = new THREE.BufferAttribute(new Float32Array(64 * 3), 3);
    this.previewArcPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.previewArcGeo.setAttribute('position', this.previewArcPosAttr);
    this.previewArcGeo.setDrawRange(0, 0);
    this.previewArcLine = new THREE.Line(
      this.previewArcGeo,
      new THREE.LineDashedMaterial({
        color: '#f59e0b',
        dashSize: 18,
        gapSize: 10,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.previewArcLine.frustumCulled = false;
    this.previewArcLine.visible = false;
    this.scene.add(this.previewArcLine);

    // Post-processing MSAA + Crisp Thresholded Bloom on hardware GPUs (bypassed cleanly on software WebGL)
    if (!this.isSoftwareGl) {
      const msaaSamples = Math.min(4, this.renderer.capabilities.maxSamples || 4);
      const renderTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      });
      this.composer = new EffectComposer(this.renderer, renderTarget);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.04,
        0.22,
        1.48
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    if (initIsMe) {
      this.middleEastMgr = new MiddleEastTerrainManager(this.scene, maxAniso);
      this.middleEastMgr.setVisible(true);
      this.middleEastMgr.setShowCountryBorders(this.showCountryBorders);
      this.camera.far = 1600000;
      this.camera.updateProjectionMatrix();
      this.controls.maxDistance = 120000;
      this.skyDome.scale.setScalar(3.4);
      this.starField.scale.setScalar(3.4);
      this.cloudUniforms.uCloudOriginXZ.value.set(ME_RIYADH_CENTER.x, ME_RIYADH_CENTER.z);
    }

    this.resetZoneIntegrity();
    this.applyGraphicsQuality(this.graphicsQuality, false);

    // Seed initial tactical scenario
    this.seedInitialDeployment();

    if (initIsMe && this.middleEastMgr) {
      void this.middleEastMgr.ensureInitialized(this.camera).then(() => {
        if (!this.disposed && this.mapId === 'middle_east') {
          this.resnapDeployedUnitsToTerrain();
          this.middleEastMgr?.forceRefreshAtCamera(this.camera);
          this.emitStats(true);
        }
      });
    }

    if (!this.isSoftwareGl) {
      this.vfx.prewarmShaders(this.renderer, this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (initialMode === 'title') {
      if (initIsMe) {
        const initAngle = 2.15;
        this.camera.position.set(
          Math.cos(initAngle) * 35000 + 1200,
          18500,
          Math.sin(initAngle) * 35000 - 1400
        );
        this.camera.lookAt(1200, 120, -1400);
      } else {
        const initAngle = 2.45;
        this.camera.position.set(
          Math.cos(initAngle) * 1580 + 40,
          450,
          Math.sin(initAngle) * 1580 - 30
        );
        this.camera.lookAt(20, 32, 0);
      }
    }

    if (typeof window !== 'undefined') {
      (window as unknown as { __SKY_GET_PERF__?: () => PerformanceSnapshot }).__SKY_GET_PERF__ =
        () => this.getPerformanceSnapshot();
    }

    this.emitStats(true);
    this.lastTickTime = performance.now();
    this.scheduleNextFrame();
  }

  public getPerformanceSnapshot(): PerformanceSnapshot {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      dpr: this.renderer.getPixelRatio(),
      quality: this.graphicsQuality,
      isMobile: this.isMobileDevice,
      avgFrameMs: Math.round(this.adaptivePerf.emaFrameMs * 100) / 100,
      adaptiveTier: this.adaptivePerf.tierLevel,
    };
  }

  private setupAtmosphereAndLighting(): void {
    // 1. Multi-layer Atmospheric Sky Dome (Rayleigh day/twilight/night + Solar/Cratered Lunar disc + Curved Orbital Space Limb)
    const skyGeo = new THREE.SphereGeometry(300000, 48, 28);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#11386b') },
        midColor: { value: new THREE.Color('#2f6da8') },
        horizonColor: { value: new THREE.Color('#76a5cd') },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() },
        moonDir: { value: new THREE.Vector3(-0.4, -0.7, 0.4).normalize() },
        sunColor: { value: new THREE.Color('#ffeed8') },
        daylightFactor: { value: 1.0 },
        twilightFactor: { value: 0.0 },
        limbGlowIntensity: { value: 0.0 },
        uSpaceBlend: { value: 0.0 },
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vWorldPos;
        void main() {
          vWorldPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 moonDir;
        uniform vec3 sunColor;
        uniform float daylightFactor;
        uniform float twilightFactor;
        uniform float limbGlowIntensity;
        uniform float uSpaceBlend;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;

          // Troposphere -> Stratosphere gradient
          vec3 atmoCol = mix(horizonColor, midColor, smoothstep(-0.04, 0.16, h));
          atmoCol = mix(atmoCol, topColor, smoothstep(0.16, 0.62, h));

          // Orbital transition: horizon dips along curved ocean limb into pitch-black starry void
          float limbDip = -uSpaceBlend * 0.095;
          float hRel = h - limbDip;
          float spaceVoidMask = smoothstep(-0.01, 0.065, hRel);
          vec3 spaceBg = mix(horizonColor * 0.25, topColor, spaceVoidMask);
          // Darken sky dome below dipping planetary limb in space so curved Earth edge pops sharply
          float subLimbDark = smoothstep(0.0, -0.08, hRel);
          spaceBg = mix(spaceBg, vec3(0.002, 0.007, 0.02), subLimbDark * 0.94);

          vec3 col = mix(atmoCol, spaceBg, uSpaceBlend);

          // Thin luminous Rayleigh atmospheric shell wrapping the curved Earth limb
          float thinShell = exp(-pow((hRel - 0.005) * 48.0, 2.0));
          float outerHalo = exp(-pow(max(0.0, hRel) * 18.0, 2.0));
          vec3 limbCol = mix(vec3(0.10, 0.30, 0.65), vec3(0.32, 0.74, 1.0), max(0.24, daylightFactor));
          vec3 limbTwilight = mix(limbCol, vec3(0.92, 0.45, 0.25), twilightFactor * 0.55);
          col += limbTwilight * (thinShell * 0.85 + outerHalo * 0.22) * limbGlowIntensity;

          float horizonVis = smoothstep(limbDip - 0.05, limbDip + 0.06, h);

          // Solar disc & scatter halo (strictly tracks sunDir; fades smoothly when sun sets below horizon)
          vec3 sDir = normalize(sunDir);
          float sunVis = smoothstep(-0.09, 0.07, sDir.y) * horizonVis;
          float sunDot = max(0.0001, dot(dir, sDir));
          float sunHalo = pow(sunDot, mix(18.0, 42.0, max(daylightFactor, uSpaceBlend))) * (0.18 + twilightFactor * 0.38) * (1.0 - uSpaceBlend * 0.55);
          float sunDisc = smoothstep(0.99945, 0.99978, sunDot) * 1.15;
          vec3 solarCol = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.95, 0.84), smoothstep(-0.02, 0.35, sDir.y));
          col += solarCol * (sunHalo + sunDisc) * sunVis;

          // Silver-cratered Moon disc & cool night halo (strictly tracks opposing moonDir)
          vec3 mDir = normalize(moonDir);
          float moonVis = smoothstep(-0.09, 0.07, mDir.y) * horizonVis * (1.0 - daylightFactor * 0.62);
          float moonDot = max(0.0001, dot(dir, mDir));
          float moonHalo = pow(moonDot, 52.0) * 0.22 * (1.0 - uSpaceBlend * 0.45);
          float moonDisc = smoothstep(0.99958, 0.99982, moonDot);
          vec3 moonRefUp = abs(mDir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 mRight = normalize(cross(moonRefUp, mDir));
          vec3 mUp = cross(mDir, mRight);
          float mx = dot(dir - mDir, mRight) * 34.0;
          float my = dot(dir - mDir, mUp) * 34.0;
          float craters = 0.84 + 0.16 * sin(mx * 5.2 + cos(my * 4.4)) * cos(my * 6.1 - sin(mx * 3.8));
          vec3 lunarCol = vec3(0.84, 0.90, 1.0) * craters;
          col += (lunarCol * moonDisc * 1.05 + vec3(0.45, 0.62, 0.92) * moonHalo) * moonVis;

          gl_FragColor = vec4(col, 1.0);
          #include <logdepthbuf_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    // 2. High-altitude Starfield (visible at night and emerges down to curved limb in space)
    const starCount = 1900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(-0.08 + Math.random() * 1.08);
      const r = 280000;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: '#dce6ff',
      size: 98.0,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMat);
    this.starField.frustumCulled = false;
    this.starField.renderOrder = 1;
    this.scene.add(this.starField);

    // 3. GPU-Instanced Volumetric Multi-Puff Tropospheric Cumulus & Stratocumulus Deck (0 per-frame CPU overhead)
    const clouds = generateTroposphericClouds(
      420,
      10,
      getTerrainHeight
    );
    const cloudCount = clouds.length;
    this.maxCloudCount = cloudCount;
    const cloudTex = createVolumetricCloudTexture();
    const cloudGeo = new THREE.PlaneGeometry(1, 1);

    const cloudPosSpeed = new Float32Array(cloudCount * 4);
    const cloudScaleRotAlpha = new Float32Array(cloudCount * 4);
    for (let i = 0; i < cloudCount; i++) {
      const c = clouds[i];
      const i4 = i * 4;
      cloudPosSpeed[i4] = c.x;
      cloudPosSpeed[i4 + 1] = c.y;
      cloudPosSpeed[i4 + 2] = c.z;
      cloudPosSpeed[i4 + 3] = c.speed;

      cloudScaleRotAlpha[i4] = c.sx;
      cloudScaleRotAlpha[i4 + 1] = c.sy;
      cloudScaleRotAlpha[i4 + 2] = c.rot;
      cloudScaleRotAlpha[i4 + 3] = c.baseAlpha;
    }

    cloudGeo.setAttribute('aCloudPosSpeed', new THREE.InstancedBufferAttribute(cloudPosSpeed, 4));
    cloudGeo.setAttribute(
      'aCloudScaleRotAlpha',
      new THREE.InstancedBufferAttribute(cloudScaleRotAlpha, 4)
    );

    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      color: '#ffffff',
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cloudMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCloudSunCol = this.cloudUniforms.uCloudSunCol;
      shader.uniforms.uCloudShadowCol = this.cloudUniforms.uCloudShadowCol;
      shader.uniforms.uCloudAlpha = this.cloudUniforms.uCloudAlpha;
      shader.uniforms.uCloudWindDrift = this.cloudUniforms.uCloudWindDrift;
      shader.uniforms.uCloudCurvature = this.cloudUniforms.uCloudCurvature;
      shader.uniforms.uCloudOriginXZ = this.cloudUniforms.uCloudOriginXZ;
      shader.uniforms.uCloudBaseBoost = this.cloudUniforms.uCloudBaseBoost;
      shader.uniforms.uCloudScaleBoost = this.cloudUniforms.uCloudScaleBoost;
      shader.uniforms.uCloudLatticeScale = this.cloudUniforms.uCloudLatticeScale;
      shader.uniforms.uCloudSunDir = this.cloudUniforms.uCloudSunDir;

      shader.vertexShader =
        `uniform vec2 uCloudWindDrift;
        uniform float uCloudCurvature;
        uniform vec2 uCloudOriginXZ;
        uniform float uCloudBaseBoost;
        uniform float uCloudScaleBoost;
        uniform float uCloudLatticeScale;
        uniform float uCloudAlpha;
        uniform vec3 uCloudSunDir;
        attribute vec4 aCloudPosSpeed;
        attribute vec4 aCloudScaleRotAlpha;
        varying vec2 vCloudUv;
        varying float vCloudFadeMix;
        varying float vCloudDist;
        varying float vCloudSilver;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float latCell = 106000.0 * uCloudLatticeScale;
          float latHalf = latCell * 0.5;
          vec2 worldAnchor = (aCloudPosSpeed.xz - vec2(6800.0, 0.0)) * uCloudLatticeScale + uCloudWindDrift * aCloudPosSpeed.w;
          vec2 relCenter = mod(worldAnchor - uCloudOriginXZ + latHalf, latCell) - latHalf;
          vec3 cloudCenter = vec3(
            uCloudOriginXZ.x + relCenter.x,
            aCloudPosSpeed.y + uCloudBaseBoost,
            uCloudOriginXZ.y + relCenter.y
          );

          float rCloudCurve = length(cloudCenter.xz);
          float cloudCurveExcess = max(0.0, rCloudCurve - 44000.0);
          cloudCenter.y -= uCloudCurvature * (cloudCurveExcess * cloudCurveExcess) * 0.0000012;

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float qx = position.x * aCloudScaleRotAlpha.x * uCloudScaleBoost;
          float qy = position.y * aCloudScaleRotAlpha.y * uCloudScaleBoost;
          float cRot = cos(aCloudScaleRotAlpha.z);
          float sRot = sin(aCloudScaleRotAlpha.z);
          float rx = qx * cRot - qy * sRot;
          float ry = qx * sRot + qy * cRot;

          transformed = cloudCenter + camRight * rx + camUp * ry;
          vCloudUv = uv;

          vec3 toCloudDelta = cloudCenter - cameraPosition;
          float toCloudLen = length(toCloudDelta);
          vec3 toCloudDir = toCloudLen > 0.01 ? toCloudDelta / toCloudLen : vec3(0.0, 1.0, 0.0);
          vCloudSilver = pow(max(0.0001, dot(toCloudDir, normalize(uCloudSunDir))), 3.5);

          float puffHalf = max(aCloudScaleRotAlpha.x, aCloudScaleRotAlpha.y) * uCloudScaleBoost * 0.5;
          float minCamDist = max(160.0, puffHalf * 1.4);
          float proxFade = smoothstep(minCamDist * 0.55, minCamDist * 1.55, toCloudLen);
          float wrapFade = 1.0 - smoothstep(latHalf * 0.78, latHalf * 0.96, length(relCenter));
          float camAboveTropo = smoothstep(565.0 + uCloudBaseBoost, 760.0 + uCloudBaseBoost, cameraPosition.y);
          float horizonSafety = 1.0 - camAboveTropo * smoothstep(-5.0, 42.0, cloudCenter.y - cameraPosition.y);
          vCloudFadeMix = aCloudScaleRotAlpha.w * proxFade * wrapFade * horizonSafety;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vCloudDist = length(mvPosition.xyz);`
        )
        .replace(
          '#include <fog_vertex>',
          `#include <fog_vertex>
          if (vCloudFadeMix * uCloudAlpha <= 0.005) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`
        );
      shader.fragmentShader =
        `uniform vec3 uCloudSunCol;
        uniform vec3 uCloudShadowCol;
        uniform float uCloudAlpha;
        varying vec2 vCloudUv;
        varying float vCloudFadeMix;
        varying float vCloudDist;
        varying float vCloudSilver;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float domeLight = smoothstep(0.12, 0.88, vCloudUv.y);
        vec3 cloudShaded = mix(uCloudShadowCol, uCloudSunCol, domeLight);
        cloudShaded += uCloudSunCol * vCloudSilver * (0.16 + 0.24 * domeLight);
        gl_FragColor.rgb *= cloudShaded;
        float nearFade = smoothstep(45.0, 260.0, vCloudDist);
        float cloudDistFade = 1.0 - smoothstep(95000.0, 175000.0, vCloudDist);
        gl_FragColor.a *= uCloudAlpha * vCloudFadeMix * nearFade * cloudDistFade;
        if (gl_FragColor.a <= 0.004) discard;`
      );
    };

    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, this.cloudMat, cloudCount);
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.renderOrder = 1;
    _cloudIdentity.identity();
    for (let i = 0; i < cloudCount; i++) {
      this.cloudMesh.setMatrixAt(i, _cloudIdentity);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.cloudMesh.count = Math.min(this.activeCloudCount, cloudCount);
    this.scene.add(this.cloudMesh);

    // 4. Calibrated 3-point Atmospheric Lighting (updated dynamically by atmosphere solver)
    this.hemiLight = new THREE.HemisphereLight('#8ec7fa', '#544c3d', 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff4e2', 2.4);
    this.keyLight.position.set(900, 1400, -620);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 50;
    this.keyLight.shadow.camera.far = 5200;
    const d = 1900;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight('#b6dcff', 0.5);
    this.rimLight.position.set(-800, 260, 620);
    this.scene.add(this.rimLight);
  }

  private updateAtmosphere(dt: number): void {
    if (this.timeOfDay === 'dynamic' && (!this.simPaused || this.gameMode === 'title')) {
      this.dynamicClockSeconds += dt;
    }

    const atmo = computeAtmosphereState(
      this.timeOfDay,
      this.dynamicClockSeconds,
      this.camera.position.y
    );

    this.currentLayerId = atmo.layerId;
    this.currentLayerNameAr = atmo.layerNameAr;
    this.currentLayerNameEn = atmo.layerNameEn;
    this.currentDisplayAltitudeKm = atmo.displayAltitudeKm;
    this.currentDaylightFactor = atmo.daylightFactor;
    this.currentTrailBrightness = atmo.trailBrightness;

    // Sky uniforms
    this.skyMat.uniforms.topColor.value.setRGB(atmo.skyTop.r, atmo.skyTop.g, atmo.skyTop.b);
    this.skyMat.uniforms.midColor.value.setRGB(atmo.skyMid.r, atmo.skyMid.g, atmo.skyMid.b);
    this.skyMat.uniforms.horizonColor.value.setRGB(atmo.skyHorizon.r, atmo.skyHorizon.g, atmo.skyHorizon.b);
    this.skyMat.uniforms.sunDir.value.set(atmo.sunDir.x, atmo.sunDir.y, atmo.sunDir.z);
    this.skyMat.uniforms.moonDir.value.set(atmo.moonDir.x, atmo.moonDir.y, atmo.moonDir.z);
    this.skyMat.uniforms.sunColor.value.setRGB(atmo.sunColor.r, atmo.sunColor.g, atmo.sunColor.b);
    this.skyMat.uniforms.daylightFactor.value = atmo.daylightFactor;
    this.skyMat.uniforms.twilightFactor.value = atmo.twilightFactor;
    this.skyMat.uniforms.limbGlowIntensity.value = atmo.limbGlowIntensity;
    this.skyMat.uniforms.uSpaceBlend.value = atmo.spaceBlend;

    // Keep camera.near steady during camera motion (logarithmicDepthBuffer guarantees crisp depth from 0.8m to 520km)
    const desiredNear = this.cameraFollow ? 0.85 : 2.0;
    if (Math.abs(desiredNear - this.lastCameraNear) > 0.1) {
      this.camera.near = desiredNear;
      this.camera.updateProjectionMatrix();
      this.lastCameraNear = desiredNear;
    }

    // Scene background & altitude-attenuated fog (keep Middle East continental visibility crisp without milky haze)
    const bgMix = Math.min(1, atmo.spaceBlend * 0.92);
    (this.scene.background as THREE.Color).setRGB(
      atmo.skyHorizon.r * (1 - bgMix) + atmo.skyTop.r * bgMix,
      atmo.skyHorizon.g * (1 - bgMix) + atmo.skyTop.g * bgMix,
      atmo.skyHorizon.b * (1 - bgMix) + atmo.skyTop.b * bgMix
    );
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setRGB(atmo.fogColor.r, atmo.fogColor.g, atmo.fogColor.b);
    fog.density =
      this.mapId === 'middle_east'
        ? atmo.fogDensity * 0.025
        : atmo.fogDensity * 0.65;

    // 3-point lights (anchor directional shadow frustum to camera view target, texel-snapped to eliminate shimmer)
    const texelStep = 4;
    const focusX = Math.round(this.controls.target.x / texelStep) * texelStep;
    const focusZ = Math.round(this.controls.target.z / texelStep) * texelStep;
    if (
      focusX !== this.lastKeyFocusX ||
      focusZ !== this.lastKeyFocusZ ||
      Math.abs(atmo.keyLightDir.x - this.lastKeyDirX) > 1e-4 ||
      Math.abs(atmo.keyLightDir.y - this.lastKeyDirY) > 1e-4 ||
      Math.abs(atmo.keyLightDir.z - this.lastKeyDirZ) > 1e-4
    ) {
      this.lastKeyFocusX = focusX;
      this.lastKeyFocusZ = focusZ;
      this.lastKeyDirX = atmo.keyLightDir.x;
      this.lastKeyDirY = atmo.keyLightDir.y;
      this.lastKeyDirZ = atmo.keyLightDir.z;
      this.keyLight.target.position.set(focusX, 0, focusZ);
      this.keyLight.position.set(
        focusX + atmo.keyLightDir.x * 1900,
        atmo.keyLightDir.y * 1900,
        focusZ + atmo.keyLightDir.z * 1900
      );
      this.rimLight.position.set(
        focusX - atmo.keyLightDir.x * 900,
        260,
        focusZ - atmo.keyLightDir.z * 900
      );
    }
    this.keyLight.color.setRGB(atmo.sunColor.r, atmo.sunColor.g, atmo.sunColor.b);
    this.keyLight.intensity = atmo.sunIntensity;
    const wantKeyShadow =
      this.shadowsWanted &&
      !this.isSoftwareGl &&
      !(this.mapId === 'middle_east' && this.camera.position.y > 3800);
    if (this.keyLight.castShadow !== wantKeyShadow) {
      this.keyLight.castShadow = wantKeyShadow;
    }

    const flashBoost = this.vfx.getExplosionFlashBoost();
    this.hemiLight.color.setRGB(atmo.hemiSkyColor.r, atmo.hemiSkyColor.g, atmo.hemiSkyColor.b);
    this.hemiLight.groundColor.setRGB(atmo.hemiGroundColor.r, atmo.hemiGroundColor.g, atmo.hemiGroundColor.b);
    this.hemiLight.intensity = atmo.hemiIntensity + flashBoost * 0.14;

    this.rimLight.color.setRGB(atmo.rimColor.r, atmo.rimColor.g, atmo.rimColor.b);
    this.rimLight.intensity = atmo.rimIntensity;

    // Stars & GPU-Driven Tropospheric Volumetric Cloud Deck (tracks camera across full continent)
    this.starMat.opacity = atmo.starOpacity;
    this.starField.visible = atmo.starOpacity > 0.015;
    if (dt > 0) {
      this.cloudWindDrift.x += this.wind.x * dt;
      this.cloudWindDrift.y += this.wind.z * dt;
    }
    const isMeClouds = this.mapId === 'middle_east';
    this.cloudUniforms.uCloudOriginXZ.value.set(this.camera.position.x, this.camera.position.z);
    this.cloudUniforms.uCloudBaseBoost.value = isMeClouds ? 195.0 : 0.0;
    this.cloudUniforms.uCloudScaleBoost.value = isMeClouds ? 1.85 : 1.24;
    this.cloudUniforms.uCloudLatticeScale.value = isMeClouds ? 1.05 : 0.54;
    this.cloudUniforms.uCloudSunDir.value.set(atmo.sunDir.x, atmo.sunDir.y, atmo.sunDir.z);
    const meCloudAlpha = isMeClouds
      ? (0.14 + Math.max(atmo.daylightFactor, atmo.twilightFactor * 0.75) * 0.24) *
        (1 - Math.min(1, Math.max(0, (this.camera.position.y - 34000) / 36000)))
      : atmo.cloudOpacity;
    const effectiveCloudAlpha = isMeClouds ? Math.max(atmo.cloudOpacity * 0.55, meCloudAlpha) : atmo.cloudOpacity;
    this.cloudUniforms.uCloudAlpha.value = effectiveCloudAlpha;
    this.cloudUniforms.uCloudCurvature.value = atmo.spaceBlend;
    this.cloudUniforms.uCloudWindDrift.value.copy(this.cloudWindDrift);
    this.cloudMesh.visible = effectiveCloudAlpha > 0.008;
    if (this.cloudMesh.visible) {
      const sunR = Math.min(1, 0.22 + atmo.daylightFactor * 0.78 + atmo.twilightFactor * 0.28);
      const sunG = Math.min(1, 0.24 + atmo.daylightFactor * 0.75 + atmo.twilightFactor * 0.14);
      const sunB = Math.min(1, 0.32 + atmo.daylightFactor * 0.68);
      this.cloudUniforms.uCloudSunCol.value.setRGB(sunR, sunG, sunB);

      const shR = Math.min(1, 0.12 + atmo.daylightFactor * 0.56 + atmo.twilightFactor * 0.14);
      const shG = Math.min(1, 0.16 + atmo.daylightFactor * 0.58 + atmo.twilightFactor * 0.08);
      const shB = Math.min(1, 0.24 + atmo.daylightFactor * 0.62);
      this.cloudUniforms.uCloudShadowCol.value.setRGB(shR, shG, shB);

      this.cloudMesh.count = Math.min(this.activeCloudCount, this.maxCloudCount);
    }

    // City lights, ocean shader wave/sun/curvature uniforms, terrain altitude bump fade, building windows & streetlamps
    if (this.worldEnv && this.mapId === 'coastal_island') {
      const glow = atmo.cityGlowFactor;
      this.worldEnv.cityLight.intensity = 2200 * glow;
      this.worldEnv.buildingMat.emissiveIntensity = 0.40 * glow;
      this.worldEnv.glassTowerMat.emissiveIntensity = 0.34 * glow;
      this.worldEnv.roofMat.emissiveIntensity = 0.12 * glow;
      this.worldEnv.radomeMat.emissiveIntensity = 0.14 * glow;
      this.worldEnv.bulbMat.color.setRGB(
        0.38 + glow * 0.52,
        0.41 + glow * 0.36,
        0.46 + glow * 0.06
      );
      this.worldEnv.runwayLightMat.color.setRGB(
        0.45 + glow * 0.48,
        0.35 + glow * 0.36,
        0.18 + glow * 0.14
      );
      this.worldEnv.waterMat.envMapIntensity = 0.14 + atmo.daylightFactor * 0.28;
      if (this.worldEnv.waterMat.userData.uCurvature) {
        this.worldEnv.waterMat.userData.uCurvature.value = atmo.spaceBlend;
      }
      if (this.worldEnv.waterMat.userData.uTime) {
        this.worldEnv.waterMat.userData.uTime.value = performance.now() * 0.001;
      }
      if (this.worldEnv.waterMat.userData.uSunDir) {
        this.worldEnv.waterMat.userData.uSunDir.value.set(
          atmo.keyLightDir.x,
          atmo.keyLightDir.y,
          atmo.keyLightDir.z
        );
      }
      if (this.worldEnv.waterMat.userData.uDaylight) {
        this.worldEnv.waterMat.userData.uDaylight.value = atmo.daylightFactor;
      }
      const altFade = Math.max(0.28, 1 - Math.max(0, this.camera.position.y - 1200) / 8500);
      this.worldEnv.terrainMat.bumpScale = this.terrainBumpBase * altFade;
    }

    if (this.mapId === 'middle_east' && this.middleEastMgr) {
      if (!this.middleEastMgr.isReady() && !this.middleEastMgr.isLoading()) {
        void this.middleEastMgr.ensureInitialized(this.camera).then(() => {
          if (!this.disposed && this.mapId === 'middle_east') {
            this.resnapDeployedUnitsToTerrain();
            this.middleEastMgr?.forceRefreshAtCamera(this.camera);
            this.emitStats(true);
          }
        });
      }
      const labels = this.middleEastMgr.update(
        this.camera,
        this.currentWidth,
        this.currentHeight,
        atmo.daylightFactor,
        atmo.spaceBlend,
        atmo.keyLightDir,
        this.meWaterDetail,
        performance.now() * 0.001,
        this.language,
        atmo.skyHorizon
      );
      this.emitCountryLabelsIfChanged(labels);
    }

    this.scene.environmentIntensity = 0.06 + atmo.daylightFactor * 0.44;
    this.renderer.toneMappingExposure = atmo.exposure;
    if (this.bloomPass && this.useBloom) {
      this.bloomPass.strength = 0.03 + atmo.cityGlowFactor * 0.09 + flashBoost * 0.06;
    }
  }

  public setLanguage(lang: 'en' | 'ar'): void {
    if (this.language === lang) return;
    this.language = lang;
    this.lastEmittedLabelSig = '';
    if (this.mapId === 'middle_east' && this.middleEastMgr && this.showCountryBorders) {
      const labels = this.middleEastMgr.update(
        this.camera,
        this.currentWidth,
        this.currentHeight,
        this.currentDaylightFactor,
        0,
        { x: 0.4, y: 0.7, z: -0.4 },
        this.meWaterDetail,
        performance.now() * 0.001,
        this.language
      );
      this.emitCountryLabelsIfChanged(labels);
    }
  }

  private emitCountryLabelsIfChanged(labels: ProjectedCountryLabel[]): void {
    if (!this.onCountryLabelsChange) return;
    let sig = `${this.language}|`;
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i];
      sig += `${l.iso}:${l.x},${l.y},${l.fontSizePx}|`;
    }
    if (sig !== this.lastEmittedLabelSig) {
      this.lastEmittedLabelSig = sig;
      this.onCountryLabelsChange(labels);
    }
  }

  private activeTerrainHeight = (x: number, z: number): number =>
    this.mapId === 'middle_east' ? middleEastDemStore.getTerrainHeight(x, z) : getTerrainHeight(x, z);

  private activeTerrainNormal = (x: number, z: number): Vec3 =>
    this.mapId === 'middle_east' ? middleEastDemStore.getTerrainNormal(x, z) : getTerrainNormal(x, z);

  private activeTerrainSlope(x: number, z: number): number {
    return this.mapId === 'middle_east' ? middleEastDemStore.getTerrainSlope(x, z) : getTerrainSlope(x, z);
  }

  private activeIsValidLandPoint(x: number, z: number): boolean {
    return this.mapId === 'middle_east' ? middleEastDemStore.isValidLandPoint(x, z) : isValidLandPoint(x, z);
  }

  private activeSampleFootprintGround(x: number, z: number, radius: number) {
    return this.mapId === 'middle_east'
      ? middleEastDemStore.sampleFootprintGround(x, z, radius)
      : sampleFootprintGround(x, z, radius);
  }

  private activeSeaLevel(): number {
    return this.mapId === 'middle_east' ? ME_SEA_LEVEL : SEA_LEVEL;
  }

  private activeHalfX(): number {
    return this.mapId === 'middle_east' ? ME_HALF_X : WORLD_HALF_SIZE;
  }

  private activeHalfZ(): number {
    return this.mapId === 'middle_east' ? ME_HALF_Z : WORLD_HALF_SIZE;
  }

  private activeDefendedZones(): readonly DefendedZone[] {
    return this.mapId === 'middle_east' ? ME_DEFENDED_ZONES : DEFENDED_ZONES;
  }

  private activeCapitalCenter(): { x: number; z: number } {
    return this.mapId === 'middle_east' ? ME_RIYADH_CENTER : CITY_CENTER;
  }

  private activePresetDeployment() {
    return this.mapId === 'middle_east'
      ? getMiddleEastPresetDeployment(this.battlefieldPreset)
      : getBattlefieldPresetDeployment(this.battlefieldPreset);
  }

  private activeRadarRange(batteryType: BatteryKind): number {
    if (batteryType === 's400') {
      return this.mapId === 'middle_east' ? 38000 : S400_RADAR_RANGE;
    }
    if (batteryType === 'cram') {
      return this.mapId === 'middle_east' ? CRAM_ME_RANGE : CRAM_COASTAL_RANGE;
    }
    return this.mapId === 'middle_east' ? IRON_DOME_ME_RANGE : IRON_DOME_COASTAL_RANGE;
  }

  private activeVerticalRange(batteryType: BatteryKind): number {
    if (batteryType === 's400') {
      return this.mapId === 'middle_east' ? 42000 : 22000;
    }
    if (batteryType === 'cram') {
      return this.mapId === 'middle_east' ? CRAM_ME_VERT_RANGE : CRAM_COASTAL_VERT_RANGE;
    }
    return this.mapId === 'middle_east' ? IRON_DOME_ME_VERT_RANGE : IRON_DOME_COASTAL_VERT_RANGE;
  }

  private activeKatyushaMaxRange(): number {
    return this.mapId === 'middle_east' ? KATYUSHA_MAX_RANGE_ME : KATYUSHA_MAX_RANGE_COASTAL;
  }

  public getMapId(): MapId {
    return this.mapId;
  }

  public getShowCountryBorders(): boolean {
    return this.showCountryBorders;
  }

  public setShowCountryBorders(enabled: boolean): void {
    this.showCountryBorders = enabled;
    if (this.middleEastMgr) {
      this.middleEastMgr.setShowCountryBorders(enabled);
    }
    if (!enabled) {
      this.lastEmittedLabelSig = '';
      this.onCountryLabelsChange?.([]);
    }
    this.emitStats(true);
  }

  public setMapId(nextMapId: MapId, resetUnits = true): void {
    this.switchMap(nextMapId, resetUnits);
  }

  private switchMap(nextMapId: MapId, resetUnits = true): void {
    if (nextMapId === this.mapId) return;
    this.mapId = nextMapId;
    this.lastEmittedLabelSig = '';
    const isMe = nextMapId === 'middle_east';
    this.coastalEnvGroup.visible = !isMe;
    this.vfx.setTerrainProvider(
      this.activeTerrainHeight,
      this.activeTerrainNormal,
      isMe ? ME_SEA_LEVEL : SEA_LEVEL
    );

    if (isMe) {
      if (!this.middleEastMgr) {
        const initProfile = computeQualityPresetProfile(
          this.graphicsQuality,
          this.isMobileDevice,
          typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
          this.isSoftwareGl
        );
        this.middleEastMgr = new MiddleEastTerrainManager(
          this.scene,
          Math.min(this.renderer.capabilities.getMaxAnisotropy(), initProfile.maxAnisotropy)
        );
      }
      this.middleEastMgr.setVisible(true);
      this.middleEastMgr.setShowCountryBorders(this.showCountryBorders);
      this.camera.far = 1600000;
      this.camera.updateProjectionMatrix();
      this.controls.maxDistance = 120000;
      this.skyDome.scale.setScalar(3.4);
      this.starField.scale.setScalar(3.4);
      this.cloudUniforms.uCloudOriginXZ.value.set(ME_RIYADH_CENTER.x, ME_RIYADH_CENTER.z);

      if (this.gameMode === 'title') {
        const angle = this.titleTime * 0.045 + 2.15;
        const radius = 35000;
        this.camera.position.set(
          Math.cos(angle) * radius + 1200,
          18500,
          Math.sin(angle) * radius - 1400
        );
        this.camera.lookAt(1200, 120, -1400);
      } else {
        this.focusCameraOnCity();
      }

      void this.middleEastMgr.ensureInitialized(this.camera).then(() => {
        if (!this.disposed && this.mapId === 'middle_east') {
          this.resnapDeployedUnitsToTerrain();
          this.middleEastMgr?.forceRefreshAtCamera(this.camera);
          this.emitStats(true);
        }
      });
    } else {
      if (this.middleEastMgr) {
        this.middleEastMgr.setVisible(false);
        this.onCountryLabelsChange?.([]);
      }
      this.camera.far = 520000;
      this.camera.updateProjectionMatrix();
      this.controls.maxDistance = 112000;
      this.skyDome.scale.setScalar(1);
      this.starField.scale.setScalar(1);
      this.cloudUniforms.uCloudOriginXZ.value.set(6800, 0);

      if (this.gameMode === 'title') {
        const angle = this.titleTime * 0.065 + 2.45;
        const radius = 1580;
        this.camera.position.set(
          Math.cos(angle) * radius + 40,
          450 + Math.sin(this.titleTime * 0.2) * 55,
          Math.sin(angle) * radius - 30
        );
        this.camera.lookAt(20, 32, 0);
      } else {
        this.focusCameraOnCity();
      }
    }

    if (resetUnits) {
      this.resetBattlefield();
    } else {
      this.updateAtmosphere(0);
      this.emitStats(true);
    }
  }

  private resnapDeployedUnitsToTerrain(): void {
    const sea = this.activeSeaLevel();
    for (const b of this.batteries) {
      const bt = b.data.batteryType ?? 'iron_dome';
      const isS400 = bt === 's400';
      const isCram = bt === 'cram';
      const sample = this.activeSampleFootprintGround(
        b.data.position.x,
        b.data.position.z,
        isS400 ? 10.5 : isCram ? 8.0 : 7.5
      );
      const batY = Math.max(sample.avgY, Math.min(sample.minY + 5.5, sample.maxY - 0.15));
      b.data.position.y = batY;
      b.visual.group.position.set(b.data.position.x, batY, b.data.position.z);
      updateTerrainRingGeometry(
        b.visual.rangeRingGeo,
        b.data.radarRange - (isS400 ? 42 : isCram ? 14 : 10),
        b.data.radarRange,
        b.data.position.x,
        b.data.position.z,
        1.0,
        true,
        batY,
        this.activeTerrainHeight
      );
    }

    for (const l of this.launchers) {
      const sample = this.activeSampleFootprintGround(l.data.position.x, l.data.position.z, 4.5);
      l.data.position.y = sample.avgY;
      if (l.data.target) {
        l.data.target.y = Math.max(
          sea,
          this.activeTerrainHeight(l.data.target.x, l.data.target.z)
        );
      }
      if (l.data.salvoTarget) {
        l.data.salvoTarget.y = Math.max(
          sea,
          this.activeTerrainHeight(l.data.salvoTarget.x, l.data.salvoTarget.z)
        );
      }
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      this.applyLauncherTerrainPose(
        l.visual,
        l.data.position.x,
        sample.avgY,
        l.data.position.z,
        isKatyusha ? l.chassisYaw : l.data.yaw
      );
    }

    this.clampCameraAboveTerrain();
    this.updateAtmosphere(0);
    this.emitStats(true);
  }

  private createTargetReticle(): { root: THREE.Group; spinGroup: THREE.Group } {
    const root = new THREE.Group();
    const spinGroup = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(13, 16, 32),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    outer.rotation.x = -Math.PI / 2;

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 5.0, 24),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    inner.rotation.x = -Math.PI / 2;

    spinGroup.add(outer, inner);
    root.add(spinGroup);
    return { root, spinGroup };
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter}`;
  }

  private canPlaceUnitAt(x: number, z: number, batteryMinSpacing = 22): boolean {
    if (!this.activeIsValidLandPoint(x, z)) return false;
    if (this.activeTerrainSlope(x, z) > 0.38) return false;
    if (this.mapId === 'coastal_island') {
      if (isPointBlockedByLandmark(x, z)) return false;
      if (this.worldEnv && isPointNearRoad(this.worldEnv.roadSegments, x, z, 11.5)) return false;
    }
    for (const b of this.batteries) {
      const req = Math.max(batteryMinSpacing, b.data.batteryType === 's400' ? 28 : 22);
      if (Math.hypot(x - b.data.position.x, z - b.data.position.z) < req) return false;
    }
    for (const l of this.launchers) {
      if (Math.hypot(x - l.data.position.x, z - l.data.position.z) < 20) return false;
    }
    return true;
  }

  private seedInitialDeployment(): void {
    const deployment = getScenarioDeployment(
      this.scenarioId,
      this.mapId,
      this.battlefieldPreset
    );
    for (const b of deployment.batteries) {
      this.placeBatteryAt(b.x, b.z, true, b.batteryType);
    }
    for (const l of deployment.launchers) {
      const entry = this.placeLauncherAt(l.x, l.z, true, l.launcherType);
      if (entry && l.targetX !== undefined && l.targetZ !== undefined) {
        const tgt = this.resolveLauncherTarget(entry, {
          x: l.targetX,
          y: this.activeTerrainHeight(l.targetX, l.targetZ),
          z: l.targetZ,
        });
        entry.data.target = tgt;
        entry.data.yaw = Math.atan2(
          tgt.x - entry.data.position.x,
          tgt.z - entry.data.position.z
        );
        entry.chassisYaw = entry.data.yaw;
        entry.turretLocalYaw = 0;
        if (entry.visual.turretGroup) entry.visual.turretGroup.rotation.y = 0;
        this.applyLauncherTerrainPose(
          entry.visual,
          entry.data.position.x,
          entry.data.position.y,
          entry.data.position.z,
          entry.data.yaw
        );
      }
    }
  }

  public placeBatteryAt(
    x: number,
    z: number,
    silent = false,
    batteryType: BatteryKind = 'iron_dome'
  ): BatteryEntry | null {
    const isS400 = batteryType === 's400';
    const isCram = batteryType === 'cram';
    if (!silent && !this.canPlaceUnitAt(x, z, isS400 ? 28 : isCram ? 20 : 22)) return null;
    if (silent && !this.activeIsValidLandPoint(x, z)) return null;

    const sample = this.activeSampleFootprintGround(x, z, isS400 ? 10.5 : isCram ? 8.0 : 7.5);
    const y = Math.max(sample.avgY, Math.min(sample.minY + 5.5, sample.maxY - 0.15));
    const maxAmmo = isS400 ? 4 : isCram ? 1550 : 20;
    const maxHp = getDefaultBatteryMaxHp(batteryType);
    const radarRange = this.activeRadarRange(batteryType);
    const verticalRange = this.activeVerticalRange(batteryType);
    const initYaw = isS400 ? -Math.PI * 0.18 : isCram ? -Math.PI * 0.45 : -Math.PI * 0.5;
    const data: IronDomeBattery = {
      id: this.nextId(isS400 ? 's400' : isCram ? 'cram' : 'bat'),
      batteryType,
      position: { x, y, z },
      ammo: maxAmmo,
      maxAmmo,
      hp: maxHp,
      maxHp,
      destroyed: false,
      reloadTimer: 0,
      fireCooldown: 0,
      radarRange,
      verticalRange,
      turretYaw: initYaw,
      turretPitch: isCram ? 0.34 : undefined,
      nextTubeIndex: 0,
      autoIntercept: true,
      lockedTargetId: null,
      cramBurstTimer: 0,
      cramBurstPause: 0,
      cramFireAcc: 0,
      cramBarrelSpin: 0,
    };

    const visual = isS400
      ? buildS400BatteryMesh()
      : isCram
        ? buildCramBatteryMesh()
        : buildIronDomeBatteryMesh();
    visual.group.position.set(x, y, z);
    if (isS400 || isCram) {
      visual.turret.rotation.y = initYaw;
    }
    if (isCram) {
      visual.podGroup.rotation.x = -0.34;
    }
    // Update terrain-conforming range ring in local coordinates around (x, z)
    updateTerrainRingGeometry(
      visual.rangeRingGeo,
      radarRange - (isS400 ? 42 : isCram ? 14 : 10),
      radarRange,
      x,
      z,
      1.0,
      true,
      y,
      this.activeTerrainHeight
    );
    visual.rangeRing.visible = this.defenseRingsVisible;
    visual.proxyCollider.userData = { entityType: 'battery', entityId: data.id };
    this.scene.add(visual.group);

    const entry: BatteryEntry = {
      data,
      visual,
      podRecoil: 0,
      canisterLidAngles: isS400 ? [0, 0, 0, 0] : undefined,
    };
    this.batteries.push(entry);
    if (!silent) {
      soundEngine.playUiPing(isS400 ? 460 : isCram ? 620 : 540);
      this.emitStats(true);
    }
    return entry;
  }

  private applyLauncherTerrainPose(visual: LauncherVisual, x: number, y: number, z: number, yaw: number): void {
    const n = this.activeTerrainNormal(x, z);
    _terrainNorm.set(n.x, n.y, n.z).normalize();
    // Clamp tilt to <= 12° so vehicle hugs slopes naturally without awkward leaning
    const maxTilt = 0.21;
    const angle = _worldUp.angleTo(_terrainNorm);
    if (angle > maxTilt) {
      _terrainNorm.lerpVectors(_worldUp, _terrainNorm, maxTilt / angle).normalize();
    }
    _tiltQuat.setFromUnitVectors(_worldUp, _terrainNorm);
    _yawQuat.setFromAxisAngle(_worldUp, yaw);
    visual.group.position.set(x, y, z);
    visual.group.quaternion.copy(_tiltQuat).multiply(_yawQuat);

    // Keep selection ring & cooldown progress ring conformed around terrain height
    const selPosAttr = visual.selectionRingGeo.attributes.position as THREE.BufferAttribute;
    const cdPosAttr = visual.cooldownRingGeo.attributes.position as THREE.BufferAttribute;
    const segments = selPosAttr.count / 2 - 1;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const sea = this.activeSeaLevel();
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const lx = Math.cos(theta);
      const lz = Math.sin(theta);

      for (let edge = 0; edge < 2; edge++) {
        const sr = edge === 0 ? 6.8 : 8.3;
        const srx = lx * sr;
        const srz = lz * sr;
        const swx = x + srx * cosYaw + srz * sinYaw;
        const swz = z - srx * sinYaw + srz * cosYaw;
        const swy = Math.max(sea, this.activeTerrainHeight(swx, swz)) + 0.65;
        selPosAttr.setXYZ(i * 2 + edge, srx, swy - y, srz);

        const cr = edge === 0 ? 5.1 : 6.1;
        const crx = lx * cr;
        const crz = lz * cr;
        const cwx = x + crx * cosYaw + crz * sinYaw;
        const cwz = z - crx * sinYaw + crz * cosYaw;
        const cwy = Math.max(sea, this.activeTerrainHeight(cwx, cwz)) + 0.6;
        cdPosAttr.setXYZ(i * 2 + edge, crx, cwy - y, crz);
      }
    }
    selPosAttr.needsUpdate = true;
    visual.selectionRingGeo.computeBoundingSphere();
    cdPosAttr.needsUpdate = true;
    visual.cooldownRingGeo.computeBoundingSphere();
  }

  private updateLauncherKinematics(entry: LauncherEntry, dt: number): void {
    const { data, visual } = entry;
    const isKatyusha = (data.launcherType ?? 'ballistic') === 'katyusha';

    if (isKatyusha) {
      const targetElevation =
        data.ammo === 0 && data.fireCooldown > 3.2
          ? -0.18
          : data.target
            ? -(0.72 + Math.min(0.16, Math.hypot(data.target.x - data.position.x, data.target.z - data.position.z) / Math.max(1, this.activeKatyushaMaxRange()) * 0.14))
            : -0.78;
      const desiredTurretYaw = Math.atan2(
        Math.sin(data.yaw - entry.chassisYaw),
        Math.cos(data.yaw - entry.chassisYaw)
      );
      const yawDiff = Math.atan2(
        Math.sin(desiredTurretYaw - entry.turretLocalYaw),
        Math.cos(desiredTurretYaw - entry.turretLocalYaw)
      );
      const desiredStab = data.ammo === 0 && data.fireCooldown > 3.2 ? 0.0 : 1.0;

      let activeBlasts = false;
      if (entry.tubeBlastAges && visual.tubeBlastRings) {
        for (let t = 0; t < visual.tubeBlastRings.length; t++) {
          if (entry.tubeBlastAges[t] > 0) {
            activeBlasts = true;
            entry.tubeBlastAges[t] = Math.max(0, entry.tubeBlastAges[t] - dt);
            const ratio = entry.tubeBlastAges[t] / 0.28;
            const ring = visual.tubeBlastRings[t];
            (ring.material as THREE.MeshBasicMaterial).opacity = ratio * 0.92;
            ring.scale.setScalar(1.0 + (1 - ratio) * 1.45);
          } else {
            const ring = visual.tubeBlastRings[t];
            const mat = ring.material as THREE.MeshBasicMaterial;
            if (mat.opacity > 0) mat.opacity = 0;
          }
        }
      }

      const step = Math.min(0.035, Math.max(0.001, dt));
      const needsMotion =
        activeBlasts ||
        Math.abs(yawDiff) > 1e-3 ||
        Math.abs(desiredStab - entry.stabilizerOpen) > 1e-3 ||
        Math.abs(entry.suspHeave) > 1e-4 ||
        Math.abs(entry.suspHeaveVel) > 1e-4 ||
        Math.abs(entry.suspPitch) > 1e-4 ||
        Math.abs(entry.suspPitchVel) > 1e-4 ||
        Math.abs(entry.suspRoll) > 1e-4 ||
        Math.abs(entry.suspRollVel) > 1e-4 ||
        Math.abs(entry.rackRecoil) > 1e-4 ||
        Math.abs(entry.rackRecoilVel) > 1e-4 ||
        Math.abs(targetElevation - entry.railPitch) > 1e-3;

      if (!needsMotion) {
        return;
      }

      // 3-DOF damped spring suspension + firing rack longitudinal recoil + turntable slewing
      const heaveAcc = -145 * entry.suspHeave - 11.5 * entry.suspHeaveVel;
      const pitchAcc = -120 * entry.suspPitch - 9.8 * entry.suspPitchVel;
      const rollAcc = -135 * entry.suspRoll - 9.5 * entry.suspRollVel;
      const recoilAcc = -195 * entry.rackRecoil - 14.5 * entry.rackRecoilVel;

      entry.suspHeaveVel += heaveAcc * step;
      entry.suspHeave = Math.max(-0.34, Math.min(0.24, entry.suspHeave + entry.suspHeaveVel * step));
      entry.suspPitchVel += pitchAcc * step;
      entry.suspPitch = Math.max(-0.14, Math.min(0.14, entry.suspPitch + entry.suspPitchVel * step));
      entry.suspRollVel += rollAcc * step;
      entry.suspRoll = Math.max(-0.14, Math.min(0.14, entry.suspRoll + entry.suspRollVel * step));
      entry.rackRecoilVel += recoilAcc * step;
      entry.rackRecoil = Math.max(-0.12, Math.min(0.45, entry.rackRecoil + entry.rackRecoilVel * step));

      entry.turretLocalYaw += yawDiff * (1 - Math.exp(-9.5 * step));
      entry.railPitch += (targetElevation - entry.railPitch) * (1 - Math.exp(-4.6 * step));
      entry.stabilizerOpen += (desiredStab - entry.stabilizerOpen) * (1 - Math.exp(-6.0 * step));

      visual.chassisPivot.position.y = entry.suspHeave;
      visual.chassisPivot.rotation.x = entry.suspPitch;
      visual.chassisPivot.rotation.z = entry.suspRoll;
      if (visual.turretGroup) {
        visual.turretGroup.rotation.y = entry.turretLocalYaw;
      }
      if (visual.stabilizerLeft && visual.stabilizerRight) {
        const stowAngle = (1 - entry.stabilizerOpen) * 0.65;
        visual.stabilizerLeft.rotation.x = stowAngle;
        visual.stabilizerRight.rotation.x = stowAngle;
      }
      visual.erectorGroup.rotation.x = entry.railPitch;
      visual.erectorGroup.position.z = -0.06 - entry.rackRecoil;

      if (visual.turretGroup && visual.pistonMountLeft !== visual.clampLeft) {
        visual.turretGroup.updateMatrixWorld(true);
        const alignKatPiston = (
          outer: THREE.Object3D,
          inner: THREE.Object3D,
          mountObj: THREE.Object3D,
          originX: number
        ) => {
          mountObj.getWorldPosition(_pistonMountLocal);
          visual.turretGroup!.worldToLocal(_pistonMountLocal);
          _pistonDelta.set(_pistonMountLocal.x - originX, _pistonMountLocal.y - 0.36, _pistonMountLocal.z - 0.56);
          const len = Math.max(0.3, _pistonDelta.length());
          _pistonDir.copy(_pistonDelta).divideScalar(len);
          outer.quaternion.setFromUnitVectors(_zAxisVec, _pistonDir);
          inner.quaternion.copy(outer.quaternion);
          const outerLen = Math.min(1.45, len * 0.62);
          const innerLen = Math.min(1.65, len * 0.56);
          outer.scale.z = Math.max(0.14, outerLen / 1.45);
          inner.scale.z = Math.max(0.12, innerLen / 1.65);
          const innerStart = Math.max(0.04, len - innerLen);
          inner.position.set(
            originX + _pistonDir.x * innerStart,
            0.36 + _pistonDir.y * innerStart,
            0.56 + _pistonDir.z * innerStart
          );
        };
        alignKatPiston(visual.pistonOuterLeft, visual.pistonInnerLeft, visual.pistonMountLeft, -0.74);
        alignKatPiston(visual.pistonOuterRight, visual.pistonInnerRight, visual.pistonMountRight, 0.74);
      }
      return;
    }

    const readyOrQueued = data.ammo > 0 || data.salvoRemaining > 0;

    if (
      entry.launchAnimAge < 0 &&
      data.fireCooldown <= 0 &&
      readyOrQueued &&
      Math.abs(entry.railPitch + Math.PI * 0.34) < 0.001 &&
      entry.clampOpen < 0.001 &&
      entry.umbilicalOpen < 0.001 &&
      Math.abs(entry.slideOffset) < 0.001
    ) {
      return;
    }

    if (entry.launchAnimAge >= 0) {
      entry.launchAnimAge += dt;
      entry.recoilImpulse = Math.max(0, entry.recoilImpulse - dt * 1.85);
      if (entry.launchAnimAge > 4.5 && readyOrQueued) {
        entry.launchAnimAge = -1;
      }
    }

    let targetPitch = -Math.PI * 0.34;
    let targetClamp = 0;
    let targetUmb = 0;
    let targetSlide = 0;

    if (readyOrQueued) {
      targetPitch = -Math.PI * 0.34;
      targetClamp = 0;
      targetUmb = 0;
      targetSlide = 0;
    } else if (entry.launchAnimAge >= 0 && entry.launchAnimAge < 1.35) {
      // Immediate ignition & missile liftoff: hold-down clamps snap wide, umbilical swings back, rail clears
      targetPitch = -Math.PI * 0.34;
      targetClamp = 1;
      targetUmb = 1;
      targetSlide = Math.min(2.6, entry.launchAnimAge * 4.2);
    } else if (data.fireCooldown > 3.2) {
      // Lower empty erector cradle onto truck deck for reload cycle
      targetPitch = -0.05;
      targetClamp = 1;
      targetUmb = 1;
      targetSlide = 0;
    } else if (data.fireCooldown > 0) {
      // Final 3.2s of cooldown: missile slides onto rail, hydraulics hoist erector back up & clamps latch
      targetPitch = -Math.PI * 0.34;
      const hoistProg = 1 - Math.max(0, Math.min(1, data.fireCooldown / 3.2));
      targetClamp = hoistProg > 0.7 ? 0 : 0.85;
      targetUmb = hoistProg > 0.78 ? 0 : 0.85;
      targetSlide = Math.max(0, (1 - Math.min(1, hoistProg * 1.7)) * -2.2);
    }

    const step = Math.max(0.001, dt);
    const hydT = 1 - Math.exp(-3.4 * step);
    const snapT = 1 - Math.exp(-15.0 * step);
    entry.railPitch += (targetPitch - entry.railPitch) * hydT;
    entry.clampOpen += (targetClamp - entry.clampOpen) * (targetClamp > entry.clampOpen ? snapT : 1 - Math.exp(-5.0 * step));
    entry.umbilicalOpen += (targetUmb - entry.umbilicalOpen) * (targetUmb > entry.umbilicalOpen ? snapT : 1 - Math.exp(-4.5 * step));
    entry.slideOffset += (targetSlide - entry.slideOffset) * (1 - Math.exp(-6.5 * step));

    // Suspension compression & rocket thrust shudder on 8x8 TEL frame during liftoff
    const blastAge = entry.launchAnimAge;
    const blastEnv =
      blastAge >= 0 && blastAge < 1.25
        ? Math.sin(Math.min(1, blastAge / 0.16) * Math.PI * 0.5) * Math.exp(-blastAge * 3.4)
        : 0;
    visual.chassisPivot.position.y = -blastEnv * 0.28;
    visual.chassisPivot.rotation.x =
      -blastEnv * 0.045 + Math.sin(Math.max(0, blastAge) * 44) * blastEnv * 0.014;

    visual.erectorGroup.rotation.x = entry.railPitch;
    visual.clampLeft.rotation.z = -0.35 - entry.clampOpen * 0.82;
    visual.clampRight.rotation.z = 0.35 + entry.clampOpen * 0.82;
    visual.umbilicalArm.rotation.z = -entry.umbilicalOpen * 0.78;
    visual.umbilicalArm.rotation.x = -entry.umbilicalOpen * 0.24;
    visual.missileMountGroup.position.z = 3.85 + entry.slideOffset;

    visual.missileVisual.visible =
      readyOrQueued || (data.fireCooldown > 0 && data.fireCooldown < 3.4);

    // Update twin telescoping hydraulic lift cylinders to track erector mount points continuously
    visual.chassisPivot.updateMatrixWorld(true);
    const alignPiston = (
      outer: THREE.Object3D,
      inner: THREE.Object3D,
      mountObj: THREE.Object3D,
      originX: number
    ) => {
      mountObj.getWorldPosition(_pistonMountLocal);
      visual.chassisPivot.worldToLocal(_pistonMountLocal);
      _pistonDelta.set(_pistonMountLocal.x - originX, _pistonMountLocal.y - 1.78, _pistonMountLocal.z - 0.55);
      const len = Math.max(0.35, _pistonDelta.length());
      _pistonDir.copy(_pistonDelta).divideScalar(len);
      outer.quaternion.setFromUnitVectors(_zAxisVec, _pistonDir);
      inner.quaternion.copy(outer.quaternion);
      const outerLen = Math.min(2.35, len * 0.64);
      const innerLen = Math.min(2.55, len * 0.58);
      outer.scale.z = Math.max(0.14, outerLen / 2.35);
      inner.scale.z = Math.max(0.12, innerLen / 2.55);
      const innerStart = Math.max(0.05, len - innerLen);
      inner.position.set(
        originX + _pistonDir.x * innerStart,
        1.78 + _pistonDir.y * innerStart,
        0.55 + _pistonDir.z * innerStart
      );
    };
    alignPiston(visual.pistonOuterLeft, visual.pistonInnerLeft, visual.pistonMountLeft, -0.78);
    alignPiston(visual.pistonOuterRight, visual.pistonInnerRight, visual.pistonMountRight, 0.78);
  }

  private getLauncherMuzzleOrigin(entry: LauncherEntry): Vec3 {
    entry.visual.group.updateMatrixWorld(true);
    if ((entry.data.launcherType ?? 'ballistic') === 'katyusha' && entry.visual.tubeFrontAnchors) {
      const idx = ((entry.data.nextTubeIndex ?? 0) % entry.visual.tubeFrontAnchors.length + entry.visual.tubeFrontAnchors.length) % entry.visual.tubeFrontAnchors.length;
      const anchor = entry.visual.tubeFrontAnchors[idx];
      if (anchor) {
        anchor.getWorldPosition(_tmpRailTip);
        return { x: _tmpRailTip.x, y: _tmpRailTip.y, z: _tmpRailTip.z };
      }
    }
    entry.visual.railTipAnchor.getWorldPosition(_tmpRailTip);
    return { x: _tmpRailTip.x, y: _tmpRailTip.y, z: _tmpRailTip.z };
  }

  private syncLauncherVisualState(entry: LauncherEntry): void {
    const queued = entry.data.salvoRemaining > 0;
    const isKatyusha = (entry.data.launcherType ?? 'ballistic') === 'katyusha';
    const ready = entry.data.ammo > 0 && entry.data.fireCooldown <= 0 && !queued;

    if (isKatyusha && entry.visual.tubeMissiles) {
      const nTubes = entry.visual.tubeMissiles.length;
      const nextIdx = ((entry.data.nextTubeIndex ?? 0) % nTubes + nTubes) % nTubes;
      for (let t = 0; t < nTubes; t++) {
        const offsetFromNext = (t - nextIdx + nTubes) % nTubes;
        entry.visual.tubeMissiles[t].visible = offsetFromNext < entry.data.ammo;
      }
    } else {
      entry.visual.missileVisual.visible =
        entry.data.ammo > 0 ||
        queued ||
        (entry.data.fireCooldown > 0 && entry.data.fireCooldown < 3.4);
    }

    const beaconMat = entry.visual.statusBeacon.material as THREE.MeshBasicMaterial;
    beaconMat.color.setHex(
      ready
        ? 0x22c55e
        : queued || entry.data.fireCooldown < 2.0
          ? 0xf59e0b
          : 0xef4444
    );

    const selMat = entry.visual.selectionRing.material as THREE.MeshBasicMaterial;
    selMat.color.setHex(ready ? (isKatyusha ? 0xfb923c : 0xf59e0b) : 0x94a3b8);

    if (entry.data.fireCooldown > 0 && (!isKatyusha || entry.data.ammo === 0)) {
      const progress = Math.max(
        0.04,
        Math.min(1, 1 - entry.data.fireCooldown / entry.data.cooldownDuration)
      );
      entry.visual.cooldownRing.visible = true;
      entry.visual.cooldownRingGeo.setDrawRange(0, Math.max(1, Math.round(progress * 36)) * 6);
    } else {
      entry.visual.cooldownRing.visible = false;
    }
  }

  public placeLauncherAt(
    x: number,
    z: number,
    silent = false,
    launcherType: LauncherKind = 'ballistic'
  ): LauncherEntry | null {
    if (!silent && !this.canPlaceUnitAt(x, z)) return null;
    if (silent && !this.activeIsValidLandPoint(x, z)) return null;

    const isKatyusha = launcherType === 'katyusha';
    const sample = this.activeSampleFootprintGround(x, z, 4.5);
    const y = sample.avgY;
    const cap = this.activeCapitalCenter();
    const rawTarget: Vec3 = {
      x: cap.x,
      y: this.activeTerrainHeight(cap.x, cap.z),
      z: cap.z,
    };
    const originPreview: Vec3 = { x, y: y + 2, z };
    const defaultTarget = isKatyusha
      ? clampKatyushaTarget(originPreview, rawTarget, this.activeKatyushaMaxRange(), this.activeTerrainHeight).target
      : rawTarget;
    const yaw = Math.atan2(defaultTarget.x - x, defaultTarget.z - z);

    const data: BallisticLauncher = {
      id: this.nextId(isKatyusha ? 'kat' : 'tel'),
      launcherType,
      position: { x, y, z },
      target: defaultTarget,
      yaw,
      selected: false,
      ammo: isKatyusha ? KATYUSHA_MAX_AMMO : 1,
      maxAmmo: isKatyusha ? KATYUSHA_MAX_AMMO : 1,
      nextTubeIndex: 0,
      fireCooldown: 0,
      cooldownDuration: isKatyusha ? KATYUSHA_RELOAD_SECONDS : LAUNCHER_COOLDOWN_SECONDS,
      salvoRemaining: 0,
      salvoTarget: null,
      salvoIntervalTimer: 0,
    };

    const visual = isKatyusha ? buildKatyushaLauncherMesh() : buildBallisticLauncherMesh();
    this.applyLauncherTerrainPose(visual, x, y, z, yaw);
    visual.proxyCollider.userData = { entityType: 'launcher', entityId: data.id };
    this.scene.add(visual.group);

    const entry: LauncherEntry = {
      data,
      visual,
      chassisYaw: yaw,
      turretLocalYaw: 0,
      launchAnimAge: -1,
      recoilImpulse: 0,
      railPitch: isKatyusha ? -0.78 : -Math.PI * 0.34,
      clampOpen: 0,
      umbilicalOpen: 0,
      slideOffset: 0,
      suspHeave: 0,
      suspHeaveVel: 0,
      suspPitch: 0,
      suspPitchVel: 0,
      suspRoll: 0,
      suspRollVel: 0,
      rackRecoil: 0,
      rackRecoilVel: 0,
      stabilizerOpen: 1.0,
      tubeBlastAges: isKatyusha ? new Float32Array(KATYUSHA_MAX_AMMO) : undefined,
    };
    this.updateLauncherKinematics(entry, 0.05);
    this.syncLauncherVisualState(entry);
    this.launchers.push(entry);

    if (!silent) {
      soundEngine.playUiPing(isKatyusha ? 520 : 420);
      this.emitStats(true);
    }
    return entry;
  }

  private selectLauncher(entry: LauncherEntry, additive: boolean): void {
    if (!additive) {
      for (const l of this.launchers) {
        l.data.selected = false;
        l.visual.selectionRing.visible = false;
      }
    }
    entry.data.selected = true;
    entry.visual.selectionRing.visible = true;
    this.lastPreviewHover = null;
    this.syncLauncherVisualState(entry);
    this.emitStats(true);
  }

  public selectAllLaunchers(): void {
    const allSelected = this.launchers.length > 0 && this.launchers.every((l) => l.data.selected);
    const nextSelected = !allSelected;
    this.multiSelectMode = nextSelected;
    for (const l of this.launchers) {
      l.data.selected = nextSelected;
      l.visual.selectionRing.visible = nextSelected;
      this.syncLauncherVisualState(l);
    }
    this.lastPreviewHover = null;
    if (!nextSelected) {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
    }
    soundEngine.playUiPing(600);
    this.emitStats(true);
  }

  public deselectAllLaunchers(): void {
    for (const l of this.launchers) {
      l.data.selected = false;
      l.visual.selectionRing.visible = false;
      this.syncLauncherVisualState(l);
    }
    this.multiSelectMode = false;
    this.lastPreviewHover = null;
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;
    soundEngine.playUiPing(380);
    this.emitStats(true);
  }

  public selectLauncherByKind(kind: LauncherKind): boolean {
    const matches = this.launchers.filter(
      (l) => (l.data.launcherType ?? 'ballistic') === kind
    );
    if (matches.length === 0) {
      soundEngine.playUiPing(260);
      return false;
    }
    const currentlySelected = matches.find((l) => l.data.selected);
    let chosen: LauncherEntry;
    if (currentlySelected && matches.length > 1) {
      const idx = matches.indexOf(currentlySelected);
      chosen = matches[(idx + 1) % matches.length];
    } else {
      chosen = matches.find((l) => this.isLauncherReady(l)) ?? matches[0];
    }
    this.selectLauncher(chosen, false);
    soundEngine.playUiPing(kind === 'katyusha' ? 680 : 600);
    return true;
  }

  public selectBatteryById(id: string | null): void {
    if (!id) {
      this.selectedBatteryId = null;
      this.emitStats(true);
      return;
    }
    const found = this.batteries.find((b) => b.data.id === id);
    this.selectedBatteryId = found ? found.data.id : null;
    soundEngine.playUiPing(540);
    this.emitStats(true);
  }

  public cycleSelectBatteryByKind(kind: BatteryKind): boolean {
    const matches = this.batteries.filter(
      (b) => (b.data.batteryType ?? 'iron_dome') === kind
    );
    if (matches.length === 0) {
      this.selectedBatteryId = null;
      this.emitStats(true);
      return false;
    }
    const curIdx = matches.findIndex((b) => b.data.id === this.selectedBatteryId);
    const chosen = curIdx >= 0 ? matches[(curIdx + 1) % matches.length] : matches[0];
    this.selectedBatteryId = chosen.data.id;
    soundEngine.playUiPing(kind === 's400' ? 500 : kind === 'cram' ? 640 : 560);
    this.emitStats(true);
    return true;
  }

  public toggleBatteryAutoIntercept(id: string): boolean {
    const b = this.batteries.find((cand) => cand.data.id === id);
    if (!b || b.data.destroyed) return false;
    b.data.autoIntercept = !b.data.autoIntercept;
    soundEngine.playUiPing(b.data.autoIntercept ? 680 : 380);
    this.emitStats(true);
    return b.data.autoIntercept;
  }

  private syncBatteryDamageVisual(entry: BatteryEntry, force = false): void {
    const maxHp = entry.data.maxHp ?? getDefaultBatteryMaxHp(entry.data.batteryType);
    const hp = entry.data.hp ?? maxHp;
    const destroyed = Boolean(entry.data.destroyed || hp <= 0);
    const visHp = Math.round(hp);
    const visRings = this.defenseRingsVisible;
    if (
      !force &&
      entry.lastVisHp === visHp &&
      entry.lastVisDestroyed === destroyed &&
      entry.lastVisRings === visRings
    ) {
      return;
    }
    entry.lastVisHp = visHp;
    entry.lastVisDestroyed = destroyed;
    entry.lastVisRings = visRings;

    const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 1;

    entry.visual.rangeRing.visible = !destroyed && visRings;
    entry.visual.podGroup.rotation.z = destroyed ? 0.24 : 0;
    entry.visual.turret.rotation.z = destroyed ? -0.14 : 0;

    const shade = destroyed ? 0.24 : 0.58 + 0.42 * ratio;
    entry.visual.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj === entry.visual.rangeRing || obj === entry.visual.proxyCollider) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || !('color' in m)) continue;
        const stdMat = m as THREE.MeshStandardMaterial;
        if (typeof stdMat.userData.__origColorHex !== 'number') {
          stdMat.userData.__origColorHex = stdMat.color.getHex();
        }
        stdMat.color.setHex(stdMat.userData.__origColorHex).multiplyScalar(shade);
      }
    });
  }

  public repairBatteryById(id: string): boolean {
    const b = this.batteries.find((cand) => cand.data.id === id);
    if (!b) return false;
    const maxHp = b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType);
    b.data.maxHp = maxHp;
    b.data.hp = maxHp;
    b.data.destroyed = false;
    b.data.ammo = b.data.maxAmmo;
    b.data.reloadTimer = 0;
    b.data.fireCooldown = 0;
    b.data.autoIntercept = true;
    this.syncBatteryDamageVisual(b);
    soundEngine.playUiPing(680);
    this.emitStats(true);
    return true;
  }

  public repairAllDamaged(): void {
    for (const b of this.batteries) {
      const maxHp = b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType);
      const needsRepair =
        Boolean(b.data.destroyed) || (b.data.hp ?? maxHp) < maxHp;
      if (needsRepair) {
        b.data.maxHp = maxHp;
        b.data.hp = maxHp;
        b.data.destroyed = false;
        b.data.ammo = b.data.maxAmmo;
        b.data.reloadTimer = 0;
        b.data.fireCooldown = 0;
        b.data.autoIntercept = true;
        this.syncBatteryDamageVisual(b);
      }
    }
    this.resetZoneIntegrity();
    soundEngine.playUiPing(720);
    this.emitStats(true);
  }

  public setDefenseRingsVisible(visible: boolean): void {
    this.defenseRingsVisible = visible;
    for (const b of this.batteries) {
      const dead = Boolean(b.data.destroyed || (b.data.hp ?? 1) <= 0);
      b.visual.rangeRing.visible = !dead && visible;
      b.lastVisRings = visible;
    }
    soundEngine.playUiPing(visible ? 620 : 420);
    this.emitStats(true);
  }

  public setSalvoStaggerSeconds(seconds: number): void {
    this.salvoStaggerSeconds = Math.max(0, Math.min(3.0, Math.round(seconds * 10) / 10));
    this.emitStats(true);
  }

  private computeStaggerDelay(index: number): number {
    if (index === 0) return 0;
    const baseGap = this.salvoStaggerSeconds;
    if (baseGap <= 0.05) {
      return index * (0.04 + Math.random() * 0.05);
    }
    const jitter = (Math.random() - 0.5) * Math.min(0.16, baseGap * 0.2);
    return Math.max(0.05, index * baseGap + jitter);
  }

  private isLauncherReady(l: LauncherEntry): boolean {
    return l.data.ammo > 0 && l.data.fireCooldown <= 0 && l.data.salvoRemaining === 0;
  }

  private advanceSelectionToNextReady(justFired: LauncherEntry): void {
    if (this.gameMode !== 'playing' || this.multiSelectMode) return;
    const nextReady = this.launchers.find((l) => l !== justFired && this.isLauncherReady(l));
    if (nextReady) {
      this.selectLauncher(nextReady, false);
    }
  }

  private resolveLauncherTarget(l: LauncherEntry, rawTarget: Vec3): Vec3 {
    if ((l.data.launcherType ?? 'ballistic') === 'katyusha') {
      return clampKatyushaTarget(
        l.data.position,
        rawTarget,
        this.activeKatyushaMaxRange(),
        this.activeTerrainHeight
      ).target;
    }
    return { ...rawTarget };
  }

  public fireLaunchersAt(
    targetLaunchers: LauncherEntry[],
    targetPoint: Vec3
  ): boolean {
    let ready = targetLaunchers.filter((l) => this.isLauncherReady(l));
    if (ready.length === 0) return false;
    if (this.gameMode === 'playing' && !this.multiSelectMode && ready.length > 1) {
      ready = [ready[0]];
    }

    for (let idx = 0; idx < ready.length; idx++) {
      const l = ready[idx];
      const delay = this.computeStaggerDelay(idx);
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      const resolvedTgt = this.resolveLauncherTarget(l, targetPoint);
      l.data.target = { ...resolvedTgt };
      l.data.yaw = Math.atan2(
        resolvedTgt.x - l.data.position.x,
        resolvedTgt.z - l.data.position.z
      );
      if (isKatyusha) {
        l.turretLocalYaw = Math.atan2(
          Math.sin(l.data.yaw - l.chassisYaw),
          Math.cos(l.data.yaw - l.chassisYaw)
        );
        if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = l.turretLocalYaw;
      } else {
        this.applyLauncherTerrainPose(
          l.visual,
          l.data.position.x,
          l.data.position.y,
          l.data.position.z,
          l.data.yaw
        );
      }
      if (isKatyusha) {
        if (delay <= 0.01) {
          this.spawnKatyushaMissile(l, resolvedTgt);
          l.data.ammo = Math.max(0, l.data.ammo - 1);
          l.data.fireCooldown = l.data.ammo > 0 ? 0.16 : KATYUSHA_RELOAD_SECONDS;
          l.data.salvoRemaining = 0;
          l.data.salvoTarget = null;
          l.data.salvoIntervalTimer = 0;
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...resolvedTgt };
          l.data.salvoRemaining = 1;
          l.data.salvoIntervalTimer = delay;
        }
      } else {
        l.data.ammo = 0;
        if (delay <= 0.01) {
          l.data.fireCooldown = l.data.cooldownDuration;
          l.data.salvoRemaining = 0;
          l.data.salvoTarget = null;
          l.data.salvoIntervalTimer = 0;
          this.spawnBallisticMissile(l, resolvedTgt);
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...resolvedTgt };
          l.data.salvoRemaining = 1;
          l.data.salvoIntervalTimer = delay;
        }
      }
      this.syncLauncherVisualState(l);
    }

    if (this.gameMode === 'playing' && !this.multiSelectMode && ready.length === 1) {
      if ((ready[0].data.launcherType ?? 'ballistic') !== 'katyusha' || ready[0].data.ammo <= 0) {
        this.advanceSelectionToNextReady(ready[0]);
      }
    }

    this.lastPreviewHover = null;
    if (this.gameMode === 'playing') {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
      this.emitStats(true);
    }
    return true;
  }

  /**
   * Fires strictly ONE ready launcher per click/tap (auto-advancing sequentially through ready launchers)
   * so the player can launch individual missiles one by one on every press.
   */
  public fireSingleMissile(): boolean {
    if (this.launchers.length === 0) return false;
    const selectedReady = this.launchers.find((l) => l.data.selected && this.isLauncherReady(l));
    const chosen = selectedReady ?? this.launchers.find((l) => this.isLauncherReady(l));
    if (!chosen) {
      soundEngine.playUiPing(260);
      return false;
    }

    const isKatyusha = (chosen.data.launcherType ?? 'ballistic') === 'katyusha';
    const cap = this.activeCapitalCenter();
    const fallbackTarget: Vec3 = {
      x: cap.x,
      y: this.activeTerrainHeight(cap.x, cap.z),
      z: cap.z,
    };
    const tgt = this.resolveLauncherTarget(chosen, chosen.data.target ?? fallbackTarget);
    chosen.data.target = { ...tgt };
    chosen.data.yaw = Math.atan2(tgt.x - chosen.data.position.x, tgt.z - chosen.data.position.z);
    if (isKatyusha) {
      chosen.turretLocalYaw = Math.atan2(
        Math.sin(chosen.data.yaw - chosen.chassisYaw),
        Math.cos(chosen.data.yaw - chosen.chassisYaw)
      );
      if (chosen.visual.turretGroup) chosen.visual.turretGroup.rotation.y = chosen.turretLocalYaw;
    } else {
      this.applyLauncherTerrainPose(
        chosen.visual,
        chosen.data.position.x,
        chosen.data.position.y,
        chosen.data.position.z,
        chosen.data.yaw
      );
    }
    if (isKatyusha) {
      this.spawnKatyushaMissile(chosen, tgt);
      chosen.data.ammo = Math.max(0, chosen.data.ammo - 1);
      chosen.data.fireCooldown = chosen.data.ammo > 0 ? 0.16 : KATYUSHA_RELOAD_SECONDS;
    } else {
      chosen.data.ammo = 0;
      chosen.data.fireCooldown = chosen.data.cooldownDuration;
      this.spawnBallisticMissile(chosen, tgt);
    }
    chosen.data.salvoRemaining = 0;
    chosen.data.salvoTarget = null;
    chosen.data.salvoIntervalTimer = 0;
    this.syncLauncherVisualState(chosen);

    if (!this.multiSelectMode) {
      if (!isKatyusha || chosen.data.ammo <= 0) {
        const nextReady = this.launchers.find((l) => l !== chosen && this.isLauncherReady(l));
        if (nextReady) {
          this.selectLauncher(nextReady, false);
        } else {
          this.selectLauncher(chosen, false);
        }
      }
    }

    this.lastPreviewHover = null;
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;
    soundEngine.playUiPing(760);
    this.emitStats(true);
    return true;
  }

  public fireAllLaunchers(): void {
    if (this.launchers.length === 0) return;
    const selectedReady = this.launchers.filter((l) => l.data.selected && this.isLauncherReady(l));
    const selectedOnlyKatyusha =
      selectedReady.length === 1 && (selectedReady[0].data.launcherType ?? 'ballistic') === 'katyusha';
    const ready =
      selectedReady.length > 1 ||
      selectedOnlyKatyusha ||
      (this.multiSelectMode && selectedReady.length > 0)
        ? selectedReady
        : this.launchers.filter((l) => this.isLauncherReady(l));

    if (ready.length === 0) {
      soundEngine.playUiPing(260);
      return;
    }

    const cap = this.activeCapitalCenter();
    const fallbackTarget: Vec3 = {
      x: cap.x,
      y: this.activeTerrainHeight(cap.x, cap.z),
      z: cap.z,
    };

    for (let idx = 0; idx < ready.length; idx++) {
      const l = ready[idx];
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      const tgt = this.resolveLauncherTarget(l, l.data.target ?? fallbackTarget);
      l.data.target = { ...tgt };
      l.data.yaw = Math.atan2(tgt.x - l.data.position.x, tgt.z - l.data.position.z);
      if (isKatyusha) {
        l.turretLocalYaw = Math.atan2(
          Math.sin(l.data.yaw - l.chassisYaw),
          Math.cos(l.data.yaw - l.chassisYaw)
        );
        if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = l.turretLocalYaw;
      } else {
        this.applyLauncherTerrainPose(
          l.visual,
          l.data.position.x,
          l.data.position.y,
          l.data.position.z,
          l.data.yaw
        );
      }
      const delay = this.computeStaggerDelay(idx);
      if (isKatyusha) {
        if (delay <= 0.01) {
          this.spawnKatyushaMissile(l, tgt);
          l.data.ammo = Math.max(0, l.data.ammo - 1);
          if (l.data.ammo > 0) {
            l.data.fireCooldown = 0;
            l.data.salvoTarget = { ...tgt };
            l.data.salvoRemaining = l.data.ammo;
            l.data.salvoIntervalTimer = computeKatyushaSalvoInterval(
              this.salvoStaggerSeconds,
              Math.random()
            );
          } else {
            l.data.fireCooldown = KATYUSHA_RELOAD_SECONDS;
            l.data.salvoTarget = null;
            l.data.salvoRemaining = 0;
            l.data.salvoIntervalTimer = 0;
          }
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...tgt };
          l.data.salvoRemaining = l.data.ammo;
          l.data.salvoIntervalTimer = delay;
        }
      } else {
        l.data.ammo = 0;
        if (delay <= 0.01) {
          l.data.fireCooldown = l.data.cooldownDuration;
          l.data.salvoRemaining = 0;
          l.data.salvoTarget = null;
          l.data.salvoIntervalTimer = 0;
          this.spawnBallisticMissile(l, tgt);
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...tgt };
          l.data.salvoRemaining = 1;
          l.data.salvoIntervalTimer = delay;
        }
      }
      this.syncLauncherVisualState(l);
    }
    this.lastPreviewHover = null;
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;
    soundEngine.playUiPing(760);
    this.emitStats(true);
  }

  private spawnKatyushaMissile(l: LauncherEntry, target: Vec3): void {
    this.seedCounter.value += 1;
    const seed = Math.random();
    const nTubes = KATYUSHA_MAX_AMMO;
    const tubeIdx = ((l.data.nextTubeIndex ?? 0) % nTubes + nTubes) % nTubes;
    l.data.nextTubeIndex = (tubeIdx + 1) % nTubes;

    const row = Math.floor(tubeIdx / 5);
    const col = tubeIdx % 5;

    // Varied, non-repeating truck chassis suspension bounce + rack recoil per (row, col) tube
    const rangeRatio = Math.min(
      1,
      Math.hypot(target.x - l.data.position.x, target.z - l.data.position.z) /
        Math.max(1, this.activeKatyushaMaxRange())
    );
    l.railPitch = -(0.72 + rangeRatio * 0.14 + (Math.random() - 0.5) * 0.025);
    l.suspHeaveVel -= 1.55 + Math.random() * 0.65;
    l.suspPitchVel -= 0.30 + (row - 1.5) * 0.06 + (Math.random() - 0.5) * 0.16;
    l.suspRollVel += (col - 2) * 0.25 + (Math.random() - 0.5) * 0.22;
    l.rackRecoilVel += 1.72 + Math.random() * 0.72;
    l.turretLocalYaw = Math.atan2(
      Math.sin(l.data.yaw - l.chassisYaw),
      Math.cos(l.data.yaw - l.chassisYaw)
    );
    if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = l.turretLocalYaw;
    if (l.tubeBlastAges && tubeIdx < l.tubeBlastAges.length) {
      l.tubeBlastAges[tubeIdx] = 0.28;
    }
    l.visual.erectorGroup.rotation.x = l.railPitch;
    l.visual.group.updateMatrixWorld(true);

    let origin: Vec3 = this.getLauncherMuzzleOrigin(l);
    let rearPos: Vec3 = {
      x: l.data.position.x,
      y: l.data.position.y + 2.5,
      z: l.data.position.z,
    };
    const frontAnchor = l.visual.tubeFrontAnchors?.[tubeIdx];
    const rearAnchor = l.visual.tubeRearAnchors?.[tubeIdx];
    if (frontAnchor) {
      frontAnchor.getWorldPosition(_tmpRailTip);
      origin = { x: _tmpRailTip.x, y: _tmpRailTip.y, z: _tmpRailTip.z };
    }
    if (rearAnchor) {
      rearAnchor.getWorldPosition(_tmpRailBase);
      rearPos = { x: _tmpRailBase.x, y: _tmpRailBase.y, z: _tmpRailBase.z };
    }

    const resolvedTarget = this.resolveLauncherTarget(l, target);
    const profile = computeKatyushaLaunchProfile(origin, resolvedTarget, seed, this.wind, tubeIdx);
    const id = this.nextId('kat_r');

    const rocket: BallisticMissile = {
      id,
      launcherId: l.data.id,
      missileKind: 'katyusha',
      hitPoints: 2,
      maxHitPoints: 2,
      position: { ...origin },
      velocity: { ...profile.initialVelocity },
      origin,
      target: { ...profile.aimedTarget },
      age: 0,
      boostDuration: profile.boostDuration,
      boostAccel: profile.boostAccel,
      boostDir: profile.boostDir,
      alive: true,
      intercepted: false,
      seed,
      trailSeed: deriveUniqueFlightSeed(this.seedCounter.value, Math.random()),
      maxApogee: origin.y,
      assignedInterceptorIds: [],
      attemptedBatteryIds: [],
    };

    this.missiles.push(rocket);
    if (this.gameMode === 'playing') {
      this.missilesLaunched += 1;
    }

    this.vfx.spawnKatyushaTubeBlast(origin, rearPos, profile.boostDir, tubeIdx, seed);
    soundEngine.playKatyushaLaunch(origin, profile.initialVelocity, tubeIdx, id);
  }

  private spawnBallisticMissile(l: LauncherEntry, target: Vec3): void {
    this.seedCounter.value += 1;
    const seed = Math.random();
    l.launchAnimAge = 0;
    l.recoilImpulse = 1.0;
    l.clampOpen = 1.0;
    l.umbilicalOpen = 1.0;
    l.railPitch = -Math.PI * 0.34;
    this.updateLauncherKinematics(l, 0.016);

    const origin = this.getLauncherMuzzleOrigin(l);
    l.visual.railBaseAnchor.getWorldPosition(_tmpRailBase);
    const deflectorPos: Vec3 = {
      x: _tmpRailBase.x,
      y: _tmpRailBase.y,
      z: _tmpRailBase.z,
    };

    const profile = computeBallisticLaunchProfile(origin, target, seed, this.wind);
    const flightSeed = deriveUniqueFlightSeed(this.seedCounter.value, Math.random());
    const flightDna = buildBallisticFlightDNA(
      flightSeed,
      profile.estimatedApogee,
      this.recentBallisticArchetypes,
      this.recentSeparationStyles
    );
    this.recentBallisticArchetypes.push(flightDna.archetype);
    if (this.recentBallisticArchetypes.length > 3) {
      this.recentBallisticArchetypes.shift();
    }
    this.recentSeparationStyles.push(flightDna.separationStyle);
    if (this.recentSeparationStyles.length > 3) {
      this.recentSeparationStyles.shift();
    }

    const id = this.nextId('bm');

    const missile: BallisticMissile = {
      id,
      launcherId: l.data.id,
      missileKind: 'ballistic',
      hitPoints: 5,
      maxHitPoints: 5,
      position: { ...origin },
      velocity: { ...profile.initialVelocity },
      origin,
      target: { ...target },
      age: 0,
      boostDuration: profile.boostDuration,
      boostAccel: profile.boostAccel,
      boostDir: profile.boostDir,
      alive: true,
      intercepted: false,
      seed,
      trailSeed: flightSeed,
      flightSeed,
      flightDna,
      maxApogee: origin.y,
      sonicTriggered: false,
      stageSepTriggered: false,
      stage2SepTriggered: false,
      assignedInterceptorIds: [],
      attemptedBatteryIds: [],
    };

    this.missiles.push(missile);
    if (this.gameMode === 'playing') {
      this.missilesLaunched += 1;
    }
    this.vfx.spawnBallisticLaunchBlast(origin, flightDna, deflectorPos);

    soundEngine.playBallisticLaunch(origin, profile.initialVelocity, id);
  }

  private pickBestReadyLauncherForPoint(point: Vec3): LauncherEntry | null {
    const ready = this.launchers.filter((l) => this.isLauncherReady(l));
    if (ready.length === 0) return null;
    const minTacticalDist = this.mapId === 'middle_east' ? 240 : 180;
    let bestValid: LauncherEntry | null = null;
    let bestValidDist = Infinity;
    let fallback: LauncherEntry | null = null;
    let fallbackDist = -1;
    for (const l of ready) {
      const d = Math.hypot(point.x - l.data.position.x, point.z - l.data.position.z);
      if (d >= minTacticalDist && d < bestValidDist) {
        bestValidDist = d;
        bestValid = l;
      }
      if (d > fallbackDist) {
        fallbackDist = d;
        fallback = l;
      }
    }
    return bestValid ?? fallback;
  }

  private updatePreviewArc(hoverPoint: Vec3 | null): void {
    if (this.tool !== 'target' || !hoverPoint) {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
      this.lastPreviewHover = null;
      return;
    }
    const selected =
      this.launchers.find((l) => l.data.selected && this.isLauncherReady(l)) ??
      (!this.multiSelectMode ? this.pickBestReadyLauncherForPoint(hoverPoint) : null);
    if (!selected) {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
      this.lastPreviewHover = null;
      return;
    }

    const previewKey = `${selected.data.id}:${selected.data.yaw.toFixed(3)}:${selected.data.ammo}`;
    if (
      this.previewArcLine.visible &&
      this.lastPreviewKey === previewKey &&
      this.lastPreviewHover &&
      Math.hypot(hoverPoint.x - this.lastPreviewHover.x, hoverPoint.z - this.lastPreviewHover.z) < 2.0
    ) {
      return;
    }
    this.lastPreviewKey = previewKey;
    this.lastPreviewHover = { x: hoverPoint.x, z: hoverPoint.z };

    const launcherType = selected.data.launcherType ?? 'ballistic';
    const isKatyusha = launcherType === 'katyusha';
    const effectiveTarget = isKatyusha
      ? clampKatyushaTarget(
          selected.data.position,
          hoverPoint,
          this.activeKatyushaMaxRange(),
          this.activeTerrainHeight
        ).target
      : hoverPoint;

    const n = this.activeTerrainNormal(effectiveTarget.x, effectiveTarget.z);
    _terrainNorm.set(n.x, n.y, n.z).normalize();
    this.targetReticle.position.set(effectiveTarget.x, effectiveTarget.y + 0.9, effectiveTarget.z);
    this.targetReticle.quaternion.setFromUnitVectors(_worldUp, _terrainNorm);
    this.targetReticle.visible = true;

    (this.previewArcLine.material as THREE.LineDashedMaterial).color.setHex(
      isKatyusha ? 0xfb923c : 0xf59e0b
    );

    const pts = computeTrajectoryPreviewPoints(
      this.getLauncherMuzzleOrigin(selected),
      effectiveTarget,
      60,
      this.activeTerrainHeight,
      launcherType
    );
    const count = Math.min(64, pts.length);
    for (let i = 0; i < count; i++) {
      this.previewArcPosAttr.setXYZ(i, pts[i].x, pts[i].y + 0.5, pts[i].z);
    }
    this.previewArcPosAttr.needsUpdate = true;
    this.previewArcGeo.setDrawRange(0, count);
    this.previewArcGeo.computeBoundingSphere();
    this.previewArcLine.computeLineDistances();
    this.previewArcLine.visible = count >= 2;
  }

  private flushOrbitControlsDeltas(): void {
    const prevDamping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = prevDamping;
  }

  private clearCameraFocus(): void {
    const changed = this.cameraFollow !== null || this.cameraFocusMode !== 'none';
    this.cameraFollow = null;
    this.cameraGlide = null;
    this.twistAngularVel = 0;
    this.cameraFocusMode = 'none';
    this.syncControlsInputMode();
    this.flushOrbitControlsDeltas();
    if (changed) {
      this.emitStats(true);
    }
  }

  private syncControlsInputMode(): void {
    // During active missile/interceptor tracking, keep pivot locked on entity and allow pure 360 orbit/zoom
    // across all tools and touch gestures so touching/dragging the screen never breaks tracking.
    if (this.cameraFollow) {
      this.controls.enablePan = false;
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
      this.renderer.domElement.style.cursor = this.tool === 'pan' ? 'grab' : '';
      return;
    }

    this.controls.enablePan = true;
    if (this.tool === 'pan') {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
      this.renderer.domElement.style.cursor = 'grab';
    } else {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
      this.renderer.domElement.style.cursor = '';
    }
  }

  public setTool(tool: InteractionTool): void {
    this.tool = tool;
    this.placementCursor.visible = false;
    this.lastPreviewHover = null;
    if (tool !== 'target') {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
    }
    this.syncControlsInputMode();
  }

  public setMultiSelectMode(enabled: boolean): void {
    this.multiSelectMode = enabled;
    if (!enabled) {
      const selected = this.launchers.filter((l) => l.data.selected);
      if (selected.length > 1) {
        const keep =
          selected.find(
            (l) => l.data.ammo > 0 && l.data.fireCooldown <= 0 && l.data.salvoRemaining === 0
          ) ?? selected[0];
        for (const l of this.launchers) {
          const isKeep = l === keep;
          l.data.selected = isKeep;
          l.visual.selectionRing.visible = isKeep;
          this.syncLauncherVisualState(l);
        }
      }
    }
    this.lastPreviewHover = null;
    if (
      !this.launchers.some(
        (l) => l.data.selected && l.data.ammo > 0 && l.data.fireCooldown <= 0
      )
    ) {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
    }
    this.emitStats(true);
  }

  public setTimeOfDayMode(mode: TimeOfDayMode): void {
    this.timeOfDay = mode;
    this.updateAtmosphere(0);
    if (this.isSoftwareGl) {
      this.renderImmediateIfReady();
    }
    this.emitStats(true);
  }

  public cycleTimeOfDayMode(): TimeOfDayMode {
    const order: TimeOfDayMode[] = ['dynamic', 'day', 'night'];
    const idx = order.indexOf(this.timeOfDay);
    const next = order[(idx + 1) % order.length];
    this.setTimeOfDayMode(next);
    return next;
  }

  private resetZoneIntegrity(): void {
    for (const z of this.activeDefendedZones()) {
      this.zoneIntegrity[z.id] = 100;
    }
    this.middleEastMgr?.updateZoneIntegrityVisuals(this.zoneIntegrity);
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.applyGraphicsQuality(quality, true);
  }

  private applyGraphicsQuality(quality: GraphicsQuality, emit = true): void {
    this.graphicsQuality = quality;
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const profile = computeQualityPresetProfile(
      quality,
      this.isMobileDevice,
      rawDpr,
      this.isSoftwareGl
    );

    this.shadowsWanted = profile.shadowsOn;
    this.adaptivePerf = createAdaptivePerfState(
      profile.targetDpr,
      profile.minAdaptiveDpr,
      profile.bloomOn,
      profile.vfxScale
    );

    const dpr = profile.targetDpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.currentWidth, this.currentHeight, false);

    this.useBloom = profile.bloomOn && !this.isSoftwareGl && Boolean(this.composer);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(this.currentWidth, this.currentHeight);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.currentWidth * 0.5)),
        Math.max(1, Math.floor(this.currentHeight * 0.5))
      );
    }

    this.renderer.shadowMap.enabled = profile.shadowsOn;
    if (this.keyLight) {
      this.keyLight.castShadow =
        profile.shadowsOn &&
        !(this.mapId === 'middle_east' && this.camera.position.y > 3800);
      if (profile.shadowsOn && this.keyLight.shadow.mapSize.x !== profile.shadowSize) {
        this.keyLight.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
      }
    }

    this.terrainBumpBase = profile.bumpBase;
    this.meWaterDetail = profile.waterDetail;
    this.adaptiveCloudLimit = profile.cloudLimit;
    this.activeCloudCount = profile.cloudLimit;
    if (this.cloudMesh) {
      this.cloudMesh.count = Math.min(this.activeCloudCount, this.maxCloudCount);
    }
    this.vfx.setQualityScale(profile.vfxScale);

    if (this.worldEnv) {
      if (this.worldEnv.waterMat.userData.uDetail) {
        this.worldEnv.waterMat.userData.uDetail.value = profile.waterDetail;
      }
      const nextTrees = Math.max(1, Math.round(this.worldEnv.maxTreeCount * profile.treeRatio));
      for (const tm of this.worldEnv.treeMeshes) {
        tm.count = nextTrees;
      }
      this.worldEnv.rockMesh.count = Math.max(
        1,
        Math.round(this.worldEnv.maxRockCount * profile.rockRatio)
      );
    }

    this.updateAtmosphere(0);
    if (emit) this.emitStats(true);
  }

  public applyScenarioConfig(config: ScenarioConfig, resetUnits = true): void {
    this.timeOfDay = config.timeOfDay;
    this.battlefieldPreset = config.battlefieldPreset;
    if (config.scenarioId) {
      this.scenarioId = config.scenarioId;
    }
    this.salvoStaggerSeconds = Math.max(0, Math.min(3.0, Math.round(config.salvoStaggerSeconds * 10) / 10));
    if (config.graphicsQuality && config.graphicsQuality !== this.graphicsQuality) {
      this.applyGraphicsQuality(config.graphicsQuality, false);
    }
    if (config.showCountryBorders !== undefined) {
      this.showCountryBorders = config.showCountryBorders;
      this.middleEastMgr?.setShowCountryBorders(this.showCountryBorders);
      if (!this.showCountryBorders) {
        this.lastEmittedLabelSig = '';
        this.onCountryLabelsChange?.([]);
      }
    }
    const nextMap: MapId = config.mapId ?? this.mapId;
    if (nextMap !== this.mapId) {
      this.switchMap(nextMap, resetUnits);
      return;
    }
    if (resetUnits) {
      this.resetBattlefield();
    } else {
      this.updateAtmosphere(0);
      this.emitStats(true);
    }
  }

  public exportScenarioSnapshot(): SavedScenarioData {
    const cap = this.activeCapitalCenter();
    return {
      version: 1,
      savedAt: Date.now(),
      config: {
        mapId: this.mapId,
        scenarioId: this.scenarioId,
        timeOfDay: this.timeOfDay,
        battlefieldPreset: this.battlefieldPreset,
        salvoStaggerSeconds: this.salvoStaggerSeconds,
        graphicsQuality: this.graphicsQuality,
        showCountryBorders: this.showCountryBorders,
      },
      dynamicClockSeconds: this.dynamicClockSeconds,
      stats: {
        missilesLaunched: this.missilesLaunched,
        interceptsCount: this.interceptsCount,
        impactsCount: this.impactsCount,
      },
      zoneIntegrity: { ...this.zoneIntegrity },
      batteries: this.batteries.map((b) => ({
        x: b.data.position.x,
        z: b.data.position.z,
        ammo: b.data.ammo,
        autoIntercept: b.data.autoIntercept,
        batteryType: b.data.batteryType ?? 'iron_dome',
        hp: b.data.hp ?? getDefaultBatteryMaxHp(b.data.batteryType),
        maxHp: b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType),
        destroyed: Boolean(b.data.destroyed),
      })),
      launchers: this.launchers.map((l) => {
        const tgt = l.data.target ?? {
          x: cap.x,
          y: this.activeTerrainHeight(cap.x, cap.z),
          z: cap.z,
        };
        return {
          x: l.data.position.x,
          z: l.data.position.z,
          targetX: tgt.x,
          targetZ: tgt.z,
          ammo: l.data.ammo,
          fireCooldown: l.data.fireCooldown,
          launcherType: l.data.launcherType ?? 'ballistic',
        };
      }),
      camera: {
        targetX: this.controls.target.x,
        targetY: this.controls.target.y,
        targetZ: this.controls.target.z,
        posX: this.camera.position.x,
        posY: this.camera.position.y,
        posZ: this.camera.position.z,
      },
    };
  }

  public loadScenarioSnapshot(saved: SavedScenarioData): void {
    soundEngine.stopAllContinuousAirflow();
    this.vfx.clearAll();
    this.missiles = [];
    this.interceptors = [];
    this.cramProjectiles = [];
    this.vfx.syncCramProjectiles([]);
    for (const b of this.batteries) this.disposeUnitGroup(b.visual.group);
    for (const l of this.launchers) this.disposeUnitGroup(l.visual.group);
    this.batteries = [];
    this.launchers = [];

    this.timeOfDay = saved.config.timeOfDay;
    this.battlefieldPreset = saved.config.battlefieldPreset;
    this.scenarioId = saved.config.scenarioId ?? 'sandbox';
    this.scenarioOpeningWaveDone = true;
    this.scenarioWaveTimer = 0;
    this.salvoStaggerSeconds = saved.config.salvoStaggerSeconds;
    if (saved.config.graphicsQuality) {
      this.applyGraphicsQuality(saved.config.graphicsQuality, false);
    }
    this.dynamicClockSeconds = saved.dynamicClockSeconds;

    const targetMap: MapId = saved.config.mapId ?? 'coastal_island';
    if (targetMap !== this.mapId) {
      this.switchMap(targetMap, false);
    }
    this.setShowCountryBorders(saved.config.showCountryBorders === true);

    this.missilesLaunched = saved.stats.missilesLaunched;
    this.interceptsCount = saved.stats.interceptsCount;
    this.impactsCount = saved.stats.impactsCount;
    this.resetZoneIntegrity();
    if (saved.zoneIntegrity) {
      for (const z of this.activeDefendedZones()) {
        const val = saved.zoneIntegrity[z.id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          this.zoneIntegrity[z.id] = Math.max(0, Math.min(100, val));
        }
      }
      this.middleEastMgr?.updateZoneIntegrityVisuals(this.zoneIntegrity);
    }
    this.trauma = 0;
    this.cameraFollow = null;
    this.cameraGlide = null;
    this.twistAngularVel = 0;
    this.camLagOffset.set(0, 0, 0);
    this.hasPrevCamBase = false;
    this.cameraFocusMode = 'none';
    this.syncControlsInputMode();

    for (const bRec of saved.batteries) {
      const bt = bRec.batteryType ?? 'iron_dome';
      const entry = this.placeBatteryAt(
        bRec.x,
        bRec.z,
        true,
        bt
      );
      if (entry) {
        const defaultMaxHp = getDefaultBatteryMaxHp(bt);
        const hp = typeof bRec.hp === 'number' ? Math.max(0, Math.min(defaultMaxHp, bRec.hp)) : defaultMaxHp;
        const destroyed = typeof bRec.destroyed === 'boolean' ? bRec.destroyed : hp <= 0;
        entry.data.maxHp = defaultMaxHp;
        entry.data.hp = destroyed ? 0 : hp;
        entry.data.destroyed = destroyed;
        entry.data.ammo = destroyed ? 0 : Math.max(0, Math.min(entry.data.maxAmmo, bRec.ammo));
        entry.data.autoIntercept = destroyed ? false : bRec.autoIntercept;
        this.syncBatteryDamageVisual(entry);
      }
    }

    for (const lRec of saved.launchers) {
      const lType = lRec.launcherType ?? 'ballistic';
      const entry = this.placeLauncherAt(lRec.x, lRec.z, true, lType);
      if (entry) {
        const tgt: Vec3 = {
          x: lRec.targetX,
          y: this.activeTerrainHeight(lRec.targetX, lRec.targetZ),
          z: lRec.targetZ,
        };
        entry.data.target = tgt;
        entry.data.ammo = Math.max(0, Math.min(entry.data.maxAmmo, lRec.ammo));
        entry.data.fireCooldown = Math.max(0, lRec.fireCooldown);
        entry.data.yaw = Math.atan2(tgt.x - entry.data.position.x, tgt.z - entry.data.position.z);
        entry.chassisYaw = entry.data.yaw;
        entry.turretLocalYaw = 0;
        if (entry.visual.turretGroup) entry.visual.turretGroup.rotation.y = 0;
        this.applyLauncherTerrainPose(
          entry.visual,
          entry.data.position.x,
          entry.data.position.y,
          entry.data.position.z,
          entry.data.yaw
        );
        this.syncLauncherVisualState(entry);
      }
    }

    if (saved.camera) {
      this.controls.target.set(saved.camera.targetX, saved.camera.targetY, saved.camera.targetZ);
      this.camera.position.set(saved.camera.posX, saved.camera.posY, saved.camera.posZ);
      this.clampCameraAboveTerrain();
      this.controls.update();
    } else {
      this.focusCameraOnCity();
    }

    this.skipNextTitleReset = true;
    this.updateAtmosphere(0);
    this.emitStats(true);
  }

  public setSimPaused(paused: boolean): void {
    this.simPaused = paused;
  }

  private triggerScenarioOpeningWave(wavePlan: ScenarioWavePlan): void {
    const cap = this.activeCapitalCenter();
    let ballIdx = 0;
    let katIdx = 0;

    for (const l of this.launchers) {
      if (!this.isLauncherReady(l)) continue;
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      const fallbackPool = isKatyusha ? wavePlan.katyushaTargets : wavePlan.ballisticTargets;
      const pickedFallback =
        fallbackPool.length > 0
          ? fallbackPool[(isKatyusha ? katIdx : ballIdx) % fallbackPool.length]
          : cap;
      const rawTgt: Vec3 = l.data.target ?? {
        x: pickedFallback.x,
        y: this.activeTerrainHeight(pickedFallback.x, pickedFallback.z),
        z: pickedFallback.z,
      };
      const tgt = this.resolveLauncherTarget(l, rawTgt);
      l.data.target = { ...tgt };
      l.data.yaw = Math.atan2(tgt.x - l.data.position.x, tgt.z - l.data.position.z);

      if (isKatyusha) {
        l.turretLocalYaw = Math.atan2(
          Math.sin(l.data.yaw - l.chassisYaw),
          Math.cos(l.data.yaw - l.chassisYaw)
        );
        if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = l.turretLocalYaw;
        const salvoCount = Math.min(l.data.ammo, 5);
        if (salvoCount <= 0) continue;
        if (katIdx === 0) {
          this.spawnKatyushaMissile(l, tgt);
          l.data.ammo = Math.max(0, l.data.ammo - 1);
          l.data.salvoTarget = salvoCount > 1 ? { ...tgt } : null;
          l.data.salvoRemaining = Math.max(0, salvoCount - 1);
          l.data.salvoIntervalTimer = salvoCount > 1 ? 0.32 : 0;
          l.data.fireCooldown = l.data.ammo === 0 ? KATYUSHA_RELOAD_SECONDS : 0;
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...tgt };
          l.data.salvoRemaining = salvoCount;
          l.data.salvoIntervalTimer = katIdx * 0.35;
        }
        katIdx += 1;
      } else {
        this.applyLauncherTerrainPose(
          l.visual,
          l.data.position.x,
          l.data.position.y,
          l.data.position.z,
          l.data.yaw
        );
        const delay = ballIdx * Math.max(0.55, this.salvoStaggerSeconds);
        l.data.ammo = 0;
        if (delay <= 0.01) {
          l.data.fireCooldown = l.data.cooldownDuration;
          l.data.salvoRemaining = 0;
          l.data.salvoTarget = null;
          l.data.salvoIntervalTimer = 0;
          this.spawnBallisticMissile(l, tgt);
        } else {
          l.data.fireCooldown = 0;
          l.data.salvoTarget = { ...tgt };
          l.data.salvoRemaining = 1;
          l.data.salvoIntervalTimer = delay;
        }
        ballIdx += 1;
      }
      this.syncLauncherVisualState(l);
    }

    this.emitStats(true);
  }

  public setGameMode(mode: 'title' | 'playing' | 'paused'): void {
    const prev = this.gameMode;
    this.gameMode = mode;
    if (prev === 'title' && mode === 'playing') {
      if (this.skipNextTitleReset) {
        this.skipNextTitleReset = false;
        this.updateAtmosphere(0);
        this.emitStats(true);
        return;
      }

      // Clear title-backdrop demo missiles/trails and reset stats cleanly so gameplay starts at 0/0/0
      this.clearActiveMissiles();
      this.missilesLaunched = 0;
      this.interceptsCount = 0;
      this.impactsCount = 0;
      this.resetZoneIntegrity();
      this.trauma = 0;
      this.twistAngularVel = 0;
      this.camLagOffset.set(0, 0, 0);
      this.hasPrevCamBase = false;

      const scDef = getScenarioDefinition(this.scenarioId);
      this.scenarioOpeningWaveDone = false;
      this.scenarioWaveTimer =
        scDef.hasWaves && scDef.wavePlan ? scDef.wavePlan.initialDelaySec : 0;

      const cap = this.activeCapitalCenter();
      // Preserve scenario target assignments when launching scripted scenarios; default to capital in sandbox
      this.launchers.forEach((l) => {
        const isKat = (l.data.launcherType ?? 'ballistic') === 'katyusha';
        const rawTgt: Vec3 =
          this.scenarioId !== 'sandbox' && l.data.target
            ? l.data.target
            : {
                x: cap.x,
                y: this.activeTerrainHeight(cap.x, cap.z),
                z: cap.z,
              };
        const defaultTarget = this.resolveLauncherTarget(l, rawTgt);
        l.data.target = defaultTarget;
        l.data.yaw = Math.atan2(defaultTarget.x - l.data.position.x, defaultTarget.z - l.data.position.z);
        l.chassisYaw = l.data.yaw;
        l.turretLocalYaw = 0;
        if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = 0;
        l.data.selected = false;
        l.data.ammo = l.data.maxAmmo;
        l.data.fireCooldown = 0;
        l.visual.selectionRing.visible = false;
        this.applyLauncherTerrainPose(
          l.visual,
          l.data.position.x,
          l.data.position.y,
          l.data.position.z,
          l.data.yaw
        );
        if (isKat && l.visual.stabilizerLeft && l.visual.stabilizerRight) {
          l.stabilizerOpen = 1.0;
          l.visual.stabilizerLeft.rotation.x = 0;
          l.visual.stabilizerRight.rotation.x = 0;
        }
        this.syncLauncherVisualState(l);
      });

      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
      if (this.mapId === 'middle_east') {
        if (scDef.focusCenter && scDef.focusOffset) {
          this.controls.target.set(scDef.focusCenter.x, 95, scDef.focusCenter.z);
          this.camera.position.set(
            scDef.focusCenter.x + scDef.focusOffset.x,
            scDef.focusOffset.y,
            scDef.focusCenter.z + scDef.focusOffset.z
          );
        } else {
          this.controls.target.set(ME_RIYADH_CENTER.x + 120, 95, ME_RIYADH_CENTER.z - 80);
          this.camera.position.set(ME_RIYADH_CENTER.x - 1350, 720, ME_RIYADH_CENTER.z + 1250);
        }
      } else {
        this.controls.target.set(360, 55, 50);
        this.camera.position.set(-760, 440, 820);
      }
      this.clampCameraAboveTerrain();
      this.controls.update();
      this.middleEastMgr?.forceRefreshAtCamera(this.camera);
      this.updateAtmosphere(0);
      this.emitStats(true);
    }
  }

  public async prepareTheaterForPlay(
    onProgress?: (state: LoadingProgressState) => void
  ): Promise<void> {
    const token = ++this.prepareLoadToken;
    let currentProgress = 5;
    const emit = (
      phase: LoadingPhase,
      fraction: number,
      tilesLoaded?: number,
      tilesTotal?: number
    ) => {
      if (this.disposed || token !== this.prepareLoadToken) return;
      currentProgress = computeLoadingPercent(phase, fraction, currentProgress);
      onProgress?.({
        phase,
        progress: currentProgress,
        tilesLoaded,
        tilesTotal,
        mapId: this.mapId,
        scenarioId: this.scenarioId,
      });
    };

    const waitNextPaint = () =>
      new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => resolve());
        } else {
          setTimeout(resolve, 16);
        }
      });

    emit('preparing_theater', 0.1);
    await waitNextPaint();
    if (this.disposed || token !== this.prepareLoadToken) return;

    // Preload audio clips opportunistically without ever stalling theater start beyond 900ms
    const audioWait = Promise.race([
      soundEngine.preload(),
      new Promise<void>((resolve) => setTimeout(resolve, 900)),
    ]);

    if (this.mapId === 'middle_east' && this.middleEastMgr) {
      await Promise.all([
        this.middleEastMgr.ensureInitialized(this.camera, (frac) => {
          emit('preparing_theater', frac);
        }),
        audioWait,
      ]);
      if (this.disposed || token !== this.prepareLoadToken) return;

      emit('streaming_dem', 0.05);
      const focal = {
        x: this.controls.target.x,
        z: this.controls.target.z,
      };
      const secondary: { x: number; z: number }[] = [];
      for (let i = 0; i < this.batteries.length; i++) {
        secondary.push(this.batteries[i].data.position);
      }
      for (let i = 0; i < this.launchers.length; i++) {
        secondary.push(this.launchers[i].data.position);
      }

      await this.middleEastMgr.preloadRegionalAreaAndSettle(
        focal,
        secondary,
        this.camera,
        (loaded, total) => {
          const frac = total > 0 ? loaded / total : 1;
          emit('streaming_dem', frac, loaded, total);
        },
        4500
      );
      if (this.disposed || token !== this.prepareLoadToken) return;
    } else {
      emit('preparing_theater', 0.65);
      await audioWait;
      if (this.disposed || token !== this.prepareLoadToken) return;
      emit('streaming_dem', 0.85);
      await waitNextPaint();
      if (this.disposed || token !== this.prepareLoadToken) return;
    }

    emit('building_terrain', 0.3);
    this.resnapDeployedUnitsToTerrain();
    this.clampCameraAboveTerrain();
    this.controls.update();
    if (this.mapId === 'middle_east' && this.middleEastMgr) {
      this.middleEastMgr.forceRefreshAtCamera(this.camera);
    }
    this.updateAtmosphere(0);
    emit('building_terrain', 1.0);
    await waitNextPaint();
    if (this.disposed || token !== this.prepareLoadToken) return;

    emit('warming_shaders', 0.4);
    if (!this.isSoftwareGl) {
      this.vfx.prewarmShaders(this.renderer, this.scene, this.camera);
    }
    if (this.composer && this.useBloom && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    emit('warming_shaders', 1.0);
    await waitNextPaint();
    if (this.disposed || token !== this.prepareLoadToken) return;

    this.emitStats(true);
    emit('ready', 1.0);
  }

  public resetBattlefield(): void {
    soundEngine.stopAllContinuousAirflow();
    this.vfx.clearAll();
    this.missiles = [];
    this.interceptors = [];
    this.cramProjectiles = [];
    this.vfx.syncCramProjectiles([]);

    for (const b of this.batteries) this.disposeUnitGroup(b.visual.group);
    for (const l of this.launchers) this.disposeUnitGroup(l.visual.group);
    this.batteries = [];
    this.launchers = [];

    this.missilesLaunched = 0;
    this.interceptsCount = 0;
    this.impactsCount = 0;
    this.resetZoneIntegrity();
    this.trauma = 0;
    this.twistAngularVel = 0;
    this.camLagOffset.set(0, 0, 0);
    this.hasPrevCamBase = false;
    this.cameraFollow = null;
    this.cameraGlide = null;
    this.cameraFocusMode = 'none';
    const scDef = getScenarioDefinition(this.scenarioId);
    this.scenarioOpeningWaveDone = false;
    this.scenarioWaveTimer =
      scDef.hasWaves && scDef.wavePlan ? scDef.wavePlan.initialDelaySec : 0;
    this.syncControlsInputMode();
    this.lastBallisticFocusKey = null;
    this.lastDefenseFocusKey = null;
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;

    this.seedInitialDeployment();
    this.updateAtmosphere(0);
    this.emitStats(true);
  }

  private disposeObjectTree(root: THREE.Object3D, removeFromScene = true): void {
    if (removeFromScene) {
      this.scene.remove(root);
    }
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const collectTex = (t: unknown) => {
      if (t instanceof THREE.Texture && t.userData?.sharedResource !== true) {
        textures.add(t);
      }
    };

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        if (obj.geometry && obj.geometry.userData?.sharedResource !== true) {
          geometries.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || m.userData?.sharedResource === true) continue;
          materials.add(m);
          const anyMat = m as unknown as Record<string, unknown>;
          collectTex(anyMat.map);
          collectTex(anyMat.normalMap);
          collectTex(anyMat.roughnessMap);
          collectTex(anyMat.metalnessMap);
          collectTex(anyMat.emissiveMap);
          collectTex(anyMat.alphaMap);
          collectTex(anyMat.aoMap);
          collectTex(anyMat.bumpMap);
          collectTex(anyMat.lightMap);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    textures.forEach((t) => t.dispose());
    materials.forEach((m) => m.dispose());
  }

  private disposeUnitGroup(root: THREE.Object3D): void {
    this.disposeObjectTree(root, true);
  }

  public removeBatteryById(id: string): boolean {
    const idx = this.batteries.findIndex((b) => b.data.id === id);
    if (idx === -1) return false;
    const [removed] = this.batteries.splice(idx, 1);
    this.disposeUnitGroup(removed.visual.group);
    if (this.selectedBatteryId === id) {
      this.selectedBatteryId = null;
    }
    soundEngine.playUiPing(320);
    this.emitStats(true);
    return true;
  }

  public removeLauncherById(id: string): boolean {
    const idx = this.launchers.findIndex((l) => l.data.id === id);
    if (idx === -1) return false;
    const [removed] = this.launchers.splice(idx, 1);
    this.disposeUnitGroup(removed.visual.group);
    if (!this.launchers.some((l) => l.data.selected && l.data.ammo > 0 && l.data.fireCooldown <= 0)) {
      this.previewArcLine.visible = false;
      this.targetReticle.visible = false;
    }
    soundEngine.playUiPing(320);
    this.emitStats(true);
    return true;
  }

  public deleteSelectedLaunchers(): number {
    const selectedIds = this.launchers.filter((l) => l.data.selected).map((l) => l.data.id);
    if (selectedIds.length === 0) return 0;
    for (const id of selectedIds) {
      const idx = this.launchers.findIndex((l) => l.data.id === id);
      if (idx !== -1) {
        const [removed] = this.launchers.splice(idx, 1);
        this.disposeUnitGroup(removed.visual.group);
      }
    }
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;
    soundEngine.playUiPing(320);
    this.emitStats(true);
    return selectedIds.length;
  }

  public clearActiveMissiles(): void {
    soundEngine.stopAllContinuousAirflow();
    this.vfx.clearAll();
    this.missiles = [];
    this.interceptors = [];
    this.cramProjectiles = [];
    this.vfx.syncCramProjectiles([]);
    this.cameraFollow = null;
    this.cameraGlide = null;
    if (this.cameraFocusMode !== 'none') {
      this.cameraFocusMode = 'none';
    }
    this.syncControlsInputMode();
    this.flushOrbitControlsDeltas();
    this.previewArcLine.visible = false;
    this.targetReticle.visible = false;
    for (const l of this.launchers) {
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      l.data.ammo = l.data.maxAmmo;
      l.data.nextTubeIndex = 0;
      l.data.fireCooldown = 0;
      l.data.salvoRemaining = 0;
      l.data.salvoTarget = null;
      l.data.salvoIntervalTimer = 0;
      l.launchAnimAge = -1;
      l.recoilImpulse = 0;
      l.railPitch = isKatyusha ? -0.78 : -Math.PI * 0.34;
      l.clampOpen = 0;
      l.umbilicalOpen = 0;
      l.slideOffset = 0;
      l.suspHeave = 0;
      l.suspHeaveVel = 0;
      l.suspPitch = 0;
      l.suspPitchVel = 0;
      l.suspRoll = 0;
      l.suspRollVel = 0;
      l.rackRecoil = 0;
      l.rackRecoilVel = 0;
      l.turretLocalYaw = 0;
      if (l.visual.turretGroup) l.visual.turretGroup.rotation.y = 0;
      if (l.tubeBlastAges) l.tubeBlastAges.fill(0);
      if (isKatyusha && l.visual.stabilizerLeft && l.visual.stabilizerRight) {
        l.stabilizerOpen = 1.0;
        l.visual.stabilizerLeft.rotation.x = 0;
        l.visual.stabilizerRight.rotation.x = 0;
      }
      l.visual.chassisPivot.position.set(0, 0, 0);
      l.visual.chassisPivot.rotation.set(0, 0, 0);
      l.visual.erectorGroup.position.z = isKatyusha ? -0.06 : 0;
      this.updateLauncherKinematics(l, 0.05);
      this.syncLauncherVisualState(l);
    }
    for (const b of this.batteries) {
      b.data.ammo = b.data.maxAmmo;
      b.data.reloadTimer = 0;
      b.data.fireCooldown = 0;
      b.data.lockedTargetId = null;
      b.data.cramBurstTimer = 0;
      b.data.cramBurstPause = 0;
      b.data.cramFireAcc = 0;
      b.data.cramBarrelSpin = 0;
      b.podRecoil = 0;
      if (b.canisterLidAngles) {
        b.canisterLidAngles.fill(0);
      }
      if (b.visual.canisterLids) {
        for (const lid of b.visual.canisterLids) lid.rotation.x = 0;
      }
    }
    this.emitStats(true);
  }

  public focusCameraOnCity(): void {
    this.cameraFollow = null;
    this.cameraGlide = null;
    this.cameraFocusMode = 'none';
    this.userKeyElevated = false;
    this.zoomInPulse = 0;
    this.twistAngularVel = 0;
    this.syncControlsInputMode();
    if (this.mapId === 'middle_east') {
      const scDef = getScenarioDefinition(this.scenarioId);
      if (scDef.focusCenter && scDef.focusOffset) {
        this.controls.target.set(scDef.focusCenter.x, 95, scDef.focusCenter.z);
        this.camera.position.set(
          scDef.focusCenter.x + scDef.focusOffset.x,
          scDef.focusOffset.y,
          scDef.focusCenter.z + scDef.focusOffset.z
        );
      } else {
        this.controls.target.set(ME_RIYADH_CENTER.x + 120, 95, ME_RIYADH_CENTER.z - 80);
        this.camera.position.set(ME_RIYADH_CENTER.x - 1350, 720, ME_RIYADH_CENTER.z + 1250);
      }
    } else {
      this.controls.target.set(360, 55, 50);
      this.camera.position.set(-760, 440, 820);
    }
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
    if (this.mapId === 'middle_east') {
      this.middleEastMgr?.forceRefreshAtCamera(this.camera);
    }
    this.emitStats(true);
  }

  public clearCameraFollowFocus(): void {
    this.clearCameraFocus();
  }

  public panCameraScreen(dxNorm: number, dyNorm: number): void {
    if (this.gameMode !== 'playing') return;
    if (this.cameraFollow || this.cameraGlide || this.cameraFocusMode !== 'none') {
      this.clearCameraFocus();
    }
    this.camera.getWorldDirection(_camForward);
    _camForward.y = 0;
    if (_camForward.lengthSq() < 1e-4) _camForward.set(0, 0, -1);
    else _camForward.normalize();
    _camRight.crossVectors(_camForward, _worldUp).normalize();

    const stepDist = Math.max(90, this.camera.position.distanceTo(this.controls.target) * 0.28);
    const halfX = this.activeHalfX();
    const halfZ = this.activeHalfZ();

    const moveX = (_camRight.x * dxNorm + _camForward.x * dyNorm) * stepDist;
    const moveZ = (_camRight.z * dxNorm + _camForward.z * dyNorm) * stepDist;
    const nextX = THREE.MathUtils.clamp(this.controls.target.x + moveX, -halfX, halfX);
    const nextZ = THREE.MathUtils.clamp(this.controls.target.z + moveZ, -halfZ, halfZ);
    const ax = nextX - this.controls.target.x;
    const az = nextZ - this.controls.target.z;
    this.controls.target.x += ax;
    this.controls.target.z += az;
    this.camera.position.x += ax;
    this.camera.position.z += az;
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
  }

  public orbitCameraStep(dAzimuthRad: number): void {
    if (this.gameMode !== 'playing') return;
    this.cameraGlide = null;
    if (this.cameraFollow) {
      this.cameraFollow.userOrbitOverride = true;
    }
    _orbitOffset.subVectors(this.camera.position, this.controls.target);
    _orbitOffset.applyAxisAngle(_worldUp, dAzimuthRad);
    this.camera.position.copy(this.controls.target).add(_orbitOffset);
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
  }

  public zoomCameraStep(scaleFactor: number): void {
    if (this.gameMode !== 'playing') return;
    this.cameraGlide = null;
    if (this.cameraFollow) {
      this.cameraFollow.userOrbitOverride = true;
    } else if (scaleFactor < 1) {
      this.zoomInPulse = 0.24;
      this.userKeyElevated = false;
    }
    _orbitOffset.subVectors(this.camera.position, this.controls.target);
    const prevDist = _orbitOffset.length();
    const nextDist = THREE.MathUtils.clamp(
      prevDist * scaleFactor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    _orbitOffset.normalize().multiplyScalar(nextDist);
    this.camera.position.copy(this.controls.target).add(_orbitOffset);
    this.clampCameraAboveTerrain(0.016, prevDist, nextDist);
    this.flushOrbitControlsDeltas();
  }

  public elevateCameraStep(direction: 1 | -1): void {
    if (this.gameMode !== 'playing') return;
    if (this.cameraFollow || this.cameraGlide || this.cameraFocusMode !== 'none') {
      this.clearCameraFocus();
    }
    const activeSea = this.activeSeaLevel();
    const maxPanY = this.mapId === 'middle_east' ? 140000 : 12000;
    const stepY = direction * Math.max(60, this.camera.position.y * 0.18);
    const ground = Math.max(
      activeSea,
      this.sampleMaxGroundAround(this.controls.target.x, this.controls.target.z, 10)
    );
    const nextTargetY = THREE.MathUtils.clamp(this.controls.target.y + stepY, ground + 8, maxPanY);
    const applied = nextTargetY - this.controls.target.y;
    this.controls.target.y += applied;
    this.camera.position.y += applied;
    if (direction > 0) {
      this.userKeyElevated = true;
    } else if (nextTargetY <= ground + 12) {
      this.userKeyElevated = false;
    }
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
  }

  public pitchCameraStep(dPolarRad: number): void {
    if (this.gameMode !== 'playing') return;
    this.cameraGlide = null;
    if (this.cameraFollow) {
      this.cameraFollow.userOrbitOverride = true;
    }
    _orbitOffset.subVectors(this.camera.position, this.controls.target);
    const radius = Math.max(16, _orbitOffset.length());
    const theta = Math.atan2(_orbitOffset.x, _orbitOffset.z);
    const curPhi = Math.acos(THREE.MathUtils.clamp(_orbitOffset.y / radius, -1, 1));
    const nextPhi = THREE.MathUtils.clamp(curPhi + dPolarRad, 0.08, Math.PI * 0.475);
    _orbitOffset.set(
      radius * Math.sin(nextPhi) * Math.sin(theta),
      radius * Math.cos(nextPhi),
      radius * Math.sin(nextPhi) * Math.cos(theta)
    );
    this.camera.position.copy(this.controls.target).add(_orbitOffset);
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
  }

  public setTopDownCameraView(): void {
    if (this.gameMode !== 'playing') return;
    this.cameraFollow = null;
    this.cameraGlide = null;
    this.cameraFocusMode = 'none';
    this.syncControlsInputMode();
    const dist = Math.max(
      900,
      this.camera.position.distanceTo(this.controls.target),
      this.mapId === 'middle_east' ? 28000 : 1750
    );
    this.camera.position.set(
      this.controls.target.x,
      this.controls.target.y + dist * 0.985,
      this.controls.target.z + dist * 0.17
    );
    this.clampCameraAboveTerrain();
    this.flushOrbitControlsDeltas();
    soundEngine.playUiPing(600);
    this.emitStats(true);
  }

  private startSmoothCameraFocus(
    target: Vec3,
    offset: Vec3,
    follow: {
      kind: 'missile' | 'interceptor';
      id: string;
      pos: Vec3;
      chaseDir: Vec3;
      refSide?: Vec3;
      chaseDist: number;
      chaseHeight: number;
      camYawDeg?: number;
      camDist?: number;
      camElev?: number;
      camForwardMix?: number;
    } | null
  ): void {
    _focusTarget.set(target.x, target.y, target.z);
    _focusOffset.set(offset.x, offset.y, offset.z);

    // If camera is far across the theatre, center pivot on the target and start approach smoothly without offset lag
    const dist = this.camera.position.distanceTo(_focusTarget);
    if (dist > 240) {
      const startLen = Math.max(95, Math.min(Math.max(165, _focusOffset.length() * 2.1), dist * 0.35));
      const startOffset = _focusOffset.clone().normalize().multiplyScalar(startLen);
      this.controls.target.copy(_focusTarget);
      this.camera.position.copy(_focusTarget).add(startOffset);
      this.clampCameraAboveTerrain();
    }

    this.cameraGlide = {
      targetGoal: _focusTarget.clone(),
      offsetGoal: _focusOffset.clone(),
      remaining: 0.45,
    };

    const chaseDirVec = follow
      ? new THREE.Vector3(follow.chaseDir.x, follow.chaseDir.y, follow.chaseDir.z).normalize()
      : new THREE.Vector3(0, 1, 0);
    let initSide: THREE.Vector3;
    if (follow?.refSide) {
      initSide = new THREE.Vector3(follow.refSide.x, follow.refSide.y, follow.refSide.z);
    } else {
      initSide = new THREE.Vector3().crossVectors(chaseDirVec, _worldUp);
      if (initSide.lengthSq() < 1e-4) initSide.set(1, 0, 0);
      else initSide.normalize();
    }

    this.cameraFollow = follow
      ? {
          kind: follow.kind,
          id: follow.id,
          lastPos: new THREE.Vector3(follow.pos.x, follow.pos.y, follow.pos.z),
          chaseDir: chaseDirVec,
          refSide: initSide,
          chaseDist: follow.chaseDist,
          chaseHeight: follow.chaseHeight,
          camYawDeg: follow.camYawDeg ?? 0,
          camDist: follow.camDist ?? follow.chaseDist,
          camElev: follow.camElev ?? follow.chaseHeight,
          camForwardMix: follow.camForwardMix ?? -1,
          userOrbitOverride: true,
        }
      : null;
    this.syncControlsInputMode();
    this.flushOrbitControlsDeltas();
  }

  public cycleBallisticCamera(): boolean {
    if (this.gameMode !== 'playing') return false;

    this.launcherDataScratch.length = 0;
    for (let i = 0; i < this.launchers.length; i++) {
      this.launcherDataScratch.push(this.launchers[i].data);
    }
    const items = buildBallisticCameraCycle(this.missiles, this.launcherDataScratch);
    const chosen = pickNextCycleItem(
      items,
      this.cameraFocusMode === 'ballistic',
      this.lastBallisticFocusKey
    );
    if (!chosen) {
      soundEngine.playUiPing(240);
      return false;
    }

    this.lastBallisticFocusKey = chosen.key;
    this.cameraFocusMode = 'ballistic';

    if (chosen.kind === 'missile') {
      const m = this.missiles.find((cand) => cand.id === chosen.id && cand.alive);
      if (!m) return false;
      const isKatyushaRocket = (m.missileKind ?? 'ballistic') === 'katyusha';
      const vLen = Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z);
      const dir: Vec3 =
        vLen > 1
          ? { x: m.velocity.x / vLen, y: m.velocity.y / vLen, z: m.velocity.z / vLen }
          : { x: -1, y: 0.25, z: 0 };
      const dna = m.flightDna;
      const chaseDist = isKatyushaRocket ? 28 : dna ? dna.camAscentDist : 60;
      const chaseHeight = isKatyushaRocket ? 7 : dna ? dna.camAscentElevOffset : 14;
      const yawDeg = isKatyushaRocket ? 22 : dna ? dna.camAscentYawDeg : 24;

      _velDir.set(dir.x, dir.y, dir.z).normalize();
      _camSide.crossVectors(_velDir, _worldUp);
      if (_camSide.lengthSq() < 1e-4) _camSide.set(1, 0, 0);
      else _camSide.normalize();

      const chaseRes = computeChaseCameraVectors({
        entityPos: m.position,
        chaseDir: dir,
        refSide: { x: _camSide.x, y: _camSide.y, z: _camSide.z },
        isBallistic: true,
        yawDeg,
        dist: chaseDist,
        elev: chaseHeight,
        forwardMix: -1,
        lookLead: 0,
        groundYAtGoal: this.activeTerrainHeight(m.position.x, m.position.z),
        seaLevel: this.activeSeaLevel(),
      });
      const offset: Vec3 = {
        x: chaseRes.goalPos.x - m.position.x,
        y: chaseRes.goalPos.y - m.position.y,
        z: chaseRes.goalPos.z - m.position.z,
      };
      this.startSmoothCameraFocus(m.position, offset, {
        kind: 'missile',
        id: m.id,
        pos: m.position,
        chaseDir: dir,
        refSide: chaseRes.nextRefSide,
        chaseDist,
        chaseHeight,
        camYawDeg: yawDeg,
        camDist: chaseDist,
        camElev: chaseHeight,
        camForwardMix: -1,
      });
      soundEngine.playUiPing(isKatyushaRocket ? 790 : 720);
    } else {
      const l = this.launchers.find((cand) => cand.data.id === chosen.id);
      if (!l) return false;
      const isKatyusha = (l.data.launcherType ?? 'ballistic') === 'katyusha';
      const cap = this.activeCapitalCenter();
      const aim = l.data.target ?? { x: cap.x, y: 0, z: cap.z };
      const dx = aim.x - l.data.position.x;
      const dz = aim.z - l.data.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      const pos: Vec3 = {
        x: l.data.position.x,
        y: l.data.position.y + (isKatyusha ? 2.5 : 5),
        z: l.data.position.z,
      };
      const distBack = isKatyusha ? 26 : 52;
      const distSide = isKatyusha ? 18 : 34;
      const heightOff = isKatyusha ? 13 : 26;
      const offset: Vec3 = {
        x: -dirX * distBack - dirZ * distSide,
        y: heightOff,
        z: -dirZ * distBack + dirX * distSide,
      };
      this.startSmoothCameraFocus(pos, offset, null);
      soundEngine.playUiPing(isKatyusha ? 640 : 580);
    }

    this.emitStats(true);
    return true;
  }

  public cycleDefenseCamera(): boolean {
    if (this.gameMode !== 'playing') return false;

    this.batteryDataScratch.length = 0;
    for (let i = 0; i < this.batteries.length; i++) {
      this.batteryDataScratch.push(this.batteries[i].data);
    }
    const items = buildDefenseCameraCycle(this.interceptors, this.batteryDataScratch);
    const chosen = pickNextCycleItem(
      items,
      this.cameraFocusMode === 'defense',
      this.lastDefenseFocusKey
    );
    if (!chosen) {
      soundEngine.playUiPing(240);
      return false;
    }

    this.lastDefenseFocusKey = chosen.key;
    this.cameraFocusMode = 'defense';

    if (chosen.kind === 'interceptor') {
      const ic = this.interceptors.find((cand) => cand.id === chosen.id && cand.alive);
      if (!ic) return false;
      const isS400Ic = ic.kind === 's400_40n6';
      const vLen = Math.hypot(ic.velocity.x, ic.velocity.y, ic.velocity.z);
      const dir: Vec3 =
        vLen > 1
          ? { x: ic.velocity.x / vLen, y: ic.velocity.y / vLen, z: ic.velocity.z / vLen }
          : { x: 1, y: 0.35, z: 0 };
      const chaseDist = isS400Ic ? 64 : 42;
      const chaseHeight = isS400Ic ? 16 : 10;
      const clampedY = Math.min(dir.y, 0.42);
      const offset: Vec3 = {
        x: -dir.x * chaseDist,
        y: -clampedY * chaseDist + chaseHeight,
        z: -dir.z * chaseDist,
      };
      this.startSmoothCameraFocus(ic.position, offset, {
        kind: 'interceptor',
        id: ic.id,
        pos: ic.position,
        chaseDir: dir,
        chaseDist,
        chaseHeight,
      });
      soundEngine.playUiPing(isS400Ic ? 740 : 800);
    } else {
      const b = this.batteries.find((cand) => cand.data.id === chosen.id);
      if (!b) return false;
      const bt = b.data.batteryType ?? 'iron_dome';
      const isS400Bat = bt === 's400';
      const isCramBat = bt === 'cram';
      const pos: Vec3 = {
        x: b.data.position.x,
        y: b.data.position.y + (isS400Bat ? 6 : isCramBat ? 3.5 : 4.5),
        z: b.data.position.z,
      };
      const offset: Vec3 = isS400Bat
        ? { x: -64, y: 31, z: 58 }
        : isCramBat
          ? { x: -24, y: 13, z: 22 }
          : { x: -42, y: 22, z: 38 };
      this.startSmoothCameraFocus(pos, offset, null);
      soundEngine.playUiPing(isS400Bat ? 540 : isCramBat ? 660 : 600);
    }

    this.emitStats(true);
    return true;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const initTwoFingerState = () => {
      if (this.touchPointers.size !== 2) {
        this.twistState = null;
        return;
      }
      const entries = Array.from(this.touchPointers.entries());
      const [idA, pA] = entries[0];
      const [idB, pB] = entries[1];
      this.twistState = {
        idA,
        idB,
        prevAngle: Math.atan2(pB.y - pA.y, pB.x - pA.x),
        prevDist: Math.hypot(pB.x - pA.x, pB.y - pA.y),
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      soundEngine.unlock();
      this.twistAngularVel = 0;
      if (this.cameraFollow && this.cameraGlide) {
        // Yield initial framing glide immediately when user touches/clicks so manual orbit starts smoothly
        _pivotErr.subVectors(this.cameraFollow.lastPos, this.controls.target);
        this.controls.target.add(_pivotErr);
        this.camera.position.add(_pivotErr);
        this.cameraGlide = null;
      }
      if (e.pointerType === 'touch') {
        this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touchPointers.size >= 2) {
          this.gestureHadMultiTouch = true;
          this.pointerDownId = null;
          initTwoFingerState();
        } else if (!this.gestureHadMultiTouch) {
          this.pointerDownId = e.pointerId;
          this.pointerDownPos.x = e.clientX;
          this.pointerDownPos.y = e.clientY;
          this.pointerDownTime = performance.now();
        }
      } else {
        this.pointerDownId = e.pointerId;
        this.pointerDownPos.x = e.clientX;
        this.pointerDownPos.y = e.clientY;
        this.pointerDownTime = performance.now();
        this.gestureHadMultiTouch = false;
      }
      if (this.tool === 'pan') {
        dom.style.cursor = 'grabbing';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.pointerDownId === e.pointerId && !this.gestureHadMultiTouch) {
        const drag = Math.hypot(
          e.clientX - this.pointerDownPos.x,
          e.clientY - this.pointerDownPos.y
        );
        if (this.cameraFollow && drag > 5) {
          this.cameraFollow.userOrbitOverride = true;
        }
      }

      if (e.pointerType === 'touch' && this.touchPointers.has(e.pointerId)) {
        this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.touchPointers.size === 2 && this.twistState && this.gameMode === 'playing') {
          const pA = this.touchPointers.get(this.twistState.idA);
          const pB = this.touchPointers.get(this.twistState.idB);
          if (pA && pB) {
            const dx = pB.x - pA.x;
            const dy = pB.y - pA.y;
            const currDist = Math.hypot(dx, dy);
            const currAngle = Math.atan2(dy, dx);

            // Detect pinch-in even when radius is near minDistance so sky-to-ground descent still works
            if (currDist < this.twistState.prevDist - 0.6 && !this.cameraFollow) {
              this.zoomInPulse = 0.24;
              this.userKeyElevated = false;
            }

            if (currDist > 26 && this.twistState.prevDist > 26) {
              const dAngle = Math.atan2(
                Math.sin(currAngle - this.twistState.prevAngle),
                Math.cos(currAngle - this.twistState.prevAngle)
              );
              if (Math.abs(dAngle) > 0.0005 && Math.abs(dAngle) < 0.6) {
                if (this.cameraFollow) {
                  this.cameraFollow.userOrbitOverride = true;
                }
                const stepAngle = dAngle * 1.15;
                this.twistAngularVel = THREE.MathUtils.lerp(
                  this.twistAngularVel,
                  THREE.MathUtils.clamp(stepAngle * 42, -2.4, 2.4),
                  0.45
                );
                // Right-finger-down + left-finger-up (dAngle > 0) turns screen left; opposite turns right
                _orbitOffset.subVectors(this.camera.position, this.controls.target);
                _orbitOffset.applyAxisAngle(_worldUp, stepAngle);
                this.camera.position.copy(this.controls.target).add(_orbitOffset);
                const activeSea = this.activeSeaLevel();
                const camGround = Math.max(
                  activeSea,
                  this.activeTerrainHeight(this.camera.position.x, this.camera.position.z)
                );
                if (this.camera.position.y < camGround + 7) {
                  this.camera.position.y = camGround + 7;
                }
                this.camera.lookAt(this.controls.target);
              }
            }

            this.twistState.prevAngle = currAngle;
            this.twistState.prevDist = currDist;
          }
          return;
        }
      }

      if (this.gameMode !== 'playing') return;
      if (this.tool === 'pan' || this.touchPointers.size >= 2) return;
      const now = performance.now();
      if (now - this.lastHoverRaycast < 45) return;
      if (
        this.lastHoverTool === this.tool &&
        Math.abs(e.clientX - this.lastHoverClientX) < 1.5 &&
        Math.abs(e.clientY - this.lastHoverClientY) < 1.5
      ) {
        return;
      }
      this.lastHoverRaycast = now;
      this.lastHoverClientX = e.clientX;
      this.lastHoverClientY = e.clientY;
      this.lastHoverTool = this.tool;

      const hitPoint = this.raycastTerrain(e.clientX, e.clientY);
      if (
        this.tool === 'place_battery' ||
        this.tool === 'place_s400' ||
        this.tool === 'place_cram' ||
        this.tool === 'place_launcher' ||
        this.tool === 'place_katyusha'
      ) {
        if (hitPoint && this.activeIsValidLandPoint(hitPoint.x, hitPoint.z)) {
          const isS400 = this.tool === 'place_s400';
          const isCram = this.tool === 'place_cram';
          const isKatyusha = this.tool === 'place_katyusha';
          const valid = this.canPlaceUnitAt(hitPoint.x, hitPoint.z, isS400 ? 28 : isCram ? 20 : 22);
          updateTerrainRingGeometry(
            this.placementCursorGeo,
            isS400 ? 10.5 : 7.2,
            isS400 ? 13.4 : 9.6,
            hitPoint.x,
            hitPoint.z,
            0.75,
            false,
            0,
            this.activeTerrainHeight
          );
          (this.placementCursor.material as THREE.MeshBasicMaterial).color.setHex(
            !valid
              ? 0xef4444
              : isS400
                ? 0x10b981
                : isCram
                  ? 0x22d3ee
                  : this.tool === 'place_battery'
                    ? 0x38bdf8
                    : isKatyusha
                      ? 0xfb923c
                      : 0xf59e0b
          );
          this.placementCursor.visible = true;
        } else {
          this.placementCursor.visible = false;
        }
      } else if (this.tool === 'delete') {
        const picked = this.pickUnitNearScreenPoint(e.clientX, e.clientY, true, true);
        if (picked) {
          const pos =
            picked.kind === 'battery'
              ? picked.battery.data.position
              : picked.launcher.data.position;
          updateTerrainRingGeometry(
            this.placementCursorGeo,
            8.2,
            10.6,
            pos.x,
            pos.z,
            0.85,
            false,
            0,
            this.activeTerrainHeight
          );
          (this.placementCursor.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
          this.placementCursor.visible = true;
        } else {
          this.placementCursor.visible = false;
        }
      } else if (this.tool === 'target') {
        const hoveredLauncher = this.pickUnitNearScreenPoint(e.clientX, e.clientY, false, true);
        if (hoveredLauncher && hoveredLauncher.kind === 'launcher') {
          updateTerrainRingGeometry(
            this.placementCursorGeo,
            7.2,
            9.2,
            hoveredLauncher.launcher.data.position.x,
            hoveredLauncher.launcher.data.position.z,
            0.8,
            false,
            0,
            this.activeTerrainHeight
          );
          (this.placementCursor.material as THREE.MeshBasicMaterial).color.setHex(
            (hoveredLauncher.launcher.data.launcherType ?? 'ballistic') === 'katyusha'
              ? 0xfb923c
              : 0xf59e0b
          );
          this.placementCursor.visible = true;
          dom.style.cursor = 'pointer';
        } else {
          this.placementCursor.visible = false;
          dom.style.cursor = 'crosshair';
        }
        if (hitPoint) this.updatePreviewArc(hitPoint);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touchPointers.delete(e.pointerId);
        if (this.touchPointers.size === 2) {
          initTwoFingerState();
        } else {
          this.twistState = null;
        }
      }

      if (this.tool === 'pan') {
        dom.style.cursor = 'grab';
      }

      const canTap =
        this.gameMode === 'playing' &&
        this.tool !== 'pan' &&
        !this.gestureHadMultiTouch &&
        e.pointerId === this.pointerDownId &&
        e.button !== 2;

      if (e.pointerType !== 'touch' || this.touchPointers.size === 0) {
        this.gestureHadMultiTouch = false;
        this.pointerDownId = null;
      }

      if (!canTap) return;

      // Only treat short non-drag clicks/taps as placement/selection/launch actions!
      const moveDist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      const elapsed = performance.now() - this.pointerDownTime;
      if (moveDist > 11 || elapsed > 450) return;

      this.handleCanvasTap(e.clientX, e.clientY);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touchPointers.delete(e.pointerId);
        this.twistState = null;
        if (this.touchPointers.size === 0) {
          this.gestureHadMultiTouch = false;
          this.pointerDownId = null;
        }
      }
      if (this.tool === 'pan') {
        dom.style.cursor = 'grab';
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && (this.cameraFollow || this.cameraGlide)) {
        this.clearCameraFocus();
      }
      this.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    const onBlur = () => {
      this.keys.clear();
      this.touchPointers.clear();
      this.twistState = null;
      this.gestureHadMultiTouch = false;
      this.pointerDownId = null;
    };

    const onControlsStart = () => {
      if (!this.cameraFollow) {
        this.cameraGlide = null;
      } else if (this.cameraGlide) {
        _pivotErr.subVectors(this.cameraFollow.lastPos, this.controls.target);
        this.controls.target.add(_pivotErr);
        this.camera.position.add(_pivotErr);
        this.cameraGlide = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.cameraFollow) {
        this.cameraFollow.userOrbitOverride = true;
        if (this.cameraGlide) {
          _pivotErr.subVectors(this.cameraFollow.lastPos, this.controls.target);
          this.controls.target.add(_pivotErr);
          this.camera.position.add(_pivotErr);
          this.cameraGlide = null;
        }
      } else if (e.deltaY < 0) {
        this.zoomInPulse = 0.24;
        this.userKeyElevated = false;
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerCancel);
    dom.addEventListener('wheel', onWheel, { passive: true });
    this.controls.addEventListener('start', onControlsStart);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('wheel', onWheel);
      this.controls.removeEventListener('start', onControlsStart);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }

  private cleanupListeners: () => void = () => {};

  private updateNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  /**
   * Analytical ray-heightfield intersection (~0.02ms vs 25ms+ brute-force 231k-tri raycaster).
   */
  private raycastTerrain(clientX: number, clientY: number): Vec3 | null {
    this.updateNdc(clientX, clientY);
    _raycaster.setFromCamera(_ndc, this.camera);
    const ox = _raycaster.ray.origin.x;
    const oy = _raycaster.ray.origin.y;
    const oz = _raycaster.ray.origin.z;
    const dx = _raycaster.ray.direction.x;
    const dy = _raycaster.ray.direction.y;
    const dz = _raycaster.ray.direction.z;

    const halfX = this.activeHalfX();
    const halfZ = this.activeHalfZ();
    const activeSea = this.activeSeaLevel();
    const yMax = this.mapId === 'middle_east' ? 1800 : 1400;
    let tMin = 2.0;
    let tMax = this.mapId === 'middle_east' ? 380000 : 88000;

    if (Math.abs(dx) < 1e-8) {
      if (ox < -halfX || ox > halfX) return null;
    } else {
      const invX = 1 / dx;
      const tx1 = (-halfX - ox) * invX;
      const tx2 = (halfX - ox) * invX;
      tMin = Math.max(tMin, Math.min(tx1, tx2));
      tMax = Math.min(tMax, Math.max(tx1, tx2));
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < -200 || oy > yMax) return null;
    } else {
      const invY = 1 / dy;
      const ty1 = (-200 - oy) * invY;
      const ty2 = (yMax - oy) * invY;
      tMin = Math.max(tMin, Math.min(ty1, ty2));
      tMax = Math.min(tMax, Math.max(ty1, ty2));
    }

    if (Math.abs(dz) < 1e-8) {
      if (oz < -halfZ || oz > halfZ) return null;
    } else {
      const invZ = 1 / dz;
      const tz1 = (-halfZ - oz) * invZ;
      const tz2 = (halfZ - oz) * invZ;
      tMin = Math.max(tMin, Math.min(tz1, tz2));
      tMax = Math.min(tMax, Math.max(tz1, tz2));
    }

    if (tMin >= tMax) return null;

    let tPrev = tMin;
    let t = tMin;
    while (t <= tMax) {
      const rx = ox + dx * t;
      const ry = oy + dy * t;
      const rz = oz + dz * t;
      const h = Math.max(activeSea, this.activeTerrainHeight(rx, rz));
      if (ry <= h) {
        let lo = tPrev;
        let hi = t;
        for (let k = 0; k < 8; k++) {
          const mid = (lo + hi) * 0.5;
          const mx = ox + dx * mid;
          const my = oy + dy * mid;
          const mz = oz + dz * mid;
          if (my <= Math.max(activeSea, this.activeTerrainHeight(mx, mz))) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        const hx = ox + dx * hi;
        const hz = oz + dz * hi;
        return { x: hx, y: Math.max(activeSea, this.activeTerrainHeight(hx, hz)), z: hz };
      }
      tPrev = t;
      t += Math.max(3, Math.min(240, t * 0.015));
    }
    return null;
  }

  private pickUnitNearScreenPoint(
    clientX: number,
    clientY: number,
    includeBatteries: boolean,
    includeLaunchers: boolean
  ):
    | { kind: 'battery'; battery: BatteryEntry }
    | { kind: 'launcher'; launcher: LauncherEntry }
    | null {
    this.updateNdc(clientX, clientY);
    _raycaster.setFromCamera(_ndc, this.camera);

    const colliders: THREE.Object3D[] = [];
    if (includeLaunchers) {
      for (const l of this.launchers) colliders.push(l.visual.proxyCollider);
    }
    if (includeBatteries) {
      for (const b of this.batteries) colliders.push(b.visual.proxyCollider);
    }

    const hits = colliders.length > 0 ? _raycaster.intersectObjects(colliders, false) : [];
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud?.entityType === 'launcher' && typeof ud.entityId === 'string') {
        const entry = this.launchers.find((l) => l.data.id === ud.entityId);
        if (entry) return { kind: 'launcher', launcher: entry };
      }
      if (ud?.entityType === 'battery' && typeof ud.entityId === 'string') {
        const entry = this.batteries.find((b) => b.data.id === ud.entityId);
        if (entry) return { kind: 'battery', battery: entry };
      }
    }

    // Screen-space fallback radius (28px CSS) so small Katyusha trucks / batteries can be clicked reliably from overview zoom
    const rect = this.renderer.domElement.getBoundingClientRect();
    const tapX = clientX - rect.left;
    const tapY = clientY - rect.top;
    const maxPx = 28;
    let bestDistSq = maxPx * maxPx;
    let bestPick:
      | { kind: 'battery'; battery: BatteryEntry }
      | { kind: 'launcher'; launcher: LauncherEntry }
      | null = null;

    if (includeLaunchers) {
      for (const l of this.launchers) {
        _projScreenVec.set(l.data.position.x, l.data.position.y + 4, l.data.position.z).project(this.camera);
        if (_projScreenVec.z < -1 || _projScreenVec.z > 1) continue;
        const sx = (_projScreenVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-_projScreenVec.y * 0.5 + 0.5) * rect.height;
        const dSq = (sx - tapX) * (sx - tapX) + (sy - tapY) * (sy - tapY);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestPick = { kind: 'launcher', launcher: l };
        }
      }
    }

    if (includeBatteries) {
      for (const b of this.batteries) {
        _projScreenVec.set(b.data.position.x, b.data.position.y + 4, b.data.position.z).project(this.camera);
        if (_projScreenVec.z < -1 || _projScreenVec.z > 1) continue;
        const sx = (_projScreenVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-_projScreenVec.y * 0.5 + 0.5) * rect.height;
        const dSq = (sx - tapX) * (sx - tapX) + (sy - tapY) * (sy - tapY);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestPick = { kind: 'battery', battery: b };
        }
      }
    }

    return bestPick;
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    if (this.tool === 'pan') return;

    // 1. Delete mode: remove tapped Battery or Launcher (supports screen-space pick assist)
    if (this.tool === 'delete') {
      const picked = this.pickUnitNearScreenPoint(clientX, clientY, true, true);
      if (picked?.kind === 'battery') {
        this.removeBatteryById(picked.battery.data.id);
        this.placementCursor.visible = false;
        return;
      }
      if (picked?.kind === 'launcher') {
        this.removeLauncherById(picked.launcher.data.id);
        this.placementCursor.visible = false;
        return;
      }
      soundEngine.playUiPing(240);
      return;
    }

    // 2. Check if user tapped a Ballistic Launcher or Katyusha Truck (or a Defense Battery if no launcher selected)
    if (this.tool === 'target') {
      const hasSelectedLauncher = this.launchers.some((l) => l.data.selected);
      const picked = this.pickUnitNearScreenPoint(
        clientX,
        clientY,
        !hasSelectedLauncher,
        true
      );
      if (picked?.kind === 'battery') {
        this.selectBatteryById(picked.battery.data.id);
        return;
      }
      if (picked?.kind === 'launcher') {
        const entry = picked.launcher;
        if (this.multiSelectMode) {
          entry.data.selected = !entry.data.selected;
          entry.visual.selectionRing.visible = entry.data.selected;
          this.syncLauncherVisualState(entry);
          soundEngine.playUiPing(entry.data.selected ? 660 : 440);
          if (
            !this.launchers.some(
              (l) => l.data.selected && l.data.ammo > 0 && l.data.fireCooldown <= 0
            )
          ) {
            this.previewArcLine.visible = false;
            this.targetReticle.visible = false;
          }
          this.emitStats(true);
        } else {
          this.selectLauncher(entry, false);
          if (entry.data.ammo <= 0 || entry.data.fireCooldown > 0) {
            this.previewArcLine.visible = false;
            this.targetReticle.visible = false;
          }
          soundEngine.playUiPing(660);
        }
        return;
      }
    }

    // 3. Raycast terrain for placement or target launching
    const point = this.raycastTerrain(clientX, clientY);
    if (!point) return;

    if (this.tool === 'place_battery') {
      this.placeBatteryAt(point.x, point.z, false, 'iron_dome');
    } else if (this.tool === 'place_s400') {
      this.placeBatteryAt(point.x, point.z, false, 's400');
    } else if (this.tool === 'place_cram') {
      this.placeBatteryAt(point.x, point.z, false, 'cram');
    } else if (this.tool === 'place_launcher') {
      this.placeLauncherAt(point.x, point.z, false, 'ballistic');
    } else if (this.tool === 'place_katyusha') {
      this.placeLauncherAt(point.x, point.z, false, 'katyusha');
    } else if (this.tool === 'target') {
      const selected = this.launchers.filter((l) => l.data.selected);
      const readySelected = selected.filter((l) => this.isLauncherReady(l));
      if (readySelected.length > 0) {
        this.fireLaunchersAt(readySelected, point);
        soundEngine.playUiPing(760);
        return;
      }
      // If user has a Katyusha explicitly selected with rockets remaining (between shots or mid-salvo), keep aiming it without hijacking other launchers
      const selectedActiveKatyusha = selected.find(
        (l) => (l.data.launcherType ?? 'ballistic') === 'katyusha' && l.data.ammo > 0
      );
      if (selectedActiveKatyusha) {
        const resolved = this.resolveLauncherTarget(selectedActiveKatyusha, point);
        selectedActiveKatyusha.data.target = { ...resolved };
        selectedActiveKatyusha.data.yaw = Math.atan2(
          resolved.x - selectedActiveKatyusha.data.position.x,
          resolved.z - selectedActiveKatyusha.data.position.z
        );
        if (selectedActiveKatyusha.data.salvoRemaining > 0) {
          selectedActiveKatyusha.data.salvoTarget = { ...resolved };
        }
        soundEngine.playUiPing(520);
        return;
      }
      const autoLauncher = this.pickBestReadyLauncherForPoint(point);
      if (autoLauncher) {
        if (!this.multiSelectMode) {
          this.selectLauncher(autoLauncher, false);
        }
        this.fireLaunchersAt([autoLauncher], point);
        soundEngine.playUiPing(760);
        return;
      }
      soundEngine.playUiPing(260);
    }
  }

  private renderImmediateIfReady(): void {
    if (this.disposed || this.currentWidth <= 0 || this.currentHeight <= 0) return;
    if (this.composer && this.useBloom && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.currentWidth = width;
    this.currentHeight = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const dpr = this.adaptivePerf ? this.adaptivePerf.currentDpr : this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(width * 0.5)),
        Math.max(1, Math.floor(height * 0.5))
      );
    }
    this.renderImmediateIfReady();
  }

  private sampleMaxGroundAround(x: number, z: number, radius: number): number {
    let maxY = this.activeTerrainHeight(x, z);
    const diag = radius * 0.7071;
    const y1 = this.activeTerrainHeight(x + radius, z);
    const y2 = this.activeTerrainHeight(x - radius, z);
    const y3 = this.activeTerrainHeight(x, z + radius);
    const y4 = this.activeTerrainHeight(x, z - radius);
    const y5 = this.activeTerrainHeight(x + diag, z + diag);
    const y6 = this.activeTerrainHeight(x - diag, z + diag);
    const y7 = this.activeTerrainHeight(x + diag, z - diag);
    const y8 = this.activeTerrainHeight(x - diag, z - diag);
    if (y1 > maxY) maxY = y1;
    if (y2 > maxY) maxY = y2;
    if (y3 > maxY) maxY = y3;
    if (y4 > maxY) maxY = y4;
    if (y5 > maxY) maxY = y5;
    if (y6 > maxY) maxY = y6;
    if (y7 > maxY) maxY = y7;
    if (y8 > maxY) maxY = y8;
    return maxY;
  }

  private clampCameraAboveTerrain(
    dt = 0.016,
    prevDist?: number,
    newDist?: number
  ): void {
    const halfX = this.activeHalfX();
    const halfZ = this.activeHalfZ();
    const activeSea = this.activeSeaLevel();
    const probeR = Math.max(5.5, Math.min(18, this.camera.near * 4.0));

    const camGroundY = Math.max(
      activeSea,
      this.sampleMaxGroundAround(this.camera.position.x, this.camera.position.z, probeR)
    );

    // During active missile/interceptor tracking, NEVER clamp controls.target (x, y, or z)
    // so extreme-altitude orbital arcs and near-border tracks stay 100% locked without runaway _pivotErr drift.
    if (this.cameraFollow) {
      if (this.camera.position.y < camGroundY + 7.5) {
        this.camera.position.y = camGroundY + 7.5;
      }
      return;
    }

    this.controls.target.x = THREE.MathUtils.clamp(
      this.controls.target.x,
      -halfX,
      halfX
    );
    this.controls.target.z = THREE.MathUtils.clamp(
      this.controls.target.z,
      -halfZ,
      halfZ
    );

    const targetGroundY = Math.max(
      activeSea,
      this.sampleMaxGroundAround(this.controls.target.x, this.controls.target.z, probeR * 0.7)
    );

    const clamped = resolveFreeCameraTerrainClamp({
      targetY: this.controls.target.y,
      camY: this.camera.position.y,
      targetGroundY,
      camGroundY,
      seaLevel: activeSea,
      dt,
      prevDist: prevDist ?? 0,
      newDist: newDist ?? 0,
      userKeyElevated: this.userKeyElevated,
      zoomInPulse: this.zoomInPulse,
      hasFollowOrGlide:
        Boolean(this.cameraGlide) ||
        prevDist === undefined ||
        newDist === undefined,
      maxTargetY: this.mapId === 'middle_east' ? 140000 : 12000,
    });

    this.controls.target.y = clamped.targetY;
    this.camera.position.y = clamped.camY;
    this.zoomInPulse = clamped.zoomInPulse;
    this.userKeyElevated = clamped.userKeyElevated;
  }

  private stepCameraFocusAndFollow(dt: number): void {
    if (this.gameMode !== 'playing') return;

    if (this.cameraFollow) {
      const follow = this.cameraFollow;
      const ballisticEntity =
        follow.kind === 'missile'
          ? this.missiles.find((m) => m.id === follow.id && m.alive)
          : undefined;
      const interceptorEntity =
        follow.kind === 'interceptor'
          ? this.interceptors.find((ic) => ic.id === follow.id && ic.alive)
          : undefined;
      const entity = ballisticEntity ?? interceptorEntity;

      if (entity) {
        _focusTarget.set(entity.position.x, entity.position.y, entity.position.z);
        _followDelta.subVectors(_focusTarget, follow.lastPos);
        follow.lastPos.copy(_focusTarget);

        // Strictly translate both target & camera with missile motion; never rotate, swing, or zoom on its own
        this.controls.target.add(_followDelta);
        this.camera.position.add(_followDelta);

        if (this.cameraGlide) {
          this.cameraGlide.targetGoal.copy(_focusTarget);
        } else {
          // Keep pivot dead-center on missile while 100% preserving user's manual orbit angle & zoom radius
          _pivotErr.subVectors(_focusTarget, this.controls.target);
          this.controls.target.add(_pivotErr);
          this.camera.position.add(_pivotErr);
        }
      } else {
        // Missile impacted or intercepted: cleanly release follow & flush damping so camera pauses on explosion
        this.cameraFollow = null;
        this.cameraGlide = null;
        this.syncControlsInputMode();
        this.flushOrbitControlsDeltas();
        if (this.cameraFocusMode !== 'none') {
          this.cameraFocusMode = 'none';
          this.emitStats(true);
        }
      }
    }

    if (this.cameraGlide) {
      this.cameraGlide.remaining -= dt;
      _currentOffset.subVectors(this.camera.position, this.controls.target);

      const tTarget = 1 - Math.exp(-12.0 * dt);
      const tOffset = 1 - Math.exp(-10.0 * dt);

      this.controls.target.lerp(this.cameraGlide.targetGoal, tTarget);
      _currentOffset.lerp(this.cameraGlide.offsetGoal, tOffset);
      this.camera.position.copy(this.controls.target).add(_currentOffset);

      if (
        (this.controls.target.distanceTo(this.cameraGlide.targetGoal) < 0.8 &&
          _currentOffset.distanceTo(this.cameraGlide.offsetGoal) < 1.2) ||
        this.cameraGlide.remaining <= 0
      ) {
        if (this.cameraFollow) {
          this.controls.target.copy(this.cameraGlide.targetGoal);
          this.camera.position.copy(this.controls.target).add(_currentOffset);
        }
        this.cameraGlide = null;
      }
    }
  }

  private stepKeyboardPan(dt: number): void {
    if (this.gameMode !== 'playing' || this.keys.size === 0) return;

    let fwd = 0;
    let right = 0;
    let up = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    if (this.keys.has('KeyE')) up += 1;
    if (this.keys.has('KeyQ')) up -= 1;

    if (fwd === 0 && right === 0 && up === 0) return;

    if (this.cameraFollow || this.cameraGlide || this.cameraFocusMode !== 'none') {
      this.clearCameraFocus();
    }

    this.camera.getWorldDirection(_camForward);
    _camForward.y = 0;
    if (_camForward.lengthSq() > 1e-4) _camForward.normalize();
    _camRight.crossVectors(_camForward, _worldUp).normalize();

    const speed = Math.max(320, this.camera.position.y * 1.15);
    _moveDelta
      .set(0, 0, 0)
      .addScaledVector(_camForward, fwd * speed * dt)
      .addScaledVector(_camRight, right * speed * dt);

    const halfX = this.activeHalfX();
    const halfZ = this.activeHalfZ();
    const activeSea = this.activeSeaLevel();
    const maxPanY = this.mapId === 'middle_east' ? 140000 : 12000;

    const nextTargetX = THREE.MathUtils.clamp(
      this.controls.target.x + _moveDelta.x,
      -halfX,
      halfX
    );
    const nextTargetZ = THREE.MathUtils.clamp(
      this.controls.target.z + _moveDelta.z,
      -halfZ,
      halfZ
    );
    const appliedX = nextTargetX - this.controls.target.x;
    const appliedZ = nextTargetZ - this.controls.target.z;

    this.controls.target.x += appliedX;
    this.controls.target.z += appliedZ;
    this.camera.position.x += appliedX;
    this.camera.position.z += appliedZ;

    if (up !== 0) {
      const targetGround = Math.max(
        activeSea,
        this.activeTerrainHeight(this.controls.target.x, this.controls.target.z)
      );
      const nextY = THREE.MathUtils.clamp(
        this.controls.target.y + up * speed * 0.65 * dt,
        targetGround + 8,
        maxPanY
      );
      if (up > 0) {
        this.userKeyElevated = true;
      } else if (nextY <= targetGround + 12) {
        this.userKeyElevated = false;
      }
      const appliedY = nextY - this.controls.target.y;
      this.controls.target.y += appliedY;
      this.camera.position.y += appliedY;
    }
  }

  private stepSimulation(dt: number): void {
    // 1. Live title backdrop ambient action (so Title Screen looks alive immediately!)
    if (this.gameMode === 'title') {
      this.titleTime += dt;
      this.titleDemoTimer -= dt;
      if (this.titleDemoTimer <= 0 && this.launchers.length > 0) {
        this.titleDemoTimer = 4.2;
        const ready = this.launchers.filter((l) => l.data.ammo > 0 && l.data.fireCooldown <= 0);
        if (ready.length > 0) {
          const l = ready[Math.floor(Math.random() * ready.length)];
          const cap = this.activeCapitalCenter();
          const spread = this.mapId === 'middle_east' ? 320 : 90;
          const aimX = cap.x + (Math.random() - 0.5) * spread;
          const aimZ = cap.z + (Math.random() - 0.5) * spread;
          const aim: Vec3 = {
            x: aimX,
            y: this.activeTerrainHeight(aimX, aimZ),
            z: aimZ,
          };
          this.fireLaunchersAt([l], aim);
        }
      }

      if (this.mapId === 'middle_east') {
        const angle = this.titleTime * 0.045 + 2.15;
        const radius = 35000;
        this.camera.position.set(
          Math.cos(angle) * radius + 1200,
          18500 + Math.sin(this.titleTime * 0.16) * 1600,
          Math.sin(angle) * radius - 1400
        );
        this.camera.lookAt(1200, 120, -1400);
      } else {
        // Smooth orbital tour around the western harbor bay, city skyline, Iron Dome & S-400 batteries
        const angle = this.titleTime * 0.065 + 2.45;
        const radius = 1580;
        this.camera.position.set(
          Math.cos(angle) * radius + 40,
          450 + Math.sin(this.titleTime * 0.2) * 55,
          Math.sin(angle) * radius - 30
        );
        this.camera.lookAt(20, 32, 0);
      }
    }

    // Rotate active radars, Iron Dome MFU pods, C-RAM turrets/6-barrel clusters & wind turbines continuously
    for (const b of this.batteries) {
      if (b.data.destroyed) continue;
      const bt = b.data.batteryType ?? 'iron_dome';
      const isS400 = bt === 's400';
      const isCram = bt === 'cram';
      b.visual.radarDish.rotation.y += dt * (isS400 ? 1.15 : isCram ? 0.65 : 1.45);
      b.podRecoil = Math.max(0, b.podRecoil - dt * 4.5);

      if (isS400) {
        // 5P85TE2 8x8 TEL stays planted on hydraulic outriggers; vertical canisters remain upright
        b.visual.podGroup.position.y = 1.45 - b.podRecoil * 0.14;
      } else if (isCram) {
        b.visual.turret.rotation.y = b.data.turretYaw;
        b.visual.podGroup.rotation.x = -(b.data.turretPitch ?? 0.34);
        if (b.visual.cramBarrelCluster) {
          b.visual.cramBarrelCluster.rotation.z += (b.data.cramBarrelSpin ?? 0) * dt;
        }
      } else {
        const diff = Math.atan2(
          Math.sin(b.data.turretYaw - b.visual.turret.rotation.y),
          Math.cos(b.data.turretYaw - b.visual.turret.rotation.y)
        );
        b.visual.turret.rotation.y += diff * Math.min(1, dt * 6);
        b.visual.podGroup.position.z = 0.95 - b.podRecoil * 0.24;
        b.visual.podGroup.rotation.x = -Math.PI * 0.34 - b.podRecoil * 0.036;
      }

      const nTubes = b.visual.canisterMissiles.length;
      for (let t = 0; t < nTubes; t++) {
        const offsetFromNext = (t - b.data.nextTubeIndex + nTubes) % nTubes;
        const isLoaded = offsetFromNext < b.data.ammo;
        b.visual.canisterMissiles[t].visible = isLoaded;
        if (b.visual.canisterLids && b.visual.canisterLids[t] && b.canisterLidAngles) {
          const targetLidRot = isLoaded ? 0 : -Math.PI * 0.56;
          const curRot = b.canisterLidAngles[t] ?? 0;
          const rate = !isLoaded ? 18.0 : 4.5;
          const nextRot = curRot + (targetLidRot - curRot) * (1 - Math.exp(-rate * dt));
          b.canisterLidAngles[t] = nextRot;
          b.visual.canisterLids[t].rotation.x = nextRot;
        }
      }
    }
    if (this.mapId === 'coastal_island') {
      for (const d of this.radarDomes) {
        d.rotation.y += dt * 0.3;
      }
      if (this.worldEnv) {
        for (const rotor of this.worldEnv.turbineRotors) {
          rotor.rotation.z -= dt * 1.15;
        }
      }
    }

    if (this.simPaused && this.gameMode === 'playing') return;

    // 1b. One-Shot Scenario Opening Wave (fires ONCE automatically on entry, never auto-repeats afterward)
    if (this.gameMode === 'playing' && !this.scenarioOpeningWaveDone) {
      const scDef = getScenarioDefinition(this.scenarioId);
      if (scDef.hasWaves && scDef.wavePlan) {
        this.scenarioWaveTimer -= dt;
        if (this.scenarioWaveTimer <= 0) {
          this.scenarioOpeningWaveDone = true;
          this.triggerScenarioOpeningWave(scDef.wavePlan);
        }
      } else {
        this.scenarioOpeningWaveDone = true;
      }
    }

    // 1c. Periodic Smoke Plumes on Damaged/Destroyed Cities & Air-Defense Batteries
    if (this.gameMode === 'playing') {
      this.damageSmokeTimer += dt;
      if (this.damageSmokeTimer >= 0.42) {
        this.damageSmokeTimer = 0;
        for (const b of this.batteries) {
          const maxHp = b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType);
          const hp = b.data.hp ?? maxHp;
          if (b.data.destroyed || hp < maxHp * 0.78) {
            this.vfx.spawnDamageSmoke(
              b.data.position,
              b.data.destroyed ? 1.25 : 0.72,
              Boolean(b.data.destroyed)
            );
          }
        }
        for (const z of this.activeDefendedZones()) {
          const integ = this.zoneIntegrity[z.id] ?? 100;
          if (integ < 78) {
            const dCam = Math.hypot(
              this.camera.position.x - z.x,
              this.camera.position.z - z.z
            );
            if (dCam < 38000) {
              this.vfx.spawnDamageSmoke(
                { x: z.x, y: this.activeTerrainHeight(z.x, z.z) + 10, z: z.z },
                1.55,
                integ < 40
              );
            }
          }
        }
      }
    }

    // 2. Step Launcher Cooldowns, Hydraulics Kinematics & Pending Salvo Queues
    this.launcherDataScratch.length = 0;
    for (let i = 0; i < this.launchers.length; i++) {
      this.launcherDataScratch.push(this.launchers[i].data);
    }
    const reloadedIds = stepLauncherCooldowns(this.launcherDataScratch, dt);
    this.reloadedIdsScratch.clear();
    for (let i = 0; i < reloadedIds.length; i++) {
      this.reloadedIdsScratch.add(reloadedIds[i]);
    }
    for (const l of this.launchers) {
      if (l.data.fireCooldown > 0 || this.reloadedIdsScratch.has(l.data.id)) {
        this.syncLauncherVisualState(l);
      }
      if (l.data.salvoRemaining > 0 && l.data.salvoTarget) {
        l.data.salvoIntervalTimer -= dt;
        if (l.data.salvoIntervalTimer <= 0) {
          if ((l.data.launcherType ?? 'ballistic') === 'katyusha') {
            this.spawnKatyushaMissile(l, l.data.salvoTarget);
            l.data.ammo = Math.max(0, l.data.ammo - 1);
            l.data.salvoRemaining = Math.max(0, l.data.salvoRemaining - 1);
            if (l.data.salvoRemaining > 0 && l.data.ammo > 0) {
              l.data.salvoIntervalTimer = computeKatyushaSalvoInterval(
                this.salvoStaggerSeconds,
                Math.random()
              );
            } else {
              l.data.salvoRemaining = 0;
              l.data.salvoTarget = null;
              l.data.salvoIntervalTimer = 0;
              l.data.fireCooldown = l.data.ammo === 0 ? KATYUSHA_RELOAD_SECONDS : 0.16;
            }
          } else {
            l.data.salvoRemaining = 0;
            l.data.salvoIntervalTimer = 0;
            l.data.fireCooldown = l.data.cooldownDuration;
            this.spawnBallisticMissile(l, l.data.salvoTarget);
          }
          this.syncLauncherVisualState(l);
        }
      }
    }

    // 3. Step Ballistic & Katyusha Missiles, Multi-Phase Visuals & Continuous Airflow Audio
    const activeSea = this.activeSeaLevel();
    for (const m of this.missiles) {
      if (!m.alive) continue;
      const isKatyushaRocket = m.missileKind === 'katyusha';
      const ev = stepBallisticMissile(m, dt, this.wind, this.activeTerrainHeight);
      if (ev) {
        soundEngine.stopContinuousAirflow(m.id);
        this.vfx.orphanTrail(m.id, ev.position);
        const blastScale = (this.mapId === 'middle_east' ? 1.55 : 1.18) * (isKatyushaRocket ? 0.56 : 1.0);
        this.vfx.spawnExplosion(ev.position, 'ground_impact', ev.velocity, blastScale);
        if (this.gameMode === 'playing') {
          this.impactsCount += 1;
          const hitZone = findDefendedZoneForPoint(
            ev.position.x,
            ev.position.z,
            false,
            this.activeDefendedZones()
          );
          if (hitZone) {
            const distFromZone = Math.hypot(ev.position.x - hitZone.x, ev.position.z - hitZone.z);
            const baseDmg = distFromZone < hitZone.radius * 0.55 ? 20 : 12;
            const damage = isKatyushaRocket ? Math.max(5, Math.round(baseDmg * 0.45)) : baseDmg;
            this.zoneIntegrity[hitZone.id] = Math.max(
              0,
              (this.zoneIntegrity[hitZone.id] ?? 100) - damage
            );
            this.middleEastMgr?.updateZoneIntegrityVisuals(this.zoneIntegrity);
          }

          // Blast damage against nearby Air-Defense Batteries
          this.batteryDataScratch.length = 0;
          for (let i = 0; i < this.batteries.length; i++) {
            this.batteryDataScratch.push(this.batteries[i].data);
          }
          const blastRadius = isKatyushaRocket
            ? this.mapId === 'middle_east' ? 185 : 95
            : this.mapId === 'middle_east' ? 420 : 210;
          const batDmg = isKatyushaRocket ? 26 : 68;
          const newlyDestroyed = applyBlastDamageToBatteries(
            ev.position,
            blastRadius,
            batDmg,
            this.batteryDataScratch
          );
          for (const b of this.batteries) {
            const maxHp = b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType);
            if (b.data.destroyed || (b.data.hp ?? maxHp) < maxHp) {
              this.syncBatteryDamageVisual(b);
            }
          }
          if (newlyDestroyed.length > 0) {
            for (const dId of newlyDestroyed) {
              const db = this.batteries.find((cand) => cand.data.id === dId);
              if (db) {
                this.vfx.spawnExplosion(
                  db.data.position,
                  'ground_impact',
                  { x: 0, y: 0, z: 0 },
                  0.85
                );
              }
            }
          }
        }
        _tmpDistVec.set(ev.position.x, ev.position.y, ev.position.z);
        const dist = this.camera.position.distanceTo(_tmpDistVec);
        const impactSurface =
          this.activeTerrainHeight(ev.position.x, ev.position.z) <= activeSea + 0.35
            ? 'water'
            : 'land';
        soundEngine.playGroundImpact(ev.position, impactSurface, ev.velocity, isKatyushaRocket ? 0.72 : 1.0);
        if (dist < 1600) this.trauma = Math.min(1, this.trauma + (isKatyushaRocket ? 0.24 : 0.48) * (1 - dist / 1600));
      } else {
        let phaseState;
        const groundY =
          this.mapId === 'coastal_island' && m.position.y > 420
            ? activeSea
            : Math.max(activeSea, this.activeTerrainHeight(m.position.x, m.position.z));
        if (!isKatyushaRocket && m.flightDna) {
          phaseState = evaluateBallisticFlightState(
            m.position.y,
            m.velocity.x,
            m.velocity.y,
            m.velocity.z,
            m.age,
            m.boostDuration,
            m.maxApogee ?? m.origin.y,
            m.flightDna,
            groundY
          );
          if (phaseState.sonicVaporWindow && !m.sonicTriggered) {
            m.sonicTriggered = true;
            this.vfx.spawnSonicVaporBurst(m.position, m.velocity, m.flightDna.boosterScale);
            soundEngine.playAirWhoosh(m.position, m.velocity, 0.72, m.id);
          }
          if (phaseState.stage1Detached && !m.stageSepTriggered) {
            m.stageSepTriggered = true;
            soundEngine.playStageSeparation(m.position, m.velocity, m.flightDna.boosterScale, m.id, {
              stageKind: 'booster',
              style: m.flightDna.separationStyle,
              igniteDelaySec: m.flightDna.stagingGapSec,
            });
          }
          if (phaseState.stage2Detached && !m.stage2SepTriggered) {
            m.stage2SepTriggered = true;
            soundEngine.playStageSeparation(m.position, m.velocity, m.flightDna.boosterScale, m.id, {
              stageKind: 'sustainer',
              style: m.flightDna.separationStyle,
            });
          }
        }
        soundEngine.updateEmitterPosition(m.id, m.position);
        const mAgl = Math.max(0, m.position.y - groundY);
        soundEngine.updateContinuousAirflow(
          m.id,
          m.position,
          m.velocity,
          mAgl,
          phaseState?.reentryHeatFactor ?? 0,
          phaseState?.denseAtmosphereFactor ?? Math.max(0, 1 - mAgl / 1600),
          false,
          m.flightSeed ?? m.seed
        );
        this.vfx.syncMissile(
          m.id,
          m.position,
          m.velocity,
          false,
          m.age <= m.boostDuration,
          dt,
          m.flightDna,
          phaseState,
          undefined,
          undefined,
          undefined,
          m.missileKind ?? 'ballistic'
        );
      }
    }

    // 4. Layered Defense Radar Scan (S-400 Long-Range + Iron Dome Point Shield) & Centurion C-RAM CIWS
    this.batteryDataScratch.length = 0;
    for (let i = 0; i < this.batteries.length; i++) {
      this.batteryDataScratch.push(this.batteries[i].data);
    }
    const radarEvents = runBatteryRadarAndFire(
      this.batteryDataScratch,
      this.missiles,
      this.interceptors,
      dt,
      () => this.nextId('ic'),
      this.seedCounter,
      {
        recentS400Styles: this.recentS400Styles,
        heightLookup: this.activeTerrainHeight,
        defendedZones: this.activeDefendedZones(),
      }
    );
    for (const ev of radarEvents) {
      const firedIc = this.interceptors.find((x) => x.id === ev.missileId);
      if (firedIc?.s400Dna) {
        this.recentS400Styles.push(firedIc.s400Dna.launchStyle);
        if (this.recentS400Styles.length > 3) {
          this.recentS400Styles.shift();
        }
      }
      const bat = firedIc ? this.batteries.find((b) => b.data.id === firedIc.batteryId) : undefined;
      let muzzlePos = ev.position;
      if (bat) {
        bat.podRecoil = 1.0;
        const nTubes = Math.max(1, bat.data.maxAmmo);
        const firedTube = (bat.data.nextTubeIndex - 1 + nTubes) % nTubes;
        const anchor = bat.visual.tubeMuzzleAnchors[firedTube];
        if (anchor) {
          if (bat.data.batteryType !== 's400') {
            bat.visual.turret.rotation.y = bat.data.turretYaw;
          }
          bat.visual.group.updateMatrixWorld(true);
          anchor.getWorldPosition(_tmpMuzzleWorld);
          muzzlePos = { x: _tmpMuzzleWorld.x, y: _tmpMuzzleWorld.y, z: _tmpMuzzleWorld.z };
        }
        if (bat.canisterLidAngles && bat.canisterLidAngles[firedTube] !== undefined) {
          bat.canisterLidAngles[firedTube] = -0.35;
        }
      }
      const evVel = ev.velocity ?? { x: 0, y: 1, z: 0 };
      if (firedIc?.kind === 's400_40n6' && firedIc.s400Dna) {
        // Align 40N6 exit cleanly from vertical canister mouth for authentic Cold-Launch ejection
        firedIc.position.x = muzzlePos.x;
        firedIc.position.y = muzzlePos.y - 1.5;
        firedIc.position.z = muzzlePos.z;
        this.vfx.spawnS400ColdLaunchBlast(muzzlePos, evVel, firedIc.s400Dna);
        soundEngine.playS400ColdLaunch(muzzlePos, evVel, 1.0, ev.missileId);
      } else {
        const evSpd = Math.hypot(evVel.x, evVel.y, evVel.z) || 1;
        this.vfx.spawnLaunchPuff(muzzlePos, 0.95 + Math.random() * 0.35, {
          x: evVel.x / evSpd,
          y: evVel.y / evSpd,
          z: evVel.z / evSpd,
        });
        soundEngine.playInterceptorLaunch(muzzlePos, ev.velocity, ev.missileId);
      }
    }

    // 4b. Centurion C-RAM Close-In 20mm Vulcan Ballistic Simulation
    const cramStep = stepCramBatteries(
      this.batteryDataScratch,
      this.missiles,
      this.cramProjectiles,
      dt,
      Math.random,
      () => this.nextId('cram_r'),
      this.activeDefendedZones()
    );
    for (const flash of cramStep.muzzleFlashes) {
      this.vfx.spawnCramMuzzleFlash(flash.position, flash.dir);
    }
    for (const burst of cramStep.burstTriggeredBatteries) {
      soundEngine.playCramBurst(burst.position, burst.duration, burst.batteryId);
    }
    const cramEvents = stepCramProjectiles(
      this.cramProjectiles,
      this.missiles,
      dt,
      this.wind,
      this.activeTerrainHeight,
      Math.random
    );
    for (const ev of cramEvents) {
      if (ev.type === 'cram_hit') {
        this.vfx.spawnCramHit(ev.position, ev.velocity ?? { x: 0, y: 0, z: 0 });
      } else if (ev.type === 'cram_airburst') {
        this.vfx.spawnCramAirburst(ev.position);
        soundEngine.playCramAirburst(ev.position);
      } else if (ev.type === 'air_intercept') {
        if (ev.targetId) {
          soundEngine.stopContinuousAirflow(ev.targetId);
          this.vfx.orphanTrail(ev.targetId, ev.position);
        }
        const scale = this.mapId === 'middle_east' ? 1.18 : 0.88;
        this.vfx.spawnExplosion(ev.position, 'air_intercept', ev.velocity, scale);
        if (this.gameMode === 'playing') this.interceptsCount += 1;
        soundEngine.playAirIntercept(ev.position, scale, ev.velocity);
        _tmpDistVec.set(ev.position.x, ev.position.y, ev.position.z);
        const dist = this.camera.position.distanceTo(_tmpDistVec);
        if (dist < 1400) this.trauma = Math.min(1, this.trauma + 0.22 * (1 - dist / 1400));
      }
    }
    this.vfx.syncCramProjectiles(this.cramProjectiles);

    // 5. Step Interceptors (Iron Dome Tamir + S-400 40N6 Cold-Launch / Pitch-Over / Booster Ignite / Hypersonic PN)
    this.missileByIdScratch.clear();
    for (let i = 0; i < this.missiles.length; i++) {
      const m = this.missiles[i];
      this.missileByIdScratch.set(m.id, m);
    }

    for (const ic of this.interceptors) {
      if (!ic.alive) continue;
      const target = this.missileByIdScratch.get(ic.targetId);
      const ev = stepInterceptor(ic, target, dt, this.activeTerrainHeight);
      if (ev && ev.type !== 's400_booster_ignite') {
        soundEngine.stopContinuousAirflow(ic.id);
        this.vfx.orphanTrail(ic.id, ev.type === 'air_intercept' ? ic.position : ev.position);
        _tmpDistVec.set(ev.position.x, ev.position.y, ev.position.z);
        const dist = this.camera.position.distanceTo(_tmpDistVec);
        const mapBoost = this.mapId === 'middle_east' ? 1.38 : 1.12;
        const interceptScale = (ic.kind === 's400_40n6' ? 1.42 : 1.05) * mapBoost;
        if (ev.type === 'air_intercept') {
          if (target) {
            soundEngine.stopContinuousAirflow(target.id);
            this.vfx.orphanTrail(target.id, target.position);
          }
          this.vfx.spawnExplosion(ev.position, 'air_intercept', ev.velocity, interceptScale);
          if (this.gameMode === 'playing') this.interceptsCount += 1;
          soundEngine.playAirIntercept(ev.position, interceptScale, ev.velocity);
          if (dist < 1800) this.trauma = Math.min(1, this.trauma + 0.34 * (1 - dist / 1800));
        } else {
          const fxType = ev.type === 'intercept_miss' ? 'intercept_miss' : 'self_destruct';
          this.vfx.spawnExplosion(ev.position, fxType, ev.velocity ?? ic.velocity, interceptScale);
          soundEngine.playAirIntercept(ev.position, 0.58 * interceptScale, ev.velocity ?? ic.velocity);
        }
      } else {
        if (ev?.type === 's400_booster_ignite') {
          if (ic.s400Dna) {
            this.vfx.spawnS400IgnitionBlast(ev.position, ev.velocity ?? ic.velocity, ic.s400Dna);
          }
          soundEngine.playS400BoosterIgnition(ev.position, ev.velocity ?? ic.velocity, 1.0, ic.id);
        }
        soundEngine.updateEmitterPosition(ic.id, ic.position);
        const icGround =
          this.mapId === 'coastal_island' && ic.position.y > 420
            ? activeSea
            : Math.max(activeSea, this.activeTerrainHeight(ic.position.x, ic.position.z));
        const icAgl = Math.max(0, ic.position.y - icGround);
        soundEngine.updateContinuousAirflow(
          ic.id,
          ic.position,
          ic.velocity,
          icAgl,
          0,
          Math.max(0, 1 - icAgl / 1600),
          true,
          (ic.weavePhase || 0.5) * 0.15
        );
        const icRange = target
          ? Math.hypot(
              target.position.x - ic.position.x,
              target.position.y - ic.position.y,
              target.position.z - ic.position.z
            )
          : 1200;
        const s400State =
          ic.kind === 's400_40n6' && ic.s400Dna
            ? evaluateS400FlightState(ic.age, icRange, ic.s400Dna)
            : undefined;
        if (s400State?.vernierActive && (s400State.vernierJetA > 0.35 || s400State.vernierJetB > 0.35)) {
          soundEngine.playS400VernierBurst(
            ic.position,
            ic.velocity,
            Math.max(s400State.vernierJetA, s400State.vernierJetB),
            ic.id
          );
        }
        this.vfx.syncMissile(
          ic.id,
          ic.position,
          ic.velocity,
          true,
          ic.fuelRemaining > 0,
          dt,
          undefined,
          undefined,
          ic.kind,
          ic.s400Dna,
          s400State
        );
      }
    }

    // Prune dead missiles/interceptors/C-RAM projectiles in place without array allocations
    compactAliveInPlace(this.missiles);
    compactAliveInPlace(this.interceptors);
    compactAliveInPlace(this.cramProjectiles);
  }

  private emitStats(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudSync < 140) return;
    this.lastHudSync = now;

    let totalAmmo = 0;
    let maxAmmo = 0;
    let ironDomeCount = 0;
    let s400Count = 0;
    let cramCount = 0;
    let destroyedBatteriesCount = 0;
    let damagedBatteriesCount = 0;
    for (const b of this.batteries) {
      totalAmmo += b.data.ammo;
      maxAmmo += b.data.maxAmmo;
      const bMaxHp = b.data.maxHp ?? getDefaultBatteryMaxHp(b.data.batteryType);
      const bHp = b.data.hp ?? bMaxHp;
      if (b.data.destroyed || bHp <= 0) {
        destroyedBatteriesCount += 1;
      } else if (bHp < bMaxHp) {
        damagedBatteriesCount += 1;
      }
      if (b.data.batteryType === 's400') {
        s400Count += 1;
      } else if (b.data.batteryType === 'cram') {
        cramCount += 1;
      } else {
        ironDomeCount += 1;
      }
    }

    let ballisticTelCount = 0;
    let katyushaCount = 0;
    let readyLaunchersCount = 0;
    let selectedLaunchersCount = 0;
    let selectedReadyCount = 0;
    let minSelectedCooldown = Infinity;
    for (const l of this.launchers) {
      if ((l.data.launcherType ?? 'ballistic') === 'katyusha') katyushaCount += 1;
      else ballisticTelCount += 1;
      const ready =
        l.data.ammo > 0 && l.data.fireCooldown <= 0 && l.data.salvoRemaining === 0;
      if (ready) readyLaunchersCount += 1;
      if (l.data.selected) {
        selectedLaunchersCount += 1;
        if (ready) {
          selectedReadyCount += 1;
        } else {
          const remaining =
            l.data.salvoRemaining > 0
              ? l.data.salvoIntervalTimer + l.data.cooldownDuration
              : l.data.fireCooldown;
          if (remaining < minSelectedCooldown) {
            minSelectedCooldown = remaining;
          }
        }
      }
    }

    let activeThreats = 0;
    for (const m of this.missiles) {
      if (m.alive) activeThreats += 1;
    }
    let activeInterceptors = 0;
    let s400ActiveCount = 0;
    for (const ic of this.interceptors) {
      if (ic.alive) {
        activeInterceptors += 1;
        if (ic.kind === 's400_40n6') s400ActiveCount += 1;
      }
    }

    this.batteryDataScratch.length = 0;
    for (let i = 0; i < this.batteries.length; i++) {
      this.batteryDataScratch.push(this.batteries[i].data);
    }
    const citySummary = computeCityDefenseIntegration(
      this.batteryDataScratch,
      this.missiles,
      this.zoneIntegrity,
      this.activeDefendedZones()
    );

    const selBatEntry = this.selectedBatteryId
      ? this.batteries.find((b) => b.data.id === this.selectedBatteryId) ?? null
      : null;
    if (this.selectedBatteryId && !selBatEntry) {
      this.selectedBatteryId = null;
    }
    const selLauncherEntry = this.launchers.find((l) => l.data.selected) ?? null;

    const minCdVal = Number.isFinite(minSelectedCooldown) ? minSelectedCooldown : 0;
    const meLoadingFlag = this.mapId === 'middle_east' && Boolean(this.middleEastMgr?.isLoading());
    const altBucket = Math.round(this.currentDisplayAltitudeKm * 10);
    const dlBucket = Math.round(this.currentDaylightFactor * 100);
    const selBatSig = selBatEntry
      ? `${selBatEntry.data.id},${selBatEntry.data.ammo},${Math.round(selBatEntry.data.hp ?? 0)},${Boolean(selBatEntry.data.destroyed)},${selBatEntry.data.autoIntercept},${Math.round(selBatEntry.data.reloadTimer * 10)},${Boolean(selBatEntry.data.lockedTargetId)}`
      : '';
    const selLchSig = selLauncherEntry
      ? `${selLauncherEntry.data.id},${selLauncherEntry.data.ammo},${Math.round(selLauncherEntry.data.fireCooldown * 10)},${selLauncherEntry.data.salvoRemaining}`
      : '';
    const nextSig = `${this.batteries.length},${ironDomeCount},${s400Count},${cramCount},${s400ActiveCount},${this.launchers.length},${ballisticTelCount},${katyushaCount},${readyLaunchersCount},${selectedLaunchersCount},${selectedReadyCount},${Math.round(minCdVal * 10)},${this.multiSelectMode},${this.salvoStaggerSeconds},${this.cameraFocusMode},${this.missilesLaunched},${this.interceptsCount},${this.impactsCount},${activeThreats},${activeInterceptors},${totalAmmo},${maxAmmo},${this.timeOfDay},${this.battlefieldPreset},${this.graphicsQuality},${this.mapId},${this.scenarioId},${this.showCountryBorders},${meLoadingFlag},${this.currentLayerId},${altBucket},${dlBucket},${citySummary.coveredZonesCount},${citySummary.totalZonesCount},${citySummary.cityIntegrityPct},${destroyedBatteriesCount},${damagedBatteriesCount},${citySummary.threatenedZoneNameEn ?? ''},${this.defenseRingsVisible}|${selBatSig}|${selLchSig}`;

    if (!force && nextSig === this.lastStatsSig) {
      return;
    }
    this.lastStatsSig = nextSig;

    this.onStatsChange({
      batteriesCount: this.batteries.length,
      ironDomeCount,
      s400Count,
      cramCount,
      s400ActiveCount,
      launchersCount: this.launchers.length,
      ballisticTelCount,
      katyushaCount,
      readyLaunchersCount,
      selectedLaunchersCount,
      selectedReadyCount,
      minSelectedCooldown: minCdVal,
      multiSelectMode: this.multiSelectMode,
      salvoStaggerSeconds: this.salvoStaggerSeconds,
      cameraFocusMode: this.cameraFocusMode,
      missilesLaunched: this.missilesLaunched,
      interceptsCount: this.interceptsCount,
      impactsCount: this.impactsCount,
      activeThreats,
      activeInterceptors,
      totalAmmo,
      maxAmmo,
      timeOfDay: this.timeOfDay,
      battlefieldPreset: this.battlefieldPreset,
      graphicsQuality: this.graphicsQuality,
      mapId: this.mapId,
      scenarioId: this.scenarioId,
      showCountryBorders: this.showCountryBorders,
      meTerrainLoading: meLoadingFlag,
      atmosphereLayerId: this.currentLayerId,
      atmosphereLayerNameAr: this.currentLayerNameAr,
      atmosphereLayerNameEn: this.currentLayerNameEn,
      displayAltitudeKm: this.currentDisplayAltitudeKm,
      daylightFactor: this.currentDaylightFactor,
      coveredZonesCount: citySummary.coveredZonesCount,
      totalZonesCount: citySummary.totalZonesCount,
      cityIntegrityPct: citySummary.cityIntegrityPct,
      destroyedBatteriesCount,
      damagedBatteriesCount,
      threatenedZoneNameAr: citySummary.threatenedZoneNameAr,
      threatenedZoneNameEn: citySummary.threatenedZoneNameEn,
      defenseRingsVisible: this.defenseRingsVisible,
      selectedBattery: selBatEntry
        ? {
            id: selBatEntry.data.id,
            batteryType: selBatEntry.data.batteryType ?? 'iron_dome',
            ammo: selBatEntry.data.ammo,
            maxAmmo: selBatEntry.data.maxAmmo,
            hp: selBatEntry.data.hp ?? getDefaultBatteryMaxHp(selBatEntry.data.batteryType),
            maxHp: selBatEntry.data.maxHp ?? getDefaultBatteryMaxHp(selBatEntry.data.batteryType),
            destroyed: Boolean(selBatEntry.data.destroyed),
            autoIntercept: selBatEntry.data.autoIntercept,
            reloadTimer: selBatEntry.data.reloadTimer,
            radarRange: selBatEntry.data.radarRange,
            locked: Boolean(selBatEntry.data.lockedTargetId),
          }
        : null,
      selectedLauncherDetail: selLauncherEntry
        ? {
            id: selLauncherEntry.data.id,
            launcherType: selLauncherEntry.data.launcherType ?? 'ballistic',
            ammo: selLauncherEntry.data.ammo,
            maxAmmo: selLauncherEntry.data.maxAmmo,
            fireCooldown: selLauncherEntry.data.fireCooldown,
            cooldownDuration: selLauncherEntry.data.cooldownDuration,
            salvoRemaining: selLauncherEntry.data.salvoRemaining,
          }
        : null,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawFrameMs = Math.max(1, now - this.lastTickTime);
    const rawDt = rawFrameMs / 1000;
    this.lastTickTime = now;
    // Clamp wall-clock frame time up to 0.16s and sub-step physics at <= 0.03s
    // so both 60fps GPUs and ~10fps software WebGL progress at identical real-time pace
    const frameDt = Math.min(Math.max(rawDt, 0.001), 0.16);

    if (!this.isSoftwareGl && (typeof document === 'undefined' || !document.hidden)) {
      const perfStep = stepAdaptivePerf(this.adaptivePerf, rawFrameMs, frameDt);
      if (perfStep.changedDpr) {
        this.renderer.setPixelRatio(perfStep.dpr);
        this.renderer.setSize(this.currentWidth, this.currentHeight, false);
        if (this.composer) {
          this.composer.setPixelRatio(perfStep.dpr);
          this.composer.setSize(this.currentWidth, this.currentHeight);
        }
      }
      if (perfStep.changedEffects) {
        this.useBloom = perfStep.bloomAllowed && Boolean(this.composer);
        this.activeCloudCount = Math.max(
          240,
          Math.round(this.adaptiveCloudLimit * perfStep.cloudMultiplier)
        );
        if (this.cloudMesh) {
          this.cloudMesh.count = Math.min(this.activeCloudCount, this.maxCloudCount);
        }
        this.vfx.setQualityScale(this.adaptivePerf.baseVfxScale * perfStep.vfxMultiplier);
      }
    }

    let remaining = frameDt;
    while (remaining > 0.0001) {
      const subDt = Math.min(remaining, 0.03);
      this.stepSimulation(subDt);
      remaining -= subDt;
    }

    if (!this.simPaused || this.gameMode !== 'playing') {
      for (const l of this.launchers) {
        this.updateLauncherKinematics(l, frameDt);
      }
    }

    this.stepCameraFocusAndFollow(frameDt);
    this.stepKeyboardPan(frameDt);
    if (this.gameMode !== 'title') {
      // Smooth post-release two-finger twist angular inertia
      if (!this.twistState && Math.abs(this.twistAngularVel) > 0.004) {
        _orbitOffset.subVectors(this.camera.position, this.controls.target);
        _orbitOffset.applyAxisAngle(_worldUp, this.twistAngularVel * frameDt);
        this.camera.position.copy(this.controls.target).add(_orbitOffset);
        this.twistAngularVel *= Math.exp(-5.8 * frameDt);
        if (Math.abs(this.twistAngularVel) <= 0.004) {
          this.twistAngularVel = 0;
        }
      }

      if (this.cameraGlide) {
        this.flushOrbitControlsDeltas();
        this.clampCameraAboveTerrain(frameDt);
      } else {
        const prevDist = this.camera.position.distanceTo(this.controls.target);
        this.controls.update();
        const postDist = this.camera.position.distanceTo(this.controls.target);
        this.clampCameraAboveTerrain(frameDt, prevDist, postDist);
      }

      // Subtle non-destructive damped camera motion lag (feels weighty and cinematic during camera travel)
      if (!this.isSoftwareGl && !this.cameraGlide && this.hasPrevCamBase) {
        _followDelta.subVectors(this.camera.position, this.prevCamBasePos);
        const camAltClearance = Math.max(
          8,
          this.camera.position.y -
            Math.max(
              this.activeSeaLevel(),
              this.activeTerrainHeight(this.camera.position.x, this.camera.position.z)
            )
        );
        const maxLag = Math.min(45, camAltClearance * 0.14);
        this.camLagOffset.addScaledVector(_followDelta, -0.042);
        if (this.camLagOffset.length() > maxLag) {
          this.camLagOffset.setLength(maxLag);
        }
      }
      this.prevCamBasePos.copy(this.camera.position);
      this.hasPrevCamBase = true;
      this.camLagOffset.multiplyScalar(Math.exp(-9.5 * frameDt));
      if (this.camLagOffset.lengthSq() < 1e-6) this.camLagOffset.set(0, 0, 0);
    } else {
      this.camLagOffset.set(0, 0, 0);
      this.hasPrevCamBase = false;
    }

    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(_camForward);
    _camUpVec.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();
    soundEngine.updateListener(this.camera.position, _camForward, _camUpVec, this.activeTerrainHeight);

    this.updateAtmosphere(frameDt);
    this.vfx.update(frameDt, this.wind, this.camera, this.currentTrailBrightness);

    // Lightweight DOM state telemetry attributes for automated Playwright verification (zero visible UI)
    if (this.cameraFollow) {
      const targetErr = this.controls.target.distanceTo(this.cameraFollow.lastPos);
      this.container.dataset.followKind = this.cameraFollow.kind;
      this.container.dataset.followId = this.cameraFollow.id;
      this.container.dataset.followAlt = String(Math.round(this.cameraFollow.lastPos.y));
      this.container.dataset.followErr = targetErr.toFixed(2);
      this.container.dataset.followDist = this.camera.position.distanceTo(this.controls.target).toFixed(1);
    } else if (this.container.dataset.followKind) {
      delete this.container.dataset.followKind;
      delete this.container.dataset.followId;
      delete this.container.dataset.followAlt;
      delete this.container.dataset.followErr;
      delete this.container.dataset.followDist;
    }

    // Subtle reticle rotation around local terrain normal
    if (this.targetReticle.visible) {
      this.targetReticleSpin.rotation.y += frameDt * 1.2;
    }

    this.emitStats(false);

    // Smooth non-destructive harmonic trauma shake + damped motion lag (disabled during follow override)
    _shakeOffset.set(0, 0, 0);
    if (this.trauma > 0.001) {
      if (!this.cameraFollow) {
        const shake = this.trauma * this.trauma * 1.45;
        const st = now * 0.001;
        _shakeOffset.set(
          (Math.sin(st * 29.3) * 0.65 + Math.cos(st * 43.1) * 0.35) * shake,
          (Math.cos(st * 33.7) * 0.65 + Math.sin(st * 47.9) * 0.35) * shake,
          (Math.sin(st * 25.1 + 1.1) * 0.65 + Math.cos(st * 39.7) * 0.35) * shake
        );
      }
      this.trauma = Math.max(0, this.trauma - frameDt * 2.1);
    }
    if (!this.cameraFollow && this.gameMode !== 'title') {
      _shakeOffset.add(this.camLagOffset);
    }
    _preShakeCamPos.copy(this.camera.position);
    if (_shakeOffset.lengthSq() > 0) {
      this.camera.position.add(_shakeOffset);
      const probeR = Math.max(5.5, Math.min(18, this.camera.near * 4.0));
      const postGround = Math.max(
        this.activeSeaLevel(),
        this.sampleMaxGroundAround(this.camera.position.x, this.camera.position.z, probeR)
      );
      if (this.camera.position.y < postGround + 7.0) {
        this.camera.position.y = postGround + 7.0;
      }
    }

    // Center infinite sky dome & starfield on exact post-shake camera position so Sun/Moon/stars never jump on orbit or shake
    this.skyDome.position.copy(this.camera.position);
    this.skyDome.updateMatrixWorld();
    this.starField.position.copy(this.camera.position);
    this.starField.updateMatrixWorld();

    if (this.composer && this.useBloom && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Restore pure OrbitControls camera position after render
    this.camera.position.copy(_preShakeCamPos);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    soundEngine.stopAllContinuousAirflow();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    if (typeof window !== 'undefined') {
      delete (window as unknown as { __SKY_GET_PERF__?: () => PerformanceSnapshot })
        .__SKY_GET_PERF__;
    }
    for (const b of this.batteries) this.disposeUnitGroup(b.visual.group);
    for (const l of this.launchers) this.disposeUnitGroup(l.visual.group);
    this.batteries = [];
    this.launchers = [];
    this.disposeObjectTree(this.coastalEnvGroup, true);
    this.disposeObjectTree(this.targetReticle, true);
    this.middleEastMgr?.dispose(this.scene);
    this.middleEastMgr = null;
    this.vfx.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMat.map?.dispose();
    this.cloudMat.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.starField.geometry.dispose();
    this.starMat.dispose();
    this.placementCursorGeo.dispose();
    (this.placementCursor.material as THREE.Material).dispose();
    this.previewArcGeo.dispose();
    (this.previewArcLine.material as THREE.Material).dispose();
    if (this.scene.environment instanceof THREE.Texture) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    this.composer?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
