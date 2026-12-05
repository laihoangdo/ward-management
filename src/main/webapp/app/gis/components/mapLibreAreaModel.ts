import * as maplibregl from 'maplibre-gl';
import apTc2DxfLinework from '../data/apTc2DxfLinework.json';
import { baDiemCommuneBoundary as baDiemBoundaryGis } from '../data/baDiemCommuneBoundary';
import { BUILDING_TYPES, HOUSE_STATUS_STYLE, RoadType, UNKNOWN_BUILDING_COLOR } from './mapModel';
import { ThreeBuilding } from './ThreeBuildingLayer';

/** Data, GeoJSON parsing and layer options of the area map (MapLibreAreaMap): no React, no map instance. */

export type Coordinate = [number, number];
export type MapFeature = GeoJSON.Feature<
  GeoJSON.Geometry,
  {
    kind: 'building' | 'road' | 'road-surface' | 'area' | 'dxf-line';
    householdId?: string;
    height?: number;
    color?: string;
    id?: string;
    closed?: boolean;
    drawingMatch?: boolean;
    address?: string;
    name?: string;
    roadType?: RoadType;
    width?: number;
    status?: string;
    buildingType?: string;
    floors?: number;
    residentsCount?: number;
    estimated?: boolean;
    hoverId?: string;
  }
>;
export type MapFeatures = GeoJSON.FeatureCollection<GeoJSON.Geometry, MapFeature['properties']>;

export const EMPTY_FEATURES: MapFeatures = { type: 'FeatureCollection', features: [] };
export const REFERENCE_ZONES: MapFeatures = {
  type: 'FeatureCollection',
  features: baDiemBoundaryGis.features.flatMap((feature, index) => {
    const geometry = feature.geometry;
    if ((geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') || !allCoordinatesValid(geometry.coordinates)) return [];
    return [
      {
        type: 'Feature' as const,
        geometry: geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon,
        properties: {
          kind: 'area' as const,
          id: String(feature.properties.id ?? `reference-${index}`),
          name: feature.properties.name,
          estimated: true,
        },
      },
    ];
  }),
};
export const HOVER_COLOR = '#fff2a8';
export const hoverColor = (base: unknown): any => ['case', ['boolean', ['feature-state', 'hover'], false], HOVER_COLOR, base];
export const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
export function toThreeBuildings(features: MapFeatures, visualization: string, customColor: string, statusFilter: string): ThreeBuilding[] {
  return features.features.flatMap(feature => {
    if (feature.properties.kind !== 'building') return [];
    if (statusFilter !== 'all' && feature.properties.status !== statusFilter) return [];
    const geometry = feature.geometry;
    const coordinates =
      geometry.type === 'Polygon' ? geometry.coordinates : geometry.type === 'MultiPolygon' ? geometry.coordinates[0] : null;
    const height = feature.properties.height || 3.5;
    let color = feature.properties.color || UNKNOWN_BUILDING_COLOR;
    if (visualization === 'custom') color = customColor;
    if (visualization === 'height')
      color =
        height >= 18
          ? '#9c82bd'
          : height >= 14
            ? '#dc7770'
            : height >= 11
              ? '#eea25c'
              : height >= 8
                ? '#68b884'
                : height >= 5
                  ? '#65a9db'
                  : '#e9c46a';
    if (visualization === 'risk') color = HOUSE_STATUS_STYLE[feature.properties.status || '']?.color || UNKNOWN_BUILDING_COLOR;
    const statusColor = HOUSE_STATUS_STYLE[feature.properties.status || '']?.color;
    return coordinates ? [{ id: feature.properties.hoverId || '', coordinates, height, color, statusColor }] : [];
  });
}
// Blender positions are drawing coordinates. Keep this scene separate from the real OSM map.
export const SCHEMATIC_SCALE = 111_320;
export const SCHEMATIC_FEATURES: MapFeatures = {
  type: 'FeatureCollection',
  features: apTc2DxfLinework.addressBlocks.map((block, index) => {
    const ring: Coordinate[] = block.points.map(([x, y]) => [x / SCHEMATIC_SCALE, y / SCHEMATIC_SCALE]);
    return {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: {
        kind: 'building',
        id: `${block.address}-${index}`,
        hoverId: `schematic-${index}`,
        height: block.height * 1.6,
        color: block.estimated ? '#7ba6d6' : block.height >= 8 ? '#dc7770' : block.height >= 6 ? '#e9a45e' : '#67b99a',
        drawingMatch: !block.estimated,
      },
    };
  }),
};
export const SCHEMATIC_LINEWORK: MapFeatures = {
  type: 'FeatureCollection',
  features: apTc2DxfLinework.paths.map((path, index) => ({
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: path.points.map(([x, y]) => [x / SCHEMATIC_SCALE, y / SCHEMATIC_SCALE]),
    },
    properties: { kind: 'dxf-line', id: `dxf-${index}`, closed: path.closed },
  })),
};
export const BASE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    satellite: {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      attribution: 'Esri, Earthstar Geographics',
    },
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#f3f4ef' } },
    { id: 'satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
  ],
};

