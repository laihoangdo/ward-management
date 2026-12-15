import zlib from 'node:zlib';

const TAG = { width: 256, height: 257, samples: 277, tileWidth: 322, tileHeight: 323, tileOffsets: 324, tileByteCounts: 325 };
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 16: 8 };

/** Parse the first IFD of a little-endian classic TIFF (not BigTIFF) from its leading bytes. */
export function parseFirstIfd(head) {
  const dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (head.length < 8 || dv.getUint16(0, true) !== 0x4949) throw new Error('Only little-endian TIFF is supported');
  const magic = dv.getUint16(2, true);
  if (magic === 43) throw new Error('BigTIFF is not supported');
  if (magic !== 42) throw new Error('Not a TIFF file');
  const ifd = dv.getUint32(4, true);
  const count = dv.getUint16(ifd, true);
  const read = (type, off) => (type === 3 ? dv.getUint16(off, true) : dv.getUint32(off, true));
  const tags = {};
  for (let n = 0; n < count; n++) {
    const e = ifd + 2 + n * 12;
    const tag = dv.getUint16(e, true);
    const type = dv.getUint16(e + 2, true);
    const num = dv.getUint32(e + 4, true);
    const size = TYPE_SIZE[type] ?? 1;
    const at = num * size <= 4 ? e + 8 : dv.getUint32(e + 8, true);
    if (at + num * size > head.length) throw new Error(`TIFF tag ${tag} lies beyond the supplied header bytes`);
    const values = [];
    for (let i = 0; i < num; i++) values.push(read(type, at + i * size));
    tags[tag] = values;
  }
  const one = tag => {
    if (!tags[tag]) throw new Error(`Missing TIFF tag ${tag}`);
    return tags[tag][0];
  };
  return {
    width: one(TAG.width),
    height: one(TAG.height),
    tileWidth: one(TAG.tileWidth),
    tileHeight: one(TAG.tileHeight),
    tileOffsets:
      tags[TAG.tileOffsets] ??
      (() => {
        throw new Error('Missing TIFF tag 324');
      })(),
    tileByteCounts:
      tags[TAG.tileByteCounts] ??
      (() => {
        throw new Error('Missing TIFF tag 325');
      })(),
    bands: tags[TAG.samples] ? tags[TAG.samples][0] : 1,
  };
}

/** Inflate a deflate-compressed float32 tile and undo floating-point predictor 3. */
export function decodeFloatTile(compressed, tileWidth) {
  const raw = zlib.inflateSync(compressed);
  const rowBytes = tileWidth * 4;
  const rows = raw.length / rowBytes;
  const out = new Float32Array(tileWidth * rows);
  const dv = new DataView(new ArrayBuffer(4));
  for (let y = 0; y < rows; y++) {
    const row = raw.subarray(y * rowBytes, (y + 1) * rowBytes);
    for (let i = 1; i < rowBytes; i++) row[i] = (row[i] + row[i - 1]) & 0xff;
    for (let x = 0; x < tileWidth; x++) {
      for (let k = 0; k < 4; k++) dv.setUint8(k, row[k * tileWidth + x]);
      out[y * tileWidth + x] = dv.getFloat32(0, false);
    }
  }
  return out;
}

export function tileIndex(band, row, col, tilesAcross, tilesDown) {
  return band * tilesAcross * tilesDown + row * tilesAcross + col;
}
