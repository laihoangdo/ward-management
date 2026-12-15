import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createProjection, geographicBounds, HALF_WORLD, lonLatToMercator, mercatorToLonLat, tileRange } from './geo.js';
import {
  appendBuildingPart,
  appendExtrusion,
  createStreams,
  gableRise,
  packStreams,
  projectRings,
  readHeight,
  readMetadata,
  rectangleTemplate,
} from './geometry.js';
import { buildRoadIndex, FACADE_FLAG, facadeEdgeIndex } from './facade.js';
import { BuildingLayer, mergeOwnedSectorGeometries } from './buildings.js';

const projection = createProjection({ anchor: [0, 0], sourceCRS: 'EPSG:3857' });
afterEach(() => vi.restoreAllMocks());

describe('Projection and offline XYZ alignment', () => {
  it('subtracts the same anchor for both geographic and projected GeoJSON', () => {
    const options = { anchor: [106.6, 10.88] };
    const lonLat = createProjection(options);
    const projected = createProjection({ ...options, sourceCRS: 'EPSG:3857' });
    const point = [106.601, 10.881];
    expect(lonLat.point(options.anchor)).toEqual([0, 0]);
    const a = lonLat.point(point),
      b = projected.point(lonLatToMercator(point[0], point[1]));
    expect(a[0]).toBeCloseTo(b[0], 9);
    expect(a[1]).toBeCloseTo(b[1], 9);
    expect(a[0]).toBeGreaterThan(0);
    expect(a[1]).toBeLessThan(0);
  });

  it('puts a polygon vertex at exactly the matching tile corner', () => {
    const p = createProjection({ anchor: [106.6, 10.88], sourceCRS: 'EPSG:3857' });
    const z = 16,
      x = 52174,
      y = 30775,
      span = (2 * HALF_WORLD) / 2 ** z;
    const tile = p.tile(z, x, y);
    const corner = p.point([-HALF_WORLD + x * span, HALF_WORLD - y * span]);
    expect(corner[0]).toBeCloseTo(tile.x - tile.size / 2, 6);
    expect(corner[1]).toBeCloseTo(tile.z - tile.size / 2, 6);
  });

  it('does not guess CRS and excludes out-of-domain coordinates', () => {
    expect(() => createProjection({ anchor: [0, 0], sourceCRS: 'AUTO' })).toThrow();
    expect(() => projection.point([30_000_000, 0])).toThrow();
    expect(() => lonLatToMercator(106, 90)).toThrow();
    const p = createProjection({ anchor: [0, 0] });
    const extent = geographicBounds(p, [-1, -1, 1, 1]);
    const range = tileRange(p, extent, 0);
    expect(range).toEqual({ x0: 0, x1: 0, y0: 0, y1: 0 });
  });
});

