import type { DefendedZone, Vec3 } from './terrain';
import type { BattlefieldDeployment, BattlefieldPreset } from './scenarioStorage';

export const ME_LON_MIN = 21.0;
export const ME_LON_MAX = 66.0;
export const ME_LAT_MIN = 10.0;
export const ME_LAT_MAX = 43.5;

export const ME_LON_CENTER = (ME_LON_MIN + ME_LON_MAX) * 0.5; // 43.5°E
export const ME_LAT_CENTER = (ME_LAT_MIN + ME_LAT_MAX) * 0.5; // 26.75°N

export const ME_SIM_UNITS_PER_KM = 32; // 1 sim unit = 31.25 m
export const ME_COS_LAT0 = Math.cos((ME_LAT_CENTER * Math.PI) / 180);
export const ME_DEG_LON_TO_SIM = 111.3195 * ME_COS_LAT0 * ME_SIM_UNITS_PER_KM;
export const ME_DEG_LAT_TO_SIM = 111.0 * ME_SIM_UNITS_PER_KM;

export const ME_HALF_X = ((ME_LON_MAX - ME_LON_MIN) * 0.5) * ME_DEG_LON_TO_SIM;
export const ME_HALF_Z = ((ME_LAT_MAX - ME_LAT_MIN) * 0.5) * ME_DEG_LAT_TO_SIM;
export const ME_QUAD_HALF = Math.max(ME_HALF_X, ME_HALF_Z);

export const ME_OVERVIEW_W = 768;
export const ME_OVERVIEW_H = 640;
export const ME_TILES_X = 8;
export const ME_TILES_Y = 6;
export const ME_TILE_RES = 256;
export const ME_FULL_W = ME_TILES_X * (ME_TILE_RES - 1) + 1; // 2041
export const ME_FULL_H = ME_TILES_Y * (ME_TILE_RES - 1) + 1; // 1531

export const ME_MAX_LOD_DEPTH = 5;
export const ME_SEA_LEVEL = 0;

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  return {
    x: (lon - ME_LON_CENTER) * ME_DEG_LON_TO_SIM,
    z: -(lat - ME_LAT_CENTER) * ME_DEG_LAT_TO_SIM,
  };
}

export function worldToLatLon(x: number, z: number): { lat: number; lon: number } {
  return {
    lon: ME_LON_CENTER + x / ME_DEG_LON_TO_SIM,
    lat: ME_LAT_CENTER - z / ME_DEG_LAT_TO_SIM,
  };
}

export function clampMeWorldX(x: number): number {
  return Math.max(-ME_HALF_X, Math.min(ME_HALF_X, x));
}

export function clampMeWorldZ(z: number): number {
  return Math.max(-ME_HALF_Z, Math.min(ME_HALF_Z, z));
}

export function elevationMetersToSimY(
  elevMeters: number,
  isOcean: boolean,
  isLake: boolean
): number {
  if (isOcean) {
    // True GEBCO seabed depth scaled smoothly so shallow Persian Gulf vs deep Gulf of Oman/Red Sea show clearly
    const depth = Math.max(0.5, -elevMeters);
    return -Math.min(185, Math.pow(depth, 0.7) * 0.65);
  }
  if (elevMeters >= 0) {
    // High-relief continental mountains (~505 sim units at Damavand, ~375 at Zagros, ~70 at Riyadh plateau)
    return Math.pow(elevMeters, 0.96) * 0.148;
  }
  // Inland below-sea-level basins (Dead Sea -415m, Qattara -133m, Caspian -28m) stay dry/inland, not flooded to y=0 ocean
  if (isLake) {
    return Math.max(-44, elevMeters * 0.095);
  }
  return Math.max(-38, elevMeters * 0.095);
}

export interface DemSample {
  elevMeters: number;
  simY: number;
  isOcean: boolean;
  isLake: boolean;
  riverIntensity: number; // 0..7
  riparianGreen: number;  // 0..7
  vegetation: number;     // 0..15 continuous bilinear satellite vegetation index
  biomeId: number;        // compatibility rounded index
  aridity: number;        // 0..15 continuous bilinear desert aridity/sand index
}

/**
 * Dual-tier Middle East Geospatial Store:
 * - Overview DEM (768x640, 1.96 MB) provides immediate 100% continental coverage.
 * - Regional Tile Pyramid (8x6 = 48 tiles @ 256x256, 256 KB each) streams high-res DEM chunks
 *   lazily around the camera with an LRU memory cache.
 */
export class MiddleEastDemStore {
  private overviewBuf: Uint8Array | null = null;
  private overviewView: DataView | null = null;

  private tileCache = new Map<string, { buf: Uint8Array; view: DataView }>();
  private loadingKeys = new Set<string>();
  private queuedKeys = new Set<string>();
  private tileQueue: { tx: number; ty: number; baseDir: string }[] = [];
  private retryCounts = new Map<string, number>();
  private failedKeys = new Set<string>();
  private maxCachedTiles = 48;
  private maxConcurrentTiles = 6;
  private maxTileRetries = 2;
  private onTileLoadedCb: ((tx: number, ty: number) => void) | null = null;
  private onOverviewLoadedCb: (() => void) | null = null;
  private fetcher: typeof fetch;

  constructor(fetcher: typeof fetch = (...args) => globalThis.fetch(...args)) {
    this.fetcher = fetcher;
  }

  public setCallbacks(
    onOverviewLoaded: (() => void) | null,
    onTileLoaded: ((tx: number, ty: number) => void) | null
  ): void {
    this.onOverviewLoadedCb = onOverviewLoaded;
    this.onTileLoadedCb = onTileLoaded;
  }