export function validCoordinate(value: unknown): value is Coordinate {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}

export function allCoordinatesValid(value: unknown): boolean {
  if (validCoordinate(value)) return true;
  return Array.isArray(value) && value.length > 0 && value.every(allCoordinatesValid);
}

export function parseAreaGeoJson(value: unknown): MapFeatures {
  if (!value || typeof value !== 'object' || (value as any).type !== 'FeatureCollection' || !Array.isArray((value as any).features)) {
    throw new Error('Cần tệp GeoJSON FeatureCollection đã gắn tọa độ WGS84.');
  }
  const features: MapFeature[] = [];
  for (const raw of (value as any).features) {
    const geometry = raw?.geometry;
    const kind = raw?.properties?.kind;
    const isBuilding = kind === 'building' && (geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon');
    const isRoad = kind === 'road' && (geometry?.type === 'LineString' || geometry?.type === 'MultiLineString');
    const isArea = kind === 'area' && (geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon');
    if (!isBuilding && !isRoad && !isArea) continue;
    if (!allCoordinatesValid(geometry.coordinates)) throw new Error('Tọa độ không hợp lệ. GeoJSON phải dùng [kinh độ, vĩ độ] WGS84.');
    const height = Number(raw.properties?.height);
    const floors = Number(raw.properties?.floors);
    const width = Number(raw.properties?.width);
    const roadType: RoadType = ['main', 'secondary', 'alley'].includes(raw.properties?.roadType) ? raw.properties.roadType : 'secondary';
    const buildingType = BUILDING_TYPES.find(item => item.code === raw.properties?.buildingType);
    features.push({
      type: 'Feature',
      geometry,
      properties: {
        kind,
        ...(typeof raw.properties?.householdId === 'string' || typeof raw.properties?.householdId === 'number'
          ? { householdId: String(raw.properties.householdId) }
          : {}),
        ...(Number.isFinite(height) && height > 0 && height <= 300 ? { height } : {}),
        ...(Number.isFinite(floors) && floors > 0 && floors <= 100 ? { floors } : {}),
        ...(Number.isFinite(width) && width > 0 && width <= 100 ? { width } : {}),
        ...(typeof raw.properties?.id === 'string' || typeof raw.properties?.id === 'number' ? { id: String(raw.properties.id) } : {}),
        ...(typeof raw.properties?.name === 'string' ? { name: raw.properties.name } : {}),
        ...(typeof raw.properties?.address === 'string' ? { address: raw.properties.address } : {}),
        ...(typeof raw.properties?.status === 'string' ? { status: raw.properties.status } : {}),
        ...(buildingType ? { buildingType: buildingType.code, color: buildingType.color } : {}),
        ...(isRoad ? { roadType } : {}),
      },
    });
  }
  if (features.length === 0) throw new Error('Không thấy đối tượng kind="building", "road" hoặc "area" hợp lệ.');
  return { type: 'FeatureCollection', features };
}

export function getBounds(features: MapFeatures): maplibregl.LngLatBounds | null {
  const bounds = new maplibregl.LngLatBounds();
  let found = false;
  const add = (value: unknown): void => {
    if (validCoordinate(value)) {
      bounds.extend(value);
      found = true;
    } else if (Array.isArray(value)) value.forEach(add);
  };
  features.features.forEach(feature => add((feature.geometry as any).coordinates));
  return found ? bounds : null;
}

export const SCHEMATIC_BOUNDS = getBounds(SCHEMATIC_LINEWORK);
export const LAYER_OPTIONS = [
  ['buildings', 'Nhà dân / Buildings'],
  ['main', 'Đường chính'],
  ['secondary', 'Đường phụ'],
  ['alley', 'Hẻm/ngõ'],
  ['houseNumbers', 'Số nhà'],
  ['householdInfo', 'Điểm hộ dân'],
  ['boundaries', 'Ranh khu vực'],
  ['streetNames', 'Tên đường'],
  ['areaNames', 'Tên khu vực'],
  ['houseIds', 'ID nhà'],
  ['owners', 'Chủ hộ'],
  ['buildingTypes', 'Loại nhà'],
  ['places', 'Địa điểm quan trọng'],
  ['security', 'Điểm an ninh'],
  ['schools', 'Trường học'],
  ['markets', 'Chợ'],
  ['religious', 'Cơ sở tôn giáo'],
  ['facilities', 'Công trình công cộng'],
] as const;
