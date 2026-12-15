/* global createImageBitmap */
import * as THREE from 'three';
import { nearestRoad } from './facade.js';

/**
 * Real facade photos pasted on the road-facing wall. Coordinates are the effect layer's local metres (x east, y up,
 * z south). An edge a → b has its outward side at (-dz, dx), which is the right-hand side on a north-up map, the same
 * orientation as `getFacadeEdges()`. Only the `maxActive` facades nearest the camera hold a mesh and a texture.
 */

const vertexShader = `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  precision highp float;
  uniform sampler2D uMap;
  in vec2 vUv;
  out vec4 outColor;
  void main() {
    // Photo bytes are already sRGB and the building shader writes sRGB too, so no conversion here.
    outColor = vec4(texture(uMap, vUv).rgb, 1.0);
  }
`;

/** One photo per building, the rectified variant before the thumbnail; input order otherwise kept. */
export function preferredFacadePhotos(refs) {
  const rank = { rectified: 0, thumb: 1 };
  const best = new Map();
  for (const ref of refs ?? []) {
    if (!ref?.buildingId || !(ref.photoId || ref.url)) continue;
    const current = best.get(ref.buildingId);
    if (!current || (rank[ref.variant] ?? 2) < (rank[current.variant] ?? 2)) best.set(ref.buildingId, ref);
  }
  return [...best.values()];
}

/**
 * For a building without a worker facade edge: the long side of its bounding box (local metres) that is nearest a road
 * within `maxDistance`, oriented outward like every facade edge; null when there is no such road.
 */
export function fallbackFacadeEdge(ring, roadIndex, maxDistance = 30) {
  if (!Array.isArray(ring) || ring.length < 3 || !roadIndex?.segments?.length) return null;
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const point of ring) {
    if (!Number.isFinite(point?.[0]) || !Number.isFinite(point?.[1])) return null;
    minX = Math.min(minX, point[0]);
    maxX = Math.max(maxX, point[0]);
    minZ = Math.min(minZ, point[1]);
    maxZ = Math.max(maxZ, point[1]);
  }
  const width = maxX - minX,
    depth = maxZ - minZ;
  if (!(width > 0 && depth > 0)) return null;
  const sides = [];
  if (width >= depth)
    sides.push(
      [
        [minX, maxZ],
        [maxX, maxZ],
      ],
      [
        [maxX, minZ],
        [minX, minZ],
      ],
    );
  if (depth >= width)
    sides.push(
      [
        [maxX, maxZ],
        [maxX, minZ],
      ],
      [
        [minX, minZ],
        [minX, maxZ],
      ],
    );
  let best = null,
    bestDistance = Infinity;
  for (const side of sides) {
    const road = nearestRoad(roadIndex, (side[0][0] + side[1][0]) / 2, (side[0][1] + side[1][1]) / 2, maxDistance);
    if (road && road.distance < bestDistance) {
      best = side;
      bestDistance = road.distance;
    }
  }
  return best;
}

/**
 * @param {any} scene
 * @param {{ maxActive?: number, cacheSize?: number, loadTexture: (url: string, signal?: AbortSignal) => Promise<any>,
 *   offsetMeters?: number, onChange?: () => void, now?: () => number }} options
 */