  public isOverviewReady(): boolean {
    return this.overviewBuf !== null;
  }

  public getCachedRegionalTileCount(): number {
    return this.tileCache.size;
  }

  public getPendingTileCount(): number {
    return this.loadingKeys.size + this.tileQueue.length;
  }

  public clearFailedTiles(): void {
    this.failedKeys.clear();
    this.retryCounts.clear();
  }

  public setOverviewBuffer(buffer: ArrayBuffer): void {
    this.overviewBuf = new Uint8Array(buffer);
    this.overviewView = new DataView(
      this.overviewBuf.buffer,
      this.overviewBuf.byteOffset,
      this.overviewBuf.byteLength
    );
    this.onOverviewLoadedCb?.();
  }

  public putRegionalTileBuffer(tx: number, ty: number, buffer: ArrayBuffer): void {
    const key = `${tx}_${ty}`;
    if (this.tileCache.has(key)) {
      this.tileCache.delete(key);
    } else if (this.tileCache.size >= this.maxCachedTiles) {
      const oldest = this.tileCache.keys().next().value;
      if (oldest !== undefined) this.tileCache.delete(oldest);
    }
    const buf = new Uint8Array(buffer);
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.tileCache.set(key, { buf, view });
    this.loadingKeys.delete(key);
    this.queuedKeys.delete(key);
    this.retryCounts.delete(key);
    this.failedKeys.delete(key);
  }

