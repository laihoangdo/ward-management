import { describe, expect, it } from 'vitest';
import { rasterizePolygon, wgs84ToUtm48 } from './geo.mjs';

describe('geo', () => {
  it('projects to UTM 48N like PostGIS', () => {
    const [x, y] = wgs84ToUtm48(106.6032, 10.8553);
    expect(x).toBeCloseTo(675245.985, 2);
    expect(y).toBeCloseTo(1200441.796, 2);
  });
  it('rasterizes a square minus its hole', () => {
    const hits = new Set<string>();
    rasterizePolygon(
      [
        [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
        [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
      ],
      (x: number, y: number) => [x, y],
      20,
      20,
      (i: number, j: number) => hits.add(`${i},${j}`),
    );
    expect(hits.size).toBe(100 - 4);
    expect(hits.has('5,5')).toBe(false);
  });
});
