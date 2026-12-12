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
  MAX_AUDIBLE_DISTANCE,
  MAX_CONCURRENT_VOICES,
  sampleTerrainRuggedness,
  shouldDropSecondaryExplosionLayer,
  type AirflowVoiceProfile,
  type SoundPoolKey,
  type Vec3Like,
} from './acoustics';
import type { SeparationStyle } from '../sim/ballisticFlightProfile';
import {
  clampAudioVolume,
  loadAudioSettingsFromStorage,
  saveAudioSettingsToStorage,
  type AudioSettings,
} from './audioSettings';

const ASSET_BASE = `${import.meta.env?.BASE_URL ?? '/'}assets/audio/`;

const AUDIO_MANIFEST: Record<SoundPoolKey, readonly string[]> = {
  launch_ballistic: [
    'launch_ballistic_1.mp3',
    'launch_ballistic_2.mp3',
    'launch_ballistic_3.mp3',
    'launch_ballistic_4.mp3',
  ],
  launch_ignition: ['launch_ignition_1.mp3', 'launch_ignition_2.mp3'],
  launch_interceptor: [
    'launch_interceptor_1.mp3',
    'launch_interceptor_2.mp3',
    'launch_interceptor_3.mp3',
    'launch_interceptor_4.mp3',
    'launch_interceptor_5.mp3',
  ],
  stage_sep_mech: [
    'stage_sep_mech_1.mp3',
    'stage_sep_mech_2.mp3',
    'stage_sep_mech_3.mp3',
    'stage_sep_mech_4.mp3',
  ],
  stage_sep_vent: [
    'stage_sep_vent_1.mp3',
    'stage_sep_vent_2.mp3',
    'stage_sep_vent_3.mp3',
    'stage_sep_vent_4.mp3',
  ],
  stage_sep_ignite: [
    'stage_sep_ignite_1.mp3',
    'stage_sep_ignite_2.mp3',
    'stage_sep_ignite_3.mp3',
    'stage_sep_ignite_4.mp3',
  ],
  air_whoosh: [
    'air_whoosh_1.mp3',
    'air_whoosh_2.mp3',
    'air_whoosh_3.mp3',
    'air_whoosh_4.mp3',
  ],
  explosion_air: [
    'explosion_air_1.mp3',
    'explosion_air_2.mp3',
    'explosion_air_3.mp3',
    'explosion_air_4.mp3',
    'explosion_air_5.mp3',
  ],
  explosion_ground: [
    'explosion_ground_1.mp3',
    'explosion_ground_2.mp3',
    'explosion_ground_3.mp3',
    'explosion_ground_4.mp3',
    'explosion_ground_5.mp3',
  ],
  explosion_water: ['explosion_water_1.mp3', 'explosion_water_2.mp3'],
  explosion_debris: ['explosion_debris_1.mp3', 'explosion_debris_2.mp3'],
  explosion_sub: ['explosion_sub_1.mp3', 'explosion_sub_2.mp3'],
};

type AudioMixBus = 'launch' | 'explosion' | 'mech' | 'air';

interface ActiveVoice {
  id: number;
  bus?: AudioMixBus;
  trackId?: string;
  panner: PannerNode;
  startTime: number;
  endTime: number;
  priority: number;
  stop: (immediate?: boolean) => void;
}

interface ContinuousAirflowVoice {
  trackId: string;
  profile: AirflowVoiceProfile;
  src: AudioBufferSourceNode;
  roarFilter: BiquadFilterNode;
  shearFilter: BiquadFilterNode;
  turbulenceGain: GainNode;
  lfoA: OscillatorNode;
  lfoB: OscillatorNode;
  lfoGainA: GainNode;
  lfoGainB: GainNode;
  voiceGain: GainNode;
  panner: PannerNode;
  reverbSend: GainNode;
  lastUpdatedAt: number;
  currentGain: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private softSaturator: WaveShaperNode | null = null;
  private glueCompressor: DynamicsCompressorNode | null = null;
  private peakLimiter: DynamicsCompressorNode | null = null;

  private launchBus: GainNode | null = null;
  private explosionBus: GainNode | null = null;
  private mechBus: GainNode | null = null;
  private airBus: GainNode | null = null;

  private reverbBus: GainNode | null = null;
  private openConvolver: ConvolverNode | null = null;
  private ridgeConvolver: ConvolverNode | null = null;

  private pools: Record<SoundPoolKey, AudioBuffer[]> = {
    launch_ballistic: [],
    launch_ignition: [],
    launch_interceptor: [],
    stage_sep_mech: [],
    stage_sep_vent: [],
    stage_sep_ignite: [],
    air_whoosh: [],
    explosion_air: [],
    explosion_ground: [],
    explosion_water: [],
    explosion_debris: [],
    explosion_sub: [],
  };

  private preloadPromise: Promise<void> | null = null;
  private decodedClipCount = 0;
  private audioSettings: AudioSettings = loadAudioSettingsFromStorage();
  private muted = this.audioSettings.muted;
  private picker = new AntiRepeatPicker();
  private activeVoices: ActiveVoice[] = [];
  private continuousAirflows = new Map<string, ContinuousAirflowVoice>();
  private airflowNoiseBuffer: AudioBuffer | null = null;
  private nextVoiceId = 1;

  private sfxBus: GainNode | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private windHighpass: BiquadFilterNode | null = null;
  private windLowpass: BiquadFilterNode | null = null;
  private windSwirlGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windLfoA: OscillatorNode | null = null;
  private windLfoB: OscillatorNode | null = null;
  private windLfoGainA: GainNode | null = null;
  private windLfoGainB: GainNode | null = null;

  private lastInterceptorAt = 0;
  private lastAirExplosionAt = 0;
  private lastGroundExplosionAt = 0;
  private lastDebrisImpactAt = 0;
  private lastBallisticAt = 0;
  private lastStageSepAt = 0;
  private lastWhooshGlobalAt = 0;
  private lastS400ColdAt = 0;
  private lastS400IgniteAt = 0;
  private lastVernierByTrack = new Map<string, number>();
  private cramBurstEndAt = new Map<string, number>();
  private lastCramAirburstAt = 0;
  private lastKatyushaAt = 0;
  private lastUiClickAt = 0;

  private listenerPos: Vec3Like = { x: 0, y: 320, z: 950 };
  private terrainRuggedness = 0.28;
  private terrainHeightFn: ((x: number, z: number) => number) | null = null;
  private lastTerrainSampleAt = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Final Output Mastering Chain: Sub-Mix Buses -> SFX Volume Bus -> Musical Glue Compressor -> Smooth Soft-Clipper -> Peak Limiter -> Master Gain
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.94;
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      const peakLimiter = ctx.createDynamicsCompressor();
      peakLimiter.threshold.value = -4.2;
      peakLimiter.knee.value = 8.5;
      peakLimiter.ratio.value = 10.0;
      peakLimiter.attack.value = 0.003;
      peakLimiter.release.value = 0.16;
      peakLimiter.connect(masterGain);
      this.peakLimiter = peakLimiter;

      const softSaturator = ctx.createWaveShaper();
      softSaturator.curve = this.buildWarmSaturatorCurve();
      softSaturator.oversample = '2x';
      softSaturator.connect(peakLimiter);
      this.softSaturator = softSaturator;

      const glueCompressor = ctx.createDynamicsCompressor();
      glueCompressor.threshold.value = -15.0;
      glueCompressor.knee.value = 14.0;
      glueCompressor.ratio.value = 2.6;
      glueCompressor.attack.value = 0.009;
      glueCompressor.release.value = 0.25;
      glueCompressor.connect(softSaturator);
      this.glueCompressor = glueCompressor;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.muted ? 0 : this.audioSettings.sfxVolume;
      sfxBus.connect(glueCompressor);
      this.sfxBus = sfxBus;

      // Balanced Category Sub-Mixers prevent loud interceptor spikes from masking deep explosions
      const launchBus = ctx.createGain();
      launchBus.gain.value = 0.90;
      launchBus.connect(sfxBus);
      this.launchBus = launchBus;

      const explosionHp = ctx.createBiquadFilter();
      explosionHp.type = 'highpass';
      explosionHp.frequency.value = 34;
      explosionHp.Q.value = 0.707;
      explosionHp.connect(sfxBus);

      const explosionBus = ctx.createGain();
      explosionBus.gain.value = 0.96;
      explosionBus.connect(explosionHp);
      this.explosionBus = explosionBus;

      const mechBus = ctx.createGain();
      mechBus.gain.value = 1.02;
      mechBus.connect(sfxBus);
      this.mechBus = mechBus;

      const airBus = ctx.createGain();
      airBus.gain.value = 0.94;
      airBus.connect(sfxBus);
      this.airBus = airBus;

