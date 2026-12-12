#!/usr/bin/env python3
"""
Offline Geospatial Asset Builder for MEGA MIDDLE EAST 3D MAP.
Downloads authentic public Copernicus/SRTM + GEBCO bathymetry (AWS Mapzen Terrarium DEM)
and Natural Earth 50m/10m vectors, then rasterizes compact zero-network-runtime binary DEM tiles
and clipped border/label JSON assets into public/assets/me/.
"""

import concurrent.futures
import json
import math
import os
import struct
import subprocess
import urllib.request
import zlib

# Geographic theatre bounds (Continuous Middle East & surrounding seas)
LON_MIN = 21.0
LON_MAX = 66.0
LAT_MIN = 10.0
LAT_MAX = 43.5

OVERVIEW_W = 768
OVERVIEW_H = 640

TILES_X = 8
TILES_Y = 6
TILE_RES = 256  # Total effective regional grid: (8*256 - 7) ~ 2048 x 1536

TERRARIUM_Z = 7  # ~1.08 km/px source Copernicus/SRTM + GEBCO bathymetry

CACHE_DIR = "/tmp/me_geo_cache"
OUT_DIR = "public/assets/me"
TILES_DIR = os.path.join(OUT_DIR, "tiles")

SAT_OUT_W = 2880
SAT_OUT_H = 2160
NIGHT_OUT_W = 2048
NIGHT_OUT_H = 1536

NE_BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"
NE_FILES = {
    "ocean": f"{NE_BASE}/ne_50m_ocean.geojson",
    "lakes": f"{NE_BASE}/ne_50m_lakes.geojson",
    "rivers": f"{NE_BASE}/ne_10m_rivers_lake_centerlines.geojson",
    "countries": f"{NE_BASE}/ne_50m_admin_0_countries.geojson",
    "borders": f"{NE_BASE}/ne_10m_admin_0_boundary_lines_land.geojson",
    "disputed": f"{NE_BASE}/ne_10m_admin_0_boundary_lines_disputed_areas.geojson",
    "urban": f"{NE_BASE}/ne_10m_urban_areas.geojson",
    "roads": f"{NE_BASE}/ne_10m_roads.geojson",
    "places": f"{NE_BASE}/ne_10m_populated_places_simple.geojson",
    "reefs": f"{NE_BASE}/ne_10m_reefs.geojson",
}

# Authentic Arabic country labels & priority tiers for overlap culling
COUNTRY_META_AR = {
    "SAU": ("المملكة العربية السعودية", 1),
    "EGY": ("مصر", 1),
    "IRN": ("إيران", 1),
    "TUR": ("تركيا", 1),
    "IRQ": ("العراق", 1),
    "SYR": ("سوريا", 2),
    "JOR": ("الأردن", 2),
    "YEM": ("اليمن", 1),
    "OMN": ("عُمان", 2),
    "ARE": ("الإمارات", 2),
    "KWT": ("الكويت", 2),
    "QAT": ("قطر", 3),
    "BHR": ("البحرين", 3),
    "LBN": ("لبنان", 3),
    "PSE": ("فلسطين", 3),
    "ISR": ("فلسطين", 3),
    "CYP": ("قبرص", 3),
    "AZE": ("أذربيجان", 2),
    "ARM": ("أرمينيا", 3),
    "GEO": ("جورجيا", 2),
    "GRC": ("اليونان", 2),
    "LBY": ("ليبيا", 2),
    "SDN": ("السودان", 2),
    "ERI": ("إريتريا", 3),
    "DJI": ("جيبوتي", 3),
    "ETH": ("إثيوبيا", 2),
    "SOM": ("الصومال", 2),
    "AFG": ("أفغانستان", 2),
    "PAK": ("باكستان", 2),
    "TKM": ("تركمانستان", 2),
    "UZB": ("أوزبكستان", 3),
    "KAZ": ("كازاخستان", 3),
    "UKR": ("أوكرانيا", 3),
    "ROU": ("رومانيا", 3),
    "BGR": ("بلغاريا", 3),
}

# Explicit visual centroids (lon, lat) inside [21..66, 10..43.5] to keep labels crisp & centered
COUNTRY_CENTROIDS_OVERRIDE = {
    "SAU": (44.5, 24.0),
    "EGY": (29.8, 26.8),
    "IRN": (53.8, 32.5),
    "TUR": (35.2, 39.0),
    "IRQ": (43.8, 33.2),
    "SYR": (38.6, 35.0),
    "JOR": (36.8, 31.2),
    "YEM": (47.6, 15.6),
    "OMN": (56.2, 21.0),
    "ARE": (54.3, 23.7),
    "KWT": (47.5, 29.3),
    "QAT": (51.2, 25.3),
    "BHR": (50.55, 26.05),
    "LBN": (35.85, 33.9),
    "PSE": (35.15, 31.8),
    "CYP": (33.3, 35.1),
    "AZE": (47.6, 40.3),
    "ARM": (44.9, 40.2),
    "GEO": (43.4, 42.1),
    "GRC": (22.8, 39.2),
    "LBY": (22.6, 26.5),
    "SDN": (30.5, 16.0),
    "ERI": (38.8, 15.4),
    "DJI": (42.6, 11.7),
    "ETH": (40.5, 11.4),
    "SOM": (47.8, 10.9),
    "AFG": (63.8, 33.8),
    "PAK": (64.2, 28.4),
    "TKM": (59.2, 39.2),
}


def ensure_dirs():
    os.makedirs(CACHE_DIR, exist_ok=True)
    os.makedirs(os.path.join(CACHE_DIR, "terrarium"), exist_ok=True)
    os.makedirs(os.path.join(CACHE_DIR, "bluemarble"), exist_ok=True)
    os.makedirs(TILES_DIR, exist_ok=True)


def fetch_cached(url, local_path):
    if os.path.exists(local_path) and os.path.getsize(local_path) > 0:
        return local_path
    last_err = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "SkyShieldGeoBuilder/1.0"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = resp.read()
            tmp_path = local_path + ".tmp"
            with open(tmp_path, "wb") as f:
                f.write(data)
            os.replace(tmp_path, local_path)
            return local_path
        except Exception as err:
            last_err = err
    raise last_err


