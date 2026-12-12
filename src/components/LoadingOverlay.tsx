import React from 'react';
import { TRANSLATIONS, type AppLanguage } from '../sim/i18n';
import type { LoadingProgressState } from '../sim/loadingProgress';
import { getScenarioDefinition } from '../sim/scenarios';

interface LoadingOverlayProps {
  loading: LoadingProgressState;
  lang: AppLanguage;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ loading, lang }) => {
  const t = TRANSLATIONS[lang];
  const mapLabel =
    loading.mapId === 'middle_east'
      ? t.maps.middle_east_label
      : t.maps.coastal_island_label;
  const scenarioDef = getScenarioDefinition(loading.scenarioId);
  const scenarioTitle =
    loading.scenarioId !== 'sandbox'
      ? lang === 'ar'
        ? scenarioDef.nameAr
        : scenarioDef.nameEn
      : null;

  let phaseLabel = t.loading.preparingTheater;
  if (loading.phase === 'streaming_dem') {
    phaseLabel = t.loading.streamingDem;
  } else if (loading.phase === 'building_terrain') {
    phaseLabel = t.loading.buildingTerrain;
  } else if (loading.phase === 'warming_shaders') {
    phaseLabel = t.loading.warmingShaders;
  } else if (loading.phase === 'ready') {
    phaseLabel = t.loading.ready;
  }

  const pct = Math.max(0, Math.min(100, Math.round(loading.progress)));
  const showTilesCount =
    typeof loading.tilesTotal === 'number' &&
    loading.tilesTotal > 0 &&
    typeof loading.tilesLoaded === 'number';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={phaseLabel}
      data-testid="operation-loading-screen"
      className="fixed inset-0 z-40 flex items-center justify-center p-6 select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(15, 23, 42, 0.94) 0%, rgba(6, 9, 19, 0.98) 72%)',
      }}
    >
      <div className="w-full max-w-md px-6 py-6 rounded-md got-flyout border border-white/15 text-start animate-menu-reveal">
        <div className="flex items-center justify-between gap-3 mb-2">
          <span className="text-[0.6875rem] font-mono-num tracking-[0.2em] uppercase text-slate-300/80">
            {t.loading.kicker}
          </span>
          <span className="text-[0.6875rem] font-mono-num tracking-wider text-slate-300/75 uppercase">
            {t.brand.title}
          </span>
        </div>

        <h2 className="font-display text-2xl sm:text-[1.65rem] font-extrabold text-slate-50 leading-tight">
          {mapLabel}
        </h2>

        {scenarioTitle && (
          <div className="text-xs text-slate-200/85 mt-1">{scenarioTitle}</div>
        )}

        <div className="mt-5">
          <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
            <div
              data-testid="operation-loading-bar"
              className="h-full bg-slate-100 rounded-full transition-[width] duration-150 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
            <span
              data-testid="operation-loading-phase"
              className="text-slate-200/90 truncate"
            >
              {phaseLabel}
            </span>
            <div className="flex items-center gap-2.5 shrink-0 font-mono-num">
              {showTilesCount && (
                <span className="text-[0.6875rem] text-slate-300/75">
                  {t.loading.tilesLabel} {loading.tilesLoaded}/{loading.tilesTotal}
                </span>
              )}
              <span
                data-testid="operation-loading-pct"
                className="text-slate-50 font-bold tabular-nums"
              >
                {pct}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
