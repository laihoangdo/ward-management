/* global Worker */
import * as THREE from 'three';
import { BuildingLayer } from './buildings.js';
import { localToMercatorMatrix } from './maplibre-transform.js';
import { buildRoadIndex, roadSegments } from './facade.js';
import { createFacadePhotoLayer, fallbackFacadeEdge, loadPhotoTexture, preferredFacadePhotos } from './facadePhotos.js';
import { createProjection } from './geo.js';
import { gableRise } from './geometry.js';

/**
 * Attach decoration to an EXISTING map; never recreate its camera, sources or handlers.
 * `roads` (optional GeoJSON LineString/MultiLineString collection, lng/lat) turns the wall nearest a road into a facade.
 * @param {any} map
 * @param {{ collection: any, anchor: [number, number], roads?: { features?: any[] } | null, onError?: (error: any) => void,
 *   loadPhotoTexture?: (url: string) => Promise<any> }} options
 */
export function attachFieldEffects(
  map,
  { collection, anchor, roads = null, onError = () => {}, loadPhotoTexture: loadPhoto = loadPhotoTexture },
) {
  const id = 'field-three-effects';
  let renderer,
    buildings,
    worker,
    disposed = false,
    settled = false,
    result,
    facades = null,
    facadeEdges = null,
    photoLayer = null,
    photoInput = [],
    photosDirty = false,
    photosRetry = false,
    localRoads = null,
    roadLines = null,
    states = [],
    highlights = [],
    highlightsDirty = false,
    dirty = true;
  const jobs = [],
    scene = new THREE.Scene(),
    camera = new THREE.Camera(),
    eye = new THREE.Vector4();
  const matrix = localToMercatorMatrix(anchor);
  const projection = createProjection({ anchor });
  let resolveReady, rejectReady;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  ready.catch(() => {});
  function release() {
    if (disposed) return;
    disposed = true;
    worker?.terminate();
    worker = null;
    jobs.length = 0;
    states = [];
    facades = null;
    facadeEdges = null;
    photoInput = [];
    localRoads = roadLines = null;
    photoLayer?.dispose();
    photoLayer = null;
    buildings?.dispose();
    renderer?.dispose();
    scene.clear();
    if (!settled) {
      settled = true;
      rejectReady(new DOMException('Effects disposed', 'AbortError'));
    }
  }
  function fail(error) {
    if (disposed) return;
    if (!settled) {
      settled = true;
      rejectReady(error);
    }
    onError(error);
    release();
  }
  /** Local-metre edge per photo: the worker's facade edge, else the bounding-box fallback; hidden/dimmed buildings skipped. */
  function applyPhotos() {
    if (!photoLayer || !result) return;
    photosDirty = false;
    const hidden = new Set();
    for (const state of states) if (!state.visible || state.dim) hidden.add(String(state.id));
    const edges = new Map(getFacadeEdges().map(edge => [edge.buildingId, edge]));
    const list = [];
    for (const photo of preferredFacadePhotos(photoInput)) {
      const buildingId = String(photo.buildingId);
      if (hidden.has(buildingId) || !photo.url) continue;
      try {
        const facade = edges.get(buildingId);
        if (facade) {
          list.push({ buildingId, url: photo.url, edge: [projection.point(facade.a), projection.point(facade.b)], height: facade.height });
          continue;
        }
        if (!roadLines || !Array.isArray(photo.footprint)) continue;
        if (!localRoads) {
          const segments = [];
          for (let i = 0; i + 3 < roadLines.length; i += 4)
            try {
              segments.push([projection.point([roadLines[i], roadLines[i + 1]]), projection.point([roadLines[i + 2], roadLines[i + 3]])]);
            } catch {
              /* Out-of-domain road vertex: skipped. */
            }
          localRoads = buildRoadIndex(segments);
        }
        const ring = photo.footprint.map(point => projection.point(point));
        const edge = fallbackFacadeEdge(ring, localRoads);
        if (edge) {
          const total = Number(photo.height) > 0 && Number(photo.height) < 1000 ? Number(photo.height) : 6;
          // Gabled buildings: the photo stops at the eaves like the drawn walls (span = short side of the bounding box).
          const xs = ring.map(p => p[0]),
            zs = ring.map(p => p[1]);
          const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
          list.push({ buildingId, url: photo.url, edge, height: photo.roofShape === 'gable' ? total - gableRise(span, total) : total });
        }
      } catch {
        /* Invalid coordinates: this photo is skipped. */
      }
    }
    photoLayer.setPhotos(list, { retryFailed: photosRetry });
    photosRetry = false;
  }
  function getFacadeEdges() {
    if (disposed) return [];
    if (!facadeEdges && facades) {
      const { ids, edges } = facades;
      facadeEdges = ids.map((buildingId, i) => ({
        buildingId,
        a: [edges[i * 5], edges[i * 5 + 1]],
        b: [edges[i * 5 + 2], edges[i * 5 + 3]],
        height: edges[i * 5 + 4],
      }));
      facades = null;
    }
    return facadeEdges ?? [];
  }
  const layer = {
    id,
    type: 'custom',
    renderingMode: '3d',
    onAdd(_map, gl) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl });
        renderer.autoClear = false;
        buildings = new BuildingLayer(scene, renderer, { realistic: true });
        photoLayer = createFacadePhotoLayer(scene, { loadTexture: loadPhoto, onChange: () => map.triggerRepaint() });
        worker = new Worker(new URL('./geometry.worker.js', import.meta.url), { type: 'module' });
        worker.onerror = event => fail(new Error(event.message || 'Worker failed'));
        worker.onmessage = ({ data }) => {
          if (disposed) return;
          if (data.type === 'error') {
            fail(new Error(data.message));
            return;
          }
          if (data.type === 'done') {
            result = data.stats;
            facades = data.facades ?? null;
            facadeEdges = null;
            photosDirty = photoInput.length > 0;
            worker.terminate();
            worker = null;
          } else
            jobs.push(() => {
              if (data.type === 'metadata') buildings.initialize(data.ids, data.metadata, data.appearance);
              if (data.type === 'chunk') buildings.add(data);
              worker?.postMessage({ type: 'ack' });
            });
          map.triggerRepaint();
        };
        const segments = roadSegments(roads);
        roads = null;
        // Kept for the photo fallback edge (buildings without a worker facade); the worker gets its own copy.
        roadLines = segments.length ? segments.slice() : null;
        // Read materialized attributes from the shared collection; no runtime height inference.
        worker.postMessage(
          {
            type: 'load',
            collection,
            options: {
              anchor,
              sourceCRS: 'EPSG:4326',
              groundMeters: true,
              sectorSize: 512,
              realistic: true,
              useProvidedAppearance: true,
              roads: segments,
            },
          },
          [segments.buffer],
        );
        collection = null;
      } catch (error) {
        fail(error);
      }
    },
    render(_gl, input) {
      if (disposed) return;
      try {
        const deadline = performance.now() + 4;
        while (jobs.length && performance.now() < deadline) jobs.shift()();
        buildings.buildIdIndex(1);
        // Keep native extrusion visible until the replacement is complete.
        if (result && !buildings.pendingIds) {
          if (dirty) {
            buildings.setDisplayState(states);
            dirty = false;
            highlightsDirty = false;
          } else if (highlightsDirty) {
            buildings.setHighlights(highlights);
            highlightsDirty = false;
          }
          camera.projectionMatrix.fromArray(input.defaultProjectionData.mainMatrix).multiply(matrix);
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          // The eye is where clip x = y = w = 0; the shared camera has no world matrix to read it from.
          eye.set(0, 0, 1, 0).applyMatrix4(camera.projectionMatrixInverse);
          if (Math.abs(eye.w) > 1e-12) buildings.uniforms.uCamera.value.set(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w);
          if (photosDirty) applyPhotos();
          const eyePosition = buildings.uniforms.uCamera.value;
          photoLayer?.update([eyePosition.x, eyePosition.y, eyePosition.z]);
          renderer.resetState();
          try {
            renderer.render(scene, camera);
          } finally {
            renderer.resetState();
          }
          if (!settled) {
            settled = true;
            resolveReady(result);
          }
        }
        if (jobs.length || buildings.pendingIds) map.triggerRepaint();
      } catch (error) {
        fail(error);
      }
    },
    onRemove: release,
  };
  map.addLayer(layer, 'house-points');
  return {
    ready,
    setDisplayState(next) {
      states = next;
      dirty = true;
      photosDirty = photoInput.length > 0;
      if (!disposed) map.triggerRepaint();
    },
    /** Selection and hover: [{ id, level }] with level 1 (selected) or 0.5 (hover). */
    setHighlights(next) {
      highlights = next;
      buildings?.setHighlights(next);
      highlightsDirty = true;
      if (!disposed) map.triggerRepaint();
    },
    /**
     * Road-facing wall per building that has one: a → b in lng/lat, ordered so the outward side (towards the road) is on
     * the right on a north-up map; height in metres. Empty until the build is done or when no roads were given.
     */
    getFacadeEdges,
    /**
     * Facade photos: [{ buildingId (layer id), url, variant?, footprint?: [lng, lat][], height?, roofShape? }]; one per building,
     * the 'rectified' variant before 'thumb'. Drawn on the worker's facade
     * edge, or on the bounding-box side nearest a road (footprint needed); only the 30 nearest the camera are loaded.
     */
    setFacadePhotos(list, { retryFailed = false } = {}) {
      if (disposed) return;
      photoInput = Array.isArray(list) ? list : [];
      photosDirty = true;
      photosRetry = photosRetry || retryFailed;
      map.triggerRepaint();
    },
    dispose() {
      try {
        if (map.getLayer(id)) map.removeLayer(id);
      } catch {
        /* Host map may already be removed. */
      } finally {
        release();
      }
    },
  };
}
