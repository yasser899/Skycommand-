export type TimeOfDayMode = 'day' | 'night' | 'dynamic';

export type AtmosphericLayerId = 'troposphere' | 'stratosphere' | 'mesosphere' | 'exosphere';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface AtmosphereState {
  timeMode: TimeOfDayMode;
  solarElevationDeg: number;
  daylightFactor: number;
  twilightFactor: number;
  cityGlowFactor: number;
  simAltitude: number;
  displayAltitudeKm: number;
  layerId: AtmosphericLayerId;
  layerNameAr: string;
  layerNameEn: string;
  stratosphereBlend: number;
  spaceBlend: number;
  skyTop: RgbColor;
  skyMid: RgbColor;
  skyHorizon: RgbColor;
  fogColor: RgbColor;
  fogDensity: number;
  sunColor: RgbColor;
  sunIntensity: number;
  sunDir: { x: number; y: number; z: number };
  moonDir: { x: number; y: number; z: number };
  keyLightDir: { x: number; y: number; z: number };
  rimColor: RgbColor;
  rimIntensity: number;
  hemiSkyColor: RgbColor;
  hemiGroundColor: RgbColor;
  hemiIntensity: number;
  starOpacity: number;
  cloudOpacity: number;
  limbGlowIntensity: number;
  exposure: number;
  trailBrightness: number;
}

export const DYNAMIC_CYCLE_DURATION_SECONDS = 300;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

export function lerpRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = clamp(t, 0, 1);
  return {
    r: lerp(a.r, b.r, k),
    g: lerp(a.g, b.g, k),
    b: lerp(a.b, b.b, k),
  };
}

// Calibrated glare-free palette anchors (balanced for ACESFilmicToneMapping)
const DAY_SKY_TOP = hexToRgb('#11386b');
const DAY_SKY_MID = hexToRgb('#2f6da8');
const DAY_SKY_HORIZON = hexToRgb('#76a5cd');

const TWILIGHT_SKY_TOP = hexToRgb('#0e1c3b');
const TWILIGHT_SKY_MID = hexToRgb('#4f4365');
const TWILIGHT_SKY_HORIZON = hexToRgb('#d47b47');

const NIGHT_SKY_TOP = hexToRgb('#030817');
const NIGHT_SKY_MID = hexToRgb('#0b1a36');
const NIGHT_SKY_HORIZON = hexToRgb('#173056');

const SPACE_TOP = hexToRgb('#000104');
const SPACE_MID = hexToRgb('#01030b');
const SPACE_HORIZON_DAY = hexToRgb('#245a9e');
const SPACE_HORIZON_NIGHT = hexToRgb('#0b1936');

const SUN_NOON = hexToRgb('#ffeed8');
const SUN_TWILIGHT = hexToRgb('#ff9b52');
const MOON_KEY = hexToRgb('#8ab4f8');

const HEMI_SKY_DAY = hexToRgb('#6ea6db');
const HEMI_GROUND_DAY = hexToRgb('#443e33');
const HEMI_SKY_TWILIGHT = hexToRgb('#5f5478');
const HEMI_GROUND_TWILIGHT = hexToRgb('#221c19');
const HEMI_SKY_NIGHT = hexToRgb('#264278');
const HEMI_GROUND_NIGHT = hexToRgb('#0b101b');

const RIM_DAY = hexToRgb('#9cc8f2');
const RIM_TWILIGHT = hexToRgb('#f08245');
const RIM_NIGHT = hexToRgb('#345891');

export function classifyAtmosphericLayer(simAltitude: number): {
  layerId: AtmosphericLayerId;
  layerNameAr: string;
  layerNameEn: string;
  displayAltitudeKm: number;
} {
  const h = Math.max(0, simAltitude);
  // 1 sim meter visually represents ~24m vertical scale for ballistic suborbital feel
  const displayAltitudeKm = Number(((h * 24) / 1000).toFixed(1));
  if (h < 580) {
    return {
      layerId: 'troposphere',
      layerNameAr: 'التروبوسفير',
      layerNameEn: 'Troposphere',
      displayAltitudeKm,
    };
  }
  if (h < 1550) {
    return {
      layerId: 'stratosphere',
      layerNameAr: 'الستراتوسفير',
      layerNameEn: 'Stratosphere',
      displayAltitudeKm,
    };
  }
  if (h < 2800) {
    return {
      layerId: 'mesosphere',
      layerNameAr: 'الميزوسفير',
      layerNameEn: 'Mesosphere',
      displayAltitudeKm,
    };
  }
  return {
    layerId: 'exosphere',
    layerNameAr: 'حافة الفضاء',
    layerNameEn: 'Near Space',
    displayAltitudeKm,
  };
}

