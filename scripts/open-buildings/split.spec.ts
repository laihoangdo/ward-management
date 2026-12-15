import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  assignHamlets,
  buildIndex,
  featureCenter,
  hamletsFromBoundaries,
  pointInGeometry,
  quantize,
  serializeCollection,
} from './split.mjs';

const square = (x0: number, y0: number, x1: number, y1: number) => [
  [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ],
];

function house(id: string, x0: number, y0: number, x1: number, y1: number) {
  return { type: 'Feature', properties: { id }, geometry: { type: 'Polygon', coordinates: square(x0, y0, x1, y1) } };
}

describe('pointInGeometry', () => {
  it('handles MultiPolygon', () => {
    const geometry = { type: 'MultiPolygon', coordinates: [square(0, 0, 1, 1), square(5, 5, 6, 6)] };
    expect(pointInGeometry([0.5, 0.5], geometry)).toBe(true);
    expect(pointInGeometry([5.5, 5.5], geometry)).toBe(true);
    expect(pointInGeometry([3, 3], geometry)).toBe(false);
  });
  it('treats holes as outside', () => {
    const geometry = { type: 'Polygon', coordinates: [...square(0, 0, 10, 10), ...square(4, 4, 6, 6)] };
    expect(pointInGeometry([5, 5], geometry)).toBe(false);
    expect(pointInGeometry([2, 2], geometry)).toBe(true);
  });
});

describe('featureCenter', () => {
  it('averages outer ring vertices without the closing duplicate', () => {
    expect(featureCenter(house('a', 0, 0, 2, 4))).toEqual([1, 2]);
  });
});

describe('quantize', () => {
  it('rounds coordinates to 7 digits by default', () => {
    const g = quantize({ type: 'Polygon', coordinates: [[[106.123456789, 10.987654321]]] });
    expect(g.coordinates[0][0]).toEqual([106.1234568, 10.9876543]);
  });
  it('keeps MultiPolygon structure', () => {
    const g = quantize({ type: 'MultiPolygon', coordinates: [[[[1.123456789, 2]]]] }, 3);
    expect(g.coordinates[0][0][0]).toEqual([1.123, 2]);
  });
});

describe('assignHamlets', () => {
  const hamlets = [
    { id: 2, code: 'B', name: 'B', geometry: { type: 'Polygon', coordinates: square(10, 0, 20, 10) } },
    { id: 1, code: 'A', name: 'A', geometry: { type: 'Polygon', coordinates: square(0, 0, 10, 10) } },
  ];
  it('splits into hamlets and _outside; a centre exactly on the shared boundary lands in exactly one hamlet', () => {
    const features = [house('in-a', 2, 2, 4, 4), house('in-b', 12, 2, 14, 4), house('out', 50, 50, 52, 52), house('edge', 9, 4, 11, 6)];
    const groups = assignHamlets(features, hamlets);
    expect(groups.get('A')!.map(f => f.properties.id)).toEqual(['in-a']);
    expect(groups.get('B')!.map(f => f.properties.id)).toEqual(['in-b', 'edge']);
    expect(groups.get('_outside')!.map(f => f.properties.id)).toEqual(['out']);
    expect([...groups.values()].reduce((n, g) => n + g.length, 0)).toBe(4);
  });
});

describe('buildIndex', () => {
  it('reports bytes, sha256, count and bbox matching the serialized file', () => {
    const hamlets = [{ id: 1, code: 'A', name: 'Ap A', geometry: { type: 'Polygon', coordinates: square(0, 0, 10, 10) } }];
    const groups = new Map([
      ['A', [house('a1', 1, 2, 3, 4), house('a2', 5, 1, 8, 9)]],
      ['_outside', [house('o', 50, 50, 52, 53)]],
    ]);
    const index = buildIndex(groups, hamlets, { boundaryVersion: 'v1' });
    expect(index.version).toBe(1);
    expect(index.boundaryVersion).toBe('v1');
    expect(index.generatedFrom).toBe('badiem-houses.geojson');
    const a = index.hamlets.find((h: any) => h.code === 'A')!;
    const text = serializeCollection(groups.get('A')!);
    expect(a).toMatchObject({ id: 1, name: 'Ap A', file: 'A.json', count: 2, bbox: [1, 1, 8, 9], bytes: Buffer.byteLength(text) });
    expect(a.sha256).toBe(crypto.createHash('sha256').update(text).digest('hex'));
    const o = index.hamlets.find((h: any) => h.code === '_outside')!;
    expect(o).toMatchObject({ id: null, name: 'Ngoài ranh ấp', file: '_outside.json', count: 1, bbox: [50, 50, 52, 53] });
  });
});

describe('hamletsFromBoundaries', () => {
  const boundary = (properties: Record<string, unknown>) => ({
    type: 'Feature',
    properties: { code: 'A', name: 'Ấp A', ...properties },
    geometry: { type: 'Polygon', coordinates: square(0, 0, 1, 1) },
  });

  it('reads the hamlet id from `id` or `hamletId`', () => {
    const hamlets = hamletsFromBoundaries({ features: [boundary({ id: 3 }), boundary({ hamletId: '7', code: 'B' })] });
    expect(hamlets.map(h => [h.id, h.code])).toEqual([
      [3, 'A'],
      [7, 'B'],
    ]);
  });

  it('fails loudly, naming the feature, when a boundary has no numeric id', () => {
    expect(() => hamletsFromBoundaries({ features: [boundary({ id: 1 }), boundary({ name: 'Ấp lỗi' })] })).toThrow(/feature 1/);
    expect(() => hamletsFromBoundaries({ features: [boundary({ hamletId: 'abc' })] })).toThrow(/feature 0/);
  });
});