  public async loadOverview(baseUrl = '/assets/me/me_overview.bin'): Promise<boolean> {
    if (this.overviewBuf) return true;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await this.fetcher(baseUrl);
        if (res.ok) {
          const ab = await res.arrayBuffer();
          if (ab.byteLength >= ME_OVERVIEW_W * ME_OVERVIEW_H * 4) {
            this.setOverviewBuffer(ab);
            return true;
          }
        }
      } catch {
        // Retry transiently failed asset fetch
      }
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 220 * (attempt + 1)));
      }
    }
    return false;
  }

  public requestTile(tx: number, ty: number, baseDir = '/assets/me/tiles'): void {
    if (tx < 0 || tx >= ME_TILES_X || ty < 0 || ty >= ME_TILES_Y) return;
    const key = `${tx}_${ty}`;
    if (this.tileCache.has(key)) {
      // Touch LRU
      const val = this.tileCache.get(key)!;
      this.tileCache.delete(key);
      this.tileCache.set(key, val);
      return;
    }
    if (this.loadingKeys.has(key) || this.queuedKeys.has(key) || this.failedKeys.has(key)) return;
    this.queuedKeys.add(key);
    this.tileQueue.push({ tx, ty, baseDir });
    this.drainTileQueue();
  }

  private drainTileQueue(): void {
    while (this.loadingKeys.size < this.maxConcurrentTiles && this.tileQueue.length > 0) {
      const next = this.tileQueue.shift()!;
      const key = `${next.tx}_${next.ty}`;
      this.queuedKeys.delete(key);
      if (this.tileCache.has(key) || this.loadingKeys.has(key) || this.failedKeys.has(key)) {
        continue;
      }
      this.loadingKeys.add(key);

      void this.fetcher(`${next.baseDir}/r_${next.tx}_${next.ty}.bin`)
        .then((res) => {
          if (!res.ok) throw new Error('tile fetch failed');
          return res.arrayBuffer();
        })
        .then((ab) => {
          this.putRegionalTileBuffer(next.tx, next.ty, ab);
          this.onTileLoadedCb?.(next.tx, next.ty);
          this.drainTileQueue();
        })
        .catch(() => {
          this.loadingKeys.delete(key);
          const tries = this.retryCounts.get(key) ?? 0;
          if (tries < this.maxTileRetries) {
            this.retryCounts.set(key, tries + 1);
            setTimeout(() => {
              if (!this.tileCache.has(key) && !this.loadingKeys.has(key) && !this.queuedKeys.has(key)) {
                this.queuedKeys.add(key);
                this.tileQueue.push(next);
                this.drainTileQueue();
              }
            }, 220 * (tries + 1));
          } else {
            this.failedKeys.add(key);
          }
          this.drainTileQueue();
        });
    }
  }

  public hasRegionalTile(tx: number, ty: number): boolean {
    return this.tileCache.has(`${tx}_${ty}`);
  }

  public hasRegionalTileFailed(tx: number, ty: number): boolean {
    return this.failedKeys.has(`${tx}_${ty}`);
  }

  public clearTileCache(): void {
    this.tileCache.clear();
    this.loadingKeys.clear();
    this.queuedKeys.clear();
    this.tileQueue.length = 0;
    this.retryCounts.clear();
    this.failedKeys.clear();
  }

  private bilinearSampleGridInto(
    buf: Uint8Array,
    view: DataView,
    stride: number,
    gx: number,
    gy: number,
    out: DemSample
  ): DemSample {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const i00 = (iy * stride + ix) * 4;
    const i10 = i00 + 4;
    const i01 = i00 + stride * 4;
    const i11 = i01 + 4;

    const e00 = view.getInt16(i00, true);
    const e10 = view.getInt16(i10, true);
    const e01 = view.getInt16(i01, true);
    const e11 = view.getInt16(i11, true);
    const elevMeters =
      (e00 * (1 - fx) + e10 * fx) * (1 - fy) + (e01 * (1 - fx) + e11 * fx) * fy;

    const nx = fx >= 0.5 ? ix + 1 : ix;
    const ny = fy >= 0.5 ? iy + 1 : iy;
    const nOff = (ny * stride + nx) * 4;
    const feat = buf[nOff + 2];

    const isOcean = (feat & 1) !== 0;
    const isLake = (feat & 2) !== 0;

    // Smooth river intensity across bilinear neighborhood so river channels render smoothly
    const r00 = (buf[i00 + 2] >> 2) & 7;
    const r10 = (buf[i10 + 2] >> 2) & 7;
    const r01 = (buf[i01 + 2] >> 2) & 7;
    const r11 = (buf[i11 + 2] >> 2) & 7;
    const riverIntensity =
      (r00 * (1 - fx) + r10 * fx) * (1 - fy) + (r01 * (1 - fx) + r11 * fx) * fy;

    const g00 = (buf[i00 + 2] >> 5) & 7;
    const g10 = (buf[i10 + 2] >> 5) & 7;
    const g01 = (buf[i01 + 2] >> 5) & 7;
    const g11 = (buf[i11 + 2] >> 5) & 7;
    const riparianGreen =
      (g00 * (1 - fx) + g10 * fx) * (1 - fy) + (g01 * (1 - fx) + g11 * fx) * fy;

    // Continuous bilinear vegetation & aridity (zero discrete square/cell jumps)
    const v00 = buf[i00 + 3] & 15;
    const v10 = buf[i10 + 3] & 15;
    const v01 = buf[i01 + 3] & 15;
    const v11 = buf[i11 + 3] & 15;
    const vegetation =
      (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;

    const a00 = (buf[i00 + 3] >> 4) & 15;
    const a10 = (buf[i10 + 3] >> 4) & 15;
    const a01 = (buf[i01 + 3] >> 4) & 15;
    const a11 = (buf[i11 + 3] >> 4) & 15;
    const aridity =
      (a00 * (1 - fx) + a10 * fx) * (1 - fy) + (a01 * (1 - fx) + a11 * fx) * fy;

    const simY = elevationMetersToSimY(elevMeters, isOcean, isLake);

    out.elevMeters = elevMeters;
    out.simY = simY;
    out.isOcean = isOcean;
    out.isLake = isLake;
    out.riverIntensity = riverIntensity;
    out.riparianGreen = riparianGreen;
    out.vegetation = vegetation;
    out.biomeId = Math.round(vegetation);
    out.aridity = aridity;
    return out;
  }

  public sampleAtLatLonInto(
    lat: number,
    lon: number,
    preferRegional = true,
    out: DemSample
  ): DemSample {
    const uLon = Math.max(0, Math.min(1, (lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
    const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - lat) / (ME_LAT_MAX - ME_LAT_MIN)));

    if (preferRegional) {
      const fxFull = uLon * (ME_FULL_W - 1);
      const fyFull = uLat * (ME_FULL_H - 1);
      const tx = Math.min(ME_TILES_X - 1, Math.floor(fxFull / (ME_TILE_RES - 1)));
      const ty = Math.min(ME_TILES_Y - 1, Math.floor(fyFull / (ME_TILE_RES - 1)));
      const tile = this.tileCache.get(`${tx}_${ty}`);
      if (tile) {
        const lx = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fxFull - tx * (ME_TILE_RES - 1)));
        const ly = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fyFull - ty * (ME_TILE_RES - 1)));
        return this.bilinearSampleGridInto(tile.buf, tile.view, ME_TILE_RES, lx, ly, out);
      }
    }

    if (!this.overviewBuf || !this.overviewView) {
      out.elevMeters = 0;
      out.simY = 0;
      out.isOcean = false;
      out.isLake = false;
      out.riverIntensity = 0;
      out.riparianGreen = 0;
      out.vegetation = 0;
      out.biomeId = 0;
      out.aridity = 6;
      return out;
    }

    const ox = Math.max(0, Math.min(ME_OVERVIEW_W - 1 - 1e-4, uLon * (ME_OVERVIEW_W - 1)));
    const oy = Math.max(0, Math.min(ME_OVERVIEW_H - 1 - 1e-4, uLat * (ME_OVERVIEW_H - 1)));
    return this.bilinearSampleGridInto(this.overviewBuf, this.overviewView, ME_OVERVIEW_W, ox, oy, out);
  }

  public sampleAtLatLon(lat: number, lon: number, preferRegional = true): DemSample {
    return this.sampleAtLatLonInto(lat, lon, preferRegional, {
      elevMeters: 0,
      simY: 0,
      isOcean: false,
      isLake: false,
      riverIntensity: 0,
      riparianGreen: 0,
      vegetation: 0,
      biomeId: 0,
      aridity: 6,
    });
  }

  public sampleAtWorldInto(
    x: number,
    z: number,
    preferRegional = true,
    out: DemSample
  ): DemSample {
    const lon = ME_LON_CENTER + x / ME_DEG_LON_TO_SIM;
    const lat = ME_LAT_CENTER - z / ME_DEG_LAT_TO_SIM;
    return this.sampleAtLatLonInto(lat, lon, preferRegional, out);
  }

  public sampleAtWorld(x: number, z: number, preferRegional = true): DemSample {
    const lon = ME_LON_CENTER + x / ME_DEG_LON_TO_SIM;
    const lat = ME_LAT_CENTER - z / ME_DEG_LAT_TO_SIM;
    return this.sampleAtLatLon(lat, lon, preferRegional);
  }

  public getTerrainHeight(x: number, z: number): number {
    if (Math.abs(x) > ME_HALF_X || Math.abs(z) > ME_HALF_Z) return -45;
    const lon = ME_LON_CENTER + x / ME_DEG_LON_TO_SIM;
    const lat = ME_LAT_CENTER - z / ME_DEG_LAT_TO_SIM;
    const uLon = Math.max(0, Math.min(1, (lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
    const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - lat) / (ME_LAT_MAX - ME_LAT_MIN)));

    let buf: Uint8Array | null = null;
    let view: DataView | null = null;
    let stride = 0;
    let gx = 0;
    let gy = 0;

    const fxFull = uLon * (ME_FULL_W - 1);
    const fyFull = uLat * (ME_FULL_H - 1);
    const tx = Math.min(ME_TILES_X - 1, Math.floor(fxFull / (ME_TILE_RES - 1)));
    const ty = Math.min(ME_TILES_Y - 1, Math.floor(fyFull / (ME_TILE_RES - 1)));
    const tile = this.tileCache.get(`${tx}_${ty}`);
    if (tile) {
      buf = tile.buf;
      view = tile.view;
      stride = ME_TILE_RES;
      gx = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fxFull - tx * (ME_TILE_RES - 1)));
      gy = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fyFull - ty * (ME_TILE_RES - 1)));
    } else if (this.overviewBuf && this.overviewView) {
      buf = this.overviewBuf;
      view = this.overviewView;
      stride = ME_OVERVIEW_W;
      gx = Math.max(0, Math.min(ME_OVERVIEW_W - 1 - 1e-4, uLon * (ME_OVERVIEW_W - 1)));
      gy = Math.max(0, Math.min(ME_OVERVIEW_H - 1 - 1e-4, uLat * (ME_OVERVIEW_H - 1)));
    } else {
      return 0;
    }

    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const i00 = (iy * stride + ix) * 4;
    const i10 = i00 + 4;
    const i01 = i00 + stride * 4;
    const i11 = i01 + 4;

    const e00 = view.getInt16(i00, true);
    const e10 = view.getInt16(i10, true);
    const e01 = view.getInt16(i01, true);
    const e11 = view.getInt16(i11, true);
    const elevMeters =
      (e00 * (1 - fx) + e10 * fx) * (1 - fy) + (e01 * (1 - fx) + e11 * fx) * fy;

    const nx = fx >= 0.5 ? ix + 1 : ix;
    const ny = fy >= 0.5 ? iy + 1 : iy;
    const feat = buf[(ny * stride + nx) * 4 + 2];
    const isOcean = (feat & 1) !== 0;
    const isLake = (feat & 2) !== 0;
    return elevationMetersToSimY(elevMeters, isOcean, isLake);
  }

  public isValidLandPoint(x: number, z: number): boolean {
    if (Math.abs(x) > ME_HALF_X - 180 || Math.abs(z) > ME_HALF_Z - 180) return false;
    const lon = ME_LON_CENTER + x / ME_DEG_LON_TO_SIM;
    const lat = ME_LAT_CENTER - z / ME_DEG_LAT_TO_SIM;
    const uLon = Math.max(0, Math.min(1, (lon - ME_LON_MIN) / (ME_LON_MAX - ME_LON_MIN)));
    const uLat = Math.max(0, Math.min(1, (ME_LAT_MAX - lat) / (ME_LAT_MAX - ME_LAT_MIN)));

    let buf: Uint8Array | null = null;
    let stride = 0;
    let gx = 0;
    let gy = 0;

    const fxFull = uLon * (ME_FULL_W - 1);
    const fyFull = uLat * (ME_FULL_H - 1);
    const tx = Math.min(ME_TILES_X - 1, Math.floor(fxFull / (ME_TILE_RES - 1)));
    const ty = Math.min(ME_TILES_Y - 1, Math.floor(fyFull / (ME_TILE_RES - 1)));
    const tile = this.tileCache.get(`${tx}_${ty}`);
    if (tile) {
      buf = tile.buf;
      stride = ME_TILE_RES;
      gx = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fxFull - tx * (ME_TILE_RES - 1)));
      gy = Math.max(0, Math.min(ME_TILE_RES - 1 - 1e-4, fyFull - ty * (ME_TILE_RES - 1)));
    } else if (this.overviewBuf) {
      buf = this.overviewBuf;
      stride = ME_OVERVIEW_W;
      gx = Math.max(0, Math.min(ME_OVERVIEW_W - 1 - 1e-4, uLon * (ME_OVERVIEW_W - 1)));
      gy = Math.max(0, Math.min(ME_OVERVIEW_H - 1 - 1e-4, uLat * (ME_OVERVIEW_H - 1)));
    } else {
      return true;
    }

    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const nx = gx - ix >= 0.5 ? ix + 1 : ix;
    const ny = gy - iy >= 0.5 ? iy + 1 : iy;
    const feat = buf[(ny * stride + nx) * 4 + 2];
    return (feat & 3) === 0;
  }

  public getTerrainNormal(x: number, z: number): Vec3 {
    const eps = 64.0;
    const hL = this.getTerrainHeight(x - eps, z);
    const hR = this.getTerrainHeight(x + eps, z);
    const hD = this.getTerrainHeight(x, z - eps);
    const hU = this.getTerrainHeight(x, z + eps);
    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  public getTerrainSlope(x: number, z: number): number {
    const n = this.getTerrainNormal(x, z);
    return Math.max(0, 1 - n.y);
  }

  public sampleFootprintGround(
    x: number,
    z: number,
    radius: number
  ): { centerY: number; minY: number; maxY: number; avgY: number; normal: Vec3 } {
    const centerY = this.getTerrainHeight(x, z);
    const h1 = this.getTerrainHeight(x + radius, z);
    const h2 = this.getTerrainHeight(x - radius, z);
    const h3 = this.getTerrainHeight(x, z + radius);
    const h4 = this.getTerrainHeight(x, z - radius);
    const minY = Math.min(centerY, h1, h2, h3, h4);
    const maxY = Math.max(centerY, h1, h2, h3, h4);
    const avgY = (centerY * 2 + h1 + h2 + h3 + h4) / 6;
    const nx = h2 - h1;
    const ny = 2 * radius;
    const nz = h4 - h3;
    const len = Math.hypot(nx, ny, nz) || 1;
    return {
      centerY,
      minY,
      maxY,
      avgY,
      normal: { x: nx / len, y: ny / len, z: nz / len },
    };
  }
}