/**
 * Pure deterministic atmosphere & lighting solver across Day, Night, Dynamic cycle,
 * and high-altitude atmospheric layers (Troposphere -> Stratosphere -> Mesosphere -> Near-Space).
 */
export function computeAtmosphereState(
  timeMode: TimeOfDayMode,
  cycleSeconds: number,
  cameraAltitude: number
): AtmosphereState {
  let solarPhaseRad: number;
  if (timeMode === 'day') {
    // Crisp clear mid-afternoon sun (~46 deg elevation)
    solarPhaseRad = Math.PI * 0.32;
  } else if (timeMode === 'night') {
    // Deep crisp moonlit night (-34 deg below horizon)
    solarPhaseRad = -Math.PI * 0.25;
  } else {
    // Dynamic cycle starts in late morning (~0.18 cycle) and advances continuously
    const wrapped =
      ((cycleSeconds % DYNAMIC_CYCLE_DURATION_SECONDS) + DYNAMIC_CYCLE_DURATION_SECONDS) %
      DYNAMIC_CYCLE_DURATION_SECONDS;
    solarPhaseRad = (wrapped / DYNAMIC_CYCLE_DURATION_SECONDS) * Math.PI * 2 + 0.55;
  }

  const sunY = Math.sin(solarPhaseRad);
  const sunAzimuth = Math.cos(solarPhaseRad);
  const solarElevationDeg = Math.asin(clamp(sunY, -1, 1)) * (180 / Math.PI);

  // Smooth normalized curves
  const daylightFactor = smoothstep(-6, 22, solarElevationDeg);
  const twilightBand =
    smoothstep(-12, 2, solarElevationDeg) * (1 - smoothstep(2, 24, solarElevationDeg));
  const cityGlowFactor = 1 - smoothstep(-3, 12, solarElevationDeg);

  // True continuous astronomical Sun and opposing Moon directions (zero sudden flips at twilight!)
  const rawSunX = sunAzimuth * 0.84;
  const rawSunY = sunY;
  const rawSunZ = -0.44 - sunAzimuth * 0.14;
  const sunLen = Math.hypot(rawSunX, rawSunY, rawSunZ) || 1;
  const sunDir = {
    x: rawSunX / sunLen,
    y: rawSunY / sunLen,
    z: rawSunZ / sunLen,
  };
  const moonDir = {
    x: -sunDir.x,
    y: -sunDir.y,
    z: -sunDir.z,
  };

  // Directional shadow/key light stays gently above terrain and transitions smoothly across dusk/dawn
  const moonWeight = 1 - smoothstep(-2, 10, solarElevationDeg);
  const clampedDayY = Math.max(0.22, sunDir.y);
  const dayKeyLen = Math.hypot(sunDir.x, clampedDayY, sunDir.z) || 1;
  const clampedMoonY = Math.max(0.42, moonDir.y);
  const moonKeyLen = Math.hypot(moonDir.x, clampedMoonY, moonDir.z) || 1;
  const kx = lerp(sunDir.x / dayKeyLen, moonDir.x / moonKeyLen, moonWeight);
  const ky = lerp(clampedDayY / dayKeyLen, clampedMoonY / moonKeyLen, moonWeight);
  const kz = lerp(sunDir.z / dayKeyLen, moonDir.z / moonKeyLen, moonWeight);
  const kLen = Math.hypot(kx, ky, kz) || 1;
  const keyLightDir = { x: kx / kLen, y: ky / kLen, z: kz / kLen };

  // Altitude-driven atmospheric layer blends
  const alt = Math.max(0, cameraAltitude);
  const stratosphereBlend = smoothstep(340, 1050, alt);
  const spaceBlend = smoothstep(700, 1750, alt);
  const layerInfo = classifyAtmosphericLayer(alt);

  // Ground-level sky colors blended across Night -> Twilight -> Day
  let baseTop = lerpRgb(NIGHT_SKY_TOP, DAY_SKY_TOP, daylightFactor);
  baseTop = lerpRgb(baseTop, TWILIGHT_SKY_TOP, twilightBand * 0.85);

  let baseMid = lerpRgb(NIGHT_SKY_MID, DAY_SKY_MID, daylightFactor);
  baseMid = lerpRgb(baseMid, TWILIGHT_SKY_MID, twilightBand * 0.8);

  let baseHorizon = lerpRgb(NIGHT_SKY_HORIZON, DAY_SKY_HORIZON, daylightFactor);
  baseHorizon = lerpRgb(baseHorizon, TWILIGHT_SKY_HORIZON, twilightBand * 0.9);

  // Upper atmospheric layer transitions (darkening zenith, illuminated blue limb glow on horizon)
  const skyTop = lerpRgb(baseTop, SPACE_TOP, clamp(stratosphereBlend * 0.55 + spaceBlend * 0.45, 0, 1));
  const skyMid = lerpRgb(baseMid, SPACE_MID, spaceBlend * 0.92);
  const limbHorizon = lerpRgb(SPACE_HORIZON_NIGHT, SPACE_HORIZON_DAY, Math.max(0.18, daylightFactor));
  const skyHorizon = lerpRgb(baseHorizon, limbHorizon, spaceBlend * 0.78);

  // Exponential distance fog kept subtle so terrain features stay sharp while far horizon blends cleanly
  const baseFogDensity = lerp(0.000014, 0.000009, daylightFactor) + twilightBand * 0.000005;
  const fogDensity = baseFogDensity * (1 - stratosphereBlend * 0.52) * (1 - spaceBlend * 0.78);
  const fogColor = skyHorizon;

  // Lighting calibration (calm glare-free daylight vs crisp moonlit night)
  let sunColor = lerpRgb(MOON_KEY, SUN_NOON, smoothstep(0.15, 0.5, daylightFactor));
  sunColor = lerpRgb(sunColor, SUN_TWILIGHT, twilightBand * 0.85);

  const sunIntensity =
    lerp(0.36, 1.46, daylightFactor) + twilightBand * 0.24;

  let hemiSkyColor = lerpRgb(HEMI_SKY_NIGHT, HEMI_SKY_DAY, daylightFactor);
  hemiSkyColor = lerpRgb(hemiSkyColor, HEMI_SKY_TWILIGHT, twilightBand * 0.75);

  let hemiGroundColor = lerpRgb(HEMI_GROUND_NIGHT, HEMI_GROUND_DAY, daylightFactor);
  hemiGroundColor = lerpRgb(hemiGroundColor, HEMI_GROUND_TWILIGHT, twilightBand * 0.75);

  const hemiIntensity = lerp(0.22, 0.62, daylightFactor);

  let rimColor = lerpRgb(RIM_NIGHT, RIM_DAY, daylightFactor);
  rimColor = lerpRgb(rimColor, RIM_TWILIGHT, twilightBand * 0.9);
  const rimIntensity = lerp(0.20, 0.28, daylightFactor) + twilightBand * 0.36;

  // Stars visible at night AND emerge seamlessly at high altitude in Stratosphere/Near-Space
  const nightStarOpacity = (1 - smoothstep(0.05, 0.55, daylightFactor)) * 0.92;
  const highAltStarOpacity = smoothstep(640, 1650, alt) * 0.96;
  const starOpacity = Math.max(nightStarOpacity, highAltStarOpacity);

  // Tropospheric 3D cumulus & cirrus deck hugging the continent; stays crisp across mid and high orbital views
  const baseCloudAlpha = lerp(0.32, 0.74, Math.max(daylightFactor, twilightBand * 0.85));
  const cloudAltitudeFade = 1 - smoothstep(8200, 15000, alt);
  const cloudOpacity = baseCloudAlpha * cloudAltitudeFade;

  const limbGlowIntensity = clamp(stratosphereBlend * 0.35 + spaceBlend * 0.65, 0, 1);
  const exposure = lerp(0.92, 0.87, daylightFactor);
  const trailBrightness = lerp(0.86, 0.94, daylightFactor);

  return {
    timeMode,
    solarElevationDeg,
    daylightFactor,
    twilightFactor: twilightBand,
    cityGlowFactor,
    simAltitude: alt,
    displayAltitudeKm: layerInfo.displayAltitudeKm,
    layerId: layerInfo.layerId,
    layerNameAr: layerInfo.layerNameAr,
    layerNameEn: layerInfo.layerNameEn,
    stratosphereBlend,
    spaceBlend,
    skyTop,
    skyMid,
    skyHorizon,
    fogColor,
    fogDensity,
    sunColor,
    sunIntensity,
    sunDir,
    moonDir,
    keyLightDir,
    rimColor,
    rimIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    starOpacity,
    cloudOpacity,
    limbGlowIntensity,
    exposure,
    trailBrightness,
  };
}

