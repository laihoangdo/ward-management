import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createFacadePhotoLayer, fallbackFacadeEdge, preferredFacadePhotos } from './facadePhotos.js';
import { buildRoadIndex } from './facade.js';

type Edge = [[number, number], [number, number]];
// Local metres (x east, z south). Outward side of a → b is (-dz, dx): here +Z for an edge running east.
const photo = (i: number) => ({
  buildingId: `b${i}`,
  url: `/photo/${i}`,
  edge: [
    [i * 20, 0],
    [i * 20 + 10, 0],
  ] as Edge,
  height: 6,
});
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

function setup(options: Record<string, unknown> = {}) {
  const scene = new THREE.Scene();
  const textures = new Map<string, THREE.Texture>();
  const disposed = { textures: 0, geometries: 0, materials: 0 };
  const images = new Map<string, { close: ReturnType<typeof vi.fn> }>();
  const loadTexture = vi.fn(async (url: string, _signal?: AbortSignal) => {
    const image = { close: vi.fn() };
    images.set(url, image);
    const texture = new THREE.Texture(image as never);
    texture.addEventListener('dispose', () => disposed.textures++);
    textures.set(url, texture);
    return texture;
  });
  // A clock that always lets the 150 ms re-rank throttle pass unless a test drives it.
  let time = 0;
  const clock = { now: () => (time += 1000) };
  const layer = createFacadePhotoLayer(scene, { loadTexture, now: () => clock.now(), ...options });
  const meshes = () => layer.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  const watch = () => {
    for (const mesh of meshes()) {
      if (mesh.userData.watched) continue;
      mesh.userData.watched = true;
      mesh.geometry.addEventListener('dispose', () => disposed.geometries++);
      mesh.material.addEventListener('dispose', () => disposed.materials++);
    }
  };
  return { scene, layer, loadTexture, meshes, watch, disposed, textures, images, clock };
}

const distanceTo = (camera: number[], i: number) => Math.hypot(i * 20 + 5 - camera[0], 3 - camera[1], 0 - camera[2]);