export const middleEastDemStore = new MiddleEastDemStore();

// Strategic Middle East regional hubs positioned accurately using WGS84 lat/lon coordinates
function makeMeZone(
  id: DefendedZone['id'],
  nameAr: string,
  nameEn: string,
  kind: DefendedZone['kind'],
  lat: number,
  lon: number,
  radius: number,
  defenseRadius: number
): DefendedZone {
  const { x, z } = latLonToWorld(lat, lon);
  return { id, nameAr, nameEn, kind, x, z, radius, defenseRadius };
}

export const ME_RIYADH_CENTER = latLonToWorld(24.7136, 46.6753);

export const ME_DEFENDED_ZONES: readonly DefendedZone[] = [
  makeMeZone('city_capital', 'الرياض', 'Riyadh', 'city', 24.7136, 46.6753, 520, 2600),
  makeMeZone('harbor_port', 'الكويت', 'Kuwait City', 'harbor', 29.24, 47.92, 420, 2200),
  makeMeZone('south_town', 'عمّان', 'Amman', 'town', 31.9454, 35.9284, 420, 2200),
  makeMeZone('east_town', 'أبوظبي', 'Abu Dhabi', 'city', 24.34, 54.62, 460, 2400),
  makeMeZone('airbase', 'بغداد', 'Baghdad', 'city', 33.3152, 44.3661, 500, 2500),
  makeMeZone('north_town', 'دمشق', 'Damascus', 'town', 33.5138, 36.2765, 420, 2200),
  makeMeZone('east_frontier', 'القاهرة', 'Cairo', 'city', 30.0444, 31.2357, 520, 2600),
  makeMeZone('tel_aviv', 'تل أبيب', 'Tel Aviv', 'city', 32.0853, 34.84, 460, 2400),
  makeMeZone('jerusalem', 'القدس', 'Jerusalem', 'city', 31.7683, 35.2137, 440, 2200),
  makeMeZone('haifa', 'حيفا', 'Haifa', 'harbor', 32.78, 35.08, 380, 2000),
  makeMeZone('beersheba', 'بئر السبع', 'Beersheba', 'town', 31.2529, 34.7915, 380, 2000),
  makeMeZone('beirut', 'بيروت', 'Beirut', 'harbor', 33.86, 35.58, 420, 2200),
  makeMeZone('tehran', 'طهران', 'Tehran', 'city', 35.6892, 51.3890, 520, 2600),
  makeMeZone('isfahan', 'أصفهان', 'Isfahan', 'city', 32.6546, 51.6680, 420, 2200),
  makeMeZone('shiraz', 'شيراز', 'Shiraz', 'town', 29.5918, 52.5837, 390, 2000),
  makeMeZone('ankara', 'أنقرة', 'Ankara', 'city', 39.9334, 32.8597, 500, 2500),
  makeMeZone('istanbul', 'إسطنبول', 'Istanbul', 'city', 41.04, 29.08, 480, 2400),
  makeMeZone('doha', 'الدوحة', 'Doha', 'harbor', 25.27, 51.45, 400, 2100),
  makeMeZone('manama', 'المنامة والدمام', 'Manama & Dammam', 'harbor', 26.40, 50.08, 360, 1900),
  makeMeZone('muscat', 'مسقط', 'Muscat', 'harbor', 23.54, 58.36, 420, 2100),
  makeMeZone('sanaa', 'صنعاء', 'Sanaa', 'city', 15.3694, 44.1910, 450, 2200),
  makeMeZone('jeddah', 'جدة', 'Jeddah', 'harbor', 21.54, 39.28, 440, 2200),
  makeMeZone('khartoum', 'الخرطوم', 'Khartoum', 'city', 15.5007, 32.5599, 460, 2300),
  makeMeZone('basra', 'البصرة', 'Basra', 'harbor', 30.5085, 47.7804, 400, 2000),
  makeMeZone('mecca', 'مكة المكرمة', 'Mecca', 'city', 21.4225, 39.8262, 430, 2100),
  makeMeZone('medina', 'المدينة المنورة', 'Medina', 'city', 24.4672, 39.6157, 430, 2100),
  makeMeZone('tabuk', 'تبوك', 'Tabuk', 'town', 28.3835, 36.5662, 380, 1950),
  makeMeZone('dubai', 'دبي', 'Dubai', 'city', 25.14, 55.34, 460, 2300),
  makeMeZone('alexandria', 'الإسكندرية', 'Alexandria', 'harbor', 31.14, 29.96, 440, 2200),
  makeMeZone('aswan', 'أسوان', 'Aswan', 'town', 24.0889, 32.8998, 370, 1900),
  makeMeZone('aleppo', 'حلب', 'Aleppo', 'city', 36.2021, 37.1343, 440, 2200),
  makeMeZone('mosul', 'الموصل', 'Mosul', 'city', 36.3489, 43.1577, 430, 2150),
  makeMeZone('erbil', 'أربيل', 'Erbil', 'city', 36.1911, 44.0092, 410, 2050),
  makeMeZone('mashhad', 'مشهد', 'Mashhad', 'city', 36.2605, 59.6168, 450, 2250),
  makeMeZone('tabriz', 'تبريز', 'Tabriz', 'city', 38.08, 46.29, 430, 2150),
  makeMeZone('ahvaz', 'الأهواز', 'Ahvaz', 'town', 31.3183, 48.6706, 390, 2000),
  makeMeZone('izmir', 'إزمير', 'Izmir', 'harbor', 38.42, 27.18, 430, 2150),
  makeMeZone('yerevan', 'يريفان', 'Yerevan', 'city', 40.1811, 44.5136, 420, 2100),
  makeMeZone('aden', 'عدن', 'Aden', 'harbor', 12.88, 45.05, 380, 1950),
];

