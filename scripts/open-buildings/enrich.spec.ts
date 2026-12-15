import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enrichHouses } from '../enrich-badiem-houses.mjs';
import { wgs84ToUtm48 } from './geo.mjs';
import { createSource, httpFetchRange } from './source.mjs';

const ORIGIN_X = 675100;
const ORIGIN_Y = 1200900;
const SIZE = 512;
const MANIFEST_URL = 'https://example.test/manifests/99.json';
const TILE_BASE = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/99';

/** Numeric inverse of wgs84ToUtm48 (Newton iterations with a finite-difference Jacobian). */
function utmToLonLat(x: number, y: number): [number, number] {
  let lon = 106.6,
    lat = 10.85;
  for (let n = 0; n < 8; n++) {
    const [fx, fy] = wgs84ToUtm48(lon, lat);
    const d = 1e-6;
    const [ax, ay] = wgs84ToUtm48(lon + d, lat);
    const [bx, by] = wgs84ToUtm48(lon, lat + d);
    const j11 = (ax - fx) / d,
      j21 = (ay - fy) / d,
      j12 = (bx - fx) / d,
      j22 = (by - fy) / d;
    const det = j11 * j22 - j12 * j21;
    const ex = x - fx,
      ey = y - fy;
    lon += (j22 * ex - j12 * ey) / det;
    lat += (-j21 * ex + j11 * ey) / det;
  }
  return [lon, lat];
}

/** A footprint ex..ex+8 m east and sy..sy+10 m south of the tile's top-left corner. */
function house(id: string, ex: number, sy: number, extra: Record<string, unknown> = {}) {
  const x0 = ORIGIN_X + ex,
    x1 = x0 + 8,
    y0 = ORIGIN_Y - sy,
    y1 = y0 - 10;
  const ring = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ].map(([x, y]) => utmToLonLat(x, y));
  return {
    type: 'Feature',
    properties: {
      buildingId: id,
      height: 3.2,
      estimated: true,
      levels: 1,
      floorHeight: 3.2,
      wallColor: '#cab99f',
      visualizationSource: 'synthetic-visual-v1',
      heightSource: 'synthetic-visual-v1',
      ...extra,
    },
    geometry: { type: 'MultiPolygon', coordinates: [[ring]] },
    id,
  };
}

const LEFT = [20, 50, 80];
const RIGHT = [150, 180, 210];
const ROW = 100;

const FAR_EX = 1050; // 1 km east: a second cell with a single building

function collection(withFar = false) {
  return {
    type: 'FeatureCollection',
    name: 'badiem_houses',
    features: [
      ...LEFT.map((ex, k) => house(`left-${k}`, ex, ROW)),
      ...RIGHT.map((ex, k) => house(`right-${k}`, ex, ROW)),
      house('low-confidence', 100, 180),
      house('manual-height', 20, 180, { heightSource: 'manual', estimated: false, height: 9.6, levels: 3 }),
      house('manual-appearance', 50, 180, { appearanceSource: 'manual' }),
      ...(withFar ? [house('far', FAR_EX, ROW)] : []),
    ],
    visualizationProvenance: { source: 'test', synthetic: true },
  };
}

function encodeFloatTile(values: Float32Array): Buffer {
  const rowBytes = SIZE * 4;
  const out = Buffer.alloc(values.length * 4);
  const dv = new DataView(new ArrayBuffer(4));
  for (let y = 0; y < SIZE; y++) {
    const planes = new Uint8Array(rowBytes);
    for (let x = 0; x < SIZE; x++) {
      dv.setFloat32(0, values[y * SIZE + x], false);
      for (let k = 0; k < 4; k++) planes[k * SIZE + x] = dv.getUint8(k);
    }
    for (let i = rowBytes - 1; i >= 1; i--) planes[i] = (planes[i] - planes[i - 1]) & 0xff;
    out.set(planes, y * rowBytes);
  }
  return zlib.deflateSync(out);
}

/** Planar 3-band float32 GeoTIFF with a single 512 x 512 block per band. */
function buildTiff(bands: Float32Array[]): Uint8Array {
  const blocks = bands.map(encodeFloatTile);
  const entries: [number, number, number, number][] = [
    [256, 4, 1, SIZE],
    [257, 4, 1, SIZE],
    [277, 3, 1, 3],
    [284, 3, 1, 2],
    [322, 4, 1, SIZE],
    [323, 4, 1, SIZE],
    [324, 4, 3, 112],
    [325, 4, 3, 124],
  ];
  let at = 136;
  const offsets = blocks.map(b => {
    const o = at;
    at += b.length;
    return o;
  });
  // Real GeoTIFFs are far larger than the 64 KB header read; pad so bounded ranges are always satisfiable.
  const buf = Buffer.alloc(Math.max(at, 70 * 1024));
  buf.write('II', 0, 'latin1');
  buf.writeUInt16LE(42, 2);
  buf.writeUInt32LE(8, 4);
  buf.writeUInt16LE(entries.length, 8);
  entries.forEach(([tag, type, count, value], n) => {
    const e = 10 + n * 12;
    buf.writeUInt16LE(tag, e);
    buf.writeUInt16LE(type, e + 2);
    buf.writeUInt32LE(count, e + 4);
    if (type === 3 && count === 1) buf.writeUInt16LE(value, e + 8);
    else buf.writeUInt32LE(value, e + 8);
  });
  offsets.forEach((o, k) => buf.writeUInt32LE(o, 112 + k * 4));
  blocks.forEach((b, k) => buf.writeUInt32LE(b.length, 124 + k * 4));
  blocks.forEach((b, k) => b.copy(buf, offsets[k]));
  return new Uint8Array(buf);
}

