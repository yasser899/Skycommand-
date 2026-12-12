import React, { useState } from 'react';
import {
  Save,
  Trash2,
  FolderOpen,
  X,
  PlusCircle,
  Check,
  MapPin,
  Clock3,
} from 'lucide-react';
import type { SavedScenarioSlot } from '../sim/scenarioStorage';
import {
  TRANSLATIONS,
  formatSavedTimestamp,
  type AppLanguage,
} from '../sim/i18n';

interface SavedScenariosModalProps {
  slots: SavedScenarioSlot[];
  lang: AppLanguage;
  allowCreateSave: boolean;
  onSaveNew?: (customName?: string) => void;
  onLoadSlot: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onClose: () => void;
}

export const SavedScenariosModal: React.FC<SavedScenariosModalProps> = ({
  slots,
  lang,
  allowCreateSave,
  onSaveNew,
  onLoadSlot,
  onDeleteSlot,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const [nameInput, setNameInput] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveNew) return;
    onSaveNew(nameInput.trim() || undefined);
    setNameInput('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.savesModal.dialogAria}
      data-testid="saved-scenarios-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(6, 9, 19, 0.56)' }}
    >
      <div className="relative got-flyout rounded-md w-full max-w-lg overflow-hidden animate-menu-reveal flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-white/[0.03] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-slate-200" />
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-50">
              {t.savesModal.headingPrefix} ({slots.length})
            </h2>
          </div>
          <button
            type="button"
            data-testid="btn-close-saves-modal"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-8 h-8 rounded flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 text-slate-200 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save New Slot Form */}
        {allowCreateSave && onSaveNew && (
          <form
            onSubmit={handleSave}
            className="p-3.5 border-b border-white/10 bg-white/[0.02] flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={48}
              data-testid="input-scenario-name"
              placeholder={t.savesModal.namePlaceholder}
              className="flex-1 h-9 px-3 rounded text-xs sm:text-sm bg-black/35 border border-white/15 text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-white/45"
            />
            <button
              type="submit"
              data-testid="btn-create-save-slot"
              className="h-9 px-4 rounded text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-white text-slate-950 cursor-pointer shrink-0 transition-colors"
            >
              {justSaved ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t.common.saved}</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  <span>{t.savesModal.saveNewBtn}</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* Saved List */}
        <div className="p-3.5 overflow-y-auto space-y-2 flex-1">
          {slots.length === 0 ? (
            <div
              data-testid="saved-scenarios-empty"
              className="py-10 text-center text-xs sm:text-sm text-slate-300/80 rounded bg-white/[0.04] border border-white/10"
            >
              <Save className="w-6 h-6 text-slate-300/70 mx-auto mb-2" />
              <p>{t.savesModal.emptyPrimary}</p>
              <p className="text-[0.6875rem] text-slate-400 mt-1">
                {t.savesModal.emptySecondary}
              </p>
            </div>
          ) : (
            slots.map((slot) => {
              const mapLabel =
                slot.data.config.mapId === 'middle_east'
                  ? t.maps.middle_east_short
                  : t.maps.coastal_island_short;
              return (
                <div
                  key={slot.id}
                  data-testid={`saved-slot-${slot.id}`}
                  className="rounded p-3 bg-white/[0.05] hover:bg-white/[0.08] border border-white/12 flex items-center justify-between gap-2.5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs sm:text-sm text-slate-50 truncate">
                      {slot.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-slate-300/75">
                      <span className="inline-flex items-center gap-1 text-slate-200">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{mapLabel}</span>
                      </span>
                      <span className="font-mono-num">
                        {slot.data.batteries.length} {t.savesModal.defenseUnitWord} ·{' '}
                        {slot.data.launchers.length} {t.savesModal.launcherUnitWord}
                      </span>
                      <span className="font-mono-num text-slate-400 inline-flex items-center gap-1">
                        <Clock3 className="w-3 h-3 shrink-0" />
                        <span>{formatSavedTimestamp(slot.savedAt, lang)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`btn-load-slot-${slot.id}`}
                      onClick={() => onLoadSlot(slot.id)}
                      className="h-8 px-3 rounded text-xs font-bold bg-slate-100 hover:bg-white text-slate-950 cursor-pointer transition-colors"
                    >
                      {t.savesModal.loadBtn}
                    </button>
                    <button
                      type="button"
                      data-testid={`btn-delete-slot-${slot.id}`}
                      onClick={() => onDeleteSlot(slot.id)}
                      aria-label={`${t.savesModal.deleteAriaPrefix} ${slot.name}`}
                      title={t.savesModal.deleteTitle}
                      className="h-8 w-8 rounded flex items-center justify-center bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
