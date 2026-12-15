import { describe, expect, it } from 'vitest';
import { roadSurface, roadWidthMeters } from './roadSurface';
import type { RoadCollection } from '../navigation/roadGraph';

const haversine = (a: number[], b: number[]) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
};

describe('roadWidthMeters', () => {
  it('maps OSM highway values to widths', () => {
    expect(roadWidthMeters('trunk_link')).toBe(8);
    expect(roadWidthMeters('primary')).toBe(8);
    expect(roadWidthMeters('residential')).toBe(5);
    expect(roadWidthMeters('living_street')).toBe(5);
    expect(roadWidthMeters('service')).toBe(2.5);
    expect(roadWidthMeters('footway')).toBe(2.5);
  });
});

describe('roadSurface', () => {
  const roads = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { type: 'residential' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [106.6, 10.85],
            [106.6, 10.851],
            [106.6, 10.852],
          ],
        },
      },
    ],
  } as unknown as RoadCollection;

  it('builds a rectangle per segment plus a joint polygon per vertex', () => {
    const out = roadSurface(roads);
    const rects = out.features.filter(f => f.geometry.coordinates[0].length === 5);
    const joints = out.features.filter(f => f.geometry.coordinates[0].length === 9);
    expect(rects).toHaveLength(2);
    expect(joints).toHaveLength(3);
    expect(out.features.every(f => f.properties.type === 'residential')).toBe(true);
  });

  it('makes a residential rectangle 5 m wide', () => {
    const ring = roadSurface(roads).features[0].geometry.coordinates[0];
    expect(Math.abs(haversine(ring[0], ring[3]) - 5)).toBeLessThan(0.05);
  });
});
