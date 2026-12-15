/**
 * Road-facing facades. Pure helpers shared by the geometry worker and its tests; all distances are metres in the
 * worker's local frame (x east, second axis south), so roads must be projected with the same projection as footprints.
 */

/**
 * Added to the wall component of `aEdge.y` (distance below the wall top, always 0..maxHeight < FACADE_FLAG):
 * `+ FACADE_FLAG` marks the other walls of a building that has a facade, `+ 2 * FACADE_FLAG` the facade wall itself.
 * Roofs keep `-1`. The shader decodes `floor(aEdge.y / FACADE_FLAG)`; see three/README.md.
 */
export const FACADE_FLAG = 4096;

const finitePoint = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && typeof p[0] === 'number';

/** Flatten LineString/MultiLineString features into [lng0, lat0, lng1, lat1, ...] per segment (4 numbers each). */
export function roadSegments(collection) {
  const values = [];
  const addLine = line => {
    if (!Array.isArray(line)) return;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      if (finitePoint(a) && finitePoint(b)) values.push(a[0], a[1], b[0], b[1]);
    }
  };
  for (const feature of collection?.features ?? []) {
    const geometry = feature?.geometry;
    if (geometry?.type === 'LineString') addLine(geometry.coordinates);
    else if (geometry?.type === 'MultiLineString') for (const line of geometry.coordinates ?? []) addLine(line);
  }
  return new Float64Array(values);
}

// Numeric cell key: column and row packed into one safe integer (±2^25 cells of 20 m reach far past any local frame).
const CELL_SPAN = 2 ** 26;
const cellKey = (cx, cy) => (cx + CELL_SPAN / 2) * CELL_SPAN + (cy + CELL_SPAN / 2);

/** Uniform grid of road segments: each segment is registered in the cells it passes through (sampled every cell / 2). */
export function buildRoadIndex(segments, cell = 20) {
  const data = [],
    cells = new Map();
  const add = (key, id) => {
    const list = cells.get(key);
    if (!list) cells.set(key, [id]);
    else if (list.at(-1) !== id) list.push(id);
  };
  for (const segment of segments ?? []) {
    const [a, b] = segment ?? [];
    if (!finitePoint(a) || !finitePoint(b)) continue;
    const id = data.length / 4;
    data.push(a[0], a[1], b[0], b[1]);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(length / (cell / 2)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      add(cellKey(Math.floor((a[0] + (b[0] - a[0]) * t) / cell), Math.floor((a[1] + (b[1] - a[1]) * t) / cell)), id);
    }
  }
  // visited[id] === stamp marks a segment already measured in the current query; no Set per query.
  return { cell, cells, segments: data, visited: new Uint32Array(data.length / 4), stamp: 0 };
}

/** Nearest road point to (x, y) within `maxDistance`, or null. */
export function nearestRoad(index, x, y, maxDistance) {
  if (!index?.segments?.length) return null;
  const { cell, cells, segments, visited } = index;
  index.stamp = index.stamp >= 0xffffffff ? 1 : index.stamp + 1;
  if (index.stamp === 1) visited.fill(0);
  const stamp = index.stamp;
  // Samples lie at most cell / 4 from any point of their segment, so widen the search by that much.
  const reach = maxDistance + cell / 2;
  const x0 = Math.floor((x - reach) / cell),
    x1 = Math.floor((x + reach) / cell),
    y0 = Math.floor((y - reach) / cell),
    y1 = Math.floor((y + reach) / cell);
  let best = null,
    bestDistance = maxDistance;
  for (let cx = x0; cx <= x1; cx++)
    for (let cy = y0; cy <= y1; cy++)
      for (const id of cells.get(cellKey(cx, cy)) ?? []) {
        if (visited[id] === stamp) continue;
        visited[id] = stamp;
        const o = id * 4,
          ax = segments[o],
          ay = segments[o + 1],
          dx = segments[o + 2] - ax,
          dy = segments[o + 3] - ay;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq)) : 0;
        const qx = ax + dx * t,
          qy = ay + dy * t,
          distance = Math.hypot(qx - x, qy - y);
        if (distance <= bestDistance) {
          bestDistance = distance;
          best = { x: qx, y: qy, distance };
        }
      }
  return best;
}

/**
 * The wall that faces the nearest road: an outer-ring edge at least `minEdge` long whose midpoint is within
 * `maxDistance` of a road lying in front of it (within 60° of its outward normal). `origin` is added to the ring,
 * for sector-local rings queried against a world-frame index. Returns { index: -1 } when there is no such wall.
 */
export function facadeEdge(ring, roadIndex, { minEdge = 2, maxDistance = 15, origin = [0, 0] } = {}) {
  const none = { index: -1, distance: Infinity };
  if (!roadIndex?.segments?.length || !Array.isArray(ring) || ring.length < 3) return none;
  if (!ring.every(finitePoint)) return none;
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    area += (a[0] - ring[0][0]) * (b[1] - ring[0][1]) - (b[0] - ring[0][0]) * (a[1] - ring[0][1]);
  }
  if (!(Math.abs(area) > 1e-9)) return none;
  // Positive area: interior on the left of each edge, so the outward normal is on the right.
  const side = area > 0 ? 1 : -1;
  let best = none,
    bestLength = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      length = Math.hypot(dx, dy);
    if (!(length >= minEdge)) continue;
    const mx = (a[0] + b[0]) / 2 + origin[0],
      my = (a[1] + b[1]) / 2 + origin[1];
    const road = nearestRoad(roadIndex, mx, my, maxDistance);
    if (!road) continue;
    const nx = (side * dy) / length,
      ny = (-side * dx) / length;
    if (road.distance > 1e-9 && ((road.x - mx) * nx + (road.y - my) * ny) / road.distance < 0.5) continue;
    if (road.distance < best.distance - 1e-6 || (Math.abs(road.distance - best.distance) <= 1e-6 && length > bestLength)) {
      best = { index: i, distance: road.distance };
      bestLength = length;
    }
  }
  return best;
}

/** Index of the facade edge (ring[i] → ring[i + 1]) or -1. */
export function facadeEdgeIndex(ring, roadIndex, options) {
  return facadeEdge(ring, roadIndex, options).index;
}
