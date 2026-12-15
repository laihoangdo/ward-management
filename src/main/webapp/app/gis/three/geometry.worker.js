/* global self */
import { createProjection, mercatorToLonLat } from './geo.js';
import { appendBuildingPart, createStreams, gableRise, packStreams, projectRings, readHeight, readMetadata } from './geometry.js';
import { buildRoadIndex, facadeEdge } from './facade.js';
import { readAppearance } from './appearance.js';

let acknowledge;
function send(message, transfer = []) {
  return new Promise(resolve => {
    acknowledge = resolve;
    self.postMessage(message, transfer);
  });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'ack') {
    acknowledge?.();
    acknowledge = undefined;
    return;
  }
  if (data.type !== 'load') return;
  try {
    const options = data.options;
    const projection = createProjection(options);
    const sectorSize = options.sectorSize || 512;
    if (!Number.isFinite(sectorSize) || sectorSize < 32) throw new Error('Invalid sector size');
    // Road segments arrive as lng/lat (4 numbers each) and go through the same anchor as the footprints.
    let roads = null;
    if (options.roads?.length) {
      const roadProjection = createProjection({ ...options, sourceCRS: 'EPSG:4326' }),
        segments = [];
      for (let i = 0; i + 3 < options.roads.length; i += 4) {
        try {
          segments.push([
            roadProjection.point([options.roads[i], options.roads[i + 1]]),
            roadProjection.point([options.roads[i + 2], options.roads[i + 3]]),
          ]);
        } catch {
          /* Out-of-domain road vertex: skipped. */
        }
      }
      roads = buildRoadIndex(segments);
      options.roads = null;
    }
    const facades = new Map();
    let response;
    if (!data.collection) {
      response = await fetch(data.url);
      if (!response.ok) throw new Error(`GeoJSON HTTP ${response.status}`);
    }
    // Fetch + decoding + JSON.parse happen in the worker, not on the interaction thread.
    let geojson = data.collection ?? (await response.json());
    data.collection = null;
    if (geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) throw new Error('Expected GeoJSON FeatureCollection');
    const count = geojson.features.length;
    if (count > 2 ** 24) throw new Error('Float32 feature indices require fewer than 2^24 features');
    const appearance = new Float32Array(count * 4);
    const metadata = new Float32Array(count * 4),
      ids = [],
      sectors = new Map();
    const stats = {
      features: count,
      polygonParts: 0,
      invalidParts: 0,
      unsupportedFeatures: 0,
      estimatedFeatures: 0,
      rectangleParts: 0,
      chunks: 0,
      gableParts: 0,
      facadeParts: 0,
    };
    for (let i = 0; i < count; i++) {
      const feature = geojson.features[i],
        properties = feature.properties || {};
      ids.push(String(feature.id ?? properties.buildingId ?? i));
      const values = readMetadata(properties, options);
      let area = 80;
      try {
        const geometry = feature.geometry;
        const coordinates = geometry?.type === 'Polygon' ? geometry.coordinates : geometry?.coordinates[0];
        if (options.realistic && !options.useProvidedAppearance && coordinates) {
          const rings = projectRings(coordinates, projection, 0, 0);
          area = Math.abs(
            rings.reduce(
              (sum, ring) =>
                sum +
                ring.reduce((a, p, j) => {
                  const q = ring[(j + 1) % ring.length];
                  return a + (p[0] - ring[0][0]) * (q[1] - ring[0][1]) - (q[0] - ring[0][0]) * (p[1] - ring[0][1]);
                }, 0) /
                  2,
              0,
            ),
          );
        }
      } catch {
        /* Geometry validation below records invalid parts. */
      }
      const style = readAppearance(properties, ids[i], area);
      const floorHeight = Number(properties.floorHeight);
      const seed = Number(properties.appearanceSeed);
      appearance.set(
        [
          style.wall,
          style.roof,
          floorHeight > 0 && floorHeight < 10 ? floorHeight : 3.2,
          Number.isFinite(seed) && seed >= 0 && seed < 1 ? seed : style.seed,
        ],
        i * 4,
      );
      let height;
      try {
        const result = readHeight(properties, options);
        height = result.height;
        values[3] = Number(result.estimated);
        if (options.realistic && !options.useProvidedAppearance && result.estimated) {
          height = readHeight({ height: style.height }, { ...options, heightKey: 'height' }).height;
          values[3] = Number(style.estimated);
        }
      } catch {
        height = null;
      }
      metadata.set(values, i * 4);
      stats.estimatedFeatures += values[3];
      const geometry = feature.geometry;
      if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) stats.unsupportedFeatures++;
      const polygons =
        geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
      for (const coordinates of polygons) {
        stats.polygonParts++;
        try {
          if (height === null) throw new Error('Invalid height');
          const [x, z] = projection.point(coordinates[0][0]);
          const sx = Math.floor(x / sectorSize),
            sz = Math.floor(z / sectorSize),
            key = `${sx}:${sz}`;
          if (!sectors.has(key)) sectors.set(key, { origin: [sx * sectorSize, sz * sectorSize], parts: [] });
          sectors.get(key).parts.push({ coordinates, height, featureIndex: i, roofShape: style.roofShape });
        } catch {
          stats.invalidParts++;
        }
      }
    }
    if (new Set(ids).size !== ids.length) throw new Error('Feature IDs must be unique; do not use raw OSM IDs as GPU floats');
    geojson = null;
    await send({ type: 'metadata', ids, metadata, appearance }, [metadata.buffer, appearance.buffer]);
    // One acknowledged packet at a time: no flood of ArrayBuffers waiting for main-thread GPU uploads.
    for (const [key, sector] of sectors) {
      let streams = createStreams();
      const flush = async () => {
        if (!streams.features.length && !streams.boxes.length) return;
        const packet = packStreams(streams);
        streams = createStreams();
        await send(
          { type: 'chunk', origin: sector.origin, packet },
          Object.values(packet).map(array => array.buffer),
        );
        stats.chunks++;
      };
      for (const part of sector.parts) {
        try {
          const rings = projectRings(part.coordinates, projection, ...sector.origin);
          const facade = roads ? facadeEdge(rings[0], roads, { origin: sector.origin }) : { index: -1 };
          const kind = appendBuildingPart(streams, rings, {
            height: part.height,
            featureIndex: part.featureIndex,
            roofShape: part.roofShape,
            realistic: options.realistic,
            instanceRectangles: options.instanceRectangles,
            facadeEdge: facade.index,
          });
          if (kind === 'gable') stats.gableParts++;
          if (kind === 'rectangle') stats.rectangleParts++;
          if (facade.index >= 0) {
            stats.facadeParts++;
            // One facade per building (the part nearest a road), kept in world metres until the end.
            const best = facades.get(part.featureIndex);
            if (!best || facade.distance < best.distance) {
              const ring = rings[0],
                a = ring[facade.index],
                b = ring[(facade.index + 1) % ring.length],
                [ox, oz] = sector.origin;
              facades.set(part.featureIndex, {
                distance: facade.distance,
                a: [a[0] + ox, a[1] + oz],
                b: [b[0] + ox, b[1] + oz],
                // A gable's walls stop at the eaves; overlays on the facade must not rise into the roof.
                height:
                  kind === 'gable'
                    ? part.height -
                      gableRise(
                        Math.min(
                          Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]),
                          Math.hypot(ring[3][0] - ring[0][0], ring[3][1] - ring[0][1]),
                        ),
                        part.height,
                      )
                    : part.height,
              });
            }
          }
        } catch {
          stats.invalidParts++;
        }
        if (streams.features.length >= 64000 || streams.boxes.length >= 1024 * 7) await flush();
      }
      await flush();
      sectors.delete(key); // Release parsed coordinate objects sector by sector.
    }
    // Facade edges for overlays: [aLng, aLat, bLng, bLat, height] per building. a → b is reversed from the ring so that,
    // on a north-up map (lng east, lat north), the outward side of the wall (towards the road) is on the right.
    const facadeIds = [],
      facadeEdges = new Float64Array(facades.size * 5);
    let f = 0;
    for (const [featureIndex, { a, b, height }] of facades) {
      facadeIds.push(ids[featureIndex]);
      facadeEdges.set(
        [
          ...mercatorToLonLat(...projection.worldToMercator(b[0], b[1])),
          ...mercatorToLonLat(...projection.worldToMercator(a[0], a[1])),
          height,
        ],
        f * 5,
      );
      f++;
    }
    facades.clear();
    self.postMessage({ type: 'done', stats, facades: { ids: facadeIds, edges: facadeEdges } }, [facadeEdges.buffer]);
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'Geometry worker failed' });
  }
};
