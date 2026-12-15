import { describe, expect, it, vi } from 'vitest';

import { createHamletHouseLoader, hamletFileUrl, type HamletIndex, type HamletIndexEntry } from './hamletHouseLoader';
import type { FieldHouse } from './fieldHouseGeometry';

function entry(id: number | null, code: string, bbox: [number, number, number, number]): HamletIndexEntry {
  return { id, code, name: code, file: `${code}.json`, bbox, count: 1, bytes: 10, sha256: 'abcdef0123456789' };
}

const house = (): FieldHouse[] => [
  { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [] } } as unknown as FieldHouse,
];

function makeIndex(entries: HamletIndexEntry[]): HamletIndex {
  return { version: 1, boundaryVersion: 'v1', hamlets: entries };
}

describe('hamletFileUrl', () => {
  it('appends 8-char version', () => {
    expect(hamletFileUrl(entry(1, 'a', [0, 0, 1, 1]))).toBe('/content/data/houses/a.json?v=abcdef01');
  });
});

describe('createHamletHouseLoader', () => {
  it('limits concurrency and starts nearest-first', async () => {
    const entries = [1, 2, 3, 4, 5].map(i => entry(i, `h${i}`, [i * 10, 0, i * 10 + 1, 1]));
    const started: string[] = [];
    let running = 0;
    let max = 0;
    const fetchHamlet = vi.fn(async (e: HamletIndexEntry) => {
      started.push(e.code);
      running++;
      max = Math.max(max, running);
      await new Promise(r => setTimeout(r, 5));
      running--;
      return house();
    });
    const loader = createHamletHouseLoader({ index: makeIndex(entries), fetchHamlet, onHouses: vi.fn() });
    await loader.loadViewport([0, 0, 100, 1], [30.5, 0.5]);
    expect(max).toBeLessThanOrEqual(2);
    expect(started[0]).toBe('h3');
    expect(new Set(started.slice(0, 3))).toEqual(new Set(['h3', 'h2', 'h4']));
    expect(started).toHaveLength(5);
    expect(loader.loaded().size).toBe(5);
  });

  it('dedupes concurrent loadHamlet calls', async () => {
    const fetchHamlet = vi.fn(async () => house());
    const onHouses = vi.fn();
    const loader = createHamletHouseLoader({ index: makeIndex([entry(1, 'h1', [0, 0, 1, 1])]), fetchHamlet, onHouses });
    await Promise.all([loader.loadHamlet(1), loader.loadHamlet(1)]);
    await loader.loadHamlet(1);
    expect(fetchHamlet).toHaveBeenCalledTimes(1);
    expect(onHouses).toHaveBeenCalledTimes(1);
  });

  it('loadHamlet(null/_outside) is a no-op when index has no such entry', async () => {
    const fetchHamlet = vi.fn(async () => house());
    const loader = createHamletHouseLoader({ index: makeIndex([entry(1, 'h1', [0, 0, 1, 1])]), fetchHamlet, onHouses: vi.fn() });
    await loader.loadHamlet('_outside');
    await loader.loadHamlet(null);
    await loader.loadHamlet(99);
    expect(fetchHamlet).not.toHaveBeenCalled();
  });

  it('loadHamlet(_outside) loads the entry with null id', async () => {
    const fetchHamlet = vi.fn(async () => house());
    const loader = createHamletHouseLoader({ index: makeIndex([entry(null, '_outside', [0, 0, 1, 1])]), fetchHamlet, onHouses: vi.fn() });
    await loader.loadHamlet('_outside');
    expect(fetchHamlet).toHaveBeenCalledTimes(1);
    expect(loader.loaded().has('_outside')).toBe(true);
  });

  it('failed hamlet does not break loadViewport and is retried', async () => {
    const entries = [entry(1, 'h1', [0, 0, 1, 1]), entry(2, 'h2', [2, 0, 3, 1])];
    let failH1 = true;
    const fetchHamlet = vi.fn(async (e: HamletIndexEntry) => {
      if (e.code === 'h1' && failH1) throw new Error('boom');
      return house();
    });
    const onHouses = vi.fn();
    const loader = createHamletHouseLoader({ index: makeIndex(entries), fetchHamlet, onHouses });
    await expect(loader.loadViewport([0, 0, 3, 1], [0.5, 0.5])).resolves.toBeUndefined();
    expect(onHouses).toHaveBeenCalledTimes(1);
    expect(onHouses.mock.calls[0][1].code).toBe('h2');
    expect([...loader.failed()]).toEqual(['h1']);
    await expect(loader.loadHamlet(1)).rejects.toThrow('boom');
    failH1 = false;
    await loader.loadViewport([0, 0, 3, 1], [0.5, 0.5]);
    expect(loader.failed().size).toBe(0);
    expect(loader.loaded().has('h1')).toBe(true);
    expect(onHouses).toHaveBeenCalledTimes(2);
  });

  it('loadAt loads every hamlet whose bbox contains the point', async () => {
    const entries = [entry(1, 'h1', [0, 0, 2, 2]), entry(2, 'h2', [1, 1, 3, 3]), entry(3, 'h3', [5, 5, 6, 6])];
    const fetchHamlet = vi.fn(async () => house());
    const loader = createHamletHouseLoader({ index: makeIndex(entries), fetchHamlet, onHouses: vi.fn() });
    await loader.loadAt([1.5, 1.5]);
    expect([...loader.loaded()].sort()).toEqual(['h1', 'h2']);
  });
});