describe('Direct extrusion and exact template selection', () => {
  it('triangulates a courtyard without filling its hole, with outward winding and normals', () => {
    const rings = projectRings(
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
        [
          [3, 3],
          [7, 3],
          [7, 7],
          [3, 7],
          [3, 3],
        ],
      ],
      projection,
      0,
      0,
    );
    const streams = createStreams();
    appendExtrusion(streams, rings, 9, 17);
    const packet = packStreams(streams);
    let roofArea = 0;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3(),
      cross = new THREE.Vector3(),
      edge = new THREE.Vector3();
    for (let i = 0; i < packet.indices.length; i += 3) {
      const index = packet.indices[i];
      a.fromArray(packet.positions, index * 3);
      b.fromArray(packet.positions, packet.indices[i + 1] * 3);
      c.fromArray(packet.positions, packet.indices[i + 2] * 3);
      cross.crossVectors(edge.subVectors(b, a), new THREE.Vector3().subVectors(c, a));
      const normal = new THREE.Vector3().fromArray(packet.normals, index * 3);
      expect(cross.dot(normal)).toBeGreaterThan(0);
      if (normal.y === 1) roofArea += cross.y / 2;
    }
    expect(roofArea).toBeCloseTo(84, 6);
    // Outline data: two floats per vertex; roofs opt out with -1, each wall spans -half..+half and 0..height.
    expect(packet.edges.length).toBe(packet.features.length * 2);
    for (let vertex = 0; vertex < packet.features.length; vertex++) {
      const wall = packet.normals[vertex * 3 + 1] === 0;
      const top = packet.edges[vertex * 2 + 1];
      if (!wall) expect(top).toBe(-1);
      else {
        expect(top).toBeCloseTo(9 - packet.positions[vertex * 3 + 1], 6);
        expect(Math.abs(packet.edges[vertex * 2])).toBeGreaterThan(0);
      }
    }
    expect(new Set(packet.features)).toEqual(new Set([17]));
    expect(rectangleTemplate(rings)).toBeNull();
  });

  it('instances rectangles but never approximates an L-shape with a box', () => {
    const rectangle = projectRings(
      [
        [
          [0, 0],
          [10, 0],
          [10, 4],
          [0, 4],
          [0, 0],
        ],
      ],
      projection,
      0,
      0,
    );
    const template = rectangleTemplate(rectangle)!;
    expect(template.width * template.depth).toBeCloseTo(40, 6);
    expect(template.x).toBeCloseTo(5);
    expect(template.z).toBeCloseTo(-2);
    const l = projectRings(
      [
        [
          [0, 0],
          [3, 0],
          [3, 1],
          [1, 1],
          [1, 3],
          [0, 3],
          [0, 0],
        ],
      ],
      projection,
      0,
      0,
    );
    expect(rectangleTemplate(l)).toBeNull();
  });

  it('rejects degenerate rings and does not invent demographic values', () => {
    expect(() =>
      projectRings(
        [
          [
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 0],
          ],
        ],
        projection,
        0,
        0,
      ),
    ).toThrow();
    expect(readMetadata({})).toEqual([-1, -1, -1, 0]);
    expect(readMetadata({ population: false, averageAge: ' ', status: 'missing' })).toEqual([-1, -1, -1, 0]);
    expect(readMetadata({ population: 0, averageAge: 60, status: 'warning' })).toEqual([0, 60, 1, 0]);
    expect(readHeight({})).toEqual({ height: 6, estimated: true });
    expect(readHeight({ height: 12, estimated: true })).toEqual({ height: 12, estimated: true });
  });
});

