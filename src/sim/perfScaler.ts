import type { GraphicsQuality } from './scenarioStorage';

export interface DeviceHardwareHints {
  userAgent: string;
  maxTouchPoints: number;
  screenWidth: number;
  screenHeight: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
}

export interface QualityPresetProfile {
  targetDpr: number;
  minAdaptiveDpr: number;
  shadowsOn: boolean;
  shadowSize: number;
  bloomOn: boolean;
  waterDetail: number;
  bumpBase: number;
  treeRatio: number;
  rockRatio: number;
  cloudLimit: number;
  vfxScale: number;
  maxAnisotropy: number;
}

export interface AdaptivePerfState {
  baseDpr: number;
  minDpr: number;
  currentDpr: number;
  baseBloomOn: boolean;
  bloomAllowed: boolean;
  baseVfxScale: number;
  vfxMultiplier: number;
  cloudMultiplier: number;
  emaFrameMs: number;
  pressureTimeSec: number;
  headroomTimeSec: number;
  cooldownSec: number;
  tierLevel: number; // 0 = full quality, 1 = mild trim, 2 = medium DPR step, 3 = aggressive DPR/FX trim
}

export interface AdaptiveStepResult {
  changedDpr: boolean;
  changedEffects: boolean;
  dpr: number;
  bloomAllowed: boolean;
  vfxMultiplier: number;
  cloudMultiplier: number;
}

export function detectMobileDevice(hints: DeviceHardwareHints): boolean {
  const ua = hints.userAgent || '';
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
  const minScreen = Math.min(hints.screenWidth || 0, hints.screenHeight || 0);
  const coarseTouch = (hints.maxTouchPoints || 0) > 1 && minScreen > 0 && minScreen <= 1024;
  return isMobileUa || coarseTouch;
}

export function computeQualityPresetProfile(
  quality: GraphicsQuality,
  isMobile: boolean,
  rawDpr: number,
  isSoftwareGl: boolean
): QualityPresetProfile {
  const safeRawDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;

  if (quality === 'low') {
    return {
      targetDpr: isSoftwareGl ? 1 : Math.min(safeRawDpr, 1.0),
      minAdaptiveDpr: 0.75,
      shadowsOn: false,
      shadowSize: 512,
      bloomOn: false,
      waterDetail: 0.0,
      bumpBase: 0.0,
      treeRatio: 0.35,
      rockRatio: 0.3,
      cloudLimit: isMobile ? 560 : 720,
      vfxScale: 0.58,
      maxAnisotropy: 2,
    };
  }

  if (quality === 'medium') {
    const cap = isMobile ? 1.35 : 1.5;
    return {
      targetDpr: isSoftwareGl ? 1 : Math.min(safeRawDpr, cap),
      minAdaptiveDpr: 0.9,
      shadowsOn: !isSoftwareGl,
      shadowSize: 512,
      bloomOn: false,
      waterDetail: 0.6,
      bumpBase: 0.38,
      treeRatio: 0.65,
      rockRatio: 0.6,
      cloudLimit: isMobile ? 980 : 1320,
      vfxScale: 0.82,
      maxAnisotropy: isMobile ? 4 : 4,
    };
  }

  if (quality === 'ultra') {
    const cap = isMobile ? 2.0 : 2.25;
    return {
      targetDpr: isSoftwareGl ? 1 : Math.min(safeRawDpr, cap),
      minAdaptiveDpr: isMobile ? 1.05 : 1.1,
      shadowsOn: !isSoftwareGl,
      shadowSize: isMobile ? 1024 : 2048,
      bloomOn: !isSoftwareGl,
      waterDetail: 1.0,
      bumpBase: 0.68,
      treeRatio: 1.0,
      rockRatio: 1.0,
      cloudLimit: isMobile ? 2100 : 2800,
      vfxScale: 1.15,
      maxAnisotropy: isMobile ? 4 : 8,
    };
  }

  // 'high' default
  const highCap = isMobile ? 1.75 : 2.0;
  return {
    targetDpr: isSoftwareGl ? 1 : Math.min(safeRawDpr, highCap),
    minAdaptiveDpr: isMobile ? 1.0 : 1.0,
    shadowsOn: !isSoftwareGl,
    shadowSize: 1024,
    bloomOn: !isSoftwareGl,
    waterDetail: 1.0,
    bumpBase: 0.58,
    treeRatio: 0.92,
    rockRatio: 0.88,
    cloudLimit: isMobile ? 1450 : 1950,
    vfxScale: 1.0,
    maxAnisotropy: isMobile ? 4 : 8,
  };
}

