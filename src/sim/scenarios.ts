import { latLonToWorld, getMiddleEastPresetDeployment } from './middleEast';
import type { BatteryKind, LauncherKind } from './physics';
import { getBattlefieldPresetDeployment, type BattlefieldPreset, type MapId } from './scenarioStorage';

export type ScenarioId =
  | 'sandbox'
  | 'lebanon_iran_israel'
  | 'northern_katyusha'
  | 'iran_ballistic_shield'
  | 'gulf_shield';

export interface ScenarioBatteryPlacement {
  x: number;
  z: number;
  batteryType: BatteryKind;
}

export interface ScenarioLauncherPlacement {
  x: number;
  z: number;
  launcherType: LauncherKind;
  targetX?: number;
  targetZ?: number;
}

export interface ScenarioWavePlan {
  initialDelaySec: number;
  waveIntervalSec: number;
  katyushaTargets: { x: number; z: number }[];
  ballisticTargets: { x: number; z: number }[];
}

export interface ScenarioDefinition {
  id: ScenarioId;
  mapId: MapId | 'any';
  nameEn: string;
  nameAr: string;
  tagEn: string;
  tagAr: string;
  descEn: string;
  descAr: string;
  hasWaves: boolean;
  focusCenter?: { x: number; z: number };
  focusOffset?: { x: number; y: number; z: number };
  wavePlan: ScenarioWavePlan | null;
}

export function isValidScenarioId(v: unknown): v is ScenarioId {
  return (
    v === 'sandbox' ||
    v === 'lebanon_iran_israel' ||
    v === 'northern_katyusha' ||
    v === 'iran_ballistic_shield' ||
    v === 'gulf_shield'
  );
}

// Anchors verified on dry land using Middle East WGS84 coordinates
const PT_TEL_AVIV = latLonToWorld(32.0853, 34.84);
const PT_JERUSALEM = latLonToWorld(31.7683, 35.2137);
const PT_HAIFA = latLonToWorld(32.78, 35.08);
const PT_BEERSHEBA = latLonToWorld(31.2529, 34.7915);
const PT_GALILEE = latLonToWorld(32.92, 35.34);

const PT_LEB_BINT_JBEIL = latLonToWorld(33.24, 35.42);
const PT_LEB_MARJAYOUN = latLonToWorld(33.33, 35.60);
const PT_LEB_TYRE_HILLS = latLonToWorld(33.21, 35.30);
const PT_LEB_NABATIEH = latLonToWorld(33.38, 35.48);

const PT_IRAN_KERMANSHAH = latLonToWorld(34.31, 47.07);
const PT_IRAN_KHORRAMABAD = latLonToWorld(33.48, 48.35);
const PT_IRAN_ISFAHAN = latLonToWorld(32.65, 51.67);
const PT_IRAN_SHIRAZ = latLonToWorld(29.59, 52.58);
const PT_IRAN_TABRIZ = latLonToWorld(38.08, 46.29);

const PT_RIYADH = latLonToWorld(24.7136, 46.6753);
const PT_KHARJ = latLonToWorld(24.15, 47.30);
const PT_DAMMAM = latLonToWorld(26.40, 50.08);
const PT_KUWAIT = latLonToWorld(29.24, 47.92);
const PT_DOHA = latLonToWorld(25.27, 51.45);
const PT_ABU_DHABI = latLonToWorld(24.34, 54.62);
const PT_ASIR = latLonToWorld(18.22, 42.50);
const PT_SANAA = latLonToWorld(15.3694, 44.1910);
const PT_EMPTY_QUARTER = latLonToWorld(22.10, 48.20);
const PT_KAT_GULF = latLonToWorld(25.60, 48.30);

