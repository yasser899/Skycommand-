import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  Shield,
  Radar,
  Rocket,
  Flame,
  Layers,
  Trash2,
  Eraser,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Pause,
  ChevronDown,
  ChevronUp,
  Timer,
  Minus,
  Plus,
  LocateFixed,
  Navigation,
  Hand,
  Sun,
  Moon,
  Clock3,
  Zap,
  Globe2,
  ShieldAlert,
  Truck,
  FolderOpen,
  RotateCcw,
  Compass,
  Radio,
  Wrench,
  X,
} from 'lucide-react';
import type { InteractionTool, SimulationStats } from '../scene/AirDefenseEngine';
import type { BatteryKind, LauncherKind } from '../sim/physics';
import { getBatterySystemMeta, getLauncherSystemMeta } from '../sim/hudState';
import { TRANSLATIONS, type AppLanguage } from '../sim/i18n';

interface HudOverlayProps {
  stats: SimulationStats;
  lang: AppLanguage;
  tool: InteractionTool;
  multiSelect: boolean;
  muted: boolean;
  isFullscreen: boolean;
  hudCollapsed: boolean;
  onSelectTool: (tool: InteractionTool) => void;
  onToggleMultiSelect: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onSelectLauncherByKind: (kind: LauncherKind) => void;
  onSelectBatteryById: (id: string | null) => void;
  onCycleSelectBatteryByKind: (kind: BatteryKind) => void;
  onToggleBatteryAutoIntercept: (id: string) => void;
  onDeleteBatteryById: (id: string) => void;
  onRepairBatteryById: (id: string) => void;
  onRepairAllDamaged: () => void;
  onFireOne: () => void;
  onFireAll: () => void;
  onClearMissiles: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onCycleTimeOfDay: () => void;
  onPause: () => void;
  onOpenSavedModal: () => void;
  onToggleCollapse: () => void;
  onChangeSalvoStagger: (nextSeconds: number) => void;
  onCycleBallisticCamera: () => void;
  onCycleDefenseCamera: () => void;
  onClearCameraFollow: () => void;
  onResetCamera: () => void;
  onTopDownCamera: () => void;
  onToggleDefenseRings: () => void;
  onToggleCountryBorders?: () => void;
}