describe('Facade photo layer', () => {
  it('textures only the 30 facades nearest the camera and frees the ones that leave the top 30', async () => {
    const { layer, meshes, watch, disposed, loadTexture } = setup();
    const photos = Array.from({ length: 40 }, (_, i) => photo(i));
    layer.setPhotos(photos);
    const camera = [400, 50, 30];
    layer.update(camera);
    await flush();
    watch();
    expect(meshes()).toHaveLength(30);
    for (const mesh of meshes()) expect(mesh.material.uniforms.uMap.value).toBeInstanceOf(THREE.Texture);
    const byDistance = photos.map((_, i) => i).sort((a, b) => distanceTo(camera, b) - distanceTo(camera, a));
    const shown = new Set(meshes().map(mesh => mesh.userData.buildingId));
    for (const far of byDistance.slice(0, 10)) expect(shown.has(`b${far}`)).toBe(false);
    expect(loadTexture).toHaveBeenCalledTimes(30);

    // Move far east: the westmost facades leave the top 30 and give back their GPU resources.
    layer.update([2000, 50, 30]);
    await flush();
    watch();
    expect(meshes()).toHaveLength(30);
    const next = new Set(
      photos
        .map((_, i) => i)
        .sort((a, b) => distanceTo([2000, 50, 30], a) - distanceTo([2000, 50, 30], b))
        .slice(0, 30)
        .map(i => `b${i}`),
    );
    expect(new Set(meshes().map(mesh => mesh.userData.buildingId))).toEqual(next);
    const left = [...shown].filter(id => !next.has(id)).length;
    expect(left).toBeGreaterThan(0);
    expect(disposed.textures).toBe(left);
    expect(disposed.geometries).toBe(left);
    expect(disposed.materials).toBe(left);

    // An unchanged list keeps the loaded textures; an empty list removes every mesh.
    layer.setPhotos(photos);
    layer.update([2000, 50, 30]);
    await flush();
    expect(loadTexture).toHaveBeenCalledTimes(30 + left);
    layer.setPhotos([]);
    layer.update([2000, 50, 30]);
    expect(meshes()).toHaveLength(0);
    expect(disposed.textures).toBe(30 + left);
    expect(disposed.geometries).toBe(30 + left);
    expect(disposed.materials).toBe(30 + left);
  });

  it('places the plane 5 cm outside the wall, from the ground to the wall height', async () => {
    const { layer, meshes } = setup();
    layer.setPhotos([
      {
        buildingId: 'a',
        url: '/a',
        edge: [
          [0, 0],
          [10, 0],
        ],
        height: 6,
      },
    ]);
    layer.update([5, 3, 40]);
    await flush();
    const [mesh] = meshes();
    mesh.updateMatrixWorld(true);
    const position = mesh.geometry.getAttribute('position');
    const vertex = new THREE.Vector3();
    const xs: number[] = [],
      ys: number[] = [];
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      expect(vertex.z).toBeCloseTo(0.05, 6);
      xs.push(vertex.x);
      ys.push(vertex.y);
    }
    expect(Math.min(...xs)).toBeCloseTo(0, 6);
    expect(Math.max(...xs)).toBeCloseTo(10, 6);
    expect(Math.min(...ys)).toBeCloseTo(0, 6);
    expect(Math.max(...ys)).toBeCloseTo(6, 6);
    // The front face looks outwards (towards +Z here).
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
    expect(normal.z).toBeCloseTo(1, 6);
  });

  it('drops a texture that arrives after its facade left the top 30, and survives failed loads', async () => {
    const scene = new THREE.Scene();
    let resolve!: (texture: THREE.Texture) => void;
    const late = new THREE.Texture();
    const dispose = vi.spyOn(late, 'dispose');
    const layer = createFacadePhotoLayer(scene, {
      maxActive: 1,
      now: (() => {
        let time = 0;
        return () => (time += 1000);
      })(),
      loadTexture: (url: string) =>
        url === '/late' ? new Promise<THREE.Texture>(r => (resolve = r)) : Promise.reject(new Error('offline')),
    });
    layer.setPhotos([
      {
        buildingId: 'late',
        url: '/late',
        edge: [
          [0, 0],
          [10, 0],
        ],
        height: 6,
      },
      {
        buildingId: 'bad',
        url: '/bad',
        edge: [
          [500, 0],
          [510, 0],
        ],
        height: 6,
      },
    ]);
    layer.update([0, 0, 10]);
    await flush();
    layer.update([505, 0, 10]);
    resolve(late);
    await flush();
    expect(dispose).toHaveBeenCalledOnce();
    expect(layer.group.children).toHaveLength(0);
    layer.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('never holds more than 30 photos and reuses decoded images when panning back and forth', async () => {
    const { layer, loadTexture, meshes, images } = setup();
    const photos = Array.from({ length: 60 }, (_, i) => photo(i));
    layer.setPhotos(photos);
    for (const x of [400, 600, 400, 600, 400, 600]) {
      layer.update([x, 50, 30]);
      expect(layer.activeCount()).toBeLessThanOrEqual(30);
      await flush();
      expect(layer.activeCount()).toBe(30);
      expect(meshes()).toHaveLength(30);
    }
    const urls = loadTexture.mock.calls.map(([url]) => url);
    expect(new Set(urls).size).toBe(urls.length); // once per photo, never refetched
    expect([...images.values()].some(image => image.close.mock.calls.length)).toBe(false);
    // Far away: the old ones leave; the cache keeps 10 decoded images and closes the rest.
    layer.update([5000, 50, 30]);
    await flush();
    const open = [...images.values()].filter(image => image.close.mock.calls.length === 0).length;
    expect(open - meshes().length).toBe(10); // the active photos plus a full cache of 10
    expect([...images.values()].every(image => image.close.mock.calls.length <= 1)).toBe(true);
    layer.dispose();
    expect([...images.values()].every(image => image.close.mock.calls.length === 1)).toBe(true);
  });

  it('re-ranks only after the camera moved 2 m and 150 ms passed, and aborts loads it no longer needs', async () => {
    const signals: AbortSignal[] = [];
    let time = 0;
    const layer = createFacadePhotoLayer(new THREE.Scene(), {
      maxActive: 1,
      now: () => time,
      loadTexture(_url: string, signal?: AbortSignal) {
        signals.push(signal!);
        return new Promise<THREE.Texture>((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error('aborted'))));
      },
    });
    layer.setPhotos([
      {
        buildingId: 'a',
        url: '/a',
        edge: [
          [0, 0],
          [10, 0],
        ],
        height: 6,
      },
      {
        buildingId: 'b',
        url: '/b',
        edge: [
          [500, 0],
          [510, 0],
        ],
        height: 6,
      },
    ]);
    layer.update([0, 0, 10]);
    await flush();
    expect(signals).toHaveLength(1);
    time += 100;
    layer.update([505, 0, 10]); // moved far, but only 100 ms later
    await flush();
    expect(signals).toHaveLength(1);
    time += 100;
    layer.update([505.5, 0, 10]); // 200 ms since the last re-rank, ≥ 2 m from it
    await flush();
    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true);
    // The aborted photo is not marked as failed: coming back loads it again.
    time += 200;
    layer.update([0, 0, 10]);
    await flush();
    expect(signals).toHaveLength(3);
    expect(signals[1].aborted).toBe(true);
    layer.dispose();
    expect(signals[2].aborted).toBe(true);
  });

  it('retries failed photos only for a new list from the server', async () => {
    const loadTexture = vi.fn(() => Promise.reject(new Error('offline')));
    const layer = createFacadePhotoLayer(new THREE.Scene(), { loadTexture, now: () => 0 });
    const list = [
      {
        buildingId: 'a',
        url: '/a',
        edge: [
          [0, 0],
          [10, 0],
        ] as Edge,
        height: 6,
      },
    ];
    layer.setPhotos(list);
    layer.update([0, 0, 10]);
    await flush();
    layer.update([0, 0, 10]);
    await flush();
    expect(loadTexture).toHaveBeenCalledTimes(1);
    layer.setPhotos(list); // same list again after a filter change: no retry
    layer.update([0, 0, 10]);
    await flush();
    expect(loadTexture).toHaveBeenCalledTimes(1);
    layer.setPhotos(list, { retryFailed: true });
    layer.update([0, 0, 10]);
    await flush();
    expect(loadTexture).toHaveBeenCalledTimes(2);
  });

  it('falls back to the long bounding-box side nearest a road, or skips the building', () => {
    // 12 × 6 m footprint north of z = 0; a road runs 5 m south of it.
    const ring: [number, number][] = [
      [0, 0],
      [12, 0],
      [12, -6],
      [0, -6],
    ];
    const roads = buildRoadIndex([
      [
        [-20, 5],
        [40, 5],
      ],
    ]);
    const edge = fallbackFacadeEdge(ring, roads)!;
    expect(edge.map(p => p[1])).toEqual([0, 0]);
    // Outward (-dz, dx) must point south (+Z), towards the road.
    expect(edge[1][0] - edge[0][0]).toBeGreaterThan(0);
    expect(fallbackFacadeEdge(ring, buildRoadIndex([]))).toBeNull();
    expect(fallbackFacadeEdge([], roads)).toBeNull();
  });

  it('prefers the rectified variant of a building facade photo', () => {
    expect(
      preferredFacadePhotos([
        { buildingId: 'a', photoId: '1', variant: 'thumb' },
        { buildingId: 'a', photoId: '1', variant: 'rectified' },
        { buildingId: 'b', photoId: '2', variant: 'thumb' },
      ]),
    ).toEqual([
      { buildingId: 'a', photoId: '1', variant: 'rectified' },
      { buildingId: 'b', photoId: '2', variant: 'thumb' },
    ]);
  });
});