export const SCENARIO_DEFINITIONS: readonly ScenarioDefinition[] = [
  {
    id: 'sandbox',
    mapId: 'any',
    nameEn: 'Free Sandbox',
    nameAr: 'لعب حر بدون سيناريو',
    tagEn: 'SANDBOX',
    tagAr: 'وضع حر',
    descEn: 'Full manual command — deploy defenses and launch salvos freely.',
    descAr: 'تحكم يدوي كامل لنشر الدفاعات وإطلاق الصواريخ بحرية دون موجات تلقائية.',
    hasWaves: false,
    wavePlan: null,
  },
  {
    id: 'lebanon_iran_israel',
    mapId: 'middle_east',
    nameEn: 'Lebanon & Iran vs Israel',
    nameAr: 'لبنان وإيران ضد إسرائيل',
    tagEn: 'MULTI-FRONT',
    tagAr: 'جبهتان',
    descEn: 'South Lebanon Katyusha barrages combined with Iranian ballistic missile waves vs layered Iron Dome, C-RAM & S-400.',
    descAr: 'رشقات كاتيوشا من جنوب لبنان بالتزامن مع صواريخ بالستية من إيران ضد القبة الحديدية وC-RAM وS-400.',
    hasWaves: true,
    focusCenter: { x: PT_TEL_AVIV.x + 120, z: PT_TEL_AVIV.z - 220 },
    focusOffset: { x: -1250, y: 1150, z: 1450 },
    wavePlan: {
      initialDelaySec: 1.6,
      waveIntervalSec: 17.5,
      katyushaTargets: [PT_HAIFA, PT_GALILEE, PT_TEL_AVIV],
      ballisticTargets: [PT_TEL_AVIV, PT_JERUSALEM, PT_HAIFA, PT_BEERSHEBA],
    },
  },
  {
    id: 'northern_katyusha',
    mapId: 'middle_east',
    nameEn: 'Northern Katyusha Barrage',
    nameAr: 'رشقات الكاتيوشا الشمالية',
    tagEn: 'ROCKET SALVO',
    tagAr: 'قصف صاروخي',
    descEn: 'High-tempo BM-21 Katyusha rocket salvos from Southern Lebanon against Haifa, Galilee & Tel Aviv.',
    descAr: 'موجات مكثفة من راجمات الكاتيوشا من جنوب لبنان نحو حيفا والجليل وتل أبيب.',
    hasWaves: true,
    focusCenter: { x: PT_HAIFA.x + 120, z: PT_HAIFA.z - 280 },
    focusOffset: { x: -1150, y: 880, z: 1200 },
    wavePlan: {
      initialDelaySec: 1.4,
      waveIntervalSec: 13.0,
      katyushaTargets: [PT_HAIFA, PT_GALILEE, PT_TEL_AVIV],
      ballisticTargets: [PT_HAIFA, PT_TEL_AVIV],
    },
  },
  {
    id: 'iran_ballistic_shield',
    mapId: 'middle_east',
    nameEn: 'Iran Ballistic Shield',
    nameAr: 'درع الصواريخ البالستية (إيران)',
    tagEn: 'LONG RANGE',
    tagAr: 'بعيد المدى',
    descEn: 'Multi-stage heavy ballistic missile waves launched from Iran intercepted high in the stratosphere.',
    descAr: 'موجات صواريخ بالستية ثقيلة متعددة المراحل من إيران يتم اعتراضها في الطبقات العليا.',
    hasWaves: true,
    focusCenter: { x: PT_TEL_AVIV.x + 400, z: PT_TEL_AVIV.z },
    focusOffset: { x: -2400, y: 2200, z: 2600 },
    wavePlan: {
      initialDelaySec: 1.5,
      waveIntervalSec: 19.0,
      katyushaTargets: [PT_HAIFA],
      ballisticTargets: [PT_TEL_AVIV, PT_JERUSALEM, PT_BEERSHEBA, PT_HAIFA],
    },
  },
  {
    id: 'gulf_shield',
    mapId: 'middle_east',
    nameEn: 'Arabian Gulf Shield',
    nameAr: 'درع الخليج العربي',
    tagEn: 'REGIONAL',
    tagAr: 'إقليمي',
    descEn: 'Coordinated regional defense of Riyadh, Kuwait, Doha & Abu Dhabi against multi-axis strikes.',
    descAr: 'دفاع إقليمي مشترك لحماية الرياض والكويت والدوحة وأبوظبي ضد ضربات متعددة المحاور.',
    hasWaves: true,
    focusCenter: { x: PT_RIYADH.x + 120, z: PT_RIYADH.z - 80 },
    focusOffset: { x: -1650, y: 1250, z: 1650 },
    wavePlan: {
      initialDelaySec: 1.8,
      waveIntervalSec: 18.0,
      katyushaTargets: [PT_RIYADH, PT_DAMMAM],
      ballisticTargets: [PT_RIYADH, PT_KUWAIT, PT_DOHA, PT_ABU_DHABI],
    },
  },
];

export function getScenarioDefinition(scenarioId: ScenarioId): ScenarioDefinition {
  return SCENARIO_DEFINITIONS.find((s) => s.id === scenarioId) ?? SCENARIO_DEFINITIONS[0];
}

