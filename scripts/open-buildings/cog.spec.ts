import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeFloatTile, parseFirstIfd, tileIndex } from './cog.mjs';

function encodeFloatTile(values: Float32Array, tileWidth: number): Buffer {
  const rows = values.length / tileWidth;
  const rowBytes = tileWidth * 4;
  const out = Buffer.alloc(values.length * 4);
  const dv = new DataView(new ArrayBuffer(4));
  for (let y = 0; y < rows; y++) {
    const planes = new Uint8Array(rowBytes);
    for (let x = 0; x < tileWidth; x++) {
      dv.setFloat32(0, values[y * tileWidth + x], false);
      for (let k = 0; k < 4; k++) planes[k * tileWidth + x] = dv.getUint8(k);
    }
    for (let i = rowBytes - 1; i >= 1; i--) planes[i] = (planes[i] - planes[i - 1]) & 0xff;
    out.set(planes, y * rowBytes);
  }
  return zlib.deflateSync(out);
}

function buildHeader(magic: number): Uint8Array {
  const buf = Buffer.alloc(512);
  buf.write('II', 0, 'latin1');
  buf.writeUInt16LE(magic, 2);
  buf.writeUInt32LE(8, 4);
  const entries: [number, number, number, number][] = [
    [256, 4, 1, 25000],
    [257, 4, 1, 25000],
    [277, 3, 1, 3],
    [322, 4, 1, 512],
    [323, 4, 1, 512],
    [324, 4, 3, 300],
    [325, 4, 3, 330],
  ];
  buf.writeUInt16LE(entries.length, 8);
  entries.forEach(([tag, type, count, value], n) => {
    const e = 10 + n * 12;
    buf.writeUInt16LE(tag, e);
    buf.writeUInt16LE(type, e + 2);
    buf.writeUInt32LE(count, e + 4);
    buf.writeUInt32LE(value, e + 8);
  });
  [1000, 2000, 3000].forEach((v, i) => buf.writeUInt32LE(v, 300 + i * 4));
  [10, 20, 30].forEach((v, i) => buf.writeUInt32LE(v, 330 + i * 4));
  return new Uint8Array(buf);
}

describe('cog', () => {
  it('round-trips a float tile through predictor 3', () => {
    const v = new Float32Array([0, 3.5, -99, 62.5, 1, 2, 3, 4, 0.25, -1, 70, 0.5, 9, 8, 7, 6]);
    expect(Array.from(decodeFloatTile(encodeFloatTile(v, 4), 4))).toEqual(Array.from(v));
  });
  it('parses the first IFD', () => {
    const ifd = parseFirstIfd(buildHeader(42));
    expect(ifd).toMatchObject({ width: 25000, height: 25000, tileWidth: 512, tileHeight: 512, bands: 3 });
    expect(ifd.tileOffsets).toEqual([1000, 2000, 3000]);
    expect(ifd.tileByteCounts).toEqual([10, 20, 30]);
  });
  it('rejects BigTIFF', () => {
    expect(() => parseFirstIfd(buildHeader(43))).toThrow(/BigTIFF/);
  });
  it('computes tile index', () => {
    expect(tileIndex(2, 3, 4, 49, 49)).toBe(2 * 49 * 49 + 3 * 49 + 4);
  });
});