export function getMiddleEastPresetDeployment(preset: BattlefieldPreset): BattlefieldDeployment {
  // Coordinates strictly verified dry land cities/plateaus across the Middle East
  const riyadh = latLonToWorld(24.7136, 46.6753);
  const kharj = latLonToWorld(24.15, 47.30);
  const qassim = latLonToWorld(26.33, 43.97);
  const jeddah = latLonToWorld(21.54, 39.28);
  const dammam = latLonToWorld(26.42, 50.09);
  const abudhabi = latLonToWorld(24.34, 54.62);
  const kuwait = latLonToWorld(29.24, 47.92);
  const baghdad = latLonToWorld(33.31, 44.37);
  const amman = latLonToWorld(31.95, 35.93);
  const damascus = latLonToWorld(33.51, 36.28);
  const cairo = latLonToWorld(30.04, 31.24);

  const lAsir = latLonToWorld(18.22, 42.50);
  const lEmptyQuarterNorth = latLonToWorld(22.10, 48.20);
  const lWestArabia = latLonToWorld(25.20, 41.20);
  const lSanaa = latLonToWorld(15.36, 44.21);
  const lShiraz = latLonToWorld(29.59, 52.58);
  const lIsfahan = latLonToWorld(32.65, 51.67);
  const lTabuk = latLonToWorld(28.38, 36.56);
  const lMosul = latLonToWorld(36.34, 43.13);
  const lSinai = latLonToWorld(29.95, 33.40);
  const lOman = latLonToWorld(22.93, 57.53);

  const lKatyushaRiyadh = latLonToWorld(23.62, 45.60);
  const lKatyushaBaghdad = latLonToWorld(34.35, 43.25);

  if (preset === 'extended') {
    return {
      batteries: [
        { x: riyadh.x + 120, z: riyadh.z - 80, batteryType: 'iron_dome' },
        { x: riyadh.x - 160, z: riyadh.z + 110, batteryType: 'cram' },
        { x: kharj.x, z: kharj.z, batteryType: 's400' },
        { x: dammam.x - 160, z: dammam.z + 80, batteryType: 'iron_dome' },
        { x: baghdad.x, z: baghdad.z, batteryType: 's400' },
        { x: amman.x, z: amman.z, batteryType: 'iron_dome' },
        { x: abudhabi.x - 120, z: abudhabi.z + 120, batteryType: 's400' },
      ],
      launchers: [
        { x: lAsir.x, z: lAsir.z, launcherType: 'ballistic' },
        { x: lEmptyQuarterNorth.x, z: lEmptyQuarterNorth.z, launcherType: 'ballistic' },
        { x: lKatyushaRiyadh.x, z: lKatyushaRiyadh.z, launcherType: 'katyusha' },
        { x: lWestArabia.x, z: lWestArabia.z, launcherType: 'ballistic' },
        { x: lShiraz.x, z: lShiraz.z, launcherType: 'ballistic' },
        { x: lTabuk.x, z: lTabuk.z, launcherType: 'ballistic' },
        { x: lOman.x, z: lOman.z, launcherType: 'ballistic' },
      ],
    };
  }

  if (preset === 'heavy') {
    return {
      batteries: [
        { x: riyadh.x + 120, z: riyadh.z - 80, batteryType: 'iron_dome' },
        { x: riyadh.x - 160, z: riyadh.z + 110, batteryType: 'cram' },
        { x: kharj.x, z: kharj.z, batteryType: 's400' },
        { x: qassim.x, z: qassim.z, batteryType: 's400' },
        { x: jeddah.x + 160, z: jeddah.z, batteryType: 'iron_dome' },
        { x: kuwait.x - 140, z: kuwait.z + 80, batteryType: 'iron_dome' },
        { x: abudhabi.x - 120, z: abudhabi.z + 120, batteryType: 's400' },
        { x: baghdad.x, z: baghdad.z, batteryType: 's400' },
        { x: baghdad.x + 150, z: baghdad.z - 120, batteryType: 'cram' },
        { x: amman.x, z: amman.z, batteryType: 'iron_dome' },
        { x: damascus.x, z: damascus.z, batteryType: 'iron_dome' },
        { x: cairo.x, z: cairo.z, batteryType: 's400' },
      ],
      launchers: [
        { x: lAsir.x, z: lAsir.z, launcherType: 'ballistic' },
        { x: lEmptyQuarterNorth.x, z: lEmptyQuarterNorth.z, launcherType: 'ballistic' },
        { x: lKatyushaRiyadh.x, z: lKatyushaRiyadh.z, launcherType: 'katyusha' },
        { x: lKatyushaBaghdad.x, z: lKatyushaBaghdad.z, launcherType: 'katyusha' },
        { x: lWestArabia.x, z: lWestArabia.z, launcherType: 'ballistic' },
        { x: lSanaa.x, z: lSanaa.z, launcherType: 'ballistic' },
        { x: lShiraz.x, z: lShiraz.z, launcherType: 'ballistic' },
        { x: lIsfahan.x, z: lIsfahan.z, launcherType: 'ballistic' },
        { x: lTabuk.x, z: lTabuk.z, launcherType: 'ballistic' },
        { x: lMosul.x, z: lMosul.z, launcherType: 'ballistic' },
        { x: lSinai.x, z: lSinai.z, launcherType: 'ballistic' },
        { x: lOman.x, z: lOman.z, launcherType: 'ballistic' },
      ],
    };
  }

  // 'standard': Central Arabian & Gulf core operational theater
  return {
    batteries: [
      { x: riyadh.x + 120, z: riyadh.z - 80, batteryType: 'iron_dome' },
      { x: riyadh.x - 160, z: riyadh.z + 130, batteryType: 'iron_dome' },
      { x: kharj.x, z: kharj.z, batteryType: 's400' },
    ],
    launchers: [
      { x: lEmptyQuarterNorth.x, z: lEmptyQuarterNorth.z },
      { x: lWestArabia.x, z: lWestArabia.z },
      { x: qassim.x, z: qassim.z },
    ],
  };
}

