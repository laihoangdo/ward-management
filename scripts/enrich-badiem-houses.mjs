#!/usr/bin/env node
// Write Google Open Buildings 2.5D Temporal (2023) heights into badiem-houses.geojson.
//   node scripts/enrich-badiem-houses.mjs --plan    count GeoTIFF tiles/blocks and estimate the download (manifests + 64 KB heads only)
//   node --max-old-space-size=4096 scripts/enrich-badiem-houses.mjs --write
// Options: --input=<geojson> --cache-dir=<dir> (default target/open-buildings) --doc=<md>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tileIndex } from './open-buildings/cog.mjs';
import { rasterizePolygon, wgs84ToUtm48 } from './open-buildings/geo.mjs';
import {
  BAND,
  CONFIDENCE_MIN,
  FLOOR_HEIGHT,
  NODATA,
  PRESENCE_MIN,
  bestShift,
  buildingHeight,
  levelsFor,
} from './open-buildings/heights.mjs';
import { BLOCK, HEAD_BYTES, createSource, httpFetchRange } from './open-buildings/source.mjs';

export const SCRIPT_VERSION = 1;
export const GOOGLE_SOURCE = 'google-2.5d-2023';
export const SYNTHETIC_SOURCE = 'synthetic-visual-v1';
const MAX_SHIFT_M = 6;
const STEP_M = 0.5;
const MARGIN = Math.round(MAX_SHIFT_M / STEP_M); // shift search radius in 0.5 m pixels
const SPAN = 2 * MARGIN + 1;
const MIN_GAIN = 0.03;