/** Paint a rectangle (metres east/south of the tile corner) into a band. */
function paint(band: Float32Array, ex0: number, ex1: number, sy0: number, sy1: number, value: number) {
  for (let r = Math.round(sy0 * 2); r < Math.round(sy1 * 2); r++)
    for (let c = Math.round(ex0 * 2); c < Math.round(ex1 * 2); c++) band[r * SIZE + c] = value;
}

/** Google sees every house 5 m further north than the app footprint, 7 m tall (9 m in tile 2's right half). */
function tiles() {
  const make = (fillH: number, fillP: number) => [new Float32Array(SIZE * SIZE), new Float32Array(SIZE * SIZE).fill(fillH), new Float32Array(SIZE * SIZE).fill(fillP)];
  const t1 = make(0, 0.02);
  const t2 = make(0, 0.02);
  for (const ex of RIGHT) {
    paint(t1[1], ex, ex + 8, ROW - 5, ROW + 5, 7);
    paint(t1[2], ex, ex + 8, ROW - 5, ROW + 5, 0.9);
    paint(t2[1], ex, ex + 8, ROW - 5, ROW + 5, 9);
    paint(t2[2], ex, ex + 8, ROW - 5, ROW + 5, 0.9);
  }
  for (const ex of LEFT) {
    paint(t2[1], ex, ex + 8, ROW - 5, ROW + 5, 7);
    paint(t2[2], ex, ex + 8, ROW - 5, ROW + 5, 0.9);
  }
  // Ground with a little elevation and low presence: valid data but not a building.
  paint(t2[1], 95, 115, 170, 195, 3);
  paint(t2[2], 95, 115, 170, 195, 0.1);
  // S2 cell edge: the left half of tile 1 has no data.
  for (const band of t1) paint(band, 0, 128, 0, 256, -99);
  // Tile 3 sits 1 km east: Google sees the lone 'far' house 5 m north, 10 m tall.
  const t3 = make(0, 0.02);
  paint(t3[1], FAR_EX - 1000, FAR_EX - 992, ROW - 5, ROW + 5, 10);
  paint(t3[2], FAR_EX - 1000, FAR_EX - 992, ROW - 5, ROW + 5, 0.9);
  return [buildTiff(t1), buildTiff(t2), buildTiff(t3)];
}

function fakeStorage(withFar = false) {
  const [t1, t2, t3] = tiles();
  const transform = (x: number) => ({ scaleX: 0.5, translateX: x, scaleY: -0.5, translateY: ORIGIN_Y });
  const manifest = {
    uriPrefix: 'gs://open-buildings-temporal-data/v1/geotiffs/99',
    tilesets: [
      {
        sources: [
          { uris: ['a_2023_06_30/t1.tif'], affineTransform: transform(ORIGIN_X), dimensions: { width: SIZE, height: SIZE } },
          { uris: ['a_2023_06_30/t2.tif'], affineTransform: transform(ORIGIN_X), dimensions: { width: SIZE, height: SIZE } },
          ...(withFar
            ? [{ uris: ['a_2023_06_30/t3.tif'], affineTransform: transform(ORIGIN_X + 1000), dimensions: { width: SIZE, height: SIZE } }]
            : []),
        ],
      },
    ],
  };
  const files = new Map<string, Uint8Array>([
    [MANIFEST_URL, new TextEncoder().encode(JSON.stringify(manifest))],
    [`${TILE_BASE}a_2023_06_30/t1.tif`, t1],
    [`${TILE_BASE}a_2023_06_30/t2.tif`, t2],
    [`${TILE_BASE}a_2023_06_30/t3.tif`, t3],
  ]);
  return vi.fn(async (url: string, start: number, end: number | null) => {
    const file = files.get(url);
    if (!file) throw new Error(`404 ${url}`);
    return file.slice(start, end === null ? file.length : end + 1);
  });
}

let cacheDir: string;
beforeEach(() => {
  cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ob-enrich-'));
});
afterEach(() => {
  fs.rmSync(cacheDir, { recursive: true, force: true });
});

async function run(fetchRange = fakeStorage(), withFar = false) {
  const source = createSource({ cacheDir, fetchRange, manifestUrls: [MANIFEST_URL] });
  const result = await enrichHouses(collection(withFar), source, { minBuildings: 3 });
  return { ...result, fetchRange };
}