      // Outdoor Reverb Bus: clean low-cut & warm air high-cut prevent muddy bass buildup or digital sizzle
      const reverbHp = ctx.createBiquadFilter();
      reverbHp.type = 'highpass';
      reverbHp.frequency.value = 125;

      const reverbLp = ctx.createBiquadFilter();
      reverbLp.type = 'lowpass';
      reverbLp.frequency.value = 2600;

      const reverbBus = ctx.createGain();
      reverbBus.gain.value = 0.64;
      reverbBus.connect(reverbHp);
      reverbHp.connect(reverbLp);
      reverbLp.connect(sfxBus);
      this.reverbBus = reverbBus;

      // Smooth Hann-windowed outdoor IRs with explicit fixed normalization (zero Dirac spike crackle)
      const openConv = ctx.createConvolver();
      openConv.normalize = false;
      openConv.buffer = this.buildOpenAirImpulse(ctx, 2.15);
      const openGain = ctx.createGain();
      openGain.gain.value = 0.68;
      openConv.connect(openGain);
      openGain.connect(reverbBus);
      this.openConvolver = openConv;

      const ridgeConv = ctx.createConvolver();
      ridgeConv.normalize = false;
      ridgeConv.buffer = this.buildMountainRidgeImpulse(ctx, 3.05);
      const ridgeGain = ctx.createGain();
      ridgeGain.gain.value = 0.58;
      ridgeConv.connect(ridgeGain);
      ridgeGain.connect(reverbBus);
      this.ridgeConvolver = ridgeConv;

      this.initWindAmbience(ctx, masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    void this.preload();
  }

  public preload(): Promise<void> {
    if (!this.ctx) return Promise.resolve();
    if (this.preloadPromise) return this.preloadPromise;

    const ctx = this.ctx;
    const tasks: Promise<void>[] = [];

    (Object.keys(AUDIO_MANIFEST) as SoundPoolKey[]).forEach((poolKey) => {
      const files = AUDIO_MANIFEST[poolKey];
      files.forEach((filename) => {
        const task = (async () => {
          try {
            const resp = await fetch(`${ASSET_BASE}${filename}`);
            if (!resp.ok) return;
            const arrayBuf = await resp.arrayBuffer();
            const audioBuf = await ctx.decodeAudioData(arrayBuf);
            this.pools[poolKey].push(audioBuf);
            this.decodedClipCount += 1;
          } catch {
            // Skip failed clip without crashing simulation audio
          }
        })();
        tasks.push(task);
      });
    });

    this.preloadPromise = Promise.all(tasks).then(() => undefined);
    return this.preloadPromise;
  }

  private computeWindTargetGain(): number {
    if (this.muted || !this.audioSettings.windEnabled) return 0;
    const altNorm = Math.max(0, Math.min(1, (this.listenerPos.y - 120) / 14000));
    const baseGain = 0.068 + altNorm * 0.036;
    return Math.max(0, Math.min(0.135, baseGain * this.audioSettings.windVolume));
  }

  private initWindAmbience(ctx: AudioContext, masterGain: GainNode): void {
    if (this.windSrc) return;
    if (!this.airflowNoiseBuffer) {
      this.airflowNoiseBuffer = this.buildSeamlessAeroNoiseBuffer(ctx, 9.0);
    }

    const src = ctx.createBufferSource();
    src.buffer = this.airflowNoiseBuffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 68;
    hp.Q.value = 0.5;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    lp.Q.value = 0.62;

    const swirlGain = ctx.createGain();
    swirlGain.gain.value = 0.90;

    const windGain = ctx.createGain();
    windGain.gain.value = this.computeWindTargetGain();

    // Dual slow non-repeating LFOs modulate filter cutoff and gentle breeze swell
    const lfoA = ctx.createOscillator();
    lfoA.type = 'sine';
    lfoA.frequency.value = 0.068;
    const lfoGainA = ctx.createGain();
    lfoGainA.gain.value = 95;
    lfoA.connect(lfoGainA);
    lfoGainA.connect(lp.frequency);

    const lfoB = ctx.createOscillator();
    lfoB.type = 'sine';
    lfoB.frequency.value = 0.113;
    const lfoGainB = ctx.createGain();
    lfoGainB.gain.value = 0.16;
    lfoB.connect(lfoGainB);
    lfoGainB.connect(swirlGain.gain);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(swirlGain);
    swirlGain.connect(windGain);
    windGain.connect(masterGain);

    src.start(0);
    lfoA.start(0);
    lfoB.start(0);

    this.windSrc = src;
    this.windHighpass = hp;
    this.windLowpass = lp;
    this.windSwirlGain = swirlGain;
    this.windGain = windGain;
    this.windLfoA = lfoA;
    this.windLfoB = lfoB;
    this.windLfoGainA = lfoGainA;
    this.windLfoGainB = lfoGainB;
  }

  public getAudioSettings(): AudioSettings {
    return { ...this.audioSettings };
  }

