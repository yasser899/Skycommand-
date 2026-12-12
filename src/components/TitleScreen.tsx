import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Clock3,
  Globe2,
  X,
  Minus,
  Plus,
  Play,
  Volume2,
  Wind,
} from 'lucide-react';
import type { TimeOfDayMode } from '../sim/atmosphere';
import type { AudioSettings } from '../audio/audioSettings';
import {
  SCENARIO_DEFINITIONS,
  type ScenarioId,
} from '../sim/scenarios';
import type {
  BattlefieldPreset,
  GraphicsQuality,
  MapId,
  SavedScenarioSlot,
  ScenarioConfig,
} from '../sim/scenarioStorage';
import {
  MAX_UI_SCALE,
  MIN_UI_SCALE,
  TRANSLATIONS,
  UI_SCALE_STEP,
  clampUiScale,
  formatSavedTimestamp,
  type AppLanguage,
} from '../sim/i18n';

interface TitleScreenProps {
  config: ScenarioConfig;
  lang: AppLanguage;
  uiScale: number;
  audioSettings: AudioSettings;
  latestSavedSlot: SavedScenarioSlot | null;
  savedSlotsCount: number;
  onChangeConfig: (patch: Partial<ScenarioConfig>) => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeUiScale: (scale: number) => void;
  onChangeAudioSettings: (patch: Partial<AudioSettings>) => void;
  onStartNewGame: () => void;
  onContinueSaved: () => void;
  onOpenSavedModal: () => void;
}

type ActiveSubDrawer = 'none' | 'new_op' | 'map' | 'options';
type MenuItemKey = 'continue' | 'start' | 'saves' | 'map' | 'options';

const STAGGER_OPTIONS = [0, 0.5, 1.0, 1.5];

