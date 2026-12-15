import { describe, expect, it } from 'vitest';
import { buildRoadIndex, facadeEdge, facadeEdgeIndex, FACADE_FLAG, roadSegments } from './facade.js';

type P = [number, number];
// 12 m along x, 6 m along y; edge 0 runs along y = 0, edge 2 along y = 6.
const rectangle: P[] = [
  [0, 0],
  [12, 0],
  [12, 6],
  [0, 6],
];
const road = (y: number): [P, P][] => [
  [
    [-20, y],
    [40, y],
  ],
];

describe('Road-facing facade edge', () => {
  it('picks the long wall parallel to a road 4 m away', () => {
    expect(facadeEdgeIndex(rectangle, buildRoadIndex(road(-4)))).toBe(0);
    expect(facadeEdgeIndex(rectangle, buildRoadIndex(road(10)))).toBe(2);
    // Orientation of the ring does not matter: the road must be outside the wall, not behind the building.
    const reversed = [...rectangle].reverse();
    const index = facadeEdgeIndex(reversed, buildRoadIndex(road(-4)));
    const a = reversed[index],
      b = reversed[(index + 1) % 4];
    expect([a[1], b[1]]).toEqual([0, 0]);
  });

  it('returns -1 when the nearest road is 20 m away', () => {
    expect(facadeEdgeIndex(rectangle, buildRoadIndex(road(-20)))).toBe(-1);
    expect(facadeEdgeIndex(rectangle, buildRoadIndex([]))).toBe(-1);
    expect(facadeEdgeIndex(rectangle, null)).toBe(-1);
  });

  it('skips walls shorter than 2 m even when they are nearest the road', () => {
    // A 1.4 m chamfer at the south-east corner sits closer to the road than the long south wall.
    const chamfered: P[] = [
      [0, 0],
      [11, 0],
      [12, 1],
      [12, 6],
      [0, 6],
    ];
    const index = buildRoadIndex([
      [
        [12.5, -1.5],
        [14.5, 0.5],
      ],
      ...road(-3),
    ]);
    expect(facadeEdgeIndex(chamfered, index)).toBe(0);
    expect(facadeEdgeIndex(chamfered, index, { minEdge: 1 })).toBe(1);
    // Only short walls near the road: no facade.
    const tiny: P[] = [
      [0, 0],
      [1.5, 0],
      [1.5, 1.5],
      [0, 1.5],
    ];
    expect(facadeEdgeIndex(tiny, buildRoadIndex(road(-2)))).toBe(-1);
  });

  it('does not throw on MultiPolygon input, repeated vertices or bad values', () => {
    const roads = buildRoadIndex(road(-4));
    const repeated: P[] = [
      [0, 0],
      [0, 0],
      [12, 0],
      [12, 0],
      [12, 6],
      [0, 6],
      [0, 0],
    ];
    expect(() => facadeEdgeIndex(repeated, roads)).not.toThrow();
    const index = facadeEdgeIndex(repeated, roads);
    expect(repeated[index]).toEqual([0, 0]);
    expect(repeated[index + 1]).toEqual([12, 0]);
    const multiPolygon = [[rectangle], [rectangle]] as unknown as P[];
    expect(() => facadeEdgeIndex(multiPolygon, roads)).not.toThrow();
    expect(facadeEdgeIndex(multiPolygon, roads)).toBe(-1);
    expect(facadeEdgeIndex([[Number.NaN, 0] as P, [1, 1], [2, 2]], roads)).toBe(-1);
    expect(facadeEdgeIndex(undefined as unknown as P[], roads)).toBe(-1);
    expect(() =>
      buildRoadIndex([
        [
          [0, 0],
          [Number.NaN, 1],
        ] as [P, P],
        [
          [1, 1],
          [1, 1],
        ] as [P, P],
      ]),
    ).not.toThrow();
  });

  it('reports the distance and honours an origin offset for sector-local rings', () => {
    const roads = buildRoadIndex([
      [
        [480, 996],
        [540, 996],
      ],
    ]);
    const result = facadeEdge(rectangle, roads, { origin: [500, 1000] });
    expect(result.index).toBe(0);
    expect(result.distance).toBeCloseTo(4, 6);
  });

  it('finds long roads through the grid even far from their end points', () => {
    const index = buildRoadIndex(
      [
        [
          [-2000, -4],
          [3000, -4],
        ],
      ],
      20,
    );
    expect(facadeEdgeIndex(rectangle, index)).toBe(0);
  });

  it('flattens GeoJSON road lines into lng/lat segments and keeps the flag far above any wall height', () => {
    const segments = roadSegments({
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
              [5, 6],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [7, 8],
                [9, 10],
              ],
            ],
          },
        },
        { type: 'Feature', properties: {}, geometry: null },
      ],
    });
    expect(Array.from(segments)).toEqual([1, 2, 3, 4, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(roadSegments(undefined).length).toBe(0);
    expect(FACADE_FLAG).toBeGreaterThan(1000);
  });
});
