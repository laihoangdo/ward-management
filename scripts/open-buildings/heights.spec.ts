import { describe, expect, it } from 'vitest';
import { bestShift, buildingHeight, levelsFor } from './heights.mjs';

describe('heights', () => {
  it('takes the median of built pixels and ignores no-data', () => {
    const s = [6, 6.5, 7, 30].map(h => ({ height: h, presence: 0.9 })).concat([{ height: -99, presence: -99 }, { height: 2, presence: 0.1 }]);
    expect(buildingHeight(s)).toEqual({ height: 6.75, confidence: 4 / 5 });
  });
  it('returns null when no pixel has data', () => {
    expect(buildingHeight([{ height: -99, presence: -99 }])).toBeNull();
  });
  it('reports low confidence below 0.3 built share', () => {
    expect(buildingHeight([{ height: 5, presence: 0.2 }, { height: 5, presence: 0.1 }, { height: 6, presence: 0.9 }])!.confidence).toBeCloseTo(1 / 3);
  });
  it('clamps height to 2.5-70', () => {
    expect(buildingHeight([{ height: 1, presence: 0.9 }])!.height).toBe(2.5);
    expect(buildingHeight([{ height: 120, presence: 0.9 }])!.height).toBe(70);
  });
  it('finds the shift that maximises the score and keeps the zero baseline', () => {
    const r = bestShift((dx: number, dy: number) => -((dx + 1) ** 2 + (dy - 5.5) ** 2));
    expect([r.dxM, r.dyM]).toEqual([-1, 5.5]);
    expect(r.baseline).toBe(-(1 + 30.25));
  });
  it('clamps levels to 1-20', () => {
    expect([levelsFor(2.5), levelsFor(6), levelsFor(80)]).toEqual([1, 2, 20]);
  });
});