const isManual = p => p?.heightSource === 'manual' || p?.appearanceSource === 'manual';
const round = (v, step) => Math.round(v / step) * step;
const fix = (v, digits) => Number(v.toFixed(digits)) + 0; // + 0 turns -0 into 0
const median = values => {
  const s = [...values].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function polygonsOf(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

/**
 * Global 0.5 m pixel grid in EPSG:32648: pixel (I, J) covers x in [I/2, (I+1)/2) and y in (-(J+1)/2, -J/2].
 * Rects are [I0, J0, I1, J1) in this grid.
 */
function intersect(a, b) {
  const r = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return r[0] < r[2] && r[1] < r[3] ? r : null;
}
const tileRect = t => [t.originX * 2, -t.originY * 2, t.originX * 2 + t.width, -t.originY * 2 + t.height];

/** Project non-manual buildings and group them into cellM x cellM cells by footprint centroid. */
export function prepareCells(collection, cellM) {
  const cells = new Map();
  collection.features.forEach((f, index) => {
    if (isManual(f.properties)) return;
    const polys = polygonsOf(f.geometry).map(poly => poly.map(ring => ring.map(([lon, lat]) => wgs84ToUtm48(lon, lat))));
    const pts = polys.flat(2);
    if (!pts.length) return;
    const outer = polys[0][0];
    const cx = outer.reduce((s, p) => s + p[0], 0) / outer.length,
      cy = outer.reduce((s, p) => s + p[1], 0) / outer.length;
    const xs = pts.map(p => p[0]),
      ys = pts.map(p => p[1]);
    const bbox = [
      Math.floor(Math.min(...xs) * 2),
      Math.floor(-Math.max(...ys) * 2),
      Math.ceil(Math.max(...xs) * 2),
      Math.ceil(-Math.min(...ys) * 2),
    ];
    const gx = Math.floor(cx / cellM),
      gy = Math.floor(cy / cellM);
    const key = `${gx}_${gy}`;
    if (!cells.has(key)) {
      const square = [gx * cellM * 2, -(gy + 1) * cellM * 2, (gx + 1) * cellM * 2, -gy * cellM * 2];
      cells.set(key, { key, gx, gy, square, members: [], rect: null });
    }
    const cell = cells.get(key);
    cell.members.push({ index, polys, bbox });
    const grown = [bbox[0] - MARGIN, bbox[1] - MARGIN, bbox[2] + MARGIN, bbox[3] + MARGIN];
    cell.rect = cell.rect
      ? [
          Math.min(cell.rect[0], grown[0]),
          Math.min(cell.rect[1], grown[1]),
          Math.max(cell.rect[2], grown[2]),
          Math.max(cell.rect[3], grown[3]),
        ]
      : grown;
  });
  return [...cells.values()].sort((a, b) => a.gx - b.gx || b.gy - a.gy);
}

/** Global pixels whose centre lies inside a building footprint. */
function rasterizeBuilding({ polys, bbox }) {
  const w = bbox[2] - bbox[0],
    h = bbox[3] - bbox[1];
  const mask = new Uint8Array(w * h);
  for (const rings of polys)
    rasterizePolygon(
      rings,
      (x, y) => [x * 2 - bbox[0], -y * 2 - bbox[1]],
      w,
      h,
      (i, j) => (mask[j * w + i] = 1),
    );
  const I = [],
    J = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mask[j * w + i]) (I.push(bbox[0] + i), J.push(bbox[1] + j));
  return { I, J };
}

/** Blocks of a tile that intersect a rect, as { row, col, rect } with global pixel rects. */
function blocksIn(tile, rect) {
  const tr = tileRect(tile);
  const r = intersect(tr, rect);
  if (!r) return [];
  const out = [];
  for (let row = Math.floor((r[1] - tr[1]) / BLOCK); row <= Math.floor((r[3] - 1 - tr[1]) / BLOCK); row++)
    for (let col = Math.floor((r[0] - tr[0]) / BLOCK); col <= Math.floor((r[2] - 1 - tr[0]) / BLOCK); col++) {
      const block = [tr[0] + col * BLOCK, tr[1] + row * BLOCK, tr[0] + (col + 1) * BLOCK, tr[1] + (row + 1) * BLOCK];
      out.push({ row, col, rect: intersect(intersect(block, tr), rect) });
    }
  return out;
}

/** Height/presence image over rect; each pixel comes from the first tile (manifest order) whose height is >= 0. */
async function loadImage(source, tiles, rect) {
  const w = rect[2] - rect[0],
    h = rect[3] - rect[1];
  const height = new Float32Array(w * h).fill(NODATA),
    presence = new Float32Array(w * h).fill(NODATA);
  for (const tile of tiles) {
    const tr = tileRect(tile);
    for (const { row, col, rect: br } of blocksIn(tile, rect)) {
      let open = false;
      for (let J = br[1]; J < br[3] && !open; J++)
        for (let I = br[0]; I < br[2]; I++)
          if (!(height[(J - rect[1]) * w + (I - rect[0])] >= 0)) {
            open = true;
            break;
          }
      if (!open) continue;
      const hb = await source.readTile(tile, BAND.height, row, col);
      const pb = await source.readTile(tile, BAND.presence, row, col);
      const bi0 = tr[0] + col * BLOCK,
        bj0 = tr[1] + row * BLOCK;
      for (let J = br[1]; J < br[3]; J++)
        for (let I = br[0]; I < br[2]; I++) {
          const k = (J - rect[1]) * w + (I - rect[0]);
          if (height[k] >= 0) continue;
          const v = hb[(J - bj0) * BLOCK + (I - bi0)];
          if (v >= 0) {
            height[k] = v;
            presence[k] = pb[(J - bj0) * BLOCK + (I - bi0)];
          }
        }
    }
  }
  return { rect, w, height, presence };
}

const shiftIndex = (dxM, dyM) => (Math.round(dyM / STEP_M) + MARGIN) * SPAN + (Math.round(dxM / STEP_M) + MARGIN);

/**
 * Intersection and footprint-area counts for every candidate shift inside the cell window,
 * against the presence >= 0.5 mask. A shift of (dx east, dy north) moves pixel (I, J) to (I + 2dx, J - 2dy).
 */
function shiftTable(image, cell, pixels) {
  const { rect, w, presence } = image;
  const win = intersect(cell.square, rect);
  const base = new Uint8Array(presence.length);
  for (const { I, J } of pixels) for (let n = 0; n < I.length; n++) base[(J[n] - rect[1]) * w + (I[n] - rect[0])] = 1;
  const xs = [],
    ys = [];
  for (let k = 0; k < base.length; k++) if (base[k]) (xs.push((k % w) + rect[0]), ys.push(Math.floor(k / w) + rect[1]));
  let g = 0;
  if (win)
    for (let J = win[1]; J < win[3]; J++)
      for (let I = win[0]; I < win[2]; I++) if (presence[(J - rect[1]) * w + (I - rect[0])] >= PRESENCE_MIN) g++;
  const inter = new Float64Array(SPAN * SPAN),
    area = new Float64Array(SPAN * SPAN);
  if (win)
    for (let iy = -MARGIN; iy <= MARGIN; iy++)
      for (let ix = -MARGIN; ix <= MARGIN; ix++) {
        let a = 0,
          both = 0;
        for (let n = 0; n < xs.length; n++) {
          const I = xs[n] + ix,
            J = ys[n] - iy;
          if (I < win[0] || I >= win[2] || J < win[1] || J >= win[3]) continue;
          a++;
          if (presence[(J - rect[1]) * w + (I - rect[0])] >= PRESENCE_MIN) both++;
        }
        const k = (iy + MARGIN) * SPAN + (ix + MARGIN);
        inter[k] = both;
        area[k] = a;
      }
  return { inter, area, g };
}

function iouScore(tables) {
  return (dxM, dyM) => {
    const k = shiftIndex(dxM, dyM);
    let inter = 0,
      union = 0;
    for (const t of tables) {
      inter += t.inter[k];
      union += t.area[k] + t.g - t.inter[k];
    }
    return union > 0 ? inter / union : 0;
  };
}

function measure(image, pixels, shift, results, members) {
  const { rect, w, height, presence } = image;
  const di = Math.round(shift.dxM / STEP_M),
    dj = -Math.round(shift.dyM / STEP_M);
  members.forEach((m, n) => {
    const { I, J } = pixels[n];
    const samples = [];
    for (let k = 0; k < I.length; k++) {
      const p = (J[k] + dj - rect[1]) * w + (I[k] + di - rect[0]);
      samples.push({ height: height[p], presence: presence[p] });
    }
    results.set(m.index, buildingHeight(samples));
  });
}

/** Write Google 2.5D heights into the collection; returns a new collection (input is not mutated) and a report. */
export async function enrichHouses(collection, source, { cellM = 1000, minBuildings = 50, inputSha256, onProgress } = {}) {
  const blockBytesBefore = source.stats?.blockBytes ?? 0;
  const tiles = await source.manifests();
  const cells = prepareCells(collection, cellM);
  const results = new Map();
  const tables = [];

  for (const [n, cell] of cells.entries()) {
    const image = await loadImage(source, tiles, cell.rect);
    const pixels = cell.members.map(rasterizeBuilding);
    cell.table = shiftTable(image, cell, pixels);
    tables.push(cell.table);
    cell.best = bestShift(iouScore([cell.table]), MAX_SHIFT_M, STEP_M);
    cell.local = cell.members.length >= minBuildings && cell.best.score - cell.best.baseline >= MIN_GAIN;
    if (cell.local) measure(image, pixels, cell.best, results, cell.members);
    onProgress?.({ phase: 'shift', done: n + 1, total: cells.length, cell: cell.key });
  }

  const qualified = cells.filter(c => c.local);
  const commune = qualified.length
    ? {
        dxM: fix(round(median(qualified.map(c => c.best.dxM)), STEP_M), 1),
        dyM: fix(round(median(qualified.map(c => c.best.dyM)), STEP_M), 1),
        from: 'median-of-local-cells',
      }
    : (() => {
        const b = bestShift(iouScore(tables), MAX_SHIFT_M, STEP_M);
        return { dxM: b.dxM, dyM: b.dyM, from: 'all-buildings' };
      })();

  const pending = cells.filter(c => !c.local);
  for (const [n, cell] of pending.entries()) {
    const image = await loadImage(source, tiles, cell.rect);
    measure(image, cell.members.map(rasterizeBuilding), commune, results, cell.members);
    onProgress?.({ phase: 'commune', done: n + 1, total: pending.length, cell: cell.key });
  }

  const shifts = cells.map(c => {
    const applied = c.local ? c.best : commune;
    return {
      cell: c.key,
      buildings: c.members.length,
      dxM: applied.dxM + 0,
      dyM: applied.dyM + 0,
      iou: fix(iouScore([c.table])(applied.dxM, applied.dyM), 4),
      baselineIou: fix(c.best.baseline, 4),
      used: c.local ? 'local' : 'commune',
    };
  });

  const counts = { google: 0, synthetic: 0, manual: 0 };
  const levels = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const features = collection.features.map((f, index) => {
    const p = f.properties ?? {};
    if (isManual(p)) {
      counts.manual++;
      return f;
    }
    const r = results.get(index) ?? null;
    if (!r || r.confidence < CONFIDENCE_MIN) {
      counts.synthetic++;
      return { ...f, properties: { ...p, heightSource: SYNTHETIC_SOURCE, heightConfidence: r ? fix(r.confidence, 2) : 0 } };
    }
    counts.google++;
    const height = fix(r.height, 1);
    const lv = levelsFor(height);
    levels[Math.min(lv, 5)]++;
    return {
      ...f,
      properties: {
        ...p,
        height,
        levels: lv,
        floorHeight: FLOOR_HEIGHT,
        estimated: true,
        heightSource: GOOGLE_SOURCE,
        heightConfidence: fix(r.confidence, 2),
      },
    };
  });

  const sha = inputSha256 ?? crypto.createHash('sha256').update(JSON.stringify(collection)).digest('hex');
  const out = {
    ...collection,
    features,
    visualizationProvenance: {
      ...(collection.visualizationProvenance ?? {}),
      heightSource: {
        dataset: 'GOOGLE/Research/open-buildings-temporal/v1',
        year: 2023,
        licence: 'CC BY 4.0',
        shifts,
        scriptVersion: SCRIPT_VERSION,
        inputSha256: sha,
      },
    },
  };
  const report = { counts, levels, shifts, commune, bytesFetched: (source.stats?.blockBytes ?? 0) - blockBytesBefore };
  return { collection: out, report };
}

/** Tiles and 512 px blocks the enrichment would read (no GeoTIFF bytes are touched). */
export function planDownload(collection, tiles, { cellM = 1000 } = {}) {
  const cells = prepareCells(collection, cellM);
  const perTile = new Map();
  const firstOnly = new Set();
  for (const cell of cells)
    tiles.forEach((tile, t) => {
      for (const b of blocksIn(tile, cell.rect)) {
        if (!perTile.has(t)) perTile.set(t, new Set());
        const key = `${b.row}/${b.col}`;
        perTile.get(t).add(key);
        // Lower bound: skip blocks whose needed part lies entirely inside an earlier tile.
        const covered = tiles.slice(0, t).some(e => {
          const r = intersect(tileRect(e), b.rect);
          return r && r.every((v, k) => v === b.rect[k]);
        });
        if (!covered) firstOnly.add(`${t}|${key}`);
      }
    });
  const blocks = [...perTile.values()].reduce((s, set) => s + set.size, 0);
  // Coverage by manifest tile extents only (S2 no-data inside a tile is unknown until blocks are read).
  const coverage = { uncoveredBuildings: 0, straddlingBuildings: 0, uncoveredCells: 0, partlyCoveredCells: 0 };
  for (const cell of cells) {
    const near = tiles.map(tileRect).filter(r => intersect(r, cell.rect));
    let uncovered = 0;
    for (const m of cell.members) {
      if (!near.some(r => intersect(r, m.bbox))) uncovered++;
      else if (!near.some(r => intersect(r, m.bbox)?.every((v, k) => v === m.bbox[k]))) coverage.straddlingBuildings++;
    }
    coverage.uncoveredBuildings += uncovered;
    if (uncovered === cell.members.length) coverage.uncoveredCells++;
    else if (uncovered) coverage.partlyCoveredCells++;
  }
  return {
    coverage,
    buildings: cells.reduce((s, c) => s + c.members.length, 0),
    cells: cells.length,
    tiles: [...perTile.keys()].map(t => ({ tile: tiles[t], blocks: [...perTile.get(t)] })),
    blocks,
    blocksLowerBound: firstOnly.size,
    bands: [BAND.height, BAND.presence],
  };
}

// ---------------------------------------------------------------- CLI

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULTS = {
  input: path.join(ROOT, 'src/main/webapp/content/data/badiem-houses.geojson'),
  'cache-dir': path.join(ROOT, 'target/open-buildings'),
  doc: path.join(ROOT, 'docs/ban-do-3d-du-lieu-chieu-cao.md'),
};
const MB = 1e6;

function parseArgs(argv) {
  const opts = { ...DEFAULTS, mode: null };
  for (const a of argv) {
    if (a === '--plan' || a === '--write') opts.mode = a.slice(2);
    else if (a.startsWith('--') && a.includes('=')) opts[a.slice(2, a.indexOf('='))] = a.slice(a.indexOf('=') + 1);
    else throw new Error(`Unknown argument ${a}`);
  }
  if (!opts.mode) throw new Error('Use --plan or --write');
  return opts;
}

async function runPlan(opts) {
  const collection = JSON.parse(fs.readFileSync(opts.input, 'utf8'));
  // --plan may only fetch index files (manifests and 64 KB headers), never GeoTIFF blocks.
  const indexOnly = (url, start, end) => {
    if (end === null || (start === 0 && end === HEAD_BYTES - 1)) return httpFetchRange(url, start, end);
    throw new Error(`--plan refused to download GeoTIFF block bytes ${start}-${end} of ${url}`);
  };
  const source = createSource({ cacheDir: opts['cache-dir'], fetchRange: indexOnly });
  const tiles = await source.manifests();
  const manifestBytes = source.stats.networkBytes;
  const plan = planDownload(collection, tiles);
  console.log(`Buildings (non-manual): ${plan.buildings} in ${plan.cells} cells of 1 km`);
  const c = plan.coverage;
  console.log(
    `Coverage by manifest tiles (31/37): ${c.uncoveredBuildings} buildings with no covering tile (${c.uncoveredCells} cells with none covered, ${c.partlyCoveredCells} cells partly covered); ${c.straddlingBuildings} buildings straddle tile edges`,
  );
  console.log(`Manifest tiles: ${tiles.length}; GeoTIFF tiles touched: ${plan.tiles.length}`);
  console.log(
    `512 px blocks per band: ${plan.blocks} (lower bound if first tiles have data everywhere: ${plan.blocksLowerBound}); bands read: height + presence`,
  );
  console.log(`Rough estimate at ~600 KB per block per band: ${((plan.blocks * plan.bands.length * 0.6e6) / MB).toFixed(0)} MB`);
  let exact = 0;
  for (const { tile, blocks } of plan.tiles) {
    const ifd = await source.layout(tile);
    const across = Math.ceil(ifd.width / BLOCK),
      down = Math.ceil(ifd.height / BLOCK);
    let bytes = 0;
    for (const key of blocks) {
      const [row, col] = key.split('/').map(Number);
      for (const band of plan.bands) bytes += ifd.tileByteCounts[tileIndex(band, row, col, across, down)];
    }
    exact += bytes;
    console.log(
      `  ${tile.url.split('/').slice(-2).join('/')}: ${blocks.length} blocks/band, ${(bytes / MB).toFixed(1)} MB (heights + presence)`,
    );
  }
  console.log(`Exact block bytes from GeoTIFF headers (upper bound): ${(exact / MB).toFixed(1)} MB`);
  console.log(
    `Downloaded for this plan: ${((source.stats.networkBytes - manifestBytes) / MB).toFixed(2)} MB of ${HEAD_BYTES / 1024} KB headers + ${(manifestBytes / MB).toFixed(2)} MB manifests (cache hits: ${source.stats.cacheHits})`,
  );
}

function docFor(report, file) {
  const total = report.counts.google + report.counts.synthetic + report.counts.manual;
  const pct = n => `${((100 * n) / Math.max(1, total)).toFixed(1)} %`;
  return [
    '# Bản đồ 3D: dữ liệu chiều cao nhà',
    '',
    `Sinh bởi \`scripts/enrich-badiem-houses.mjs --write\` (scriptVersion ${SCRIPT_VERSION}) cho \`${path.relative(ROOT, file).replaceAll('\\', '/')}\`.`,
    'Nguồn: Google Open Buildings 2.5D Temporal (`GOOGLE/Research/open-buildings-temporal/v1`), năm 2023, giấy phép CC BY 4.0.',
    '',
    '## Nguồn chiều cao',
    '',
    '| Nguồn | Số khối | Tỉ lệ |',
    '|---|---:|---:|',
    `| google-2.5d-2023 | ${report.counts.google} | ${pct(report.counts.google)} |`,
    `| synthetic-visual-v1 (độ tin cậy < ${CONFIDENCE_MIN} hoặc không có dữ liệu) | ${report.counts.synthetic} | ${pct(report.counts.synthetic)} |`,
    `| manual (giữ nguyên) | ${report.counts.manual} | ${pct(report.counts.manual)} |`,
    '',
    '## Phân bố số tầng (khối google-2.5d-2023)',
    '',
    '| Tầng | Số khối |',
    '|---|---:|',
    ...[1, 2, 3, 4, 5].map(k => `| ${k === 5 ? '5+' : k} | ${report.levels[k]} |`),
    '',
    '## Độ dời theo ô 1 km',
    '',
    `Độ dời chung của xã: (${report.commune.dxM} m đông, ${report.commune.dyM} m bắc), cách tính: ${report.commune.from}.`,
    '',
    '| Ô | Số khối | dx (m, đông) | dy (m, bắc) | IoU | IoU gốc | Dùng |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...report.shifts.map(s => `| ${s.cell} | ${s.buildings} | ${s.dxM} | ${s.dyM} | ${s.iou} | ${s.baselineIou} | ${s.used} |`),
    '',
    `Khối GeoTIFF đã đọc: ${(report.bytesFetched / MB).toFixed(1)} MB.`,
    '',
  ].join('\n');
}

async function runWrite(opts) {
  const raw = fs.readFileSync(opts.input);
  const inputSha256 = crypto.createHash('sha256').update(raw).digest('hex');
  const collection = JSON.parse(raw.toString('utf8'));
  const source = createSource({ cacheDir: opts['cache-dir'], fetchRange: httpFetchRange });
  const { collection: out, report } = await enrichHouses(collection, source, {
    inputSha256,
    onProgress: p =>
      console.log(`[${p.phase}] ${p.done}/${p.total} cell ${p.cell} (downloaded ${(source.stats.networkBytes / MB).toFixed(1)} MB)`),
  });
  const tmp = `${opts.input}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(out));
  fs.renameSync(tmp, opts.input);
  fs.writeFileSync(opts.doc, docFor(report, opts.input));
  console.log(
    JSON.stringify({ counts: report.counts, levels: report.levels, commune: report.commune, bytesFetched: report.bytesFetched }, null, 2),
  );
  console.log(`Wrote ${opts.input} and ${opts.doc}; network ${(source.stats.networkBytes / MB).toFixed(1)} MB`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const opts = parseArgs(process.argv.slice(2));
  (opts.mode === 'plan' ? runPlan(opts) : runWrite(opts)).catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