// Quadtree LOD node descriptor for Middle East terrain streaming
export interface MeQuadNode {
  key: string;
  level: number;
  cx: number;
  cz: number;
  halfSize: number;
}

export function selectMiddleEastQuadtreeNodes(
  camX: number,
  camY: number,
  camZ: number,
  splitFactor = 1.32,
  maxDepth = ME_MAX_LOD_DEPTH
): MeQuadNode[] {
  const leaves: MeQuadNode[] = [];
  const camAlt = Math.max(120, camY);

  const visit = (level: number, cx: number, cz: number, halfSize: number, path: string) => {
    // Discard nodes wholly outside Middle East bounds
    if (
      cx + halfSize < -ME_HALF_X ||
      cx - halfSize > ME_HALF_X ||
      cz + halfSize < -ME_HALF_Z ||
      cz - halfSize > ME_HALF_Z
    ) {
      return;
    }

    const dx = Math.max(0, Math.abs(camX - cx) - halfSize);
    const dz = Math.max(0, Math.abs(camZ - cz) - halfSize);
    const dist = Math.hypot(dx, camAlt * 0.72, dz);
    const nodeSize = halfSize * 2;

    if (level < maxDepth && dist < nodeSize * splitFactor) {
      const childHalf = halfSize * 0.5;
      visit(level + 1, cx - childHalf, cz - childHalf, childHalf, path + '0');
      visit(level + 1, cx + childHalf, cz - childHalf, childHalf, path + '1');
      visit(level + 1, cx - childHalf, cz + childHalf, childHalf, path + '2');
      visit(level + 1, cx + childHalf, cz + childHalf, childHalf, path + '3');
      return;
    }

    leaves.push({
      key: `${level}:${path}`,
      level,
      cx,
      cz,
      halfSize,
    });
  };

  visit(0, 0, 0, ME_QUAD_HALF, 'r');
  return leaves;
}