export const TROPOSPHERE_CLOUD_MIN_Y = 225;
export const TROPOSPHERE_CLOUD_MAX_Y = 550;
export const CLOUD_CLUSTER_TOTAL = 240;
export const CLOUD_PUFFS_PER_CLUSTER = 8;

export interface CloudPuffPlacement {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  rot: number;
  speed: number;
  baseAlpha: number;
  isCirrus: boolean;
}

function radicalInverseBase2(index: number): number {
  let result = 0;
  let f = 0.5;
  let i = Math.max(1, index);
  while (i > 0) {
    result += f * (i & 1);
    i >>= 1;
    f *= 0.5;
  }
  return result;
}

/**
 * Generates volumetric cumulus and high-troposphere cirrus cloud puffs strictly
 * inside the Troposphere (< 580m) so ballistic missiles climb cleanly above the deck,
 * while stratified ordering guarantees every graphics quality tier spans the entire 92km theatre.
 */
export function generateTroposphericClouds(
  clusterCount: number = CLOUD_CLUSTER_TOTAL,
  puffsPerCluster: number = CLOUD_PUFFS_PER_CLUSTER,
  heightLookup: (x: number, z: number) => number = () => 0
): CloudPuffPlacement[] {
  const result: CloudPuffPlacement[] = [];
  const originX = 6800;

  for (let c = 0; c < clusterCount; c++) {
    // Stratified Van der Corput radial fraction + golden angle so low/medium/high/ultra prefixes cover full 88km theatre
    const angle = c * 2.3999632 + 0.35;
    const radialFrac = radicalInverseBase2(c + 1);
    const rad = Math.sqrt(0.01 + radialFrac * 0.99) * 49500;
    let cx = Math.cos(angle) * rad + originX;
    let cz = Math.sin(angle) * rad;

    const isCirrus = c % 4 === 0;
    const seedA = Math.sin(c * 47.3 + 1.2) * 43758.5453;
    const sFrac = seedA - Math.floor(seedA);
    const edgeTaper = Math.max(0.68, 1 - (rad / 56000) * 0.3);

    // Sample local ridge clearance and gently slide cumulus clusters off extreme peaks (> 340m)
    const samplePeak = (tx: number, tz: number): number =>
      Math.max(
        heightLookup(tx, tz),
        heightLookup(tx + 220, tz),
        heightLookup(tx - 220, tz),
        heightLookup(tx, tz + 220),
        heightLookup(tx, tz - 220)
      );

    let localPeak = samplePeak(cx, cz);
    if (!isCirrus && localPeak > 335) {
      const outDirX = Math.cos(angle + 0.45);
      const outDirZ = Math.sin(angle + 0.45);
      cx += outDirX * 850;
      cz += outDirZ * 850;
      localPeak = samplePeak(cx, cz);
    }

    let baseAlt = isCirrus ? 468 + sFrac * 52 : 258 + sFrac * 114;
    if (!isCirrus && localPeak > baseAlt - 55) {
      baseAlt = Math.min(445, Math.max(baseAlt, localPeak + 58));
    }

    for (let p = 0; p < puffsPerCluster; p++) {
      const s1 = Math.sin((c * 19 + p) * 29.7 + 0.8) * 43758.5453;
      const s2 = Math.sin((c * 13 + p) * 61.3 + 2.1) * 43758.5453;
      const f1 = s1 - Math.floor(s1);
      const f2 = s2 - Math.floor(s2);
      const pAng = (p / puffsPerCluster) * Math.PI * 2 + f1 * 0.72;
      const spreadR = isCirrus
        ? (225 + f2 * 510) * edgeTaper
        : (145 + f2 * 350) * edgeTaper;
      const ox = p === 0 ? 0 : Math.cos(pAng) * spreadR;
      const oz = p === 0 ? 0 : Math.sin(pAng) * spreadR * (isCirrus ? 0.56 : 0.88);
      const oy = isCirrus
        ? (f1 - 0.5) * 28
        : p < 3
          ? 34 + f1 * 42
          : (f1 - 0.35) * 30;

      const px = cx + ox;
      const pz = cz + oz;
      const puffGround = heightLookup(px, pz);
      const minClearY = Math.max(TROPOSPHERE_CLOUD_MIN_Y, puffGround + 32);
      const py = clamp(Math.max(minClearY, baseAlt + oy), TROPOSPHERE_CLOUD_MIN_Y, TROPOSPHERE_CLOUD_MAX_Y);

      const sx = (isCirrus ? 1080 + f1 * 680 : 545 + f1 * 360) * edgeTaper;
      const sy = (isCirrus ? 245 + f2 * 150 : 250 + f2 * 165) * edgeTaper;
      const rot = (f1 - 0.5) * (isCirrus ? 0.45 : 1.05);
      const baseAlpha = isCirrus
        ? 0.54 + f2 * 0.24
        : p < 3
          ? 0.86 + f2 * 0.14
          : 0.68 + f2 * 0.22;

      result.push({
        x: px,
        y: py,
        z: pz,
        sx,
        sy,
        rot,
        speed: isCirrus ? 0.62 : 0.32,
        baseAlpha,
        isCirrus,
      });
    }
  }

  return result;
}

