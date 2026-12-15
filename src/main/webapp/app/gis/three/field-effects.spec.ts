import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProjection, mercatorToLonLat } from './geo.js';

vi.mock('three', async original => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    autoClear = true;
    dispose() {}
    resetState() {}
    render() {}
  },
}));
// The real photo layer, with its setPhotos calls recorded.
const photoCalls: { list: { buildingId: string; height: number }[]; options?: { retryFailed?: boolean } }[] = [];
vi.mock('./facadePhotos.js', async original => {
  const actual = await original<typeof import('./facadePhotos.js')>();
  return {
    ...actual,
    createFacadePhotoLayer(...args: Parameters<typeof actual.createFacadePhotoLayer>) {
      const layer = actual.createFacadePhotoLayer(...args);
      const setPhotos = layer.setPhotos;
      layer.setPhotos = (list: any, options?: any) => {
        photoCalls.push({ list, options });
        setPhotos(list, options);
      };
      return layer;
    },
  };
});
vi.mock('./buildings.js', async () => {
  const { Vector3 } = await import('three');
  return {
    BuildingLayer: class {
      uniforms = { uCamera: { value: new Vector3() } };
      setDisplayState() {}
      dispose() {}
      buildIdIndex() {}
      setHighlights() {}
    },
  };
});

class FakeWorker {
  static last: FakeWorker;
  onmessage?: (event: { data: unknown }) => void;
  onerror?: unknown;
  posted: unknown[] = [];
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(message: unknown) {
    this.posted.push(message);
  }
  terminate() {}
}

afterEach(() => vi.unstubAllGlobals());

async function attach(roads?: unknown, loadPhotoTexture?: (url: string) => Promise<unknown>) {
  vi.stubGlobal('Worker', FakeWorker);
  const { attachFieldEffects } = await import('./field-effects.js');
  const map = {
    layer: undefined as any,
    getCanvas: () => ({}),
    addLayer(layer: any) {
      this.layer = layer;
      layer.onAdd(this, {});
    },
    getLayer: () => true,
    removeLayer() {},
    triggerRepaint() {},
  };
  const effects = attachFieldEffects(map, {
    collection: { type: 'FeatureCollection', features: [] },
    anchor: [106.6, 10.88],
    roads: roads as any,
    loadPhotoTexture,
  });
  return { effects, worker: FakeWorker.last, map };
}

describe('Facade edges from the effects handle', () => {
  it('passes roads as lng/lat segments, exposes facade edges, and forgets them on dispose', async () => {
    const { effects, worker } = await attach({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [1, 2],
              [3, 4],
            ],
          },
        },
      ],
    });
    expect(Array.from((worker.posted[0] as any).options.roads)).toEqual([1, 2, 3, 4]);
    expect(effects.getFacadeEdges()).toEqual([]);
    worker.onmessage!({ data: { type: 'done', stats: {}, facades: { ids: ['b1'], edges: Float64Array.from([1, 2, 3, 4, 7]) } } });
    expect(effects.getFacadeEdges()).toEqual([{ buildingId: 'b1', a: [1, 2], b: [3, 4], height: 7 }]);
    effects.dispose();
    expect(effects.getFacadeEdges()).toEqual([]);
  });

  it('returns no edges when disposed before they were read, and none without roads', async () => {
    const { effects, worker } = await attach();
    expect((worker.posted[0] as any).options.roads.length).toBe(0);
    worker.onmessage!({ data: { type: 'done', stats: {}, facades: { ids: ['b1'], edges: Float64Array.from([1, 2, 3, 4, 7]) } } });
    effects.dispose();
    expect(effects.getFacadeEdges()).toEqual([]);
  });
});

describe('Facade photos through the effects handle', () => {
  const anchor: [number, number] = [106.6, 10.88];
  const local = createProjection({ anchor });
  const lngLat = (x: number, z: number) => mercatorToLonLat(...(local.worldToMercator(x, z) as [number, number]));

  it('uses the worker edge, falls back to the bounding box near a road, and skips hidden buildings', async () => {
    const { Texture } = await import('three');
    const loaded: string[] = [];
    const roads = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [lngLat(-50, 5), lngLat(80, 5)] } }],
    };
    const { effects, worker, map } = await attach(roads, async url => {
      loaded.push(url);
      return new Texture();
    });
    worker.onmessage!({
      data: { type: 'done', stats: {}, facades: { ids: ['b1'], edges: Float64Array.from([...lngLat(0, 0), ...lngLat(10, 0), 7]) } },
    });
    effects.setDisplayState([{ id: 'b3', visible: true, dim: true }]);
    effects.setFacadePhotos([
      { buildingId: 'b1', url: '/one' },
      { buildingId: 'b2', url: '/two', footprint: [lngLat(20, 0), lngLat(32, 0), lngLat(32, -6), lngLat(20, -6)], height: 6 },
      { buildingId: 'b3', url: '/three', footprint: [lngLat(40, 0), lngLat(52, 0), lngLat(52, -6), lngLat(40, -6)] },
      { buildingId: 'b4', url: '/four' },
    ]);
    map.layer.render({}, { defaultProjectionData: { mainMatrix: new Array(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0)) } });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(loaded.sort()).toEqual(['/one', '/two']);
    effects.dispose();
  });

  it('stops a gabled fallback photo at the eaves and retries failed photos only for a new server list', async () => {
    photoCalls.length = 0;
    const { Texture } = await import('three');
    const roads = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [lngLat(-50, 5), lngLat(80, 5)] } }],
    };
    const { effects, worker, map } = await attach(roads, async () => new Texture());
    worker.onmessage!({ data: { type: 'done', stats: {}, facades: { ids: [], edges: new Float64Array(0) } } });
    const render = () =>
      map.layer.render({}, { defaultProjectionData: { mainMatrix: new Array(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0)) } });
    const footprint = [lngLat(20, 0), lngLat(32, 0), lngLat(32, -6), lngLat(20, -6)];
    effects.setFacadePhotos(
      [
        { buildingId: 'gable', url: '/g', footprint, height: 7, roofShape: 'gable' },
        { buildingId: 'flat', url: '/f', footprint: footprint.map(([x, y]) => [x + 0.0005, y]), height: 7, roofShape: 'flat' },
      ],
      { retryFailed: true },
    );
    render();
    const first = photoCalls.at(-1)!;
    expect(first.options).toEqual({ retryFailed: true });
    expect(first.list.find(photo => photo.buildingId === 'gable')!.height).toBeCloseTo(7 - 1.68, 3);
    expect(first.list.find(photo => photo.buildingId === 'flat')!.height).toBe(7);
    // A display-state change re-applies the list without retrying failed photos.
    effects.setDisplayState([]);
    render();
    expect(photoCalls.at(-1)!.options).toEqual({ retryFailed: false });
    effects.dispose();
  });
});
