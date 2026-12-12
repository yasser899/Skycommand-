import type {
  BallisticLauncher,
  BallisticMissile,
  InterceptorMissile,
  IronDomeBattery,
} from './physics';

export interface BallisticCycleItem {
  key: string;
  kind: 'missile' | 'launcher';
  subKind: 'ballistic' | 'katyusha';
  id: string;
}

export interface DefenseCycleItem {
  key: string;
  kind: 'interceptor' | 'battery';
  subKind: 's400' | 'iron_dome' | 'cram';
  id: string;
}

/**
 * Builds deterministic multi-category cycle order for offensive units & missiles:
 * 1) Active Ballistic missiles (all alive)
 * 2) Representative active Katyusha rockets (newest/lead per launcher, capped at 3 so 20-rocket salvos never bury TELs)
 * 3) Ballistic TEL launchers
 * 4) Katyusha MLRS trucks
 */
export function buildBallisticCameraCycle(
  missiles: readonly Pick<BallisticMissile, 'id' | 'launcherId' | 'missileKind' | 'alive'>[],
  launchers: readonly Pick<BallisticLauncher, 'id' | 'launcherType'>[]
): BallisticCycleItem[] {
  const ballisticMissiles: BallisticCycleItem[] = [];
  const katyushaByLauncher = new Map<string, BallisticCycleItem>();

  for (const m of missiles) {
    if (!m.alive) continue;
    if ((m.missileKind ?? 'ballistic') === 'katyusha') {
      // Keep the most recently launched rocket per Katyusha truck (overwrites older rockets cleanly)
      katyushaByLauncher.set(m.launcherId, {
        key: `missile:${m.id}`,
        kind: 'missile',
        subKind: 'katyusha',
        id: m.id,
      });
    } else {
      ballisticMissiles.push({
        key: `missile:${m.id}`,
        kind: 'missile',
        subKind: 'ballistic',
        id: m.id,
      });
    }
  }

  const katyushaMissiles = Array.from(katyushaByLauncher.values()).slice(0, 3);
  const ballisticLaunchers: BallisticCycleItem[] = [];
  const katyushaLaunchers: BallisticCycleItem[] = [];

  for (const l of launchers) {
    const isKat = (l.launcherType ?? 'ballistic') === 'katyusha';
    const item: BallisticCycleItem = {
      key: `launcher:${l.id}`,
      kind: 'launcher',
      subKind: isKat ? 'katyusha' : 'ballistic',
      id: l.id,
    };
    if (isKat) katyushaLaunchers.push(item);
    else ballisticLaunchers.push(item);
  }

  return [
    ...ballisticMissiles,
    ...katyushaMissiles,
    ...ballisticLaunchers,
    ...katyushaLaunchers,
  ];
}

/**
 * Builds deterministic multi-category cycle order for air defense units & interceptors:
 * 1) Active S-400 interceptors (up to 2)
 * 2) Active Iron Dome Tamir interceptors (up to 2)
 * 3) Iron Dome batteries
 * 4) S-400 Triumf batteries
 * 5) Centurion C-RAM turrets
 */
export function buildDefenseCameraCycle(
  interceptors: readonly Pick<InterceptorMissile, 'id' | 'kind' | 'alive'>[],
  batteries: readonly Pick<IronDomeBattery, 'id' | 'batteryType' | 'destroyed'>[]
): DefenseCycleItem[] {
  const s400Interceptors: DefenseCycleItem[] = [];
  const tamirInterceptors: DefenseCycleItem[] = [];

  for (const ic of interceptors) {
    if (!ic.alive) continue;
    if (ic.kind === 's400_40n6') {
      if (s400Interceptors.length < 2) {
        s400Interceptors.push({
          key: `interceptor:${ic.id}`,
          kind: 'interceptor',
          subKind: 's400',
          id: ic.id,
        });
      }
    } else if (tamirInterceptors.length < 2) {
      tamirInterceptors.push({
        key: `interceptor:${ic.id}`,
        kind: 'interceptor',
        subKind: 'iron_dome',
        id: ic.id,
      });
    }
  }

  const ironDomeBats: DefenseCycleItem[] = [];
  const s400Bats: DefenseCycleItem[] = [];
  const cramBats: DefenseCycleItem[] = [];

  for (const b of batteries) {
    if (b.destroyed) continue;
    const bt = b.batteryType ?? 'iron_dome';
    const item: DefenseCycleItem = {
      key: `battery:${b.id}`,
      kind: 'battery',
      subKind: bt,
      id: b.id,
    };
    if (bt === 's400') s400Bats.push(item);
    else if (bt === 'cram') cramBats.push(item);
    else ironDomeBats.push(item);
  }

  return [
    ...s400Interceptors,
    ...tamirInterceptors,
    ...ironDomeBats,
    ...s400Bats,
    ...cramBats,
  ];
}

/**
 * Steps cleanly to the next element in a camera cycle without trapping users on index 0.
 */
export function pickNextCycleItem<T extends { key: string }>(
  items: readonly T[],
  sameFocusMode: boolean,
  lastKey: string | null
): T | null {
  if (items.length === 0) return null;
  if (!sameFocusMode || !lastKey) return items[0];
  const currIdx = items.findIndex((it) => it.key === lastKey);
  if (currIdx === -1) return items[0];
  return items[(currIdx + 1) % items.length];
}