const INACTIVE_TEXT_SHADOW =
  '0 1px 10px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.85)';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  lang,
  uiScale,
  audioSettings,
  latestSavedSlot,
  savedSlotsCount,
  onChangeConfig,
  onChangeLanguage,
  onChangeUiScale,
  onChangeAudioSettings,
  onStartNewGame,
  onContinueSaved,
  onOpenSavedModal,
}) => {
  const t = TRANSLATIONS[lang];
  const activeMap: MapId = config.mapId ?? 'middle_east';
  const activeScenario: ScenarioId = config.scenarioId ?? 'sandbox';
  const isMiddleEast = activeMap === 'middle_east';

  const mapOptions: { id: MapId; label: string; sub: string }[] = [
    {
      id: 'middle_east',
      label: t.maps.middle_east_label,
      sub: t.maps.middle_east_sub,
    },
    {
      id: 'coastal_island',
      label: t.maps.coastal_island_label,
      sub: t.maps.coastal_island_sub,
    },
  ];

  const availableScenarios = SCENARIO_DEFINITIONS.filter(
    (s) => s.mapId === 'any' || s.mapId === activeMap
  );
  const selectedScenarioDef =
    availableScenarios.find((s) => s.id === activeScenario) ?? availableScenarios[0];

  const timeOptions: { id: TimeOfDayMode; label: string; icon: React.ReactNode }[] = [
    { id: 'day', label: t.common.day, icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'night', label: t.common.night, icon: <Moon className="w-3.5 h-3.5" /> },
    { id: 'dynamic', label: t.common.dynamic, icon: <Clock3 className="w-3.5 h-3.5" /> },
  ];

  const presetOptions: {
    id: BattlefieldPreset;
    label: string;
    units: string;
    launchers: string;
  }[] = isMiddleEast
    ? [
        {
          id: 'standard',
          label: t.presets.standard,
          units: t.presets.meUnitsStandard,
          launchers: t.presets.meLaunchersStandard,
        },
        {
          id: 'extended',
          label: t.presets.extended,
          units: t.presets.meUnitsExtended,
          launchers: t.presets.meLaunchersExtended,
        },
        {
          id: 'heavy',
          label: t.presets.heavy,
          units: t.presets.meUnitsHeavy,
          launchers: t.presets.meLaunchersHeavy,
        },
      ]
    : [
        {
          id: 'standard',
          label: t.presets.standard,
          units: t.presets.coastalUnitsStandard,
          launchers: t.presets.coastalLaunchersStandard,
        },
        {
          id: 'extended',
          label: t.presets.extended,
          units: t.presets.coastalUnitsExtended,
          launchers: t.presets.coastalLaunchersExtended,
        },
        {
          id: 'heavy',
          label: t.presets.heavy,
          units: t.presets.coastalUnitsHeavy,
          launchers: t.presets.coastalLaunchersHeavy,
        },
      ];

  const graphicsOptions: { id: GraphicsQuality; label: string }[] = [
    { id: 'low', label: t.graphics.low },
    { id: 'medium', label: t.graphics.medium },
    { id: 'high', label: t.graphics.high },
    { id: 'ultra', label: t.graphics.ultra },
  ];

  const [drawer, setDrawer] = useState<ActiveSubDrawer>('none');
  const [hoveredItem, setHoveredItem] = useState<MenuItemKey>(
    latestSavedSlot ? 'continue' : 'start'
  );

  React.useEffect(() => {
    if (drawer === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawer('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawer]);

  const currentMapLabel = isMiddleEast
    ? t.maps.middle_east_short
    : t.maps.coastal_island_short;

  const isItemHighlighted = (key: MenuItemKey, disabled = false) => {
    if (disabled) return false;
    return (
      (key === 'start' && drawer === 'new_op') ||
      (key === 'map' && drawer === 'map') ||
      (key === 'options' && drawer === 'options') ||
      hoveredItem === key
    );
  };

  const getItemClasses = (key: MenuItemKey, disabled = false) => {
    if (disabled) {
      return 'text-slate-300/45 cursor-not-allowed';
    }
    return isItemHighlighted(key, disabled)
      ? 'got-menu-bar font-bold cursor-pointer'
      : 'text-slate-100/90 hover:text-white cursor-pointer';
  };

  const scrimAngle = lang === 'ar' ? '270deg' : '90deg';
  const uiScalePct = Math.round(clampUiScale(uiScale) * 100);
  const sfxPct = Math.round(audioSettings.sfxVolume * 100);
  const windPct = Math.round(audioSettings.windVolume * 100);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none px-5 py-6 sm:px-10 sm:py-9 md:px-14 md:py-11 overflow-y-auto"
      style={{
        background: `linear-gradient(${scrimAngle}, rgba(6,9,19,0.78) 0%, rgba(6,9,19,0.44) 30%, rgba(6,9,19,0.10) 56%, transparent 100%)`,
      }}
    >
      {/* Top / Center Floating Side Navigation + Optional Lightweight Flyout */}
      <div className="my-auto flex flex-col lg:flex-row items-start lg:items-center gap-5 lg:gap-9 pointer-events-none">
        {/* Clean Minimalist Side Column (hidden on small viewports when a drawer is open so mobile CTA stays visible) */}
        <div
          className={`${
            drawer !== 'none' ? 'hidden lg:block' : 'block'
          } w-full max-w-[17rem] sm:max-w-[19.25rem] pointer-events-auto animate-menu-reveal`}
        >
          {/* Light Atmospheric Game Title */}
          <div className="mb-6 sm:mb-9 ps-3">
            <div
              className="text-[0.6875rem] font-mono-num tracking-[0.22em] text-slate-300/85 uppercase mb-1.5"
              style={{ textShadow: INACTIVE_TEXT_SHADOW }}
            >
              {t.brand.subtitle}
            </div>
            <h1
              className="font-display text-3xl sm:text-4xl font-extrabold text-slate-50 tracking-wider leading-tight"
              style={{ textShadow: '0 2px 18px rgba(0,0,0,0.9)' }}
            >
              {t.brand.title}
            </h1>
            <p
              className="text-[0.75rem] font-mono-num tracking-[0.18em] text-slate-200/85 mt-1.5 uppercase"
              style={{ textShadow: INACTIVE_TEXT_SHADOW }}
            >
              {t.brand.tagline}
            </p>
          </div>

          {/* Minimalist Vertical Menu List with Tapered Light Active Bar */}
          <nav aria-label={t.title.navAria} className="flex flex-col space-y-1">
            {/* 1. Continue (if saved slot exists) */}
            <button
              type="button"
              data-testid="btn-continue-saved"
              disabled={!latestSavedSlot}
              onMouseEnter={() => latestSavedSlot && setHoveredItem('continue')}
              onFocus={() => latestSavedSlot && setHoveredItem('continue')}
              onClick={onContinueSaved}
              className={`w-full py-2 ps-3 pe-5 text-start text-sm sm:text-[0.9375rem] tracking-wide flex items-center justify-between gap-3 transition-all duration-150 ${getItemClasses(
                'continue',
                !latestSavedSlot
              )}`}
              style={
                isItemHighlighted('continue', !latestSavedSlot)
                  ? undefined
                  : { textShadow: INACTIVE_TEXT_SHADOW }
              }
            >
              <span>{t.title.continueOp}</span>
              {latestSavedSlot && (
                <span className="text-[0.6875rem] font-mono-num opacity-80 whitespace-nowrap">
                  {formatSavedTimestamp(latestSavedSlot.savedAt, lang)}
                </span>
              )}
            </button>

            {/* 2. New Operation Setup Drawer */}
            <button
              type="button"
              data-testid="btn-start-new"
              onMouseEnter={() => setHoveredItem('start')}
              onFocus={() => setHoveredItem('start')}
              onClick={() => setDrawer((prev) => (prev === 'new_op' ? 'none' : 'new_op'))}
              className={`w-full py-2 ps-3 pe-5 text-start text-sm sm:text-[0.9375rem] tracking-wide transition-all duration-150 ${getItemClasses(
                'start'
              )}`}
              style={
                isItemHighlighted('start')
                  ? undefined
                  : { textShadow: INACTIVE_TEXT_SHADOW }
              }
            >
              {t.title.startNew}
            </button>

            {/* 3. Load / Manage Saved Scenarios */}
            <button
              type="button"
              data-testid="btn-open-saved-slots"
              onMouseEnter={() => setHoveredItem('saves')}
              onFocus={() => setHoveredItem('saves')}
              onClick={onOpenSavedModal}
              className={`w-full py-2 ps-3 pe-5 text-start text-sm sm:text-[0.9375rem] tracking-wide flex items-center justify-between gap-3 transition-all duration-150 ${getItemClasses(
                'saves'
              )}`}
              style={
                isItemHighlighted('saves')
                  ? undefined
                  : { textShadow: INACTIVE_TEXT_SHADOW }
              }
            >
              <span>{t.title.loadScenario}</span>
              <span className="text-[0.6875rem] font-mono-num opacity-80">({savedSlotsCount})</span>
            </button>

            {/* 4. Theatre / Map Selection */}
            <button
              type="button"
              data-testid="btn-menu-maps"
              onMouseEnter={() => setHoveredItem('map')}
              onFocus={() => setHoveredItem('map')}
              onClick={() => setDrawer((prev) => (prev === 'map' ? 'none' : 'map'))}
              className={`w-full py-2 ps-3 pe-5 text-start text-sm sm:text-[0.9375rem] tracking-wide flex items-center justify-between gap-3 transition-all duration-150 ${getItemClasses(
                'map'
              )}`}
              style={
                isItemHighlighted('map')
                  ? undefined
                  : { textShadow: INACTIVE_TEXT_SHADOW }
              }
            >
              <span>{t.title.theatre}</span>
              <span className="text-[0.6875rem] opacity-80 whitespace-nowrap">{currentMapLabel}</span>
            </button>

            {/* 5. Options, UI Scale, Language & Graphics */}
            <button
              type="button"
              data-testid="btn-menu-options"
              onMouseEnter={() => setHoveredItem('options')}
              onFocus={() => setHoveredItem('options')}
              onClick={() => setDrawer((prev) => (prev === 'options' ? 'none' : 'options'))}
              className={`w-full py-2 ps-3 pe-5 text-start text-sm sm:text-[0.9375rem] tracking-wide transition-all duration-150 ${getItemClasses(
                'options'
              )}`}
              style={
                isItemHighlighted('options')
                  ? undefined
                  : { textShadow: INACTIVE_TEXT_SHADOW }
              }
            >
              {t.title.options}
            </button>
          </nav>
        </div>

        {/* Lightweight Translucent Sub-Drawer */}
        {drawer === 'new_op' && (
          <div
            data-testid="title-new-op-drawer"
            className="got-flyout rounded-md w-full max-w-[27.5rem] max-h-[84vh] flex flex-col overflow-hidden pointer-events-auto animate-menu-reveal"
          >
            <div className="flex items-center justify-between px-4 pt-4 pb-2.5 border-b border-white/10 shrink-0">
              <span className="text-xs sm:text-sm font-bold text-slate-100">
                {t.title.newOpTitle}
              </span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label={t.common.close}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-3 overflow-y-auto space-y-3.5">
              {/* Map Selection */}
              <div>
                <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">
                  {t.title.selectTheatreTitle}
                </div>
                <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.title.selectMapAria}>
                  {mapOptions.map((opt) => {
                    const active = activeMap === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`newop-map-${opt.id}`}
                        onClick={() =>
                          onChangeConfig(
                            opt.id === 'coastal_island'
                              ? { mapId: opt.id, scenarioId: 'sandbox' }
                              : { mapId: opt.id }
                          )
                        }
                        className={`py-2 px-2.5 rounded text-start transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-100 text-slate-950 font-bold'
                            : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{opt.label}</div>
                        <div
                          className={`text-[0.625rem] mt-0.5 line-clamp-1 ${
                            active ? 'text-slate-700' : 'text-slate-400'
                          }`}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {isMiddleEast && (
                  <button
                    type="button"
                    data-testid="newop-me-borders"
                    aria-pressed={Boolean(config.showCountryBorders)}
                    onClick={() =>
                      onChangeConfig({ showCountryBorders: !config.showCountryBorders })
                    }
                    className={`mt-2 w-full h-8 px-3 rounded text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      config.showCountryBorders
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Globe2 className="w-3.5 h-3.5" />
                      <span>{t.title.countryBorders}</span>
                    </span>
                    <span className="text-[0.6875rem] font-mono-num">
                      {config.showCountryBorders ? t.common.on : t.common.off}
                    </span>
                  </button>
                )}
              </div>

              {/* Operation Scenario Selection */}
              <div>
                <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">
                  {t.title.selectScenario}
                </div>
                <div className="space-y-1.5" role="radiogroup" aria-label={t.title.selectScenario}>
                  {availableScenarios.map((sc) => {
                    const active = activeScenario === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        data-testid={`setting-scenario-${sc.id}`}
                        onClick={() => onChangeConfig({ scenarioId: sc.id })}
                        className={`w-full py-2 px-3 rounded text-start transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-100 text-slate-950 font-bold'
                            : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold leading-snug">
                            {lang === 'en' ? sc.nameEn : sc.nameAr}
                          </span>
                          <span
                            className={`text-[0.5625rem] font-mono-num px-1.5 py-0.5 rounded shrink-0 ${
                              active
                                ? 'bg-slate-900 text-slate-100'
                                : sc.hasWaves
                                  ? 'bg-amber-400/15 text-amber-200 border border-amber-300/25'
                                  : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {sc.hasWaves ? t.title.autoOpeningBadge : t.title.manualSandboxBadge}
                          </span>
                        </div>
                        <div
                          className={`text-[0.6875rem] mt-0.5 leading-snug ${
                            active ? 'text-slate-700 font-normal' : 'text-slate-300/80'
                          }`}
                        >
                          {lang === 'en' ? sc.descEn : sc.descAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {selectedScenarioDef?.hasWaves && (
                  <p className="mt-1.5 text-[0.625rem] text-amber-200/85 leading-snug">
                    {t.title.scenarioAutoNote}
                  </p>
                )}
              </div>

              {/* Day / Night / Dynamic */}
              <div>
                <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">
                  {t.title.timeAndLighting}
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t.title.timeAndLighting}>
                  {timeOptions.map((opt) => {
                    const active = config.timeOfDay === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`newop-time-${opt.id}`}
                        onClick={() => onChangeConfig({ timeOfDay: opt.id })}
                        className={`h-8 rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-100 text-slate-950 font-bold'
                            : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Launch CTA */}
            <div className="p-4 pt-3 border-t border-white/10 bg-black/25 shrink-0">
              <button
                type="button"
                data-start="true"
                data-testid="btn-launch-operation"
                onClick={onStartNewGame}
                className="w-full min-h-[2.625rem] rounded bg-slate-100 hover:bg-white active:bg-slate-200 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{t.title.launchOperation}</span>
              </button>
            </div>
          </div>
        )}

        {drawer === 'map' && (
          <div
            data-testid="title-map-drawer"
            className="got-flyout rounded-md w-full max-w-[20.75rem] p-4 space-y-3 pointer-events-auto animate-menu-reveal"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold text-slate-100">{t.title.selectTheatreTitle}</span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label={t.common.close}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2" role="radiogroup" aria-label={t.title.selectMapAria}>
              {mapOptions.map((opt) => {
                const active = activeMap === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`setting-map-${opt.id}`}
                    onClick={() =>
                      onChangeConfig(
                        opt.id === 'coastal_island'
                          ? { mapId: opt.id, scenarioId: 'sandbox' }
                          : { mapId: opt.id }
                      )
                    }
                    className={`w-full py-2 px-3 rounded text-start transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-slate-950 font-bold'
                        : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-bold leading-tight">{opt.label}</div>
                    <div
                      className={`text-[0.6875rem] mt-0.5 ${
                        active ? 'text-slate-700' : 'text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {isMiddleEast && (
              <button
                type="button"
                data-testid="setting-me-borders"
                aria-pressed={Boolean(config.showCountryBorders)}
                onClick={() =>
                  onChangeConfig({ showCountryBorders: !config.showCountryBorders })
                }
                className={`w-full h-9 px-3 rounded text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  config.showCountryBorders
                    ? 'bg-slate-100 text-slate-950 font-bold'
                    : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Globe2 className="w-3.5 h-3.5" />
                  <span>{t.title.countryBorders}</span>
                </span>
                <span className="text-[0.6875rem] font-mono-num">
                  {config.showCountryBorders ? t.common.on : t.common.off}
                </span>
              </button>
            )}
          </div>
        )}

        {drawer === 'options' && (
          <div
            data-testid="title-options-drawer"
            className="got-flyout rounded-md w-full max-w-[24.5rem] max-h-[82vh] overflow-y-auto p-4 space-y-3.5 pointer-events-auto animate-menu-reveal"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold text-slate-100">{t.title.optionsDrawerTitle}</span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                aria-label={t.common.close}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Language Selection (English primary / Arabic secondary) */}
            <div>
              <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">{t.common.language}</div>
              <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.common.language}>
                <button
                  type="button"
                  data-testid="setting-lang-en"
                  onClick={() => onChangeLanguage('en')}
                  className={`h-8 rounded text-xs flex items-center justify-center transition-colors cursor-pointer ${
                    lang === 'en'
                      ? 'bg-slate-100 text-slate-950 font-bold'
                      : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {t.common.english}
                </button>
                <button
                  type="button"
                  data-testid="setting-lang-ar"
                  onClick={() => onChangeLanguage('ar')}
                  className={`h-8 rounded text-xs flex items-center justify-center transition-colors cursor-pointer ${
                    lang === 'ar'
                      ? 'bg-slate-100 text-slate-950 font-bold'
                      : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {t.common.arabic}
                </button>
              </div>
            </div>

            {/* Menu / UI Size Adjustment */}
            <div>
              <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1.5">
                <span>{t.common.menuSize}</span>
                <button
                  type="button"
                  onClick={() => onChangeUiScale(1.0)}
                  title={t.common.resetMenuSize}
                  className="font-mono-num text-slate-100 hover:text-white px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                >
                  {uiScalePct}%
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="setting-ui-scale-dec"
                  disabled={clampUiScale(uiScale) <= MIN_UI_SCALE}
                  onClick={() => onChangeUiScale(clampUiScale(uiScale - UI_SCALE_STEP))}
                  aria-label={t.common.decreaseMenuSize}
                  className="w-8 h-8 rounded flex items-center justify-center bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  data-testid="setting-ui-scale"
                  min={MIN_UI_SCALE}
                  max={MAX_UI_SCALE}
                  step={UI_SCALE_STEP}
                  value={clampUiScale(uiScale)}
                  onChange={(e) => onChangeUiScale(Number(e.target.value))}
                  aria-label={t.common.menuSize}
                  className="flex-1 accent-slate-100 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                />
                <button
                  type="button"
                  data-testid="setting-ui-scale-inc"
                  disabled={clampUiScale(uiScale) >= MAX_UI_SCALE}
                  onClick={() => onChangeUiScale(clampUiScale(uiScale + UI_SCALE_STEP))}
                  aria-label={t.common.increaseMenuSize}
                  className="w-8 h-8 rounded flex items-center justify-center bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Time of Day */}
            <div>
              <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">{t.title.timeAndLighting}</div>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t.title.timeAndLighting}>
                {timeOptions.map((opt) => {
                  const active = config.timeOfDay === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`setting-time-${opt.id}`}
                      onClick={() => onChangeConfig({ timeOfDay: opt.id })}
                      className={`h-8 rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 text-slate-950 font-bold'
                          : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unit Deployment Preset */}
            <div>
              <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">{t.title.unitDeployment}</div>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t.title.unitDeployment}>
                {presetOptions.map((opt) => {
                  const active = config.battlefieldPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`setting-preset-${opt.id}`}
                      onClick={() => onChangeConfig({ battlefieldPreset: opt.id })}
                      className={`py-2 px-1.5 rounded text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 text-slate-950 font-bold'
                          : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div
                        className={`text-[0.625rem] mt-0.5 leading-snug whitespace-nowrap ${
                          active ? 'text-slate-700' : 'text-slate-300/80'
                        }`}
                      >
                        {opt.units}
                      </div>
                      <div
                        className={`text-[0.625rem] leading-snug whitespace-nowrap ${
                          active ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {opt.launchers}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Salvo Interval */}
            <div>
              <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">{t.title.salvoInterval}</div>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.title.salvoIntervalAria}>
                {STAGGER_OPTIONS.map((sec) => {
                  const active = Math.abs(config.salvoStaggerSeconds - sec) < 0.05;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangeConfig({ salvoStaggerSeconds: sec })}
                      className={`h-7 rounded text-[0.6875rem] font-mono-num transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 text-slate-950 font-bold'
                          : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      {sec === 0 ? t.common.simultaneous : `${sec.toFixed(1)}${t.common.secUnit}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audio & Wind Ambience Settings */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="text-[0.6875rem] font-semibold text-slate-200 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-slate-300" />
                <span>{t.title.audioSettingsTitle}</span>
              </div>

              <div>
                <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1">
                  <span>{t.title.sfxVolume}</span>
                  <span className="font-mono-num text-slate-100">{sfxPct}%</span>
                </div>
                <input
                  type="range"
                  data-testid="setting-sfx-volume"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioSettings.sfxVolume}
                  onChange={(e) => onChangeAudioSettings({ sfxVolume: Number(e.target.value) })}
                  aria-label={t.title.sfxVolume}
                  className="w-full accent-slate-100 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="setting-wind-toggle"
                  aria-pressed={audioSettings.windEnabled}
                  onClick={() => onChangeAudioSettings({ windEnabled: !audioSettings.windEnabled })}
                  className={`h-8 px-2.5 rounded text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    audioSettings.windEnabled
                      ? 'bg-slate-100 text-slate-950 font-bold'
                      : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t.title.windAmbience}</span>
                  </span>
                  <span className="text-[0.625rem] font-mono-num">
                    {audioSettings.windEnabled ? t.common.on : t.common.off}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="setting-ui-sounds-toggle"
                  aria-pressed={audioSettings.uiSoundsEnabled}
                  onClick={() =>
                    onChangeAudioSettings({ uiSoundsEnabled: !audioSettings.uiSoundsEnabled })
                  }
                  className={`h-8 px-2.5 rounded text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    audioSettings.uiSoundsEnabled
                      ? 'bg-slate-100 text-slate-950 font-bold'
                      : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  <span className="truncate">{t.title.uiClicks}</span>
                  <span className="text-[0.625rem] font-mono-num">
                    {audioSettings.uiSoundsEnabled ? t.common.on : t.common.off}
                  </span>
                </button>
              </div>

              <div className={audioSettings.windEnabled ? 'opacity-100' : 'opacity-45'}>
                <div className="flex items-center justify-between text-[0.6875rem] text-slate-300/80 mb-1">
                  <span>{t.title.windVolume}</span>
                  <span className="font-mono-num text-slate-100">{windPct}%</span>
                </div>
                <input
                  type="range"
                  data-testid="setting-wind-volume"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!audioSettings.windEnabled}
                  value={audioSettings.windVolume}
                  onChange={(e) => onChangeAudioSettings({ windVolume: Number(e.target.value) })}
                  aria-label={t.title.windVolume}
                  className="w-full accent-slate-100 cursor-pointer disabled:cursor-not-allowed h-1.5 bg-white/15 rounded-lg"
                />
              </div>
            </div>

            {/* Graphics Quality */}
            <div>
              <div className="text-[0.6875rem] text-slate-300/80 mb-1.5">{t.title.graphicsQuality}</div>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.title.graphicsQuality}>
                {graphicsOptions.map((opt) => {
                  const active = (config.graphicsQuality ?? 'high') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`setting-graphics-${opt.id}`}
                      onClick={() => onChangeConfig({ graphicsQuality: opt.id })}
                      className={`h-8 rounded text-xs transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-100 text-slate-950 font-bold'
                          : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Hint */}
      <div className="w-full flex justify-start ps-3 pt-2">
        <p
          className="text-[0.6875rem] text-slate-200/70"
          style={{ textShadow: '0 1px 6px rgba(0,0,0,0.95)' }}
        >
          {t.title.bottomHint}
        </p>
      </div>
    </div>
  );
};
