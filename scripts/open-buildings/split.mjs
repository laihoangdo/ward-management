import crypto from 'node:crypto';

export const OUTSIDE_CODE = '_outside';
export const OUTSIDE_NAME = 'Ngoài ranh ấp';

function polygonsOf(geometry) {
  return geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
}

function inRing(x, y, ring) {
  let inside = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const [xa, ya] = ring[a],
      [xb, yb] = ring[b];
    if (ya > y !== yb > y && x < xa + ((y - ya) * (xb - xa)) / (yb - ya)) inside = !inside;
  }
  return inside;
}

/** Even-odd containment for Polygon / MultiPolygon (holes are outside). */
export function pointInGeometry([x, y], geometry) {
  for (const rings of polygonsOf(geometry)) {
    let inside = false;
    for (const ring of rings) if (inRing(x, y, ring)) inside = !inside;
    if (inside) return true;
  }
  return false;
}

/** Mean of the outer-ring vertices of the first polygon, ignoring the repeated closing vertex. */
export function featureCenter(feature) {
  const ring = polygonsOf(feature.geometry)[0][0];
  const n =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.length - 1 : ring.length;
  let sx = 0,
    sy = 0;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return [sx / n, sy / n];
}

export function quantize(geometry, digits = 7) {
  const k = 10 ** digits;
  const round = v => Math.round(v * k) / k;
  const walk = c => (typeof c[0] === 'number' ? [round(c[0]), round(c[1]), ...c.slice(2)] : c.map(walk));
  return { ...geometry, coordinates: walk(geometry.coordinates) };
}

function geometryBbox(geometry) {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  const walk = c => {
    if (typeof c[0] === 'number') {
      if (c[0] < w) w = c[0];
      if (c[0] > e) e = c[0];
      if (c[1] < s) s = c[1];
      if (c[1] > n) n = c[1];
    } else c.forEach(walk);
  };
  walk(geometry.coordinates);
  return [w, s, e, n];
}

/** Hamlets from a boundary FeatureCollection; the id comes from `id` or `hamletId` and must be numeric. */
export function hamletsFromBoundaries(boundaries) {
  return boundaries.features.map((f, index) => {
    const raw = f.properties?.id ?? f.properties?.hamletId;
    const id = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(id)) {
      throw new Error(
        `Boundary feature ${index} (${f.properties?.code ?? f.properties?.name ?? '?'}) has no numeric id/hamletId: ${JSON.stringify(raw)}`,
      );
    }
    return { id, code: f.properties.code, name: f.properties.name, geometry: f.geometry };
  });
}

/** Each feature goes to the first hamlet (ascending id) containing its centre, else '_outside'. */
export function assignHamlets(features, hamlets) {
  const sorted = [...hamlets].sort((a, b) => a.id - b.id).map(h => ({ ...h, bbox: geometryBbox(h.geometry) }));
  const groups = new Map();
  for (const feature of features) {
    const c = featureCenter(feature);
    let code = OUTSIDE_CODE;
    for (const h of sorted) {
      const [w, s, e, n] = h.bbox;
      if (c[0] >= w && c[0] <= e && c[1] >= s && c[1] <= n && pointInGeometry(c, h.geometry)) {
        code = h.code;
        break;
      }
    }
    if (!groups.has(code)) groups.set(code, []);
    groups.get(code).push(feature);
  }
  return groups;
}

export function serializeCollection(features) {
  return JSON.stringify({ type: 'FeatureCollection', features });
}

function featuresBbox(features) {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  for (const f of features) {
    const b = geometryBbox(f.geometry);
    w = Math.min(w, b[0]);
    s = Math.min(s, b[1]);
    e = Math.max(e, b[2]);
    n = Math.max(n, b[3]);
  }
  return [w, s, e, n];
}

/** Hamlets without buildings are listed with count 0 and the boundary bbox; '_outside' only when non-empty. */
export function buildIndex(groups, hamlets, { boundaryVersion }) {
  const entry = (id, code, name, features, fallbackBbox) => {
    const text = serializeCollection(features);
    return {
      id,
      code,
      name,
      file: `${code}.json`,
      bbox: features.length ? featuresBbox(features) : fallbackBbox,
      count: features.length,
      bytes: Buffer.byteLength(text),
      sha256: crypto.createHash('sha256').update(text).digest('hex'),
    };
  };
  const list = [...hamlets]
    .sort((a, b) => a.id - b.id)
    .map(h => entry(h.id, h.code, h.name, groups.get(h.code) ?? [], geometryBbox(h.geometry)));
  const outside = groups.get(OUTSIDE_CODE) ?? [];
  if (outside.length) list.push(entry(null, OUTSIDE_CODE, OUTSIDE_NAME, outside));
  return { version: 1, boundaryVersion, generatedFrom: 'badiem-houses.geojson', hamlets: list };
}