export const COUNTRY_NAME_EN_BY_ISO: Readonly<Record<string, string>> = {
  YEM: 'Yemen',
  UZB: 'Uzbekistan',
  ARE: 'UAE',
  TKM: 'Turkmenistan',
  TUR: 'Turkey',
  SYR: 'Syria',
  SDN: 'Sudan',
  SAU: 'Saudi Arabia',
  QAT: 'Qatar',
  PAK: 'Pakistan',
  OMN: 'Oman',
  LBY: 'Libya',
  LBN: 'Lebanon',
  KWT: 'Kuwait',
  JOR: 'Jordan',
  ISR: 'Palestine',
  IRQ: 'Iraq',
  IRN: 'Iran',
  GRC: 'Greece',
  GEO: 'Georgia',
  ETH: 'Ethiopia',
  ERI: 'Eritrea',
  EGY: 'Egypt',
  DJI: 'Djibouti',
  CYP: 'Cyprus',
  BHR: 'Bahrain',
  AZE: 'Azerbaijan',
  ARM: 'Armenia',
  AFG: 'Afghanistan',
};

export interface MeCountryLabelSpec {
  iso: string;
  nameAr: string;
  nameEn?: string;
  lon: number;
  lat: number;
  tier: 1 | 2 | 3;
}

export interface MeBordersData {
  bounds: { lonMin: number; lonMax: number; latMin: number; latMax: number };
  internationalBorders: [number, number][][];
  disputedBorders: [number, number][][];
  countryLabels: MeCountryLabelSpec[];
}

export interface ProjectedCountryLabel {
  iso: string;
  nameAr: string;
  nameEn: string;
  tier: 1 | 2 | 3;
  x: number;
  y: number;
  fontSizePx: number;
}

/**
 * Pure screen-space overlap culler for Middle East country labels.
 * Ensures tier-1 primary countries take precedence and overlapping labels never collide.
 */
