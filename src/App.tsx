import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Save,
  Check,
  SlidersHorizontal,
  FolderOpen,
  Minus,
  Plus,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  AirDefenseEngine,
  type InteractionTool,
  type SimulationStats,
} from './scene/AirDefenseEngine';
import { TitleScreen } from './components/TitleScreen';
import { HudOverlay } from './components/HudOverlay';
import { LoadingOverlay } from './components/LoadingOverlay';
import { SavedScenariosModal } from './components/SavedScenariosModal';
import { soundEngine } from './audio/soundEngine';
import type { AudioSettings } from './audio/audioSettings';
import type { BatteryKind, LauncherKind } from './sim/physics';
import type { LoadingProgressState } from './sim/loadingProgress';
import {
  DEFAULT_SCENARIO_CONFIG,
  deleteScenarioSlotById,
  listSavedScenarioSlots,
  loadGraphicsQualityFromStorage,
  loadMeBordersToggleFromStorage,
  loadScenarioSlotById,
  saveGraphicsQualityToStorage,
  saveMeBordersToggleToStorage,
  saveNewScenarioSlot,
  type GraphicsQuality,
  type SavedScenarioSlot,
  type ScenarioConfig,
} from './sim/scenarioStorage';
import { ME_DEFENDED_ZONES, type ProjectedCountryLabel } from './sim/middleEast';
import {
  MAX_UI_SCALE,
  MIN_UI_SCALE,
  TRANSLATIONS,
  UI_SCALE_STEP,
  applyLanguageToDocument,
  applyUiScaleToDocument,
  clampUiScale,
  loadLanguageFromStorage,
  loadUiScaleFromStorage,
  saveLanguageToStorage,
  saveUiScaleToStorage,
  type AppLanguage,
} from './sim/i18n';

type GameState = 'title' | 'loading' | 'playing' | 'paused';

