import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLoadingPercent,
  computeUniqueRegionalTileCoords,
  worldPointToRegionalTileCoord,
} from './loadingProgress';
import { ME_RIYADH_CENTER, ME_TILES_X, ME_TILES_Y } from './middleEast';

test('computeLoadingPercent maps real loading stages monotonically up to 100', () => {
  const p1 = computeLoadingPercent('preparing_theater', 0.5, 0);
  assert.equal(p1, 20);

  const p2 = computeLoadingPercent('streaming_dem', 0.5, p1);
  assert.ok(p2 > p1 && p2 < 72);

  // Never regresses below previousProgress before ready
  const pNoRegress = computeLoadingPercent('preparing_theater', 0.1, p2);
  assert.equal(pNoRegress, p2);

  const p3 = computeLoadingPercent('building_terrain', 1.0, p2);
  assert.equal(p3, 90);

  const p4 = computeLoadingPercent('warming_shaders', 1.0, p3);
  assert.equal(p4, 99);

  assert.equal(computeLoadingPercent('ready', 0, p4), 100);
});

test('computeUniqueRegionalTileCoords deduplicates and bounds focal + secondary DEM tiles', () => {
  const center = worldPointToRegionalTileCoord(ME_RIYADH_CENTER.x, ME_RIYADH_CENTER.z);
  assert.ok(center.tx >= 0 && center.tx < ME_TILES_X);
  assert.ok(center.ty >= 0 && center.ty < ME_TILES_Y);

  const tiles = computeUniqueRegionalTileCoords(
    ME_RIYADH_CENTER,
    [
      ME_RIYADH_CENTER,
      { x: ME_RIYADH_CENTER.x + 8000, z: ME_RIYADH_CENTER.z - 6000 },
      { x: -12000, z: 4000 },
    ],
    1,
    16
  );

  assert.ok(tiles.length >= 9 && tiles.length <= 16);
  assert.deepEqual(tiles[0], center);

  const keys = new Set(tiles.map((t) => `${t.tx},${t.ty}`));
  assert.equal(keys.size, tiles.length);
  for (const t of tiles) {
    assert.ok(t.tx >= 0 && t.tx < ME_TILES_X);
    assert.ok(t.ty >= 0 && t.ty < ME_TILES_Y);
  }
});