def decode_png_rgb(raw_bytes):
    """Pure-Python PNG decoder supporting RGB/RGBA 8-bit images with filters 0..4."""
    if raw_bytes[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Invalid PNG header")
    pos = 8
    width = height = bit_depth = color_type = 0
    idat_chunks = []
    while pos < len(raw_bytes):
        length = struct.unpack(">I", raw_bytes[pos : pos + 4])[0]
        ctype = raw_bytes[pos + 4 : pos + 8]
        cdata = raw_bytes[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _, _, _ = struct.unpack(">IIBBBBB", cdata)
        elif ctype == b"IDAT":
            idat_chunks.append(cdata)
        elif ctype == b"IEND":
            break
    if bit_depth != 8 or color_type not in (2, 6):
        raise ValueError(f"Unsupported PNG format bit_depth={bit_depth} color_type={color_type}")
    bpp = 3 if color_type == 2 else 4
    stride = width * bpp
    raw = zlib.decompress(b"".join(idat_chunks))

    out = bytearray(width * height * bpp)
    src = 0
    prev_row = bytearray(stride)
    for y in range(height):
        flt = raw[src]
        src += 1
        row = bytearray(raw[src : src + stride])
        src += stride
        if flt == 1:  # Sub
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif flt == 2:  # Up
            for i in range(stride):
                row[i] = (row[i] + prev_row[i]) & 0xFF
        elif flt == 3:  # Average
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev_row[i]) >> 1)) & 0xFF
        elif flt == 4:  # Paeth
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev_row[i]
                c = prev_row[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa = abs(p - a)
                pb = abs(p - b)
                pc = abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 0xFF
        out[y * stride : (y + 1) * stride] = row
        prev_row = row
    return width, height, bpp, out


def lonlat_to_tile(lon, lat, z):
    n = 1 << z
    tx = int(math.floor((lon + 180.0) / 360.0 * n))
    lat_r = math.radians(lat)
    ty = int(math.floor((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n))
    return tx, ty


def download_terrarium_mosaic(z):
    tx0, ty1 = lonlat_to_tile(LON_MIN, LAT_MIN, z)
    tx1, ty0 = lonlat_to_tile(LON_MAX, LAT_MAX, z)
    cols = tx1 - tx0 + 1
    rows = ty1 - ty0 + 1
    tasks = []
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
            path = os.path.join(CACHE_DIR, "terrarium", f"{z}_{tx}_{ty}.png")
            tasks.append((tx, ty, url, path))

    print(f"Downloading/loading {len(tasks)} Terrarium z={z} tiles ({cols}x{rows})...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        futs = [pool.submit(fetch_cached, url, path) for (_, _, url, path) in tasks]
        for fut in concurrent.futures.as_completed(futs):
            fut.result()

    # Decode into per-tile float32 elevation arrays (256x256) stored in a 2D lookup dict
    tile_elevs = {}
    def decode_one(item):
        tx, ty, _, path = item
        with open(path, "rb") as f:
            w, h, bpp, rgb = decode_png_rgb(f.read())
        arr = [0.0] * (w * h)
        for i in range(w * h):
            idx = i * bpp
            r = rgb[idx]
            g = rgb[idx + 1]
            b = rgb[idx + 2]
            arr[i] = (r * 256.0 + g + b / 256.0) - 32768.0
        return (tx, ty), arr

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for key, arr in pool.map(decode_one, tasks):
            tile_elevs[key] = arr

    print("Terrarium DEM tiles decoded.")
    return tx0, ty0, tx1, ty1, tile_elevs


def sample_terrarium_bilinear(lon, lat, z, tile_elevs):
    n = float(1 << z)
    gx = ((lon + 180.0) / 360.0) * n * 256.0
    lat_r = math.radians(lat)
    gy = ((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0) * n * 256.0

    x0 = int(math.floor(gx))
    y0 = int(math.floor(gy))
    fx = gx - x0
    fy = gy - y0

    def get_px(px, py):
        tx = px >> 8
        ty = py >> 8
        lx = px & 255
        ly = py & 255
        arr = tile_elevs.get((tx, ty))
        if arr is None:
            return 0.0
        return arr[(ly << 8) + lx]

    v00 = get_px(x0, y0)
    v10 = get_px(x0 + 1, y0)
    v01 = get_px(x0, y0 + 1)
    v11 = get_px(x0 + 1, y0 + 1)
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy


def download_bluemarble_mosaic(z):
    tx0, ty1 = lonlat_to_tile(LON_MIN, LAT_MIN, z)
    tx1, ty0 = lonlat_to_tile(LON_MAX, LAT_MAX, z)
    tasks = []
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            url = f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{ty}/{tx}.jpeg"
            jpg_path = os.path.join(CACHE_DIR, "bluemarble", f"{z}_{tx}_{ty}.jpg")
            png_path = os.path.join(CACHE_DIR, "bluemarble", f"{z}_{tx}_{ty}.png")
            tasks.append((tx, ty, url, jpg_path, png_path))

    print(f"Downloading/loading {len(tasks)} NASA Blue Marble z={z} tiles...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        futs = [pool.submit(fetch_cached, url, jpg_path) for (_, _, url, jpg_path, _) in tasks]
        for fut in concurrent.futures.as_completed(futs):
            fut.result()

    def convert_and_decode(item):
        tx, ty, _, jpg_path, png_path = item
        if not os.path.exists(png_path) or os.path.getsize(png_path) == 0:
            tmp_png = png_path + ".tmp.png"
            subprocess.check_call(["convert", jpg_path, "-depth", "8", f"PNG24:{tmp_png}"])
            os.replace(tmp_png, png_path)
        with open(png_path, "rb") as f:
            _, _, bpp, rgb = decode_png_rgb(f.read())
        return (tx, ty), (bpp, rgb)

    bm_tiles = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for key, val in pool.map(convert_and_decode, tasks):
            bm_tiles[key] = val

    print("NASA Blue Marble z=7 satellite imagery decoded.")
    return bm_tiles


def sample_bluemarble_bilinear(lon, lat, z, bm_tiles):
    n = float(1 << z)
    gx = ((lon + 180.0) / 360.0) * n * 256.0
    lat_r = math.radians(lat)
    gy = ((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0) * n * 256.0

    x0 = int(math.floor(gx))
    y0 = int(math.floor(gy))
    fx = gx - x0
    fy = gy - y0

    def get_rgb(px, py):
        tx = px >> 8
        ty = py >> 8
        lx = px & 255
        ly = py & 255
        entry = bm_tiles.get((tx, ty))
        if entry is None:
            return 180.0, 155.0, 115.0
        bpp, rgb = entry
        off = ((ly << 8) + lx) * bpp
        return float(rgb[off]), float(rgb[off + 1]), float(rgb[off + 2])

    r00, g00, b00 = get_rgb(x0, y0)
    r10, g10, b10 = get_rgb(x0 + 1, y0)
    r01, g01, b01 = get_rgb(x0, y0 + 1)
    r11, g11, b11 = get_rgb(x0 + 1, y0 + 1)
    w00 = (1.0 - fx) * (1.0 - fy)
    w10 = fx * (1.0 - fy)
    w01 = (1.0 - fx) * fy
    w11 = fx * fy
    return (
        r00 * w00 + r10 * w10 + r01 * w01 + r11 * w11,
        g00 * w00 + g10 * w10 + g01 * w01 + g11 * w11,
        b00 * w00 + b10 * w10 + b01 * w01 + b11 * w11,
    )


def load_geojson(name):
    path = os.path.join(CACHE_DIR, f"{name}.geojson")
    fetch_cached(NE_FILES[name], path)
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def rasterize_polygon_mask(features, gw, gh, filter_fn=None):
    """Scanline rasterizes GeoJSON Polygon/MultiPolygon features onto a [gw x gh] bytearray mask."""
    mask = bytearray(gw * gh)
    dlon = LON_MAX - LON_MIN
    dlat = LAT_MAX - LAT_MIN

    for feat in features:
        if filter_fn and not filter_fn(feat):
            continue
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom["type"]
        polys = [geom["coordinates"]] if gtype == "Polygon" else geom["coordinates"] if gtype == "MultiPolygon" else []

        for poly in polys:
            if not poly:
                continue
            # Check bbox quickly across exterior ring
            ext = poly[0]
            min_lon = min(p[0] for p in ext)
            max_lon = max(p[0] for p in ext)
            min_lat = min(p[1] for p in ext)
            max_lat = max(p[1] for p in ext)
            if max_lon < LON_MIN or min_lon > LON_MAX or max_lat < LAT_MIN or min_lat > LAT_MAX:
                continue

            # Rasterize exterior + interior rings using even-odd parity rule across all rings of polygon
            y_start = max(0, int(math.floor(((LAT_MAX - max_lat) / dlat) * (gh - 1))))
            y_end = min(gh - 1, int(math.ceil(((LAT_MAX - min_lat) / dlat) * (gh - 1))))

            # Preconvert ring coordinates to pixel space
            px_rings = []
            for ring in poly:
                px_rings.append([
                    (((p[0] - LON_MIN) / dlon) * (gw - 1), ((LAT_MAX - p[1]) / dlat) * (gh - 1))
                    for p in ring
                ])

            for py in range(y_start, y_end + 1):
                scan_y = py + 0.000137  # half-eps avoids exact vertex tie artifacts
                xs = []
                for r in px_rings:
                    n = len(r)
                    for i in range(n - 1):
                        x1, y1 = r[i]
                        x2, y2 = r[i + 1]
                        if (y1 <= scan_y < y2) or (y2 <= scan_y < y1):
                            t = (scan_y - y1) / (y2 - y1)
                            xs.append(x1 + t * (x2 - x1))
                if not xs:
                    continue
                xs.sort()
                row_off = py * gw
                for k in range(0, len(xs) - 1, 2):
                    x_a = max(0, int(math.ceil(xs[k])))
                    x_b = min(gw - 1, int(math.floor(xs[k + 1])))
                    for px in range(x_a, x_b + 1):
                        mask[row_off + px] = 1
    return mask


def rasterize_rivers(rivers_geojson, gw, gh):
    """
    Rasterizes major Middle East & regional rivers into (river_channel 0..7, riparian_green 0..7).
    Only includes prominent named rivers / low scalerank rivers within our bounds.
    """
    river_ch = bytearray(gw * gh)
    riparian = bytearray(gw * gh)
    dlon = LON_MAX - LON_MIN
    dlat = LAT_MAX - LAT_MIN

    major_names = {
        "nile", "tigris", "euphrates", "shatt al arab", "jordan", "orontes", "asi",
        "karun", "karkheh", "dez", "diyala", "great zab", "little zab", "khabur",
        "kizilirmak", "kızılırmak", "sakarya", "gediz", "menderes", "seyhan", "ceyhan",
        "kura", "araks", "aras", "sefid", "helmand", "amudarya", "amu darya", "blue nile",
        "white nile", "atbara", "indus", "rosetta", "damietta", "maritsa", "danube"
    }

    lines = []
    for feat in rivers_geojson["features"]:
        props = feat.get("properties") or {}
        name = str(props.get("name") or props.get("name_en") or "").lower().strip()
        srank = props.get("scalerank")
        if srank is None:
            srank = 9
        is_major = (srank <= 5) or any(m in name for m in major_names)
        if not is_major:
            continue
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom["type"]
        seq_list = [geom["coordinates"]] if gtype == "LineString" else geom["coordinates"] if gtype == "MultiLineString" else []
        weight = 7 if any(m in name for m in ("nile", "tigris", "euphrates", "shatt", "rosetta", "damietta", "karun", "kizilirmak", "kura", "indus")) else (5 if srank <= 3 else 4)
        green_r = 9 if any(m in name for m in ("nile", "rosetta", "damietta", "tigris", "euphrates", "shatt", "jordan")) else 5
        for coords in seq_list:
            if not coords:
                continue
            min_lon = min(p[0] for p in coords)
            max_lon = max(p[0] for p in coords)
            min_lat = min(p[1] for p in coords)
            max_lat = max(p[1] for p in coords)
            if max_lon < LON_MIN - 0.5 or min_lon > LON_MAX + 0.5 or max_lat < LAT_MIN - 0.5 or min_lat > LAT_MAX + 0.5:
                continue
            pts = [
                (((p[0] - LON_MIN) / dlon) * (gw - 1), ((LAT_MAX - p[1]) / dlat) * (gh - 1))
                for p in coords
            ]
            lines.append((pts, weight, green_r))

    print(f"Rasterizing {len(lines)} major river geometries onto {gw}x{gh}...")
    for pts, weight, green_r in lines:
        rad_ch = 1.35 if weight >= 7 else 0.95
        rad_gr = float(green_r) * (gw / 2048.0)
        rad_gr = max(2.2, rad_gr)
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            bx0 = max(0, int(math.floor(min(x1, x2) - rad_gr - 1)))
            bx1 = min(gw - 1, int(math.ceil(max(x1, x2) + rad_gr + 1)))
            by0 = max(0, int(math.floor(min(y1, y2) - rad_gr - 1)))
            by1 = min(gh - 1, int(math.ceil(max(y1, y2) + rad_gr + 1)))
            if bx0 > bx1 or by0 > by1:
                continue
            abx = x2 - x1
            aby = y2 - y1
            len_sq = abx * abx + aby * aby
            for py in range(by0, by1 + 1):
                row_off = py * gw
                for px in range(bx0, bx1 + 1):
                    if len_sq < 1e-4:
                        d = math.hypot(px - x1, py - y1)
                    else:
                        t = max(0.0, min(1.0, ((px - x1) * abx + (py - y1) * aby) / len_sq))
                        d = math.hypot(px - (x1 + abx * t), py - (y1 + aby * t))
                    if d <= rad_ch:
                        val = min(7, int(round(weight * (1.0 - 0.35 * (d / max(0.5, rad_ch))))))
                        if val > river_ch[row_off + px]:
                            river_ch[row_off + px] = val
                    if d <= rad_gr:
                        gval = min(7, max(1, int(round(7.0 * (1.0 - d / rad_gr)))))
                        if gval > riparian[row_off + px]:
                            riparian[row_off + px] = gval
    return river_ch, riparian


def compute_continuous_landcover(r, g, b, elev, is_ocean, is_lake, riparian_v):
    """
    Computes continuous, box-free vegetation (0..15 float) and aridity/sandiness (0..15 float)
    directly from NASA MODIS Blue Marble Next Generation RGB + Natural Earth riparian corridors.
    """
    if is_ocean or is_lake:
        return 0.0, 0.0

    # MODIS green dominance vs arid reflectance:
    # Lush Nile/Pontic/Caspian/Yemen greens have excessG ~ +10..+20; Mediterranean scrub +1..+8; Sahara/Arabia -4..-12.
    excess_g = g - r * 0.72 - b * 0.28
    lum = (r + g + b) / 3.0
    dark_foliage = max(0.0, (148.0 - lum) / 92.0) * max(0.0, (g - b) / 28.0)

    # Smooth normalized vegetation index (0..15)
    veg_raw = ((excess_g + 5.5) / 21.0) * 12.5 + dark_foliage * 3.5
    if riparian_v > 0:
        veg_raw = max(veg_raw, 4.0 + riparian_v * 1.45)
    # High barren snow/rock peaks (>2700m) naturally taper tree cover
    if elev > 2300.0:
        veg_raw *= max(0.12, 1.0 - (elev - 2300.0) / 1400.0)
    veg = max(0.0, min(15.0, veg_raw))

    # Smooth desert sand/warmth index (0..15): separates golden sand seas vs pale salt flats & grey highlands
    warmth = r - b
    arid_raw = ((warmth - 18.0) / 48.0) * 7.5 + ((lum - 118.0) / 95.0) * 7.5 - veg * 0.42
    arid = max(0.0, min(15.0, arid_raw))
    return veg, arid


def smooth_land_field(values, mask_solid, w, h, passes=2):
    """Separable smooth blur over dry-land cells only so transitions fade organically without coastal artifacts."""
    buf = list(values)
    tmp = [0.0] * (w * h)
    for _ in range(passes):
        # Horizontal 3-tap [0.25, 0.5, 0.25]
        for y in range(h):
            ro = y * w
            for x in range(w):
                idx = ro + x
                if not mask_solid[idx]:
                    tmp[idx] = 0.0
                    continue
                acc = buf[idx] * 2.0
                wt = 2.0
                if x > 0 and mask_solid[idx - 1]:
                    acc += buf[idx - 1]
                    wt += 1.0
                if x + 1 < w and mask_solid[idx + 1]:
                    acc += buf[idx + 1]
                    wt += 1.0
                tmp[idx] = acc / wt
        # Vertical 3-tap [0.25, 0.5, 0.25]
        for y in range(h):
            ro = y * w
            for x in range(w):
                idx = ro + x
                if not mask_solid[idx]:
                    buf[idx] = 0.0
                    continue
                acc = tmp[idx] * 2.0
                wt = 2.0
                if y > 0 and mask_solid[idx - w]:
                    acc += tmp[idx - w]
                    wt += 1.0
                if y + 1 < h and mask_solid[idx + w]:
                    acc += tmp[idx + w]
                    wt += 1.0
                buf[idx] = acc / wt
    return buf


def douglas_peucker(pts, eps):
    if len(pts) <= 2:
        return pts
    ax, ay = pts[0]
    bx, by = pts[-1]
    abx = bx - ax
    aby = by - ay
    len_sq = abx * abx + aby * aby
    max_d = -1.0
    idx = -1
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        if len_sq < 1e-12:
            d = math.hypot(px - ax, py - ay)
        else:
            t = max(0.0, min(1.0, ((px - ax) * abx + (py - ay) * aby) / len_sq))
            d = math.hypot(px - (ax + abx * t), py - (ay + aby * t))
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = douglas_peucker(pts[: idx + 1], eps)
        right = douglas_peucker(pts[idx:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def clip_segment_to_bounds(x0, y0, x1, y1):
    """Liang-Barsky exact clipping of segment (x0,y0)->(x1,y1) against [LON_MIN..LON_MAX, LAT_MIN..LAT_MAX]."""
    dx = x1 - x0
    dy = y1 - y0
    t0 = 0.0
    t1 = 1.0
    for p, q in (
        (-dx, x0 - LON_MIN),
        (dx, LON_MAX - x0),
        (-dy, y0 - LAT_MIN),
        (dy, LAT_MAX - y0),
    ):
        if abs(p) < 1e-12:
            if q < 0.0:
                return None
        else:
            r = q / p
            if p < 0.0:
                if r > t1:
                    return None
                if r > t0:
                    t0 = r
            else:
                if r < t0:
                    return None
                if r < t1:
                    t1 = r
    return (
        (round(x0 + t0 * dx, 4), round(y0 + t0 * dy, 4)),
        (round(x0 + t1 * dx, 4), round(y0 + t1 * dy, 4)),
    )


def clip_polyline_to_bounds(coords):
    """Splits a polyline into segments clipped smoothly to [LON_MIN..LON_MAX, LAT_MIN..LAT_MAX]."""
    segments = []
    cur = []
    for i in range(len(coords) - 1):
        ax, ay = float(coords[i][0]), float(coords[i][1])
        bx, by = float(coords[i + 1][0]), float(coords[i + 1][1])
        clipped = clip_segment_to_bounds(ax, ay, bx, by)
        if clipped is None:
            if len(cur) >= 2:
                segments.append(cur)
            cur = []
            continue
        p_start, p_end = clipped
        if not cur:
            cur.append(p_start)
        elif math.hypot(cur[-1][0] - p_start[0], cur[-1][1] - p_start[1]) > 1e-4:
            if len(cur) >= 2:
                segments.append(cur)
            cur = [p_start]
        if math.hypot(cur[-1][0] - p_end[0], cur[-1][1] - p_end[1]) > 1e-6:
            cur.append(p_end)
    if len(cur) >= 2:
        segments.append(cur)
    return segments


def build_borders_and_labels_json(borders_gj, disputed_gj, countries_gj):
    intl_lines = []
    for feat in borders_gj["features"]:
        geom = feat.get("geometry")
        if not geom:
            continue
        seqs = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"] if geom["type"] == "MultiLineString" else []
        for s in seqs:
            for seg in clip_polyline_to_bounds(s):
                simp = douglas_peucker(seg, 0.0045)
                if len(simp) >= 2:
                    intl_lines.append([[round(x, 4), round(y, 4)] for (x, y) in simp])

    disputed_lines = []
    for feat in disputed_gj["features"]:
        geom = feat.get("geometry")
        if not geom:
            continue
        seqs = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"] if geom["type"] == "MultiLineString" else []
        for s in seqs:
            for seg in clip_polyline_to_bounds(s):
                simp = douglas_peucker(seg, 0.0045)
                if len(simp) >= 2:
                    disputed_lines.append([[round(x, 4), round(y, 4)] for (x, y) in simp])

    labels = []
    seen_names = set()
    for feat in countries_gj["features"]:
        props = feat.get("properties") or {}
        iso = str(props.get("ISO_A3") or props.get("ADM0_A3") or "").upper()
        if iso not in COUNTRY_META_AR:
            continue
        name_ar, tier = COUNTRY_META_AR[iso]
        if name_ar in seen_names:
            continue
        if iso in COUNTRY_CENTROIDS_OVERRIDE:
            lon, lat = COUNTRY_CENTROIDS_OVERRIDE[iso]
        else:
            lon = float(props.get("LABEL_X") or 0)
            lat = float(props.get("LABEL_Y") or 0)
        if not (LON_MIN + 1.0 <= lon <= LON_MAX - 1.0 and LAT_MIN + 1.0 <= lat <= LAT_MAX - 1.0):
            continue
        seen_names.add(name_ar)
        labels.append({
            "iso": iso,
            "nameAr": name_ar,
            "lon": round(lon, 3),
            "lat": round(lat, 3),
            "tier": tier,
        })

    out = {
        "bounds": {"lonMin": LON_MIN, "lonMax": LON_MAX, "latMin": LAT_MIN, "latMax": LAT_MAX},
        "internationalBorders": intl_lines,
        "disputedBorders": disputed_lines,
        "countryLabels": labels,
    }
    out_path = os.path.join(OUT_DIR, "me_borders.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {out_path}: {len(intl_lines)} intl segments, {len(disputed_lines)} disputed segments, {len(labels)} labels.")


def write_dem_binary(path, width, height, elev_arr, feature_arr, biome_arr):
    # Header: 16 bytes ('MEDM', uint16 w, uint16 h, float32 lonMin, float32 latMax) + 4 bytes/cell
    # Simpler clean format: 4-byte cells directly [int16 elevMeters, uint8 waterAndFeature, uint8 biomeAridity]
    buf = bytearray(width * height * 4)
    pack_into = struct.pack_into
    for i in range(width * height):
        e = max(-32000, min(32000, int(round(elev_arr[i]))))
        pack_into("<hBB", buf, i * 4, e, feature_arr[i], biome_arr[i])
    with open(path, "wb") as f:
        f.write(buf)


def rasterize_polyline_field(features, gw, gh, filter_fn, weight_fn, rad_px):
    """Fast scan-box rasterizer returning uint8 0..255 coverage for roads/reefs."""
    out = bytearray(gw * gh)
    dlon = LON_MAX - LON_MIN
    dlat = LAT_MAX - LAT_MIN
    for feat in features:
        if filter_fn and not filter_fn(feat):
            continue
        geom = feat.get("geometry")
        if not geom:
            continue
        gtype = geom["type"]
        seqs = [geom["coordinates"]] if gtype == "LineString" else geom["coordinates"] if gtype == "MultiLineString" else []
        w = weight_fn(feat)
        if w <= 0:
            continue
        for coords in seqs:
            if not coords:
                continue
            min_lon = min(p[0] for p in coords)
            max_lon = max(p[0] for p in coords)
            min_lat = min(p[1] for p in coords)
            max_lat = max(p[1] for p in coords)
            if max_lon < LON_MIN - 0.5 or min_lon > LON_MAX + 0.5 or max_lat < LAT_MIN - 0.5 or min_lat > LAT_MAX + 0.5:
                continue
            pts = [
                (((p[0] - LON_MIN) / dlon) * (gw - 1), ((LAT_MAX - p[1]) / dlat) * (gh - 1))
                for p in coords
            ]
            for i in range(len(pts) - 1):
                x1, y1 = pts[i]
                x2, y2 = pts[i + 1]
                bx0 = max(0, int(math.floor(min(x1, x2) - rad_px)))
                bx1 = min(gw - 1, int(math.ceil(max(x1, x2) + rad_px)))
                by0 = max(0, int(math.floor(min(y1, y2) - rad_px)))
                by1 = min(gh - 1, int(math.ceil(max(y1, y2) + rad_px)))
                if bx0 > bx1 or by0 > by1:
                    continue
                abx = x2 - x1
                aby = y2 - y1
                len_sq = abx * abx + aby * aby
                for py in range(by0, by1 + 1):
                    ro = py * gw
                    for px in range(bx0, bx1 + 1):
                        if len_sq < 1e-4:
                            d = math.hypot(px - x1, py - y1)
                        else:
                            t = max(0.0, min(1.0, ((px - x1) * abx + (py - y1) * aby) / len_sq))
                            d = math.hypot(px - (x1 + abx * t), py - (y1 + aby * t))
                        if d <= rad_px:
                            val = min(255, int(round(w * (1.0 - d / max(0.5, rad_px)))))
                            if val > out[ro + px]:
                                out[ro + px] = val
    return out


def paint_gaussian_glow(buf, gw, gh, cx, cy, rad_px, peak_val):
    x0 = max(0, int(math.floor(cx - rad_px)))
    x1 = min(gw - 1, int(math.ceil(cx + rad_px)))
    y0 = max(0, int(math.floor(cy - rad_px)))
    y1 = min(gh - 1, int(math.ceil(cy + rad_px)))
    inv_r2 = 1.0 / max(1.0, rad_px * rad_px * 0.34)
    for py in range(y0, y1 + 1):
        dy = py - cy
        ro = py * gw
        for px in range(x0, x1 + 1):
            dx = px - cx
            dist2 = dx * dx + dy * dy
            if dist2 > rad_px * rad_px:
                continue
            v = int(round(peak_val * math.exp(-dist2 * inv_r2)))
            if v > buf[ro + px]:
                buf[ro + px] = min(255, v)


def write_highres_sat_and_night(
    full_w,
    full_h,
    elev_full,
    land_mask,
    bm_tiles,
    urban_gj,
    roads_gj,
    places_gj,
    reefs_gj,
):
    """
    Generates:
    1) public/assets/me/me_sat.jpg (2880x2160) directly from native z=7 NASA Blue Marble +
       Copernicus/SRTM hillshade relief + Natural Earth 10m urban zones, highways & coral reefs.
    2) public/assets/me/me_night.jpg (2048x1536) real nighttime urban/highway illumination mask.
    """
    dlon = LON_MAX - LON_MIN
    dlat = LAT_MAX - LAT_MIN

    # 1. Rasterize Natural Earth 10m Urban Areas & Major Highways onto NIGHT_OUT_W x NIGHT_OUT_H
    print("Rasterizing Natural Earth 10m urban areas, major roads, cities & reefs...")
    urban_mask = rasterize_polygon_mask(urban_gj["features"], NIGHT_OUT_W, NIGHT_OUT_H)

    road_field = rasterize_polyline_field(
        roads_gj["features"],
        NIGHT_OUT_W,
        NIGHT_OUT_H,
        lambda feat: (feat.get("properties") or {}).get("scalerank", 9) <= 6,
        lambda feat: 235 if (feat.get("properties") or {}).get("scalerank", 9) <= 4 else 145,
        1.45,
    )

    # Also build light map from urban polygons + populated places + major connecting highways
    night_val = bytearray(NIGHT_OUT_W * NIGHT_OUT_H)
    for i in range(NIGHT_OUT_W * NIGHT_OUT_H):
        u_glow = 195 if urban_mask[i] else 0
        r_glow = int(road_field[i] * 0.28)
        night_val[i] = min(255, max(u_glow, r_glow))

    for feat in places_gj["features"]:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates")
        if not coords or geom.get("type") != "Point":
            continue
        lon, lat = float(coords[0]), float(coords[1])
        if not (LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX):
            continue
        pop = float(props.get("pop_max") or 0)
        srank = float(props.get("scalerank") or 8)
        if pop < 45000 and srank > 6:
            continue
        px = ((lon - LON_MIN) / dlon) * (NIGHT_OUT_W - 1)
        py = ((LAT_MAX - lat) / dlat) * (NIGHT_OUT_H - 1)
        # City halo radius scales sub-linearly with log population
        pop_factor = min(1.0, max(0.15, (math.log10(max(10000.0, pop)) - 4.0) / 3.2))
        rad = 3.2 + pop_factor * 10.5
        peak = 125 + pop_factor * 130
        paint_gaussian_glow(night_val, NIGHT_OUT_W, NIGHT_OUT_H, px, py, rad, peak)

    # Smooth urban halos slightly while preserving crisp highway threads
    night_ppm = os.path.join(CACHE_DIR, "me_night_raw.ppm")
    night_jpg = os.path.join(OUT_DIR, "me_night.jpg")
    n_pixels = bytearray(NIGHT_OUT_W * NIGHT_OUT_H * 3)
    for i in range(NIGHT_OUT_W * NIGHT_OUT_H):
        v = night_val[i]
        o = i * 3
        # Warm sodium-vapor amber-gold palette weighted slightly red/green
        n_pixels[o] = v
        n_pixels[o + 1] = min(255, int(v * 0.80))
        n_pixels[o + 2] = min(255, int(v * 0.44))
    with open(night_ppm, "wb") as f:
        f.write(f"P6\n{NIGHT_OUT_W} {NIGHT_OUT_H}\n255\n".encode("ascii"))
        f.write(n_pixels)
    tmp_njpg = night_jpg + ".tmp.jpg"
    subprocess.check_call([
        "convert", night_ppm, "-blur", "0x0.65", "-quality", "86", tmp_njpg
    ])
    os.replace(tmp_njpg, night_jpg)
    os.remove(night_ppm)
    print(f"Wrote {night_jpg} ({os.path.getsize(night_jpg)} bytes).")

    # Rasterize coral reefs at satellite resolution (faster: mask at full_w x full_h or NIGHT_OUT)
    reef_field = rasterize_polyline_field(
        reefs_gj["features"],
        NIGHT_OUT_W,
        NIGHT_OUT_H,
        None,
        lambda _f: 220,
        2.1,
    )

    # 2. Sample native z=7 NASA Blue Marble directly at SAT_OUT_W x SAT_OUT_H (2880x2160)
    #    with coastal dark-water bleeding dilation + directional DEM hillshade + roads/urban/reefs
    print(f"Compositing {SAT_OUT_W}x{SAT_OUT_H} hillshaded NASA satellite imagery...")
    sat_n = SAT_OUT_W * SAT_OUT_H
    sr = [0.0] * sat_n
    sg = [0.0] * sat_n
    sb = [0.0] * sat_n
    valid = bytearray(sat_n)

    for sy in range(SAT_OUT_H):
        lat = LAT_MAX - (sy / (SAT_OUT_H - 1)) * dlat
        fy_full = (sy / (SAT_OUT_H - 1)) * (full_h - 1)
        iy_full = min(full_h - 1, int(round(fy_full)))
        ny_idx = min(NIGHT_OUT_H - 1, int((sy / (SAT_OUT_H - 1)) * (NIGHT_OUT_H - 1)))
        row_off = sy * SAT_OUT_W
        for sx in range(SAT_OUT_W):
            lon = LON_MIN + (sx / (SAT_OUT_W - 1)) * dlon
            fx_full = (sx / (SAT_OUT_W - 1)) * (full_w - 1)
            ix_full = min(full_w - 1, int(round(fx_full)))
            fidx = iy_full * full_w + ix_full
            sidx = row_off + sx

            is_land = land_mask[fidx] == 1
            r, g, b = sample_bluemarble_bilinear(lon, lat, TERRARIUM_Z, bm_tiles)
            if is_land:
                is_bm_water = (r + g + b < 78.0) and (b >= r - 2.0) and (g < 52.0)
                if not is_bm_water:
                    sr[sidx] = r
                    sg[sidx] = g
                    sb[sidx] = b
                    valid[sidx] = 1
            else:
                # Turquoise shallow reef signature from real Natural Earth reefs data
                nx_idx = min(NIGHT_OUT_W - 1, int((sx / (SAT_OUT_W - 1)) * (NIGHT_OUT_W - 1)))
                rf = reef_field[ny_idx * NIGHT_OUT_W + nx_idx] / 255.0
                sr[sidx] = 13.0 + rf * 38.0
                sg[sidx] = 48.0 + rf * 96.0
                sb[sidx] = 87.0 + rf * 84.0

    # 10 iterations of fast BFS frontier coastal dilation prevents ocean pixels from bleeding onto dry coastlines
    frontier = set()
    for y in range(SAT_OUT_H):
        ro = y * SAT_OUT_W
        for x in range(SAT_OUT_W):
            idx = ro + x
            if valid[idx]:
                continue
            if (
                (x > 0 and valid[idx - 1])
                or (x + 1 < SAT_OUT_W and valid[idx + 1])
                or (y > 0 and valid[idx - SAT_OUT_W])
                or (y + 1 < SAT_OUT_H and valid[idx + SAT_OUT_W])
            ):
                frontier.add(idx)

    for _ in range(10):
        if not frontier:
            break
        updates = []
        next_frontier = set()
        for idx in frontier:
            if valid[idx]:
                continue
            y, x = divmod(idx, SAT_OUT_W)
            acc_r = acc_g = acc_b = cnt = 0.0
            if x > 0 and valid[idx - 1]:
                acc_r += sr[idx - 1]; acc_g += sg[idx - 1]; acc_b += sb[idx - 1]; cnt += 1.0
            if x + 1 < SAT_OUT_W and valid[idx + 1]:
                acc_r += sr[idx + 1]; acc_g += sg[idx + 1]; acc_b += sb[idx + 1]; cnt += 1.0
            if y > 0 and valid[idx - SAT_OUT_W]:
                acc_r += sr[idx - SAT_OUT_W]; acc_g += sg[idx - SAT_OUT_W]; acc_b += sb[idx - SAT_OUT_W]; cnt += 1.0
            if y + 1 < SAT_OUT_H and valid[idx + SAT_OUT_W]:
                acc_r += sr[idx + SAT_OUT_W]; acc_g += sg[idx + SAT_OUT_W]; acc_b += sb[idx + SAT_OUT_W]; cnt += 1.0
            if cnt > 0.0:
                updates.append((idx, acc_r / cnt, acc_g / cnt, acc_b / cnt))
                if x > 0 and not valid[idx - 1]:
                    next_frontier.add(idx - 1)
                if x + 1 < SAT_OUT_W and not valid[idx + 1]:
                    next_frontier.add(idx + 1)
                if y > 0 and not valid[idx - SAT_OUT_W]:
                    next_frontier.add(idx - SAT_OUT_W)
                if y + 1 < SAT_OUT_H and not valid[idx + SAT_OUT_W]:
                    next_frontier.add(idx + SAT_OUT_W)
        for idx, nr, ng, nb in updates:
            sr[idx] = nr
            sg[idx] = ng
            sb[idx] = nb
            valid[idx] = 1
        frontier = next_frontier

    ppm_path = os.path.join(CACHE_DIR, "me_sat_raw.ppm")
    jpg_path = os.path.join(OUT_DIR, "me_sat.jpg")
    pixels = bytearray(sat_n * 3)

    # Precompute bilinear slope hillshade from high-res regional DEM (elev_full)
    # Light direction NW (-0.65, 0.72, -0.55) creates unmistakable Zagros/Alborz/Hijaz canyon relief
    for sy in range(SAT_OUT_H):
        fy = (sy / (SAT_OUT_H - 1)) * (full_h - 1)
        iy = min(full_h - 2, max(1, int(fy)))
        ny_idx = min(NIGHT_OUT_H - 1, int((sy / (SAT_OUT_H - 1)) * (NIGHT_OUT_H - 1)))
        row_off = sy * SAT_OUT_W
        for sx in range(SAT_OUT_W):
            fx = (sx / (SAT_OUT_W - 1)) * (full_w - 1)
            ix = min(full_w - 2, max(1, int(fx)))
            sidx = row_off + sx
            o = sidx * 3

            if valid[sidx]:
                rr = (sr[sidx] / 255.0) ** 0.85 * 1.11
                gg = (sg[sidx] / 255.0) ** 0.83 * 1.14
                bb = (sb[sidx] / 255.0) ** 0.87 * 1.06

                # Real Copernicus/SRTM DEM directional relief contrast
                fidx = iy * full_w + ix
                dzdx = (elev_full[fidx + 1] - elev_full[fidx - 1]) * 0.00085
                dzdy = (elev_full[fidx + full_w] - elev_full[fidx - full_w]) * 0.00085
                shade = max(0.74, min(1.20, 0.98 - dzdx * 0.65 - dzdy * 0.55))
                rr *= shade
                gg *= shade
                bb *= shade

                # Subtle urban & highway concrete/tarmac micro-detail from Natural Earth 10m vectors
                nx_idx = min(NIGHT_OUT_W - 1, int((sx / (SAT_OUT_W - 1)) * (NIGHT_OUT_W - 1)))
                n_off = ny_idx * NIGHT_OUT_W + nx_idx
                if urban_mask[n_off]:
                    rr = rr * 0.84 + 0.56 * 0.16
                    gg = gg * 0.84 + 0.52 * 0.16
                    bb = bb * 0.84 + 0.46 * 0.16
                rd = road_field[n_off] / 255.0
                if rd > 0.05:
                    t = min(0.28, rd * 0.28)
                    rr = rr * (1.0 - t) + 0.36 * t
                    gg = gg * (1.0 - t) + 0.34 * t
                    bb = bb * (1.0 - t) + 0.32 * t

                rr = max(0.0, min(1.0, rr))
                gg = max(0.0, min(1.0, gg))
                bb = max(0.0, min(1.0, bb))
            else:
                rr = max(0.0, min(1.0, sr[sidx] / 255.0))
                gg = max(0.0, min(1.0, sg[sidx] / 255.0))
                bb = max(0.0, min(1.0, sb[sidx] / 255.0))

            pixels[o] = int(round(rr * 255.0))
            pixels[o + 1] = int(round(gg * 255.0))
            pixels[o + 2] = int(round(bb * 255.0))

    with open(ppm_path, "wb") as f:
        f.write(f"P6\n{SAT_OUT_W} {SAT_OUT_H}\n255\n".encode("ascii"))
        f.write(pixels)

    tmp_jpg = jpg_path + ".tmp.jpg"
    subprocess.check_call([
        "convert",
        ppm_path,
        "-sharpen", "0x0.55",
        "-quality", "90",
        tmp_jpg,
    ])
    os.replace(tmp_jpg, jpg_path)
    os.remove(ppm_path)
    print(f"Wrote {jpg_path} ({os.path.getsize(jpg_path)} bytes).")


def main():
    ensure_dirs()
    _, _, _, _, tile_elevs = download_terrarium_mosaic(TERRARIUM_Z)
    bm_tiles = download_bluemarble_mosaic(TERRARIUM_Z)

    ocean_gj = load_geojson("ocean")
    lakes_gj = load_geojson("lakes")
    rivers_gj = load_geojson("rivers")
    countries_gj = load_geojson("countries")
    borders_gj = load_geojson("borders")
    disputed_gj = load_geojson("disputed")
    urban_gj = load_geojson("urban")
    roads_gj = load_geojson("roads")
    places_gj = load_geojson("places")
    reefs_gj = load_geojson("reefs")

    build_borders_and_labels_json(borders_gj, disputed_gj, countries_gj)

    # Full unified high-resolution raster grid covering all 8x6 regional tiles seamlessly at shared edges!
    full_w = TILES_X * (TILE_RES - 1) + 1  # 8 * 255 + 1 = 2041
    full_h = TILES_Y * (TILE_RES - 1) + 1  # 6 * 255 + 1 = 1531
    print(f"Building full regional raster {full_w}x{full_h} from z={TERRARIUM_Z} DEM + NASA Blue Marble + Natural Earth...")

    ocean_mask = rasterize_polygon_mask(ocean_gj["features"], full_w, full_h)
    lake_mask = rasterize_polygon_mask(lakes_gj["features"], full_w, full_h)
    river_ch, riparian = rasterize_rivers(rivers_gj, full_w, full_h)

    n_cells = full_w * full_h
    elev_full = [0.0] * n_cells
    feat_full = bytearray(n_cells)
    biome_full = bytearray(n_cells)
    veg_raw_arr = [0.0] * n_cells
    arid_raw_arr = [0.0] * n_cells
    land_mask = bytearray(n_cells)

    dlon = LON_MAX - LON_MIN
    dlat = LAT_MAX - LAT_MIN

    for iy in range(full_h):
        lat = LAT_MAX - (iy / (full_h - 1)) * dlat
        row_off = iy * full_w
        for ix in range(full_w):
            lon = LON_MIN + (ix / (full_w - 1)) * dlon
            idx = row_off + ix
            e = sample_terrarium_bilinear(lon, lat, TERRARIUM_Z, tile_elevs)

            is_oc = ocean_mask[idx] == 1
            is_lk = lake_mask[idx] == 1
            # Mark Caspian Sea strictly as inland lake (-28m) rather than open ocean
            if not is_oc and (46.5 <= lon <= 54.8 and 36.5 <= lat <= 43.5 and e < -15.0):
                is_lk = True

            if is_oc and e > -1.0:
                e = -2.0
            if not is_oc and not is_lk:
                # Carve gentle visible river thalweg along major rivers
                rv = river_ch[idx]
                if rv >= 4:
                    e = max(-450.0, e - rv * 1.4)

            rv = river_ch[idx]
            rp = riparian[idx]
            r, g, b = sample_bluemarble_bilinear(lon, lat, TERRARIUM_Z, bm_tiles)
            veg_v, arid_v = compute_continuous_landcover(r, g, b, e, is_oc, is_lk, rp)

            elev_full[idx] = e
            feat_full[idx] = (1 if is_oc else 0) | (2 if is_lk else 0) | ((rv & 7) << 2) | ((rp & 7) << 5)
            veg_raw_arr[idx] = veg_v
            arid_raw_arr[idx] = arid_v

            if not is_oc and not is_lk:
                land_mask[idx] = 1

    # Smooth vegetation & aridity fields across dry-land grid so ZERO rectangular or pixel-step blocks remain
    veg_smooth = smooth_land_field(veg_raw_arr, land_mask, full_w, full_h, passes=3)
    arid_smooth = smooth_land_field(arid_raw_arr, land_mask, full_w, full_h, passes=3)
    for idx in range(n_cells):
        if land_mask[idx]:
            vg = max(0, min(15, int(round(veg_smooth[idx]))))
            ar = max(0, min(15, int(round(arid_smooth[idx]))))
            biome_full[idx] = (vg & 15) | ((ar & 15) << 4)
        else:
            biome_full[idx] = 0

    write_highres_sat_and_night(
        full_w,
        full_h,
        elev_full,
        land_mask,
        bm_tiles,
        urban_gj,
        roads_gj,
        places_gj,
        reefs_gj,
    )

    # Write 8x6 regional tiles (256x256 each with 1-px shared border overlap for zero tile seams!)
    print(f"Writing {TILES_X * TILES_Y} regional DEM tiles into {TILES_DIR}/...")
    tile_cells = TILE_RES * TILE_RES
    t_elev = [0.0] * tile_cells
    t_feat = bytearray(tile_cells)
    t_biome = bytearray(tile_cells)
    for ty in range(TILES_Y):
        sy0 = ty * (TILE_RES - 1)
        for tx in range(TILES_X):
            sx0 = tx * (TILE_RES - 1)
            for ly in range(TILE_RES):
                src_row = (sy0 + ly) * full_w + sx0
                dst_row = ly * TILE_RES
                for lx in range(TILE_RES):
                    si = src_row + lx
                    di = dst_row + lx
                    t_elev[di] = elev_full[si]
                    t_feat[di] = feat_full[si]
                    t_biome[di] = biome_full[si]
            write_dem_binary(
                os.path.join(TILES_DIR, f"r_{tx}_{ty}.bin"),
                TILE_RES,
                TILE_RES,
                t_elev,
                t_feat,
                t_biome,
            )

    # Downsample crisp Overview DEM (768x640) directly from full grid
    ov_cells = OVERVIEW_W * OVERVIEW_H
    ov_elev = [0.0] * ov_cells
    ov_feat = bytearray(ov_cells)
    ov_biome = bytearray(ov_cells)
    for oy in range(OVERVIEW_H):
        fy = (oy / (OVERVIEW_H - 1)) * (full_h - 1)
        iy = min(full_h - 1, int(round(fy)))
        for ox in range(OVERVIEW_W):
            fx = (ox / (OVERVIEW_W - 1)) * (full_w - 1)
            ix = min(full_w - 1, int(round(fx)))
            si = iy * full_w + ix
            di = oy * OVERVIEW_W + ox
            ov_elev[di] = elev_full[si]
            ov_feat[di] = feat_full[si]
            ov_biome[di] = biome_full[si]

    ov_path = os.path.join(OUT_DIR, "me_overview.bin")
    write_dem_binary(ov_path, OVERVIEW_W, OVERVIEW_H, ov_elev, ov_feat, ov_biome)
    print(f"Wrote {ov_path} ({os.path.getsize(ov_path)} bytes).")

    # Geographic sanity check across key landmarks!
    landmarks = [
        ("Mt Damavand (Alborz)", 52.109, 35.951),
        ("Zagros Ridge (Dena)", 51.43, 30.95),
        ("Yemen Highlands (Nabi Shuayb)", 43.97, 15.28),
        ("Taurus Mtns (Turkey)", 34.4, 37.8),
        ("Dead Sea", 35.48, 31.5),
        ("Qattara Depression", 27.5, 29.8),
        ("Persian Gulf", 51.8, 26.5),
        ("Red Sea Rift", 38.2, 20.5),
        ("Gulf of Oman", 58.5, 24.4),
        ("Cairo / Nile", 31.23, 30.04),
        ("Baghdad / Tigris", 44.36, 33.31),
        ("Riyadh", 46.71, 24.71),
        ("Rub al-Khali", 50.5, 20.2),
        ("Hormuz Strait (Sea)", 56.5, 26.55),
    ]
    print("\n--- Geospatial Verification ---")
    for label, lon, lat in landmarks:
        ix = int(round(((lon - LON_MIN) / dlon) * (full_w - 1)))
        iy = int(round(((LAT_MAX - lat) / dlat) * (full_h - 1)))
        idx = iy * full_w + ix
        e = elev_full[idx]
        f = feat_full[idx]
        vg = biome_full[idx] & 15
        ar = (biome_full[idx] >> 4) & 15
        print(f"  {label:30s} ({lon:6.2f}E,{lat:5.2f}N): elev={e:7.1f}m ocean={f&1} lake={(f>>1)&1} river={(f>>2)&7} veg={vg:2d} arid={ar:2d}")


if __name__ == "__main__":
    main()
