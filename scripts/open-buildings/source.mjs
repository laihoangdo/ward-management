import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { decodeFloatTile, parseFirstIfd, tileIndex } from './cog.mjs';

export const BUCKET_URL = 'https://storage.googleapis.com/open-buildings-temporal-data/';
export const MANIFEST_URLS = ['31', '37'].map(id => `${BUCKET_URL}v1/manifests/${id}_EPSG_32648_2023_06_30.json`);
export const HEAD_BYTES = 64 * 1024;
export const BLOCK = 512;
const GS_PREFIX = 'gs://open-buildings-temporal-data/';

/** Throw unless a bounded range [start, end] returned exactly end - start + 1 bytes. */
export function checkRangeLength(url, start, end, bytes) {
  if (end === null) return;
  const expected = end - start + 1;
  if (!(bytes instanceof Uint8Array) || bytes.length !== expected)
    throw new Error(`Range bytes=${start}-${end} of ${url}: expected ${expected} bytes, got ${bytes?.length}`);
}

/** Real HTTP range reader; end === null reads to the end of the object. Bounded ranges must answer 206 with the exact length. */
export async function httpFetchRange(url, start, end) {
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end ?? ''}` } });
  const range = `bytes=${start}-${end ?? ''}`;
  if (end === null ? !res.ok : res.status !== 206)
    throw new Error(`HTTP ${res.status} for ${url} ${range}${end === null ? '' : ' (expected 206 Partial Content)'}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  checkRangeLength(url, start, end, bytes);
  return bytes;
}

/** Tile list from one Open Buildings temporal manifest. */
export function tilesFromManifest(manifest) {
  const prefix = manifest.uriPrefix.startsWith(GS_PREFIX) ? manifest.uriPrefix.slice(GS_PREFIX.length) : manifest.uriPrefix;
  const tiles = [];
  for (const set of manifest.tilesets)
    for (const s of set.sources) {
      const t = s.affineTransform;
      if (t.scaleX !== 0.5 || t.scaleY !== -0.5) throw new Error(`Unexpected pixel size in ${s.uris[0]}`);
      if (!Number.isInteger(t.translateX * 2) || !Number.isInteger(t.translateY * 2))
        throw new Error(`Tile ${s.uris[0]} is off the 0.5 m grid`);
      tiles.push({
        url: BUCKET_URL + prefix + s.uris[0],
        originX: t.translateX,
        originY: t.translateY,
        pixel: 0.5,
        width: s.dimensions.width,
        height: s.dimensions.height,
      });
    }
  return tiles;
}

/**
 * Range-reading Open Buildings source with a byte-block disk cache (one file per sha1(url + range)).
 * stats.networkBytes counts downloaded bytes; stats.blockBytes counts compressed tile blocks read (cache or network).
 */
export function createSource({ cacheDir, fetchRange, manifestUrls = MANIFEST_URLS }) {
  const stats = { networkBytes: 0, networkRequests: 0, cacheHits: 0, blockBytes: 0 };
  const layouts = new Map();
  let tileList = null;

  async function cachedRange(url, start, end) {
    const file = path.join(
      cacheDir,
      crypto
        .createHash('sha1')
        .update(`${url}${start}-${end ?? ''}`)
        .digest('hex'),
    );
    if (fs.existsSync(file)) {
      stats.cacheHits++;
      const cached = new Uint8Array(fs.readFileSync(file));
      checkRangeLength(`${url} (cache ${file})`, start, end, cached);
      return cached;
    }
    const bytes = await fetchRange(url, start, end);
    checkRangeLength(url, start, end, bytes); // throws before anything is written to the cache
    stats.networkBytes += bytes.length;
    stats.networkRequests++;
    fs.mkdirSync(cacheDir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, file);
    return bytes;
  }

  async function layout(tile) {
    if (!layouts.has(tile.url))
      layouts.set(
        tile.url,
        cachedRange(tile.url, 0, HEAD_BYTES - 1).then(head => {
          const ifd = parseFirstIfd(head);
          if (ifd.tileWidth !== BLOCK || ifd.tileHeight !== BLOCK) throw new Error(`Expected ${BLOCK} px blocks in ${tile.url}`);
          if (ifd.width !== tile.width || ifd.height !== tile.height) throw new Error(`Size mismatch between manifest and ${tile.url}`);
          return ifd;
        }),
      );
    return layouts.get(tile.url);
  }

  return {
    stats,
    layout,
    async manifests() {
      if (!tileList) {
        tileList = [];
        for (const url of manifestUrls) {
          const bytes = await cachedRange(url, 0, null);
          tileList.push(...tilesFromManifest(JSON.parse(new TextDecoder().decode(bytes))));
        }
      }
      return tileList;
    },
    async readTile(tile, band, row, col) {
      const ifd = await layout(tile);
      const across = Math.ceil(ifd.width / BLOCK),
        down = Math.ceil(ifd.height / BLOCK);
      const i = tileIndex(band, row, col, across, down);
      const offset = ifd.tileOffsets[i],
        count = ifd.tileByteCounts[i];
      if (offset === undefined || count === undefined) throw new Error(`Block ${band}/${row}/${col} missing in ${tile.url}`);
      const bytes = await cachedRange(tile.url, offset, offset + count - 1);
      stats.blockBytes += bytes.length;
      const out = decodeFloatTile(bytes, BLOCK);
      if (out.length !== BLOCK * BLOCK) throw new Error(`Block ${band}/${row}/${col} of ${tile.url} decoded to ${out.length} values`);
      return out;
    },
  };
}