export function createAdaptivePerfState(
  baseDpr: number,
  minDpr: number,
  baseBloomOn: boolean,
  baseVfxScale: number
): AdaptivePerfState {
  const clampedBase = Math.max(0.75, baseDpr);
  const clampedMin = Math.max(0.75, Math.min(clampedBase, minDpr));
  return {
    baseDpr: clampedBase,
    minDpr: clampedMin,
    currentDpr: clampedBase,
    baseBloomOn,
    bloomAllowed: baseBloomOn,
    baseVfxScale,
    vfxMultiplier: 1.0,
    cloudMultiplier: 1.0,
    emaFrameMs: 16.6,
    pressureTimeSec: 0,
    headroomTimeSec: 0,
    cooldownSec: 0,
    tierLevel: 0,
  };
}

function applyTierToState(state: AdaptivePerfState, nextTier: number): AdaptiveStepResult {
  const prevDpr = state.currentDpr;
  const prevBloom = state.bloomAllowed;
  const prevVfx = state.vfxMultiplier;
  const prevCloud = state.cloudMultiplier;

  state.tierLevel = Math.max(0, Math.min(3, nextTier));

  if (state.tierLevel === 0) {
    state.currentDpr = state.baseDpr;
    state.bloomAllowed = state.baseBloomOn;
    state.vfxMultiplier = 1.0;
    state.cloudMultiplier = 1.0;
  } else if (state.tierLevel === 1) {
    state.currentDpr = Math.max(state.minDpr, roundDpr(state.baseDpr * 0.86));
    state.bloomAllowed = state.baseBloomOn;
    state.vfxMultiplier = 0.88;
    state.cloudMultiplier = 0.82;
  } else if (state.tierLevel === 2) {
    state.currentDpr = Math.max(state.minDpr, roundDpr(state.baseDpr * 0.72));
    state.bloomAllowed = false;
    state.vfxMultiplier = 0.76;
    state.cloudMultiplier = 0.68;
  } else {
    state.currentDpr = state.minDpr;
    state.bloomAllowed = false;
    state.vfxMultiplier = 0.62;
    state.cloudMultiplier = 0.52;
  }

  return {
    changedDpr: Math.abs(state.currentDpr - prevDpr) > 0.015,
    changedEffects:
      state.bloomAllowed !== prevBloom ||
      Math.abs(state.vfxMultiplier - prevVfx) > 0.01 ||
      Math.abs(state.cloudMultiplier - prevCloud) > 0.01,
    dpr: state.currentDpr,
    bloomAllowed: state.bloomAllowed,
    vfxMultiplier: state.vfxMultiplier,
    cloudMultiplier: state.cloudMultiplier,
  };
}

function roundDpr(v: number): number {
  return Math.round(v * 20) / 20;
}

export function stepAdaptivePerf(
  state: AdaptivePerfState,
  frameTimeMs: number,
  dtSec: number
): AdaptiveStepResult {
  const safeDt = Math.max(0.001, Math.min(0.25, dtSec));
  const clampedSample = Math.max(4, Math.min(80, frameTimeMs));
  // Smooth asymmetric EMA: quicker to spot real sustained lag, slow to ignore single spikes
  const alpha = clampedSample > state.emaFrameMs ? 0.14 : 0.08;
  state.emaFrameMs += (clampedSample - state.emaFrameMs) * alpha;

  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - safeDt);
  }

  // Sustained slow frames (> 23ms -> <43 FPS)
  if (state.emaFrameMs > 23.0) {
    state.pressureTimeSec += safeDt;
    state.headroomTimeSec = 0;
  } else if (state.emaFrameMs < 15.2) {
    state.headroomTimeSec += safeDt;
    state.pressureTimeSec = Math.max(0, state.pressureTimeSec - safeDt * 1.5);
  } else {
    state.pressureTimeSec = Math.max(0, state.pressureTimeSec - safeDt * 0.5);
    state.headroomTimeSec = Math.max(0, state.headroomTimeSec - safeDt * 0.5);
  }

  if (state.cooldownSec <= 0) {
    if (state.pressureTimeSec >= 1.4 && state.tierLevel < 3) {
      state.pressureTimeSec = 0;
      state.cooldownSec = 2.2;
      return applyTierToState(state, state.tierLevel + 1);
    }
    if (state.headroomTimeSec >= 4.2 && state.tierLevel > 0) {
      state.headroomTimeSec = 0;
      state.cooldownSec = 3.0;
      return applyTierToState(state, state.tierLevel - 1);
    }
  }

  return {
    changedDpr: false,
    changedEffects: false,
    dpr: state.currentDpr,
    bloomAllowed: state.bloomAllowed,
    vfxMultiplier: state.vfxMultiplier,
    cloudMultiplier: state.cloudMultiplier,
  };
}