const INITIAL_STATS: SimulationStats = {
  batteriesCount: 3,
  ironDomeCount: 2,
  s400Count: 1,
  cramCount: 0,
  s400ActiveCount: 0,
  launchersCount: 3,
  ballisticTelCount: 3,
  katyushaCount: 0,
  readyLaunchersCount: 3,
  selectedLaunchersCount: 0,
  selectedReadyCount: 0,
  minSelectedCooldown: 0,
  multiSelectMode: false,
  salvoStaggerSeconds: 0.5,
  cameraFocusMode: 'none',
  missilesLaunched: 0,
  interceptsCount: 0,
  impactsCount: 0,
  activeThreats: 0,
  activeInterceptors: 0,
  totalAmmo: 44,
  maxAmmo: 44,
  timeOfDay: 'dynamic',
  battlefieldPreset: 'standard',
  graphicsQuality: 'high',
  mapId: 'middle_east',
  scenarioId: 'sandbox',
  showCountryBorders: false,
  meTerrainLoading: false,
  atmosphereLayerId: 'troposphere',
  atmosphereLayerNameAr: 'التروبوسفير',
  atmosphereLayerNameEn: 'Troposphere',
  displayAltitudeKm: 10.6,
  daylightFactor: 0.8,
  coveredZonesCount: ME_DEFENDED_ZONES.length,
  totalZonesCount: ME_DEFENDED_ZONES.length,
  cityIntegrityPct: 100,
  destroyedBatteriesCount: 0,
  damagedBatteriesCount: 0,
  threatenedZoneNameAr: null,
  threatenedZoneNameEn: null,
  defenseRingsVisible: true,
  selectedBattery: null,
  selectedLauncherDetail: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AirDefenseEngine | null>(null);

  const initialAutoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [language, setLanguage] = useState<AppLanguage>(() => loadLanguageFromStorage());
  const [uiScale, setUiScale] = useState<number>(() => loadUiScaleFromStorage());

  const [gameState, setGameState] = useState<GameState>(
    initialAutoStart ? 'loading' : 'title'
  );
  const loadRunIdRef = useRef(0);
  const [loadingState, setLoadingState] = useState<LoadingProgressState | null>(() =>
    initialAutoStart
      ? {
          phase: 'preparing_theater',
          progress: 5,
          mapId: DEFAULT_SCENARIO_CONFIG.mapId ?? 'middle_east',
          scenarioId: DEFAULT_SCENARIO_CONFIG.scenarioId ?? 'sandbox',
        }
      : null
  );
  const [scenarioConfig, setScenarioConfig] = useState<ScenarioConfig>(() => ({
    ...DEFAULT_SCENARIO_CONFIG,
    graphicsQuality: loadGraphicsQualityFromStorage(),
    showCountryBorders: loadMeBordersToggleFromStorage(),
  }));
  const [savedSlots, setSavedSlots] = useState<SavedScenarioSlot[]>(() =>
    listSavedScenarioSlots()
  );
  const [savesModalOpen, setSavesModalOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);

  const [stats, setStats] = useState<SimulationStats>(() => ({
    ...INITIAL_STATS,
    graphicsQuality: loadGraphicsQualityFromStorage(),
    showCountryBorders: loadMeBordersToggleFromStorage(),
  }));
  const [countryLabels, setCountryLabels] = useState<ProjectedCountryLabel[]>([]);
  const [tool, setTool] = useState<InteractionTool>('target');
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    soundEngine.getAudioSettings()
  );
  const [muted, setMuted] = useState<boolean>(() => soundEngine.getAudioSettings().muted);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);

  const t = TRANSLATIONS[language];

  useEffect(() => {
    applyLanguageToDocument(language);
    saveLanguageToStorage(language);
    engineRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    const normalized = clampUiScale(uiScale);
    applyUiScaleToDocument(normalized);
    saveUiScaleToStorage(normalized);
  }, [uiScale]);

  useEffect(() => {
    document.body.dataset.state = gameState;
    if (engineRef.current) {
      engineRef.current.setGameMode(gameState === 'loading' ? 'playing' : gameState);
      engineRef.current.setSimPaused(
        gameState === 'paused' || gameState === 'loading' || savesModalOpen
      );
    }
  }, [gameState, savesModalOpen]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initialCfg: ScenarioConfig = {
      ...DEFAULT_SCENARIO_CONFIG,
      graphicsQuality: loadGraphicsQualityFromStorage(),
      showCountryBorders: loadMeBordersToggleFromStorage(),
    };
    const engine = new AirDefenseEngine(
      el,
      initialAutoStart ? 'playing' : 'title',
      (nextStats) => {
        setStats(nextStats);
      },
      (labels) => {
        setCountryLabels(labels);
      }
    );
    engineRef.current = engine;
    engine.setLanguage(loadLanguageFromStorage());
    engine.applyScenarioConfig(initialCfg, false);

    if (initialAutoStart) {
      const runId = ++loadRunIdRef.current;
      engine.setSimPaused(true);
      void engine
        .prepareTheaterForPlay((nextLoading) => {
          if (loadRunIdRef.current === runId) {
            setLoadingState(nextLoading);
          }
        })
        .then(() => {
          if (loadRunIdRef.current !== runId) return;
          setLoadingState(null);
          setGameState('playing');
          engine.setSimPaused(false);
        });
    }

    return () => {
      loadRunIdRef.current += 1;
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialAutoStart]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleChangeLanguage = useCallback((nextLang: AppLanguage) => {
    soundEngine.unlock();
    setLanguage(nextLang);
    soundEngine.playUiPing(600);
  }, []);

  const handleChangeUiScale = useCallback((nextScale: number) => {
    const clamped = clampUiScale(nextScale);
    setUiScale(clamped);
  }, []);

  const handleChangeAudioSettings = useCallback((patch: Partial<AudioSettings>) => {
    soundEngine.unlock();
    const updated = soundEngine.applyAudioSettings(patch, true);
    setAudioSettings(updated);
    setMuted(updated.muted);
    soundEngine.playUiPing(560);
  }, []);

  const handleChangeConfig = useCallback((patch: Partial<ScenarioConfig>) => {
    soundEngine.unlock();
    if (patch.graphicsQuality) {
      saveGraphicsQualityToStorage(patch.graphicsQuality);
    }
    if (patch.showCountryBorders !== undefined) {
      saveMeBordersToggleToStorage(patch.showCountryBorders);
    }
    setScenarioConfig((prev) => {
      const next = { ...prev, ...patch };
      if (next.mapId === 'coastal_island' && patch.scenarioId === undefined) {
        next.scenarioId = 'sandbox';
      }
      const engine = engineRef.current;
      if (engine) {
        const mapChanged = (next.mapId ?? 'middle_east') !== (prev.mapId ?? 'middle_east');
        const presetChanged = next.battlefieldPreset !== prev.battlefieldPreset;
        const scenarioChanged = (next.scenarioId ?? 'sandbox') !== (prev.scenarioId ?? 'sandbox');
        engine.applyScenarioConfig(next, mapChanged || presetChanged || scenarioChanged);
      }
      return next;
    });
    soundEngine.playUiPing(560);
  }, []);

  const handleChangeGraphicsQualityLive = useCallback((quality: GraphicsQuality) => {
    soundEngine.unlock();
    saveGraphicsQualityToStorage(quality);
    setScenarioConfig((prev) => ({ ...prev, graphicsQuality: quality }));
    engineRef.current?.setGraphicsQuality(quality);
    soundEngine.playUiPing(560);
  }, []);

  const runTheaterLoadingGate = useCallback(async (cfg: ScenarioConfig) => {
    const engine = engineRef.current;
    if (!engine) {
      setLoadingState(null);
      setGameState('playing');
      return;
    }
    const runId = ++loadRunIdRef.current;
    setLoadingState({
      phase: 'preparing_theater',
      progress: 5,
      mapId: cfg.mapId ?? 'middle_east',
      scenarioId: cfg.scenarioId ?? 'sandbox',
    });
    setGameState('loading');
    engine.setGameMode('playing');
    engine.setSimPaused(true);

    await engine.prepareTheaterForPlay((nextLoading) => {
      if (loadRunIdRef.current === runId) {
        setLoadingState(nextLoading);
      }
    });

    if (loadRunIdRef.current !== runId) return;
    setLoadingState(null);
    setGameState('playing');
    engine.setSimPaused(false);
  }, []);

  const handleStartNewGame = useCallback(() => {
    soundEngine.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSavesModalOpen(false);
    engineRef.current?.applyScenarioConfig(scenarioConfig, true);
    soundEngine.playUiPing(620);
    void runTheaterLoadingGate(scenarioConfig);
  }, [scenarioConfig, runTheaterLoadingGate]);

  const handleContinueSaved = useCallback(() => {
    const latest = savedSlots[0];
    if (!latest) return;
    soundEngine.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSavesModalOpen(false);
    setScenarioConfig(latest.data.config);
    engineRef.current?.loadScenarioSnapshot(latest.data);
    soundEngine.playUiPing(660);
    void runTheaterLoadingGate(latest.data.config);
  }, [savedSlots, runTheaterLoadingGate]);

  const handleSaveNewSlot = useCallback(
    (customName?: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      soundEngine.unlock();
      const snapshot = engine.exportScenarioSnapshot();
      const res = saveNewScenarioSlot(
        snapshot,
        customName,
        typeof window !== 'undefined' ? window.localStorage : null,
        language
      );
      if (res.ok) {
        setSavedSlots(listSavedScenarioSlots());
        setSaveFeedback(true);
        soundEngine.playUiPing(720);
        window.setTimeout(() => setSaveFeedback(false), 2000);
      }
    },
    [language]
  );

  const handleLoadSlot = useCallback(
    (slotId: string) => {
      const data = loadScenarioSlotById(slotId);
      if (!data) return;
      soundEngine.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setScenarioConfig(data.config);
      engineRef.current?.loadScenarioSnapshot(data);
      setSavesModalOpen(false);
      soundEngine.playUiPing(660);
      void runTheaterLoadingGate(data.config);
    },
    [runTheaterLoadingGate]
  );

  const handleDeleteSlot = useCallback((slotId: string) => {
    soundEngine.unlock();
    const updated = deleteScenarioSlotById(slotId);
    setSavedSlots(updated);
    soundEngine.playUiPing(420);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.isContentEditable);

      if (savesModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setSavesModalOpen(false);
        }
        return;
      }
      if (isTyping || gameState === 'loading') return;

      if (gameState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartNewGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setSaveFeedback(false);
        setGameState((prev) => (prev === 'playing' ? 'paused' : 'playing'));
      } else if (e.code === 'KeyM' && gameState === 'playing') {
        setMuted((prev) => {
          const next = !prev;
          const updated = soundEngine.applyAudioSettings({ muted: next }, true);
          setAudioSettings(updated);
          return updated.muted;
        });
      } else if (e.code === 'KeyF' && gameState === 'playing') {
        e.preventDefault();
        soundEngine.unlock();
        engineRef.current?.fireSingleMissile();
      } else if (e.code === 'KeyH' && gameState === 'playing') {
        setHudCollapsed((prev) => !prev);
      } else if (e.code === 'Digit1' && gameState === 'playing') {
        setTool('target');
        engineRef.current?.setTool('target');
      } else if (e.code === 'Digit2' && gameState === 'playing') {
        setTool('place_battery');
        engineRef.current?.setTool('place_battery');
      } else if (e.code === 'Digit3' && gameState === 'playing') {
        setTool('place_s400');
        engineRef.current?.setTool('place_s400');
      } else if (e.code === 'Digit4' && gameState === 'playing') {
        setTool('place_cram');
        engineRef.current?.setTool('place_cram');
      } else if (e.code === 'Digit5' && gameState === 'playing') {
        setTool('place_launcher');
        engineRef.current?.setTool('place_launcher');
      } else if (e.code === 'Digit6' && gameState === 'playing') {
        setTool('place_katyusha');
        engineRef.current?.setTool('place_katyusha');
      } else if (e.code === 'Digit7' && gameState === 'playing') {
        setTool('delete');
        engineRef.current?.setTool('delete');
      } else if ((e.code === 'Digit8' || e.code === 'KeyV') && gameState === 'playing') {
        setTool('pan');
        engineRef.current?.setTool('pan');
      } else if ((e.code === 'Delete' || e.code === 'Backspace') && gameState === 'playing') {
        engineRef.current?.deleteSelectedLaunchers();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, savesModalOpen, handleStartNewGame]);

  const handleSelectTool = (nextTool: InteractionTool) => {
    soundEngine.unlock();
    setTool(nextTool);
    engineRef.current?.setTool(nextTool);
    soundEngine.playUiPing(520);
  };

  const handleToggleMultiSelect = () => {
    soundEngine.unlock();
    const next = !stats.multiSelectMode;
    engineRef.current?.setMultiSelectMode(next);
    soundEngine.playUiPing(next ? 640 : 480);
  };

  const handleSelectAll = () => {
    soundEngine.unlock();
    setTool('target');
    engineRef.current?.setTool('target');
    engineRef.current?.selectAllLaunchers();
  };

  const handleDeselectAll = () => {
    soundEngine.unlock();
    engineRef.current?.deselectAllLaunchers();
  };

  const handleSelectLauncherByKind = (kind: LauncherKind) => {
    soundEngine.unlock();
    setTool('target');
    engineRef.current?.setTool('target');
    engineRef.current?.selectLauncherByKind(kind);
  };

  const handleSelectBatteryById = (id: string | null) => {
    soundEngine.unlock();
    engineRef.current?.selectBatteryById(id);
  };

  const handleCycleSelectBatteryByKind = (kind: BatteryKind) => {
    soundEngine.unlock();
    engineRef.current?.cycleSelectBatteryByKind(kind);
  };

  const handleToggleBatteryAutoIntercept = (id: string) => {
    soundEngine.unlock();
    engineRef.current?.toggleBatteryAutoIntercept(id);
  };

  const handleDeleteBatteryById = (id: string) => {
    soundEngine.unlock();
    engineRef.current?.removeBatteryById(id);
  };

  const handleRepairBatteryById = (id: string) => {
    soundEngine.unlock();
    engineRef.current?.repairBatteryById(id);
  };

  const handleRepairAllDamaged = () => {
    soundEngine.unlock();
    engineRef.current?.repairAllDamaged();
  };

  const handleFireOne = () => {
    soundEngine.unlock();
    engineRef.current?.fireSingleMissile();
  };

  const handleFireAll = () => {
    soundEngine.unlock();
    engineRef.current?.fireAllLaunchers();
  };

  const handleClearMissiles = () => {
    soundEngine.unlock();
    engineRef.current?.clearActiveMissiles();
    soundEngine.playUiPing(420);
  };

  const handleChangeSalvoStagger = (nextSeconds: number) => {
    soundEngine.unlock();
    engineRef.current?.setSalvoStaggerSeconds(nextSeconds);
    setScenarioConfig((prev) => ({ ...prev, salvoStaggerSeconds: nextSeconds }));
    soundEngine.playUiPing(540);
  };

  const handleCycleTimeOfDay = () => {
    soundEngine.unlock();
    const nextMode = engineRef.current?.cycleTimeOfDayMode();
    if (nextMode) {
      setScenarioConfig((prev) => ({ ...prev, timeOfDay: nextMode }));
    }
    soundEngine.playUiPing(580);
  };

  const handleCycleBallisticCamera = () => {
    soundEngine.unlock();
    engineRef.current?.cycleBallisticCamera();
  };

  const handleCycleDefenseCamera = () => {
    soundEngine.unlock();
    engineRef.current?.cycleDefenseCamera();
  };

  const handleClearCameraFollow = () => {
    soundEngine.unlock();
    engineRef.current?.clearCameraFollowFocus();
  };

  const handleResetCamera = () => {
    soundEngine.unlock();
    engineRef.current?.focusCameraOnCity();
    soundEngine.playUiPing(540);
  };

  const handleTopDownCamera = () => {
    soundEngine.unlock();
    engineRef.current?.setTopDownCameraView();
    soundEngine.playUiPing(560);
  };

  const handleToggleDefenseRings = () => {
    soundEngine.unlock();
    engineRef.current?.setDefenseRingsVisible(!stats.defenseRingsVisible);
  };

  const handleToggleCountryBorders = () => {
    soundEngine.unlock();
    const next = !stats.showCountryBorders;
    saveMeBordersToggleToStorage(next);
    setScenarioConfig((prev) => ({ ...prev, showCountryBorders: next }));
    engineRef.current?.setShowCountryBorders(next);
    soundEngine.playUiPing(next ? 620 : 480);
  };

  const handleToggleMute = () => {
    soundEngine.unlock();
    const next = !muted;
    const updated = soundEngine.applyAudioSettings({ muted: next }, true);
    setAudioSettings(updated);
    setMuted(updated.muted);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleResetAll = () => {
    soundEngine.unlock();
    engineRef.current?.resetBattlefield();
    engineRef.current?.focusCameraOnCity();
    setGameState('playing');
  };

  const openSavedModal = () => {
    soundEngine.unlock();
    setSavedSlots(listSavedScenarioSlots());
    setSavesModalOpen(true);
    soundEngine.playUiPing(560);
  };

  const graphicsOptions: { id: GraphicsQuality; label: string }[] = [
    { id: 'low', label: t.graphics.low },
    { id: 'medium', label: t.graphics.medium },
    { id: 'high', label: t.graphics.high },
    { id: 'ultra', label: t.graphics.ultra },
  ];

  const uiScalePct = Math.round(clampUiScale(uiScale) * 100);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060913]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        data-testid="sim-canvas-container"
        className="w-full h-full"
      />

      {/* Projected Country Names Layer (English default / Arabic secondary; hidden on Title & Loading screens) */}
      {gameState !== 'title' &&
        gameState !== 'loading' &&
        stats.mapId === 'middle_east' &&
        stats.showCountryBorders &&
        countryLabels.length > 0 && (
          <div
            aria-hidden="true"
            data-testid="me-country-labels-layer"
            className="fixed inset-0 z-[6] pointer-events-none overflow-hidden select-none"
          >
            {countryLabels.map((lbl) => (
              <span
                key={lbl.iso}
                data-testid={`country-label-${lbl.iso}`}
                className={`absolute whitespace-nowrap leading-none ${
                  lbl.tier === 1
                    ? 'text-amber-100/95 font-bold tracking-wide'
                    : lbl.tier === 2
                      ? 'text-slate-100/90 font-semibold'
                      : 'text-slate-200/85 font-medium'
                }`}
                style={{
                  left: `${lbl.x}px`,
                  top: `${lbl.y}px`,
                  fontSize: `${lbl.fontSizePx}px`,
                  transform: 'translate(-50%, -50%)',
                  textShadow:
                    '0 1px 6px rgba(2, 6, 18, 0.95), 0 0 2px rgba(2, 6, 18, 0.95)',
                }}
              >
                {language === 'en' ? lbl.nameEn || lbl.nameAr : lbl.nameAr}
              </span>
            ))}
          </div>
        )}

      {gameState === 'title' && (
        <TitleScreen
          config={scenarioConfig}
          lang={language}
          uiScale={uiScale}
          audioSettings={audioSettings}
          latestSavedSlot={savedSlots[0] ?? null}
          savedSlotsCount={savedSlots.length}
          onChangeConfig={handleChangeConfig}
          onChangeLanguage={handleChangeLanguage}
          onChangeUiScale={handleChangeUiScale}
          onChangeAudioSettings={handleChangeAudioSettings}
          onStartNewGame={handleStartNewGame}
          onContinueSaved={handleContinueSaved}
          onOpenSavedModal={openSavedModal}
        />
      )}

      {gameState === 'loading' && loadingState && (
        <LoadingOverlay loading={loadingState} lang={language} />
      )}

      {gameState === 'playing' &&
        stats.mapId === 'middle_east' &&
        stats.meTerrainLoading && (
          <div
            role="status"
            aria-live="polite"
            data-testid="me-terrain-loading"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none tac-bar px-3.5 py-1.5 rounded-md text-[0.6875rem] sm:text-xs text-slate-100 border border-white/20 flex items-center gap-2"
          >
            <span>{t.hud.loadingTerrain}</span>
          </div>
        )}

      {gameState === 'playing' && (
        <HudOverlay
          stats={stats}
          lang={language}
          tool={tool}
          multiSelect={stats.multiSelectMode}
          muted={muted}
          isFullscreen={isFullscreen}
          hudCollapsed={hudCollapsed}
          onSelectTool={handleSelectTool}
          onToggleMultiSelect={handleToggleMultiSelect}
          onSelectAll={handleSelectAll}
          onDeselectAll={handleDeselectAll}
          onSelectLauncherByKind={handleSelectLauncherByKind}
          onSelectBatteryById={handleSelectBatteryById}
          onCycleSelectBatteryByKind={handleCycleSelectBatteryByKind}
          onToggleBatteryAutoIntercept={handleToggleBatteryAutoIntercept}
          onDeleteBatteryById={handleDeleteBatteryById}
          onRepairBatteryById={handleRepairBatteryById}
          onRepairAllDamaged={handleRepairAllDamaged}
          onFireOne={handleFireOne}
          onFireAll={handleFireAll}
          onClearMissiles={handleClearMissiles}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={handleToggleFullscreen}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onPause={() => {
            setSaveFeedback(false);
            setGameState('paused');
          }}
          onOpenSavedModal={openSavedModal}
          onToggleCollapse={() => setHudCollapsed((p) => !p)}
          onChangeSalvoStagger={handleChangeSalvoStagger}
          onCycleBallisticCamera={handleCycleBallisticCamera}
          onCycleDefenseCamera={handleCycleDefenseCamera}
          onClearCameraFollow={handleClearCameraFollow}
          onResetCamera={handleResetCamera}
          onTopDownCamera={handleTopDownCamera}
          onToggleDefenseRings={handleToggleDefenseRings}
          onToggleCountryBorders={handleToggleCountryBorders}
        />
      )}

      {gameState === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.pause.dialogAria}
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 9, 19, 0.54)' }}
        >
          <div className="relative got-flyout rounded-md w-full max-w-sm max-h-[90vh] overflow-y-auto p-5 text-center animate-menu-reveal">
            <div className="text-[0.625rem] font-mono-num tracking-[0.2em] uppercase text-slate-300/75 mb-1">
              {t.pause.kicker}
            </div>
            <h2 className="font-display text-xl font-bold text-slate-50 mb-3">
              {t.pause.heading}
            </h2>
            <div className="grid grid-cols-3 gap-2 mb-4 text-xs">
              <div className="py-2 rounded bg-white/[0.05] border border-white/12">
                <div className="text-slate-300/75 text-[0.6875rem]">{t.hud.launchStat}</div>
                <div className="font-mono-num text-base font-bold text-slate-50">
                  {stats.missilesLaunched}
                </div>
              </div>
              <div className="py-2 rounded bg-white/[0.05] border border-white/12">
                <div className="text-slate-300/75 text-[0.6875rem]">{t.hud.interceptStat}</div>
                <div className="font-mono-num text-base font-bold text-slate-50">
                  {stats.interceptsCount}
                </div>
              </div>
              <div className="py-2 rounded bg-white/[0.05] border border-white/12">
                <div className="text-slate-300/75 text-[0.6875rem]">{t.hud.citiesStat}</div>
                <div
                  className={`font-mono-num text-base font-bold ${
                    stats.cityIntegrityPct >= 80
                      ? 'text-slate-50'
                      : stats.cityIntegrityPct >= 50
                        ? 'text-amber-200'
                        : 'text-rose-300'
                  }`}
                >
                  {stats.cityIntegrityPct}%
                </div>
              </div>
            </div>

            {/* Language & Menu Size in Pause Menu */}
            <div className="mb-3.5 text-start space-y-2.5">
              <div>
                <div className="text-[0.6875rem] text-slate-300/80 mb-1">{t.common.language}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="pause-lang-en"
                    onClick={() => handleChangeLanguage('en')}
                    className={`h-7 rounded text-xs cursor-pointer transition-colors ${
                      language === 'en'
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] border border-white/12'
                    }`}
                  >
                    {t.common.english}
                  </button>
                  <button
                    type="button"
                    data-testid="pause-lang-ar"
                    onClick={() => handleChangeLanguage('ar')}
                    className={`h-7 rounded text-xs cursor-pointer transition-colors ${
                      language === 'ar'
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] border border-white/12'
                    }`}
                  >
                    {t.common.arabic}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1">
                  <span>{t.common.menuSize}</span>
                  <button
                    type="button"
                    onClick={() => handleChangeUiScale(1.0)}
                    title={t.common.resetMenuSize}
                    className="font-mono-num text-slate-100 hover:text-white px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    {uiScalePct}%
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="pause-ui-scale-dec"
                    disabled={clampUiScale(uiScale) <= MIN_UI_SCALE}
                    onClick={() => handleChangeUiScale(clampUiScale(uiScale - UI_SCALE_STEP))}
                    aria-label={t.common.decreaseMenuSize}
                    className="w-7 h-7 rounded flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-slate-200 disabled:opacity-35 cursor-pointer shrink-0"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    data-testid="pause-ui-scale"
                    min={MIN_UI_SCALE}
                    max={MAX_UI_SCALE}
                    step={UI_SCALE_STEP}
                    value={clampUiScale(uiScale)}
                    onChange={(e) => handleChangeUiScale(Number(e.target.value))}
                    aria-label={t.common.menuSize}
                    className="flex-1 accent-slate-100 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                  />
                  <button
                    type="button"
                    data-testid="pause-ui-scale-inc"
                    disabled={clampUiScale(uiScale) >= MAX_UI_SCALE}
                    onClick={() => handleChangeUiScale(clampUiScale(uiScale + UI_SCALE_STEP))}
                    aria-label={t.common.increaseMenuSize}
                    className="w-7 h-7 rounded flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-slate-200 disabled:opacity-35 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Audio & Ambient Wind in Pause Menu */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-[0.6875rem] font-semibold text-slate-200 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-slate-300" />
                  <span>{t.title.audioSettingsTitle}</span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1">
                    <span>{t.title.sfxVolume}</span>
                    <span className="font-mono-num text-slate-100">
                      {Math.round(audioSettings.sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="pause-sfx-volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audioSettings.sfxVolume}
                    onChange={(e) =>
                      handleChangeAudioSettings({ sfxVolume: Number(e.target.value) })
                    }
                    aria-label={t.title.sfxVolume}
                    className="w-full accent-slate-100 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="pause-wind-toggle"
                    aria-pressed={audioSettings.windEnabled}
                    onClick={() =>
                      handleChangeAudioSettings({ windEnabled: !audioSettings.windEnabled })
                    }
                    className={`h-7 px-2 rounded text-[0.6875rem] flex items-center justify-between cursor-pointer transition-colors ${
                      audioSettings.windEnabled
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] border border-white/12'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Wind className="w-3 h-3 shrink-0" />
                      <span className="truncate">{t.title.windAmbience}</span>
                    </span>
                    <span className="font-mono-num">
                      {audioSettings.windEnabled ? t.common.on : t.common.off}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="pause-ui-sounds-toggle"
                    aria-pressed={audioSettings.uiSoundsEnabled}
                    onClick={() =>
                      handleChangeAudioSettings({
                        uiSoundsEnabled: !audioSettings.uiSoundsEnabled,
                      })
                    }
                    className={`h-7 px-2 rounded text-[0.6875rem] flex items-center justify-between cursor-pointer transition-colors ${
                      audioSettings.uiSoundsEnabled
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] border border-white/12'
                    }`}
                  >
                    <span className="truncate">{t.title.uiClicks}</span>
                    <span className="font-mono-num">
                      {audioSettings.uiSoundsEnabled ? t.common.on : t.common.off}
                    </span>
                  </button>
                </div>

                <div className={audioSettings.windEnabled ? 'opacity-100' : 'opacity-45'}>
                  <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1">
                    <span>{t.title.windVolume}</span>
                    <span className="font-mono-num text-slate-100">
                      {Math.round(audioSettings.windVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="pause-wind-volume"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={!audioSettings.windEnabled}
                    value={audioSettings.windVolume}
                    onChange={(e) =>
                      handleChangeAudioSettings({ windVolume: Number(e.target.value) })
                    }
                    aria-label={t.title.windVolume}
                    className="w-full accent-slate-100 cursor-pointer disabled:cursor-not-allowed h-1.5 bg-white/15 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="mb-3.5 text-start">
              <div className="flex items-center justify-between text-xs text-slate-200 mb-1.5 font-semibold">
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-200 shrink-0" />
                  <span>{t.pause.graphicsLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCycleTimeOfDay}
                  className="text-[0.6875rem] px-2.5 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-slate-100 cursor-pointer transition-colors"
                >
                  {t.pause.timePrefix}{' '}
                  {stats.timeOfDay === 'day'
                    ? t.common.day
                    : stats.timeOfDay === 'night'
                      ? t.common.night
                      : t.common.dynamic}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.pause.graphicsLabel}>
                {graphicsOptions.map((opt) => {
                  const active = stats.graphicsQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pause-graphics-${opt.id}`}
                      onClick={() => handleChangeGraphicsQualityLive(opt.id)}
                      className={`h-8 rounded text-xs transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-100 text-slate-950 font-bold'
                          : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.12] border border-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setGameState('playing')}
                className="w-full min-h-[2.625rem] rounded bg-slate-100 hover:bg-white text-slate-950 font-bold text-sm cursor-pointer transition-colors shadow-sm"
              >
                {t.pause.resume}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="btn-save-scenario"
                  onClick={() => handleSaveNewSlot()}
                  className="min-h-[2.5rem] rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-slate-100 font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {saveFeedback ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span className="text-emerald-200">{t.common.saved}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 text-slate-200" />
                      <span>{t.pause.quickSave}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="btn-pause-open-saves"
                  onClick={openSavedModal}
                  className="min-h-[2.5rem] rounded bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-slate-100 font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <FolderOpen className="w-4 h-4 text-slate-200" />
                  <span>
                    {t.pause.savedListPrefix} ({savedSlots.length})
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleResetAll}
                className="w-full min-h-[2.5rem] rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
              >
                {t.pause.resetTheatre}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedSlots(listSavedScenarioSlots());
                  setGameState('title');
                }}
                className="w-full min-h-[2.5rem] rounded text-slate-200/85 hover:text-white hover:bg-white/[0.08] text-sm cursor-pointer transition-colors"
              >
                {t.pause.mainMenu}
              </button>
            </div>
          </div>
        </div>
      )}

      {savesModalOpen && (
        <SavedScenariosModal
          slots={savedSlots}
          lang={language}
          allowCreateSave={gameState !== 'title'}
          onSaveNew={handleSaveNewSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onClose={() => setSavesModalOpen(false)}
        />
      )}
    </div>
  );
}