describe('GPU attribute ownership and disposal', () => {
  const renderer = { capabilities: { maxTextureSize: 4096 } };

  it('uses a bottom-anchored instance matrix and supports partial metadata updates', () => {
    const scene = new THREE.Scene(),
      layer = new BuildingLayer(scene, renderer);
    layer.initialize(['building'], new Float32Array([2, 30, 0, 1]));
    layer.buildIdIndex();
    const packet = packStreams(createStreams());
    packet.boxes = new Float32Array([2, -3, 10, 8, 5, 0, 0]);
    layer.add({ origin: [512, 1024], packet });
    const mesh = layer.root.children[0] as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    expect(new THREE.Vector3(0, 0, 0).applyMatrix4(matrix).toArray()).toEqual([2, 0, -3]);
    expect(new THREE.Vector3(0, 1, 0).applyMatrix4(matrix).y).toBe(5);
    const attribute = mesh.geometry.getAttribute('aMetadata') as THREE.InstancedBufferAttribute;
    const previous = attribute.version;
    expect(layer.updateMetadata('building', { status: 2, population: 10 })).toBe(true);
    expect(Array.from(attribute.array)).toEqual([10, 30, 2, 1]);
    expect(attribute.version).toBeGreaterThan(previous);
    expect(attribute.updateRanges).toContainEqual({ start: 0, count: 4 });
    layer.setMode('safety');
    layer.setDisplayState([{ id: 'building', color: '#fbbf24', visible: true }]);
    expect(layer.displayData[0]).toBe(0xfbbf24);
    expect(layer.displayData[1]).toBe(1);
    layer.setDisplayState([{ id: 'building', color: '#10b981', visible: true, tint: true }]);
    expect(layer.displayData[2]).toBe(1);
    layer.setHighlights([{ id: 'building', level: 1 }]);
    expect(layer.displayData[3]).toBe(1);
    // A full state refresh keeps the current highlight; clearing it touches only that texel.
    layer.setDisplayState([{ id: 'building', color: '#10b981', visible: true, tint: true }]);
    expect(layer.displayData[3]).toBe(1);
    layer.setHighlights([]);
    expect(layer.displayData.slice(0, 4)).toEqual(new Float32Array([0x10b981, 1, 1, 0]));
    // Status mix of a shared building: cumulative shares, most severe first; cleared by the next plain state.
    layer.setDisplayState([{ id: 'building', visible: true, stack: [1, 0, 1, 2, 0] }]);
    expect(Array.from(layer.stackData!.slice(0, 4))).toEqual([0.25, 0.25, 0.5, 1]);
    expect(layer.uniforms.uUseStack.value).toBe(true);
    // The see-through pass follows the selected building only and reuses its mesh geometry.
    layer.setHighlights([{ id: 'building', level: 0.5 }]);
    expect(layer.ghostRoot.children).toHaveLength(0);
    layer.setHighlights([{ id: 'building', level: 1 }]);
    expect(layer.ghostRoot.children).toHaveLength(1);
    expect((layer.ghostRoot.children[0] as THREE.Mesh).geometry).toBe(mesh.geometry);
    layer.setHighlights([]);
    expect(layer.ghostRoot.children).toHaveLength(0);
    layer.setDisplayState([{ id: 'building', visible: true }]);
    expect(layer.stackData![3]).toBe(-1);
    expect(layer.uniforms.uUseStack.value).toBe(false);
    // A filtered-out building stays on the map as a dimmed block (0.5) unless its layer is switched off.
    layer.setDisplayState([{ id: 'building', visible: true, dim: true }]);
    expect(layer.displayData[1]).toBe(0.5);
    layer.setDisplayState([{ id: 'building', visible: false, dim: true }]);
    expect(layer.displayData[1]).toBe(0);
    const displayDispose = vi.spyOn(layer.display!, 'dispose');
    expect(layer.uniforms.uMode.value).toBe(1);
    expect(() => layer.setMode('constructor')).toThrow();
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
    const instanceDispose = vi.spyOn(mesh, 'dispose');
    const metadataDispose = vi.spyOn(layer.metadata!, 'dispose');
    const appearanceDispose = vi.spyOn(layer.appearance!, 'dispose');
    layer.dispose();
    layer.dispose();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(instanceDispose).toHaveBeenCalledOnce();
    expect(metadataDispose).toHaveBeenCalledOnce();
    expect(appearanceDispose).toHaveBeenCalledOnce();
    expect(displayDispose).toHaveBeenCalledOnce();
    expect(layer.appearance.image).toBeNull();
    expect(scene.children).toHaveLength(0);
    expect(layer.data).toBeNull();
  });

  it('merges compatible sectors and disposes temporary input geometries', () => {
    const a = new THREE.BoxGeometry(),
      b = new THREE.BoxGeometry().translate(2, 0, 0);
    const ad = vi.spyOn(a, 'dispose'),
      bd = vi.spyOn(b, 'dispose');
    const merged = mergeOwnedSectorGeometries([a, b]);
    expect(merged.boundingBox!.min.x).toBe(-0.5);
    expect(merged.boundingBox!.max.x).toBe(2.5);
    expect(ad).toHaveBeenCalledOnce();
    expect(bd).toHaveBeenCalledOnce();
    merged.dispose();
  });
});

