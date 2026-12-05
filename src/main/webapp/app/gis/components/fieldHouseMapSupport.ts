import { useEffect, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { HouseholdFacility, HouseholdStatus } from '../types';
import { enrichForThree } from '../utils/threeAppearance';
import { FieldHouse, houseBounds } from '../utils/fieldHouseGeometry';
import { containsHousePoint } from '../utils/houseFootprints';
import { matchesHouseholdSearch } from '../utils/householdSearch';
import { BuildingTheme, CATEGORY_SCALE, OCCUPANCY_SCALE, RECENCY_SCALE, RESIDENT_SCALE } from '../utils/buildingTheme';

/** Constants, MapLibre expressions and geometry helpers of the field map (FieldHouseMap), plus its media-query hook. */

export const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
/** Download limit for the base building file (instead of the app-wide 60 s): enough for a slow 3G link. */
export const BASE_BUILDINGS_TIMEOUT_MS = 10 * 60 * 1000;
export const STATUS: Record<HouseholdStatus, string> = {
  normal: 'Bình thường',
  warning: 'Chú ý',
  alert: 'Cảnh báo',
  business: 'Kinh doanh',
  unverified: 'Chưa xác minh',
};
export const COLORS = { normal: '#10b981', warning: '#f59e0b', alert: '#ef4444', business: '#38bdf8', unverified: '#94a3b8' };
export const STATUS_PRIORITY: HouseholdStatus[] = ['alert', 'warning', 'business', 'normal'];
export const highestStatus = (residents: HouseholdFacility[]): HouseholdStatus =>
  STATUS_PRIORITY.find(status => residents.some(r => r.status === status)) ?? 'unverified';
export const QUICK_RESULT_LIMIT = 20;
/** Buildings lit up inside a drawn area, and household rows listed for it; the totals always cover the whole area. */
export const MAX_AREA_HIGHLIGHTS = 400;
export const MAX_AREA_ROWS = 30;
/** Named buildings without households act as landmarks; the largest footprints win when there are many. */
export const MAX_LANDMARKS = 300;
/** Buildings that do not match the status filter stay on the map as low grey blocks, so the street still reads. */
export const DIM_COLOR = '#c3cad0';
export const OWN_COLOR: maplibregl.ExpressionSpecification = ['coalesce', ['get', 'displayColor'], '#b6c9d6'];
export const scaleExpression = (property: string, colors: string[]): maplibregl.ExpressionSpecification =>
  [
    'match',
    ['get', property],
    ...colors.flatMap((color, index) => [index, color]),
    OWN_COLOR,
  ] as unknown as maplibregl.ExpressionSpecification;
export const THEME_EXPRESSION: Record<BuildingTheme, maplibregl.ExpressionSpecification> = {
  status: OWN_COLOR,
  category: scaleExpression(
    'categoryBucket',
    CATEGORY_SCALE.map(item => item.color),
  ),
  occupancy: ['case', ['get', 'occupied'], OCCUPANCY_SCALE[0].color, OCCUPANCY_SCALE[1].color],
  residents: scaleExpression(
    'residentBucket',
    RESIDENT_SCALE.map(item => item.color),
  ),
  recency: scaleExpression(
    'checkedBucket',
    RECENCY_SCALE.map(item => item.color),
  ),
};
/** First matches only: the shared accent-insensitive lookup (owner, address, code, phone, residents, ID numbers). */
export function searchHouseholds(list: HouseholdFacility[], query: string, limit: number): HouseholdFacility[] {
  const result: HouseholdFacility[] = [];
  for (const item of list) {
    if (!matchesHouseholdSearch(item, query)) continue;
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}
/** Beyond this many changed buildings a full reload is cheaper than a diff. */
export const MAX_DIFF_FEATURES = 500;
export const MAX_LABEL_IMAGES = 2000;
export const boundsOfPoints = (points: number[][]) => {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
};
export const COMPACT_TOOLBAR_QUERY = '(max-width: 1279.98px)';
export const PHONE_SHEET_QUERY = '(max-width: 639.98px)';
export const COMPACT_MAP_QUERY = '(max-width: 1279.98px), (max-height: 640px) and (pointer: coarse)';
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => Boolean(window.matchMedia?.(query)?.matches));
  useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) return undefined;
    setMatches(Boolean(mql.matches));
    if (!mql.addEventListener) return undefined;
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
export type FieldEffects = ReturnType<typeof import('../three/field-effects.js').attachFieldEffects>;
export function territoryPolygons(value: unknown): (GeoJSON.Polygon | GeoJSON.MultiPolygon)[] {
  if (!value || typeof value !== 'object') return [];
  const type = (value as { type?: string }).type;
  if (type === 'Feature') return territoryPolygons((value as GeoJSON.Feature).geometry);
  if (type === 'FeatureCollection') return (value as GeoJSON.FeatureCollection).features.flatMap(territoryPolygons);
  return type === 'Polygon' || type === 'MultiPolygon' ? [value as GeoJSON.Polygon | GeoJSON.MultiPolygon] : [];
}
export const centerOf = (house: FieldHouse): [number, number] => {
  const [w, s, e, n] = houseBounds(house);
  return [(w + e) / 2, (s + n) / 2];
};
/** Enrich synthetic unedited footprints with natural undulating heights (1–5 floors) and architectural roofs for Three.js. */
export const enrichHouseForThree = (house: FieldHouse): FieldHouse => enrichForThree(house, centerOf(house));
export function insidePoint(house: FieldHouse): [number, number] {
  const center = centerOf(house);
  if (containsHousePoint(house.geometry, center)) return center;
  const [w, s, e, n] = houseBounds(house);
  for (let x = 1; x < 20; x++)
    for (let y = 1; y < 20; y++) {
      const p: [number, number] = [w + ((e - w) * x) / 20, s + ((n - s) * y) / 20];
      if (containsHousePoint(house.geometry, p)) return p;
    }
  const ring = house.geometry.type === 'Polygon' ? house.geometry.coordinates[0] : house.geometry.coordinates[0][0];
  for (let i = 1; i < ring.length - 1; i++) {
    const p: [number, number] = [(ring[0][0] + ring[i][0] + ring[i + 1][0]) / 3, (ring[0][1] + ring[i][1] + ring[i + 1][1]) / 3];
    if (containsHousePoint(house.geometry, p)) return p;
  }
  throw Error('Không xác định được điểm bên trong công trình.');
}