const PRIMARY_LABEL_ORDER: Record<string, number> = {
  SAU: 0,
  EGY: 1,
  IRN: 2,
  TUR: 3,
  IRQ: 4,
  YEM: 5,
  SYR: 6,
  OMN: 7,
};

export function cullCountryLabelsScreenSpace(
  candidates: readonly {
    iso: string;
    nameAr: string;
    nameEn?: string;
    tier: 1 | 2 | 3;
    sx: number;
    sy: number;
    inView: boolean;
  }[],
  viewportW: number,
  viewportH: number,
  cameraAltitude: number,
  lang: 'en' | 'ar' = 'ar'
): ProjectedCountryLabel[] {
  const zoomOutScale = Math.max(0.75, Math.min(1.22, 1.15 - cameraAltitude / 260000));
  const sorted = candidates
    .filter(
      (c) =>
        c.inView &&
        c.sx >= 48 &&
        c.sx <= viewportW - 48 &&
        c.sy >= 52 &&
        c.sy <= viewportH - 64
    )
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        (PRIMARY_LABEL_ORDER[a.iso] ?? 50) - (PRIMARY_LABEL_ORDER[b.iso] ?? 50)
    );

  const accepted: ProjectedCountryLabel[] = [];
  const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];

  for (const c of sorted) {
    // At high continental zoom-out (> 95k), keep tier 3 micro-states hidden until zoomed in
    if (c.tier === 3 && cameraAltitude > 95000) continue;
    if (c.tier === 2 && cameraAltitude > 175000) continue;

    const nameEn = c.nameEn ?? COUNTRY_NAME_EN_BY_ISO[c.iso] ?? c.iso;
    const displayText = lang === 'en' ? nameEn : c.nameAr;
    const baseFont = c.tier === 1 ? 14 : c.tier === 2 ? 12 : 11;
    const fontSizePx = Math.round(baseFont * zoomOutScale);
    const estW = Math.min(148, Math.max(44, displayText.length * fontSizePx * 0.56) + 12);
    const estH = fontSizePx + 10;
    const box = {
      x0: c.sx - estW * 0.5,
      x1: c.sx + estW * 0.5,
      y0: c.sy - estH * 0.5,
      y1: c.sy + estH * 0.5,
    };

    let overlaps = false;
    for (const prev of boxes) {
      if (box.x0 < prev.x1 && box.x1 > prev.x0 && box.y0 < prev.y1 && box.y1 > prev.y0) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    boxes.push(box);
    accepted.push({
      iso: c.iso,
      nameAr: c.nameAr,
      nameEn,
      tier: c.tier,
      x: Math.round(c.sx),
      y: Math.round(c.sy),
      fontSizePx,
    });
  }

  return accepted;
}

/**
 * Samples local ridge crest elevation around a border coordinate (±24 world units)
 * so terrain-conforming political borders never clip beneath steep peaks/valleys at close zoom.
 */
export function sampleBorderSurfaceHeight(
  wx: number,
  wz: number,
  getHeight: (x: number, z: number) => number,
  seaLevel = ME_SEA_LEVEL
): number {
  const probeOuter = 24;
  const probeInner = 12;
  const hc = getHeight(wx, wz);
  const h1 = getHeight(wx + probeOuter, wz);
  const h2 = getHeight(wx - probeOuter, wz);
  const h3 = getHeight(wx, wz + probeOuter);
  const h4 = getHeight(wx, wz - probeOuter);
  const h5 = getHeight(wx + probeInner, wz + probeInner);
  const h6 = getHeight(wx - probeInner, wz + probeInner);
  const h7 = getHeight(wx + probeInner, wz - probeInner);
  const h8 = getHeight(wx - probeInner, wz - probeInner);
  const crest = Math.max(hc, h1, h2, h3, h4, h5, h6, h7, h8);
  return Math.max(seaLevel + 8, crest + 6);
}

/**
 * Computes a clean, clamped miter normal in XZ for a terrain-conforming polyline vertex
 * so sharp international border corners maintain uniform stroke width without pinching or spiking.
 */
export function computeBorderMiterVector(
  prevX: number,
  prevZ: number,
  curX: number,
  curZ: number,
  nextX: number,
  nextZ: number
): { nx: number; nz: number; miterScale: number } {
  let t0x = curX - prevX;
  let t0z = curZ - prevZ;
  const l0 = Math.hypot(t0x, t0z);
  let t1x = nextX - curX;
  let t1z = nextZ - curZ;
  const l1 = Math.hypot(t1x, t1z);

  if (l0 < 1e-5 && l1 < 1e-5) {
    return { nx: 0, nz: 1, miterScale: 1 };
  }
  if (l0 < 1e-5) {
    t0x = t1x / l1;
    t0z = t1z / l1;
  } else {
    t0x /= l0;
    t0z /= l0;
  }
  if (l1 < 1e-5) {
    t1x = t0x;
    t1z = t0z;
  } else {
    t1x /= l1;
    t1z /= l1;
  }

  const n0x = -t0z;
  const n0z = t0x;
  const n1x = -t1z;
  const n1z = t1x;

  const bx = n0x + n1x;
  const bz = n0z + n1z;
  const bLen = Math.hypot(bx, bz);
  if (bLen < 1e-4) {
    return { nx: n1x, nz: n1z, miterScale: 1 };
  }

  const mx = bx / bLen;
  const mz = bz / bLen;
  const proj = Math.max(0.5, mx * n1x + mz * n1z);
  const miterScale = Math.min(1.95, Math.max(1.0, 1.0 / proj));
  return { nx: mx, nz: mz, miterScale };
}
