import type { RoadCollection } from '../navigation/roadGraph';

/** MASTER.md `--gis-text` (#172c35): the darkest existing slate. Literal because the token turns light in the dark theme and MapLibre needs a literal colour. */
export const ROAD_SURFACE_COLOR = '#172c35';

const METERS_PER_DEGREE = 111320;
const WIDE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);
const MEDIUM = new Set(['tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street']);

/** Drawn road width in metres by OSM highway value. */
export function roadWidthMeters(type: string): number {
  if (WIDE.has(type)) return 8;
  if (MEDIUM.has(type)) return 5;
  return 2.5;
}

type Position = number[];
type SurfaceCollection = GeoJSON.FeatureCollection<GeoJSON.Polygon, { type: string }>;

/** Road lines widened into polygons: one rectangle per segment and an octagon per vertex so bends stay joined. */
export function roadSurface(collection: RoadCollection): SurfaceCollection {
  const features: SurfaceCollection['features'] = [];
  const polygon = (ring: Position[], type: string) =>
    features.push({ type: 'Feature', properties: { type }, geometry: { type: 'Polygon', coordinates: [ring] } });
  for (const feature of collection.features) {
    const coords = feature.geometry.coordinates as Position[];
    const type = String((feature.properties as { type?: string } | null)?.type ?? '');
    const half = roadWidthMeters(type) / 2;
    const dLat = half / METERS_PER_DEGREE;
    for (let i = 0; i < coords.length - 1; i++) {
      const [x1, y1] = coords[i];
      const [x2, y2] = coords[i + 1];
      const cos = Math.cos((((y1 + y2) / 2) * Math.PI) / 180);
      const dx = (x2 - x1) * cos;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len === 0) continue;
      // Unit normal in the (cos-scaled) metric plane, converted back to degrees.
      const ox = (-dy / len) * dLat;
      const oy = (dx / len) * dLat;
      const ex = ox / cos;
      polygon(
        [
          [x1 + ex, y1 + oy],
          [x2 + ex, y2 + oy],
          [x2 - ex, y2 - oy],
          [x1 - ex, y1 - oy],
          [x1 + ex, y1 + oy],
        ],
        type,
      );
    }
    for (const [x, y] of coords) {
      const cos = Math.cos((y * Math.PI) / 180);
      const ring: Position[] = [];
      for (let k = 0; k < 8; k++) {
        const angle = (k * Math.PI) / 4;
        ring.push([x + (Math.cos(angle) * dLat) / cos, y + Math.sin(angle) * dLat]);
      }
      ring.push(ring[0]);
      polygon(ring, type);
    }
  }
  return { type: 'FeatureCollection', features };
}
