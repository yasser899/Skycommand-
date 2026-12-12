import type { BatteryKind, LauncherKind } from './physics';
import type { MapId } from './scenarioStorage';

import type { AppLanguage } from './i18n';

export interface BatterySystemMeta {
  kind: BatteryKind;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  ammoLabelAr: string;
  ammoLabelEn: string;
  rangeLabelAr: string;
  rangeLabelEn: string;
}

export interface LauncherSystemMeta {
  kind: LauncherKind;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  ammoLabelAr: string;
  ammoLabelEn: string;
}

export function getBatterySystemMeta(
  kind: BatteryKind,
  mapId: MapId = 'coastal_island'
): BatterySystemMeta {
  if (kind === 's400') {
    return {
      kind,
      nameAr: 'منظومة S-400',
      nameEn: 'S-400 System',
      roleAr: 'اعتراض بعيد المدى',
      roleEn: 'Long-Range Intercept',
      ammoLabelAr: 'صواريخ 40N6',
      ammoLabelEn: '40N6 Missiles',
      rangeLabelAr: mapId === 'middle_east' ? '٥٤ كم' : '١٧.٥ كم',
      rangeLabelEn: mapId === 'middle_east' ? '54 km' : '17.5 km',
    };
  }
  if (kind === 'cram') {
    return {
      kind,
      nameAr: 'مدفع C-RAM',
      nameEn: 'C-RAM Phalanx',
      roleAr: 'دفاع نقطي قصير المدى',
      roleEn: 'Close-In Point Defense',
      ammoLabelAr: 'ذخيرة ٢٠ ملم',
      ammoLabelEn: '20mm Rounds',
      rangeLabelAr: mapId === 'middle_east' ? '١.١٥ كم' : '٠.٥٤ كم',
      rangeLabelEn: mapId === 'middle_east' ? '1.15 km' : '0.54 km',
    };
  }
  return {
    kind: 'iron_dome',
    nameAr: 'القبة الحديدية',
    nameEn: 'Iron Dome',
    roleAr: 'دفاع جوي متوسط/قصير',
    roleEn: 'Short/Medium Air Defense',
    ammoLabelAr: 'صواريخ تامير',
    ammoLabelEn: 'Tamir Interceptors',
    rangeLabelAr: mapId === 'middle_east' ? '٤.٨ كم' : '١.٨٥ كم',
    rangeLabelEn: mapId === 'middle_east' ? '4.8 km' : '1.85 km',
  };
}

export function getLauncherSystemMeta(kind: LauncherKind): LauncherSystemMeta {
  if (kind === 'katyusha') {
    return {
      kind,
      nameAr: 'راجمة كاتيوشا BM-21',
      nameEn: 'Katyusha BM-21 MLRS',
      roleAr: 'رشقات صاروخية متوسطة',
      roleEn: 'Medium Rocket Salvo',
      ammoLabelAr: 'صاروخ ١٢٢ ملم',
      ammoLabelEn: '122mm Rockets',
    };
  }
  return {
    kind: 'ballistic',
    nameAr: 'منصة بالستية ثقيلة',
    nameEn: 'Heavy Ballistic TEL',
    roleAr: 'ضربة بعيدة المدى',
    roleEn: 'Long-Range Strike',
    ammoLabelAr: 'صاروخ بالستي',
    ammoLabelEn: 'Ballistic Missile',
  };
}

export function formatSavedTimestampAr(timestampMs: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    const d = new Date(timestampMs);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }
}