export function getScenarioDeployment(
  scenarioId: ScenarioId,
  mapId: MapId,
  preset: BattlefieldPreset
): {
  batteries: ScenarioBatteryPlacement[];
  launchers: ScenarioLauncherPlacement[];
} {
  if (scenarioId === 'sandbox' || mapId !== 'middle_east') {
    const dep =
      mapId === 'middle_east'
        ? getMiddleEastPresetDeployment(preset)
        : getBattlefieldPresetDeployment(preset);
    return {
      batteries: dep.batteries.map((b) => ({
        x: b.x,
        z: b.z,
        batteryType: b.batteryType ?? 'iron_dome',
      })),
      launchers: dep.launchers.map((l) => ({
        x: l.x,
        z: l.z,
        launcherType: l.launcherType ?? 'ballistic',
      })),
    };
  }

  if (scenarioId === 'lebanon_iran_israel') {
    return {
      batteries: [
        { x: PT_TEL_AVIV.x + 65, z: PT_TEL_AVIV.z - 45, batteryType: 'iron_dome' },
        { x: PT_TEL_AVIV.x - 85, z: PT_TEL_AVIV.z + 75, batteryType: 'cram' },
        { x: PT_TEL_AVIV.x + 180, z: PT_TEL_AVIV.z + 120, batteryType: 's400' },
        { x: PT_HAIFA.x + 55, z: PT_HAIFA.z + 40, batteryType: 'iron_dome' },
        { x: PT_HAIFA.x - 70, z: PT_HAIFA.z - 55, batteryType: 'cram' },
        { x: PT_JERUSALEM.x + 60, z: PT_JERUSALEM.z - 50, batteryType: 'iron_dome' },
        { x: PT_JERUSALEM.x - 140, z: PT_JERUSALEM.z + 110, batteryType: 's400' },
        { x: PT_BEERSHEBA.x, z: PT_BEERSHEBA.z, batteryType: 'iron_dome' },
      ],
      launchers: [
        // Lebanon Katyusha MLRS units
        {
          x: PT_LEB_BINT_JBEIL.x,
          z: PT_LEB_BINT_JBEIL.z,
          launcherType: 'katyusha',
          targetX: PT_HAIFA.x,
          targetZ: PT_HAIFA.z,
        },
        {
          x: PT_LEB_MARJAYOUN.x,
          z: PT_LEB_MARJAYOUN.z,
          launcherType: 'katyusha',
          targetX: PT_GALILEE.x,
          targetZ: PT_GALILEE.z,
        },
        {
          x: PT_LEB_TYRE_HILLS.x,
          z: PT_LEB_TYRE_HILLS.z,
          launcherType: 'katyusha',
          targetX: PT_TEL_AVIV.x,
          targetZ: PT_TEL_AVIV.z,
        },
        // Iran Ballistic TELs
        {
          x: PT_IRAN_KERMANSHAH.x,
          z: PT_IRAN_KERMANSHAH.z,
          launcherType: 'ballistic',
          targetX: PT_TEL_AVIV.x,
          targetZ: PT_TEL_AVIV.z,
        },
        {
          x: PT_IRAN_KHORRAMABAD.x,
          z: PT_IRAN_KHORRAMABAD.z,
          launcherType: 'ballistic',
          targetX: PT_JERUSALEM.x,
          targetZ: PT_JERUSALEM.z,
        },
        {
          x: PT_IRAN_ISFAHAN.x,
          z: PT_IRAN_ISFAHAN.z,
          launcherType: 'ballistic',
          targetX: PT_BEERSHEBA.x,
          targetZ: PT_BEERSHEBA.z,
        },
      ],
    };
  }

  if (scenarioId === 'northern_katyusha') {
    return {
      batteries: [
        { x: PT_HAIFA.x + 60, z: PT_HAIFA.z - 40, batteryType: 'iron_dome' },
        { x: PT_HAIFA.x - 75, z: PT_HAIFA.z + 65, batteryType: 'cram' },
        { x: PT_GALILEE.x, z: PT_GALILEE.z, batteryType: 'iron_dome' },
        { x: PT_TEL_AVIV.x + 70, z: PT_TEL_AVIV.z - 50, batteryType: 'iron_dome' },
        { x: PT_TEL_AVIV.x - 80, z: PT_TEL_AVIV.z + 65, batteryType: 'cram' },
      ],
      launchers: [
        {
          x: PT_LEB_BINT_JBEIL.x,
          z: PT_LEB_BINT_JBEIL.z,
          launcherType: 'katyusha',
          targetX: PT_HAIFA.x,
          targetZ: PT_HAIFA.z,
        },
        {
          x: PT_LEB_MARJAYOUN.x,
          z: PT_LEB_MARJAYOUN.z,
          launcherType: 'katyusha',
          targetX: PT_GALILEE.x,
          targetZ: PT_GALILEE.z,
        },
        {
          x: PT_LEB_TYRE_HILLS.x,
          z: PT_LEB_TYRE_HILLS.z,
          launcherType: 'katyusha',
          targetX: PT_HAIFA.x,
          targetZ: PT_HAIFA.z,
        },
        {
          x: PT_LEB_NABATIEH.x,
          z: PT_LEB_NABATIEH.z,
          launcherType: 'katyusha',
          targetX: PT_TEL_AVIV.x,
          targetZ: PT_TEL_AVIV.z,
        },
      ],
    };
  }

  if (scenarioId === 'iran_ballistic_shield') {
    return {
      batteries: [
        { x: PT_TEL_AVIV.x + 95, z: PT_TEL_AVIV.z - 60, batteryType: 's400' },
        { x: PT_TEL_AVIV.x - 70, z: PT_TEL_AVIV.z + 70, batteryType: 'iron_dome' },
        { x: PT_JERUSALEM.x + 80, z: PT_JERUSALEM.z - 50, batteryType: 's400' },
        { x: PT_JERUSALEM.x - 65, z: PT_JERUSALEM.z + 60, batteryType: 'iron_dome' },
        { x: PT_HAIFA.x + 60, z: PT_HAIFA.z + 45, batteryType: 'iron_dome' },
        { x: PT_BEERSHEBA.x, z: PT_BEERSHEBA.z, batteryType: 's400' },
      ],
      launchers: [
        {
          x: PT_IRAN_KERMANSHAH.x,
          z: PT_IRAN_KERMANSHAH.z,
          launcherType: 'ballistic',
          targetX: PT_TEL_AVIV.x,
          targetZ: PT_TEL_AVIV.z,
        },
        {
          x: PT_IRAN_KHORRAMABAD.x,
          z: PT_IRAN_KHORRAMABAD.z,
          launcherType: 'ballistic',
          targetX: PT_JERUSALEM.x,
          targetZ: PT_JERUSALEM.z,
        },
        {
          x: PT_IRAN_ISFAHAN.x,
          z: PT_IRAN_ISFAHAN.z,
          launcherType: 'ballistic',
          targetX: PT_BEERSHEBA.x,
          targetZ: PT_BEERSHEBA.z,
        },
        {
          x: PT_IRAN_SHIRAZ.x,
          z: PT_IRAN_SHIRAZ.z,
          launcherType: 'ballistic',
          targetX: PT_TEL_AVIV.x,
          targetZ: PT_TEL_AVIV.z,
        },
        {
          x: PT_IRAN_TABRIZ.x,
          z: PT_IRAN_TABRIZ.z,
          launcherType: 'ballistic',
          targetX: PT_HAIFA.x,
          targetZ: PT_HAIFA.z,
        },
      ],
    };
  }

  // 'gulf_shield'
  return {
    batteries: [
      { x: PT_RIYADH.x + 110, z: PT_RIYADH.z - 75, batteryType: 'iron_dome' },
      { x: PT_RIYADH.x - 140, z: PT_RIYADH.z + 100, batteryType: 'cram' },
      { x: PT_KHARJ.x, z: PT_KHARJ.z, batteryType: 's400' },
      { x: PT_DAMMAM.x - 120, z: PT_DAMMAM.z + 70, batteryType: 'iron_dome' },
      { x: PT_KUWAIT.x - 110, z: PT_KUWAIT.z + 75, batteryType: 'iron_dome' },
      { x: PT_DOHA.x - 85, z: PT_DOHA.z + 60, batteryType: 'iron_dome' },
      { x: PT_ABU_DHABI.x - 110, z: PT_ABU_DHABI.z + 110, batteryType: 's400' },
    ],
    launchers: [
      {
        x: PT_ASIR.x,
        z: PT_ASIR.z,
        launcherType: 'ballistic',
        targetX: PT_RIYADH.x,
        targetZ: PT_RIYADH.z,
      },
      {
        x: PT_SANAA.x,
        z: PT_SANAA.z,
        launcherType: 'ballistic',
        targetX: PT_RIYADH.x,
        targetZ: PT_RIYADH.z,
      },
      {
        x: PT_EMPTY_QUARTER.x,
        z: PT_EMPTY_QUARTER.z,
        launcherType: 'ballistic',
        targetX: PT_ABU_DHABI.x,
        targetZ: PT_ABU_DHABI.z,
      },
      {
        x: PT_IRAN_SHIRAZ.x,
        z: PT_IRAN_SHIRAZ.z,
        launcherType: 'ballistic',
        targetX: PT_DOHA.x,
        targetZ: PT_DOHA.z,
      },
      {
        x: PT_KAT_GULF.x,
        z: PT_KAT_GULF.z,
        launcherType: 'katyusha',
        targetX: PT_DAMMAM.x,
        targetZ: PT_DAMMAM.z,
      },
    ],
  };
}
