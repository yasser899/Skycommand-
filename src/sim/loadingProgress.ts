import {
  ME_FULL_H,
  ME_FULL_W,
  ME_HALF_X,
  ME_HALF_Z,
  ME_LAT_MAX,
  ME_LAT_MIN,
  ME_LON_MAX,
  ME_LON_MIN,
  ME_TILE_RES,
  ME_TILES_X,
  ME_TILES_Y,
  worldToLatLon,
} from './middleEast';
import type { MapId } from './scenarioStorage';
import type { ScenarioId } from './scenarios';

export type LoadingPhase =
  | 'preparing_theater'
  | 'streaming_dem'
  | 'building_terrain'
  | 'warming_shaders'
  | 'ready';

export interface LoadingProgressState {
  phase: LoadingPhase;
  progress: number;
  tilesLoaded?: number;
  tilesTotal?: number;
  mapId: MapId;
  scenarioId: ScenarioId;
}

export interface RegionalTileCoord {
  tx: number;
  ty: number;
}

const PHASE_RANGES: Record<LoadingPhase, readonly [number, number]> = {
  preparing_theater: [5, 35],
  streaming_dem: [35, 72],
  building_terrain: [72, 90],
  warming_shaders: [90, 99],
  ready: [100, 100],
};

export function computeLoadingPercent(
  phase: LoadingPhase,
  phaseFraction = 0,
  previousProgress = 0
): number {
  if (phase === 'ready') return 100;
  const [start, end] = PHASE_RANGES[phase];
  const f = Number.isFinite(phaseFraction) ? Math.max(0, Math.min(1, phaseFraction)) : 0;
  const pct = Math.round(start + (end - start) * f);
  return Math.max(Math.min(99, previousProgress), Math.min(99, pct));
}

export function worldPointToRegionalTileCoord(x: number, z: number): RegionalTileCoord {
  const clampedX = Math.max(-ME_HALF_X + 100, Math.min(ME_HALF_X - 100, x));
  const clampedZ = Math.max(-ME_HALF_Z + 100, Math.min(ME_HALF_Z - 100, z));
  const ll = worldToLatLon(clampedX, clampedZ);
  const uLon = Math.max(0, Math.min(1, (ll.lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
  const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - ll.lat) / (ME_LAT_MAX - ME_LAT_MIN)));
  const tx = Math.min(ME_TILES_X - 1, Math.max(0, Math.floor((uLon * (ME_FULL_W - 1)) / (ME_TILE_RES - 1))));
  const ty = Math.min(ME_TILES_Y - 1, Math.max(0, Math.floor((uLat * (ME_FULL_H - 1)) / (ME_TILE_RES - 1))));
  return { tx, ty };
}

export function computeUniqueRegionalTileCoords(
  focalPoint: { x: number; z: number },
  secondaryPoints: readonly { x: number; z: number }[] = [],
  primaryRadius = 1,
  maxTiles = 20
): RegionalTileCoord[] {
  const seen = new Set<string>();
  const result: RegionalTileCoord[] = [];

  const addTile = (tx: number, ty: number) => {
    if (tx < 0 || tx >= ME_TILES_X || ty < 0 || ty >= ME_TILES_Y) return;
    if (result.length >= maxTiles) return;
    const key = `${tx},${ty}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ tx, ty });
  };

  const center = worldPointToRegionalTileCoord(focalPoint.x, focalPoint.z);
  addTile(center.tx, center.ty);

  for (let ring = 1; ring <= primaryRadius; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        addTile(center.tx + dx, center.ty + dy);
      }
    }
  }

  for (let i = 0; i < secondaryPoints.length; i++) {
    if (result.length >= maxTiles) break;
    const c = worldPointToRegionalTileCoord(secondaryPoints[i].x, secondaryPoints[i].z);
    addTile(c.tx, c.ty);
  }

  return result;
}