export function formatDistanceMeters(meters: number, lang: AppLanguage = 'ar'): string {
  if (!Number.isFinite(meters)) return lang === 'en' ? '0 m' : '0 م';
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${Number.isInteger(km) ? km : Number(km.toFixed(1))} ${lang === 'en' ? 'km' : 'كم'}`;
  }
  return `${Math.round(meters)} ${lang === 'en' ? 'm' : 'م'}`;
}

export function getBatteryDisplayName(kind: BatteryKind, lang: AppLanguage = 'ar'): string {
  if (lang === 'en') {
    if (kind === 's400') return 'S-400 Triumf Battery';
    if (kind === 'cram') return 'C-RAM Close-In Defense';
    return 'Iron Dome Battery';
  }
  if (kind === 's400') return 'منظومة S-400 تريومف';
  if (kind === 'cram') return 'منظومة الدفاع القريب C-RAM';
  return 'بطارية القبة الحديدية';
}

export function getBatteryStatusText(
  bat: {
    id: string;
    batteryType: BatteryKind;
    ammo: number;
    maxAmmo: number;
    reloadTimer: number;
    autoIntercept: boolean;
    radarRange: number;
    hp?: number;
    maxHp?: number;
    destroyed?: boolean;
  },
  lang: AppLanguage = 'ar'
): { label: string; tone: 'ready' | 'reload' | 'standby' | 'destroyed' } {
  if (bat.destroyed || (bat.hp !== undefined && bat.hp <= 0)) {
    return {
      label: lang === 'en' ? 'Destroyed' : 'مدمّرة',
      tone: 'destroyed',
    };
  }
  if (bat.reloadTimer > 0) {
    return {
      label:
        lang === 'en'
          ? `Reloading (${bat.reloadTimer.toFixed(1)}s)`
          : `تلقيم (${bat.reloadTimer.toFixed(1)}ث)`,
      tone: 'reload',
    };
  }
  if (!bat.autoIntercept) {
    return {
      label: lang === 'en' ? 'Manual Standby' : 'إيقاف تلقائي',
      tone: 'standby',
    };
  }
  return {
    label: lang === 'en' ? 'Ready to Intercept' : 'جاهز للاعتراض',
    tone: 'ready',
  };
}

export function getLauncherDisplayName(kind: LauncherKind, lang: AppLanguage = 'ar'): string {
  if (lang === 'en') {
    if (kind === 'katyusha') return 'Katyusha MLRS (20 Rockets)';
    return 'Ballistic Missile TEL';
  }
  if (kind === 'katyusha') return 'راجمة كتيوشا (20 صاروخ)';
  return 'منصة إطلاق بالستي';
}

export function getLauncherStatusText(
  launcher: {
    id: string;
    launcherType: LauncherKind;
    ammo: number;
    maxAmmo: number;
    fireCooldown: number;
    salvoRemaining: number;
  },
  lang: AppLanguage = 'ar'
): { label: string; tone: 'salvo' | 'cooldown' | 'ready' } {
  if (launcher.salvoRemaining > 0) {
    return {
      label:
        lang === 'en'
          ? `Salvo Active (${launcher.salvoRemaining})`
          : `رشقة جارية (${launcher.salvoRemaining})`,
      tone: 'salvo',
    };
  }
  if (launcher.fireCooldown > 0) {
    return {
      label:
        lang === 'en'
          ? `Cooldown (${launcher.fireCooldown.toFixed(1)}s)`
          : `تلقيم (${launcher.fireCooldown.toFixed(1)}ث)`,
      tone: 'cooldown',
    };
  }
  return {
    label: lang === 'en' ? 'Ready to Fire' : 'جاهز للإطلاق',
    tone: 'ready',
  };
}

export function resolveHudLayoutMetrics(width: number, height: number): {
  orientation: 'portrait' | 'landscape';
  compactPortrait: boolean;
  compactLandscape: boolean;
  defaultSection: 'launchers' | null;
} {
  const orientation = width < height ? 'portrait' : 'landscape';
  const compactPortrait = orientation === 'portrait' && width < 768;
  const compactLandscape = orientation === 'landscape' && height < 520;
  return {
    orientation,
    compactPortrait,
    compactLandscape,
    defaultSection: !compactPortrait && !compactLandscape ? 'launchers' : null,
  };
}