  public applyAudioSettings(next: Partial<AudioSettings>, persist = true): AudioSettings {
    const merged: AudioSettings = {
      muted: typeof next.muted === 'boolean' ? next.muted : this.audioSettings.muted,
      sfxVolume:
        typeof next.sfxVolume === 'number'
          ? clampAudioVolume(next.sfxVolume, this.audioSettings.sfxVolume)
          : this.audioSettings.sfxVolume,
      windEnabled:
        typeof next.windEnabled === 'boolean' ? next.windEnabled : this.audioSettings.windEnabled,
      windVolume:
        typeof next.windVolume === 'number'
          ? clampAudioVolume(next.windVolume, this.audioSettings.windVolume)
          : this.audioSettings.windVolume,
      uiSoundsEnabled:
        typeof next.uiSoundsEnabled === 'boolean'
          ? next.uiSoundsEnabled
          : this.audioSettings.uiSoundsEnabled,
    };

    this.audioSettings = merged;
    this.muted = merged.muted;

    if (persist) {
      saveAudioSettingsToStorage(merged);
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.94, now, 0.035);
      }
      if (this.sfxBus) {
        this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : merged.sfxVolume, now, 0.035);
      }
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(this.computeWindTargetGain(), now, 0.08);
      }
    }

    return { ...merged };
  }

  public setMuted(muted: boolean): void {
    this.applyAudioSettings({ muted }, true);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getLoadedClipCount(): number {
    return this.decodedClipCount;
  }

  public getActiveVoiceCount(): number {
    if (!this.ctx) return 0;
    const now = this.ctx.currentTime;
    this.activeVoices = this.activeVoices.filter((v) => v.endTime > now);
    return this.activeVoices.length;
  }

  public isReady(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running' && this.decodedClipCount > 0);
  }

  public updateListener(
    pos: Vec3Like,
    forward: Vec3Like,
    up: Vec3Like,
    getTerrainHeight?: (x: number, z: number) => number
  ): void {
    this.listenerPos.x = pos.x;
    this.listenerPos.y = pos.y;
    this.listenerPos.z = pos.z;

    if (getTerrainHeight) {
      this.terrainHeightFn = getTerrainHeight;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastTerrainSampleAt > 250) {
        this.lastTerrainSampleAt = nowMs;
        this.terrainRuggedness = sampleTerrainRuggedness(pos.x, pos.z, getTerrainHeight);
      }
    }

    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;

    if (this.windLowpass && this.windGain) {
      const altNorm = Math.max(0, Math.min(1, (pos.y - 120) / 14000));
      const targetCutoff = 420 + altNorm * 380;
      this.windLowpass.frequency.setTargetAtTime(targetCutoff, now, 0.25);
      this.windGain.gain.setTargetAtTime(this.computeWindTargetGain(), now, 0.25);
    }

    const fLen = Math.hypot(forward.x, forward.y, forward.z) || 1;
    const fx = forward.x / fLen;
    const fy = forward.y / fLen;
    const fz = forward.z / fLen;

    const uLen = Math.hypot(up.x, up.y, up.z) || 1;
    const ux = up.x / uLen;
    const uy = up.y / uLen;
    const uz = up.z / uLen;

    if (listener.positionX) {
      listener.positionX.setValueAtTime(pos.x, now);
      listener.positionY.setValueAtTime(pos.y, now);
      listener.positionZ.setValueAtTime(pos.z, now);
      listener.forwardX.setValueAtTime(fx, now);
      listener.forwardY.setValueAtTime(fy, now);
      listener.forwardZ.setValueAtTime(fz, now);
      listener.upX.setValueAtTime(ux, now);
      listener.upY.setValueAtTime(uy, now);
      listener.upZ.setValueAtTime(uz, now);
    } else if (
      typeof (listener as unknown as { setPosition?: (...args: number[]) => void }).setPosition ===
      'function'
    ) {
      const legacy = listener as unknown as {
        setPosition: (x: number, y: number, z: number) => void;
        setOrientation: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
      };
      legacy.setPosition(pos.x, pos.y, pos.z);
      legacy.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  /**
   * Smoothly updates the 3D spatial panner coordinates of moving emitters (climbing missiles,
   * separating rocket stages, or passing projectiles) as they move through the world.
   */
  public updateEmitterPosition(trackId: string, pos: Vec3Like): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < this.activeVoices.length; i++) {
      const v = this.activeVoices[i];
      if (v.trackId !== trackId || v.endTime <= now) continue;
      const pan = v.panner;
      if (pan.positionX) {
        pan.positionX.setTargetAtTime(pos.x, now, 0.032);
        pan.positionY.setTargetAtTime(pos.y, now, 0.032);
        pan.positionZ.setTargetAtTime(pos.z, now, 0.032);
      } else if (
        typeof (pan as unknown as { setPosition?: (x: number, y: number, z: number) => void })
          .setPosition === 'function'
      ) {
        (pan as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(
          pos.x,
          pos.y,
          pos.z
        );
      }
    }
  }

  public playInterceptorLaunch(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastInterceptorAt < 0.05) return;
    this.lastInterceptorAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.94) return;

    this.schedulePooledEvent({
      pool: 'launch_interceptor',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.68,
      priority: 2,
      isGroundLevel: true,
      reverbScale: 0.85,
      allowDoppler: false,
      pitchVariance: 0.025,
      fadeInSec: 0.005,
      triggeredAt: now,
    });
  }

  /**
   * Authentic S-400 5P85TE2 vertical pneumatic Cold-Launch audio:
   * Layer 1: Spring-loaded top canister lid snap & latch mechanical release (stage_sep_mech)
   * Layer 2: High-pressure gas-generator piston punch ejecting the 40N6 cleanly out of the tube (stage_sep_vent)
   * Layer 3: Deep heavy canister tube pressure thump (launch_ignition muffled sub-layer)
   * Strictly NO rocket roar yet until mid-air main booster ignition ~0.7–1.0s later.
   */
  public playS400ColdLaunch(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    scale = 1.0,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastS400ColdAt < 0.04) return;
    this.lastS400ColdAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.96) return;

    const clamped = Math.max(0.75, Math.min(1.25, scale));

    // Layer 1: Canister composite blast-lid snap open
    this.schedulePooledEvent({
      pool: 'stage_sep_mech',
      bus: 'mech',
      pos,
      velocity,
      trackId,
      baseGain: 0.72 * clamped,
      priority: 3,
      isGroundLevel: true,
      reverbScale: 0.55,
      allowDoppler: false,
      pitchVariance: 0.04,
      fadeInSec: 0.002,
      cutoffOverrideHz: 4600,
      triggeredAt: now,
    });

    // Layer 2: High-pressure cold gas catapult surge (distinct metallic pneumatic hiss/whoosh)
    this.schedulePooledEvent({
      pool: 'stage_sep_vent',
      bus: 'air',
      pos,
      velocity,
      trackId,
      baseGain: 0.92 * clamped,
      priority: 4,
      isGroundLevel: true,
      reverbScale: 0.65,
      allowDoppler: false,
      pitchVariance: 0.038,
      fadeInSec: 0.004,
      cutoffOverrideHz: 5200,
      extraDelay: 0.012 + Math.random() * 0.014,
      triggeredAt: now,
    });

    // Layer 3: Hollow steel tube pneumatic catapult pressure thump
    this.schedulePooledEvent({
      pool: 'launch_ignition',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.42 * clamped,
      priority: 2,
      isGroundLevel: true,
      reverbScale: 0.7,
      allowDoppler: false,
      pitchVariance: 0.04,
      fadeInSec: 0.005,
      cutoffOverrideHz: 780,
      extraDelay: 0.006,
      triggeredAt: now,
    });
  }

  /**
   * Authentic S-400 (40N6) mid-air main solid-rocket ignition ~30m above the TEL after vernier pitch-over:
   * Sharp high-pressure mid-air light-up transient + fierce sustained hypersonic booster thrust.
   */
  public playS400BoosterIgnition(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    scale = 1.0,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastS400IgniteAt < 0.035) return;
    this.lastS400IgniteAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.98) return;

    const clamped = Math.max(0.75, Math.min(1.3, scale));

    // Mid-air solid rocket light-up crack & shock punch
    this.schedulePooledEvent({
      pool: 'stage_sep_ignite',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.94 * clamped,
      priority: 4,
      isGroundLevel: true,
      reverbScale: 0.78,
      allowDoppler: false,
      pitchVariance: 0.03,
      fadeInSec: 0.004,
      triggeredAt: now,
    });

    // Sustained supersonic booster climb roar tracking the 40N6 missile in 3D space
    this.schedulePooledEvent({
      pool: 'launch_ballistic',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.74 * clamped,
      priority: 3,
      isGroundLevel: false,
      reverbScale: 0.65,
      allowDoppler: false,
      pitchVariance: 0.025,
      fadeInSec: 0.015,
      cutoffOverrideHz: 3800,
      extraDelay: 0.025 + Math.random() * 0.02,
      triggeredAt: now,
    });
  }

  /**
   * High-pressure S-400 gas-dynamic attitude vernier thruster pulses during mid-air pitch-over.
   */
  public playS400VernierBurst(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    intensity = 0.85,
    trackId = 's400_vernier'
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const prevAt = this.lastVernierByTrack.get(trackId) ?? 0;
    if (now - prevAt < 0.14) return;
    this.lastVernierByTrack.set(trackId, now);
    if (this.lastVernierByTrack.size > 48) {
      for (const [k, t] of this.lastVernierByTrack.entries()) {
        if (now - t > 6.0) this.lastVernierByTrack.delete(k);
      }
    }

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.85) return;

    const clamped = Math.max(0.25, Math.min(1.15, intensity));
    this.schedulePooledEvent({
      pool: 'stage_sep_vent',
      bus: 'air',
      pos,
      velocity,
      trackId,
      baseGain: 0.46 * clamped,
      priority: 2,
      isGroundLevel: false,
      reverbScale: 0.28,
      allowDoppler: false,
      pitchVariance: 0.055,
      fadeInSec: 0.004,
      cutoffOverrideHz: 4200,
      triggeredAt: now,
    });
  }

  public playBallisticLaunch(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBallisticAt < 0.06) return;
    this.lastBallisticAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE) return;

    // Layer 1: TEL rail hold-down clamp release mechanical snap
    this.schedulePooledEvent({
      pool: 'stage_sep_mech',
      bus: 'mech',
      pos,
      velocity,
      baseGain: 0.42,
      priority: 2,
      isGroundLevel: true,
      reverbScale: 0.45,
      allowDoppler: false,
      pitchVariance: 0.03,
      fadeInSec: 0.002,
      cutoffOverrideHz: 3200,
      extraDelay: 0.006,
      triggeredAt: now,
    });

    // Layer 2: Pad propellant ignition transient & clamp blast right at T+0
    this.schedulePooledEvent({
      pool: 'launch_ignition',
      bus: 'launch',
      pos,
      velocity,
      baseGain: 0.78,
      priority: 4,
      isGroundLevel: true,
      reverbScale: 0.9,
      allowDoppler: false,
      pitchVariance: 0.02,
      fadeInSec: 0.004,
      triggeredAt: now,
    });

    // Layer 3: Deep heavy sustained ascent thrust roar tracking the rising booster in 3D space
    this.schedulePooledEvent({
      pool: 'launch_ballistic',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.92,
      priority: 3,
      isGroundLevel: true,
      reverbScale: 0.82,
      allowDoppler: false,
      pitchVariance: 0.018,
      fadeInSec: 0.018,
      extraDelay: 0.04 + Math.random() * 0.02,
      triggeredAt: now,
    });
  }

  /**
   * Dedicated multi-layer ballistic stage separation audio synchronized to the exact
   * physical separation style and stage tier (booster vs upper sustainer orbital release).
   */
  public playStageSeparation(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    boosterScale = 1.0,
    trackId?: string,
    options?: {
      stageKind?: 'booster' | 'sustainer';
      style?: SeparationStyle;
      igniteDelaySec?: number;
    }
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStageSepAt < 0.03) return;
    this.lastStageSepAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.9) return;

    const scale = Math.max(0.72, Math.min(1.25, boosterScale));
    const stageKind = options?.stageKind ?? 'booster';
    const style = options?.style ?? 'hot_staging';

    if (stageKind === 'sustainer') {
      // Stage 2 -> RV orbital separation: dry clamp release + cold-gas RCS purge, no upper ignition
      this.schedulePooledEvent({
        pool: 'stage_sep_mech',
        bus: 'mech',
        pos,
        velocity,
        trackId,
        baseGain: 0.64 * scale,
        priority: 3,
        isGroundLevel: false,
        reverbScale: 0.14,
        allowDoppler: false,
        pitchVariance: 0.035,
        fadeInSec: 0.003,
        triggeredAt: now,
      });

      this.schedulePooledEvent({
        pool: 'stage_sep_vent',
        bus: 'air',
        pos,
        velocity,
        trackId,
        baseGain: 0.56 * scale,
        priority: 2,
        isGroundLevel: false,
        reverbScale: 0.12,
        allowDoppler: false,
        pitchVariance: 0.04,
        fadeInSec: 0.008,
        cutoffOverrideHz: 3200,
        extraDelay: 0.018 + Math.random() * 0.025,
        triggeredAt: now,
      });
      return;
    }

    // Stage 1 -> Stage 2 Separation: distinct acoustic signature per separation mechanism
    // 1. Mechanical clamp unlatch / pyro decoupler bolt impulse
    this.schedulePooledEvent({
      pool: 'stage_sep_mech',
      bus: 'mech',
      pos,
      velocity,
      trackId,
      baseGain: (style === 'cold_pneumatic_push' ? 0.78 : 0.85) * scale,
      priority: 4,
      isGroundLevel: false,
      reverbScale: 0.22,
      allowDoppler: false,
      pitchVariance: 0.032,
      fadeInSec: 0.003,
      triggeredAt: now,
    });

    // 2. Pressurized pneumatic push-rod / ullage cold-gas separation vent
    const ventGain =
      style === 'cold_pneumatic_push'
        ? 0.9
        : style === 'asymmetric_retro_kick'
          ? 0.82
          : style === 'spin_stabilized_peel'
            ? 0.74
            : 0.66;
    this.schedulePooledEvent({
      pool: 'stage_sep_vent',
      bus: 'air',
      pos,
      velocity,
      trackId,
      baseGain: ventGain * scale,
      priority: 3,
      isGroundLevel: false,
      reverbScale: 0.16,
      allowDoppler: false,
      pitchVariance: 0.035,
      fadeInSec: 0.008,
      cutoffOverrideHz: style === 'hot_staging' ? 3500 : 4800,
      extraDelay: 0.016 + Math.random() * 0.02,
      triggeredAt: now,
    });

    // 3. Asymmetric solid retro-motor kick burst
    if (style === 'asymmetric_retro_kick') {
      this.schedulePooledEvent({
        pool: 'launch_ignition',
        bus: 'launch',
        pos,
        velocity,
        baseGain: 0.36 * scale,
        priority: 2,
        isGroundLevel: false,
        reverbScale: 0.2,
        allowDoppler: false,
        pitchVariance: 0.04,
        fadeInSec: 0.006,
        cutoffOverrideHz: 2200,
        extraDelay: 0.02 + Math.random() * 0.02,
        triggeredAt: now,
      });
    }

    // 4. Aerodynamic tumbling rush of the detached booster peeling away
    this.schedulePooledEvent({
      pool: 'air_whoosh',
      bus: 'air',
      pos,
      velocity,
      baseGain: (style === 'spin_stabilized_peel' ? 0.68 : 0.56) * scale,
      priority: 2,
      isGroundLevel: false,
      reverbScale: 0.18,
      allowDoppler: true,
      pitchVariance: 0.035,
      fadeInSec: 0.024,
      cutoffOverrideHz: style === 'spin_stabilized_peel' ? 2450 : 1950,
      extraDelay: 0.03 + Math.random() * 0.03,
      triggeredAt: now,
    });

    // 5. Stage-2 vacuum sustainer ignition timed to the launch's separation gap
    let igniteDelay: number;
    if (style === 'hot_staging') {
      igniteDelay = Math.max(0.035, Math.min(0.16, (options?.igniteDelaySec ?? 0.09) * 0.5));
    } else if (style === 'cold_pneumatic_push') {
      igniteDelay = Math.max(0.24, Math.min(0.62, options?.igniteDelaySec ?? 0.38));
    } else {
      igniteDelay = Math.max(0.14, Math.min(0.42, options?.igniteDelaySec ?? 0.22));
    }

    this.schedulePooledEvent({
      pool: 'stage_sep_ignite',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: (style === 'hot_staging' ? 0.9 : 0.84) * scale,
      priority: 3,
      isGroundLevel: false,
      reverbScale: 0.34,
      allowDoppler: false,
      pitchVariance: 0.024,
      fadeInSec: 0.012,
      extraDelay: igniteDelay,
      triggeredAt: now,
    });
  }

  /**
   * Proximity & aerodynamic air-whoosh event (triggered only during real close/mid passbys,
   * transonic vapor cone breaks, or dense atmospheric re-entry dives — never constant idle noise).
   */
  public playAirWhoosh(
    target: Vec3Like,
    velocity?: Vec3Like,
    intensityScale = 1.0,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastWhooshGlobalAt < 0.08) return;

    const vel = velocity ?? { x: 0, y: 0, z: 0 };
    const flyby = computeFlybyWhooshParams(target, vel, this.listenerPos, 520);
    const gainNorm = Math.max(flyby.intensity, Math.min(0.65, intensityScale * 0.48));
    if (gainNorm < 0.08) return;

    this.lastWhooshGlobalAt = now;

    this.schedulePooledEvent({
      pool: 'air_whoosh',
      bus: 'air',
      pos: target,
      velocity,
      trackId,
      baseGain: 0.72 * gainNorm,
      priority: 1,
      isGroundLevel: false,
      reverbScale: 0.25,
      allowDoppler: true,
      pitchVariance: 0.03,
      fadeInSec: 0.035,
      cutoffOverrideHz: flyby.intensity > 0 ? flyby.cutoffHz : 2200,
      triggeredAt: now,
    });
  }

  /**
   * Gapless, randomized 3D aerodynamic re-entry / descent airflow bed per flying missile.
   * Uses a long loopable stereo aerodynamic noise buffer sculpted through dual resonant bandpass
   * filters + non-harmonic dual LFO turbulence, ensuring smooth organic flow with zero cuts or loops.
   */
  public updateContinuousAirflow(
    trackId: string,
    pos: Vec3Like,
    vel: Vec3Like,
    agl: number,
    reentryHeat: number,
    denseAtmo: number,
    isInterceptor: boolean,
    seed = 0.5
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.airBus || !this.openConvolver) return;
    if (this.muted) {
      const existingMuted = this.continuousAirflows.get(trackId);
      if (existingMuted) {
        existingMuted.voiceGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      }
      return;
    }

    const existing = this.continuousAirflows.get(trackId);
    const profile = existing?.profile ?? deriveAirflowVoiceProfile(trackId, seed);
    const state = computeContinuousAirflowState({
      sourcePos: pos,
      sourceVel: vel,
      listenerPos: this.listenerPos,
      agl,
      reentryHeat,
      denseAtmo,
      isInterceptor,
      profile,
    });

    if (state.targetGain < 0.004) {
      if (existing) {
        existing.voiceGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        existing.reverbSend.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        existing.currentGain = 0;
        if (ctx.currentTime - existing.lastUpdatedAt > 2.2) {
          this.stopContinuousAirflow(trackId);
        }
      }
      return;
    }

    const now = ctx.currentTime;
    let voice = existing;
    if (!voice) {
      if (this.continuousAirflows.size >= 8) {
        let quietestKey: string | null = null;
        let quietestGain = state.targetGain;
        for (const [k, v] of this.continuousAirflows.entries()) {
          if (v.currentGain < quietestGain) {
            quietestGain = v.currentGain;
            quietestKey = k;
          }
        }
        if (!quietestKey) return;
        this.stopContinuousAirflow(quietestKey, true);
      }

      if (!this.airflowNoiseBuffer) {
        this.airflowNoiseBuffer = this.buildSeamlessAeroNoiseBuffer(ctx, 9.0);
      }

      const src = ctx.createBufferSource();
      src.buffer = this.airflowNoiseBuffer;
      src.loop = true;
      src.playbackRate.setValueAtTime(state.playbackRate, now);

      const roarFilter = ctx.createBiquadFilter();
      roarFilter.type = 'bandpass';
      roarFilter.frequency.setValueAtTime(state.roarFreqHz, now);
      roarFilter.Q.setValueAtTime(profile.roarQ, now);

      const shearFilter = ctx.createBiquadFilter();
      shearFilter.type = 'bandpass';
      shearFilter.frequency.setValueAtTime(state.shearFreqHz, now);
      shearFilter.Q.setValueAtTime(profile.shearQ, now);

      const turbulenceGain = ctx.createGain();
      turbulenceGain.gain.setValueAtTime(0.82, now);

      const lfoA = ctx.createOscillator();
      lfoA.type = 'sine';
      lfoA.frequency.setValueAtTime(profile.lfoRateA, now);
      const lfoGainA = ctx.createGain();
      lfoGainA.gain.setValueAtTime(profile.lfoDepth * 0.65, now);

      const lfoB = ctx.createOscillator();
      lfoB.type = 'sine';
      lfoB.frequency.setValueAtTime(profile.lfoRateB, now);
      const lfoGainB = ctx.createGain();
      lfoGainB.gain.setValueAtTime(profile.lfoDepth * 0.35, now);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);

      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.refDistance = 1;
      panner.maxDistance = 1_000_000;
      panner.rolloffFactor = 0;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(pos.x, now);
        panner.positionY.setValueAtTime(pos.y, now);
        panner.positionZ.setValueAtTime(pos.z, now);
      }

      const reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(state.reverbSend, now);

      src.connect(roarFilter);
      src.connect(shearFilter);
      roarFilter.connect(turbulenceGain);
      shearFilter.connect(turbulenceGain);
      lfoA.connect(lfoGainA);
      lfoGainA.connect(turbulenceGain.gain);
      lfoB.connect(lfoGainB);
      lfoGainB.connect(turbulenceGain.gain);

      turbulenceGain.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(this.airBus);
      panner.connect(reverbSend);
      reverbSend.connect(this.openConvolver);

      const startOffset = profile.noiseStartOffset % Math.max(1, this.airflowNoiseBuffer.duration - 0.5);
      src.start(now, startOffset);
      lfoA.start(now);
      lfoB.start(now);

      voice = {
        trackId,
        profile,
        src,
        roarFilter,
        shearFilter,
        turbulenceGain,
        lfoA,
        lfoB,
        lfoGainA,
        lfoGainB,
        voiceGain,
        panner,
        reverbSend,
        lastUpdatedAt: now,
        currentGain: state.targetGain,
      };
      this.continuousAirflows.set(trackId, voice);
    }

    voice.lastUpdatedAt = now;
    voice.currentGain = state.targetGain;
    voice.src.playbackRate.setTargetAtTime(state.playbackRate, now, 0.08);
    voice.roarFilter.frequency.setTargetAtTime(state.roarFreqHz, now, 0.07);
    voice.shearFilter.frequency.setTargetAtTime(state.shearFreqHz, now, 0.07);
    voice.voiceGain.gain.setTargetAtTime(state.targetGain, now, 0.075);
    voice.reverbSend.gain.setTargetAtTime(state.reverbSend, now, 0.09);

    if (voice.panner.positionX) {
      voice.panner.positionX.setTargetAtTime(pos.x, now, 0.035);
      voice.panner.positionY.setTargetAtTime(pos.y, now, 0.035);
      voice.panner.positionZ.setTargetAtTime(pos.z, now, 0.035);
    }
  }

  public stopContinuousAirflow(trackId: string, immediate = false): void {
    const voice = this.continuousAirflows.get(trackId);
    if (!voice) return;
    this.continuousAirflows.delete(trackId);

    const ctx = this.ctx;
    const fadeSec = immediate ? 0.025 : 0.09;
    try {
      if (ctx) {
        const now = ctx.currentTime;
        voice.voiceGain.gain.cancelScheduledValues(now);
        voice.voiceGain.gain.setValueAtTime(Math.max(0.0001, voice.voiceGain.gain.value), now);
        voice.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        voice.src.stop(now + fadeSec + 0.015);
        voice.lfoA.stop(now + fadeSec + 0.015);
        voice.lfoB.stop(now + fadeSec + 0.015);
      } else {
        voice.src.stop();
        voice.lfoA.stop();
        voice.lfoB.stop();
      }
    } catch {
      // Ignore already stopped audio nodes
    }
    setTimeout(() => {
      try {
        voice.src.disconnect();
        voice.roarFilter.disconnect();
        voice.shearFilter.disconnect();
        voice.turbulenceGain.disconnect();
        voice.lfoA.disconnect();
        voice.lfoB.disconnect();
        voice.lfoGainA.disconnect();
        voice.lfoGainB.disconnect();
        voice.voiceGain.disconnect();
        voice.panner.disconnect();
        voice.reverbSend.disconnect();
      } catch {
        // Already disconnected
      }
    }, (fadeSec + 0.05) * 1000);
  }

  public stopAllContinuousAirflow(): void {
    const keys = Array.from(this.continuousAirflows.keys());
    for (const k of keys) {
      this.stopContinuousAirflow(k, true);
    }
    this.lastVernierByTrack.clear();
    this.cramBurstEndAt.clear();
  }

  public playAirIntercept(target: Vec3Like | number, scale = 1.0, velocity?: Vec3Like): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastAirExplosionAt < 0.052) return;
    this.lastAirExplosionAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE) return;

    const clampedScale = Math.max(0.45, Math.min(1.5, scale));
    const activeExplosions = this.getActiveExplosionVoiceCount(now);

    this.schedulePooledEvent({
      pool: 'explosion_air',
      bus: 'explosion',
      pos,
      velocity,
      baseGain: 0.84 * clampedScale,
      priority: 4,
      isGroundLevel: false,
      reverbScale: 0.65,
      allowDoppler: false,
      pitchVariance: 0.02,
      fadeInSec: 0.005,
      triggeredAt: now,
    });

    // Atmospheric low-pressure shockwave layer on mid/far or major intercepts (skipped when dense salvo blasts already saturate bus)
    if (!shouldDropSecondaryExplosionLayer(activeExplosions) && (dist > 260 || clampedScale >= 0.8)) {
      this.schedulePooledEvent({
        pool: 'explosion_sub',
        bus: 'explosion',
        pos,
        velocity,
        baseGain: (0.3 + Math.min(0.24, dist / 5200)) * clampedScale,
        priority: 2,
        isGroundLevel: false,
        reverbScale: 0.5,
        allowDoppler: false,
        pitchVariance: 0.02,
        fadeInSec: 0.01,
        extraDelay: 0.018 + Math.random() * 0.022,
        triggeredAt: now,
      });
    }
  }

  public playGroundImpact(
    target: Vec3Like | number,
    surface: 'land' | 'water' = 'land',
    velocity?: Vec3Like,
    scale = 1.0
  ): void {
    if (this.muted || !this.ctx) return;
    const impactScale = Math.max(0.25, Math.min(1.2, scale));
    const isDebrisImpact = impactScale < 0.7;
    const now = this.ctx.currentTime;
    if (isDebrisImpact) {
      if (now - this.lastDebrisImpactAt < 0.055) return;
      this.lastDebrisImpactAt = now;
    } else {
      if (now - this.lastGroundExplosionAt < 0.055) return;
      this.lastGroundExplosionAt = now;
    }

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE) return;

    const activeExplosions = this.getActiveExplosionVoiceCount(now);
    const dropSecondary = shouldDropSecondaryExplosionLayer(activeExplosions);

    if (surface === 'water') {
      this.schedulePooledEvent({
        pool: 'explosion_water',
        bus: 'explosion',
        pos,
        velocity,
        baseGain: 0.9 * impactScale,
        priority: isDebrisImpact ? 2 : 5,
        isGroundLevel: true,
        reverbScale: isDebrisImpact ? 0.5 : 0.82,
        allowDoppler: false,
        pitchVariance: 0.024,
        fadeInSec: 0.005,
        triggeredAt: now,
      });

      if (!isDebrisImpact && !dropSecondary) {
        this.schedulePooledEvent({
          pool: 'explosion_sub',
          bus: 'explosion',
          pos,
          velocity,
          baseGain: 0.4 * impactScale,
          priority: 2,
          isGroundLevel: true,
          reverbScale: 0.58,
          allowDoppler: false,
          pitchVariance: 0.02,
          fadeInSec: 0.01,
          extraDelay: 0.022 + Math.random() * 0.018,
          triggeredAt: now,
        });
      }
      return;
    }

    this.schedulePooledEvent({
      pool: 'explosion_ground',
      bus: 'explosion',
      pos,
      velocity,
      baseGain: 0.92 * impactScale,
      priority: isDebrisImpact ? 2 : 5,
      isGroundLevel: true,
      reverbScale: isDebrisImpact ? 0.54 : 0.86,
      allowDoppler: false,
      pitchVariance: 0.022,
      fadeInSec: 0.005,
      cutoffOverrideHz: isDebrisImpact ? 2600 : undefined,
      triggeredAt: now,
    });

    // Deep seismic pressure chest thump (warhead impacts only, omitted during intense salvo bursts)
    if (!isDebrisImpact && !dropSecondary) {
      this.schedulePooledEvent({
        pool: 'explosion_sub',
        bus: 'explosion',
        pos,
        velocity,
        baseGain: 0.44 * impactScale,
        priority: 2,
        isGroundLevel: true,
        reverbScale: 0.58,
        allowDoppler: false,
        pitchVariance: 0.02,
        fadeInSec: 0.01,
        extraDelay: 0.022 + Math.random() * 0.02,
        triggeredAt: now,
      });
    }

    // Natural rubble/debris scatter tail audible near/mid terrain impacts when bus headroom permits
    if (dist < 3800 && !dropSecondary) {
      this.schedulePooledEvent({
        pool: 'explosion_debris',
        bus: 'explosion',
        pos,
        velocity,
        baseGain: 0.5 * impactScale * (1 - (dist / 3800) * 0.5),
        priority: 1,
        isGroundLevel: true,
        reverbScale: isDebrisImpact ? 0.45 : 0.64,
        allowDoppler: false,
        pitchVariance: 0.03,
        fadeInSec: 0.012,
        extraDelay: (isDebrisImpact ? 0.05 : 0.14) + Math.random() * 0.08,
        triggeredAt: now,
      });
    }
  }

  /**
   * Procedural M61A1 20mm Phalanx/Centurion C-RAM rotary cannon burst:
   * 42-60 Hz modulated acoustic pulse train modulating filtered gun-crack noise + 150 Hz rotary drive buzz,
   * attenuated by distance & air absorption with outdoor echo tails.
   */
  public playCramBurst(
    target: Vec3Like | number,
    durationSec = 0.6,
    batteryId = 'cram'
  ): void {
    if (this.muted || !this.ctx || !this.mechBus || !this.openConvolver) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const prevEnd = this.cramBurstEndAt.get(batteryId) ?? 0;
    if (now < prevEnd - 0.04) return;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.72) return;

    const dur = Math.max(0.28, Math.min(1.15, durationSec));
    const delay = computeSpeedOfSoundDelay(dist);
    const startAt = now + delay;
    this.cramBurstEndAt.set(batteryId, now + dur);
    if (this.cramBurstEndAt.size > 32) {
      for (const [k, endT] of this.cramBurstEndAt.entries()) {
        if (now > endT + 4) this.cramBurstEndAt.delete(k);
      }
    }

    const distEnv = computeDistanceEnvelope(dist);
    const airCutoff = Math.min(9500, Math.max(850, computeAirAbsorptionCutoffHz(dist) * 1.15));

    if (!this.airflowNoiseBuffer) {
      this.airflowNoiseBuffer = this.buildSeamlessAeroNoiseBuffer(ctx, 9.0);
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.airflowNoiseBuffer;
    noiseSrc.loop = true;
    noiseSrc.playbackRate.setValueAtTime(1.45 + Math.random() * 0.18, startAt);

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(Math.min(airCutoff, 1650 + Math.random() * 280), startAt);
    crackFilter.Q.setValueAtTime(0.85, startAt);

    // Rotary barrel & mechanical shell-breech buzz
    const rotaryOsc = ctx.createOscillator();
    rotaryOsc.type = 'sawtooth';
    rotaryOsc.frequency.setValueAtTime(148 + Math.random() * 14, startAt);

    const rotaryFilter = ctx.createBiquadFilter();
    rotaryFilter.type = 'lowpass';
    rotaryFilter.frequency.setValueAtTime(Math.min(airCutoff, 680), startAt);

    const rotaryGain = ctx.createGain();
    rotaryGain.gain.setValueAtTime(0.16, startAt);

    // Rapid ~46 Hz cannon pulse modulation
    const gateOsc = ctx.createOscillator();
    gateOsc.type = 'square';
    gateOsc.frequency.setValueAtTime(44 + Math.random() * 6, startAt);
    const gateDepth = ctx.createGain();
    gateDepth.gain.setValueAtTime(0.36, startAt);

    const burstGain = ctx.createGain();
    const peakGain = Math.max(0.001, 0.42 * distEnv);
    burstGain.gain.setValueAtTime(0.0001, startAt);
    burstGain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.025);
    burstGain.gain.setValueAtTime(peakGain, startAt + dur - 0.04);
    burstGain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur + 0.02);

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = 1;
    panner.maxDistance = 1_000_000;
    panner.rolloffFactor = 0;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(pos.x, startAt);
      panner.positionY.setValueAtTime(pos.y, startAt);
      panner.positionZ.setValueAtTime(pos.z, startAt);
    }

    const drySend = ctx.createGain();
    drySend.gain.setValueAtTime(0.84, startAt);
    const revSend = ctx.createGain();
    revSend.gain.setValueAtTime(Math.min(0.45, 0.14 + dist / 4500), startAt);

    noiseSrc.connect(crackFilter);
    crackFilter.connect(burstGain);
    rotaryOsc.connect(rotaryFilter);
    rotaryFilter.connect(rotaryGain);
    rotaryGain.connect(burstGain);
    gateOsc.connect(gateDepth);
    gateDepth.connect(burstGain.gain);

    burstGain.connect(panner);
    panner.connect(drySend);
    drySend.connect(this.mechBus);
    panner.connect(revSend);
    revSend.connect(this.openConvolver);

    const stopAt = startAt + dur + 0.03;
    noiseSrc.start(startAt, (Math.random() * 6.5) % 8.0);
    rotaryOsc.start(startAt);
    gateOsc.start(startAt);
    noiseSrc.stop(stopAt);
    rotaryOsc.stop(stopAt);
    gateOsc.stop(stopAt);

    noiseSrc.onended = () => {
      try {
        noiseSrc.disconnect();
        crackFilter.disconnect();
        rotaryOsc.disconnect();
        rotaryFilter.disconnect();
        rotaryGain.disconnect();
        gateOsc.disconnect();
        gateDepth.disconnect();
        burstGain.disconnect();
        panner.disconnect();
        drySend.disconnect();
        revSend.disconnect();
      } catch {
        // Ignore disconnected cleanup
      }
    };
  }

  /**
   * Subtle high-altitude M940 20mm self-destruct tracer crackle.
   */
  public playCramAirburst(target: Vec3Like | number): void {
    if (this.muted || !this.ctx || !this.explosionBus) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCramAirburstAt < 0.08) return;
    this.lastCramAirburstAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE * 0.65) return;

    this.schedulePooledEvent({
      pool: 'explosion_air',
      bus: 'explosion',
      pos,
      baseGain: 0.24,
      priority: 1,
      isGroundLevel: false,
      reverbScale: 0.35,
      allowDoppler: false,
      pitchVariance: 0.08,
      fadeInSec: 0.002,
      cutoffOverrideHz: 3200,
      triggeredAt: now,
    });
  }

  /**
   * Distinct Katyusha BM-21 / 122mm tube rocket launch:
   * crisp tubular ignition crack + rapid solid-rocket rail whoosh with subtle per-tube pitch jitter.
   */
  public playKatyushaLaunch(
    target: Vec3Like | number,
    velocity?: Vec3Like,
    tubeIndex = 0,
    trackId?: string
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastKatyushaAt < 0.045) return;
    this.lastKatyushaAt = now;

    const pos = this.resolvePosition(target);
    const dist = distance3D(this.listenerPos, pos);
    if (dist >= MAX_AUDIBLE_DISTANCE) return;

    const tubePitchBias = 0.03 + ((tubeIndex % 5) - 2) * 0.015;

    // Layer 1: Crisp 122mm tube blast-off crack
    this.schedulePooledEvent({
      pool: 'stage_sep_ignite',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.78,
      priority: 3,
      isGroundLevel: true,
      reverbScale: 0.62,
      allowDoppler: false,
      pitchVariance: 0.045 + Math.abs(tubePitchBias) * 0.2,
      fadeInSec: 0.003,
      cutoffOverrideHz: 5200,
      triggeredAt: now,
    });

    // Layer 2: Snappy solid-propellant rail whoosh (shorter & sharper than heavy ballistic TEL)
    this.schedulePooledEvent({
      pool: 'air_whoosh',
      bus: 'launch',
      pos,
      velocity,
      trackId,
      baseGain: 0.82,
      priority: 3,
      isGroundLevel: true,
      reverbScale: 0.48,
      allowDoppler: false,
      pitchVariance: 0.055,
      fadeInSec: 0.012,
      cutoffOverrideHz: 4400,
      extraDelay: 0.018 + (tubeIndex % 3) * 0.006,
      triggeredAt: now,
    });
  }

  /**
   * Soft, crisp ~28ms tactile sine click for buttons and sliders (respects muted & uiSoundsEnabled).
   */
  public playUiPing(freq = 560): void {
    if (this.muted || !this.audioSettings.uiSoundsEnabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - this.lastUiClickAt < 0.032) return;
    this.lastUiClickAt = now;

    const osc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    const baseFreq = Math.max(240, Math.min(1200, freq));

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(160, baseFreq * 0.78), now + 0.028);

    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.exponentialRampToValueAtTime(0.042, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    osc.connect(clickGain);
    clickGain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.034);
    osc.onended = () => {
      try {
        osc.disconnect();
        clickGain.disconnect();
      } catch {
        // Ignore already-disconnected cleanup
      }
    };
  }

  private resolvePosition(target: Vec3Like | number): Vec3Like {
    if (typeof target === 'number') {
      return {
        x: this.listenerPos.x,
        y: this.listenerPos.y,
        z: this.listenerPos.z - Math.max(0, target),
      };
    }
    return target;
  }

  private schedulePooledEvent(opts: {
    pool: SoundPoolKey;
    bus: AudioMixBus;
    pos: Vec3Like;
    velocity?: Vec3Like;
    trackId?: string;
    baseGain: number;
    priority: number;
    isGroundLevel: boolean;
    reverbScale: number;
    allowDoppler: boolean;
    pitchVariance: number;
    fadeInSec: number;
    cutoffOverrideHz?: number;
    extraDelay?: number;
    triggeredAt: number;
  }): void {
    if (!this.ctx) return;
    const poolBuffers = this.pools[opts.pool];
    if (poolBuffers.length === 0) {
      if (this.preloadPromise) {
        void this.preloadPromise.then(() => {
          if (!this.ctx || this.muted || this.pools[opts.pool].length === 0) return;
          this.dispatchBufferVoice(opts);
        });
      }
      return;
    }
    this.dispatchBufferVoice(opts);
  }

  private dispatchBufferVoice(opts: {
    pool: SoundPoolKey;
    bus: AudioMixBus;
    pos: Vec3Like;
    velocity?: Vec3Like;
    trackId?: string;
    baseGain: number;
    priority: number;
    isGroundLevel: boolean;
    reverbScale: number;
    allowDoppler: boolean;
    pitchVariance: number;
    fadeInSec: number;
    cutoffOverrideHz?: number;
    extraDelay?: number;
    triggeredAt: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.openConvolver || !this.ridgeConvolver || this.muted) return;

    const targetBus =
      opts.bus === 'launch'
        ? this.launchBus
        : opts.bus === 'explosion'
          ? this.explosionBus
          : opts.bus === 'mech'
            ? this.mechBus
            : this.airBus;
    if (!targetBus) return;

    const poolBuffers = this.pools[opts.pool];
    if (poolBuffers.length === 0) return;

    const now = ctx.currentTime;
    const dist = distance3D(this.listenerPos, opts.pos);
    const distEnvelope = computeDistanceEnvelope(dist);
    if (distEnvelope <= 0.008) return;

    const activeExplosionCount = opts.bus === 'explosion' ? this.getActiveExplosionVoiceCount(now) : 0;
    if (opts.bus === 'explosion' && activeExplosionCount >= 6 && opts.priority <= 2) {
      return;
    }

    // Speed-of-sound arrival delay ONLY (never alters playback speed for distance)
    const acousticDelay = computeSpeedOfSoundDelay(dist) + (opts.extraDelay ?? 0);
    const elapsedSinceTrigger = Math.max(0, now - opts.triggeredAt);
    const remainingDelay = Math.max(0.002, acousticDelay - elapsedSinceTrigger);
    const startAt = now + remainingDelay;

    const idx = this.picker.pick(opts.pool, poolBuffers.length);
    const buffer = poolBuffers[idx];

    // Keep static launch/explosion playback natural (~1.0); apply physical Doppler strictly to moving air-whoosh flybys
    const doppler = opts.allowDoppler
      ? computeDopplerRate(opts.pos, opts.velocity, this.listenerPos, 0.06)
      : 1.0;
    const microJitter = 1 + (Math.random() * 2 - 1) * opts.pitchVariance;
    const playbackRate = doppler * microJitter;
    const duration = buffer.duration / playbackRate;
    const endAt = startAt + duration + 0.14;

    this.enforcePolyphonyCap(now, opts.priority);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, startAt);

    // Distance atmospheric air absorption filter + warm low-shelf compensation at long distances
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.Q.setValueAtTime(0.55, startAt);
    const distCutoff = computeAirAbsorptionCutoffHz(dist);
    const targetCutoff = opts.cutoffOverrideHz
      ? Math.min(distCutoff, opts.cutoffOverrideHz)
      : distCutoff;
    const variedCutoff = Math.max(680, Math.min(20000, targetCutoff * (0.94 + Math.random() * 0.12)));
    airFilter.frequency.setValueAtTime(variedCutoff, startAt);

    const warmthShelf = ctx.createBiquadFilter();
    warmthShelf.type = 'lowshelf';
    warmthShelf.frequency.setValueAtTime(140, startAt);
    const distWarmthDb = Math.min(2.4, Math.max(0, (dist - 400) / 1400));
    warmthShelf.gain.setValueAtTime(opts.bus === 'air' ? 0 : distWarmthDb, startAt);

    // Zero-click smooth gain envelope (de-clicks onset & guarantees smooth release tail)
    const crowdingScale = opts.bus === 'explosion' ? computeExplosionCrowdingScale(activeExplosionCount) : 1.0;
    const voiceGain = ctx.createGain();
    const effectiveGain = Math.max(0.0005, opts.baseGain * distEnvelope * crowdingScale);
    const fadeIn = Math.min(duration * 0.3, Math.max(0.003, opts.fadeInSec));
    const fadeOutStart = Math.max(startAt + fadeIn + 0.01, startAt + duration - 0.04);
    voiceGain.gain.setValueAtTime(0.0001, startAt);
    voiceGain.gain.exponentialRampToValueAtTime(effectiveGain, startAt + fadeIn);
    voiceGain.gain.setValueAtTime(effectiveGain, fadeOutStart);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration + 0.01);

    // Pure 3D Spatial Panner (uses equalpower for low-priority or dense bursts to prevent audio-thread HRIR spikes)
    const panner = ctx.createPanner();
    panner.panningModel = opts.priority <= 2 || this.activeVoices.length > 10 ? 'equalpower' : 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = 1;
    panner.maxDistance = 1_000_000;
    panner.rolloffFactor = 0;
    panner.positionX.setValueAtTime(opts.pos.x, startAt);
    panner.positionY.setValueAtTime(opts.pos.y, startAt);
    panner.positionZ.setValueAtTime(opts.pos.z, startAt);

    // Terrain ruggedness around event + listener shapes open vs ridge echo & ground bounce
    let eventRugged = this.terrainRuggedness;
    let terrainGroundY = 0;
    if (this.terrainHeightFn) {
      terrainGroundY = this.terrainHeightFn(opts.pos.x, opts.pos.z);
      const srcRugged = sampleTerrainRuggedness(opts.pos.x, opts.pos.z, this.terrainHeightFn);
      eventRugged = Math.max(this.terrainRuggedness * 0.65, srcRugged);
    }
    const envMix = computeEnvironmentReverbMix(
      opts.pos,
      dist,
      eventRugged,
      opts.isGroundLevel
    );

    const drySend = ctx.createGain();
    drySend.gain.setValueAtTime(envMix.dryGain, startAt);

    const openSend = ctx.createGain();
    openSend.gain.setValueAtTime(envMix.openReverbSend * opts.reverbScale, startAt);

    const ridgeSend = ctx.createGain();
    ridgeSend.gain.setValueAtTime(envMix.ridgeReverbSend * opts.reverbScale, startAt);

    // Subtle early ground-reflection slap for low-altitude launches & surface blasts
    const reflection = computeEarlyReflection(opts.pos, terrainGroundY, dist, eventRugged);
    let reflDelay: DelayNode | null = null;
    let reflGain: GainNode | null = null;
    if (reflection.gain > 0.02 && opts.reverbScale > 0.3) {
      reflDelay = ctx.createDelay(0.15);
      reflDelay.delayTime.setValueAtTime(reflection.delaySec, startAt);
      reflGain = ctx.createGain();
      reflGain.gain.setValueAtTime(reflection.gain * opts.reverbScale, startAt);
      panner.connect(reflDelay);
      reflDelay.connect(reflGain);
      reflGain.connect(targetBus);
    }

    src.connect(airFilter);
    airFilter.connect(warmthShelf);
    warmthShelf.connect(voiceGain);
    voiceGain.connect(panner);

    panner.connect(drySend);
    drySend.connect(targetBus);

    if (opts.reverbScale > 0.05) {
      panner.connect(openSend);
      openSend.connect(this.openConvolver);

      panner.connect(ridgeSend);
      ridgeSend.connect(this.ridgeConvolver);
    }

    const voiceId = this.nextVoiceId++;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      this.activeVoices = this.activeVoices.filter((v) => v.id !== voiceId);
      try {
        src.disconnect();
        airFilter.disconnect();
        warmthShelf.disconnect();
        voiceGain.disconnect();
        panner.disconnect();
        drySend.disconnect();
        openSend.disconnect();
        ridgeSend.disconnect();
        reflDelay?.disconnect();
        reflGain?.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };

    const stopVoice = (immediate = false) => {
      if (cleaned) return;
      try {
        const t = ctx.currentTime;
        if (immediate) {
          voiceGain.gain.cancelScheduledValues(t);
          voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), t);
          voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
          src.stop(t + 0.03);
        } else {
          src.stop();
        }
      } catch {
        cleanup();
      }
    };

    src.onended = cleanup;

    this.activeVoices.push({
      id: voiceId,
      bus: opts.bus,
      trackId: opts.trackId,
      panner,
      startTime: startAt,
      endTime: endAt,
      priority: opts.priority,
      stop: stopVoice,
    });

    src.start(startAt);
  }

  private getActiveExplosionVoiceCount(now: number): number {
    let count = 0;
    for (let i = 0; i < this.activeVoices.length; i++) {
      const v = this.activeVoices[i];
      if (v.bus === 'explosion' && v.endTime > now) {
        count += 1;
      }
    }
    return count;
  }

  private buildWarmSaturatorCurve(): Float32Array<ArrayBuffer> {
    const samples = 2048;
    const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
    const curve = new Float32Array(buffer);
    const drive = 1.15;
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  private enforcePolyphonyCap(now: number, incomingPriority: number): void {
    this.activeVoices = this.activeVoices.filter((v) => v.endTime > now);
    while (this.activeVoices.length >= MAX_CONCURRENT_VOICES) {
      let victimIdx = 0;
      for (let i = 1; i < this.activeVoices.length; i++) {
        const cur = this.activeVoices[i];
        const best = this.activeVoices[victimIdx];
        if (
          cur.priority < best.priority ||
          (cur.priority === best.priority && cur.startTime < best.startTime)
        ) {
          victimIdx = i;
        }
      }
      const victim = this.activeVoices[victimIdx];
      if (!victim) break;
      if (victim.priority > incomingPriority + 1 && this.activeVoices.length < MAX_CONCURRENT_VOICES + 2) {
        break;
      }
      this.activeVoices.splice(victimIdx, 1);
      victim.stop(true);
    }
  }

  /**
   * Builds a clean, crackle-free stereo outdoor air-scattering Impulse Response using smooth
   * Hann-windowed diffusion clusters and DC-removed filtered pink noise.
   */
  private buildOpenAirImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buffer = ctx.createBuffer(2, len, rate);

    const earlyClusters = [
      { ms: 26, ampL: 0.22, ampR: 0.11, widthMs: 9 },
      { ms: 48, ampL: 0.1, ampR: 0.19, widthMs: 11 },
      { ms: 79, ampL: 0.13, ampR: 0.11, widthMs: 14 },
      { ms: 118, ampL: 0.08, ampR: 0.09, widthMs: 16 },
    ];

    let maxEnergy = 0;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = ch === 0 ? 1337 : 7919;

      for (const c of earlyClusters) {
        const center = Math.floor((c.ms / 1000) * rate);
        const halfW = Math.floor(((c.widthMs / 1000) * rate) * 0.5);
        const amp = ch === 0 ? c.ampL : c.ampR;
        for (let k = -halfW; k <= halfW; k++) {
          const idx = center + k;
          if (idx < 0 || idx >= len) continue;
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const white = (seed / 0xffffffff) * 2 - 1;
          const win = 0.5 * (1 + Math.cos((Math.PI * k) / halfW));
          data[idx] += white * win * amp * 0.16;
        }
      }

      // Smooth filtered outdoor diffuse scatter tail
      let pink = 0;
      let lp = 0;
      for (let i = Math.floor(0.018 * rate); i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        pink = 0.85 * pink + 0.15 * white;
        const t = i / len;
        const env = Math.pow(1 - t, 3.0) * 0.16;
        const lpCoeff = Math.max(0.05, 0.26 * (1 - t * 0.78));
        lp = lp + lpCoeff * (pink - lp);
        data[i] += lp * env;
      }

      let energy = 0;
      for (let i = 0; i < len; i++) {
        energy += data[i] * data[i];
      }
      maxEnergy = Math.max(maxEnergy, energy);
    }

    // Explicit deterministic normalization prevents unpredictable Convolver loudness spikes
    const norm = maxEnergy > 1e-8 ? 0.42 / Math.sqrt(maxEnergy) : 1;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] *= norm;
      }
    }
    return buffer;
  }

  /**
   * Builds a stereo mountain/ridge outdoor reflection Impulse Response with smooth rolling valley echoes.
   */
  private buildMountainRidgeImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buffer = ctx.createBuffer(2, len, rate);

    const ridgeEchoes = [
      { ms: 122, ampL: 0.28, ampR: 0.11, widthMs: 18 },
      { ms: 184, ampL: 0.09, ampR: 0.26, widthMs: 22 },
      { ms: 276, ampL: 0.2, ampR: 0.15, widthMs: 28 },
      { ms: 392, ampL: 0.12, ampR: 0.18, widthMs: 34 },
      { ms: 530, ampL: 0.11, ampR: 0.09, widthMs: 40 },
    ];

    let maxEnergy = 0;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = ch === 0 ? 4242 : 9191;

      for (const echo of ridgeEchoes) {
        const center = Math.floor((echo.ms / 1000) * rate);
        const halfW = Math.floor(((echo.widthMs / 1000) * rate) * 0.5);
        const amp = ch === 0 ? echo.ampL : echo.ampR;
        let lpEcho = 0;
        for (let k = -halfW; k <= halfW; k++) {
          const idx = center + k;
          if (idx < 0 || idx >= len) continue;
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const white = (seed / 0xffffffff) * 2 - 1;
          lpEcho = 0.72 * lpEcho + 0.28 * white;
          const window = 0.5 * (1 + Math.cos((Math.PI * k) / halfW));
          data[idx] += lpEcho * window * amp * 0.18;
        }
      }

      // Warm rolling valley tail
      let pink = 0;
      let lp = 0;
      for (let i = Math.floor(0.08 * rate); i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        pink = 0.86 * pink + 0.14 * white;
        const t = i / len;
        const env = Math.pow(1 - t, 2.5) * 0.18;
        const lpCoeff = Math.max(0.04, 0.2 * (1 - t * 0.85));
        lp = lp + lpCoeff * (pink - lp);
        data[i] += lp * env;
      }

      let energy = 0;
      for (let i = 0; i < len; i++) {
        energy += data[i] * data[i];
      }
      maxEnergy = Math.max(maxEnergy, energy);
    }

    const norm = maxEnergy > 1e-8 ? 0.45 / Math.sqrt(maxEnergy) : 1;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] *= norm;
      }
    }
    return buffer;
  }

  /**
   * Synthesizes a long, seamlessly wrapping stereo pink/brown aerodynamic noise bed
   * (overlap-crossfaded wrap boundary guarantees zero loop clicks or rhythmic repetition).
   */
  private buildSeamlessAeroNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buffer = ctx.createBuffer(2, len, rate);
    const fadeSamples = Math.floor(rate * 0.45);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const raw = new Float32Array(len + fadeSamples);
      let seed = ch === 0 ? 0x243f6a88 : 0x85a308d3;
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let brown = 0;

      for (let i = 0; i < raw.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        // Paul Kellet pink-noise approximation blended with warm sub-brown air pressure
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;
        brown = 0.985 * brown + white * 0.032;
        raw[i] = pink * 0.72 + brown * 0.55;
      }

      for (let i = 0; i < len; i++) {
        data[i] = raw[i];
      }
      // Equal-power crossfade overlap at loop seam for 100% seamless continuous loop
      for (let i = 0; i < fadeSamples; i++) {
        const u = i / fadeSamples;
        const fadeIn = Math.sin(u * Math.PI * 0.5);
        const fadeOut = Math.cos(u * Math.PI * 0.5);
        data[i] = raw[i] * fadeIn + raw[len + i] * fadeOut;
      }
    }

    return buffer;
  }
}

export const soundEngine = new SoundEngine();