export function createFacadePhotoLayer(
  scene,
  { maxActive = 30, cacheSize = 10, loadTexture, offsetMeters = 0.05, onChange = () => {}, now = () => performance.now() },
) {
  const group = new THREE.Group();
  group.name = 'facade-photos';
  scene.add(group);
  let photos = [],
    disposed = false,
    dirty = true,
    lastCamera = null,
    lastRank = -Infinity;
  // key (buildingId + url) → { mesh, texture, controller, cancelled }
  const active = new Map();
  const failed = new Set();
  // Decoded images of released photos, least recently used first; close() on eviction.
  const cache = new Map();
  const keyOf = photo => `${photo.buildingId}\n${photo.url}`;

  function closeImage(image) {
    try {
      image?.close?.();
    } catch {
      /* Already closed. */
    }
  }
  function remember(url, texture) {
    const image = texture?.image;
    if (!image) return;
    closeImage(cache.get(url)?.image);
    cache.delete(url);
    cache.set(url, { image, flipY: texture.flipY });
    while (cache.size > cacheSize) {
      const [oldest, entry] = cache.entries().next().value;
      cache.delete(oldest);
      closeImage(entry.image);
    }
  }
  function fromCache(url) {
    const cached = cache.get(url);
    if (!cached) return null;
    cache.delete(url);
    const texture = new THREE.Texture(cached.image);
    texture.flipY = cached.flipY;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }

  function release(key, url) {
    const entry = active.get(key);
    if (!entry) return;
    active.delete(key);
    entry.cancelled = true;
    entry.controller.abort();
    if (entry.mesh) {
      group.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.mesh.material.dispose();
    }
    if (entry.texture) {
      // The GPU copy goes; the decoded image stays in the small cache for a quick return.
      remember(url, entry.texture);
      entry.texture.dispose();
    }
  }

  function show(entry, photo, texture) {
    entry.texture = texture;
    entry.mesh = build(photo, texture);
    group.add(entry.mesh);
    onChange();
  }

  function build(photo, texture) {
    const [[ax, az], [bx, bz]] = photo.edge;
    const dx = bx - ax,
      dz = bz - az,
      width = Math.hypot(dx, dz);
    const nx = -dz / width,
      nz = dx / width;
    const geometry = new THREE.PlaneGeometry(width, photo.height);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uMap: { value: texture } },
      glslVersion: THREE.GLSL3,
      depthTest: true,
      depthWrite: true,
      toneMapped: false,
      // Pulls the plane towards the camera in depth so it never fights the wall it sits 5 cm in front of.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    });
    const mesh = new THREE.Mesh(geometry, material);
    // Plane faces local +Z with +X to the right; turn +Z onto the outward normal (then +X runs a → b).
    mesh.rotation.y = Math.atan2(nx, nz);
    mesh.position.set((ax + bx) / 2 + nx * offsetMeters, photo.height / 2, (az + bz) / 2 + nz * offsetMeters);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.userData.buildingId = photo.buildingId;
    mesh.frustumCulled = true;
    return mesh;
  }

  function valid(photo) {
    const edge = photo?.edge;
    if (!photo?.buildingId || !photo.url || !Array.isArray(edge) || edge.length !== 2) return false;
    if (![edge[0][0], edge[0][1], edge[1][0], edge[1][1]].every(Number.isFinite)) return false;
    return Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]) > 0.1 && photo.height > 0 && photo.height < 1000;
  }

  return {
    group,
    /** Photos holding (or loading) a texture; never more than maxActive after update(). */
    activeCount: () => active.size,
    /**
     * Replace the photo list; facades still in it keep their loaded texture. Failed photos are tried again only with
     * `retryFailed` (a new list from the server), not when the list merely changes with filters.
     */
    setPhotos(list, { retryFailed = false } = {}) {
      if (disposed) return;
      photos = (list ?? []).filter(valid);
      dirty = true;
      if (retryFailed) failed.clear();
      const keys = new Set(photos.map(keyOf));
      for (const [key, entry] of [...active]) if (!keys.has(key)) release(key, entry.url);
    },
    /**
     * Keep textures for exactly the `maxActive` facades nearest the camera (never more). Without a list change,
     * re-ranking waits for 2 m of camera movement and 150 ms; released images wait in the LRU cache for a quick return.
     */
    update(camera) {
      if (disposed || !camera) return;
      const time = now();
      if (!dirty) {
        if (!lastCamera || Math.hypot(camera[0] - lastCamera[0], camera[1] - lastCamera[1], camera[2] - lastCamera[2]) < 2) return;
        if (time - lastRank < 150) return;
      }
      dirty = false;
      lastCamera = [camera[0], camera[1], camera[2]];
      lastRank = time;
      const ranked = photos
        .filter(photo => !failed.has(photo.url))
        .map(photo => {
          const [[ax, az], [bx, bz]] = photo.edge;
          return { photo, distance: Math.hypot((ax + bx) / 2 - camera[0], photo.height / 2 - camera[1], (az + bz) / 2 - camera[2]) };
        })
        .sort((a, b) => a.distance - b.distance);
      const keep = new Set(ranked.slice(0, maxActive).map(({ photo }) => keyOf(photo)));
      // Released only after the newcomers took their images from the cache, so a pan does not evict what it returns to.
      const leaving = [...active].filter(([key]) => !keep.has(key));
      for (const { photo } of ranked.slice(0, maxActive)) {
        const key = keyOf(photo);
        if (active.has(key)) continue;
        const entry = { mesh: null, texture: null, controller: new AbortController(), cancelled: false, url: photo.url };
        active.set(key, entry);
        const cached = fromCache(photo.url);
        if (cached) {
          show(entry, photo, cached);
          continue;
        }
        Promise.resolve()
          .then(() => loadTexture(photo.url, entry.controller.signal))
          .then(
            texture => {
              if (entry.cancelled || disposed) {
                if (!disposed) remember(photo.url, texture);
                else closeImage(texture?.image);
                texture?.dispose();
                return;
              }
              show(entry, photo, texture);
            },
            () => {
              if (entry.cancelled) return; // aborted on release: not a failure
              // Unreadable photo: not retried until the next list, and its slot goes to the next facade.
              failed.add(photo.url);
              if (active.get(key) === entry) active.delete(key);
              dirty = true;
            },
          );
      }
      for (const [key, entry] of leaving) release(key, entry.url);
    },
    dispose() {
      if (disposed) return;
      for (const [key, entry] of [...active]) release(key, entry.url);
      disposed = true;
      photos = [];
      for (const { image } of cache.values()) closeImage(image);
      cache.clear();
      scene.remove(group);
    },
  };
}

/** Same-origin fetch with the session cookie → ImageBitmap → texture. The photo layer closes the bitmap. */
export async function loadPhotoTexture(url, signal) {
  const response = await fetch(url, { credentials: 'same-origin', signal });
  if (!response.ok) throw new Error(`Photo HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
  if (signal?.aborted) {
    bitmap.close();
    throw new DOMException('Aborted', 'AbortError');
  }
  const texture = new THREE.Texture(bitmap);
  texture.flipY = false; // ImageBitmap is already flipped above; WebGL ignores UNPACK_FLIP_Y for bitmaps.
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