describe('Road-facing facades (no extra vertex data)', () => {
  type Ring = [number, number][];
  const close = (ring: Ring) => [...ring, ring[0]];
  const square = (x: number, z: number, w: number, d: number): Ring => [
    [x, z],
    [x + w, z],
    [x + w, z + d],
    [x, z + d],
  ];
  const lShape: Ring = [
    [0, 0],
    [12, 0],
    [12, 4],
    [4, 4],
    [4, 10],
    [0, 10],
  ];
  // Local metres (x east, z south): the projected footprints lie north of z = 0, the road runs 4 m south of them.
  const roads = buildRoadIndex([
    [
      [-50, 4],
      [80, 4],
    ],
  ]);
  const bytes = (packet: Record<string, ArrayBufferView>) => Object.values(packet).reduce((sum, array) => sum + array.byteLength, 0);

  it('flags exactly one wall of a footprint near a road inside the existing aEdge stream', () => {
    const rings = projectRings([close(lShape)], projection, 0, 0);
    const local = rings[0] as Ring;
    const facade = facadeEdgeIndex(local, roads);
    expect(facade).toBeGreaterThanOrEqual(0);
    const plainStreams = createStreams(),
      facadeStreams = createStreams();
    appendExtrusion(plainStreams, rings, 9, 3);
    appendExtrusion(facadeStreams, rings, 9, 3, facade);
    const plain = packStreams(plainStreams),
      flagged = packStreams(facadeStreams);
    expect(Object.keys(flagged)).toEqual(Object.keys(plain));
    expect(bytes(flagged)).toBe(bytes(plain));
    expect(Array.from(flagged.positions)).toEqual(Array.from(plain.positions));
    let facadeVertices = 0;
    for (let vertex = 0; vertex < plain.features.length; vertex++) {
      const y = flagged.edges[vertex * 2 + 1];
      const level = y < 0 ? 0 : Math.floor(y / FACADE_FLAG);
      expect(y - level * FACADE_FLAG).toBeCloseTo(plain.edges[vertex * 2 + 1], 3);
      expect(flagged.edges[vertex * 2]).toBe(plain.edges[vertex * 2]);
      const wall = plain.normals[vertex * 3 + 1] === 0;
      expect(level).toBe(!wall ? 0 : level === 2 ? 2 : 1);
      if (level === 2) {
        facadeVertices++;
        // The flagged wall faces the road, which is south (+Z) of the footprint.
        expect(plain.normals[vertex * 3 + 2]).toBeCloseTo(1, 6);
      }
    }
    expect(facadeVertices).toBe(4);
  });

  it('turns a road-facing rectangle so its facade is the local +Z face, marked by a quarter in the feature float', () => {
    const rings = projectRings([close(square(0, 0, 12, 6))], projection, 0, 0);
    const plain = createStreams(),
      flagged = createStreams();
    const part = { height: 7, featureIndex: 17, roofShape: 'flat', realistic: true };
    expect(appendBuildingPart(plain, rings, part)).toBe('rectangle');
    const facade = facadeEdgeIndex(rings[0] as Ring, roads);
    expect(appendBuildingPart(flagged, rings, { ...part, facadeEdge: facade })).toBe('rectangle');
    const template = rectangleTemplate(rings)!;
    expect(plain.boxes).toEqual([template.x, template.z, template.width, template.depth, 7, template.yaw, 17]);
    const [x, z, width, depth, height, yaw, feature] = flagged.boxes;
    expect([x, z, height]).toEqual([template.x, template.z, 7]);
    expect(feature).toBe(17.25);
    expect(width).toBeCloseTo(12, 6);
    expect(depth).toBeCloseTo(6, 6);
    // Local +Z rotated by yaw: (sin, cos) must point at the road (+Z here).
    expect(Math.sin(yaw)).toBeCloseTo(0, 6);
    expect(Math.cos(yaw)).toBeCloseTo(1, 6);
    expect(flagged.boxes.length).toBe(plain.boxes.length);

    const layer = new BuildingLayer(new THREE.Scene(), { capabilities: { maxTextureSize: 4096 } });
    const ids = Array.from({ length: 18 }, (_, i) => `b${i}`);
    const metadata = new Float32Array(18 * 4);
    metadata.set([5, 40, 1, 0], 17 * 4);
    layer.initialize(ids, metadata);
    layer.buildIdIndex(1000);
    layer.add({ origin: [0, 0], packet: packStreams(flagged) });
    const mesh = layer.root.children[0] as THREE.InstancedMesh;
    expect(mesh.geometry.getAttribute('aFeature').array[0]).toBe(17.25);
    expect(Array.from(mesh.geometry.getAttribute('aMetadata').array)).toEqual([5, 40, 1, 0]);
    expect(layer.featureMeshes.get(17)).toEqual([mesh]);
    expect(layer.updateMetadata('b17', { status: 2 })).toBe(true);
    expect(mesh.geometry.getAttribute('aMetadata').array[2]).toBe(2);
    layer.dispose();
  });

  it('keeps vertex-buffer bytes equal with and without facades on the same fixture', () => {
    const fixture: { rings: Ring[]; roofShape: string }[] = [
      { rings: [square(0, 0, 10, 10), square(3, 3, 4, 4)], roofShape: 'flat' },
      { rings: [square(0, 0, 12, 6)], roofShape: 'flat' },
      { rings: [lShape], roofShape: 'flat' },
      { rings: [square(20, 0, 8, 5)], roofShape: 'gable' },
    ];
    const build = (withFacades: boolean) => {
      const streams = createStreams();
      fixture.forEach(({ rings, roofShape }, featureIndex) => {
        const projected = projectRings(rings.map(close), projection, 0, 0);
        const facadeEdge = withFacades ? facadeEdgeIndex(projected[0] as Ring, roads) : -1;
        if (withFacades) expect(facadeEdge).toBeGreaterThanOrEqual(0);
        appendBuildingPart(streams, projected, { height: 9, featureIndex, roofShape, realistic: true, facadeEdge });
      });
      return packStreams(streams);
    };
    const before = build(false),
      after = build(true);
    for (const key of Object.keys(before) as (keyof typeof before)[]) expect(after[key].byteLength).toBe(before[key].byteLength);
    expect(bytes(after)).toBe(bytes(before));
  });
});

