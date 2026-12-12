export type AppLanguage = 'en' | 'ar';

export const DEFAULT_LANGUAGE: AppLanguage = 'en';
export const LANGUAGE_STORAGE_KEY = 'skycommand_language_v1';

export const DEFAULT_UI_SCALE = 1.0;
export const MIN_UI_SCALE = 0.8;
export const MAX_UI_SCALE = 1.2;
export const UI_SCALE_STEP = 0.05;
export const UI_SCALE_STORAGE_KEY = 'skycommand_ui_scale_v1';

export function isValidLanguage(v: unknown): v is AppLanguage {
  return v === 'en' || v === 'ar';
}

export function clampUiScale(scale: number): number {
  if (!Number.isFinite(scale)) return DEFAULT_UI_SCALE;
  const clamped = Math.max(MIN_UI_SCALE, Math.min(MAX_UI_SCALE, scale));
  return Math.round(clamped * 20) / 20;
}

export function loadLanguageFromStorage(
  storage: Pick<Storage, 'getItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): AppLanguage {
  if (!storage) return DEFAULT_LANGUAGE;
  try {
    const raw = storage.getItem(LANGUAGE_STORAGE_KEY);
    return isValidLanguage(raw) ? raw : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function saveLanguageToStorage(
  lang: AppLanguage,
  storage: Pick<Storage, 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(LANGUAGE_STORAGE_KEY, lang);
    return true;
  } catch {
    return false;
  }
}

export function loadUiScaleFromStorage(
  storage: Pick<Storage, 'getItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): number {
  if (!storage) return DEFAULT_UI_SCALE;
  try {
    const raw = storage.getItem(UI_SCALE_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_SCALE;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampUiScale(parsed) : DEFAULT_UI_SCALE;
  } catch {
    return DEFAULT_UI_SCALE;
  }
}

export function saveUiScaleToStorage(
  scale: number,
  storage: Pick<Storage, 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(UI_SCALE_STORAGE_KEY, clampUiScale(scale).toFixed(2));
    return true;
  } catch {
    return false;
  }
}

export function applyLanguageToDocument(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title =
    lang === 'ar'
      ? 'SKYCOMMAND — محاكي المناورات العسكرية'
      : 'SKYCOMMAND — Military Sandbox Simulator';
}

export function applyUiScaleToDocument(scale: number): void {
  if (typeof document === 'undefined') return;
  const normalized = clampUiScale(scale);
  document.documentElement.style.fontSize = `${(16 * normalized).toFixed(2)}px`;
}

export function formatSavedTimestamp(timestampMs: number, lang: AppLanguage): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, {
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

export interface TranslationDictionary {
  brand: {
    title: string;
    subtitle: string;
    tagline: string;
  };
  common: {
    close: string;
    day: string;
    night: string;
    dynamic: string;
    on: string;
    off: string;
    saved: string;
    kmUnit: string;
    secUnit: string;
    simultaneous: string;
    language: string;
    english: string;
    arabic: string;
    menuSize: string;
    decreaseMenuSize: string;
    increaseMenuSize: string;
    resetMenuSize: string;
  };
  maps: {
    coastal_island_label: string;
    coastal_island_short: string;
    coastal_island_sub: string;
    middle_east_label: string;
    middle_east_short: string;
    middle_east_sub: string;
  };
  presets: {
    standard: string;
    extended: string;
    heavy: string;
    coastalUnitsStandard: string;
    coastalLaunchersStandard: string;
    coastalUnitsExtended: string;
    coastalLaunchersExtended: string;
    coastalUnitsHeavy: string;
    coastalLaunchersHeavy: string;
    meUnitsStandard: string;
    meLaunchersStandard: string;
    meUnitsExtended: string;
    meLaunchersExtended: string;
    meUnitsHeavy: string;
    meLaunchersHeavy: string;
  };
  graphics: {
    low: string;
    medium: string;
    high: string;
    ultra: string;
  };
  title: {
    navAria: string;
    continueOp: string;
    startNew: string;
    loadScenario: string;
    theatre: string;
    options: string;
    selectTheatreTitle: string;
    selectMapAria: string;
    countryBorders: string;
    optionsDrawerTitle: string;
    newOpTitle: string;
    selectScenario: string;
    launchOperation: string;
    autoOpeningBadge: string;
    manualSandboxBadge: string;
    scenarioAutoNote: string;
    audioSettingsTitle: string;
    sfxVolume: string;
    windAmbience: string;
    windVolume: string;
    uiClicks: string;
    timeAndLighting: string;
    unitDeployment: string;
    salvoInterval: string;
    salvoIntervalAria: string;
    graphicsQuality: string;
    bottomHint: string;
  };
  hud: {
    launchStat: string;
    interceptStat: string;
    impactStat: string;
    defenseStat: string;
    launchersStat: string;
    citiesStat: string;
    alertPrefix: string;
    toggleBordersAria: string;
    toggleBordersTitle: string;
    countryBordersBtn: string;
    savesBtnAria: string;
    savesBtnTitle: string;
    savesBtn: string;
    timeCycleAriaPrefix: string;
    enterFullscreen: string;
    exitFullscreen: string;
    muteSound: string;
    unmuteSound: string;
    pauseAria: string;
    pauseTitle: string;
    hintSelect: string;
    hintCooldownPrefix: string;
    hintDelete: string;
    hintPan: string;
    autoMode: string;
    manualMode: string;
    deleteBatteryAria: string;
    salvoActivePrefix: string;
    reloadingPrefix: string;
    readyState: string;
    focusBallisticTitle: string;
    focusBallisticShort: string;
    focusBallisticFull: string;
    focusDefenseTitle: string;
    focusDefenseShort: string;
    focusDefenseFull: string;
    clearFollowTitle: string;
    clearFollowBtn: string;
    radarTitle: string;
    radarBtn: string;
    topViewTitle: string;
    topViewBtn: string;
    resetCameraTitle: string;
    showControlsAria: string;
    hideControlsAria: string;
    controlsBtn: string;
    dockAria: string;
    panAria: string;
    panTitle: string;
    panBtn: string;
    targetTitle: string;
    targetBtn: string;
    placeDomeTitle: string;
    placeDomeBtn: string;
    placeS400Title: string;
    placeCramTitle: string;
    placeBallisticTitle: string;
    placeBallisticBtn: string;
    placeKatyushaTitle: string;
    placeKatyushaBtn: string;
    deleteAria: string;
    deleteTitle: string;
    deleteBtn: string;
    multiSelectAria: string;
    multiSelectTitle: string;
    multiSelectBtn: string;
    selectAllShort: string;
    selectAllPrefix: string;
    deselectTitle: string;
    deselectBtn: string;
    salvoTitle: string;
    decreaseStaggerAria: string;
    increaseStaggerAria: string;
    fireOneTitle: string;
    fireOneBtn: string;
    fireAllTitle: string;
    fireAllPrefix: string;
    clearSkyAria: string;
    clearSkyTitle: string;
    loadingTerrain: string;
    hpLabel: string;
    destroyedStatus: string;
    repairBtn: string;
    repairTitle: string;
    repairBatteryTitle: string;
  };
  pause: {
    dialogAria: string;
    kicker: string;
    heading: string;
    graphicsLabel: string;
    timePrefix: string;
    resume: string;
    quickSave: string;
    savedListPrefix: string;
    resetTheatre: string;
    mainMenu: string;
  };
  savesModal: {
    dialogAria: string;
    headingPrefix: string;
    namePlaceholder: string;
    saveNewBtn: string;
    emptyPrimary: string;
    emptySecondary: string;
    defenseUnitWord: string;
    launcherUnitWord: string;
    loadBtn: string;
    deleteAriaPrefix: string;
    deleteTitle: string;
  };
  loading: {
    kicker: string;
    preparingTheater: string;
    streamingDem: string;
    buildingTerrain: string;
    warmingShaders: string;
    ready: string;
    tilesLabel: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationDictionary> = {
  en: {
    brand: {
      title: 'SKYCOMMAND',
      subtitle: 'MILITARY SANDBOX SIMULATOR',
      tagline: 'CREATE · COMMAND · SIMULATE',
    },
    common: {
      close: 'Close',
      day: 'Day',
      night: 'Night',
      dynamic: 'Dynamic',
      on: 'On',
      off: 'Off',
      saved: 'Saved',
      kmUnit: 'km',
      secUnit: 's',
      simultaneous: 'Sync',
      language: 'Language',
      english: 'English',
      arabic: 'العربية',
      menuSize: 'Menu Size',
      decreaseMenuSize: 'Decrease menu size',
      increaseMenuSize: 'Increase menu size',
      resetMenuSize: 'Reset menu size to 100%',
    },
    maps: {
      coastal_island_label: 'Coastal Island',
      coastal_island_short: 'Coastal Island',
      coastal_island_sub: '88×88 km Tactical Theater',
      middle_east_label: 'Greater Middle East',
      middle_east_short: 'Middle East',
      middle_east_sub: 'Real 3D Elevation Terrain',
    },
    presets: {
      standard: 'Standard',
      extended: 'Extended',
      heavy: 'Heavy',
      coastalUnitsStandard: '2 Dome · 1 S-400',
      coastalLaunchersStandard: '3 Launchers',
      coastalUnitsExtended: '3 Dome · 2 S-400',
      coastalLaunchersExtended: '5 Launchers',
      coastalUnitsHeavy: '4 Dome · 3 S-400',
      coastalLaunchersHeavy: '10 Launchers',
      meUnitsStandard: '2 Dome · 1 S-400',
      meLaunchersStandard: '3 Launchers',
      meUnitsExtended: '3 Dome · 3 S-400',
      meLaunchersExtended: '6 Launchers',
      meUnitsHeavy: '5 Dome · 5 S-400',
      meLaunchersHeavy: '10 Launchers',
    },
    graphics: {
      low: 'Low',
      medium: 'Balanced',
      high: 'High',
      ultra: 'Ultra',
    },
    title: {
      navAria: 'Main Menu',
      continueOp: 'Continue',
      startNew: 'New Operation',
      loadScenario: 'Saved Scenarios',
      theatre: 'Theater',
      options: 'Settings & Graphics',
      selectTheatreTitle: 'Select Theater of Operations',
      selectMapAria: 'Map Selection',
      countryBorders: 'Country Borders & Names',
      optionsDrawerTitle: 'Scenario, Audio & Graphics',
      newOpTitle: 'New Operation Setup',
      selectScenario: 'Operation Scenario',
      launchOperation: 'Launch Operation',
      autoOpeningBadge: 'AUTO WAVE 1',
      manualSandboxBadge: 'MANUAL',
      scenarioAutoNote: 'Wave 1 launches automatically once on entry; all subsequent strikes are manual.',
      audioSettingsTitle: 'Audio & Wind Ambience',
      sfxVolume: 'Effects Volume',
      windAmbience: 'Ambient Wind',
      windVolume: 'Wind Volume',
      uiClicks: 'UI Click Sounds',
      timeAndLighting: 'Time & Lighting',
      unitDeployment: 'Unit Deployment',
      salvoInterval: 'Salvo Stagger Interval',
      salvoIntervalAria: 'Salvo Stagger Interval',
      graphicsQuality: 'Graphics Quality',
      bottomHint: 'Enter: Launch · Drag & Scroll in-game to control camera',
    },
    hud: {
      launchStat: 'Launches',
      interceptStat: 'Intercepts',
      impactStat: 'Impacts',
      defenseStat: 'Defense',
      launchersStat: 'Launchers',
      citiesStat: 'Cities',
      alertPrefix: 'Alert:',
      toggleBordersAria: 'Toggle country borders and names',
      toggleBordersTitle: 'Country Borders & Names (Toggle)',
      countryBordersBtn: 'Borders',
      savesBtnAria: 'Saved Scenarios',
      savesBtnTitle: 'Save & Load Scenarios',
      savesBtn: 'Saves',
      timeCycleAriaPrefix: 'Time:',
      enterFullscreen: 'Fullscreen',
      exitFullscreen: 'Exit Fullscreen',
      muteSound: 'Mute Audio',
      unmuteSound: 'Unmute Audio',
      pauseAria: 'Pause',
      pauseTitle: 'Pause & Save Scenario (Esc)',
      hintSelect: 'Click map to launch directly, or select a launcher to target',
      hintCooldownPrefix: 'Reloading launcher',
      hintDelete: 'Click any launcher or defense unit to remove it',
      hintPan: 'Drag screen to pan and orbit freely',
      autoMode: 'Auto',
      manualMode: 'Manual',
      deleteBatteryAria: 'Delete selected battery',
      salvoActivePrefix: 'Salvo',
      reloadingPrefix: 'Reload',
      readyState: 'Ready',
      focusBallisticTitle: 'Cycle camera across missiles & launchers',
      focusBallisticShort: 'Missiles',
      focusBallisticFull: 'Missiles & Launchers',
      focusDefenseTitle: 'Cycle camera across air defenses & interceptors',
      focusDefenseShort: 'Defense',
      focusDefenseFull: 'Defense & Intercept',
      clearFollowTitle: 'Unlock camera follow',
      clearFollowBtn: 'Unlock',
      radarTitle: 'Toggle radar coverage rings',
      radarBtn: 'Radar',
      topViewTitle: 'Top-down tactical view',
      topViewBtn: 'Top View',
      resetCameraTitle: 'Reset camera position',
      showControlsAria: 'Show command dock',
      hideControlsAria: 'Hide command dock',
      controlsBtn: 'Controls',
      dockAria: 'Simulation Tools',
      panAria: 'Pan Camera',
      panTitle: 'Pan Camera Only (8)',
      panBtn: 'Pan',
      targetTitle: 'Target & Launch (1)',
      targetBtn: 'Target',
      placeDomeTitle: 'Deploy Iron Dome Battery (2)',
      placeDomeBtn: 'Dome',
      placeS400Title: 'Deploy Long-Range S-400 Battery (3)',
      placeCramTitle: 'Deploy C-RAM Point Defense (4)',
      placeBallisticTitle: 'Deploy Ballistic TEL (5)',
      placeBallisticBtn: 'Ballistic',
      placeKatyushaTitle: 'Deploy Katyusha MLRS (6)',
      placeKatyushaBtn: 'Katyusha',
      deleteAria: 'Delete Unit',
      deleteTitle: 'Delete Unit from Map (7)',
      deleteBtn: 'Delete',
      multiSelectAria: 'Multi-Select',
      multiSelectTitle: 'Select multiple launchers',
      multiSelectBtn: 'Multi',
      selectAllShort: 'All',
      selectAllPrefix: 'All',
      deselectTitle: 'Clear Selection',
      deselectBtn: 'Clear',
      salvoTitle: 'Delay between salvo launches',
      decreaseStaggerAria: 'Decrease salvo interval',
      increaseStaggerAria: 'Increase salvo interval',
      fireOneTitle: 'Fire single missile per click (F)',
      fireOneBtn: 'Fire (1)',
      fireAllTitle: 'Fire all ready launchers as salvo',
      fireAllPrefix: 'All',
      clearSkyAria: 'Clear Sky',
      clearSkyTitle: 'Clear missiles & reload units',
      loadingTerrain: 'Loading Middle East terrain...',
      hpLabel: 'HP',
      destroyedStatus: 'Destroyed',
      repairBtn: 'Repair',
      repairTitle: 'Repair all damaged cities & air defenses',
      repairBatteryTitle: 'Repair & restore battery',
    },
    pause: {
      dialogAria: 'Paused',
      kicker: 'SKYCOMMAND · OPS CENTER',
      heading: 'Operations & Settings',
      graphicsLabel: 'Graphics Quality',
      timePrefix: 'Time:',
      resume: 'Resume Operations',
      quickSave: 'Quick Save',
      savedListPrefix: 'Saves',
      resetTheatre: 'Reset Theater',
      mainMenu: 'Main Menu',
    },
    savesModal: {
      dialogAria: 'Manage Saved Scenarios',
      headingPrefix: 'Saved Scenarios',
      namePlaceholder: 'New scenario name (optional)...',
      saveNewBtn: 'Save Scenario',
      emptyPrimary: 'No saved scenarios yet.',
      emptySecondary: 'Save your current battlefield anytime and resume later even after closing.',
      defenseUnitWord: 'defense',
      launcherUnitWord: 'launchers',
      loadBtn: 'Load',
      deleteAriaPrefix: 'Delete',
      deleteTitle: 'Delete scenario',
    },
    loading: {
      kicker: 'THEATER DEPLOYMENT',
      preparingTheater: 'Loading elevation & satellite data...',
      streamingDem: 'Streaming regional terrain tiles...',
      buildingTerrain: 'Building 3D terrain mesh & deploying units...',
      warmingShaders: 'Initializing lighting & shaders...',
      ready: 'Theater Ready',
      tilesLabel: 'Sectors',
    },
  },
  ar: {
    brand: {
      title: 'SKYCOMMAND',
      subtitle: 'MILITARY SANDBOX SIMULATOR',
      tagline: 'CREATE · COMMAND · SIMULATE',
    },
    common: {
      close: 'إغلاق',
      day: 'نهار',
      night: 'ليل',
      dynamic: 'ديناميكي',
      on: 'مفعّل',
      off: 'مخفي',
      saved: 'تم الحفظ',
      kmUnit: 'كم',
      secUnit: 'ث',
      simultaneous: 'متزامن',
      language: 'اللغة',
      english: 'English',
      arabic: 'العربية',
      menuSize: 'حجم القوائم',
      decreaseMenuSize: 'تصغير القوائم',
      increaseMenuSize: 'تكبير القوائم',
      resetMenuSize: 'إعادة حجم القوائم إلى 100%',
    },
    maps: {
      coastal_island_label: 'الجزيرة الساحلية',
      coastal_island_short: 'الجزيرة الساحلية',
      coastal_island_sub: 'مسرح عمليات 88×88 كم',
      middle_east_label: 'الشرق الأوسط الكبرى',
      middle_east_short: 'الشرق الأوسط',
      middle_east_sub: 'خريطة تضاريس 3D حقيقية',
    },
    presets: {
      standard: 'قياسي',
      extended: 'موسّع',
      heavy: 'مكثّف',
      coastalUnitsStandard: '٢ قبة + ١ S400',
      coastalLaunchersStandard: '٣ منصات',
      coastalUnitsExtended: '٣ قبب + ٢ S400',
      coastalLaunchersExtended: '٥ منصات',
      coastalUnitsHeavy: '٤ قبب + ٣ S400',
      coastalLaunchersHeavy: '١٠ منصات',
      meUnitsStandard: '٢ قبة + ١ S400',
      meLaunchersStandard: '٣ منصات',
      meUnitsExtended: '٣ قبب + ٣ S400',
      meLaunchersExtended: '٦ منصات',
      meUnitsHeavy: '٥ قبب + ٥ S400',
      meLaunchersHeavy: '١٠ منصات',
    },
    graphics: {
      low: 'منخفض',
      medium: 'متوازن',
      high: 'عالي',
      ultra: 'فائق',
    },
    title: {
      navAria: 'القائمة الرئيسية',
      continueOp: 'استئناف العملية',
      startNew: 'بدء عملية جديدة',
      loadScenario: 'تحميل سيناريو',
      theatre: 'مسرح العمليات',
      options: 'الإعدادات والرسومات',
      selectTheatreTitle: 'اختيار مسرح العمليات',
      selectMapAria: 'اختيار الخريطة',
      countryBorders: 'حدود الدول وأسماؤها',
      optionsDrawerTitle: 'إعدادات السيناريو والصوت والرسومات',
      newOpTitle: 'إعداد عملية جديدة',
      selectScenario: 'اختيار السيناريو',
      launchOperation: 'بدء العملية',
      autoOpeningBadge: 'موجة افتتاحية',
      manualSandboxBadge: 'يدوي',
      scenarioAutoNote: 'في السيناريوهات، تنطلق الموجة الأولى تلقائياً مرة واحدة عند الدخول ثم تصبح الإطلاقات يدوية.',
      audioSettingsTitle: 'الصوت والرياح المحيطة',
      sfxVolume: 'صوت المؤثرات',
      windAmbience: 'صوت الرياح في الخلفية',
      windVolume: 'مستوى صوت الرياح',
      uiClicks: 'أصوات نقر الواجهة',
      timeAndLighting: 'الوقت والإضاءة',
      unitDeployment: 'انتشار الوحدات',
      salvoInterval: 'الفاصل الزمني بين الرشقات',
      salvoIntervalAria: 'فرق توقيت الرشقات',
      graphicsQuality: 'جودة الرسومات والأداء',
      bottomHint: 'Enter: بدء · السحب والعجلة أثناء اللعب للتحكم بالكاميرا',
    },
    hud: {
      launchStat: 'إطلاق',
      interceptStat: 'اعتراض',
      impactStat: 'إصابات',
      defenseStat: 'دفاع',
      launchersStat: 'منصات',
      citiesStat: 'المدن',
      alertPrefix: 'إنذار:',
      toggleBordersAria: 'إظهار أو إخفاء حدود الدول وأسمائها',
      toggleBordersTitle: 'حدود الدول وأسمائها (إظهار / إخفاء فوري)',
      countryBordersBtn: 'حدود الدول',
      savesBtnAria: 'السيناريوهات المحفوظة',
      savesBtnTitle: 'حفظ وتحميل السيناريوهات',
      savesBtn: 'المحفوظات',
      timeCycleAriaPrefix: 'التوقيت:',
      enterFullscreen: 'ملء الشاشة',
      exitFullscreen: 'إنهاء ملء الشاشة',
      muteSound: 'كتم الصوت',
      unmuteSound: 'تشغيل الصوت',
      pauseAria: 'إيقاف مؤقت',
      pauseTitle: 'إيقاف مؤقت وحفظ السيناريو (Esc)',
      hintSelect: 'اضغط على أي موقع في الخريطة للإطلاق المباشر، أو حدد منصة للتوجيه',
      hintCooldownPrefix: 'إعادة تلقيم المنصة',
      hintDelete: 'اضغط على أي منصة (بالستي / كتيوشا) أو دفاع (قبة / S-400 / C-RAM) لحذفها',
      hintPan: 'اسحب الشاشة لتحريك الخريطة والتنقل بحرية',
      autoMode: 'تلقائي',
      manualMode: 'يدوي',
      deleteBatteryAria: 'حذف البطارية المختارة',
      salvoActivePrefix: 'رشقة',
      reloadingPrefix: 'تلقيم',
      readyState: 'جاهز',
      focusBallisticTitle: 'التنقل السلس بين الصواريخ والمنصات',
      focusBallisticShort: 'صواريخ',
      focusBallisticFull: 'صواريخ ومنصات',
      focusDefenseTitle: 'التنقل السلس بين الدفاعات الجوية والاعتراض',
      focusDefenseShort: 'دفاع',
      focusDefenseFull: 'دفاع واعتراض',
      clearFollowTitle: 'إلغاء متابعة الكاميرا',
      clearFollowBtn: 'فك التتبع',
      radarTitle: 'إظهار أو إخفاء دوائر مدى الرادار',
      radarBtn: 'الرادار',
      topViewTitle: 'منظور علوي للخريطة',
      topViewBtn: 'علوي',
      resetCameraTitle: 'إعادة موضع الكاميرا',
      showControlsAria: 'إظهار شريط التحكم',
      hideControlsAria: 'إخفاء شريط التحكم',
      controlsBtn: 'التحكم',
      dockAria: 'أدوات المحاكاة',
      panAria: 'تحريك الشاشة',
      panTitle: 'تحريك الشاشة فقط (8)',
      panBtn: 'تحريك',
      targetTitle: 'توجيه وإطلاق (1)',
      targetBtn: 'توجيه',
      placeDomeTitle: 'نشر بطارية القبة الحديدية (2)',
      placeDomeBtn: 'قبة',
      placeS400Title: 'نشر منظومة S-400 بعيدة المدى (3)',
      placeCramTitle: 'نشر مدفع الدفاع القريب C-RAM (4)',
      placeBallisticTitle: 'نشر منصة إطلاق بالستية (5)',
      placeBallisticBtn: 'بالستي',
      placeKatyushaTitle: 'نشر راجمة كتيوشا 20 صاروخاً (6)',
      placeKatyushaBtn: 'كتيوشا',
      deleteAria: 'حذف',
      deleteTitle: 'حذف وحدة من الخريطة (7)',
      deleteBtn: 'حذف',
      multiSelectAria: 'تحديد متعدد',
      multiSelectTitle: 'تحديد أكثر من منصة',
      multiSelectBtn: 'متعدد',
      selectAllShort: 'الكل',
      selectAllPrefix: 'الكل',
      deselectTitle: 'إلغاء التحديد',
      deselectBtn: 'إلغاء',
      salvoTitle: 'الفاصل الزمني بين إطلاق الصواريخ',
      decreaseStaggerAria: 'تقليل فرق التوقيت',
      increaseStaggerAria: 'زيادة فرق التوقيت',
      fireOneTitle: 'إطلاق صاروخ واحد مع كل ضغطة (F)',
      fireOneBtn: 'إطلاق (١)',
      fireAllTitle: 'إطلاق جميع المنصات الجاهزة كرشقة',
      fireAllPrefix: 'الكل',
      clearSkyAria: 'تنظيف السماء',
      clearSkyTitle: 'تنظيف السماء وإعادة التلقيم',
      loadingTerrain: 'جاري تحميل تضاريس الشرق الأوسط...',
      hpLabel: 'الحالة',
      destroyedStatus: 'مدمرة',
      repairBtn: 'إصلاح',
      repairTitle: 'إصلاح جميع الدفاعات والمدن المتضررة',
      repairBatteryTitle: 'إصلاح وإعادة تشغيل البطارية',
    },
    pause: {
      dialogAria: 'إيقاف مؤقت',
      kicker: 'SKYCOMMAND · مركز العمليات',
      heading: 'إعدادات العمليات والواجهة',
      graphicsLabel: 'جودة الرسوميات',
      timePrefix: 'التوقيت:',
      resume: 'استئناف العمليات',
      quickSave: 'حفظ سريع',
      savedListPrefix: 'المحفوظات',
      resetTheatre: 'إعادة ضبط المسرح',
      mainMenu: 'القائمة الرئيسية',
    },
    savesModal: {
      dialogAria: 'إدارة السيناريوهات المحفوظة',
      headingPrefix: 'السيناريوهات المحفوظة',
      namePlaceholder: 'اسم السيناريو الجديد (اختياري)...',
      saveNewBtn: 'حفظ سيناريو جديد',
      emptyPrimary: 'لا توجد سيناريوهات محفوظة حالياً.',
      emptySecondary: 'يمكنك حفظ الوضع الحالي في أي وقت والعودة إليه لاحقاً حتى بعد إغلاق اللعبة.',
      defenseUnitWord: 'دفاع',
      launcherUnitWord: 'منصة',
      loadBtn: 'تحميل',
      deleteAriaPrefix: 'حذف',
      deleteTitle: 'حذف السيناريو',
    },
    loading: {
      kicker: 'تجهيز مسرح العمليات',
      preparingTheater: 'جاري تحميل بيانات الارتفاع والأقمار الصناعية...',
      streamingDem: 'جاري تحميل قطاعات التضاريس عالية الدقة...',
      buildingTerrain: 'بناء شبكة التضاريس ونشر الوحدات...',
      warmingShaders: 'تهيئة الإضاءة والمؤثرات الرسومية...',
      ready: 'مسرح العمليات جاهز',
      tilesLabel: 'القطاعات',
    },
  },
};