const props = (c: { features: { properties: Record<string, any> }[] }, id: string) => c.features.find(f => f.properties.buildingId === id)!.properties;

describe('enrichHouses', () => {
  it('applies the cell shift and writes google height', async () => {
    const { collection: out, report } = await run();
    const p = props(out, 'right-1');
    expect(p).toMatchObject({ height: 7, levels: 2, floorHeight: 3.5, estimated: true, heightSource: 'google-2.5d-2023', heightConfidence: 1 });
    expect(report.shifts).toHaveLength(1);
    expect(report.shifts[0]).toMatchObject({ dxM: 0, dyM: 5, used: 'local' });
    expect(report.shifts[0].iou).toBeGreaterThan(report.shifts[0].baselineIou + 0.03);
    expect(report.counts).toMatchObject({ google: 6, synthetic: 1 });
    expect(report.levels).toEqual({ 1: 0, 2: 6, 3: 0, 4: 0, 5: 0 });
    expect(out.visualizationProvenance).toMatchObject({
      source: 'test',
      heightSource: { dataset: 'GOOGLE/Research/open-buildings-temporal/v1', year: 2023, licence: 'CC BY 4.0', scriptVersion: 1 },
    });
    expect(out.visualizationProvenance.heightSource.inputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(out.features.map((f: { id: string }) => f.id)).toEqual(collection().features.map(f => f.id));
  });

  it('reads pixels from the second tile where the first is -99', async () => {
    const { collection: out } = await run();
    for (const id of ['left-0', 'left-1', 'left-2', 'right-0', 'right-2'])
      expect(props(out, id)).toMatchObject({ height: 7, heightSource: 'google-2.5d-2023' });
  });

  it('keeps manual buildings untouched', async () => {
    const { collection: out } = await run();
    const original = collection().features;
    for (const id of ['manual-height', 'manual-appearance'])
      expect(out.features.find((f: { id: string }) => f.id === id)).toEqual(original.find(f => f.id === id));
  });

  it('falls back to synthetic below confidence 0.3', async () => {
    const { collection: out } = await run();
    expect(props(out, 'low-confidence')).toEqual({ ...collection().features[6].properties, heightSource: 'synthetic-visual-v1', heightConfidence: 0 });
  });

  it('is idempotent and cached', async () => {
    const first = await run();
    expect(first.fetchRange.mock.calls.length).toBeGreaterThan(0);
    const second = await run();
    expect(second.fetchRange).toHaveBeenCalledTimes(0);
    expect(JSON.stringify(second.collection)).toEqual(JSON.stringify(first.collection));
    expect(JSON.stringify(second.report)).toEqual(JSON.stringify(first.report));
  });

  it('uses the commune shift for a cell with fewer than minBuildings buildings', async () => {
    const { collection: out, report } = await run(fakeStorage(true), true);
    expect(report.shifts.map((s: { cell: string; used: string }) => [s.cell, s.used])).toEqual([
      ['675_1200', 'local'],
      ['676_1200', 'commune'],
    ]);
    expect(report.commune).toMatchObject({ dxM: 0, dyM: 5, from: 'median-of-local-cells' });
    expect(report.shifts[1]).toMatchObject({ buildings: 1, dxM: 0, dyM: 5 });
    // Unshifted, only half the footprint would be built (confidence 0.5); the commune shift gives full overlap.
    expect(props(out, 'far')).toMatchObject({ height: 10, levels: 3, heightSource: 'google-2.5d-2023', heightConfidence: 1 });
  });
});

describe('createSource', () => {
  it('rejects a short bounded range and does not cache it', async () => {
    const url = `${TILE_BASE}short.tif`;
    const fetchRange = vi.fn(async () => new Uint8Array(10));
    const source = createSource({ cacheDir, fetchRange, manifestUrls: [] });
    const tile = { url, originX: ORIGIN_X, originY: ORIGIN_Y, pixel: 0.5, width: SIZE, height: SIZE };
    await expect(source.readTile(tile, 1, 0, 0)).rejects.toThrow(/expected 65536 bytes, got 10/);
    expect(fs.readdirSync(cacheDir)).toEqual([]);
  });

  it('httpFetchRange requires 206 and the exact length for bounded ranges', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      spy.mockResolvedValueOnce(new Response(new Uint8Array(4), { status: 200 }));
      await expect(httpFetchRange('https://example.test/a', 0, 3)).rejects.toThrow(/HTTP 200.*expected 206/);
      spy.mockResolvedValueOnce(new Response(new Uint8Array(3), { status: 206 }));
      await expect(httpFetchRange('https://example.test/a', 0, 3)).rejects.toThrow(/expected 4 bytes, got 3/);
      spy.mockResolvedValueOnce(new Response(new Uint8Array(4), { status: 206 }));
      await expect(httpFetchRange('https://example.test/a', 0, 3)).resolves.toHaveLength(4);
    } finally {
      spy.mockRestore();
    }
  });
});