describe('Geometry worker with roads', () => {
  const anchor: [number, number] = [106.6, 10.88];
  const local = createProjection({ anchor });
  const lngLat = (x: number, z: number) => mercatorToLonLat(...(local.worldToMercator(x, z) as [number, number]));
  // 12 × 6 m block north of z = 0 and a road 4 m south of it (local metres: x east, z south).
  const building = {
    type: 'Feature',
    id: 'b1',
    properties: { height: 7 },
    geometry: { type: 'Polygon', coordinates: [[lngLat(0, 0), lngLat(12, 0), lngLat(12, -6), lngLat(0, -6), lngLat(0, 0)]] },
  };
  const far = {
    ...building,
    id: 'b2',
    geometry: { type: 'Polygon', coordinates: [[lngLat(0, -100), lngLat(12, -100), lngLat(12, -106), lngLat(0, -106), lngLat(0, -100)]] },
  };
  const road = Float64Array.from([...lngLat(-50, 4), ...lngLat(80, 4)]);

  async function run(roads?: Float64Array, features: unknown[] = [building, far]) {
    vi.resetModules();
    const messages: any[] = [];
    const scope = {
      onmessage: undefined as undefined | ((event: { data: unknown }) => Promise<void>),
      postMessage(message: any) {
        messages.push(message);
        if (message.type === 'metadata' || message.type === 'chunk') queueMicrotask(() => void scope.onmessage!({ data: { type: 'ack' } }));
      },
    };
    vi.stubGlobal('self', scope);
    await import('./geometry.worker.js');
    await scope.onmessage!({
      data: {
        type: 'load',
        collection: { type: 'FeatureCollection', features },
        options: {
          anchor,
          sourceCRS: 'EPSG:4326',
          groundMeters: true,
          sectorSize: 512,
          realistic: true,
          useProvidedAppearance: true,
          roads,
        },
      },
    });
    vi.unstubAllGlobals();
    return messages;
  }

  it('marks the road-facing rectangle and returns its facade edge in lng/lat with the road on the right', async () => {
    const messages = await run(road);
    const done = messages.at(-1);
    expect(done.type).toBe('done');
    expect(done.stats.facadeParts).toBe(1);
    const boxes = messages.filter(m => m.type === 'chunk').flatMap(m => Array.from(m.packet.boxes as Float32Array));
    expect(boxes.filter((_, i) => i % 7 === 6)).toEqual([0.25, 1]);
    expect(done.facades.ids).toEqual(['b1']);
    const [ax, ay, bx, by, height] = done.facades.edges;
    expect(height).toBe(7);
    // The south wall: both ends on z = 0, 12 m apart.
    for (const [x, y] of [
      [ax, ay],
      [bx, by],
    ]) {
      expect(local.point([x, y])[1]).toBeCloseTo(0, 3);
    }
    expect(Math.abs(local.point([ax, ay])[0] - local.point([bx, by])[0])).toBeCloseTo(12, 3);
    const [rx, ry] = lngLat(6, 4);
    const cross = (bx - ax) * (ry - ay) - (by - ay) * (rx - ax);
    expect(cross).toBeLessThan(0); // road on the right of a → b
  });

  it('reports the eave height, not the ridge, for a gabled facade', async () => {
    const gabled = { ...building, properties: { height: 7, roofShape: 'gable' } };
    const messages = await run(road, [gabled]);
    const done = messages.at(-1);
    expect(done.stats.gableParts).toBe(1);
    expect(done.facades.ids).toEqual(['b1']);
    // 12 × 6 m footprint: span 6 m → rise min(2.8, max(1, 1.68), 7 × 0.34) = 1.68 m.
    expect(done.facades.edges[4]).toBeCloseTo(7 - gableRise(6, 7), 6);
    expect(done.facades.edges[4]).toBeCloseTo(5.32, 6);
  });

  it('builds exactly as before without roads', async () => {
    const messages = await run();
    const done = messages.at(-1);
    expect(done.stats.facadeParts).toBe(0);
    expect(done.facades.ids).toEqual([]);
    const boxes = messages.filter(m => m.type === 'chunk').flatMap(m => Array.from(m.packet.boxes as Float32Array));
    expect(boxes.filter((_, i) => i % 7 === 6)).toEqual([0, 1]);
  });
});