const HudOverlayInner: React.FC<HudOverlayProps> = ({
  stats,
  lang,
  tool,
  multiSelect,
  muted,
  isFullscreen,
  hudCollapsed,
  onSelectTool,
  onToggleMultiSelect,
  onSelectAll,
  onDeselectAll,
  onSelectLauncherByKind,
  onSelectBatteryById,
  onCycleSelectBatteryByKind,
  onToggleBatteryAutoIntercept,
  onDeleteBatteryById,
  onRepairBatteryById,
  onRepairAllDamaged,
  onFireOne,
  onFireAll,
  onClearMissiles,
  onToggleMute,
  onToggleFullscreen,
  onCycleTimeOfDay,
  onPause,
  onOpenSavedModal,
  onToggleCollapse,
  onChangeSalvoStagger,
  onCycleBallisticCamera,
  onCycleDefenseCamera,
  onClearCameraFollow,
  onResetCamera,
  onTopDownCamera,
  onToggleDefenseRings,
  onToggleCountryBorders,
}) => {
  const t = TRANSLATIONS[lang];
  const needsAnyRepair =
    stats.destroyedBatteriesCount > 0 ||
    stats.damagedBatteriesCount > 0 ||
    stats.cityIntegrityPct < 100;
  const canFireAny = stats.readyLaunchersCount > 0;
  const isAllCoolingDown = stats.launchersCount > 0 && stats.readyLaunchersCount === 0;
  const isSelectedCoolingDown =
    stats.selectedLaunchersCount > 0 &&
    stats.selectedReadyCount === 0 &&
    stats.minSelectedCooldown > 0 &&
    stats.readyLaunchersCount === 0;

  const TimeIcon =
    stats.timeOfDay === 'day' ? Sun : stats.timeOfDay === 'night' ? Moon : Clock3;
  const timeLabel =
    stats.timeOfDay === 'day'
      ? t.common.day
      : stats.timeOfDay === 'night'
        ? t.common.night
        : t.common.dynamic;

  const selectedBatMeta = stats.selectedBattery
    ? getBatterySystemMeta(stats.selectedBattery.batteryType, stats.mapId)
    : null;
  const selectedLauncherMeta = stats.selectedLauncherDetail
    ? getLauncherSystemMeta(stats.selectedLauncherDetail.launcherType)
    : null;

  const atmoLayerLabel =
    lang === 'en' ? stats.atmosphereLayerNameEn : stats.atmosphereLayerNameAr;
  const threatenedZoneLabel =
    lang === 'en' ? stats.threatenedZoneNameEn : stats.threatenedZoneNameAr;

  const activeHintKey =
    tool === 'pan'
      ? 'pan'
      : tool === 'delete'
        ? 'delete'
        : tool === 'target' && isSelectedCoolingDown
          ? 'cooldown'
          : tool === 'target' && stats.selectedLaunchersCount === 0 && stats.readyLaunchersCount > 0
            ? 'select'
            : null;

  const [hintVisible, setHintVisible] = useState(false);

  useEffect(() => {
    if (!activeHintKey) {
      setHintVisible(false);
      return;
    }
    setHintVisible(true);
    const timer = window.setTimeout(() => {
      setHintVisible(false);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [activeHintKey]);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-1.5 sm:p-3.5">
      {/* Top Row: Minimalist Translucent Telemetry Bar + Utility Buttons */}
      <div className="flex items-start justify-between gap-2 w-full">
        <div className="tac-bar rounded-md flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[0.8125rem] text-slate-100 px-3 py-1.5 pointer-events-auto">
          <span className="inline-flex items-center gap-1.5">
            <span className="text-slate-300/75 text-[0.6875rem] sm:text-xs">{t.hud.launchStat}</span>
            <strong className="font-mono-num text-slate-50 font-bold" data-testid="stat-launched">
              {stats.missilesLaunched}
            </strong>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">|</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-slate-300/75 text-[0.6875rem] sm:text-xs">{t.hud.interceptStat}</span>
            <strong className="font-mono-num text-slate-50 font-bold" data-testid="stat-intercepts">
              {stats.interceptsCount}
            </strong>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">|</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-slate-300/75 text-[0.6875rem] sm:text-xs">{t.hud.impactStat}</span>
            <strong
              className={`font-mono-num font-bold ${
                stats.impactsCount > 0 ? 'text-rose-300' : 'text-slate-50'
              }`}
              data-testid="stat-impacts"
            >
              {stats.impactsCount}
            </strong>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">|</span>
          <span className="hidden sm:inline text-slate-100">
            <span className="text-slate-300/75 text-xs">{t.hud.defenseStat} </span>
            <span className="font-mono-num text-slate-50 font-semibold" data-testid="stat-irondome-count">
              {stats.ironDomeCount}
            </span>
            <span className="text-slate-400"> + </span>
            <span className="font-mono-num text-slate-50 font-semibold" data-testid="stat-s400-count">
              {stats.s400Count} S400
            </span>
            <span className="text-slate-400"> + </span>
            <span className="font-mono-num text-slate-50 font-semibold" data-testid="stat-cram-count">
              {stats.cramCount} CRAM
            </span>
            <span className="text-slate-300/80 font-mono-num text-xs"> ({stats.totalAmmo})</span>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">|</span>
          <span className="hidden sm:inline text-slate-100">
            <span className="text-slate-300/75 text-xs">{t.hud.launchersStat} </span>
            <span className="font-mono-num font-semibold text-slate-50" data-testid="stat-launchers-ready">
              {stats.readyLaunchersCount}/{stats.launchersCount}
            </span>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden md:inline">|</span>
          <span className="hidden md:inline text-xs text-slate-100/90" data-testid="stat-atmosphere-layer">
            {atmoLayerLabel}{' '}
            <span className="font-mono-num text-slate-300/75">
              ({stats.displayAltitudeKm} {t.common.kmUnit})
            </span>
          </span>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">|</span>
          <span className="hidden sm:inline text-slate-100" data-testid="stat-cities-defense">
            <span className="text-slate-300/75 text-xs">{t.hud.citiesStat} </span>
            <strong
              className={`font-mono-num font-bold ${
                stats.cityIntegrityPct >= 80
                  ? 'text-slate-50'
                  : stats.cityIntegrityPct >= 50
                    ? 'text-amber-200'
                    : 'text-rose-300'
              }`}
            >
              {stats.cityIntegrityPct}%
            </strong>
            <span className="text-slate-300/75 text-[0.6875rem] font-mono-num">
              {' '}({stats.coveredZonesCount}/{stats.totalZonesCount})
            </span>
          </span>
          {threatenedZoneLabel && (
            <>
              <span aria-hidden="true" className="text-white/20">|</span>
              <span
                className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold text-[0.6875rem] sm:text-xs whitespace-nowrap"
                data-testid="stat-threat-zone"
              >
                {t.hud.alertPrefix} {threatenedZoneLabel}
              </span>
            </>
          )}
        </div>

        {/* Top Utility Controls */}
        <div className="flex flex-wrap justify-end items-center gap-1.5 max-w-[66%] sm:max-w-none pointer-events-auto shrink-0">
          {needsAnyRepair && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-repair-all"
              onClick={(e) => {
                e.currentTarget.blur();
                onRepairAllDamaged();
              }}
              aria-label={t.hud.repairTitle}
              title={t.hud.repairTitle}
              className="tac-bar h-8 sm:h-9 min-h-[2rem] px-2 sm:px-2.5 flex items-center justify-center gap-1 rounded-md text-xs text-amber-200 border-amber-400/40 hover:text-white hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline font-medium">{t.hud.repairBtn}</span>
            </button>
          )}

          {stats.mapId === 'middle_east' && onToggleCountryBorders && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-toggle-borders"
              aria-pressed={stats.showCountryBorders}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCountryBorders();
              }}
              aria-label={t.hud.toggleBordersAria}
              title={t.hud.toggleBordersTitle}
              className={`h-8 sm:h-9 min-h-[2rem] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                stats.showCountryBorders
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'tac-bar text-slate-100/85 hover:text-white hover:border-white/30'
              }`}
            >
              <Globe2
                className={`w-3.5 h-3.5 shrink-0 ${
                  stats.showCountryBorders ? 'text-slate-950' : 'text-slate-200'
                }`}
              />
              <span className="hidden sm:inline font-medium">{t.hud.countryBordersBtn}</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-hud-saves"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSavedModal();
            }}
            aria-label={t.hud.savesBtnAria}
            title={t.hud.savesBtnTitle}
            className="tac-bar h-8 sm:h-9 min-h-[2rem] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-md text-xs text-slate-100/85 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-slate-200 shrink-0" />
            <span className="hidden md:inline font-medium">{t.hud.savesBtn}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-cycle-time"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleTimeOfDay();
            }}
            aria-label={`${t.hud.timeCycleAriaPrefix} ${timeLabel}`}
            title={`${t.hud.timeCycleAriaPrefix} ${timeLabel}`}
            className="tac-bar h-8 sm:h-9 min-h-[2rem] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-md text-xs text-slate-100/85 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            <TimeIcon className="w-3.5 h-3.5 text-slate-200 shrink-0" />
            <span className="hidden sm:inline font-medium">{timeLabel}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-fullscreen"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? t.hud.exitFullscreen : t.hud.enterFullscreen}
            title={isFullscreen ? t.hud.exitFullscreen : t.hud.enterFullscreen}
            className="flex tac-bar w-8 h-8 sm:w-9 sm:h-9 min-w-[2rem] min-h-[2rem] items-center justify-center rounded-md text-slate-100/85 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? t.hud.unmuteSound : t.hud.muteSound}
            title={muted ? t.hud.unmuteSound : t.hud.muteSound}
            className="tac-bar w-8 h-8 sm:w-9 sm:h-9 min-w-[2rem] min-h-[2rem] flex items-center justify-center rounded-md text-slate-100/85 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-pause"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label={t.hud.pauseAria}
            title={t.hud.pauseTitle}
            className="tac-bar w-8 h-8 sm:w-9 sm:h-9 min-w-[2rem] min-h-[2rem] flex items-center justify-center rounded-md text-slate-100/85 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Center: Sleek Minimalist Translucent Command Dock */}
      <div className="flex flex-col items-center w-full">
        {/* Compact Transient Tool Context Hints (appear briefly then auto-hide) */}
        {hintVisible && activeHintKey === 'select' && (
          <div
            className="tac-bar mb-1.5 text-[0.6875rem] sm:text-xs text-slate-100 font-medium px-3 py-1 rounded-md animate-menu-reveal"
            data-testid="launcher-select-hint"
          >
            {t.hud.hintSelect}
          </div>
        )}
        {hintVisible && activeHintKey === 'cooldown' && (
          <div
            className="tac-bar mb-1.5 text-[0.6875rem] sm:text-xs text-slate-100 font-medium font-mono-num px-3 py-1 rounded-md animate-menu-reveal"
            data-testid="launcher-cooldown-hint"
          >
            {t.hud.hintCooldownPrefix} ({stats.minSelectedCooldown.toFixed(1)}{t.common.secUnit})
          </div>
        )}
        {hintVisible && activeHintKey === 'delete' && (
          <div
            className="tac-bar mb-1.5 text-[0.6875rem] sm:text-xs text-rose-200 border-rose-400/35 font-medium px-3 py-1 rounded-md animate-menu-reveal"
            data-testid="delete-mode-hint"
          >
            {t.hud.hintDelete}
          </div>
        )}
        {hintVisible && activeHintKey === 'pan' && (
          <div
            className="tac-bar mb-1.5 text-[0.6875rem] sm:text-xs text-slate-100 font-medium px-3 py-1 rounded-md animate-menu-reveal"
            data-testid="pan-mode-hint"
          >
            {t.hud.hintPan}
          </div>
        )}

        {/* Slim Selected Unit Info Chip (Only visible when user selects a battery or launcher) */}
        {(stats.selectedBattery || stats.selectedLauncherDetail) && (
          <div className="pointer-events-auto mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
            {stats.selectedBattery && selectedBatMeta && (
              <div
                data-testid="selected-battery-panel"
                className="tac-bar rounded-md px-2.5 py-1 flex items-center gap-2 text-[0.6875rem] sm:text-xs text-slate-100 border-white/20"
              >
                <span className="font-bold text-white">
                  {lang === 'en' ? selectedBatMeta.nameEn : selectedBatMeta.nameAr}
                </span>
                <span className="text-white/25">·</span>
                <span className="font-mono-num text-slate-200">
                  {stats.selectedBattery.ammo}/{stats.selectedBattery.maxAmmo}
                </span>
                <span className="text-white/25">·</span>
                <span
                  data-testid="selected-battery-hp"
                  className={`font-mono-num font-semibold ${
                    stats.selectedBattery.destroyed
                      ? 'text-rose-300'
                      : stats.selectedBattery.hp < stats.selectedBattery.maxHp
                        ? 'text-amber-200'
                        : 'text-emerald-200'
                  }`}
                >
                  {stats.selectedBattery.destroyed
                    ? t.hud.destroyedStatus
                    : `${t.hud.hpLabel} ${stats.selectedBattery.hp}/${stats.selectedBattery.maxHp}`}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-toggle-auto-intercept"
                  disabled={stats.selectedBattery.destroyed}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleBatteryAutoIntercept(stats.selectedBattery!.id);
                  }}
                  className={`px-2 py-0.5 rounded text-[0.625rem] sm:text-[0.6875rem] font-semibold flex items-center gap-1 transition-colors ${
                    stats.selectedBattery.destroyed
                      ? 'bg-white/5 text-slate-400/50 cursor-not-allowed'
                      : stats.selectedBattery.autoIntercept
                        ? 'bg-slate-100 text-slate-950 font-bold cursor-pointer'
                        : 'bg-white/10 text-slate-200 border border-white/15 cursor-pointer'
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  <span>{stats.selectedBattery.autoIntercept ? t.hud.autoMode : t.hud.manualMode}</span>
                </button>
                {(stats.selectedBattery.destroyed ||
                  stats.selectedBattery.hp < stats.selectedBattery.maxHp) && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="btn-repair-selected-battery"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onRepairBatteryById(stats.selectedBattery!.id);
                    }}
                    title={t.hud.repairBatteryTitle}
                    aria-label={t.hud.repairBatteryTitle}
                    className="px-2 py-0.5 rounded text-[0.625rem] sm:text-[0.6875rem] font-semibold flex items-center gap-1 bg-amber-400/20 hover:bg-amber-400/35 text-amber-200 border border-amber-300/35 cursor-pointer transition-colors"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>{t.hud.repairBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-delete-selected-battery"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDeleteBatteryById(stats.selectedBattery!.id);
                  }}
                  aria-label={t.hud.deleteBatteryAria}
                  className="p-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectBatteryById(null);
                  }}
                  aria-label={t.common.close}
                  className="p-0.5 text-slate-300/75 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {stats.selectedLauncherDetail && selectedLauncherMeta && (
              <div
                data-testid="selected-launcher-panel"
                className="tac-bar rounded-md px-2.5 py-1 flex items-center gap-2 text-[0.6875rem] sm:text-xs text-slate-100 border-white/20"
              >
                <span className="font-bold text-white">
                  {lang === 'en' ? selectedLauncherMeta.nameEn : selectedLauncherMeta.nameAr}
                </span>
                <span className="text-white/25">·</span>
                <span className="font-mono-num text-slate-200">
                  {stats.selectedLauncherDetail.ammo}/{stats.selectedLauncherDetail.maxAmmo}
                </span>
                <span className="text-[0.625rem] sm:text-[0.6875rem] text-slate-300/90">
                  {stats.selectedLauncherDetail.salvoRemaining > 0
                    ? `${t.hud.salvoActivePrefix} (${stats.selectedLauncherDetail.salvoRemaining})`
                    : stats.selectedLauncherDetail.fireCooldown > 0
                      ? `${t.hud.reloadingPrefix} ${stats.selectedLauncherDetail.fireCooldown.toFixed(1)}${t.common.secUnit}`
                      : t.hud.readyState}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Slim Quick-Camera & Map Layers Row */}
        <div className="pointer-events-auto mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            disabled={stats.launchersCount === 0 && stats.activeThreats === 0}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleBallisticCamera();
            }}
            data-testid="btn-focus-ballistic"
            title={t.hud.focusBallisticTitle}
            className={`h-8 min-h-[2rem] px-2.5 rounded-md text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              stats.cameraFocusMode === 'ballistic'
                ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                : 'tac-bar text-slate-100/85 hover:text-white hover:border-white/30'
            }`}
          >
            <LocateFixed
              className={`w-3.5 h-3.5 shrink-0 ${
                stats.cameraFocusMode === 'ballistic' ? 'text-slate-950' : 'text-slate-200'
              }`}
            />
            <span className="sm:hidden">{t.hud.focusBallisticShort}</span>
            <span className="hidden sm:inline">{t.hud.focusBallisticFull}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            disabled={stats.batteriesCount === 0 && stats.activeInterceptors === 0}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleDefenseCamera();
            }}
            data-testid="btn-focus-defense"
            title={t.hud.focusDefenseTitle}
            className={`h-8 min-h-[2rem] px-2.5 rounded-md text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              stats.cameraFocusMode === 'defense'
                ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                : 'tac-bar text-slate-100/85 hover:text-white hover:border-white/30'
            }`}
          >
            <Navigation
              className={`w-3.5 h-3.5 shrink-0 ${
                stats.cameraFocusMode === 'defense' ? 'text-slate-950' : 'text-slate-200'
              }`}
            />
            <span className="sm:hidden">{t.hud.focusDefenseShort}</span>
            <span className="hidden sm:inline">{t.hud.focusDefenseFull}</span>
          </button>

          {stats.cameraFocusMode !== 'none' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-clear-follow"
              onClick={(e) => {
                e.currentTarget.blur();
                onClearCameraFollow();
              }}
              title={t.hud.clearFollowTitle}
              className="tac-bar h-8 px-2 rounded-md text-[0.6875rem] text-rose-200 border-rose-400/35 hover:text-white hover:bg-rose-500/20 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" />
              <span className="hidden sm:inline">{t.hud.clearFollowBtn}</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-toggle-rings"
            aria-pressed={stats.defenseRingsVisible}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDefenseRings();
            }}
            title={t.hud.radarTitle}
            className={`tac-bar h-8 min-h-[2rem] px-2 rounded-md text-[0.6875rem] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              stats.defenseRingsVisible
                ? 'bg-white/15 text-white border-white/35'
                : 'text-slate-300/75 hover:text-white'
            }`}
          >
            <Radar className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.hud.radarBtn}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-top-view"
            onClick={(e) => {
              e.currentTarget.blur();
              onTopDownCamera();
            }}
            title={t.hud.topViewTitle}
            className="tac-bar h-8 min-h-[2rem] px-2 rounded-md text-[0.6875rem] text-slate-200/85 hover:text-white hover:border-white/30 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-slate-200" />
            <span className="hidden sm:inline">{t.hud.topViewBtn}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-reset-camera"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCamera();
            }}
            title={t.hud.resetCameraTitle}
            aria-label={t.hud.resetCameraTitle}
            className="tac-bar h-8 w-8 flex items-center justify-center rounded-md text-slate-200/85 hover:text-white hover:border-white/30 cursor-pointer transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-collapse-hud"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCollapse();
            }}
            aria-label={hudCollapsed ? t.hud.showControlsAria : t.hud.hideControlsAria}
            className="tac-bar h-8 min-h-[2rem] px-2.5 text-[0.6875rem] text-slate-200/85 hover:text-white hover:border-white/30 rounded-md flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>{t.hud.controlsBtn}</span>
              </>
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Main Compact Organized Bottom Command Dock */}
        {!hudCollapsed && (
          <nav
            aria-label={t.hud.dockAria}
            className="tac-panel pointer-events-auto max-w-full flex flex-wrap lg:flex-nowrap justify-center lg:overflow-x-auto no-scrollbar rounded-md px-1.5 py-1 items-center gap-1"
          >
            {/* Group 1: Camera Pan & Direct Target */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool(tool === 'pan' ? 'target' : 'pan');
              }}
              data-testid="tool-pan"
              aria-label={t.hud.panAria}
              title={t.hud.panTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'pan'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hud.panBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-target"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('target');
              }}
              title={t.hud.targetTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'target'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hud.targetBtn}</span>
            </button>

            <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 2: Air Defense Systems (Separated cleanly from Launchers) */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-place-battery"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('place_battery');
              }}
              onDoubleClick={() => onCycleSelectBatteryByKind('iron_dome')}
              title={t.hud.placeDomeTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'place_battery'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hud.placeDomeBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-place-s400"
              aria-label="S-400"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('place_s400');
              }}
              onDoubleClick={() => onCycleSelectBatteryByKind('s400')}
              title={t.hud.placeS400Title}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'place_s400'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Radar className="w-3.5 h-3.5 shrink-0" />
              <span>S-400</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-place-cram"
              aria-label="C-RAM"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('place_cram');
              }}
              onDoubleClick={() => onCycleSelectBatteryByKind('cram')}
              title={t.hud.placeCramTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'place_cram'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>C-RAM</span>
            </button>

            <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 3: Missile Launchers */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-place-launcher"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('place_launcher');
              }}
              onDoubleClick={() => onSelectLauncherByKind('ballistic')}
              title={t.hud.placeBallisticTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'place_launcher'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Rocket className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hud.placeBallisticBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-place-katyusha"
              aria-label={t.hud.placeKatyushaBtn}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool('place_katyusha');
              }}
              onDoubleClick={() => onSelectLauncherByKind('katyusha')}
              title={t.hud.placeKatyushaTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'place_katyusha'
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>{t.hud.placeKatyushaBtn}</span>
            </button>

            <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 4: Selection & Delete */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="tool-delete"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectTool(tool === 'delete' ? 'target' : 'delete');
              }}
              aria-label={t.hud.deleteAria}
              title={t.hud.deleteTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tool === 'delete'
                  ? 'bg-rose-600/90 text-white font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.hud.deleteBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-multi-select"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMultiSelect();
              }}
              aria-label={t.hud.multiSelectAria}
              title={t.hud.multiSelectTitle}
              className={`h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                multiSelect
                  ? 'bg-slate-100 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-100/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.hud.multiSelectBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-select-all"
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectAll();
              }}
              className="h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] sm:text-xs font-medium text-slate-100/85 hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span className="sm:hidden">{t.hud.selectAllShort}</span>
              <span className="hidden sm:inline">
                {t.hud.selectAllPrefix} ({stats.selectedLaunchersCount}/{stats.launchersCount})
              </span>
            </button>

            {stats.selectedLaunchersCount > 0 && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="btn-deselect-all"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDeselectAll();
                }}
                title={t.hud.deselectTitle}
                className="h-9 min-h-[2.25rem] px-2 rounded text-[0.6875rem] text-slate-200/85 hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {t.hud.deselectBtn}
              </button>
            )}

            <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Group 5: Salvo Timing & Fire Controls */}
            <div
              className="h-9 min-h-[2.25rem] flex items-center rounded bg-white/[0.07] border border-white/14 shrink-0"
              title={t.hud.salvoTitle}
            >
              <button
                type="button"
                tabIndex={-1}
                disabled={stats.salvoStaggerSeconds <= 0.01}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChangeSalvoStagger(Math.max(0, stats.salvoStaggerSeconds - 0.5));
                }}
                aria-label={t.hud.decreaseStaggerAria}
                className="w-6 sm:w-7 h-full flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span
                data-testid="salvo-stagger-value"
                className="px-1 text-[0.6875rem] font-mono-num text-slate-100 flex items-center gap-1 whitespace-nowrap select-none"
              >
                <Timer className="w-3 h-3 text-slate-300 shrink-0 hidden sm:inline" />
                <span>
                  {stats.salvoStaggerSeconds.toFixed(1)}{t.common.secUnit}
                </span>
              </span>
              <button
                type="button"
                tabIndex={-1}
                disabled={stats.salvoStaggerSeconds >= 3.0}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChangeSalvoStagger(Math.min(3.0, stats.salvoStaggerSeconds + 0.5));
                }}
                aria-label={t.hud.increaseStaggerAria}
                className="w-6 sm:w-7 h-full flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-fire-one"
              disabled={!canFireAny}
              onClick={(e) => {
                e.currentTarget.blur();
                onFireOne();
              }}
              title={t.hud.fireOneTitle}
              className={`h-9 min-h-[2.25rem] px-2.5 sm:px-3.5 rounded text-[0.6875rem] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                canFireAny
                  ? 'bg-slate-100 hover:bg-white active:bg-slate-200 text-slate-950 cursor-pointer shadow-sm'
                  : 'bg-white/[0.06] text-slate-400/55 cursor-not-allowed'
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span className={isAllCoolingDown ? 'font-mono-num' : ''}>
                {isSelectedCoolingDown
                  ? `${Math.ceil(stats.minSelectedCooldown)}${t.common.secUnit}`
                  : t.hud.fireOneBtn}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-fire-all"
              disabled={!canFireAny}
              onClick={(e) => {
                e.currentTarget.blur();
                onFireAll();
              }}
              title={t.hud.fireAllTitle}
              className={`h-9 min-h-[2.25rem] px-2.5 sm:px-3.5 rounded text-[0.6875rem] sm:text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                canFireAny
                  ? 'bg-rose-600/85 hover:bg-rose-500 active:bg-rose-700 text-white border border-rose-400/30 cursor-pointer shadow-sm'
                  : 'bg-white/[0.06] text-slate-400/55 cursor-not-allowed'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.hud.fireAllPrefix} ({stats.readyLaunchersCount})
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onClearMissiles();
              }}
              aria-label={t.hud.clearSkyAria}
              title={t.hud.clearSkyTitle}
              className="h-9 min-h-[2.25rem] w-8 sm:w-9 flex items-center justify-center rounded text-slate-200/85 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
};

export const HudOverlay = React.memo(
  HudOverlayInner,
  (prev, next) =>
    prev.stats === next.stats &&
    prev.lang === next.lang &&
    prev.tool === next.tool &&
    prev.multiSelect === next.multiSelect &&
    prev.muted === next.muted &&
    prev.isFullscreen === next.isFullscreen &&
    prev.hudCollapsed === next.hudCollapsed
);
