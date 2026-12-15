import type { FieldHouse } from './fieldHouseGeometry';

export interface HamletIndexEntry {
  id: number | null;
  code: string;
  name: string;
  file: string;
  bbox: [number, number, number, number];
  count: number;
  bytes: number;
  sha256: string;
}

export interface HamletIndex {
  version: 1;
  boundaryVersion: string;
  hamlets: HamletIndexEntry[];
}

export type Bounds = [number, number, number, number];

export interface HamletHouseLoader {
  loadHamlet(id: number | null | '_outside'): Promise<void>;
  loadAt(lngLat: [number, number]): Promise<void>;
  loadViewport(bounds: Bounds, center: [number, number]): Promise<void>;
  loaded(): ReadonlySet<string>;
  failed(): ReadonlySet<string>;
}

export interface HamletHouseLoaderOptions {
  index: HamletIndex;
  fetchHamlet: (entry: HamletIndexEntry, signal: AbortSignal) => Promise<FieldHouse[]>;
  onHouses: (houses: FieldHouse[], entry: HamletIndexEntry) => void;
  maxConcurrent?: number;
  signal?: AbortSignal;
}

export function hamletFileUrl(entry: HamletIndexEntry): string {
  return `/content/data/houses/${entry.file}?v=${entry.sha256.slice(0, 8)}`;
}

function distanceToCenter(bbox: Bounds, center: [number, number]): number {
  const dx = (bbox[0] + bbox[2]) / 2 - center[0];
  const dy = (bbox[1] + bbox[3]) / 2 - center[1];
  return dx * dx + dy * dy;
}

export function createHamletHouseLoader(options: HamletHouseLoaderOptions): HamletHouseLoader {
  const { index, fetchHamlet, onHouses, signal } = options;
  const maxConcurrent = Math.max(1, options.maxConcurrent ?? 2);
  const inflight = new Map<string, Promise<void>>();
  const loadedSet = new Set<string>();
  const failedSet = new Set<string>();
  const waiters: (() => void)[] = [];
  let active = 0;

  const acquire = (): Promise<void> => {
    if (active < maxConcurrent) {
      active++;
      return Promise.resolve();
    }
    return new Promise<void>(resolve => waiters.push(resolve));
  };
  const release = (): void => {
    const next = waiters.shift();
    if (next) {
      next(); // slot handed over; active unchanged
    } else {
      active--;
    }
  };

  const run = async (entry: HamletIndexEntry): Promise<void> => {
    await acquire();
    try {
      const controller = new AbortController();
      if (signal?.aborted) {
        controller.abort();
      }
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const houses = await fetchHamlet(entry, controller.signal);
        onHouses(houses, entry);
        loadedSet.add(entry.code);
        failedSet.delete(entry.code);
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    } catch (error) {
      failedSet.add(entry.code);
      throw error;
    } finally {
      release();
    }
  };

  const load = (entry: HamletIndexEntry): Promise<void> => {
    if (loadedSet.has(entry.code)) {
      return Promise.resolve();
    }
    const existing = inflight.get(entry.code);
    if (existing) {
      return existing;
    }
    const promise = run(entry).finally(() => inflight.delete(entry.code));
    inflight.set(entry.code, promise);
    return promise;
  };

  const findEntry = (id: number | null | '_outside'): HamletIndexEntry | undefined =>
    id === null || id === '_outside'
      ? index.hamlets.find(h => h.id === null || h.code === '_outside')
      : index.hamlets.find(h => h.id === id);

  return {
    async loadHamlet(id) {
      const entry = findEntry(id);
      if (entry) {
        await load(entry);
      }
    },
    async loadAt([lng, lat]) {
      const hits = index.hamlets.filter(h => lng >= h.bbox[0] && lng <= h.bbox[2] && lat >= h.bbox[1] && lat <= h.bbox[3]);
      await Promise.all(hits.map(load));
    },
    async loadViewport(bounds, center) {
      const hits = index.hamlets
        .filter(h => h.bbox[0] <= bounds[2] && h.bbox[2] >= bounds[0] && h.bbox[1] <= bounds[3] && h.bbox[3] >= bounds[1])
        .sort((a, b) => distanceToCenter(a.bbox, center) - distanceToCenter(b.bbox, center));
      await Promise.allSettled(hits.map(load));
    },
    loaded: () => loadedSet,
    failed: () => failedSet,
  };
}
